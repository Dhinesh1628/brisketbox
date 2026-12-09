import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as Crypto from 'expo-crypto';
import { googleAuth } from '../config';

WebBrowser.maybeCompleteAuthSession();

const toB64Url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));

/** Opens Google sign-in in a browser sheet and returns the Google ID token for the BrisketBox server. */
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

  const result = await WebBrowser.openAuthSessionAsync(`https://accounts.google.com/o/oauth2/v2/auth?${query}`, returnUrl);
  if (result.type !== 'success') throw new Error('Google sign-in was cancelled.');

  const params = (Linking.parse(result.url).queryParams || {}) as Record<string, string | undefined>;
  if (params.error) throw new Error('Google sign-in was not completed.');
  const idToken = params.id_token;
  if (!idToken) throw new Error('Google did not return a sign-in token. Please try again.');

  // The token must carry the one-time value this sign-in started with.
  try {
    const payload = JSON.parse(fromB64Url(idToken.split('.')[1]));
    if (payload.nonce !== nonce) throw new Error('mismatch');
  } catch {
    throw new Error('Google sign-in could not be verified. Please try again.');
  }
  return idToken;
}
