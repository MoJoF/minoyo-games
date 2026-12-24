// Первый день шаг за шагом: что написать, куда показать стрелкой и что подсветить в компьютере.
// Сами шаги и награда — в игре (game/economy/tutorial.js). Чистая логика без DOM.

import { TUTORIAL_CUSTOMERS, TUTORIAL_DONE, TUTORIAL_STEPS } from '../game/economy/tutorial.js';
import { canSellOn } from '../game/data/products.js';
import { SCENE_ID } from '../game/world/scenes.js';
import { objectTiles } from '../game/world/equipment-catalog.js';
import { GAME_CONFIG } from '../core/config.js';

const TS = GAME_CONFIG.tileSize;
const isFullBox = (item) => item?.kind === 'box' && item.count > 0;

/** Место над предметом: середина его клеток и верхний край верхней. */
function aboveObject(scene, object) {
  const tiles = objectTiles(object);
  const cols = tiles.map((t) => t.col);
  const row = Math.min(...tiles.map((t) => t.row));
  return { sceneId: scene.id, x: ((Math.min(...cols) + Math.max(...cols) + 1) / 2) * TS, y: (row - 1.1) * TS };
}

function computer(game) {
  const office = game.scenes.get(SCENE_ID.OFFICE);
  return aboveObject(office, office.objects.find((o) => o.type === 'computer-desk'));
}

/** Ближайшая к игроку коробка с товаром. */
function nearestBox(game) {
  let best = null;
  for (const scene of game.scenes.values()) {
    for (const item of scene.items ?? []) {
      if (!isFullBox(item)) continue;
      const far = scene.id === game.player.sceneId ? Math.hypot(item.x - game.player.x, item.y - game.player.y) : 1e6;
      if (!best || far < best.far) best = { far, sceneId: scene.id, x: item.x, y: item.y - TS };
    }
  }
  return best;
}

/** Ближайшая полка, куда можно поставить этот товар. */
function shelfFor(game, productId) {
  const { player, hall } = game;
  const shelves = hall.objects
    .filter((o) => canSellOn(productId, o.type) && o.slots?.some((s) => s.count === 0 || s.productId === productId))
    .map((o) => aboveObject(hall, o));
  if (shelves.length === 0) return null;
  const far = (place) => Math.hypot(place.x - player.x, place.y - player.y);
  return player.sceneId === hall.id ? shelves.reduce((a, b) => (far(b) < far(a) ? b : a)) : shelves[0];
}

const STEPS = {
  order: (game) => ({ text: 'Закажите товар на компьютере', target: computer(game), tab: 'order', press: ['.goods-foot [data-action="checkout"]', '[data-action="more"]'] }),
  carry: (game) => ({ text: 'Возьмите коробку на улице', target: nearestBox(game) }),
  stock: (game) =>
    isFullBox(game.carrying)
      ? { text: 'Разложите товар по полкам', target: shelfFor(game, game.carrying.productId) }
      : { text: 'Возьмите коробку с товаром', target: nearestBox(game) },
  open: (game) => ({ text: 'Откройте магазин на компьютере', target: computer(game), tab: 'day', press: ['#workday-button'] }),
  serve: (game) => {
    if (game.cashier || game.staff.members.some((m) => m.role === 'cashier')) {
      return { text: `Обслужите покупателей: ${game.stats.customersServed} из ${TUTORIAL_CUSTOMERS}`, target: null };
    }
    return { text: 'Встаньте за кассу', target: aboveObject(game.hall, game.hall.objects.find((o) => o.type === 'checkout')) };
  },
};

/**
 * Текущий шаг или null — обучение пройдено.
 * @returns {{ text: string, target: { sceneId: string, x: number, y: number } | null, tab?: string, press?: string[] } | null}
 *   target — куда идти, точка мира; tab — раздел компьютера, press — что в нём нажать: первое доступное
 */
export function tutorialStep(game) {
  if (game.tutorial >= TUTORIAL_DONE || !game.player) return null;
  return STEPS[TUTORIAL_STEPS[game.tutorial].id](game);
}

/** Дверь, через которую идти из сцены в сцену: [откуда → куда]. */
const WAYS = {
  [SCENE_ID.HALL]: { [SCENE_ID.WAREHOUSE]: SCENE_ID.OFFICE },
  [SCENE_ID.WAREHOUSE]: { [SCENE_ID.HALL]: SCENE_ID.OFFICE },
  [SCENE_ID.BAKERY]: { [SCENE_ID.OFFICE]: SCENE_ID.HALL, [SCENE_ID.WAREHOUSE]: SCENE_ID.HALL },
  [SCENE_ID.CAFE]: { [SCENE_ID.OFFICE]: SCENE_ID.HALL, [SCENE_ID.WAREHOUSE]: SCENE_ID.HALL },
};

/** Куда показать стрелкой в этой сцене: сама цель или дверь к ней. */
export function pointIn(scene, target) {
  if (!target) return null;
  if (target.sceneId === scene.id) return target;
  const next = WAYS[scene.id]?.[target.sceneId] ?? target.sceneId;
  const door = scene.doors.find((d) => d.toScene === next);
  return door ? { sceneId: scene.id, x: (door.col + 0.5) * TS, y: (door.row - 0.25) * TS } : null;
}
