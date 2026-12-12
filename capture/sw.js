// --- SERVICE WORKER: The Capture работает офлайн и ставится как приложение ---
// «Сначала сеть»: онлайн берётся свежая версия и кладётся в кэш, без сети — из кэша.
// VERSION меняем, только если меняется список файлов ниже.
const VERSION = 'capture-v23';

const PRECACHE = [
  '/capture/',
  '/capture/index.html',
  '/capture/manifest.webmanifest',
  '/capture/css/style.css',
  '/capture/js/main.js',
  '/capture/js/net.js',
  '/capture/js/netplay.js',
  '/capture/js/range.js',
  '/capture/js/gamepad.js',
  '/capture/js/couch.js',
  '/capture/js/factory-foes.js',
  '/capture/js/gorn.js',
  '/capture/js/render-sim.js',
  '/capture/js/demo.js',
  '/capture/js/side.js',
  '/capture/js/teleports.js',
  '/capture/js/sboy.js',
  '/capture/js/dialogs.js',
  '/capture/js/modules.js',
  '/capture/js/sidequests.js',
  '/capture/js/worldquests.js',
  '/capture/js/music.js',
  '/capture/js/screen.js',
  '/capture/js/helpdrones.js',
  '/capture/js/factory.js',
  '/capture/js/render-factory.js',
  '/capture/js/terrain.js',
  '/capture/js/config.js',
  '/capture/js/state.js',
  '/capture/js/maps.js',
  '/capture/js/modes.js',
  '/capture/js/weapons.js',
  '/capture/js/world.js',
  '/capture/js/combat.js',
  '/capture/js/ai.js',
  '/capture/js/pve.js',
  '/capture/js/match.js',
  '/capture/js/missions.js',
  '/capture/js/campaign.js',
  '/capture/js/effects.js',
  '/capture/js/sound.js',
  '/capture/js/render.js',
  '/capture/js/input.js',
  '/capture/js/ui.js',
  '/capture/js/pwa.js',
  '/capture/icons/icon.svg',
  '/capture/icons/icon-192.png',
  '/capture/icons/icon-512.png',
  '/capture/icons/icon-maskable-512.png',
  '/capture/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('capture-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((cached) => cached || (req.mode === 'navigate' ? caches.match('/capture/index.html') : undefined)))
  );
});
