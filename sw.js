/* CS Pro DB service worker.
 * - App shell + player data are available offline.
 * - Portraits and flags are cached lazily after their first request.
 * - HTML is network-first; the player data file is network-first with a
 *   no-store request so a data refresh shows up on the next online load.
 * - Other JS/CSS uses stale-while-revalidate so an update is picked up
 *   without reinstalling the PWA.
 */
const CORE_CACHE = 'cs-pro-db-core-v2';
const IMAGE_CACHE = 'cs-pro-db-images-v1';
const INDEX_URL = './index.html';

const FLAGS = 'ae al ar asia at au az ba be bg br by ca ch cl cn co cr cz de dk dz ee es eu fi fr gb gt hk hr hu id il in iq is it jo kr kz lb li lt lu lv me mk mn mx my nam nl no nz pl ps pt py ro rs ru sam se sg sk sy th tn tr tw ua us uy uz vn xk za'.split(' ');

const CORE_ASSETS = [
  './index.html',
  './manifest.json',
  './assets/styles.css',
  './assets/app.js',
  './data/players.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  ...FLAGS.map((code) => `./assets/flags/${code}.png`),
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CORE_CACHE)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([CORE_CACHE, IMAGE_CACHE]);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(event, request));
    return;
  }

  if (request.destination === 'image' || /\/(players|coaches|flags)\//.test(url.pathname)) {
    event.respondWith(cacheFirstImage(request));
    return;
  }

  if (url.pathname.endsWith('/data/players.js')) {
    event.respondWith(networkFirstData(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(event, request));
});

async function networkFirst(event, request) {
  const cache = await caches.open(CORE_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      await cache.put(INDEX_URL, response.clone());
    }
    return response;
  } catch {
    const cached = await cache.match(INDEX_URL);
    if (cached) return cached;
    return new Response('CS Pro DB 当前离线，且应用外壳尚未缓存。', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function staleWhileRevalidate(event, request) {
  const cache = await caches.open(CORE_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    if (response && response.ok) {
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  }).catch(() => null);
  event.waitUntil(network);
  return cached || (await network) || Response.error();
}

async function networkFirstData(request) {
  const cache = await caches.open(CORE_CACHE);
  try {
    const response = await fetch(new Request(request, { cache: 'no-store' }));
    if (response && response.ok) {
      try {
        await cache.put(request, response.clone());
      } catch {
        // Serving fresh data is more important than an offline copy.
      }
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return Response.error();
  }
}

async function cacheFirstImage(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const cache = await caches.open(IMAGE_CACHE);
  const response = await fetch(request);
  if (response && response.ok) {
    try {
      await cache.put(request, response.clone());
    } catch {
      // Keep serving the image even if storage is full or blocked.
    }
  }
  return response;
}
