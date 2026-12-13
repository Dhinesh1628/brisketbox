import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as Crypto from 'expo-crypto';
import { googleAuth } from '../config';

WebBrowser.maybeCompleteAuthSession();

const WEB_NONCE_KEY = 'brisketbox_google_nonce';
const toB64Url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));

function verifyIdTokenNonce(idToken: string, expectedNonce: string): void {
  try {
    const payload = JSON.parse(fromB64Url(idToken.split('.')[1]));
    if (payload.nonce !== expectedNonce) throw new Error('mismatch');
  } catch {
    throw new Error('Google sign-in could not be verified. Please try again.');
  }
}

/** On Web, consumes an id_token returned via full-page redirect (?id_token=...). */
export function consumeWebGoogleCallback(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const search = new URLSearchParams(window.location.search);
  const idToken = search.get('id_token');
  if (!idToken) return null;

  const expectedNonce = window.sessionStorage?.getItem(WEB_NONCE_KEY) || '';
  window.sessionStorage?.removeItem(WEB_NONCE_KEY);
  try {
    window.history.replaceState({}, '', '/');
  } catch {}
  if (!expectedNonce) return null;
  try {
    verifyIdTokenNonce(idToken, expectedNonce);
    return idToken;
  } catch {
    return null;
  }
}

/** Opens Google sign-in in a browser sheet/popup and returns the Google ID token for the BrisketBox server. */
export async function signInWithGoogle(): Promise<string> {
  const returnUrl = Linking.createURL('google-auth');
  const nonce = Crypto.randomUUID();
  const state = toB64Url(JSON.stringify({ r: returnUrl, n: nonce }));

  const query = Object.entries({
    client_id: googleAuth.clientId,
    redirect_uri: googleAuth.redirectUri,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce,
    state,
    prompt: 'select_account',
  })
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${query}`;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.sessionStorage?.setItem(WEB_NONCE_KEY, nonce);
    } catch {}

    const callbackOrigin = new URL(googleAuth.redirectUri).origin;
    const popup = window.open(authUrl, 'brisketbox_google_auth', 'width=500,height=650');
    if (!popup) {
      // Popup blocked: use full-page redirect; consumeWebGoogleCallback() picks it up on return.
      window.location.assign(authUrl);
      return new Promise(() => {});
    }

    return new Promise<string>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        window.removeEventListener('message', onMessage);
        clearInterval(pollTimer);
      };
      const onMessage = (event: MessageEvent) => {
        if (event.origin !== callbackOrigin) return;
        const data = event.data as { type?: string; id_token?: string; error?: string } | null;
        if (!data || data.type !== 'BRISKETBOX_GOOGLE_AUTH') return;
        settled = true;
        cleanup();
        try {
          popup.close();
        } catch {}
        if (data.error) return reject(new Error('Google sign-in was not completed.'));
        if (!data.id_token) return reject(new Error('Google did not return a sign-in token. Please try again.'));
        try {
          verifyIdTokenNonce(data.id_token, nonce);
          resolve(data.id_token);
        } catch (err) {
          reject(err);
        }
      };
      const pollTimer = setInterval(() => {
        if (settled) return;
        if (popup.closed) {
          settled = true;
          cleanup();
          reject(new Error('Google sign-in was cancelled.'));
        }
      }, 400);
      window.addEventListener('message', onMessage);
    });
  }

  const result = await WebBrowser.openAuthSessionAsync(authUrl, returnUrl);
  if (result.type !== 'success') throw new Error('Google sign-in was cancelled.');

  const params = (Linking.parse(result.url).queryParams || {}) as Record<string, string | undefined>;
  if (params.error) throw new Error('Google sign-in was not completed.');
  const idToken = params.id_token;
  if (!idToken) throw new Error('Google did not return a sign-in token. Please try again.');

  verifyIdTokenNonce(idToken, nonce);
  return idToken;
}
