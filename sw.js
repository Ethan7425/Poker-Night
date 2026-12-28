// App-shell cache so the one-phone game keeps working with no signal.
// Network first: at an online table every phone must run the same version.
// The cache answers when the network fails or takes too long.
const CACHE_NAME = 'poker-night-v16';
const SLOW_MS = 3000;
const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './fonts/jost.woff2',
  './fonts/limelight.woff2',
  './fonts/yeseva-digits.woff2',
  './js/vendor/firebase-app-compat.js',
  './js/vendor/firebase-database-compat.js',
  './js/vendor/three.min.js',
  './js/vendor/qrcode.js',
  './js/config.js',
  './js/i18n.js',
  './js/state.js',
  './js/chips.js',
  './js/ui.js',
  './js/avatars.js',
  './js/toast.js',
  './js/sound.js',
  './js/sidepots.js',
  './js/cards.js',
  './js/dealer.js',
  './js/stats.js',
  './js/reducer.js',
  './js/store.js',
  './js/persistence.js',
  './js/bots.js',
  './js/net.js',
  './js/chips3d.js',
  './js/status.js',
  './js/result.js',
  './js/chat.js',
  './js/players.js',
  './js/screens/tournament.js',
  './js/screens/home.js',
  './js/screens/profile.js',
  './js/screens/setup.js',
  './js/screens/lobby.js',
  './js/screens/deal.js',
  './js/screens/handoff.js',
  './js/screens/turn.js',
  './js/screens/overview.js',
  './js/screens/live.js',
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
  const { request } = event;
  // Never touch the database connection, only our own files.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  const fromNetwork = fetch(request).then((response) => {
    if (response.status === 200) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
    }
    return response;
  });
  const fromCache = () => caches.match(request, { ignoreSearch: true });

  event.respondWith(
    Promise.race([
      fromNetwork,
      new Promise((resolve) => { setTimeout(() => fromCache().then((hit) => hit && resolve(hit)), SLOW_MS); }),
    ]).catch(() => fromCache().then((hit) => hit || Response.error())),
  );
});
