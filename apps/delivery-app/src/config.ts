// Expo fills process.env.EXPO_PUBLIC_* in at build time.
declare const process: { env: Record<string, string | undefined> };

// The app talks to the live BrisketBox server. To test against a server on your own computer, set
// EXPO_PUBLIC_API_URL (for example http://192.168.1.10:5000/api) before starting Expo.
const LIVE_API = 'https://brisketbox.vercel.app/api';

export const config = {
  apiBaseUrl: (process.env.EXPO_PUBLIC_API_URL || LIVE_API).replace(/\/+$/, ''),
  appName: 'BrisketBox Fleet',
};
