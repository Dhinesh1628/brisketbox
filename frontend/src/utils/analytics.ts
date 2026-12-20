/**
 * Two kinds of counting:
 *  - our own anonymous daily totals (no cookies, no ids), shown in Admin > Reports;
 *  - Google Analytics 4, only when an admin has set a measurement ID and the visitor agrees.
 */
type Params = Record<string, unknown>;
export type Choice = 'yes' | 'no' | null;

const CONSENT_KEY = 'bb_analytics_consent';
const OWN_EVENTS = ['add_to_cart', 'begin_checkout', 'purchase', 'sign_up', 'membership_purchase', 'contact'];
const STAFF = /^\/(admin|rider|partner|butcher)(\/|$)/;

let gaId = '';
let loaded = false;
let lastPath = '';

export const consent = (): Choice => {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === 'yes' || value === 'no' ? value : null;
  } catch {
    return null;
  }
};

/** Tracking links, order numbers and invite codes never leave the site. */
const safePath = (path: string) => path.replace(/^\/(tracking|passport|group)\/.+$/, '/$1');

function gtag(..._args: unknown[]) {
  // gtag.js only understands the arguments object, not a plain array
  (window as any).dataLayer.push(arguments);
}

/** The address Google sees: no order numbers or other query values, only the campaign tags. */
const pageParams = () => {
  const path = safePath(window.location.pathname);
  const campaign = new URLSearchParams([...new URLSearchParams(window.location.search)].filter(([key]) => /^(utm_\w+|gclid)$/.test(key))).toString();
  return { page_path: path, page_location: window.location.origin + path + (campaign ? `?${campaign}` : ''), page_title: document.title };
};

function startGoogle() {
  if (loaded || !gaId || consent() !== 'yes' || STAFF.test(window.location.pathname)) return;
  loaded = true;
  (window as any).dataLayer = (window as any).dataLayer || [];
  // Google's tag counts the first page by itself, even with send_page_view off, so we do not count it
  // again. 'set' must come first, or that automatic hit carries the full address.
  gtag('set', pageParams());
  gtag('js', new Date());
  gtag('config', gaId, { send_page_view: false });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
  document.head.appendChild(script);
}

export async function loadAnalytics(): Promise<string> {
  try {
    const res = await fetch('/api/insights/config');
    gaId = res.ok ? String((await res.json()).gaId || '') : '';
  } catch {
    gaId = '';
  }
  startGoogle();
  return gaId;
}

export function setConsent(choice: 'yes' | 'no') {
  try { localStorage.setItem(CONSENT_KEY, choice); } catch { /* private browsing: ask again next time */ }
  if (gaId) (window as any)[`ga-disable-${gaId}`] = choice !== 'yes';
  if (choice === 'yes') return startGoogle();
  // remove the cookies Google set earlier
  for (const name of document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => n.startsWith('_ga'))) {
    for (const domain of ['', `; domain=.${window.location.hostname}`]) document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
  }
}

function send(body: Params) {
  try {
    void fetch('/api/insights/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
  } catch {
    /* counting must never break the page */
  }
}

export function pageView(path: string) {
  if (path === lastPath || STAFF.test(path)) return;
  lastPath = path;
  let newVisit = false;
  try {
    newVisit = !sessionStorage.getItem('bb_visit');
    sessionStorage.setItem('bb_visit', '1');
  } catch {
    /* storage blocked: count the page, not the visit */
  }
  send({
    path: safePath(path),
    newVisit,
    referrer: newVisit ? document.referrer.split('?')[0] : '',
    campaign: newVisit ? new URLSearchParams(window.location.search).get('utm_source') || '' : ''
  });
  if (!loaded) return startGoogle();
  gtag('set', pageParams());
  gtag('event', 'page_view', pageParams());
}

export function track(event: string, params: Params = {}) {
  if (OWN_EVENTS.includes(event)) send({ event });
  if (!loaded || consent() !== 'yes') return;
  const name = event === 'membership_purchase' ? 'purchase' : event === 'contact' ? 'generate_lead' : event;
  gtag('event', name, { ...pageParams(), ...params });
}
