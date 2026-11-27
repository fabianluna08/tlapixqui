/*
 * Service worker de la PWA: todo desde caché, nada desde la red.
 * Así la revisión funciona sin conexión y ningún enlace revisado sale del teléfono.
 * __VERSION__ y __ASSETS__ los rellena tools/build-pwa.mjs.
 */
/* global self, caches */
'use strict';
const CACHE = 'tlapixqui-443228ed0938';
const ASSETS = [
  "./",
  "app.css",
  "app.js",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-96.png",
  "index.html",
  "linkcheck.js",
  "manifest.webmanifest",
  "privacidad.html",
  "engine/core/ns.js",
  "engine/data/clabe-banks.js",
  "engine/data/brands.js",
  "engine/data/hosting.js",
  "engine/core/normalize.js",
  "engine/core/detectors.js",
  "engine/core/psl.js",
  "engine/core/idn.js",
  "engine/core/bloom.js",
  "engine/data/psl-data.js",
  "engine/data/popular.js",
  "engine/data/threats-sample.js",
  "engine/data/threats-feed.js",
  "engine/data/dga-model.js",
  "engine/core/dga.js",
  "engine/core/reputation.js",
  "engine/core/policy.js",
  "THIRD_PARTY_NOTICES.txt"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tlapixqui-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // La share target llega como ./?text=… : se sirve el mismo index.html desde caché.
  e.respondWith(caches.open(CACHE).then((c) =>
    c.match(req, { ignoreSearch: req.mode === 'navigate' }).then((hit) => hit || fetch(req))));
});
