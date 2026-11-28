// Dawnbell no longer uses an offline cache. This worker replaces the old one
// (dawnbell-v9), clears its caches, removes itself and reloads open tabs so
// every phone picks up the newest game.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const tabs = await self.clients.matchAll({ type: 'window' });
      tabs.forEach((t) => t.navigate(t.url).catch(() => {}));
    })()
  );
});
