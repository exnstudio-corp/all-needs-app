// All Needs — service worker. Caches the app shell for installability and
// fast repeat loads; leaves API calls and cross-origin requests (Supabase
// storage images, Google Fonts, Font Awesome) alone so data always stays
// fresh and nothing gets stuck behind a stale cached response.
//
// v2 fixes a real "offline doesn't work" bug from v1: cache.addAll() is
// all-or-nothing — if even ONE of the listed files fails to fetch during
// install (a hiccup, a typo, anything), the WHOLE precache silently never
// happens and the service worker effectively runs with an empty cache
// forever, even though registration itself looked fine. Precaching each
// file individually so one failure can't sink the rest, and matching
// cached responses with {ignoreSearch:true} (some browsers/launchers
// append a query string to the installed app's start URL, which would
// otherwise miss an exact-match cache lookup) are the two changes that
// actually make offline work reliably.
const CACHE_NAME = 'all-needs-shell-v12';
const OFFLINE_URL = './offline.html';

const APP_SHELL = [
  './index.html',
  './dashboard.html',
  './offline.html',
  './404.html',
  './manifest.json',
  './dashboard-manifest.json',
  './css/style.css',
  './css/dashboard.css',
  './js/toast.js',
  './js/api.js',
  './js/whatsapp.js',
  './js/main.js',
  './js/dashboard.js',
  './js/ui-shell.js',
  './js/pwa.js',
  './js/push.js',
  './js/icons.js',
  './js/filters.js',
  './assets/logo.png',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // Promise.allSettled, not Promise.all/cache.addAll: one bad URL must
      // never abort caching of everything else.
      Promise.allSettled(
        APP_SHELL.map((url) =>
          cache.add(url).catch((err) => {
            console.warn('[sw] failed to precache', url, err);
          })
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Tries an exact match first (ignoring any query string), then falls back
// to matching just the pathname against every cached shell entry — covers
// a navigation whose URL doesn't exactly match any precached key (e.g. a
// bare "/" when only "./index.html" was cached).
async function matchShell(request) {
  const exact = await caches.match(request, { ignoreSearch: true });
  if (exact) return exact;

  const cache = await caches.open(CACHE_NAME);
  const keys = await cache.keys();
  const requestPath = new URL(request.url).pathname;
  const normalizedPath = requestPath === '/' ? '/index.html' : requestPath;
  const found = keys.find((k) => new URL(k.url).pathname === normalizedPath);
  return found ? cache.match(found) : undefined;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Only handle same-origin requests — everything else (Supabase Storage
  // images, Google Fonts, Font Awesome CDN) passes straight through.
  if (url.origin !== self.location.origin) return;

  // Never cache API calls — stock, pricing, and suggestions must stay live.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/.netlify/')) return;

  // Page navigations: try the network first (freshest shell), fall back to
  // the cached shell, then to the offline page if neither is available.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => matchShell(request).then((cached) => cached || caches.match(OFFLINE_URL, { ignoreSearch: true })))
    );
    return;
  }

  // Static assets (CSS/JS/icons): cache-first, refreshing the cache in the background.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

// ---- push notifications (delivered even when the app is closed) ----
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'All Needs';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: './assets/icon-192.png',
    badge: './assets/icon-192.png',
    tag: data.tag || 'all-needs',
    renotify: true,
    data: { url: data.url || './dashboard.html' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './dashboard.html';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const client of list) {
      if ('focus' in client) return client.focus();
    }
    return self.clients.openWindow(url);
  }));
});
