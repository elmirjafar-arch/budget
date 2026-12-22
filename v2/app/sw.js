// Keeps the app on the phone so it opens instantly and offline: shows the saved copy at once, checks for a newer
// version in the background, and tells the app when there is one (the app then reloads itself once).
// The family's data does not go through here (the app keeps it and syncs it with the database).
const CACHE = 'budget-v2-shell-8';
const SHELL = ['./', './index.html', './manifest.json', './backend.js', './ui.js', '../shared/readers.js', '../shared/logic.js', '../shared/import.js', '../brand/logo-light.svg', '../brand/logo-dark.svg', '../brand/app-icon-rounded.svg', '../brand/favicon.svg', '../brand/icon-192.png', './fonts/inter-latin-wght-normal.woff2', './fonts/inter-latin-ext-wght-normal.woff2', './fonts/inter-cyrillic-wght-normal.woff2', './fonts/inter-tight-latin-wght-normal.woff2', './fonts/inter-tight-latin-ext-wght-normal.woff2', './fonts/inter-tight-cyrillic-wght-normal.woff2', './fonts/fraunces-latin-wght-normal.woff2', './fonts/fraunces-latin-ext-wght-normal.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('budget-v2-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// the page that is opening may not be ready to listen yet, so say it a few times
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function tellUpdated() {
  for (const ms of [0, 1200, 3000, 6000]) {
    await wait(ms);
    const cs = await self.clients.matchAll({ type: 'window' });
    cs.forEach((c) => c.postMessage({ type: 'app-updated' }));
  }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const lib = u.hostname === 'cdn.jsdelivr.net';                 // the database client library: versioned, never changes
  if (u.origin !== location.origin && !lib) return;              // database calls go straight to the network
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const key = e.request.mode === 'navigate' ? './index.html' : e.request;
    const saved = await c.match(key, { ignoreSearch: !lib });
    if (saved && lib) return saved;
    const savedText = saved && !lib ? saved.clone().text() : null;   // read now: the saved copy's body is handed to the page below
    const fresh = fetch(e.request.mode === 'navigate' ? e.request.url : e.request, e.request.mode === 'navigate' ? { cache: 'no-cache', credentials: 'same-origin' } : { cache: 'no-cache' }).then(async (r) => {
      if (r.ok) {
        // a different app file than the one on the phone = a new version was published
        if (saved && !lib) {
          const [a, b] = await Promise.all([savedText, r.clone().text()]);
          // fetch every app file again before the app reloads, so new screens never meet an old data layer
          if (a !== b) { await c.put(key, r.clone()); await c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))).catch(() => {}); await tellUpdated(); return r; }
        }
        await c.put(key, r.clone());
      }
      return r;
    }).catch(() => saved);
    if (saved) { e.waitUntil(fresh); return saved; }
    return fresh;
  }));
});

// ---- push notifications (weekly & monthly report) ----
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'Budce', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Budce', { body: d.body || '', tag: d.tag || 'budget', data: { url: d.url || '/v2/app/' }, icon: '/v2/brand/icon-192.png', badge: '/v2/brand/badge-96.png' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/v2/app/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.location.origin + '/v2/app/')) { c.postMessage({ type: 'open', url }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
