/* =========================================================
   Service worker — offline app shell for the mobile web app.
   Strategy: network-first for same-origin files (so updates are picked
   up when online) with cache fallback when offline.
   Cross-origin requests (Google Fonts, Google Sheets sync) are left alone.
   When you change app files, bump VERSION so installed phones refresh.
   ========================================================= */
var VERSION = 'fta-shell-v7';
var ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './js/seed-data.js',
  './js/files.js',
  './js/store.js',
  './js/ui.js',
  './js/charts.js',
  './js/gsheet-script.js',
  './js/gsheet.js',
  './js/app.js',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  var isPage = req.mode === 'navigate';
  var fallbackUrl = isPage ? './index.html' : req;

  event.respondWith(
    caches.open(VERSION).then(function (cache) {
      return fetch(req).then(function (res) {
        if (res && res.ok && (res.type === 'basic' || res.type === 'default')) {
          cache.put(req, res.clone()).catch(function () { /* storage full or unsupported */ });
        }
        return res;
      }).catch(function () {
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          if (isPage) {
            return cache.match('./index.html').then(function (page) {
              return page || new Response('Offline', { status: 503, statusText: 'Offline' });
            });
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        });
      });
    })
  );
});
