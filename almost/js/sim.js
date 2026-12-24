// Мир: игроки, вещи, двери, существа. Экран и сеть здесь не нужны, поэтому всё проверяется тестами.
// Мир (w) — обычный объект без функций: хозяин комнаты шлёт его гостям целиком. Карту каждый строит сам из зерна.
// Каждый игрок сам ходит по карте (walk), остальное считает хозяин комнаты (step).
import { LEVELS } from './levels/index.js';
import { KINDS } from './entities.js';
import { BODY, blocked, cellOf, field, floorAt, move, sees, STEP } from './map.js';
import { clamp, heading, makeRng, turn } from './math.js';

export const DT = 1 / 60, HEROES = ['aurora', 'richard', 'rachel'], SPEED = { walk: 2.35, run: 4.4, low: 1.2 }, REACH = 1.55;
const TIRED = 6.5, REST = 8;          // на сколько секунд хватает сил и за сколько они возвращаются
export const FADE = 1.7, BACK = 2.6;  // поймали: сколько темнеет; когда игрок приходит в себя
export const NOISE = { walk: 4.6, run: 13, door: 9, softDoor: 2.5, take: 4, call: 24 };   // слышно на столько метров

let memo = [];
/** Карта уровня по зерну. Последние две помним: их спрашивают каждый кадр. */
export function mapOf(lv, seed) { let r = memo.find((q) => q.lv === lv && q.seed === seed); if (!r) { r = { lv, seed, m: LEVELS[lv].build(seed) }; memo = [r, ...memo].slice(0, 2); } return r.m; }

export function createPlayer(id, hero) { return { id, hero, x: 0, y: 0, z: 0, a: 0, pi: 0, mv: 0, run: 0, low: 0, li: 0, st: 1, tired: 0, lost: 0, out: 0, tp: 0, loud: -9, sd: 0 }; }
/** who — [{ id, hero }]. tries — который раз начинают этот уровень. */
export function createWorld(lv, seed, who, tries = 0) {
  const m = mapOf(lv, seed), w = { lv, seed, tries, t: 0, pl: who.map((q) => createPlayer(q.id, q.hero)), en: [], it: [], dr: m.doors.map(() => ({ o: 0, k: 0 })), task: {}, open: 0, done: 0, over: 0, noise: [], ev: [], rnd: seed ^ (tries * 7919 + 17), got: 0 };
  w.pl.forEach((p, i) => { place(m, w, p, m.spots.start, i); p.li = 0; }); LEVELS[lv].begin(w, m); return w;
}
/** Ставит игрока у точки; i — который он по счёту, чтобы не стояли друг в друге. */
function place(m, w, p, [x, z], i = 0) {
  for (let k = 0; k < 24; k++) { const a = i * 2.1 + k * 0.8, d = i ? 0.8 + k * 0.03 : k * 0.05, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (!blocked(m, w.dr, px, pz) && sees(m, null, x, z, px, pz)) { p.x = px; p.z = pz; p.y = floorAt(m, px, pz); p.vy = 0; p.tp++; break; } }
  p.a = longest(m, p.x, p.z);
}
/** Куда смотреть, чтобы не в стену. */
function longest(m, x, z) { let b = 0, far = -1; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; let d = 0; while (d < 14 && !blocked(m, null, x + Math.sin(a) * d, z - Math.cos(a) * d, 0.1)) d += 0.4; if (d > far) { far = d; b = a; } } return b; }

/** Кто пришёл посреди уровня — встаёт рядом с другом. */
export function join(w, id, hero) { const m = mapOf(w.lv, w.seed), p = createPlayer(id, hero), f = w.pl.find((q) => !q.away && !q.out); w.pl.push(p); place(m, w, p, f ? [f.x, f.z] : m.spots.start, 1); return p; }
/** Кто ушёл — оставляет вещи. */
export function leave(w, id) { const p = w.pl.find((q) => q.id === id); if (!p) return; drop(w, p); w.pl = w.pl.filter((q) => q !== p); }
function drop(w, p) { let k = 0; for (const i of w.it) if (i.by === p.id) { i.by = 0; i.x = p.x + (k % 2 ? 0.2 : -0.2) * k; i.z = p.z; i.up = 0; k++; } }

/** Игрок идёт. c — { mx вбок, mz вперёд, a куда смотрит, pi вверх-вниз, run, low, li }. Считает тот, чей это игрок. */
export function walk(w, m, p, c, dt = DT) {
  p.a = c.a; p.pi = c.pi; p.li = c.li ? 1 : 0; p.low = c.low ? 1 : 0;
  if (p.out || w.done) { p.mv = p.run = 0; p.vx = p.vz = 0; return; }
  let l = Math.hypot(c.mx, c.mz), mx = c.mx, mz = c.mz; if (l > 1) { mx /= l; mz /= l; l = 1; }
  const wants = c.run && !p.low && mz > -0.1 && l > 0.3; if (p.st <= 0) p.tired = 1; if (p.st > 0.32) p.tired = 0; p.run = wants && !p.tired ? 1 : 0;
  p.st = clamp(p.st + (p.run ? -dt / TIRED : dt / REST)); const v = p.low ? SPEED.low : p.run ? SPEED.run : SPEED.walk, s = Math.sin(p.a), k = Math.cos(p.a), k8 = Math.min(1, dt * 11);
  p.vx = (p.vx || 0) + ((mx * k + mz * s) * v - (p.vx || 0)) * k8; p.vz = (p.vz || 0) + ((mx * s - mz * k) * v - (p.vz || 0)) * k8; const x = p.x, z = p.z;
  if (Math.abs(p.vx) + Math.abs(p.vz) > 0.01) move(m, w.dr, p, p.vx * dt, p.vz * dt); fall(m, p, dt); p.mv = Math.hypot(p.x - x, p.z - z) / dt; if (p.mv < 0.05) p.mv = 0;
}

/** Высота ног: по ступеням и пандусу — вместе с полом, с уступа — падаем. p.fell — с какой высоты упали, для звука. */
function fall(m, p, dt) {
  const f = floorAt(m, p.x, p.z); p.fell = 0; if (p.y - f <= STEP + 0.01 && !(p.vy > 0)) { p.y = f; return; }
  p.vy = (p.vy || 0) + 11 * dt; p.top = Math.max(p.top ?? p.y, p.y); p.y -= p.vy * dt; if (p.y <= f) { p.y = f; p.vy = 0; p.fell = p.top - f; p.top = undefined; }
}

/** Что под рукой: ближайшая вещь, дверь или место уровня, на которое смотрит игрок. */
export function target(w, m, p) {
  if (p.out || w.done) return null; const L = LEVELS[w.lv], all = [];
  for (const i of w.it) if (!i.by && !i.on) all.push({ kind: 'item', id: i.id, x: i.x, z: i.z, what: i.kind, near: 0.3 });
  m.doors.forEach((d, i) => Math.abs(d.x - p.x) < 2 && all.push({ kind: 'door', id: i, x: d.x, z: d.z, near: 0 })); for (const u of L.usable(w, m, p)) all.push({ ...u, near: 0.1 });
  let best = null, v = 1e9; for (const t of all) {
    const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz); if (d > REACH || Math.abs(floorAt(m, t.x, t.z) - p.y) > 1.2) continue; const off = Math.abs(turn(p.a, heading(dx, dz))); if (off > (d < 0.6 ? 1.5 : 0.75)) continue;
    if (t.kind !== 'door' && !sees(m, w.dr, p.x, p.z, p.x + dx * 0.8, p.z + dz * 0.8)) continue; const q = d + off * 0.9 - t.near; if (q < v) { v = q; best = t; }
  }
  return best;
}
/** Что написать на прицеле: имя строки из TEXT.use или null. */
export function promptOf(w, m, p) {
  const t = target(w, m, p); if (!t) return null; if (t.kind === 'door') return w.dr[t.id].o ? 'close' : 'open'; if (p.lost) return t.kind === 'item' || t.kind === 'exit' || t.kind === 'panel' ? 'lost' : null;
  if (t.kind === 'item') return 'take_' + t.what; if (t.kind === 'exit') return !w.open ? 'exitShut' : gathered(w, t) ? 'exit' : 'exitWait'; return LEVELS[w.lv].prompt(w, p, t);
}
/** Все ли, кто в игре, стоят у выхода. */
const gathered = (w, t) => w.pl.filter((p) => !p.away).every((p) => !p.out && !p.lost && Math.hypot(p.x - t.x, p.z - t.z) < 3.6);

/** Собирает всё, чем уровень и существа меняют мир. */
function tools(w, m) {
  const rng = () => { w.rnd = (Math.imul(w.rnd | 0, 1664525) + 1013904223) | 0; return ((w.rnd >>> 0) % 1e6) / 1e6; };
  const api = {
    rng, event(type, p, more = {}) { w.ev.push({ type, by: p ? p.id : 0, ...more }); }, say(p, key) { w.ev.push({ type: 'say', by: p.id, key, n: Math.floor(rng() * 1000) }); },
    noise(x, z, r, p) { w.noise.push({ x, z, r, by: p ? p.id : 0 }); if (p && r > 0) p.loud = w.t; },
    door(i, open, p) { const d = w.dr[i]; if (!d || d.o === open) return; d.o = open; api.event('door', p, { x: m.doors[i].x, z: m.doors[i].z, open, soft: p && p.low ? 1 : 0 }); if (p) api.noise(m.doors[i].x, m.doors[i].z, p.low ? NOISE.softDoor : NOISE.door, p); },
    caught(p, e) { if (p.out || p.safe > w.t) return; p.out = 0.001; p.got = (p.got || 0) + 1; w.got++; drop(w, p); api.event('caught', p, { x: p.x, z: p.z, id: e.id }); },
  };
  return api;
}
/** Игрок что-то сделал: 'use' — потрогал то, что под рукой, 'call' — позвал. Считает хозяин. */
export function act(w, m, id, what, t) {
  const p = w.pl.find((q) => q.id === id), api = tools(w, m); if (!p || p.out || w.done || w.over) return;
  if (what === 'call') { if (w.t - (p.called ?? -9) < 1.5) return; p.called = w.t; api.event('call', p, { x: p.x, z: p.z }); api.noise(p.x, p.z, NOISE.call, p); return; }
  if (!t) return; const at = t.kind === 'item' ? w.it.find((i) => i.id === t.id && !i.by && !i.on) : t.kind === 'door' ? m.doors[t.id] : LEVELS[w.lv].usable(w, m, p).find((u) => u.kind === t.kind && u.id === t.id);
  if (!at || Math.hypot(at.x - p.x, at.z - p.z) > REACH + 0.8) return;   // другой уже забрал, или слишком далеко
  if (t.kind === 'door') { if (w.dr[t.id].o && w.pl.some((q) => inDoor(m, t.id, q))) return; api.door(t.id, w.dr[t.id].o ? 0 : 1, p); return; }
  if (p.lost) return;
  if (t.kind === 'item') { at.by = p.id; api.event('take', p, { x: at.x, z: at.z, what: at.kind }); api.noise(p.x, p.z, NOISE.take, p); api.say(p, 'item' + Math.min(3, w.it.filter((i) => i.by || i.on).length)); return; }
  if (t.kind === 'exit') { if (!w.open) api.event('nope', p, { x: at.x, z: at.z }); else if (gathered(w, at)) { w.done = 0.001; api.event('done', p, { x: at.x, z: at.z }); } else api.event('wait', p, {}); return; }
  LEVELS[w.lv].use(w, m, p, at, api);
}
const inDoor = (m, i, p) => m.doors[i].cells.some((c) => { const x = (c % m.w) * 0.5, z = Math.floor(c / m.w) * 0.5; return p.x > x - BODY && p.x < x + 0.5 + BODY && p.z > z - BODY && p.z < z + 0.5 + BODY; });

/** Один шаг мира. Игроки уже сходили: их места пришли от них самих. */
export function step(w, m, dt = DT) {
  const api = tools(w, m); w.t += dt;
  for (const d of w.dr) d.k = clamp(d.k + (d.o ? dt : -dt) * 2.6);
  if (w.done) { w.done += dt; w.noise.length = 0; return; } if (w.over) { w.over += dt; w.noise.length = 0; return; }
  for (const p of w.pl) {
    if (p.away) continue;
    if (p.out) {   // темнеет, потом игрок приходит в себя в дальнем углу
      const was = p.out; p.out += dt; if (was < FADE && p.out >= FADE) { if (w.pl.filter((q) => !q.away).every((q) => q.lost || q.out)) { w.over = 0.001; api.event('over', p); return; } p.lost = 1; carry(w, m, p); }
      if (p.out > BACK) { p.out = 0; p.safe = w.t + 12; api.say(p, 'lost'); api.event('woke', p); } continue;
    }
    if (!p.low && p.mv > 0.6) { p.sd += p.mv * dt; if (p.sd > (p.run ? 1.15 : 0.75)) { p.sd = 0; api.noise(p.x, p.z, p.run ? NOISE.run : NOISE.walk, p); } }
    if (p.lost) { const f = w.pl.find((q) => q !== p && !q.away && !q.out && !q.lost && Math.hypot(q.x - p.x, q.z - p.z) < 1.9 && sees(m, w.dr, p.x, p.z, q.x, q.z)); if (f) { p.lost = 0; api.event('found', p, { who: f.id }); api.say(f, 'found'); } }
  }
  for (const e of w.en) { e.away = (e.away || 0); KINDS[e.kind](e, w, m, dt, api); } w.noise.length = 0;
}
/** Утаскивает вглубь: туда, где подальше и от друзей, и от существ. */
function carry(w, m, p) {
  const others = [...w.pl.filter((q) => q !== p && !q.away), ...w.en], F = field(m, w.dr, p.x, p.z); let best = m.spots.deep[0], v = -1;
  for (const s of m.spots.deep) { const d = Math.min(F[cellOf(m, ...s)] / 10, ...others.map((q) => Math.hypot(q.x - s[0], q.z - s[1]) * 1.2)); if (d > v) { v = d; best = s; } } place(m, w, p, best); p.st = 1;
}
