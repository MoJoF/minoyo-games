// --- SERVICE WORKER: игра работает офлайн и ставится как приложение ---
// Стратегия «сначала сеть»: онлайн всегда берётся свежая версия и кладётся в кэш,
// без сети игра открывается из кэша. Поэтому при обновлении игры менять VERSION
// не обязательно — только если меняется список файлов.
const VERSION = 'arkanoid-v3.1';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './js/main.js',
  './js/config.js',
  './js/storage.js',
  './js/state.js',
  './js/effects.js',
  './js/sound.js',
  './js/music.js',
  './js/scoring.js',
  './js/bricks.js',
  './js/balls.js',
  './js/powerups.js',
  './js/boss.js',
  './js/physics.js',
  './js/render.js',
  './js/input.js',
  './js/editor.js',
  './js/custom-level.js',
  './js/online/net.js',
  './js/online/events.js',
  './js/online/session.js',
  './js/online/lobby.js',
  './js/layout.js',
  './js/ui.js',
  './js/game.js',
  './js/generator.js',
  './js/levels/index.js',
  './js/levels/w01-start.js',
  './js/levels/w02-retro.js',
  './js/levels/w03-anime.js',
  './js/levels/w04-space.js',
  './js/levels/w05-gaming.js',
  './js/levels/w06-cinema.js',
  './js/levels/w07-ocean.js',
  './js/levels/w08-fantasy.js',
  './js/levels/w09-internet.js',
  './js/levels/w10-cyber.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('arkanoid-') && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then(cache => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(cached => cached || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
