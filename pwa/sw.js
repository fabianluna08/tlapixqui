/*
 * Service worker de la PWA: todo desde caché, nada desde la red.
 * Así la revisión funciona sin conexión y ningún enlace revisado sale del teléfono.
 * __VERSION__ y __ASSETS__ los rellena tools/build-pwa.mjs.
 */
/* global self, caches */
'use strict';
const CACHE = 'tlapixqui-__VERSION__';
const ASSETS = __ASSETS__;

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
