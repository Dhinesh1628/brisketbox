/** Sends a short crash report to our own server (shown in the server logs). No account data is included. */
let sent = 0;

export function reportError(message: string, source = 'window', stack = ''): void {
  if (sent >= 5) return; // a broken page can fail in a loop; five reports per visit is plenty
  sent += 1;
  try {
    const payload = JSON.stringify({ message, source, stack, page: window.location.pathname });
    const blob = new Blob([payload], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/client-errors', blob)) {
      void fetch('/api/client-errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true }).catch(() => {});
    }
  } catch {
    /* reporting must never cause another error */
  }
}

export function installErrorReporting(): void {
  window.addEventListener('error', (e) => reportError(e.message || 'Script error', 'window', e.error?.stack || ''));
  window.addEventListener('unhandledrejection', (e) => {
    const reason: any = e.reason;
    reportError(String(reason?.message || reason || 'Unhandled promise rejection'), 'promise', reason?.stack || '');
  });
}
