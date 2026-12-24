// Обучение шаг за шагом: что написать, куда показать стрелкой и что подсветить в компьютере.
// Сами шаги и награда — в игре (game/economy/tutorial.js). Чистая логика без DOM.

import { TUTORIAL_CUSTOMERS, TUTORIAL_DONE, TUTORIAL_STEPS } from '../game/economy/tutorial.js';
import { isDetainable } from '../game/security/theft.js';
import { productsOnShelves } from '../game/customers/customers.js';
import { TEXT } from '../texts.js';
import { canSellOn } from '../game/data/products.js';
import { SCENE_ID } from '../game/world/scenes.js';
import { objectTiles } from '../game/world/equipment-catalog.js';
import { GAME_CONFIG } from '../core/config.js';

const TS = GAME_CONFIG.tileSize;
const WORDS = TEXT.tutorial;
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

/** Вор — покупатель, стрелка над его головой. */
const aboveThief = (thief) => ({ sceneId: thief.sceneId, x: thief.x, y: thief.y - TS * 2 });

function exitDoor(game) {
  const tiles = game.hall.customerRoutes.exit;
  return { sceneId: game.hall.id, x: (tiles.reduce((sum, [col]) => sum + col, 0) / tiles.length + 0.5) * TS, y: Math.min(...tiles.map(([, row]) => row)) * TS };
}

/** Вор уже с товаром: ловить его важнее любого шага. */
function thiefWithGoods(game) {
  const thief = game.customers.thieves.find(isDetainable);
  return thief ? { text: WORDS.thiefStole, target: aboveThief(thief) } : null;
}

/** Полки пусты: заказать, взять коробку или разложить. */
function refill(game) {
  if (isFullBox(game.carrying)) return STEPS.stock(game);
  return nearestBox(game) ? STEPS.stock(game) : STEPS.order(game);
}

const STEPS = {
  order: (game) => ({ text: WORDS.order, help: WORDS.orderHelp, target: computer(game), tab: 'order', press: ['.goods-foot [data-action="checkout"]', '[data-action="more"]'] }),
  carry: (game) => ({ text: WORDS.carry, target: nearestBox(game) }),
  stock: (game) =>
    isFullBox(game.carrying)
      ? { text: WORDS.stock, target: shelfFor(game, game.carrying.productId) }
      : { text: WORDS.takeBox, target: nearestBox(game) },
  price: (game) =>
    productsOnShelves(game.hall) === 0
      ? refill(game)
      : { text: WORDS.price, help: WORDS.priceHelp, target: computer(game), tab: 'prices', press: ['[data-action="bulk"]', '[data-action="select-all"]'] },
  open: (game) => ({ text: WORDS.open, help: WORDS.openHelp, target: computer(game), tab: 'day', press: ['#workday-button'] }),
  serve: (game) => {
    if (!game.day.isOpen) return STEPS.open(game);
    const thief = thiefWithGoods(game);
    if (thief) return thief;
    if (game.cashier || game.staff.members.some((m) => m.role === 'cashier')) {
      return { text: WORDS.serve(game.stats.customersServed, TUTORIAL_CUSTOMERS), target: null };
    }
    return { text: WORDS.register, target: aboveObject(game.hall, game.hall.objects.find((o) => o.type === 'checkout')) };
  },
  thief: (game) => {
    if (!game.day.isOpen) return STEPS.open(game);
    const stole = thiefWithGoods(game);
    if (stole) return stole;
    const [thief] = game.customers.thieves;
    if (thief?.inside) return { text: WORDS.thiefHere, target: aboveThief(thief) };
    if (thief) return { text: WORDS.thiefSoon, target: exitDoor(game) };
    if (game.day.afterHours) return { text: WORDS.thiefTomorrow, target: computer(game), tab: 'day', press: ['#workday-button'] };
    return productsOnShelves(game.hall) === 0 ? refill(game) : { text: WORDS.thiefSoon, target: exitDoor(game) };
  },
  collect: (game) => {
    const goods = game.hall.items?.find((item) => item.kind === 'goods');
    return { text: WORDS.collect, target: goods ? { sceneId: game.hall.id, x: goods.x, y: goods.y - TS } : null };
  },
};

/**
 * Текущий шаг или null — обучение пройдено.
 * @returns {{ text: string, help?: string, target: { sceneId: string, x: number, y: number } | null, tab?: string, press?: string[] } | null}
 *   target — куда идти, точка мира; help — подробнее, в компьютере;
 *   tab — раздел компьютера, press — что в нём нажать: первое доступное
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
