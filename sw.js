// App-shell cache so the banker screen keeps working with no signal at the
// table. Cache-first for everything we ship; bump CACHE_NAME to invalidate.
const CACHE_NAME = 'poker-night-v5';
const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/state.js',
  './js/chips.js',
  './js/ui.js',
  './js/avatars.js',
  './js/status.js',
  './js/sound.js',
  './js/sidepots.js',
  './js/reducer.js',
  './js/store.js',
  './js/persistence.js',
  './js/screens/tournament.js',
  './js/screens/setup.js',
  './js/screens/handoff.js',
  './js/screens/turn.js',
  './js/screens/overview.js',
  './js/screens/history.js',
  './js/screens/summary.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './sounds/handoff.wav',
  './sounds/check.wav',
  './sounds/raise.wav',
  './sounds/fold.wav',
  './sounds/award.wav',
  './sounds/blindup.wav',
  './sounds/chip.wav',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => cached);
    }),
  );
});
