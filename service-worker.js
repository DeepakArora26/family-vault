// Homekeep service worker — instant stale-while-revalidate app shell + asset + image caching
const CACHE = 'homekeep-v51';
const IMG_CACHE = 'familyvault-images-v35';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest?v=46',
  './icon-192.png?v=46',
  './icon-512.png?v=46',
  './icon-maskable-512.png?v=46',
  './icon-180.png?v=46',
  './favicon.png?v=46',
  './assets/homekeep-logo.svg',
  './assets/hero-family.jpg',
  './assets/avatar-boy.jpg',
  './assets/avatar-girl.jpg',
  './assets/avatar-man.jpg',
  './assets/avatar-woman.jpg',
  './assets/avatar-senior.jpg',
  './assets/empty-visits.jpg',
  './assets/empty-shield.jpg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL).catch(function () {}); }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        // Clean old cache versions (keep current + images)
        if (k !== CACHE && k !== IMG_CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return; // never cache writes

  var url = new URL(req.url);

  // Never cache the app's backend API (Apps Script) — always go to network.
  if (url.hostname.indexOf('script.google.com') >= 0 || url.hostname.indexOf('googleusercontent.com') >= 0) {
    return; // default network handling
  }

  // Navigations: stale-while-revalidate for instant launch like a native app.
  // Serve cached shell immediately while refreshing cache in the background.
  if (req.mode === 'navigate') {
    e.respondWith(
      caches.open(CACHE).then(function (cache) {
        return cache.match('./index.html').then(function (cached) {
          var net = fetch(req).then(function (resp) {
            if (resp && resp.ok) {
              cache.put('./index.html', resp.clone()).catch(function () {});
            }
            return resp;
          }).catch(function () { return cached; });
          return cached || net;
        });
      })
    );
    return;
  }

  // Same-origin assets + CDN libraries/fonts: cache-first, then network (and cache it).
  e.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (resp) {
        try {
          if (resp && (resp.ok || resp.type === 'opaque')) {
            var copy = resp.clone();
            var cacheToUse = (req.url.indexOf('data:') === 0 || /\.(jpg|jpeg|png|gif|webp|pdf)$/i.test(url.pathname)) ? IMG_CACHE : CACHE;
            caches.open(cacheToUse).then(function (c) { c.put(req, copy); });
          }
        } catch (err) {}
        return resp;
      }).catch(function () { return cached; });
    })
  );
});
