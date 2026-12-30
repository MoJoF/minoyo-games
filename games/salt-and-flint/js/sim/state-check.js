// Проверка сохранённого матча. Из файла берётся только то, что бывает в настоящем матче: остальное значит, что файл испорчен.
import { COMMANDERS, LEVELS } from '../data/commanders.js';
import { BUILDINGS, DUTY, FORMS, RATIONS, RULES, STOCKS, TAXES, UNITS } from '../data/rules.js';
import { MAPS } from '../data/maps.js';
import { readBrain } from './bots/brain.js';

const ORDERS = ['hold', 'move', 'assault', 'patrol', 'guard', 'attack'];
const LIMIT = { units: 700, buildings: 4000, squads: 200, shots: 700, sides: 4, tick: 1e8, id: 1e7 };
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
  need(Object.hasOwn(MAPS, o.map)); const n = MAPS[o.map].size, count = int(o.sides?.length, 2, Math.min(LIMIT.sides, MAPS[o.map].starts.length)), kinds = Object.keys(UNITS), fighters = kinds.filter((k) => UNITS[k].squad);
  const xy = (v) => num(v, 0, n - 1e-6), wide = (v) => num(v, -n, 2 * n), big = (v) => num(v, 0, 1e9), dir = (v) => num(v, -2, 2), sideOf = (v) => int(v, 0, count - 1), cell = (v) => int(v, 0, n * n - 1);
  const stock = (v) => Object.fromEntries(STOCKS.map((k) => [k, big(obj(v)[k])])), made = (v) => Object.fromEntries(STOCKS.filter((k) => obj(v)[k] !== undefined).map((k) => [k, big(v[k])]));
  const place = (b) => { const kind = one(obj(b).kind, Object.keys(BUILDINGS)), { size, hp } = BUILDINGS[kind]; return { id: id(b.id), kind, side: sideOf(b.side), x: int(b.x, 0, n - size), y: int(b.y, 0, n - size), hp: num(b.hp, 1e-9, hp), done: bool(b.done), work: big(b.work) }; };
  const s = {
    map: o.map, level: one(o.level, Object.keys(LEVELS)), tick: int(o.tick, 0, LIMIT.tick), rng: int(o.rng, -(2 ** 31), 2 ** 31), nextId: int(o.nextId, 1, LIMIT.id), over: o.over === null ? null : { winner: int(obj(o.over).winner, -1, count - 1) }, trees: {},
    sides: list(o.sides, LIMIT.sides, (v) => ({
      team: int(obj(v).team, 0, count - 1), who: v.who === null ? null : one(v.who, Object.keys(COMMANDERS)), stock: stock(v.stock), made: made(v.made), killed: int(v.killed, 0, 1e6), lost: int(v.lost, 0, 1e6), squads: int(v.squads, 0, 1e6), mood: int(v.mood, 0, 100),
      tax: int(v.tax, 0, TAXES.length - 1), ration: int(v.ration, 0, RATIONS.length - 1), owed: num(v.owed, 0, 1e4), grow: num(v.grow, 0, RULES.growTicks), alarm: int(v.alarm, 0, LIMIT.tick), out: bool(v.out), brain: v.brain === null ? null : readBrain(v.brain, { id: LIMIT.id, tick: LIMIT.tick }) ?? need(false),
    })),
    teams: list(o.teams, LIMIT.sides, (v) => { need(Array.isArray(obj(v).seen) && v.seen.length === Math.ceil((n * n) / 32)); return { seen: v.seen.map((k) => int(k, -(2 ** 31), 2 ** 31 - 1)), known: list(v.known, LIMIT.buildings, place) }; }),
    buildings: list(o.buildings, LIMIT.buildings, (b) => ({ ...place(b), cool: int(b.cool, 0, 1000), alarm: big(b.alarm), mend: bool(b.mend), duty: one(b.duty, Object.values(DUTY)), queue: list(b.queue, RULES.queueLimit, (q) => ({ kind: one(obj(q).kind, fighters), squad: id(q.squad), left: int(q.left, 1, RULES.armyLimit) })) })),
    units: list(o.units, LIMIT.units, (u) => {
      const kind = one(obj(u).kind, kinds);
      return { id: id(u.id), kind, side: sideOf(u.side), x: xy(u.x), y: xy(u.y), px: xy(u.x), py: xy(u.y), hp: num(u.hp, 1e-9, UNITS[kind].hp), act: one(u.act, ['idle', 'walk', 'work', 'fight']), lx: dir(u.lx), ly: dir(u.ly), squad: id(u.squad),
        gx: wide(u.gx), gy: wide(u.gy), settled: bool(u.settled), cool: int(u.cool, 0, 1000), ready: int(u.ready, 0, 1000), target: link(u.target), job: id(u.job), build: id(u.build),
        enlist: u.enlist === null ? null : { at: id(obj(u.enlist).at), kind: one(u.enlist.kind, fighters), squad: id(u.enlist.squad) }, load: u.load === null ? null : { stock: one(obj(u.load).stock, STOCKS), amount: num(u.load.amount, 0, 100), ...(u.load.inward ? { inward: true } : {}) },
        wait: num(u.wait, 0, 1e5), spot: int(u.spot, -1, n * n - 1), flee: int(u.flee, 0, 1000) };
    }),
    squads: list(o.squads, LIMIT.squads, (q) => ({ id: id(obj(q).id), no: int(q.no, 0, 1e6), side: sideOf(q.side), kind: one(q.kind, fighters), form: one(q.form, FORMS), dx: dir(q.dx), dy: dir(q.dy), food: num(q.food, 0, 1000), grit: num(q.grit, 0, 100), order: readOrder(obj(q.order), wide) })),
    shots: list(o.shots, LIMIT.shots, (a) => ({ x: wide(obj(a).x), y: wide(a.y), tx: wide(a.tx), ty: wide(a.ty), left: int(a.left, 1, 1000), time: int(a.time, 1, 1000), damage: num(a.damage, 0, 1000), side: sideOf(a.side), splash: num(a.splash, 0, 10), breaker: bool(a.breaker), heavy: a.heavy === undefined ? false : bool(a.heavy), target: link(obj(a.target)) })),
  };
  for (const [c, wood] of Object.entries(obj(o.trees))) s.trees[cell(Number(c))] = num(wood, 1e-9, 1000);
  need(s.sides.length === count && s.teams.length === Math.max(...s.sides.map((v) => v.team)) + 1);
  const ids = [...s.units, ...s.buildings, ...s.squads].map((e) => e.id); need(new Set(ids).size === ids.length && ids.every((i) => i > 0 && i < s.nextId));
  const squads = new Map(s.squads.map((q) => [q.id, q])); need(s.units.every((u) => (u.kind === 'villager' ? u.squad === 0 : squads.get(u.squad)?.side === u.side)));
  need(s.over || s.sides.every((v, side) => v.out || s.buildings.some((b) => b.kind === 'keep' && b.side === side)));   // без штаба сторона уже выбыла
  return s;
}

function readOrder(o, wide) {
  const order = { t: one(o.t, ORDERS), x: wide(o.x), y: wide(o.y) };
  for (const key of ['unit', 'squad', 'building']) if (o[key] !== undefined) order[key] = id(o[key]);
  if (order.t === 'patrol') Object.assign(order, { ax: wide(o.ax), ay: wide(o.ay), bx: wide(o.bx), by: wide(o.by), leg: int(o.leg, 0, 1) });
  return order;
}
