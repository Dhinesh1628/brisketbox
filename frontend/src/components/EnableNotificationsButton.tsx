import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Share } from 'lucide-react';
import { api } from '../api';

type State = 'checking' | 'unsupported' | 'unavailable' | 'ios-install' | 'denied' | 'off' | 'on' | 'working';

// iPhone/iPad only support web push inside a site added to the Home Screen (iOS 16.4+).
const isIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);

const supported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function bufferToBase64Url(buf: ArrayBuffer | null | undefined) {
  if (!buf) return '';
  let bin = '';
  new Uint8Array(buf).forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

/**
 * "Enable notifications" toggle. Browsers only allow the permission prompt after a user click,
 * so this is a button rather than an automatic prompt. Hidden entirely when the browser has no
 * push support or the server has no push keys configured.
 */
export default function EnableNotificationsButton({ className = '', compactOnMobile = false }: { className?: string; compactOnMobile?: boolean }) {
  const [state, setState] = useState<State>('checking');
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  // Shown under the button: why enabling failed, or what the test send returned.
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cfg = await api.getPushPublicKey();
        if (cancelled) return;
        if (!cfg.enabled || !cfg.publicKey) return setState('unavailable');
        // In iPhone Safari push is unavailable until the site is opened from the Home Screen.
        if (isIOS() && !isStandalone()) return setState('ios-install');
        if (!supported()) return setState('unsupported');
        setPublicKey(cfg.publicKey);
        if (Notification.permission === 'denied') return setState('denied');
        const reg = await navigator.serviceWorker.getRegistration('/');
        let sub = reg ? await reg.pushManager.getSubscription() : null;
        // Server keys were changed since this device subscribed: the old subscription can never
        // receive pushes again, so replace it with one tied to the current key.
        if (sub && reg && bufferToBase64Url(sub.options?.applicationServerKey) !== cfg.publicKey) {
          await sub.unsubscribe().catch(() => {});
          sub = null;
          if (Notification.permission === 'granted') {
            sub = await reg.pushManager
              .subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(cfg.publicKey) })
              .catch(() => null);
          }
          if (!sub && !cancelled) {
            setMessage({ tone: 'error', text: 'Notification settings were updated on the server. Tap the bell once to turn notifications back on.' });
          }
        }
        if (sub) {
          // Re-send in case the server lost it or this browser is now used by another account.
          await api.subscribePush(sub.toJSON()).catch(() => {});
        }
        if (!cancelled) setState(sub ? 'on' : 'off');
      } catch {
        if (!cancelled) setState('unavailable');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const enable = async () => {
    if (!publicKey) return;
    setState('working');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return setState(permission === 'denied' ? 'denied' : 'off');
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
      await api.subscribePush(sub.toJSON());
      setState('on');
      setMessage({ tone: 'ok', text: 'Notifications on. Tap the bell and choose "Send test notification" to check.' });
    } catch (err: any) {
      console.warn('Enable notifications failed:', err);
      setState('off');
      setMessage({ tone: 'error', text: `Could not turn on notifications: ${err?.message || err}` });
    }
  };

  const sendTest = async () => {
    setShowMenu(false);
    setMessage({ tone: 'ok', text: 'Sending test notification…' });
    try {
      const r = await api.sendTestPush();
      if (!r.enabled) return setMessage({ tone: 'error', text: 'Push is not configured on the server.' });
      if (r.config && !r.config.keyPairMatches) {
        return setMessage({ tone: 'error', text: 'Server setup problem: VAPID_PRIVATE_KEY does not belong to VAPID_PUBLIC_KEY. Generate a new pair (both keys from the same run), set both in Vercel, redeploy, then reopen the app.' });
      }
      if (r.config && !r.config.subjectOk) {
        return setMessage({ tone: 'error', text: 'Server setup problem: VAPID_SUBJECT must be https://your-site or mailto:you@example.com.' });
      }
      if (r.subscriptions === 0) {
        setState('off');
        return setMessage({ tone: 'error', text: 'This device is not registered on the server. Tap the bell to enable notifications again.' });
      }
      const failed = r.results.filter(x => !x.ok);
      if (failed.length === 0) {
        return setMessage({ tone: 'ok', text: `Sent to ${r.results.length} device(s). It should appear within a few seconds. If not, check iPhone Settings → Notifications → BrisketBox.` });
      }
      const f = failed[0];
      setMessage({ tone: 'error', text: `Push service ${f.host} rejected it${f.statusCode ? ` (HTTP ${f.statusCode})` : ''}: ${f.message || 'unknown error'}` });
    } catch (err: any) {
      setMessage({ tone: 'error', text: `Test failed: ${err?.message || err}` });
    }
  };

  const disable = async () => {
    setShowMenu(false);
    setMessage(null);
    setState('working');
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await api.unsubscribePush(sub.endpoint).catch(() => {});
        await sub.unsubscribe();
      }
    } finally {
      setState('off');
    }
  };

  if (state === 'checking' || state === 'unsupported' || state === 'unavailable') return null;

  const base = `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${className}`;
  // In tight headers, show only the bell icon on phones; the text appears from the sm breakpoint up.
  const label = (text: string) => (compactOnMobile ? <span className="hidden sm:inline">{text}</span> : text);

  if (state === 'ios-install') {
    return (
      <span className="relative inline-flex">
        <button
          type="button"
          onClick={() => setShowIosHelp(v => !v)}
          aria-expanded={showIosHelp}
          aria-label="How to get notifications on iPhone"
          className={`${base} bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100`}
        >
          <Bell className="w-3.5 h-3.5" /> {label('Get alerts on iPhone')}
        </button>
        {showIosHelp && (
          <span role="note" className="fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-64 z-50 p-3 rounded-xl bg-white border border-gray-200 shadow-lg text-xs sm:text-[11px] font-medium text-gray-700 text-left leading-relaxed">
            iPhone sends notifications only from the Home Screen app:
            <span className="block mt-1.5">1. Tap <Share className="inline w-3.5 h-3.5 -mt-0.5" /> <b>Share</b> in Safari</span>
            <span className="block">2. Choose <b>Add to Home Screen</b></span>
            <span className="block">3. Open <b>BrisketBox</b> from the Home Screen, sign in, and tap <b>Enable notifications</b></span>
          </span>
        )}
      </span>
    );
  }

  if (state === 'denied') {
    return (
      <span aria-label="Notifications blocked" className={`${base} bg-gray-50 border-gray-200 text-gray-500 cursor-help`} title="Notifications are blocked. Allow them in your browser's site settings (lock icon next to the address bar).">
        <BellOff className="w-3.5 h-3.5" /> {label('Notifications blocked')}
      </span>
    );
  }
  const popover = 'fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72 z-50 p-3 rounded-xl bg-white border border-gray-200 shadow-lg text-xs sm:text-[11px] font-medium text-left leading-relaxed';
  const messageBox = message && (
    <span role="status" className={`${popover} ${message.tone === 'error' ? 'text-rose-700' : 'text-gray-700'}`}>
      {message.text}
      <button type="button" onClick={() => setMessage(null)} className="block mt-2 font-bold text-gray-500 underline cursor-pointer">Dismiss</button>
    </span>
  );

  if (state === 'on') {
    return (
      <span className="relative inline-flex">
        <button
          type="button"
          onClick={() => { setMessage(null); setShowMenu(v => !v); }}
          aria-expanded={showMenu}
          aria-label="Notifications on"
          className={`${base} bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100`}
          title="You'll get alerts even when this app is closed"
        >
          <BellRing className="w-3.5 h-3.5" /> {label('Notifications on')}
        </button>
        {showMenu && (
          <span role="menu" className={`${popover} flex flex-col gap-1.5`}>
            <button type="button" role="menuitem" onClick={sendTest} className="text-left px-2 py-1.5 rounded-lg hover:bg-gray-100 font-bold text-gray-800 cursor-pointer">Send test notification</button>
            <button type="button" role="menuitem" onClick={disable} className="text-left px-2 py-1.5 rounded-lg hover:bg-gray-100 font-bold text-rose-700 cursor-pointer">Turn off notifications</button>
          </span>
        )}
        {!showMenu && messageBox}
      </span>
    );
  }
  return (
    <span className="relative inline-flex">
      <button type="button" onClick={enable} disabled={state === 'working'} aria-label="Enable notifications" title="Get alerts even when this app is closed" className={`${base} bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100 disabled:opacity-60`}>
        <Bell className="w-3.5 h-3.5" /> {label(state === 'working' ? 'Enabling…' : 'Enable notifications')}
      </button>
      {messageBox}
    </span>
  );
}
