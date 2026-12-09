import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { installErrorReporting } from './utils/reportError'
import { initPwa } from './utils/pwa'

installErrorReporting();
initPwa();

// Notification taps: the service worker asks an already-open window to go to the alert's page
// (e.g. /partner for a new order) when it cannot navigate the window itself (common on iOS).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.type !== 'brisketbox:navigate' || typeof data.url !== 'string') return;
    try {
      const target = new URL(data.url, window.location.origin);
      if (target.origin === window.location.origin && target.href !== window.location.href) {
        window.location.assign(target.href);
      }
    } catch {
      // ignore malformed URLs
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
