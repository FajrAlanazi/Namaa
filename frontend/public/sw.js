/* Namaa (نماء) offline service worker — precaches the whole app so it runs air-gapped after first load. */
const SCOPE = self.registration.scope;
let CACHE = 'namaa-v0';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const res = await fetch(new URL('precache-manifest.json', SCOPE), { cache: 'no-store' });
    const man = await res.json();
    CACHE = 'namaa-' + man.version;
    const cache = await caches.open(CACHE);
    await cache.addAll(man.files.map((f) => new URL(f, SCOPE).toString()));
    await cache.put(new URL('precache-manifest.json', SCOPE).toString(), new Response(JSON.stringify(man)));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const man = await (await caches.match(new URL('precache-manifest.json', SCOPE).toString()))?.json().catch(() => null);
    const keep = man ? 'namaa-' + man.version : null;
    await Promise.all(keys.filter((k) => k.startsWith('namaa-') && k !== keep).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      return await fetch(req);
    } catch (e) {
      if (req.mode === 'navigate') {
        const index = await caches.match(new URL('index.html', SCOPE).toString());
        if (index) return index;
      }
      throw e;
    }
  })());
});
