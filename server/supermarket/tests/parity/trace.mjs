// Запись для сверки двух симуляций: браузерной (games/supermarket/client/src/game) и серверной (src/sim).
//
//   node tests/parity/trace.mjs            — записать trace.jsonl заново (после изменения правил игры)
//   node tests/parity/trace.mjs --seed 5 --ops 9000 --out файл   — другая партия
//   node tests/parity/trace.mjs --dump 120 — состояние клиентской симуляции после 120-й строки: искать расхождение
//
// Боты играют в клиентскую симуляцию с заданными случайными числами: ходят, носят товар, стоят за кассой, строят,
// шлют команды, теряют связь; магазин сохраняется и загружается. Каждая строка — действие и хеш состояния после
// него. Тест tests/parity.rs повторяет те же действия в Rust и сверяет хеши.

import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? fallback : process.argv[at + 1];
};
const SEED = Number(arg('seed', 37));
const OPS = Number(arg('ops', 3500));
const DUMP = Number(arg('dump', 0));
const OUT = arg('out', fileURLToPath(new URL('./trace.jsonl', import.meta.url)));

/** mulberry32 — та же формула в src/sim/math.rs. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Симуляция берёт Math.random — подменяется до её загрузки. У ботов числа свои.
Math.random = mulberry32(SEED);
const random = mulberry32(SEED ^ 0x5eed);

const CLIENT = '../../../../games/supermarket/client/src/game';
const load = (path) => import(new URL(`${CLIENT}/${path}`, import.meta.url));
const { Game, LOCAL_SESSION_ID, moveIntent } = await load('game.js');
const { executeCommand } = await load('commands.js');
const { encodeNetState } = await load('save/net-state.js');
const { serializeGame, restoreGame } = await load('save/save-format.js');
const { PRODUCTS } = await load('data/products.js');
const { BREAKABLE_KINDS, EQUIPMENT_TYPES, objectTiles } = await load('world/equipment-catalog.js');
const { freeSeat } = await load('rooms/cafe.js');
const { ROLES } = await load('staff/roles.js');
const { canPlace, isObjectEmpty } = await load('world/world-objects.js');
const { UPGRADES } = await load('economy/upgrades.js');
const { isBroken } = await load('world/breakdowns.js');

const below = (n) => Math.floor(random() * n);
const pick = (list) => list[below(list.length)];
const chance = (p) => random() < p;
const between = (a, b) => a + below(b - a + 1);

// ---------- состояние ----------

/** Одинаковый текст с обеих сторон: ключи по алфавиту. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}

/** Состояние для клиентов без того, чего сервер не передаёт. */
function netState(game) {
  const state = encodeNetState(game);
  for (const c of state.customers.customers) delete c.walk;
  for (const o of state.scenes.hall.objects) if (o.bot) delete o.bot.walk;
  for (const m of state.staff.members) {
    delete m.walk;
    delete m.patrol;
    if (!m.task) continue;
    delete m.task.stocked;
    for (const key of ['objectId', 'cell']) if (m.task[key] === null) delete m.task[key];
  }
  return state;
}

const hash = (text) => createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 12);

// ---------- запись ----------

let game = new Game();
const lines = [];
let commandNumber = 0;
/** Намерения ботов: сессия → очередь { steps, intent }. */
const plans = new Map();

function hostAs(id) {
  const session = game.sessions.get(LOCAL_SESSION_ID);
  game.sessions.delete(LOCAL_SESSION_ID);
  session.id = id;
  game.sessions.set(id, session);
  game.focusId = id;
}

function record(op, ...values) {
  lines.push(JSON.stringify([op, ...values]));
  if (lines.length === DUMP) {
    console.log(canonical(netState(game)));
    process.exit(0);
  }
}

/** Компактная запись намерения; null — ничего не нажато. */
function pack(i) {
  const flags = [i.interactPressed, i.interactHeld, i.takePressed, i.takeHeld, i.pointClick, i.dropPressed, i.undoPressed, i.redoPressed];
  const bits = flags.reduce((sum, on, n) => sum + (on ? 1 << n : 0), 0);
  const full = [i.move.x, i.move.y, bits, i.switchDir, i.nav.x, i.nav.y, i.pointId, i.buildTile && [i.buildTile.col, i.buildTile.row]];
  while (full.length > 0 && !full.at(-1)) full.pop();
  return full;
}

function step(steps, intents) {
  for (let i = 0; i < steps; i += 1) game.update(1 / 20, new Map(intents));
  record('step', steps, [...game.sessions.keys()].map((id) => pack(intents.get(id))), hash(canonical(netState(game))));
}

function command(id, action, payload) {
  commandNumber += 1;
  // Иногда — повтор прежней команды: выполняться второй раз она не должна.
  const commandId = chance(0.03) ? `c${Math.max(1, commandNumber - between(1, 5))}` : `c${commandNumber}`;
  const result = executeCommand(game, id, { commandId, action, payload });
  delete result.stats; // не читается клиентом
  record('command', id, commandId, action, payload ?? null, canonical(result));
  return result;
}

function teleport(id, sceneId, col, row) {
  const p = game.sessions.get(id).player;
  p.placeAtTile(sceneId, col, row);
  record('teleport', id, sceneId, col, row);
}

function set(what, value) {
  if (what === 'money') game.ledger.balanceCents = value;
  if (what === 'minutes') game.day.minutes = value;
  if (what === 'reputation') game.rep.value = value;
  if (what === 'points') game.progression.points = value;
  if (what === 'events') Object.assign(game.events, structuredClone(value));
  if (what === 'broken') {
    const object = game.hall.objects.find((o) => o.id === value.id);
    delete object.breakAt;
    object.broken = value.seconds;
  }
  if (what === 'revenue') game.ledger.grossRevenueCents = value;
  if (what === 'sales') game.ledger.today.set('sales', value);
  if (what === 'stars') Object.assign(game.stars, value);
  if (what === 'day') game.day.day = value;
  if (what === 'lesson') game.tutorial = value;
  if (what === 'regular') Object.assign(game.regulars.list[value.index], { hearts: value.hearts, comesAt: value.comesAt });
  if (what === 'guest') Object.assign(game.customers.customers.find((c) => c.id === value.id), { state: 'to-cafe', timer: 0, seat: value.seat });
  if (what === 'quarrel') game.customers.quarrel = { ...value };
  record('set', what, value);
}

// ---------- боты ----------

const intentOf = (changes) => ({ ...moveIntent({ x: 0, y: 0 }), ...changes });
const plan = (id, steps, changes = {}) => plans.get(id).push({ steps, intent: intentOf(changes) });
/** Чаще — первые товары (на них сходятся заказы, цены и скидки) и по одному из остальных категорий. */
const FAVOURITES = [...PRODUCTS.slice(0, 5), ...['tomatoes', 'milk', 'cola', 'salami', 'pizza', 'chips', 'soap'].map((id) => PRODUCTS.find((p) => p.id === id))];
const productId = () => {
  const event = game.events.today;
  if (event?.type === 'wholesale' && chance(0.3)) return event.productId;
  return (chance(0.6) ? pick(FAVOURITES) : pick(PRODUCTS)).id;
};
const randomMove = () => (chance(0.6) ? pick([[1, 0], [-1, 0], [0, 1], [0, -1]]) : [random() * 2 - 1, random() * 2 - 1]);

function randomCommand(id) {
  const staff = game.staff.members;
  const memberId = staff.length > 0 && chance(0.95) ? pick(staff).id : 'staff-999999';
  const products = Array.from({ length: between(1, 5) }, productId);
  const roles = Object.keys(ROLES);
  const [action, payload] = pick([
    ['day.toggle'], ['day.toggle'], ['day.toggle'],
    ['computer.close'],
    ['build.enter', { sceneId: pick(['hall', 'hall', 'warehouse', 'office']), typeId: chance(0.6) ? null : pick([...Object.keys(EQUIPMENT_TYPES), 'нет']) }],
    ['build.enter', { sceneId: 'hall', typeId: null }],
    ['build.enter', { sceneId: 'hall', typeId: pick(['shelf-small', 'wall-shelf', 'checkout', 'veg-basket', 'veg-rack-scales', 'meat-fridge']) }],
    ['build.enter', { sceneId: 'hall', typeId: 'coffee-machine' }],
    ['build.enter', { sceneId: 'hall', typeId: pick(['meat-fridge', 'meat-semi-fridge', 'frozen-fridge', 'coffee-machine', 'robot-vacuum', 'video-camera']) }],
    ['room.open', { id: pick(['parking', 'bakery', 'cafe', 'нет']) }], ['room.open', { id: pick(['bakery', 'cafe']) }],
    ['build.enter', { sceneId: 'hall', typeId: 'bakery-case' }],
    ['staff.hire', { role: pick(['baker', 'barista', 'guard']) }],
    ['upgrade.buy', { id: chance(0.95) ? pick(UPGRADES).id : 'нет' }], ['upgrade.buy', { id: pick(UPGRADES).id }],
    ['upgrade.course'], ['event.deliver'], ['event.deliver'],
    ['expansion.buy', { sceneId: pick(['hall', 'warehouse', 'office']) }],
    ['order.place', { lines: products.map((p) => ({ productId: p, boxes: chance(0.9) ? between(0, 4) : between(-1, 120) })) }],
    ['order.place', { lines: products.map((p) => ({ productId: p, boxes: between(1, 3) })) }],
    // Под конец записи — заказы до предела в 500 коробок.
    ['order.place', { lines: products.map((p) => ({ productId: p, boxes: lines.length > OPS * 0.95 ? 99 : 2 })) }],
    ['box.buy'], ['box.buy'],
    ['price.set', { productId: productId(), cents: chance(0.9) ? between(0, 900) : pick([-1, 1.5]) }],
    ['price.percent', { productIds: products, percent: chance(0.9) ? between(50, 230) : pick([-5, 133.33]) }],
    ['price.percent', { productIds: PRODUCTS.map((p) => p.id), percent: 150 }],
    ['discount.apply', { productId: productId(), percent: chance(0.9) ? pick([5, 10, 15, 20, 25, 50]) : 7 }],
    ['discount.apply', { productId: productId(), percent: 20 }],
    ['discount.cancel', { productId: productId() }],
    ['staff.hire', { role: pick(roles) }], ['staff.hire', { role: pick(roles) }], ['staff.hire', { role: pick(roles) }],
    ['staff.fire', { id: memberId }],
    ['staff.raise', { id: memberId }],
    ['staff.rename', { id: memberId, name: pick(['Аня', '  Пётр   Иванович  Очень-Длинный ', '', '🙂🙂🙂🙂🙂🙂🙂🙂']) }],
    ['staff.role', { id: memberId, role: pick([...roles, 'boss']) }],
    ['menu.open', chance(0.5) ? {} : { force: chance(0.5) }],
    ['menu.open', { force: 1 }],
    ['menu.close'],
    ['нет.такой', {}],
  ]);
  return command(id, action, payload);
}

/** Клетка, с которой можно дотянуться до случайной цели. */
function someTarget() {
  const spots = [];
  for (const [sceneId, scene] of game.scenes) {
    for (const o of scene.objects) {
      const weight = { 'shelf-small': 3, 'wall-shelf': 3, 'warehouse-rack': 3, checkout: 4, 'computer-desk': 4, 'trash-can': 2, 'meat-fridge': 3, 'frozen-fridge': 2, 'bakery-case': 5, oven: game.rooms.bakery ? 4 : 1, 'cafe-table': 0, 'cafe-counter': 0 }[o.type] ?? 1;
      const t = pick([...objectTiles(o)]);
      for (let i = 0; i < weight + (isBroken(o) ? 8 : 0); i += 1) spots.push([sceneId, t.col, t.row + (o.type === 'checkout' ? -1 : 1)]);
    }
    for (const it of (scene.items ?? []).slice(-12)) spots.push([sceneId, Math.floor(it.x / 32), Math.floor((it.y - 8) / 32)]);
    for (const d of scene.dirt ?? []) for (let i = 0; i < 4; i += 1) spots.push([sceneId, d.col, d.row + pick([0, 1])]);
  }
  for (const c of game.customers.customers) {
    const at = [Math.floor(c.x / 32), Math.floor((c.y - 8) / 32)];
    if (c.stolen.length > 0) for (let i = 0; i < 12; i += 1) spots.push(['hall', ...at]);
    if (c.state === 'waiting') for (let i = 0; i < 6; i += 1) spots.push(['cafe', at[0], at[1] + 1]);
    if (c.id === game.customers.quarrel?.a) for (let i = 0; i < 25; i += 1) spots.push(['hall', ...at]);
  }
  return pick(spots);
}

function useTarget(id) {
  const session = game.sessions.get(id);
  const [sceneId, col, row] = someTarget();
  if (!game.scenes.get(sceneId).map.isSolid(col, row)) teleport(id, sceneId, col, row);
  plan(id, between(1, 3), chance(0.3) ? { move: { x: 0, y: -1 } } : {});
  if (chance(0.3)) plan(id, 1, { switchDir: pick([1, -1]) });
  if (chance(0.3)) plan(id, 1, { nav: { x: between(-1, 1), y: between(-1, 1) } });
  const candidates = session.interaction.candidates;
  if (candidates.length > 0 && chance(0.2)) plan(id, 1, { pointId: pick(candidates).id, pointClick: chance(0.5) });
  if (chance(0.35)) {
    plan(id, 1, { takePressed: true, takeHeld: true });
    plan(id, between(1, 90), { takeHeld: true });
  }
  plan(id, 1, { interactPressed: true, interactHeld: true });
  plan(id, chance(0.3) ? between(55, 85) : between(1, 20), { interactHeld: true });
  plan(id, between(1, 10));
}

function buildMore(id) {
  const build = game.sessions.get(id).build;
  const scene = game.scenes.get(build.sceneId);
  const { cols, rows } = scene.map;
  const typeId = build.typeId ?? build.held?.typeId;
  let at = { col: between(-1, cols), row: between(-1, rows) };
  if (typeId && chance(0.8)) {
    // Место, куда можно поставить.
    for (let i = 0; i < 40 && !canPlace(scene, typeId, at.col, at.row, { ignoreId: build.held?.id }).ok; i += 1) {
      at = { col: below(cols), row: below(rows) };
    }
  } else if (chance(0.8) && scene.objects.length > 0) {
    const empty = scene.objects.filter(isObjectEmpty);
    const [t] = [...objectTiles(pick(empty.length > 0 && chance(0.7) ? empty : scene.objects))];
    at = { col: t.col, row: t.row };
  }
  plan(id, 1, { buildTile: at });
  const press = pick(['interactPressed', 'interactPressed', 'interactPressed', 'takePressed', 'takePressed', 'undoPressed', 'redoPressed', 'dropPressed']);
  plan(id, 1, { [press]: true });
  if (press !== 'interactPressed' && chance(0.6)) for (const key of ['undoPressed', 'redoPressed', 'undoPressed']) plan(id, 1, { [key]: true });
  if (chance(0.2)) plan(id, between(1, 12), { move: { x: random() * 2 - 1, y: random() * 2 - 1 } });
  if (chance(0.1)) plan(id, 1, { nav: { x: between(-1, 1), y: between(-1, 1) } });
}

/** Чем занять бота, у которого кончился план. */
function choose(id) {
  const s = game.sessions.get(id);
  if (s.menuOpen) {
    if (chance(0.7)) command(id, 'menu.close');
    plan(id, between(1, 20), { move: { x: 1, y: 0 }, interactPressed: true });
  } else if (s.build) {
    buildMore(id);
    if (chance(0.05)) randomCommand(id);
  } else if (s.computerOpen) {
    for (let i = between(2, 8); i > 0; i -= 1) randomCommand(id);
    if (chance(0.5)) command(id, 'computer.close');
    plan(id, between(1, 6));
  } else if (s.cashier && chance(0.93)) {
    plan(id, 1, chance(0.8) ? { interactPressed: true } : { pointClick: true });
    plan(id, between(1, 8));
  } else if (chance(0.1)) {
    // За компьютер: большинство команд — оттуда.
    teleport(id, 'office', between(4, 5), 4);
    plan(id, 1);
    plan(id, 1, { interactPressed: true, interactHeld: true });
    plan(id, 1);
  } else if (chance(0.6)) {
    useTarget(id);
  } else if (chance(0.05)) {
    randomCommand(id);
    plan(id, between(1, 5));
  } else {
    if (chance(0.25)) plan(id, 1, { dropPressed: true });
    // Прогулка по улице: ёлки, фонари и скамейки не пускают.
    if (chance(0.3)) teleport(id, 'hall', between(20, 35), below(13));
    for (let i = between(1, 3); i > 0; i -= 1) {
      const [x, y] = randomMove();
      plan(id, between(2, 40), { move: { x, y } });
    }
  }
}

/** Редкие события комнаты и подсказки времени, чтобы за короткую запись прошло несколько дней. */
function roomEvent() {
  const ids = [...game.sessions.keys()];
  const guests = ids.slice(1);
  const event = random();
  if (event < 0.012 && ids.length < 4) {
    const id = `g${lines.length}`;
    game.addSession({ id, nickname: `Гость ${ids.length}`, order: ids.length });
    plans.set(id, []);
    record('add', id, `Гость ${ids.length}`, ids.length);
  } else if (event < 0.016 && guests.length > 0) {
    const id = pick(guests);
    game.removeSession(id);
    plans.delete(id);
    record('remove', id);
  } else if (event < 0.026) {
    const id = pick(ids);
    const offline = !game.sessions.get(id).offline;
    game.setSessionOffline(id, offline);
    record('offline', id, offline);
  } else if (event < 0.028) {
    const id = pick(ids);
    game.closeComputerOf(id);
    record('close', id);
  } else if (event < 0.043) {
    set('money', chance(0.25) ? between(0, 30_000) : between(0, 40) * 100_000 + between(0, 99));
  } else if (event < 0.047) {
    set('reputation', between(0, 100));
  } else if (event < 0.049) {
    set('revenue', between(0, 200) * 100_000);
    // Большая выручка за день: с неё берут налог.
    set('sales', between(0, 20_000_00));
  } else if (event < 0.0495) {
    set('points', between(0, 60));
  } else if (event < 0.0515) {
    const breakable = game.hall.objects.filter((o) => BREAKABLE_KINDS.has(EQUIPMENT_TYPES[o.type].kind) && !isBroken(o));
    if (breakable.length > 0) set('broken', { id: pick(breakable).id, seconds: pick([0, 55, 59]) });
  } else if (event < 0.0545) {
    // Событие, которое сейчас на что-нибудь повлияет: проверка вот-вот, оптовый заказ на то, что есть на складе.
    const at = Math.floor(game.day.minutes) + between(1, 5);
    const boxes = [...(game.scenes.get('warehouse').items ?? []), ...game.scenes.get('warehouse').objects.flatMap((o) => o.cells ?? [])];
    const full = boxes.filter((b) => b?.kind === 'box' && b.count === 32);
    const today = pick([
      { type: 'inspection', at, done: false },
      { type: 'inspection', at, done: false },
      { type: 'rain' },
      { type: 'rush', from: 900 },
      { type: 'holiday', category: pick(['regular', 'vegetables', 'dairy']) },
      { type: 'sale', category: pick(['regular', 'meat']) },
      ...(full.length > 0 ? [1, 2, 3].map(() => ({ type: 'wholesale', productId: pick(full).productId, boxes: between(1, 2), rewardCents: 9900, done: false })) : []),
    ]);
    set('events', { today, goal: { type: pick(['serve', 'sell', 'revenue', 'clean']), target: 1, rewardCents: 5000, done: false } });
  } else if (event < 0.057) {
    restart();
  } else if (event < 0.0585) {
    set('stars', { count: chance(0.6) ? 5 : between(1, 4), cleanDays: between(0, 12) });
  } else if (event < 0.0595) {
    set('day', game.day.day + between(1, 6));
  } else if (event < 0.063) {
    // Знакомый заходит прямо сейчас.
    set('regular', { index: below(8), hearts: between(0, 5), comesAt: Math.floor(game.day.minutes) });
  } else if (event < 0.071) {
    // Уходящий покупатель решает зайти в кафе.
    const guest = game.customers.customers.find((c) => c.state === 'leaving' && c.inside);
    const seat = freeSeat(game.customers.customers);
    if (guest && seat >= 0) set('guest', { id: guest.id, seat });
  } else if (event < 0.079) {
    const waits = (id) => ['queued', 'at-register'].includes(game.customers.customers.find((c) => c.id === id)?.state);
    const queue = [...game.customers.queues].find(([, ids]) => ids.length > 1 && waits(ids[0]) && waits(ids[1]));
    if (queue && !game.customers.quarrel) set('quarrel', { a: queue[1][0], b: queue[1][1], checkoutId: queue[0], left: pick([2, 30, 30]) });
  } else if (event < 0.087) {
    // Команды не вовремя и негодные.
    pick([
      () => command(pick(ids), 'menu.open', {}),
      () => command(pick(ids), 'menu.open', {}),
      () => command('нет', 'menu.open', {}),
      () => command(pick(ids), 'tutorial.skip'),
      () => set('lesson', between(3, 7)),
      () => command(pick(ids), 'player.skin', { sheet: pick(['male', 'female']), index: below(20) }),
      () => command(pick(ids), 'player.skin', pick([{ sheet: 'male', index: 20 }, { sheet: 'кот', index: 1 }, { sheet: 'female' }])),
      () => command(pick(ids), 'player.street', { decor: chance(0.5), holiday: chance(0.6) }),
      () => command(pick(ids), 'player.street', { decor: 1 }),
      () => command(pick(ids), 'menu.close', 'текст'),
      () => command(pick(ids), 'menu.close', [1]),
      () => command(pick(ids), 'price.set', { productId: 'нет', cents: 5 }),
      () => command(pick(ids), 'staff.fire', { id: 'x'.repeat(65) }),
      () => record('command', ids[0], '', 'menu.open', null, canonical(executeCommand(game, ids[0], { commandId: '', action: 'menu.open' }))),
    ])();
  }
  if (game.day.phase === 'open' && chance(0.012)) set('minutes', Math.min(1320, Math.floor(game.day.minutes) + between(20, 300)));
}

/** Сохранить и загрузить: гости заходят заново. */
function restart() {
  const text = JSON.stringify(serializeGame(game));
  const [host] = game.sessions.values();
  const guests = [...game.sessions.values()].slice(1);
  game = restoreGame(JSON.parse(text));
  hostAs(host.id);
  record('reload', host.id, hash(text), text.length, hash(canonical(netState(game))));
  plans.set(host.id, []);
  for (const { id, nickname, order } of guests) {
    game.addSession({ id, nickname, order });
    plans.set(id, []);
    record('add', id, nickname, order);
  }
}

// ---------- что встретилось ----------

/** Сколько шагов в партиях были такие покупатели и дела: по ним видно, что сверка чего-то стоит. */
const seen = new Map();

function look() {
  const now = new Set(game.customers.customers.map((c) => c.state));
  for (const c of game.customers.customers) if (c.says) now.add(`«${c.says.what}»`);
  for (const m of game.staff.members) if (m.task) now.add(`${m.task.type}:${m.task.step}`);
  if (game.customers.quarrel) now.add('quarrel');
  for (const category of ['tax', 'courses']) if (game.ledger.today.has(category)) now.add(category);
  if (game.stats.quarrelsCalmed > 0) now.add('calmed');
  for (const id of ['parking', 'bakery', 'cafe']) if (game.rooms[id]) now.add(id);
  for (const what of now) seen.set(what, (seen.get(what) ?? 0) + 1);
}

// ---------- партия ----------

hostAs('p1');
plans.set('p1', []);
record('start', SEED, hash(canonical(netState(game))));
set('money', 9_000_000);
while (lines.length < OPS) {
  roomEvent();
  for (const id of game.sessions.keys()) if (plans.get(id).length === 0) choose(id);
  const current = [...game.sessions.keys()].map((id) => [id, plans.get(id)[0]]);
  const steps = Math.min(...current.map(([, p]) => p.steps));
  step(steps, new Map(current.map(([id, p]) => [id, p.intent])));
  look();
  for (const [id, p] of current) {
    p.steps -= steps;
    if (p.steps === 0) plans.get(id).shift();
  }
  if (game.defeat && chance(0.1)) {
    // Игра окончена — новая партия на тех же случайных числах.
    game = new Game();
    hostAs('p1');
    plans.clear();
    plans.set('p1', []);
    record('new', hash(canonical(netState(game))));
    set('money', 9_000_000);
  }
}
writeFileSync(OUT, `${lines.join('\n')}\n`);
const rows = [...seen].sort().map(([what, times]) => `${what} ${times}`);
console.error(`${lines.length} строк, ${OUT}\nшагов, где было: ${rows.join(', ')}`);
