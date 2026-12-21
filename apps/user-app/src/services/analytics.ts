import { Platform } from 'react-native';
import { config } from '../config';

/**
 * Anonymous counting for the admin Reports: which screens are opened and which steps people reach.
 * No account, device or advertising ID is sent, and nothing is stored on the phone. The server adds
 * one to a daily total, the same way it counts website visits (they show up as the source "app").
 */
export type AppEvent = 'add_to_cart' | 'begin_checkout' | 'purchase' | 'sign_up' | 'membership_purchase' | 'contact';

let lastPath = '';
let newVisit = true; // the first screen after the app opens counts as one visit

function send(body: Record<string, unknown>) {
  if (Platform.OS === 'web') return; // the website counts its own visitors
  try {
    void fetch(`${config.apiBaseUrl}/insights/hit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'BrisketBoxApp/1.0' },
      body: JSON.stringify(body),
    }).catch(() => {});
  } catch {
    /* counting must never break the app */
  }
}

/** Count one screen, using the website's address for the same page so both appear together. */
export function screenView(path: string) {
  if (!path || path === lastPath) return;
  lastPath = path;
  send({ path, newVisit, referrer: newVisit ? 'brisketbox-app' : '' });
  newVisit = false;
}

export function track(event: AppEvent) {
  send({ event });
}
