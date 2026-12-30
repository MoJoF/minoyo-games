// Мир матча: справочники и действия, которыми пользуются жители, бойцы, командиры и приказы.
// Всё, что меняет состояние в ходе матча, проходит через эти функции.
import { BUILDINGS, FOODS, RULES, SUPPLY, UNITS } from '../data/rules.js';
import { calculateDamage, deflects, siegeDamage } from './battle.js';
import { capacity, changeStock, room } from './economy.js';
import { createFields } from './field.js';
import { formationSlots } from './formation.js';
import { buildGrid, footprint, labelAreas, nearestOpen, rectDistance, setBlock, stamp } from './grid.js';
import { nextRandom } from './random.js';
import { arrange } from './soldiers.js';
import { supplyZones } from './supply.js';
import { look } from './vision.js';

const BUCKET = 4;           // сторона ячейки, по которым разложены люди для быстрого поиска соседей

export const newBuilding = (id, kind, side, x, y, done) => ({ id, kind, side, x, y, hp: done ? BUILDINGS[kind].hp : Math.ceil(BUILDINGS[kind].hp * 0.2), done, work: 0, cool: 0, alarm: 0, mend: false, duty: 1, queue: [] });
export const newUnit = (id, kind, side, x, y) => ({ id, kind, side, x, y, px: x, py: y, hp: UNITS[kind].hp, act: 'idle', lx: 0, ly: 1, squad: 0, gx: x, gy: y, settled: false, cool: 0, ready: 0, target: null, job: 0, build: 0, enlist: null, load: null, wait: 0, spot: -1, flee: 0 });

/**
 * @param {object} s - Состояние матча, меняется на месте.
 * @param {object} terrain - Земля из buildTerrain.
 * @param {(event: string, payload: object) => void} emit - Куда сообщать о событиях.
 */
export function createWorld(s, terrain, emit) {
  const teams = s.sides.map((o) => o.team), grid = buildGrid(terrain, s.trees, s.buildings, teams), n = grid.n;
  let units = new Map(), buildings = new Map(), squads = new Map(), crews = new Map(), buckets = new Map();
  const living = (o) => (o && o.hp > 0 ? o : null);
  /** Вид каждой команды: клетки с её открытыми воротами, поля расстояний, куски карты, обзор, зоны снабжения. */
  const views = grid.views.map((view, team) => {
    let areas = null, areasAt = 0, zones = null, zonesAt = 0; const friend = (side) => teams[side] === team;
    return {
      team, grid: view, fields: createFields(view), friend, now: new Uint8Array(n * n), memory: s.teams[team],
      areas() { if (areasAt !== grid.version) { areas = labelAreas(view); areasAt = grid.version; } return areas; },
      zones() { if (zonesAt !== grid.version) { zones = supplyZones(grid, s.buildings, friend); zonesAt = grid.version; } return zones; },
      /** Вышла ли постройка или пропала: зоны надо пересчитать, даже если клетки те же. */
      stale() { zonesAt = 0; },
    };
  });

  const w = {
    s, grid, terrain, emit, teams, views,
    view: (side) => views[teams[side]],
    foe: (a, b) => teams[a] !== teams[b],
    /** Справочники на один шаг: кто под каким номером и кто рядом. */
    index() {
      units = new Map(s.units.map((u) => [u.id, u])); buildings = new Map(s.buildings.map((b) => [b.id, b])); squads = new Map(s.squads.map((q) => [q.id, q]));
      crews = new Map(s.squads.map((q) => [q.id, []])); buckets = new Map();
      for (const u of s.units) { crews.get(u.squad)?.push(u); const key = Math.floor(u.y / BUCKET) * 1000 + Math.floor(u.x / BUCKET), b = buckets.get(key); if (b) b.push(u); else buckets.set(key, [u]); }
    },
    unit: (id) => living(units.get(id)), building: (id) => living(buildings.get(id)), squad: (id) => squads.get(id),
    target: (link) => (link.unit ? w.unit(link.unit) : w.building(link.building)),
    members: (id) => (crews.get(id) ?? []).filter((u) => u.hp > 0),
    hasCrew: (id) => (crews.get(id)?.length ?? 0) > 0,
    keep: (side) => s.buildings.find((b) => b.side === side && b.kind === 'keep' && b.hp > 0),
    cellOf: (o) => Math.floor(o.y) * n + Math.floor(o.x),
    middle: (list) => [list.reduce((a, u) => a + u.x, 0) / list.length, list.reduce((a, u) => a + u.y, 0) / list.length],
    goalOf: (b) => { const { size } = BUILDINGS[b.kind]; return { key: `b${b.id}`, x: b.x, y: b.y, size, cells: () => footprint(b.x, b.y, size, n) }; },
    pointGoal: (x, y) => { const c = Math.floor(y) * n + Math.floor(x); return { key: `p${c}`, x, y, size: 0, cells: () => [c] }; },
    /** Живые люди не дальше r от точки. */
    near(x, y, r) {
      const found = [];
      for (let j = Math.floor((y - r) / BUCKET); j <= Math.floor((y + r) / BUCKET); j++) for (let i = Math.floor((x - r) / BUCKET); i <= Math.floor((x + r) / BUCKET); i++) for (const u of buckets.get(j * 1000 + i) ?? []) if (u.hp > 0 && (u.x - x) ** 2 + (u.y - y) ** 2 <= r * r) found.push(u);
      return found;
    },
    /** Враги рядом, которых сторона видит. */
    foesNear(side, x, y, r) { const { now } = w.view(side); return w.near(x, y, r).filter((o) => w.foe(side, o.side) && now[w.cellOf(o)]); },
    /** Видит ли сторона здание прямо сейчас. */
    seesBuilding(side, b) { const { now } = w.view(side); return footprint(b.x, b.y, BUILDINGS[b.kind].size, n).some((c) => now[c]); },
    /** Видит или помнит. */
    knows: (side, b) => w.seesBuilding(side, b) || w.view(side).memory.known.some((k) => k.id === b.id),
    look() { for (const v of views) look(s, grid, v.friend, v.now, v.memory); },

    // ---------------------------------------------------------------- хозяйство
    caps: (side) => capacity(s.buildings, side),
    /** Куда нести груз: ближайший штаб, склад или амбар. */
    storeFor(u, what) {
      const need = FOODS.includes(what) ? 'food' : 'goods'; let best = null, low = Infinity;
      for (const b of s.buildings) { if (b.side !== u.side || !b.done || b.hp <= 0 || !BUILDINGS[b.kind][need]) continue; const d = rectDistance(u.x, u.y, b.x, b.y, BUILDINGS[b.kind].size); if (d < low) { low = d; best = b; } }
      return best;
    },
    /** Житель сдаёт груз. Что не поместилось, остаётся у него: false значит, что надо подождать места. */
    deliver(u) {
      const { stock, amount } = u.load, me = s.sides[u.side], fits = Math.min(amount, room(stock, me.stock, w.caps(u.side))); if (fits <= 0) return false;
      me.stock = changeStock(me.stock, { [stock]: fits }, 1); me.made[stock] = (me.made[stock] ?? 0) + fits; u.load = null; emit('economy:delivered', { stock, amount: fits, x: u.x, y: u.y, side: u.side }); return true;
    },
    /** Житель берёт со склада сырьё и понесёт его в мастерскую. */
    take(u, need) { const [[stock, amount]] = Object.entries(need), me = s.sides[u.side]; if (me.stock[stock] < amount) return false; me.stock = changeStock(me.stock, need, -1); u.load = { stock, amount, inward: true }; return true; },
    /** Срубить с дерева часть. Возвращает, сколько вышло. */
    cutTree(cell, much) { const got = Math.min(much, s.trees[cell] ?? 0); s.trees[cell] -= got; if (!(s.trees[cell] > 0)) { delete s.trees[cell]; setBlock(grid, cell, 0); grid.version++; } return got; },
    /** Строитель поработал над зданием один шаг: достраивает или чинит. */
    construct(b, much) {
      const rule = BUILDINGS[b.kind];
      if (b.done) { b.hp = Math.min(rule.hp, b.hp + (rule.hp * much) / rule.work); if (b.hp >= rule.hp) b.mend = false; return; }
      b.work += much; b.hp = Math.min(rule.hp, b.hp + (rule.hp * 0.8 * much) / rule.work); if (b.work < rule.work) return;
      b.done = true; b.hp = Math.min(rule.hp, Math.round(b.hp)); if (b.kind === 'road') stamp(grid, b, true); w.view(b.side).stale(); emit('building:done', { id: b.id, kind: b.kind, side: b.side });
    },
    /** Новый житель у штаба. */
    settle(side) {
      const keep = w.keep(side), size = BUILDINGS.keep.size, { grid: g } = w.view(side), c = nearestOpen(g, keep.x + w.random() * size, keep.y + size + 1.2);
      s.units.push(newUnit(s.nextId++, 'villager', side, (c % n) + 0.2 + w.random() * 0.6, Math.floor(c / n) + 0.2 + w.random() * 0.6)); w.index();
    },
    random() { const [value, next] = nextRandom(s.rng); s.rng = next; return value; },

    // ---------------------------------------------------------------- войско
    newSquad(side, kind, [x, y]) {
      const q = { id: s.nextId++, no: ++s.sides[side].squads, side, kind, form: 'line', dx: 0, dy: 1, food: SUPPLY.carried, grit: 100, order: { t: 'hold', x, y } }; s.squads.push(q); w.index(); return q;
    },
    /** Собрать отряд у здания сразу, без найма: стартовые бойцы и проверки. */
    muster(b, kind, count) {
      const { size } = BUILDINGS[b.kind], v = w.view(b.side), spot = [b.x + size + 2.5, b.y + size / 2], squad = w.newSquad(b.side, kind, spot), home = v.areas()[nearestOpen(v.grid, ...spot)];
      for (const slot of formationSlots('line', count)) { const c = nearestOpen(v.grid, spot[0] + slot[0], spot[1] + slot[1], v.areas(), home); s.units.push(Object.assign(newUnit(s.nextId++, kind, b.side, (c % n) + 0.5, Math.floor(c / n) + 0.5), { squad: squad.id })); }
      w.index(); arrange(w, squad); return squad;
    },
    /** Житель выучился и встал в отряд. */
    enlist(u) {
      const { kind, squad: id, at } = u.enlist, squad = squads.get(id); if (!squad) { u.enlist = null; return; }
      s.units[s.units.indexOf(u)] = Object.assign(newUnit(u.id, kind, u.side, u.x, u.y), { squad: id });
      w.index(); if (squad.order.t !== 'attack') arrange(w, squad); emit('people:enlisted', { side: u.side, squad: id, kind, at });
    },
    /** Стрела, болт или камень полетели. rule — кто стреляет. */
    shoot(from, t, damage, rule = {}) {
      const half = (BUILDINGS[t.kind]?.size ?? 0) / 2, tx = t.x + half, ty = t.y + half, d = Math.sqrt((tx - from.x) ** 2 + (ty - from.y) ** 2), time = Math.max(3, Math.ceil(d * (rule.splash ? 2.6 : 1.6)));
      s.shots.push({ x: from.x, y: from.y, tx, ty, left: time, time, damage, side: from.side, splash: rule.splash ?? 0, breaker: !!rule.breaker, heavy: !!(rule.heavy || rule.splash), target: half ? { building: t.id } : { unit: t.id } }); emit('battle:shot', { x: from.x, y: from.y, side: from.side, kind: from.kind, stone: !!rule.splash, heavy: !!rule.heavy });
    },
    /** Снаряд долетел. Камень задевает всех врагов вокруг. */
    land(a) {
      const t = w.target(a.target); if (t && !w.deflected(t, a)) w.hurt(t, a.damage, a.side, { breaker: a.breaker }); if (!a.splash) return; emit('battle:crash', { x: a.tx, y: a.ty });
      for (const o of w.near(a.tx, a.ty, a.splash)) if (w.foe(a.side, o.side)) w.hurt(o, 18, a.side, {});
    },
    /** Отбил ли боец выстрел клинком. */
    deflected(t, a) {
      const chance = UNITS[t.kind]?.deflect; if (!chance || !deflects(chance, a.heavy, [t.lx, t.ly], [a.x - t.x, a.y - t.y], w.random())) return false;
      emit('battle:deflect', { x: t.x, y: t.y, side: t.side }); return true;
    },
    /** Удар дошёл до цели. */
    hurt(t, attack, side, { melee = false, breaker = false } = {}) {
      const rule = BUILDINGS[t.kind], half = rule ? rule.size / 2 : 0; if (t.hp <= 0) return;
      t.hp -= rule ? siegeDamage(attack, breaker, rule.stone) : calculateDamage(attack, UNITS[t.kind].armor); emit('battle:hit', { x: t.x + half, y: t.y + half, side, melee, building: !!rule, stone: !!rule?.stone });
      if (rule || t.kind === 'villager') s.sides[t.side].alarm = s.tick;
      if (rule) { if (s.tick >= t.alarm) { t.alarm = s.tick + RULES.hurtNotice; emit('building:hurt', { id: t.id, kind: t.kind, side: t.side, by: side }); } if (t.hp <= 0) w.destroy(t); return; }
      if (t.hp > 0) return; s.sides[t.side].lost++; s.sides[side].killed++; const squad = squads.get(t.squad); if (squad) squad.grit = Math.max(0, squad.grit - SUPPLY.shock);
      emit('battle:death', { id: t.id, kind: t.kind, side: t.side, x: t.x, y: t.y });
    },
    destroy(b, razed = false) { b.hp = 0; stamp(grid, b, false); w.view(b.side).stale(); emit('building:lost', { id: b.id, kind: b.kind, side: b.side, x: b.x, y: b.y, razed }); },
  };
  w.index();
  return w;
}
