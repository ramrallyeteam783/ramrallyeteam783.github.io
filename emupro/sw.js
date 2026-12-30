'use strict';
/* Émupro pour iPhone : garder l'app dans le téléphone, pour jouer sans internet.
   Changer V à chaque nouvelle version d'Émupro ; changer M seulement si les moteurs changent. */
var V = 'emupro-1.0', M = 'emupro-moteur-4.2.3';
var APP = ['./', 'emupro.css', 'commun.js', 'manette.js', 'jeu.js', 'app.js', 'manifest.json', 'icone-180.png', 'icone-192.png', 'licences.html'];
var OUTILS = ['moteur/emulator.css', 'moteur/src/emulator.js', 'moteur/src/storage.js', 'moteur/src/gamepad.js', 'moteur/src/GameManager.js', 'moteur/src/compression.js',
  'moteur/compression/extractzip.js', 'moteur/compression/extract7z.js', 'moteur/compression/libunrar.js', 'moteur/compression/libunrar.wasm'];
function neuf(u) { return new Request(u, { cache: 'reload' }); }

self.addEventListener('install', function (e) {
  e.waitUntil(Promise.all([
    caches.open(V).then(function (c) { return c.addAll(APP.map(neuf)); }),
    caches.open(M).then(function (c) { return Promise.all(OUTILS.map(function (u) { return c.match(u).then(function (r) { return r || c.add(neuf(u)); }); })); })
  ]).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (l) {
    return Promise.all(l.filter(function (n) { return n.indexOf('emupro-') === 0 && n !== V && n !== M; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url), base = new URL('./', self.location).pathname;
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || u.pathname.indexOf(base) !== 0) return;
  var bac = u.pathname.indexOf(base + 'moteur/') === 0 ? M : V;
  e.respondWith(caches.open(bac).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (r) {
      if (r) return r;
      return fetch(e.request).then(function (f) { if (f.ok && f.status === 200) c.put(e.request, f.clone()); return f; });
    });
  }));
});
