/* sw.js — Service worker: aplikasi bisa dibuka offline setelah kunjungan pertama.
 *
 * Strategi: stale-while-revalidate untuk berkas aplikasi (selalu cepat, dan
 * versi terbaru otomatis dipakai pada pembukaan berikutnya).
 * Naikkan CACHE_VERSION bila ingin memaksa pembersihan cache lama.
 */
var CACHE_VERSION = 'v6';
var CACHE = 'dokumentasi-pengiriman-' + CACHE_VERSION;
var ASSETS = [
  './',
  'index.html',
  'style.css',
  'script.js',
  'db.js',
  'photo.js',
  'pdf.js',
  'backup.js',
  'feedback.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys
        .filter(function (k) { return k.indexOf('dokumentasi-pengiriman-') === 0 && k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
      if (hit) {
        network.catch(function () { /* offline: pakai cache */ });
        return hit;
      }
      return network.catch(function () {
        return req.mode === 'navigate' ? caches.match('index.html') : Response.error();
      });
    })
  );
});
