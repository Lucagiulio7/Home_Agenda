const PREFIX = 'agenda-casa-' + encodeURIComponent(self.registration.scope) + '-';
const CACHE = PREFIX + 'v28';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './mobile.css',
  './app.js',
  './style.css?v=28',
  './mobile.css?v=28',
  './app.js?v=28',
  './family.js',
  './family.js?v=28',
  './core.js',
  './core.js?v=28',
  './icons.js',
  './icons.js?v=28',
  './templates.js',
  './templates.js?v=28',
  './activities.js',
  './activities.js?v=28',
  './google.js',
  './google.js?v=28',
  './app-icon.svg',
  './app-icon.svg?v=28',
  './icon-192.png',
  './icon-192.png?v=28',
  './icon-512.png',
  './icon-512.png?v=28',
  './manifest.webmanifest',
  './manifest.webmanifest?v=28',
];
self.addEventListener('install', (e) =>
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS))),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('message', (e) => {
  if (e.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method !== 'GET' ||
    u.origin !== self.location.origin ||
    !ASSETS.some((p) => new URL(p, self.registration.scope).href === u.href)
  )
    return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((r) => {
        if (r.ok) caches.open(CACHE).then((c) => c.put(e.request, r.clone()));
        return r;
      })
      .catch(() => caches.match(e.request)),
  );
});
