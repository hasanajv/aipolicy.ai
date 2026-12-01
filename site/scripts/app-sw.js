// The aipolicy app's service worker (installable web app; owner decision of 25 Nov 2026: no store apps). Written into the
// app build as /sw.js by scripts/app-postbuild.mjs, which replaces the two placeholders below. The website build has no
// service worker.
//
//   * Pages: network first. A page that has been opened is kept, so it still opens offline; a page never opened shows
//     the offline screen (/app/offline/). Record pages (?id=…) share one file, so the copy is matched without the query.
//   * Built files (/_astro/…, icons, fonts): cache first (their names change with every build).
//   * The API (/v1/, /v2/), the admin panel and other hosts are never cached: nothing personal is stored by the worker,
//     and figures are always live.
//   * Updates: a new build installs in the background and waits; the page shows "a new version is ready" and, when the
//     reader agrees, sends 'skip-waiting' and reloads. Old caches are removed when the new version takes over.
const VERSION = '__APP_SW_VERSION__';
const PRECACHE = __APP_PRECACHE__;
const PREFIX = 'aipolicy-app-';
const STATIC = `${PREFIX}static-${VERSION}`;
const PAGES = `${PREFIX}pages-${VERSION}`;
const OFFLINE = '/app/offline/';
const MAX_PAGES = 80;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== STATIC && k !== PAGES) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'skip-waiting') self.skipWaiting();
  if (e.data && e.data.type === 'version' && e.ports && e.ports[0]) e.ports[0].postMessage({ version: VERSION });
});

const trim = async () => {
  const c = await caches.open(PAGES);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - MAX_PAGES; i++) await c.delete(keys[i]);
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(v1|v2|admin|health)(\/|$)/.test(url.pathname) || url.pathname === '/sw.js') return;

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          e.waitUntil(caches.open(PAGES).then((c) => c.put(url.pathname, copy)).then(trim));
        }
        return res;
      } catch {
        return (await caches.match(url.pathname, { ignoreSearch: true })) || (await caches.match(OFFLINE)) || Response.error();
      }
    })());
    return;
  }

  if (/^\/(_astro|icons)\//.test(url.pathname) || /\.(woff2?|png|svg|webp|jpg|jpeg|ico)$/i.test(url.pathname) || url.pathname === '/manifest.webmanifest') {
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') { const copy = res.clone(); e.waitUntil(caches.open(STATIC).then((c) => c.put(req, copy))); }
      return res;
    })());
  }
});
