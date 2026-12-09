/*
 * BrisketBox service worker.
 *  - Web Push notifications.
 *  - Makes the site installable and shows a friendly page when the phone is offline.
 *  - Never caches pages, API answers or scripts, so every launch loads the latest version.
 */

// Change this when /offline.html changes so phones pick up the new copy.
const OFFLINE_CACHE = 'brisketbox-offline-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(OFFLINE_CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: 'reload' })))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('brisketbox-offline-') && n !== OFFLINE_CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// Only page navigations are handled: try the network, and show the offline page if it is unreachable.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.mode !== 'navigate') return;
  event.respondWith(
    fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error())
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'BrisketBox', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'BrisketBox';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || '/' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin)) {
        await client.focus().catch(() => {});
        if (client.url === target) return;
        // navigate() only works for pages this worker controls and can fail quietly on iOS;
        // also ask the page to navigate itself (handled in main.tsx).
        let navigated = false;
        if ('navigate' in client) {
          navigated = await client.navigate(target).then(c => Boolean(c), () => false);
        }
        if (!navigated) client.postMessage({ type: 'brisketbox:navigate', url: target });
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});
