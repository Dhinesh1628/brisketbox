// Expo fills process.env.EXPO_PUBLIC_* in at build time.
declare const process: { env: Record<string, string | undefined> };

// The app talks to the live BrisketBox server. For testing against a server on your own computer, set
// EXPO_PUBLIC_API_URL (for example http://192.168.1.10:5000/api) before starting Expo.
const LIVE_API = 'https://brisketbox.vercel.app/api';

export const config = {
  apiBaseUrl: (process.env.EXPO_PUBLIC_API_URL || LIVE_API).replace(/\/+$/, ''),
  appName: 'BrisketBox',
  tagline: 'Freshness, Sealed with Flavour',
  // The server prices every order. These two only drive the "add Rs X for free delivery" hint, so they
  // match the website: Rs 40 delivery below Rs 499, free from Rs 499.
  freeDeliveryThreshold: 499,
  standardDeliveryFee: 40,
};

// The server sends photo paths like /images/products/prod_1.webp; the phone needs the full address.
export function assetUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (/^(https?:|data:)/i.test(path)) return path;
  return config.apiBaseUrl.replace(/\/api$/, '') + (path.startsWith('/') ? path : `/${path}`);
}

// Google sign-in. The client ID is the website's public one (the server only accepts tokens made for it).
// Google must list GOOGLE_REDIRECT_URI as an authorised redirect address for that client.
export const googleAuth = {
  clientId:
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
    '938924164898-ch4lvils61jkqp39cfl23pn2rkgrfggp.apps.googleusercontent.com',
  redirectUri: `${config.apiBaseUrl.replace(/\/api$/, '')}/auth/mobile-callback.html`,
};
