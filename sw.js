// Offline cache: every app file is precached; bump VERSION on each release.
const VERSION = 'cashview-1.6.5';
const FILES = ['./', 'index.html', 'accessibility.html', 'app.css', 'manifest.webmanifest', 'LICENSE.txt',
  'js/app.js', 'js/domain.js', 'js/classifier.js', 'js/lexicon.js', 'js/store.js', 'js/ui.js', 'js/screens.js', 'js/stats.js', 'js/tour.js', 'js/icons.js',
  'vendor/htm-preact.js', 'fonts/assistant_400.woff2', 'fonts/assistant_600.woff2', 'fonts/assistant_700.woff2', 'fonts/assistant_800.woff2',
  'fonts/frank_ruhl_700.woff2', 'fonts/frank_ruhl_900.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/icon.svg'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // Network first, so a new version shows up on the next open; the cache is the offline fallback.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
    if (res.ok && new URL(e.request.url).origin === location.origin) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((l) => (l[0] ? l[0].focus() : self.clients.openWindow('./'))));
});
