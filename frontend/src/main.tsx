import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import './index.css'
import App from './App'

// Google OAuth Client ID loaded from Vite environment with production fallback
const GOOGLE_CLIENT_ID_FALLBACK = '938924164898-ch4lvils61jkqp39cfl23pn2rkgrfggp.apps.googleusercontent.com';
const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID_FALLBACK;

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
    <GoogleOAuthProvider clientId={googleClientId}>
      <App />
    </GoogleOAuthProvider>
  </StrictMode>,
)
