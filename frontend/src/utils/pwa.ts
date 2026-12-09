// Progressive Web App plumbing: remembers the browser's install offer, registers the service worker,
// and tells the page when a newer version of the site has been downloaded.
//
// This file loads at startup because Chrome fires "beforeinstallprompt" early, often before the
// install banner has been drawn; the offer is kept here until the banner asks for it.

export interface InstallOffer extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let offer: InstallOffer | null = null;
let installed = false;
let updateReady = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

export const getInstallOffer = () => offer;
export const wasInstalledThisSession = () => installed;
export const isUpdateReady = () => updateReady;
export const clearInstallOffer = () => { offer = null; notify(); };

// The iPhone steps sheet is opened from either the banner or the menu, so its state lives here.
let stepsOpen = false;
export const isStepsOpen = () => stepsOpen;
export const setStepsOpen = (open: boolean) => { stepsOpen = open; notify(); };

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);

export const isIos = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** True when the site is already running from the home screen icon. */
export const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true);

/** Phones and tablets only. Desktop browsers get no install banner. */
export const isMobileDevice = () => /Android|iPhone|iPad|iPod|Mobile/i.test(ua()) || isIos();

/** Apps like Instagram or WhatsApp open links in their own browser, which cannot add to the home screen. */
export const isInAppBrowser = () => /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|Twitter|; wv\)/i.test(ua());

const DISMISS_KEY = 'brisketbox_install_dismissed';
// "Not now" only pauses the banner for a few days; the menu entry stays available.
const DISMISS_DAYS = 3;

/** Is there a way to install right now: a browser offer (Android) or the iPhone Share steps. */
export const canOfferInstall = () =>
  isMobileDevice() && !isStandalone() && !installed && (offer !== null || isIos());

/** What the "Install App" buttons do: open the browser's install dialog, or show the iPhone steps. */
export async function startInstall() {
  if (offer) {
    const current = offer;
    try {
      await current.prompt();
      await current.userChoice;
    } catch {
      // the browser refused or the person closed it: nothing to do
    }
    clearInstallOffer();
    return;
  }
  if (isIos()) setStepsOpen(true);
}

export const isDismissedRecently = () => {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
};

export const rememberDismissed = () => {
  try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* private mode: just show it again later */ }
  notify();
};

export function initPwa() {
  if (typeof window === 'undefined') return;

  window.addEventListener('beforeinstallprompt', (e) => {
    // Hold the browser's own mini-bar back so our button is the one place that offers it.
    e.preventDefault();
    offer = e as InstallOffer;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    installed = true;
    offer = null;
    notify();
  });

  // The service worker makes the site installable, shows an offline page, and brings in updates.
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

  const register = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
      const watch = (worker: ServiceWorker | null) => {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          // A worker finishing install while another one already runs means a new version arrived.
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            updateReady = true;
            notify();
          }
        });
      };
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));

      // Look for a new version when the app comes back to the front, and every 30 minutes.
      const check = () => { reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      window.setInterval(check, 30 * 60 * 1000);
    }).catch(() => {});
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
