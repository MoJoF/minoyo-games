// --- SERVICE WORKER: The Capture работает офлайн и ставится как приложение ---
// «Сначала сеть»: онлайн берётся свежая версия и кладётся в кэш, без сети — из кэша.
// VERSION меняем, только если меняется список файлов ниже.
const VERSION = 'capture-v53';

const PRECACHE = [
  '/capture/',
  '/capture/index.html',
  '/capture/manifest.webmanifest',
  '/capture/css/style.css',
  '/capture/js/main.js',
  '/capture/js/net.js',
  '/capture/js/netplay.js',
  '/capture/js/breakables.js',
  '/capture/js/range.js',
  '/capture/js/perf.js',
  '/capture/js/gamepad.js',
  '/capture/js/couch.js',
  '/capture/js/factory-foes.js',
  '/capture/js/gorn.js',
  '/capture/js/render-sim.js',
  '/capture/js/demo.js',
  '/capture/js/side.js',
  '/capture/js/pistons.js',
  '/capture/js/hooks.js',
  '/capture/js/render-fall.js',
  '/capture/js/render-gb.js',
  '/capture/js/teleports.js',
  '/capture/js/sboy.js',
  '/capture/js/dialogs.js',
  '/capture/js/texts.js',
  '/capture/js/orders.js',
  '/capture/js/patrol.js',
  '/capture/js/support.js',
  '/capture/js/caves.js',
  '/capture/js/layers.js',
  '/capture/js/fortress.js',
  '/capture/js/minibosses.js',
  '/capture/js/skirmish.js',
  '/capture/js/arenas.js',
  '/capture/js/under.js',
  '/capture/js/anvil.js',
  '/capture/js/render-anvil.js',
  '/capture/js/gallery.js',
  '/capture/js/modules.js',
  '/capture/js/sidequests.js',
  '/capture/js/worldquests.js',
  '/capture/js/music.js',
  '/capture/js/screen.js',
  '/capture/js/helpdrones.js',
  '/capture/js/factory.js',
  '/capture/js/render-factory.js',
  '/capture/js/render-pass.js',
  '/capture/js/pass.js',
  '/capture/js/depot.js',
  '/capture/js/render-depot.js',
  '/capture/js/boiler.js',
  '/capture/js/render-boiler.js',
  '/capture/js/render-forest.js',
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
  '/capture/images/persons/avatars/iskra.jpg',
  '/capture/images/persons/avatars/bor.jpg',
  '/capture/images/persons/avatars/gaika.jpg',
  '/capture/images/persons/avatars/ezh.jpg',
  '/capture/images/persons/avatars/strizh.jpg',
  '/capture/images/persons/avatars/soyka.jpg',
  '/capture/images/persons/avatars/buryi.jpg',
  '/capture/images/persons/avatars/tikhon.jpg',
  '/capture/images/persons/avatars/kronverk.jpg',
  '/capture/images/persons/avatars/gorn.jpg',
  '/capture/images/persons/avatars/sboy.jpg',
  '/capture/images/persons/avatars/pavel-gaydukov.jpg',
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
    // Кэш браузера пропускаем (no-cache — сверяемся с сервером, без изменений приходит короткий ответ 304):
    // иначе часть модулей могла приходить старой, а часть — новой. Переход по странице (navigate) — как есть.
    fetch(req.mode === 'navigate' ? req : new Request(req, { cache: 'no-cache' }))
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
