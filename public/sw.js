/* ============================================================================
   ExNav Service Worker — App Shell & Approved Static Asset Caching
   Respects external map tile provider licensing: NEVER caches external map tiles
   (OSM, Google, OpenFreeMap). Only caches same-origin app shell & /tiles/ assets.
   ============================================================================ */

const CACHE_VERSION = 'v1';
const SHELL_CACHE = `exnav-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `exnav-assets-${CACHE_VERSION}`;

const SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
];

const EXTERNAL_TILE_HOSTS = [
  'tile.openstreetmap.org',
  'tiles.openfreemap.org',
  'mt0.google.com',
  'mt1.google.com',
  'mt2.google.com',
  'mt3.google.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_URLS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== ASSET_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept or cache external map tile providers (licensing & quota compliance)
  if (EXTERNAL_TILE_HOSTS.some((host) => url.hostname.endsWith(host))) {
    return;
  }

  // Never cache Supabase Auth or live REST/Realtime calls in SW (handled by offlineStore)
  if (url.hostname.includes('supabase.co')) {
    return;
  }

  // Only cache same-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // Navigation requests (SPA routes like /map, /stores, /exhibitions) -> network-first, fallback to /index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && !url.pathname.startsWith('/admin')) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/')))
    );
    return;
  }

  // Same-origin static assets (JS, CSS, SVG, locally-hosted /tiles/ or images) -> stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
