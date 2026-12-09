import { useState, useSyncExternalStore } from 'react';
import { Download, Share, PlusSquare, X, RefreshCw } from 'lucide-react';
import {
  subscribe,
  getInstallOffer,
  clearInstallOffer,
  wasInstalledThisSession,
  isUpdateReady,
  isIos,
  isStandalone,
  isMobileDevice,
  isInAppBrowser,
  isDismissedRecently,
  rememberDismissed
} from '../utils/pwa';

// A snapshot string so React re-renders whenever pwa.ts says something changed.
const snapshot = () =>
  [getInstallOffer() ? 'offer' : 'none', wasInstalledThisSession() ? 'installed' : '', isUpdateReady() ? 'update' : '', isDismissedRecently() ? 'dismissed' : ''].join('|');

/**
 * "Install App" banner for phones. Android and other Chromium browsers give the site an install
 * offer, which one tap on the button opens. iPhones have no such offer, so the button shows the two
 * Share-menu steps instead. Hidden on desktop, inside the installed app, and for two weeks after "Not now".
 */
export function InstallAppBanner({ showBanner = true }: { showBanner?: boolean }) {
  const state = useSyncExternalStore(subscribe, snapshot, () => '');
  const [showSteps, setShowSteps] = useState(false);

  const hasOffer = state.includes('offer');
  const ios = isIos();
  const updateReady = state.includes('update');

  const canInstall =
    showBanner &&
    isMobileDevice() &&
    !isStandalone() &&
    !state.includes('installed') &&
    !state.includes('dismissed') &&
    (hasOffer || ios);

  const install = async () => {
    const offer = getInstallOffer();
    if (offer) {
      try {
        await offer.prompt();
        await offer.userChoice;
      } catch {
        // the browser refused or the person closed it: nothing to do
      }
      clearInstallOffer();
      return;
    }
    if (ios) setShowSteps(true);
  };

  return (
    <>
      {canInstall && (
        <section
          data-testid="install-app-banner"
          aria-label="Install the BrisketBox app"
          className="mx-3 mt-3 mb-3 rounded-2xl bg-gradient-to-r from-[#d11243] to-[#a30d34] text-white shadow-lg p-3.5 flex items-center gap-3 relative"
        >
          <img src="/icons/icon-192.png" alt="" width={44} height={44} className="rounded-xl bg-white/10 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-extrabold text-[15px] leading-tight">Get the BrisketBox app</p>
            <p className="text-xs text-white/85 leading-snug mt-0.5">One tap from your home screen. No app store needed.</p>
          </div>
          <button
            type="button"
            onClick={install}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-white text-[#d11243] font-extrabold text-sm px-3.5 py-2.5 min-h-[44px] active:scale-95 transition-transform"
          >
            <Download size={16} aria-hidden="true" />
            Install App
          </button>
          <button
            type="button"
            onClick={rememberDismissed}
            aria-label="Not now"
            className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-white text-gray-600 shadow flex items-center justify-center"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </section>
      )}

      {showSteps && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add BrisketBox to your home screen"
          className="fixed inset-0 z-[300] bg-black/60 flex items-end sm:items-center justify-center p-3"
          onClick={() => setShowSteps(false)}
        >
          <div className="bg-white dark:bg-[#111827] text-gray-800 dark:text-gray-100 rounded-2xl w-full max-w-sm p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-extrabold text-lg leading-tight">Add BrisketBox to your home screen</h2>
              <button type="button" onClick={() => setShowSteps(false)} aria-label="Close" className="p-1 text-gray-500">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            {isInAppBrowser() && (
              <p className="mt-3 text-sm rounded-lg bg-amber-50 text-amber-800 p-2.5">
                This page is open inside another app. Tap the menu there and choose "Open in Safari" first.
              </p>
            )}
            <ol className="mt-4 space-y-3 text-sm">
              <li className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-lg bg-gray-100 dark:bg-white/10 flex items-center justify-center shrink-0"><Share size={18} aria-hidden="true" /></span>
                <span>Tap the <strong>Share</strong> button at the bottom of Safari.</span>
              </li>
              <li className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-lg bg-gray-100 dark:bg-white/10 flex items-center justify-center shrink-0"><PlusSquare size={18} aria-hidden="true" /></span>
                <span>Scroll down and tap <strong>Add to Home Screen</strong>.</span>
              </li>
              <li className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-lg bg-[#d11243] text-white flex items-center justify-center shrink-0 font-extrabold text-xs">Add</span>
                <span>Tap <strong>Add</strong>. The BrisketBox icon appears on your home screen.</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => { setShowSteps(false); rememberDismissed(); }}
              className="mt-5 w-full rounded-xl bg-[#d11243] text-white font-bold py-3"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {updateReady && (
        <div
          role="status"
          data-testid="update-ready-toast"
          className="fixed left-3 right-3 bottom-20 z-[250] mx-auto max-w-sm rounded-xl bg-gray-900 text-white shadow-xl p-3 flex items-center gap-3"
        >
          <RefreshCw size={18} aria-hidden="true" className="shrink-0" />
          <span className="text-sm flex-1">A new version of BrisketBox is ready.</span>
          <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-white text-gray-900 font-bold text-sm px-3 py-1.5">
            Refresh
          </button>
        </div>
      )}
    </>
  );
}

export default InstallAppBanner;
