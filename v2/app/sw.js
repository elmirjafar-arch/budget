// Keeps the app on the phone so it opens instantly and offline: shows the saved copy at once and refreshes it in the background.
// The family's data does not go through here (it is kept by the app itself and synced with the database).
const CACHE = 'budget-v2-shell-1';
const SHELL = ['./', './index.html', './manifest.json', './backend.js', './ui.js', '../shared/readers.js', '../shared/logic.js', '../shared/import.js', '../../icon-192.png', '../../apple-touch-icon.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('budget-v2-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const lib = u.hostname === 'cdn.jsdelivr.net';                 // the database client library: versioned, never changes
  if (u.origin !== location.origin && !lib) return;              // database calls go straight to the network
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const key = e.request.mode === 'navigate' ? './index.html' : e.request;
    const saved = await c.match(key, { ignoreSearch: !lib });
    if (saved && lib) return saved;
    const fresh = fetch(e.request).then((r) => { if (r.ok) c.put(key, r.clone()); return r; }).catch(() => saved);
    return saved || fresh;
  }));
});
