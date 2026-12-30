// Проверка сохранённого матча. Из файла берётся только то, что бывает в настоящем матче: остальное значит, что файл испорчен.
import { BUILDINGS, FORMS, UNITS } from '../data/rules.js';
import { MAPS } from '../data/maps.js';

const LIMIT = { units: 700, buildings: 2500, squads: 200, shots: 700, tick: 1e8, id: 1e7 };
class Bad extends Error {}
const need = (ok) => { if (!ok) throw new Bad('испорченное сохранение'); };
const num = (v, lo, hi) => { need(Number.isFinite(v) && v >= lo && v <= hi); return v; };
const int = (v, lo, hi) => { need(Number.isInteger(v)); return num(v, lo, hi); };
const bool = (v) => { need(typeof v === 'boolean'); return v; };
const one = (v, list) => { need(list.includes(v)); return v; };
const list = (v, max, read) => { need(Array.isArray(v) && v.length <= max); return v.map(read); };
const id = (v) => int(v, 0, LIMIT.id);
const obj = (v) => { need(v && typeof v === 'object' && !Array.isArray(v)); return v; };
const link = (v) => (v === null ? null : obj(v).unit ? { unit: id(v.unit) } : { building: id(v.building) });

/**
 * Разбирает матч из сохранения.
 * @param {object} o - То, что лежало в файле.
 * @returns {object|null} Чистое состояние матча или null, если файл испорчен.
 */
export function readMatch(o) {
  try { return clean(obj(o)); } catch (error) { if (error instanceof Bad) return null; throw error; }
}

function clean(o) {
  need(Object.hasOwn(MAPS, o.map)); const n = MAPS[o.map].size, xy = (v) => num(v, 0, n - 1e-6), wide = (v) => num(v, -n, 2 * n), big = (v) => num(v, 0, 1e9), dir = (v) => num(v, -2, 2);
  const stock = (v) => ({ wood: big(obj(v).wood), food: big(v.food), coins: big(v.coins) }), kinds = Object.keys(UNITS), fighters = kinds.filter((k) => UNITS[k].attack);
  const s = {
    map: o.map, tick: int(o.tick, 0, LIMIT.tick), rng: int(o.rng, -(2 ** 31), 2 ** 31), nextId: int(o.nextId, 1, LIMIT.id), over: o.over === null ? null : { winner: int(obj(o.over).winner, -1, 1) }, trees: {},
    sides: list(o.sides, 2, (v) => ({ stock: stock(obj(v).stock), made: { wood: big(obj(v.made).wood), food: big(v.made.food) }, killed: int(v.killed, 0, 1e6), lost: int(v.lost, 0, 1e6), squads: int(v.squads, 0, 1e6) })),
    buildings: list(o.buildings, LIMIT.buildings, (b) => {
      const kind = one(obj(b).kind, Object.keys(BUILDINGS)), { size, hp } = BUILDINGS[kind];
      return { id: id(b.id), kind, side: int(b.side, 0, 1), x: int(b.x, 0, n - size), y: int(b.y, 0, n - size), hp: num(b.hp, 1e-9, hp), done: bool(b.done), work: big(b.work), cool: int(b.cool, 0, 1000), alarm: big(b.alarm),
        queue: list(b.queue, 4, (q) => ({ kind: one(obj(q).kind, fighters), squad: id(q.squad), left: int(q.left, 1, 60) })) };
    }),
    units: list(o.units, LIMIT.units, (u) => {
      const kind = one(obj(u).kind, kinds);
      return { id: id(u.id), kind, side: int(u.side, 0, 1), x: xy(u.x), y: xy(u.y), px: xy(u.x), py: xy(u.y), hp: num(u.hp, 1e-9, UNITS[kind].hp), act: one(u.act, ['idle', 'walk', 'work', 'fight']), lx: dir(u.lx), ly: dir(u.ly), squad: id(u.squad),
        gx: wide(u.gx), gy: wide(u.gy), settled: bool(u.settled), cool: int(u.cool, 0, 1000), target: link(u.target), job: id(u.job), build: id(u.build),
        enlist: u.enlist === null ? null : { at: id(obj(u.enlist).at), kind: one(u.enlist.kind, fighters), squad: id(u.enlist.squad) }, load: u.load === null ? null : { stock: one(obj(u.load).stock, ['wood', 'food']), amount: num(u.load.amount, 0, 100) },
        wait: num(u.wait, 0, 1e5), spot: int(u.spot, -1, n * n - 1), flee: int(u.flee, 0, 1000) };
    }),
    squads: list(o.squads, LIMIT.squads, (q) => ({ id: id(obj(q).id), no: int(q.no, 0, 1e6), side: int(q.side, 0, 1), kind: one(q.kind, fighters), role: one(q.role, ['army', 'guard', 'raid']), form: one(q.form, FORMS), dx: dir(q.dx), dy: dir(q.dy), order: readOrder(obj(q.order), wide) })),
    shots: list(o.shots, LIMIT.shots, (a) => ({ x: wide(obj(a).x), y: wide(a.y), tx: wide(a.tx), ty: wide(a.ty), left: int(a.left, 1, 1000), time: int(a.time, 1, 1000), damage: num(a.damage, 0, 1000), side: int(a.side, 0, 1), target: link(obj(a.target)) })),
    raid: { count: int(obj(o.raid).count, 0, 1e5), next: int(o.raid.next, 0, LIMIT.tick), warned: bool(o.raid.warned) },
  };
  need(s.sides.length === 2);
  for (const [cell, wood] of Object.entries(obj(o.trees))) s.trees[int(Number(cell), 0, n * n - 1)] = num(wood, 1e-9, 1000);
  const ids = [...s.units, ...s.buildings, ...s.squads].map((e) => e.id); need(new Set(ids).size === ids.length && ids.every((i) => i > 0 && i < s.nextId));
  const squads = new Set(s.squads.map((q) => q.id)); need(s.units.every((u) => (u.kind === 'villager' ? u.squad === 0 : squads.has(u.squad))));
  // Матч без штаба или лагеря бывает только законченным
  need(s.over || (s.buildings.some((b) => b.kind === 'keep' && b.side === 0) && s.buildings.some((b) => b.kind === 'tent' && b.side === 1)));
  return s;
}

function readOrder(o, wide) {
  const order = { t: one(o.t, ['hold', 'move', 'attack', 'raid']), x: wide(o.x), y: wide(o.y) };
  for (const key of ['unit', 'squad', 'building']) if (o[key] !== undefined) order[key] = id(o[key]);
  return order;
}
