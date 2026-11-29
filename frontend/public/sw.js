/* BrisketBox service worker: Web Push notifications only (no offline caching). */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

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
