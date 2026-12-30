// Матч целиком: собирает правила из соседних файлов и даёт наружу три вещи: команды, шаг и чтение состояния.
// Состояние (match.state) — обычные данные без ссылок и функций: его можно сохранить и отправить по сети.
import { BUILDINGS, FORMS, RAIDS, RULES, TREE_WOOD, UNITS } from '../data/rules.js';
import { MAPS } from '../data/maps.js';
import { calculateDamage } from './battle.js';
import { changeStock, housing, lacks } from './economy.js';
import { createFields } from './field.js';
import { formationSlots, squadOffsets } from './formation.js';
import { buildGrid, footprint, labelAreas, nearestOpen, rectDistance, stamp } from './grid.js';
import { separate } from './movement.js';
import { checkPlace } from './placement.js';
import { raidStep } from './raiders.js';
import { nextRandom } from './random.js';
import { arrange, soldierStep, squadStep } from './soldiers.js';
import { buildTerrain } from './terrain.js';
import { assignWork, villagerStep } from './villagers.js';

const BUCKET = 4;           // сторона ячейки, по которым разложены люди для быстрого поиска соседей
const OK = { ok: true }, no = (why) => ({ ok: false, why });

const newBuilding = (id, kind, side, x, y, done) => ({ id, kind, side, x, y, hp: done ? BUILDINGS[kind].hp : Math.ceil(BUILDINGS[kind].hp * 0.2), done, work: 0, cool: 0, alarm: 0, queue: [] });
const newUnit = (id, kind, side, x, y) => ({ id, kind, side, x, y, px: x, py: y, hp: UNITS[kind].hp, act: 'idle', lx: 0, ly: 1, squad: 0, gx: x, gy: y, settled: false, cool: 0, target: null, job: 0, build: 0, enlist: null, load: null, wait: 0, spot: -1, flee: 0 });

/**
 * Начальное состояние матча.
 * @param {string} mapId - Имя карты из js/data/maps.js.
 * @param {number} seed - Зерно случайности.
 * @returns {object} Состояние для createMatch.
 */
export function newMatch(mapId, seed) {
  const map = MAPS[mapId], terrain = buildTerrain(map), s = {
    map: mapId, tick: 0, rng: seed | 0, nextId: 1, over: null, trees: Object.fromEntries(terrain.trees.map((c) => [c, TREE_WOOD])),
    sides: [{ stock: { ...RULES.start }, made: { wood: 0, food: 0 }, killed: 0, lost: 0, squads: 0 }, { stock: { wood: 0, food: 1, coins: 0 }, made: { wood: 0, food: 0 }, killed: 0, lost: 0, squads: 0 }],
    buildings: [], units: [], squads: [], shots: [], raid: { count: 0, next: RAIDS.first, warned: false },
  };
  s.buildings.push(newBuilding(s.nextId++, 'keep', 0, map.start.x, map.start.y, true), newBuilding(s.nextId++, 'tent', 1, map.camp.x, map.camp.y, true));
  const w = createMatch(s);
  for (let i = 0; i < RULES.villagers; i++) w.settle(0);
  w.world.muster(s.buildings[0], 'spearman', RULES.squadSize, 'army');
  for (const [kind, count] of Object.entries(RAIDS.guard(0))) w.world.muster(s.buildings[1], kind, count, 'guard');
  return s;
}

/**
 * Оживляет состояние матча.
 * @param {object} s - Состояние из newMatch или из проверенного сохранения. Меняется на месте.
 * @param {(event: string, payload: object) => void} [emit] - Куда сообщать о событиях.
 */
export function createMatch(s, emit = () => {}) {
  const terrain = buildTerrain(MAPS[s.map]), grid = buildGrid(terrain, s.trees, s.buildings), n = grid.n;
  let units = new Map(), buildings = new Map(), squads = new Map(), crews = new Map(), buckets = new Map(), areas = null, areasAt = 0;

  /** Справочники на один шаг: кто под каким номером и кто рядом. */
  function index() {
    units = new Map(s.units.map((u) => [u.id, u])); buildings = new Map(s.buildings.map((b) => [b.id, b])); squads = new Map(s.squads.map((q) => [q.id, q]));
    crews = new Map(s.squads.map((q) => [q.id, []])); buckets = new Map();
    for (const u of s.units) { crews.get(u.squad)?.push(u); const key = Math.floor(u.y / BUCKET) * 1000 + Math.floor(u.x / BUCKET); const b = buckets.get(key); if (b) b.push(u); else buckets.set(key, [u]); }
  }
  const living = (o) => (o && o.hp > 0 ? o : null);

  /** Мир: то, чем пользуются файлы жителей, бойцов и налётчиков. */
  const w = {
    s, grid, emit, fields: createFields(grid),
    unit: (id) => living(units.get(id)), building: (id) => living(buildings.get(id)), squad: (id) => squads.get(id),
    target: (link) => (link.unit ? w.unit(link.unit) : w.building(link.building)),
    members: (id) => (crews.get(id) ?? []).filter((u) => u.hp > 0),
    keep: (side) => s.buildings.find((b) => b.side === side && b.kind === 'keep' && b.hp > 0),
    cellOf: (o) => Math.floor(o.y) * n + Math.floor(o.x),
    goalOf: (b) => { const { size } = BUILDINGS[b.kind]; return { key: `b${b.id}`, x: b.x, y: b.y, size, cells: () => footprint(b.x, b.y, size, n) }; },
    areas() { if (areasAt !== grid.version) { areas = labelAreas(grid); areasAt = grid.version; } return areas; },
    /** Живые люди не дальше r от точки. */
    near(x, y, r) {
      const found = [];
      for (let j = Math.floor((y - r) / BUCKET); j <= Math.floor((y + r) / BUCKET); j++) for (let i = Math.floor((x - r) / BUCKET); i <= Math.floor((x + r) / BUCKET); i++) {
        for (const u of buckets.get(j * 1000 + i) ?? []) if (u.hp > 0 && (u.x - x) ** 2 + (u.y - y) ** 2 <= r * r) found.push(u);
      }
      return found;
    },
    /** Житель отдаёт груз в штаб. */
    deliver(u) {
      const { stock, amount } = u.load, side = s.sides[u.side]; side.stock = changeStock(side.stock, { [stock]: amount }, 1); side.made[stock] += amount; u.load = null;
      emit('economy:delivered', { stock, amount, x: u.x, y: u.y, side: u.side });
    },
    /** Срубить с дерева часть. Возвращает, сколько вышло. */
    cutTree(cell, much) {
      const got = Math.min(much, s.trees[cell] ?? 0); s.trees[cell] -= got;
      if (!(s.trees[cell] > 0)) { delete s.trees[cell]; grid.block[cell] = 0; grid.version++; }
      return got;
    },
    /** Строитель поработал над зданием один шаг. */
    construct(b, much) {
      const rule = BUILDINGS[b.kind]; b.work += much; b.hp = Math.min(rule.hp, b.hp + (rule.hp * 0.8 * much) / rule.work);
      if (b.work < rule.work) return;
      b.done = true; b.hp = Math.min(rule.hp, Math.round(b.hp)); if (b.kind === 'road') stamp(grid, b, true); emit('building:done', { id: b.id, kind: b.kind, side: b.side });
    },
    /** Житель выучился и встал в отряд. */
    enlist(u) {
      const { kind, squad: id, at } = u.enlist, squad = squads.get(id); if (!squad) { u.enlist = null; return; }
      s.units[s.units.indexOf(u)] = Object.assign(newUnit(u.id, kind, u.side, u.x, u.y), { squad: id });
      index(); if (squad.order.t !== 'attack') arrange(w, squad); emit('people:enlisted', { side: u.side, squad: id, kind, at });
    },
    /** Стрела полетела. */
    shoot(from, t, damage) {
      const half = (BUILDINGS[t.kind]?.size ?? 0) / 2, tx = t.x + half, ty = t.y + half, d = Math.sqrt((tx - from.x) ** 2 + (ty - from.y) ** 2), time = Math.max(3, Math.ceil(d * 1.6));
      s.shots.push({ x: from.x, y: from.y, tx, ty, left: time, time, damage, side: from.side, target: half ? { building: t.id } : { unit: t.id } }); emit('battle:shot', { x: from.x, y: from.y });
    },
    /** Удар дошёл до цели. */
    hurt(t, attack, side, melee) {
      const rule = BUILDINGS[t.kind], half = rule ? rule.size / 2 : 0; if (t.hp <= 0) return;
      t.hp -= rule ? attack : calculateDamage(attack, UNITS[t.kind].armor); emit('battle:hit', { x: t.x + half, y: t.y + half, side, melee, building: !!rule });
      if (rule) { if (s.tick >= t.alarm) { t.alarm = s.tick + RULES.hurtNotice; emit('building:hurt', { id: t.id, kind: t.kind, side: t.side }); } if (t.hp <= 0) w.destroy(t); return; }
      if (t.hp <= 0) { s.sides[t.side].lost++; s.sides[side].killed++; emit('battle:death', { id: t.id, kind: t.kind, side: t.side, x: t.x, y: t.y }); }
    },
    destroy(b, razed = false) { b.hp = 0; stamp(grid, b, false); emit('building:lost', { id: b.id, kind: b.kind, side: b.side, x: b.x, y: b.y, razed }); },
    /** Собрать отряд у здания сразу, без найма: стартовые бойцы и налётчики. */
    muster(b, kind, count, role) {
      const size = BUILDINGS[b.kind].size, spot = b.kind === 'keep' ? [b.x + size + 2.5, b.y + size / 2] : [b.x + size / 2, b.y + size + 2.2 + (kind === 'archer' ? 2.4 : 0)], squad = newSquad(b.side, kind, role, spot);
      for (const slot of formationSlots('line', count)) { const c = nearestOpen(grid, spot[0] + slot[0], spot[1] + slot[1], w.areas(), w.areas()[nearestOpen(grid, ...spot)]); s.units.push(Object.assign(newUnit(s.nextId++, kind, b.side, (c % n) + 0.5, Math.floor(c / n) + 0.5), { squad: squad.id })); }
      index(); arrange(w, squad); return squad;
    },
  };

  function newSquad(side, kind, role, [x, y]) {
    const squad = { id: s.nextId++, no: ++s.sides[side].squads, side, kind, role, form: 'line', dx: 0, dy: 1, order: { t: 'hold', x, y } };
    s.squads.push(squad); index(); return squad;
  }
  function random() { const [value, next] = nextRandom(s.rng); s.rng = next; return value; }

  /** Новый житель у штаба. */
  function settle(side) {
    const keep = w.keep(side), size = BUILDINGS.keep.size, c = nearestOpen(grid, keep.x + random() * size, keep.y + size + 1.2);
    s.units.push(newUnit(s.nextId++, 'villager', side, (c % n) + 0.2 + random() * 0.6, Math.floor(c / n) + 0.2 + random() * 0.6)); index();
  }

  /** Еда, налоги, новые жители, лечение. */
  function economy(side) {
    const mine = s.units.filter((u) => u.side === side), villagers = mine.filter((u) => u.kind === 'villager').length, me = s.sides[side];
    if (s.tick % RULES.mealTicks === 0) { const had = me.stock.food; me.stock = changeStock(me.stock, { food: mine.length }, -1); if (had > 0 && !me.stock.food) emit('economy:hunger', { side }); }
    if (s.tick % RULES.taxTicks === 0) me.stock = changeStock(me.stock, { coins: villagers }, 1);
    if (s.tick % RULES.growTicks === 0 && me.stock.food > 0 && villagers < housing(s.buildings, side)) { settle(side); emit('people:came', { side }); }
    if (s.tick % RULES.healTicks === 0 && me.stock.food > 0) { const keep = w.keep(side); for (const u of mine) if (u.act !== 'fight' && u.hp < UNITS[u.kind].hp && rectDistance(u.x, u.y, keep.x, keep.y, 4) < RULES.healRadius) u.hp++; }
  }

  /** Здания, которые умеют стрелять. */
  function guard(b) {
    const { shoot, size } = BUILDINGS[b.kind]; if (!shoot || !b.done || b.hp <= 0) return; if (b.cool > 0) { b.cool--; return; }
    const from = { x: b.x + size / 2, y: b.y + size / 2, side: b.side }; let best = null, low = Infinity;
    for (const u of w.near(from.x, from.y, shoot.range)) { const d = (u.x - from.x) ** 2 + (u.y - from.y) ** 2; if (u.side !== b.side && d < low) { low = d; best = u; } }
    if (best) { b.cool = shoot.cool; w.shoot(from, best, shoot.attack); }
  }

  function step() {
    if (s.over) return;
    s.tick++; for (const u of s.units) { u.px = u.x; u.py = u.y; }
    index();
    if (s.tick % 10 === 1) for (let side = 0; side < s.sides.length; side++) if (w.keep(side)) assignWork(w, side);
    raidStep(w);
    if (s.tick % 5 === 0) for (const q of s.squads) squadStep(w, q);
    for (const u of [...s.units]) if (u.hp > 0) { if (u.kind === 'villager') villagerStep(w, u); else soldierStep(w, u); }
    for (const b of s.buildings) guard(b);
    for (const a of s.shots) if (--a.left <= 0) { const t = w.target(a.target); if (t) w.hurt(t, a.damage, a.side, false); }
    s.shots = s.shots.filter((a) => a.left > 0);
    separate(w);
    s.units = s.units.filter((u) => u.hp > 0); s.buildings = s.buildings.filter((b) => b.hp > 0); index();
    s.squads = s.squads.filter((q) => crews.get(q.id).length || s.buildings.some((b) => b.queue.some((o) => o.squad === q.id)) || s.units.some((u) => u.enlist?.squad === q.id));
    for (let side = 0; side < s.sides.length; side++) if (w.keep(side)) economy(side);
    const alive = [0, 1].filter((side) => s.buildings.some((b) => b.side === side && BUILDINGS[b.kind].core));
    if (alive.length < 2) { s.over = { winner: alive[0] ?? -1 }; emit('match:over', s.over); }
    index();
  }

  // ------------------------------------------------------------ команды: всё, что может захотеть игрок
  const point = (x, y) => Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x < n && y < n;
  const own = (side, ids) => (Array.isArray(ids) ? [...new Set(ids)] : []).map((id) => squads.get(id)).filter((q) => q && q.side === side && w.members(q.id).length);

  const commands = {
    /** { squads, x, y } — идти к точке. */
    move(side, { squads: ids, x, y }) {
      const list = own(side, ids); if (!list.length) return no('nobody'); if (!point(x, y)) return no('outside');
      const men = list.flatMap((q) => w.members(q.id)), cx = men.reduce((a, u) => a + u.x, 0) / men.length, cy = men.reduce((a, u) => a + u.y, 0) / men.length, labels = w.areas();
      const from = nearestOpen(grid, men[0].x, men[0].y), c = nearestOpen(grid, x, y, labels, labels[from]); if (c < 0) return no('noWay');
      const same = c === Math.floor(y) * n + Math.floor(x), tx = same ? x : (c % n) + 0.5, ty = same ? y : Math.floor(c / n) + 0.5;
      const d = Math.sqrt((tx - cx) ** 2 + (ty - cy) ** 2), dx = d > 1 ? (tx - cx) / d : list[0].dx, dy = d > 1 ? (ty - cy) / d : list[0].dy;
      squadOffsets(list.map((q) => w.members(q.id).length), list[0].form).forEach((off, i) => {
        const q = list[i], spot = nearestOpen(grid, tx - dy * off, ty + dx * off, labels, labels[c]), keepExact = spot === Math.floor(ty + dx * off) * n + Math.floor(tx - dy * off);
        Object.assign(q, { dx, dy, order: { t: 'move', x: keepExact ? tx - dy * off : (spot % n) + 0.5, y: keepExact ? ty + dx * off : Math.floor(spot / n) + 0.5 } });
        arrange(w, q); for (const u of w.members(q.id)) { u.target = null; u.settled = false; }
      });
      return same || (tx - x) ** 2 + (ty - y) ** 2 < 4 ? { ok: true, x: tx, y: ty } : { ok: true, x: tx, y: ty, why: 'noWay' };
    },
    /** { squads, unit } или { squads, building } — атаковать. Чужой боец означает весь его отряд. */
    attack(side, { squads: ids, unit, building }) {
      const list = own(side, ids), t = unit ? w.unit(unit) : w.building(building); if (!list.length) return no('nobody'); if (!t || t.side === side) return no('noTarget');
      for (const q of list) { q.order = { t: 'attack', x: t.x, y: t.y, ...(building ? { building } : t.squad ? { squad: t.squad } : { unit }) }; for (const u of w.members(q.id)) { u.target = null; u.settled = false; } }
      return OK;
    },
    /** { squads } — встать где стоят и держать место. */
    stop(side, { squads: ids }) {
      const list = own(side, ids); if (!list.length) return no('nobody');
      for (const q of list) { const men = w.members(q.id); q.order = { t: 'hold', x: men.reduce((a, u) => a + u.x, 0) / men.length, y: men.reduce((a, u) => a + u.y, 0) / men.length }; arrange(w, q); for (const u of men) { u.target = null; u.settled = false; } }
      return OK;
    },
    /** { squads, form } — перестроиться. */
    form(side, { squads: ids, form }) {
      const list = own(side, ids); if (!list.length || !FORMS.includes(form)) return no('nobody');
      for (const q of list) { q.form = form; if (q.order.t === 'hold' || q.order.t === 'move') { arrange(w, q); for (const u of w.members(q.id)) u.settled = false; } }
      return OK;
    },
    /** { kind, cells: [[x, y], …] } — заложить здание или линию. Ставит столько, на сколько хватает запасов. */
    build(side, { kind, cells }) {
      const rule = BUILDINGS[kind], me = s.sides[side]; if (!rule || rule.core || !Array.isArray(cells) || !cells.length || cells.length > (rule.line ? 64 : 1)) return no('outside');
      let placed = 0, why = null;
      for (const cell of cells) {
        const [x, y] = Array.isArray(cell) ? cell : []; if (!Number.isInteger(x) || !Number.isInteger(y)) return no('outside');
        const bad = checkPlace(grid, s.buildings, kind, x, y, side); if (bad) { why = bad; continue; }
        const short = lacks(me.stock, rule.cost); if (short) { why = short; break; }
        me.stock = changeStock(me.stock, rule.cost, -1); const b = newBuilding(s.nextId++, kind, side, x, y, false); s.buildings.push(b); stamp(grid, b, true); placed++; emit('building:placed', { id: b.id, kind, side, x, y });
      }
      index(); return placed ? { ok: true, placed, why } : no(why);
    },
    /** { building } — разобрать своё здание. Недостроенное возвращает всю цену, готовое половину. */
    raze(side, { building }) {
      const b = w.building(building); if (!b || b.side !== side || BUILDINGS[b.kind].core) return no('noTarget');
      const back = Object.fromEntries(Object.entries(BUILDINGS[b.kind].cost).map(([k, v]) => [k, b.done ? Math.floor(v / 2) : v])); s.sides[side].stock = changeStock(s.sides[side].stock, back, 1);
      while (commands.unhire(side, { building }).ok);                                    // деньги за всех, кто не успел стать бойцом
      w.destroy(b, true); s.buildings = s.buildings.filter((o) => o !== b); index(); return OK;
    },
    /** { building, kind } — нанять отряд: деньги сразу, жители приходят по одному. */
    hire(side, { building, kind }) {
      const b = w.building(building), me = s.sides[side]; if (!b || b.side !== side || !b.done || !BUILDINGS[b.kind].hires?.includes(kind)) return no('noTarget'); if (b.queue.length >= 4) return no('queue');
      const waiting = s.buildings.filter((o) => o.side === side).reduce((sum, o) => sum + o.queue.reduce((a, q) => a + q.left, 0), 0);
      if (s.units.filter((u) => u.side === side && (u.kind !== 'villager' || u.enlist)).length + waiting + RULES.squadSize > RULES.armyLimit) return no('army');
      const short = lacks(me.stock, UNITS[kind].cost, RULES.squadSize); if (short) return no(short);
      me.stock = changeStock(me.stock, UNITS[kind].cost, -RULES.squadSize); const { size } = BUILDINGS[b.kind], c = nearestOpen(grid, b.x + size / 2, b.y + size + 2);
      const squad = newSquad(side, kind, 'army', [(c % n) + 0.5, Math.floor(c / n) + 0.5]); b.queue.push({ kind, squad: squad.id, left: RULES.squadSize }); return OK;
    },
    /** { building } — отменить последний набор. Кто не успел выучиться, остаётся жителем, деньги за него возвращаются. */
    unhire(side, { building }) {
      const b = w.building(building); if (!b || b.side !== side) return no('noTarget');
      const coming = s.units.filter((u) => u.enlist?.at === b.id), id = Math.max(0, ...b.queue.map((o) => o.squad), ...coming.map((u) => u.enlist.squad)); if (!id) return no('noTarget');
      const order = b.queue.find((o) => o.squad === id), people = coming.filter((u) => u.enlist.squad === id), kind = order?.kind ?? people[0].enlist.kind;
      b.queue = b.queue.filter((o) => o !== order); for (const u of people) { u.enlist = null; u.wait = 0; }
      s.sides[side].stock = changeStock(s.sides[side].stock, UNITS[kind].cost, (order?.left ?? 0) + people.length); return OK;
    },
  };

  index();
  return {
    get state() { return s; }, grid, terrain, step, settle, world: w,
    /** Приказ стороны: { t: 'move', … }. Возвращает { ok, why }: why — ключ TEXT.why. */
    command(side, order) { if (s.over) return no('over'); return Object.hasOwn(commands, order?.t) ? commands[order.t](side, order) : no('unknown'); },
    place: (kind, x, y, side) => checkPlace(grid, s.buildings, kind, x, y, side),
    unit: w.unit, building: w.building, squad: w.squad, members: w.members,
  };
}
