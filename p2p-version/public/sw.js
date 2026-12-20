// Network-first: every launch loads the newest code from the host.
// The cache is only a fallback, so the app still opens with no internet and no host.
const CACHE = 'drop-shell-v3';
const SHELL = ['./', 'index.html', 'settings.html', 'settings.js', 'app.js', 'style.css', 'manifest.webmanifest', 'vendor/qrcode.js', 'vendor/jsqr.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.svg', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(
    SHELL.map((u) => fetch(new URL(u, self.registration.scope), { cache: 'reload' }).then((r) => r.ok && c.put(new URL(u, self.registration.scope), r)).catch(() => {}))
  )));
});
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-store' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match(new URL('./', self.registration.scope)) : Response.error()))
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs[0]; return c ? c.focus() : self.clients.openWindow(self.registration.scope);
  }));
});
