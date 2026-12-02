importScripts('./pwa-assets.js');

const scope = self.registration.scope;
const prefix = 'qd-movil:' + scope + ':';
const name = prefix + self.QD_OFFLINE.revision;
const index = new URL('index.html', scope).href;
const assets = new Set(self.QD_OFFLINE.files.map(path => new URL(path, scope).href));
const portraits = new URL('assets/players/', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Cache the canonical project URL. Cached redirected responses cannot
    // be replayed as documents for Chromium's navigation requests.
    const shell = await fetch(scope, { cache: 'reload', redirect: 'error' });
    if (!shell.ok || !(await shell.clone().text()).includes('./js/ui/app.js')) {
      throw new Error('No se pudo descargar el documento del juego.');
    }
    const cache = await caches.open(name);
    const core = [...assets].filter(url => !url.startsWith(portraits));
    await cache.addAll(core.map(url => new Request(url, { cache: 'reload' })));
    await cache.put(scope, shell);
    // Activate once the previous version's tabs have closed, so an open
    // match cannot fetch modules from two different release versions.
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== name) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!url.href.startsWith(scope)) return;
  url.search = '';
  url.hash = '';
  if (request.mode === 'navigate' && (url.href === scope || url.href === index)) {
    event.respondWith(caches.open(name).then(async cache => await cache.match(scope) ?? fetch(request)));
  } else if (assets.has(url.href)) {
    event.respondWith(caches.open(name).then(async cache => {
      const cached = await cache.match(url.href);
      if (cached) return cached;
      const loaded = await fetch(request);
      if (url.href.startsWith(portraits) && loaded.ok && !loaded.redirected) {
        await cache.put(url.href, loaded.clone()).catch(() => {});
      }
      return loaded;
    }));
  }
});
