// --- SERVICE WORKER: весь сайт Minoyo Games — одно приложение (PWA), работает без интернета ---
// Ставится с главной страницы и обслуживает все игры: /capture/, /supermarket/, /arkanoid/, /monopoly/, /onoyo/.
// Стратегия «сначала сеть»: онлайн всегда берётся свежая версия и кладётся в кэш,
// без сети всё открывается из кэша. VERSION меняем, только когда меняется список файлов ниже
// (добавили или удалили файл в любой игре) — тогда новый список докачается при обновлении.
// Крупные картинки, которых нет в списке (арты и диалоги The Capture), кэшируются по мере игры.
const VERSION = 'minoyo-v12';

// Старые отдельные приложения игр: их кэши удаляем
const OLD_PREFIXES = ['capture-', 'arkanoid-', 'supermarket-paradise-'];

const PRECACHE = [
  // Главная: консоль с картриджами
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',

  // The Capture
  '/capture/',
  '/capture/index.html',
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
  '/capture/icons/apple-touch-icon.png',
  '/capture/js/wastes.js',
  '/capture/js/render-wastes.js',

  // Supermarket Paradise
  '/supermarket/',
  '/supermarket/index.html',
  '/supermarket/client/styles/main.css',
  '/supermarket/client/assets/fonts/PressStart2P-Regular.ttf',
  '/supermarket/client/assets/icons/icon-192.png',
  '/supermarket/client/assets/icons/icon-512.png',
  '/supermarket/client/assets/icons/icon-maskable-512.png',
  '/supermarket/client/assets/sprites/atlas.png',
  '/supermarket/client/assets/sprites/characters-male-walk.png',
  '/supermarket/client/assets/sprites/characters-female-walk.png',
  '/supermarket/client/assets/sprites/ui-box.png',
  '/supermarket/client/assets/sprites/extra.png',
  '/supermarket/client/src/main.js',
  '/supermarket/client/src/core/build-info.js',
  '/supermarket/client/src/core/loading-boot.js',
  '/supermarket/client/src/core/loading-screen.js',
  '/supermarket/client/src/core/config.js',
  '/supermarket/client/src/core/error-reporter.js',
  '/supermarket/client/src/core/error-watch.js',
  '/supermarket/client/src/core/fatal-error-screen.js',
  '/supermarket/client/src/core/user-messages.js',
  '/supermarket/client/src/core/game-loop.js',
  '/supermarket/client/src/core/service-worker-register.js',
  '/supermarket/client/src/game/data/products.js',
  '/supermarket/client/src/game/game.js',
  '/supermarket/client/src/game/interaction/demo-targets.js',
  '/supermarket/client/src/game/economy/orders.js',
  '/supermarket/client/src/game/economy/day-cycle.js',
  '/supermarket/client/src/game/economy/discounts.js',
  '/supermarket/client/src/game/economy/ledger.js',
  '/supermarket/client/src/game/economy/pricing.js',
  '/supermarket/client/src/game/economy/progression.js',
  '/supermarket/client/src/game/economy/sales.js',
  '/supermarket/client/src/game/customers/customers.js',
  '/supermarket/client/src/game/customers/flow.js',
  '/supermarket/client/src/game/customers/pathfinding.js',
  '/supermarket/client/src/game/notifications.js',
  '/supermarket/client/src/game/npc/walker.js',
  '/supermarket/client/src/game/staff/roles.js',
  '/supermarket/client/src/game/staff/staff.js',
  '/supermarket/client/src/game/security/theft.js',
  '/supermarket/client/src/game/cleaning/dirt.js',
  '/supermarket/client/src/game/reputation/reputation.js',
  '/supermarket/client/src/game/building/build-mode.js',
  '/supermarket/client/src/game/building/expansion.js',
  '/supermarket/client/src/game/items/floor-items.js',
  '/supermarket/client/src/game/items/rack.js',
  '/supermarket/client/src/game/items/stock.js',
  '/supermarket/client/src/game/items/stock-summary.js',
  '/supermarket/client/src/game/interaction/interaction-controller.js',
  '/supermarket/client/src/game/interaction/targets.js',
  '/supermarket/client/src/game/player/player.js',
  '/supermarket/client/src/game/player/player-session.js',
  '/supermarket/client/src/game/commands.js',
  '/supermarket/client/src/net/command-bus.js',
  '/supermarket/client/src/net/net-client.js',
  '/supermarket/client/src/net/delta.js',
  '/supermarket/client/src/net/protocol.js',
  '/supermarket/client/src/ui/connection-indicator.js',
  '/supermarket/client/src/game/save/net-state.js',
  '/supermarket/client/src/ui/room-screen.js',
  '/supermarket/client/src/ui/room-browser.js',
  '/supermarket/client/src/ui/chat.js',
  '/supermarket/client/src/game/player/walk-animation.js',
  '/supermarket/client/src/game/world/camera.js',
  '/supermarket/client/src/game/world/collision.js',
  '/supermarket/client/src/game/world/equipment-catalog.js',
  '/supermarket/client/src/game/world/scenes.js',
  '/supermarket/client/src/game/world/tile-map.js',
  '/supermarket/client/src/game/world/world-objects.js',
  '/supermarket/client/src/input/gamepad.js',
  '/supermarket/client/src/input/input-manager.js',
  '/supermarket/client/src/input/keyboard.js',
  '/supermarket/client/src/input/touch-joystick.js',
  '/supermarket/client/src/input/wheel.js',
  '/supermarket/client/src/input/pointer.js',
  '/supermarket/client/src/rendering/assets.js',
  '/supermarket/client/src/rendering/canvas-scale.js',
  '/supermarket/client/src/rendering/canvas-view.js',
  '/supermarket/client/src/rendering/interaction-renderer.js',
  '/supermarket/client/src/rendering/ui-container.js',
  '/supermarket/client/src/rendering/hud.js',
  '/supermarket/client/src/rendering/alarm-flash.js',
  '/supermarket/client/src/settings/settings-store.js',
  '/supermarket/client/src/settings/graphics-presets.js',
  '/supermarket/client/src/settings/fps-monitor.js',
  '/supermarket/client/src/core/perf-probe.js',
  '/supermarket/client/src/ui/computer-screen.js',
  '/supermarket/client/src/ui/build-panel.js',
  '/supermarket/client/src/ui/build-bar.js',
  '/supermarket/client/src/ui/discount-panel.js',
  '/supermarket/client/src/ui/warehouse-panel.js',
  '/supermarket/client/src/ui/achievements-screen.js',
  '/supermarket/client/src/ui/main-menu.js',
  '/supermarket/client/src/game/save/save-format.js',
  '/supermarket/client/src/game/save/save-store.js',
  '/supermarket/client/src/game/achievements/achievements.js',
  '/supermarket/client/src/audio/audio-context.js',
  '/supermarket/client/src/audio/lofi-music.js',
  '/supermarket/client/src/audio/sound-cues.js',
  '/supermarket/client/src/audio/sound-effects.js',
  '/supermarket/client/src/ui/finance-panel.js',
  '/supermarket/client/src/ui/development-panel.js',
  '/supermarket/client/src/game/economy/statistics.js',
  '/supermarket/client/src/ui/menu-navigation.js',
  '/supermarket/client/src/ui/pause-menu.js',
  '/supermarket/client/src/ui/settings-screen.js',
  '/supermarket/client/src/ui/touch-layout-editor.js',
  '/supermarket/client/src/ui/staff-panel.js',
  '/supermarket/client/src/ui/html.js',
  '/supermarket/client/src/ui/order-panel.js',
  '/supermarket/client/src/ui/price-panel.js',
  '/supermarket/client/src/rendering/pixel-shapes.js',
  '/supermarket/client/src/rendering/scene-renderer.js',
  '/supermarket/client/src/rendering/snow.js',
  '/supermarket/client/src/rendering/decor.js',
  '/supermarket/client/src/rendering/sprite-catalog.js',
  '/supermarket/client/src/rendering/sprite-draw.js',
  '/supermarket/client/src/rendering/sprite-sheet-view.js',
  '/supermarket/favicon.svg',

  // Арканоид
  '/arkanoid/',
  '/arkanoid/index.html',
  '/arkanoid/css/style.css',
  '/arkanoid/icons/icon.svg',
  '/arkanoid/icons/icon-192.png',
  '/arkanoid/icons/icon-512.png',
  '/arkanoid/icons/icon-maskable-512.png',
  '/arkanoid/icons/apple-touch-icon.png',
  '/arkanoid/js/main.js',
  '/arkanoid/js/config.js',
  '/arkanoid/js/storage.js',
  '/arkanoid/js/state.js',
  '/arkanoid/js/effects.js',
  '/arkanoid/js/sound.js',
  '/arkanoid/js/music.js',
  '/arkanoid/js/scoring.js',
  '/arkanoid/js/bricks.js',
  '/arkanoid/js/balls.js',
  '/arkanoid/js/powerups.js',
  '/arkanoid/js/boss.js',
  '/arkanoid/js/physics.js',
  '/arkanoid/js/render.js',
  '/arkanoid/js/input.js',
  '/arkanoid/js/editor.js',
  '/arkanoid/js/custom-level.js',
  '/arkanoid/js/online/net.js',
  '/arkanoid/js/online/events.js',
  '/arkanoid/js/online/session.js',
  '/arkanoid/js/online/lobby.js',
  '/arkanoid/js/layout.js',
  '/arkanoid/js/ui.js',
  '/arkanoid/js/game.js',
  '/arkanoid/js/generator.js',
  '/arkanoid/js/levels/index.js',
  '/arkanoid/js/levels/w01-start.js',
  '/arkanoid/js/levels/w02-retro.js',
  '/arkanoid/js/levels/w03-anime.js',
  '/arkanoid/js/levels/w04-space.js',
  '/arkanoid/js/levels/w05-gaming.js',
  '/arkanoid/js/levels/w06-cinema.js',
  '/arkanoid/js/levels/w07-ocean.js',
  '/arkanoid/js/levels/w08-fantasy.js',
  '/arkanoid/js/levels/w09-internet.js',
  '/arkanoid/js/levels/w10-cyber.js',

  // Монополия — Города мира (страница + стили + ES-модули + иконки)
  '/monopoly/',
  '/monopoly/index.html',
  '/monopoly/css/style.css',
  '/monopoly/js/main.js',
  '/monopoly/js/state.js',
  '/monopoly/js/data.js',
  '/monopoly/js/engine.js',
  '/monopoly/js/board.js',
  '/monopoly/js/panel.js',
  '/monopoly/js/modals.js',
  '/monopoly/js/render.js',
  '/monopoly/js/audio.js',
  '/monopoly/js/rules.js',
  '/monopoly/js/turn.js',
  '/monopoly/js/setup.js',
  '/monopoly/js/hooks.js',
  '/monopoly/js/field.js',
  '/monopoly/js/net.js',
  '/monopoly/js/fx.js',
  '/monopoly/js/achv.js',
  '/monopoly/js/auction.js',
  '/monopoly/js/trade.js',
  '/monopoly/js/bots.js',
  '/monopoly/icons/icon-192.png',
  '/monopoly/icons/icon-512.png',
  '/monopoly/icons/icon-maskable-512.png',

  // Onoyo
  '/onoyo/',
  '/onoyo/index.html',
  '/onoyo/css/style.css',
  '/onoyo/js/audio.js',
  '/onoyo/js/boons.js',
  '/onoyo/js/bot.js',
  '/onoyo/js/cast.js',
  '/onoyo/js/cine.js',
  '/onoyo/js/coop.js',
  '/onoyo/js/foes.js',
  '/onoyo/js/gl.js',
  '/onoyo/js/ground.js',
  '/onoyo/js/heroes.js',
  '/onoyo/js/hints.js', '/onoyo/js/forge.js', '/onoyo/js/smith.js',
  '/onoyo/js/hud.js',
  '/onoyo/js/inn.js',
  '/onoyo/js/input.js',
  '/onoyo/js/journal.js',
  '/onoyo/js/level.js',
  '/onoyo/js/main.js',
  '/onoyo/js/math.js',
  '/onoyo/js/menu.js',
  '/onoyo/js/models.js',
  '/onoyo/js/music.js',
  '/onoyo/js/net.js',
  '/onoyo/js/noon.js',
  '/onoyo/js/places.js',
  '/onoyo/js/places2.js',
  '/onoyo/js/places3.js',
  '/onoyo/js/run.js',
  '/onoyo/js/scenery.js',
  '/onoyo/js/sculpt.js',
  '/onoyo/js/sculptor.js',
  '/onoyo/js/show.js',
  '/onoyo/js/sim.js',
  '/onoyo/js/story.js',
  '/onoyo/js/synth.js',
  '/onoyo/js/tale.js',
  '/onoyo/js/tale2.js',
  '/onoyo/js/tale3.js',
  '/onoyo/js/text.js',
  '/onoyo/js/title.js',
  '/onoyo/js/wilds.js',
  '/onoyo/icons/icon.svg',
];

// Страница, которая открывается без сети, если нужной в кэше нет
const FALLBACKS = [
  ['/capture/', '/capture/index.html'],
  ['/supermarket/', '/supermarket/index.html'],
  ['/arkanoid/', '/arkanoid/index.html'],
  ['/monopoly/', '/monopoly/index.html'],
  ['/onoyo/', '/onoyo/index.html'],
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // По одному файлу: если какой-то не скачался, остальные всё равно сохранятся
    await Promise.allSettled(PRECACHE.map(async (url) => {
      const res = await fetch(url, { cache: 'reload' });
      if (res.ok) await cache.put(url, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k !== VERSION && (k.startsWith('minoyo-') || OLD_PREFIXES.some((p) => k.startsWith(p))))
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function fallbackFor(pathname) {
  for (const [prefix, page] of FALLBACKS) {
    if (pathname === prefix.slice(0, -1) || pathname.startsWith(prefix)) return page;
  }
  return '/index.html';
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.headers.has('range')) return; // звук и видео кусками — мимо кэша

  const navigate = req.mode === 'navigate';
  event.respondWith((async () => {
    try {
      const res = await (navigate ? fetch(req) : fetch(req, { cache: 'no-cache' }));
      if (res.ok && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (navigate) {
        const page = await caches.match(fallbackFor(url.pathname));
        if (page) return page;
      }
      throw err;
    }
  })());
});
