import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import { api } from '../api';

type State = 'checking' | 'unsupported' | 'unavailable' | 'denied' | 'off' | 'on' | 'working';

const supported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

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
export default function EnableNotificationsButton({ className = '' }: { className?: string }) {
  const [state, setState] = useState<State>('checking');
  const [publicKey, setPublicKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!supported()) return setState('unsupported');
      try {
        const cfg = await api.getPushPublicKey();
        if (cancelled) return;
        if (!cfg.enabled || !cfg.publicKey) return setState('unavailable');
        setPublicKey(cfg.publicKey);
        if (Notification.permission === 'denied') return setState('denied');
        const reg = await navigator.serviceWorker.getRegistration('/');
        const sub = reg ? await reg.pushManager.getSubscription() : null;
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
    } catch (err) {
      console.warn('Enable notifications failed:', err);
      setState('off');
    }
  };

  const disable = async () => {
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

  if (state === 'denied') {
    return (
      <span className={`${base} bg-gray-50 border-gray-200 text-gray-500 cursor-help`} title="Notifications are blocked. Allow them in your browser's site settings (lock icon next to the address bar).">
        <BellOff className="w-3.5 h-3.5" /> Notifications blocked
      </span>
    );
  }
  if (state === 'on') {
    return (
      <button type="button" onClick={disable} className={`${base} bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100`} title="You'll get alerts even when this tab is closed. Click to turn off.">
        <BellRing className="w-3.5 h-3.5" /> Notifications on
      </button>
    );
  }
  return (
    <button type="button" onClick={enable} disabled={state === 'working'} className={`${base} bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100 disabled:opacity-60`}>
      <Bell className="w-3.5 h-3.5" /> {state === 'working' ? 'Enabling…' : 'Enable notifications'}
    </button>
  );
}
