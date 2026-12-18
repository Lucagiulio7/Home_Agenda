// Cache only public same-origin build outputs, never authenticated API responses.
const VERSION = '33';
const PREFIX = 'agenda-casa-' + encodeURIComponent(self.registration.scope) + '-';
const SHELL_CACHE = PREFIX + 'shell-v' + VERSION;
const STATIC_CACHE = PREFIX + 'static-v' + VERSION;
const SHELL_ASSETS = [
  './index.html',
  './style.css?v=33',
  './mobile.css?v=33',
  './app.js?v=33',
  './family.js?v=33',
];
const STATIC_ASSETS = [
  './app-icon.svg?v=33',
  './icon-192.png?v=33',
  './icon-512.png?v=33',
  './manifest.webmanifest?v=33',
  './core.js?v=33',
  './icons.js?v=33',
  './templates.js?v=33',
  './activities.js?v=33',
  './google.js?v=33',
];
const ASSETS = [...SHELL_ASSETS, ...STATIC_ASSETS];
const absolute = (path) => new URL(path, self.registration.scope).href;
async function tellClients(type, details) {
  for (const client of await self.clients.matchAll({ includeUncontrolled: true }))
    client.postMessage({ type, version: VERSION, ...details });
}
async function publicResponse(path) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(absolute(path), {
      cache: 'no-store',
      signal: controller.signal,
      credentials: 'same-origin',
    });
    if (!response.ok || response.type === 'opaque') throw Error('Asset non disponibile');
    return response;
  } finally {
    clearTimeout(timer);
  }
}
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE),
        optional = await caches.open(STATIC_CACHE);
      const results = await Promise.allSettled(
        ASSETS.map(async (path) => {
          const response = await publicResponse(path);
          if (
            path === './index.html' &&
            !(await response.clone().text()).includes('app.js?v=' + VERSION)
          )
            throw Error('Versione della shell incoerente');
          await (SHELL_ASSETS.includes(path) ? shell : optional).put(absolute(path), response);
        }),
      );
      const missing = ASSETS.filter((_, index) => results[index].status === 'rejected');
      if (missing.some((path) => SHELL_ASSETS.includes(path))) {
        await Promise.all([caches.delete(SHELL_CACHE), caches.delete(STATIC_CACHE)]);
        await tellClients('PWA_INSTALL_FAILED', {
          message: 'Aggiornamento incompleto. La versione precedente resta disponibile.',
        });
        throw Error('Shell incompleta');
      }
      await tellClients('PWA_INSTALLED', { optionalMissing: missing.length });
    })(),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      await Promise.all(
        (await caches.keys())
          .filter((key) => key.startsWith(PREFIX) && ![SHELL_CACHE, STATIC_CACHE].includes(key))
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('message', (event) => {
  if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
});
self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url),
    scope = new URL(self.registration.scope);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;
  const navigation =
    request.mode === 'navigate' &&
    [scope.pathname, new URL('./index.html', scope).pathname].includes(url.pathname);
  if (navigation) {
    event.respondWith(
      (async () => {
        try {
          const response = await publicResponse(url.href);
          if ((await response.clone().text()).includes('app.js?v=' + VERSION))
            await (await caches.open(SHELL_CACHE)).put(absolute('./index.html'), response.clone());
          return response;
        } catch {
          return (
            (await (await caches.open(SHELL_CACHE)).match(absolute('./index.html'))) ??
            new Response('Agenda non disponibile offline: aprila una volta con una connessione.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }
      })(),
    );
    return;
  }
  // Live version checks and dynamic/external resources never enter this cache.
  if (!ASSETS.some((path) => absolute(path) === url.href)) return;
  const name = SHELL_ASSETS.some((path) => absolute(path) === url.href)
    ? SHELL_CACHE
    : STATIC_CACHE;
  event.respondWith(
    (async () => {
      const cache = await caches.open(name),
        cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await publicResponse(url.href);
        await cache.put(request, response.clone());
        return response;
      } catch {
        return new Response('Risorsa offline non disponibile', { status: 503 });
      }
    })(),
  );
});
