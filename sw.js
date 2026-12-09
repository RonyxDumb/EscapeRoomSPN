// Service worker: makes the game installable and lets the app shell open offline.
// Bump VERSION whenever you publish changes, so phones download the new files.
const VERSION = 'erg-v1';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/monuments.js', 'js/firebase-config.js', 'js/vendor/firebase.js',
  'js/vendor/leaflet/leaflet.js', 'js/vendor/leaflet/leaflet.css',
  'data/monuments.json', 'assets/logo-fraccacreta.jpg', 'assets/eu-cofunded.jpg',
  'icons/icon-192.png', 'icons/icon-512.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Same-origin files: network first (always fresh when online), cache as fallback offline.
// Other hosts (Firebase, map tiles) are not touched.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
