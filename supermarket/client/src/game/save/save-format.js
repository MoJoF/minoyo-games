// Формат сохранения магазина (этап 13, docs/11). Чистая логика без DOM и localStorage.
//
//   serializeGame(game) → обычные данные (JSON) всего магазина: сцены (расширения, оборудование с товаром,
//     предметы на полу, пятна), деньги, цены, скидки, развитие, репутация, день, сотрудники, план покупателей,
//     статистика, достижения, игрок.
//   restoreGame(data) → новая Game из данных; при любой ошибке — SaveError (сохранение повреждено).
//
// Решения пользователя 2026-12-07 (S13):
//   - покупатели и воры не сохраняются: взятый, но не оплаченный товар возвращается на полки;
//     план дня продолжается с сохранённого времени;
//   - сотрудники начинают задачу заново, коробка из рук сотрудника — на пол под ним.
// Не сохраняется: компьютер, меню, строительство, уведомления, касса игрока (он стоит на том же месте).

import { Game } from '../game.js';
import { isSkin } from '../player/player-session.js';
import { SCENE_ID } from '../world/scenes.js';
import { MAX_STARS } from '../economy/stars.js';
import { TUTORIAL_DONE, oldTutorialStep } from '../economy/tutorial.js';
import { MAX_HEARTS } from '../customers/regulars.js';
import { ROOM_IDS, syncRooms } from '../rooms/rooms.js';
import { BAKE_BATCH } from '../rooms/bakery.js';
import { EQUIPMENT_TYPES, MAX_SLOT_CAPACITY, objectTiles } from '../world/equipment-catalog.js';
import { CATEGORIES, getProduct, canSellOn, isBaked } from '../data/products.js';
import { UPGRADES } from '../economy/upgrades.js';
import { EVENT_TYPES, GOAL_TYPES } from '../economy/events.js';
import { BOX_CAPACITY, returnToShelves, totalCount } from '../items/stock.js';
import { RACK_CELLS } from '../items/rack.js';
import { ROLES } from '../staff/roles.js';
import { growScene } from '../building/expansion.js';
import { DAY_START_MINUTES, DAY_END_MINUTES } from '../economy/day-cycle.js';

/** Версия формата. Меняется при изменении структуры; старые версии переводятся migrate(). */
export const SAVE_VERSION = 1;

const DAY_PHASES = new Set(['closed', 'open', 'summary', 'defeat']);
const ITEM_KINDS = new Set(['box', 'goods', 'mop']);
/** Сцены, которых нет в сохранениях до 2026-12-24. */
const NEW_SCENES = new Set([SCENE_ID.BAKERY, SCENE_ID.CAFE]);

/** Сохранение повреждено или не подходит: загружать его как полноценное состояние нельзя (docs/11 §15). */
export class SaveError extends Error {}

const clone = (value) => structuredClone(value);

/** Робот-пылесос после загрузки начинает с базы. */
const withoutBot = ({ bot, ...object }) => object;

/** Коробка в руках сотрудника → на пол под ним (S13-3); предмет гостя — тоже. */
function staffDrops(game) {
  const drops = [];
  for (const m of game.staff.members) {
    if (m.carrying) drops.push({ sceneId: m.sceneId, item: { ...clone(m.carrying), x: Math.round(m.x), y: Math.round(m.y) } });
  }
  // Предметы в руках гостей мультиплеера (этап 14а) — тоже на пол: сохраняется только игрок Host.
  for (const s of (game.sessionList ?? []).slice(1)) {
    const p = s.player;
    if (s.carrying) drops.push({ sceneId: p.sceneId, item: { ...clone(s.carrying), x: Math.round(p.x), y: Math.round(p.y) } });
  }
  return drops;
}

/** Товар покупателей и воров, ещё не оплаченный и не вынесенный: вернётся на полки при загрузке (S13-3). */
function unpaidGoods(game) {
  const goods = [];
  for (const c of game.customers.customers) {
    for (const unit of [...(c.basket ?? []), ...(c.stolen ?? [])]) goods.push({ productId: unit.productId, unitCostCents: unit.unitCostCents });
  }
  return goods;
}

/** @returns {object} данные сохранения (без контрольной суммы — её добавляет хранилище) */
export function serializeGame(game) {
  const drops = staffDrops(game);
  const scenes = {};
  for (const [id, scene] of game.scenes) {
    scenes[id] = {
      objects: clone(scene.objects.map(withoutBot)),
      items: [...clone(scene.items ?? []), ...drops.filter((d) => d.sceneId === id).map((d) => d.item)],
      itemOrder: scene.itemOrder ?? 0,
      dirt: clone(scene.dirt ?? []),
    };
  }
  // Сохраняется игрок Host — первая сессия (в одиночной игре она единственная).
  const host = game.sessionList?.[0] ?? game;
  const p = host.player;
  return {
    version: SAVE_VERSION,
    objectIdsNext: game.objectIds.next,
    expansions: game.expansions,
    expansionsBy: { ...game.expansionsBy },
    scenes,
    unpaidGoods: unpaidGoods(game),
    player: { sceneId: p.sceneId, x: p.x, y: p.y, direction: p.direction, carrying: clone(host.carrying), skin: { ...p.skin } },
    ledger: {
      balanceCents: game.ledger.balanceCents,
      grossRevenueCents: game.ledger.grossRevenueCents,
      unitsSoldTotal: game.ledger.unitsSoldTotal,
      unitsSoldToday: game.ledger.unitsSoldToday,
      today: [...game.ledger.today],
    },
    market: [...game.market.entries].map(([id, e]) => ({ id, ...e })),
    discounts: { active: [...game.discounts.active], cancelledToday: [...game.discounts.cancelledToday] },
    progression: { level: game.progression.level, points: game.progression.points, upgrades: { ...game.progression.upgrades } },
    events: clone({ today: game.events.today, goal: game.events.goal }),
    reputation: {
      value: game.rep.value,
      hourEvents: [...game.rep.hourEvents],
      checkedHour: game.rep.checkedHour,
      penalizedToday: game.rep.penalizedToday,
      dayStartValue: game.rep.dayStartValue,
      missing: [...game.rep.missing],
    },
    day: { day: game.day.day, minutes: game.day.minutes, phase: game.day.phase },
    daySummary: clone(game.daySummary),
    defeat: clone(game.defeat),
    shopName: game.shopName ?? null,
    plan: clone(game.customers.plan),
    staff: {
      nextId: game.staff.nextId,
      slots: { ...game.staff.slots },
      members: game.staff.members.map((m) => ({
        id: m.id,
        role: m.role,
        name: m.name,
        pendingRole: m.pendingRole,
        skin: m.skin,
        salaryCents: m.salaryCents,
        raised: m.raised,
        efficiency: m.efficiency,
        hiredDay: m.hiredDay,
        hireSeq: m.hireSeq,
        sceneId: m.sceneId,
        x: m.x,
        y: m.y,
        direction: m.direction,
      })),
    },
    stats: clone({
      history: game.stats.history,
      customersServed: game.stats.customersServed,
      servedToday: game.stats.servedToday,
      thievesCaught: game.stats.thievesCaught,
      staffHired: game.stats.staffHired,
      dirtCleaned: game.stats.dirtCleaned,
      boxesTrashed: game.stats.boxesTrashed,
      discountsApplied: game.stats.discountsApplied,
      repaired: game.stats.repaired,
      unitsSpoiled: game.stats.unitsSpoiled,
      goalsDone: game.stats.goalsDone,
      coffeeSold: game.stats.coffeeSold,
      baked: game.stats.baked,
      cafeServed: game.stats.cafeServed,
      quarrelsCalmed: game.stats.quarrelsCalmed,
    }),
    achievements: [...game.achievements.earned],
    stars: { count: game.stars.count, cleanDays: game.stars.cleanDays },
    rooms: { ...game.rooms },
    regulars: clone(game.regulars.list),
    lesson: game.tutorial,
  };
}

// ---------- проверка целостности (docs/11 §15) ----------

function check(condition, message) {
  if (!condition) throw new SaveError(message);
}

const isInt = (n) => Number.isInteger(n);
const isCount = (n, max) => isInt(n) && n >= 0 && n <= max;

function checkProduct(id, where) {
  check(getProduct(id), `${where}: неизвестный товар ${id}`);
}

/** Партии совпадают с количеством, себестоимость — целые центы. */
function checkBatches(container, max, where) {
  check(isCount(container.count, max), `${where}: недопустимое количество ${container.count}`);
  check(Array.isArray(container.batches), `${where}: нет партий`);
  for (const b of container.batches) check(isCount(b.count, max) && b.count > 0 && isInt(b.unitCostCents) && b.unitCostCents >= 0, `${where}: неверная партия`);
  check(totalCount(container.batches) === container.count, `${where}: партии не сходятся с количеством`);
}

function checkBox(box, where) {
  checkBatches(box, BOX_CAPACITY, where);
  if (box.count > 0) checkProduct(box.productId, where);
}

function checkItem(item, where) {
  check(item && ITEM_KINDS.has(item.kind) && typeof item.id === 'string', `${where}: неизвестный предмет`);
  if (item.kind === 'box') checkBox(item, where);
  if (item.kind === 'goods') checkProduct(item.productId, where);
}

function checkEvents({ today, goal }) {
  if (today !== null) {
    check(today && EVENT_TYPES.includes(today.type), 'Событие дня');
    if (today.type === 'rush') check(isInt(today.from), 'Событие дня: время');
    if (today.type === 'inspection') check(isInt(today.at), 'Событие дня: время');
    if (today.type === 'holiday' || today.type === 'sale') check(Object.hasOwn(CATEGORIES, today.category), 'Событие дня: категория');
    if (today.type === 'wholesale') {
      checkProduct(today.productId, 'Событие дня');
      check(isCount(today.boxes, 100) && isCount(today.rewardCents, 1_000_000_000), 'Событие дня: заказ');
    }
  }
  check(goal && GOAL_TYPES.includes(goal.type) && isInt(goal.target) && isCount(goal.rewardCents, 1_000_000_000), 'Задание дня');
}

/** Звёзды, помещения, постоянные покупатели, обучение (пользователь 2026-12-24) — в старых сохранениях их нет. */
function checkShop({ stars, rooms, regulars, lesson }) {
  if (stars) check(isCount(stars.count, MAX_STARS) && stars.count > 0 && isCount(stars.cleanDays, 1_000_000), 'Звёзды');
  if (rooms) for (const id of ROOM_IDS) check(rooms[id] === undefined || typeof rooms[id] === 'boolean', `Помещение ${id}`);
  if (regulars) {
    check(Array.isArray(regulars), 'Постоянные покупатели');
    for (const r of regulars) {
      check(r && isCount(r.visits, 1_000_000) && isCount(r.hearts, MAX_HEARTS) && typeof r.gifted === 'boolean', 'Постоянный покупатель');
      check(r.comesAt === null || isInt(r.comesAt), 'Постоянный покупатель: время');
      if (r.wish !== null) checkProduct(r.wish, 'Постоянный покупатель');
    }
  }
  check(lesson === undefined || isCount(lesson, TUTORIAL_DONE), 'Обучение');
}

/** Структура, версии, товары, количества, уникальность ID (docs/11 §15). Ошибка — SaveError. */
export function validateSave(data) {
  check(data && typeof data === 'object', 'Нет данных');
  check(data.version === SAVE_VERSION, `Неизвестная версия сохранения: ${data.version}`);
  check(isInt(data.objectIdsNext) && data.objectIdsNext > 0, 'Счётчик ID');
  check(isCount(data.expansions, 10_000), 'Расширения');
  check(data.expansionsBy && isCount(data.expansionsBy.hall, 10_000) && isCount(data.expansionsBy.warehouse, 10_000), 'Расширения по помещениям');
  check(data.expansionsBy.hall + data.expansionsBy.warehouse === data.expansions, 'Число расширений не сходится');
  const ids = new Set();
  const unique = (id, where) => {
    check(typeof id === 'string' && !ids.has(id), `${where}: ID ${id} повторяется`);
    ids.add(id);
  };
  for (const sceneId of Object.values(SCENE_ID)) {
    const scene = data.scenes?.[sceneId];
    if (!scene && NEW_SCENES.has(sceneId)) continue;
    check(scene && Array.isArray(scene.objects) && Array.isArray(scene.items) && Array.isArray(scene.dirt), `Сцена ${sceneId}`);
    for (const o of scene.objects) {
      const type = EQUIPMENT_TYPES[o.type];
      check(type && isInt(o.col) && isInt(o.row), `Объект ${o.id}: неизвестный тип или место`);
      unique(o.id, 'Объект');
      if (o.slots) {
        check(o.slots.length === type.slotCount, `Объект ${o.id}: число полок`);
        o.slots.forEach((s, i) => {
          const where = `Полка ${o.id}#${i}`;
          checkBatches(s, MAX_SLOT_CAPACITY, where);
          if (s.count > 0) {
            checkProduct(s.productId, where);
            check(canSellOn(s.productId, o.type), `${where}: товар не для этого стеллажа`);
          }
          if (s.assignedProductId) checkProduct(s.assignedProductId, where);
        });
      }
      check(o.breakAt === undefined || isInt(o.breakAt), `Объект ${o.id}: поломка`);
      check(o.broken === undefined || (Number.isFinite(o.broken) && o.broken >= 0), `Объект ${o.id}: поломка`);
      if (o.baking) check(isBaked(o.baking.productId) && isInt(o.baking.unitCostCents) && Number.isFinite(o.baking.left), `Печь ${o.id}`);
      if (o.ready) {
        unique(o.ready.id, 'Коробка');
        checkBatches(o.ready, BAKE_BATCH, `Печь ${o.id}`);
        check(isBaked(o.ready.productId), `Печь ${o.id}`);
      }
      if (o.cells) {
        check(o.cells.length === RACK_CELLS, `Стеллаж ${o.id}: число мест`);
        o.cells.forEach((box, i) => {
          if (!box) return;
          unique(box.id, 'Коробка');
          checkBox(box, `Стеллаж ${o.id}@${i}`);
        });
      }
    }
    for (const item of scene.items) {
      unique(item.id, 'Предмет');
      checkItem(item, `Предмет ${item.id}`);
      check(Number.isFinite(item.x) && Number.isFinite(item.y), `Предмет ${item.id}: место`);
    }
    for (const spot of scene.dirt) {
      unique(spot.id, 'Пятно');
      check(isInt(spot.col) && isInt(spot.row), `Пятно ${spot.id}`);
    }
  }
  if (data.player?.carrying) {
    unique(data.player.carrying.id, 'Предмет в руках');
    checkItem(data.player.carrying, 'Предмет в руках');
  }
  check(data.player && data.scenes[data.player.sceneId] && Number.isFinite(data.player.x) && Number.isFinite(data.player.y), 'Игрок');
  for (const g of data.unpaidGoods ?? []) checkProduct(g.productId, 'Неоплаченный товар');

  const l = data.ledger;
  check(l && isInt(l.balanceCents) && isInt(l.grossRevenueCents) && l.grossRevenueCents >= 0, 'Баланс');
  check(isCount(l.unitsSoldTotal, Number.MAX_SAFE_INTEGER) && isCount(l.unitsSoldToday, Number.MAX_SAFE_INTEGER), 'Продано');
  check(Array.isArray(l.today) && l.today.every(([, cents]) => isInt(cents)), 'Журнал дня');
  check(Array.isArray(data.market), 'Цены');
  for (const e of data.market) {
    checkProduct(e.id, 'Цена');
    check(isInt(e.purchasePriceCents) && e.purchasePriceCents > 0 && isInt(e.retailPriceCents) && e.retailPriceCents >= 0 && isCount(e.soldToday, Number.MAX_SAFE_INTEGER), `Цена ${e.id}`);
  }
  for (const [id, percent] of data.discounts?.active ?? []) {
    checkProduct(id, 'Скидка');
    check(isCount(percent, 100), `Скидка ${id}`);
  }
  check(isCount(data.progression?.level, 100) && isCount(data.progression?.points, 100), 'Развитие');
  // Улучшения и события (пользователь 2026-12-24) — в старых сохранениях их нет.
  const upgrades = data.progression.upgrades ?? {};
  check(typeof upgrades === 'object', 'Улучшения');
  for (const u of UPGRADES) check(upgrades[u.id] === undefined || isCount(upgrades[u.id], u.costs.length), `Улучшение ${u.id}`);
  if (data.events) checkEvents(data.events);
  checkShop(data);
  // Название магазина (14в) — необязательно: в старых сохранениях его нет. Длина — в символах, как в cleanText.
  check(data.shopName === undefined || data.shopName === null || (typeof data.shopName === 'string' && [...data.shopName].length <= 24), 'Название магазина');
  check(Number.isFinite(data.reputation?.value) && data.reputation.value >= 0 && data.reputation.value <= 100, 'Репутация');
  const d = data.day;
  check(d && isInt(d.day) && d.day >= 1 && DAY_PHASES.has(d.phase), 'День');
  check(Number.isFinite(d.minutes) && d.minutes >= DAY_START_MINUTES && d.minutes <= DAY_END_MINUTES, 'Время');
  // Итоги дня: нет или объект с оставшимся временем показа (16д: испорченное поле роняло игру после загрузки).
  const summary = data.daySummary;
  check(summary == null || (typeof summary === 'object' && Number.isFinite(summary.remaining)), 'Итоги дня');
  check(d.phase !== 'summary' || summary, 'Итоги дня: нет данных'); // без них экран итогов не закончится
  check(data.plan && Array.isArray(data.plan.schedule), 'План покупателей');
  check(data.staff && Array.isArray(data.staff.members) && isInt(data.staff.nextId), 'Сотрудники');
  for (const m of data.staff.members) {
    unique(m.id, 'Сотрудник');
    check(ROLES[m.role] && (m.pendingRole === null || ROLES[m.pendingRole]), `Сотрудник ${m.id}: должность`);
    check(isInt(m.salaryCents) && m.salaryCents > 0 && data.scenes[m.sceneId], `Сотрудник ${m.id}`);
  }
  check(data.stats && Array.isArray(data.stats.history), 'Статистика');
  check(Array.isArray(data.achievements), 'Достижения');
}

// ---------- восстановление ----------

/** Оборудование по сохранённым местам: клетки в пределах сцены, без наложений (целостность расстановки). */
function placeObjects(scene, objects) {
  for (const o of [...scene.objects]) {
    if (!EQUIPMENT_TYPES[o.type].passable) for (const t of objectTiles(o)) scene.map.unblock(t.col, t.row);
  }
  scene.objects = [];
  for (const o of objects) {
    if (!EQUIPMENT_TYPES[o.type].passable) {
      for (const t of objectTiles(o)) {
        // Стену не проверяем: настенный стеллаж законно стоит на клетке стены.
        check(scene.map.inBounds(t.col, t.row), `Объект ${o.id} вне помещения`);
        check(!scene.map.isBlocked(t.col, t.row), `Объект ${o.id} наложен на другой`);
        scene.map.block(t.col, t.row);
      }
    }
    scene.objects.push(o);
  }
}

/**
 * Новая игра из данных сохранения. Достижения, уже выполненные по статистике, начисляются без уведомлений
 * (docs/11 §14, docs/12 §9).
 * @returns {Game}
 */
export function restoreGame(data) {
  validateSave(data);
  const game = new Game();
  try {
    game.objectIds.next = data.objectIdsNext;
    game.expansions = data.expansions;
    // Сначала улучшения: от них зависит вместимость полок.
    const { level, points, upgrades } = data.progression;
    Object.assign(game.progression, { level, points });
    for (const u of UPGRADES) game.progression.upgrades[u.id] = upgrades?.[u.id] ?? 0;
    if (data.events) Object.assign(game.events, clone({ today: data.events.today, goal: data.events.goal }));
    game.expansionsBy = { ...data.expansionsBy };
    for (const sceneId of Object.values(SCENE_ID)) {
      const scene = game.scenes.get(sceneId);
      for (let i = 0; i < (data.expansionsBy[sceneId] ?? 0); i += 1) growScene(scene, sceneId);
      if (!data.scenes[sceneId]) continue; // старое сохранение: помещение как новое
      const saved = clone(data.scenes[sceneId]);
      placeObjects(scene, saved.objects);
      scene.items = saved.items;
      scene.itemOrder = saved.itemOrder;
      scene.dirt = saved.dirt;
    }
    returnToShelves(game, data.unpaidGoods ?? []);

    const p = data.player;
    Object.assign(game.player, { sceneId: p.sceneId, x: p.x, y: p.y, prevX: p.x, prevY: p.y, direction: p.direction ?? 'down', isMoving: false });
    game.carrying = clone(p.carrying);
    // Старое сохранение: персонажа ещё не выбирали.
    if (isSkin(p.skin)) game.player.skin = { sheet: p.skin.sheet, index: p.skin.index };

    const l = data.ledger;
    Object.assign(game.ledger, { balanceCents: l.balanceCents, grossRevenueCents: l.grossRevenueCents, unitsSoldTotal: l.unitsSoldTotal, unitsSoldToday: l.unitsSoldToday });
    game.ledger.today = new Map(l.today);
    for (const e of data.market) {
      game.market.entries.set(e.id, { purchasePriceCents: e.purchasePriceCents, retailPriceCents: e.retailPriceCents, soldToday: e.soldToday, asked: e.asked ?? 0 });
    }
    game.discounts.active = new Map(data.discounts.active);
    game.discounts.cancelledToday = new Set(data.discounts.cancelledToday);
    const r = data.reputation;
    Object.assign(game.rep, { value: r.value, hourEvents: new Set(r.hourEvents), checkedHour: r.checkedHour, penalizedToday: r.penalizedToday, dayStartValue: r.dayStartValue, missing: new Set(Array.isArray(r.missing) ? r.missing.filter((id) => typeof id === 'string') : []) });
    Object.assign(game.day, data.day);
    game.daySummary = clone(data.daySummary);
    game.defeat = clone(data.defeat);
    game.shopName = typeof data.shopName === 'string' ? data.shopName : null;
    game.customers.plan = clone(data.plan);

    game.staff.nextId = data.staff.nextId;
    game.staff.slots = { ...game.staff.slots, ...data.staff.slots };
    game.staff.members = data.staff.members.map((m) => ({
      ...m,
      prevX: m.x,
      prevY: m.y,
      direction: m.direction ?? 'down',
      isMoving: false,
      walkDistance: 0,
      walk: null,
      carrying: null,
      task: null,
      seatedAt: null,
    }));

    Object.assign(game.stats, clone(data.stats));
    if (data.stars) Object.assign(game.stars, { count: data.stars.count, cleanDays: data.stars.cleanDays });
    for (const id of ROOM_IDS) game.rooms[id] = data.rooms?.[id] === true;
    syncRooms(game);
    for (const r of game.regulars.list) {
      const saved = data.regulars?.find((x) => x.id === r.id);
      if (saved) Object.assign(r, { visits: saved.visits, hearts: saved.hearts, wish: saved.wish, gifted: saved.gifted, comesAt: saved.comesAt });
    }
    // Старые сохранения: в tutorial — шаг прежнего обучения; нет и его — пройдено, если магазин уже работал.
    if (data.lesson !== undefined) game.tutorial = data.lesson;
    else if (data.tutorial !== undefined) game.tutorial = oldTutorialStep(data.tutorial);
    else game.tutorial = game.day.day > 1 || game.stats.customersServed > 0 ? TUTORIAL_DONE : 0;
    game.achievements.earned = new Set(data.achievements);
    // Старое сохранение: выполненное по статистике — сразу, без уведомлений.
    game.achievements.check(game);
  } catch (error) {
    if (error instanceof SaveError) throw error;
    throw new SaveError(`Не удалось восстановить магазин: ${error.message}`);
  }
  return game;
}
