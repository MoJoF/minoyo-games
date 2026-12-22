// Снежки в Мисоке: бросок вместо удара, три попадания — и садись в сугроб. Ни жизни, ни силы оружия тут не считаются.
// w.snow — идёт игра: { box — границы поля, ready — сколько секунд до начала, end — сколько прошло после последнего попадания }; e.marks — сколько раз попали, e.out — сидит в сугробе.
// Снежок — обычный снаряд (sim.js, stepShots) вида 'snow'. Кто судит и что говорит — в misoka.js и text.js.
import { angDiff, clamp, lerpAng, rand } from './math.js';
import { HEROES } from './heroes.js';
import { STEP, damp, dirTo, dist, emit, isPlayer, makeEnt, safe, set, shoot, steer } from './sim.js';

export const FIELD = { x0: 15.6, x1: 32.4, z0: 18.8, z1: 31.2 }, MARKS = 3, TOSS = { at: 0.13, dur: 0.4 };
const SPEED = 14, KID = { wind: 0.62, rest: 0.45, speed: 4.4, near: 6, far: 9.5 }, TEAM = ['boyA', 'girlA', 'boyB', 'girlA', 'boyA', 'boyB'];
const up = (w, mine) => w.ents.filter((e) => isPlayer(e) === mine && !e.out && (mine || e.kind === 'snowkid'));

/** Начать: свои у южного края, ребятня у северного. Чем больше героинь, тем больше ребят. */
export function startSnow(w) {
  const us = up(w, true), n = clamp(us.length + 2, 3, 6), row = (i, k) => (FIELD.x0 + FIELD.x1) / 2 + (i - (k - 1) / 2) * 3; w.snow = { box: FIELD, ready: 1.5, end: 0 }; w.shots = []; w.zones = [];
  us.forEach((h, i) => { h.x = h.px = row(i, us.length); h.z = h.pz = FIELD.z1 - 1.6; h.f = h.pf = Math.PI; h.vx = h.vz = 0; h.marks = 0; h.out = false; h.grace = 0; set(h, 'idle'); });
  for (let i = 0; i < n; i++) w.ents.push(makeEnt(w, 'snowkid', row(i, n), FIELD.z0 + 1.4, 0, 1, { as: TEAM[i], marks: 0, out: false, side: i % 2 ? 1 : -1, wait: 0.5 + i * 0.5, r: 0.36 }));
}
/** Убрать всё, что было игрой. */
export function clearSnow(w) { w.snow = null; w.ents = w.ents.filter((e) => e.kind !== 'snowkid'); w.shots = w.shots.filter((s) => s.kind !== 'snow'); for (const h of w.ents) if (h.marks !== undefined) { delete h.marks; delete h.out; if (h.st === 'sat' || h.st === 'toss') set(h, 'idle'); } }
/** Шаг игры. Возвращает true — победили свои, false — ребятня, null — ещё играют. */
export function stepSnow(w) {
  const G = w.snow; if (G.ready > 0) G.ready -= STEP; const us = up(w, true).length, kids = up(w, false).length; if (us && kids) return null;
  G.end += STEP; if (G.end < 1.3) return null; clearSnow(w); return us > 0;
}

/** Бросить. Рэя бросает по два: правила этого не запрещают. */
export function toss(w, e) { for (const k of e.kind === 'reya' ? [-0.07, 0.07] : [0]) shoot(w, e, e.f + k, 'snow', SPEED, 0, 3, { life: 1.1, r: 0.3 }); }
/** Снежок долетел. true — рассыпался, false — летит дальше: увернулась или отбила. */
export function splat(w, s, src, o) {
  if (o.out || s.hit.includes(o.id)) return false; s.hit.push(o.id); const a = Math.atan2(s.vx, s.vz); if (safe(o)) { emit(w, 'evade', { x: o.x, z: o.z, a }, o); return false; }
  if (isPlayer(o) && o.st === 'block' && Math.abs(angDiff(o.f, a + Math.PI)) < 1.4) {
    if (o.t > HEROES[o.kind].parry * (o.hasty ? 0.35 : 1)) return true;
    const f = src !== s && !src.out ? dirTo(s, src) : a + Math.PI, v = SPEED * 1.3; Object.assign(s, { foe: false, owner: o.id, f, vx: Math.sin(f) * v, vz: Math.cos(f) * v, hit: [o.id], life: 1.1, back: true }); o.neat = true; o.hasty = false; o.t = 0; emit(w, 'snowback', { x: o.x, z: o.z }, o); return false;   // точный блок — снежок летит назад
  }
  if (o.grace > 0) return true;   // только что попали: второй снежок подряд не считается
  o.marks = (o.marks || 0) + 1; o.grace = 0.7; o.vx = Math.sin(a) * 3; o.vz = Math.cos(a) * 3; set(o, 'hurt'); emit(w, 'snowhit', { x: o.x, z: o.z, hero: isPlayer(o) }, src);
  if (o.marks >= MARKS) { o.out = true; o.vx = o.vz = 0; set(o, 'sat'); emit(w, 'snowout', { x: o.x, z: o.z, hero: isPlayer(o) }, src); } return true;
}

const near = (w, e, list) => { let p = null; for (const q of list) if (!p || dist(e, q) < dist(e, p)) p = q; return p; };
/** Летящий в e снежок, от которого ещё можно уйти. */
const coming = (w, e, foe, reach) => w.shots.find((s) => { if (s.kind !== 'snow' || !!s.foe !== foe) return false; const x = e.x - s.x, z = e.z - s.z, along = (x * s.vx + z * s.vz) / Math.hypot(s.vx, s.vz); return along > 0 && along < reach && Math.abs(x * Math.cos(s.f) - z * Math.sin(s.f)) < 0.8; });
/** Ребёнок из чужой команды: держится поодаль, ходит вбок, замахивается у всех на виду и иногда отпрыгивает. */
export function stepKid(w, e) {
  if (e.grace > 0) e.grace -= STEP; if (e.out || !w.snow) { damp(e, 9); return; } if (e.hop > 0) e.hop -= STEP;
  const p = near(w, e, up(w, true)), d = p ? dist(e, p) : 99, a = p ? dirTo(e, p) : e.f, lead = p ? Math.atan2(p.x + p.vx * d / SPEED * 0.9 - e.x, p.z + p.vz * d / SPEED * 0.9 - e.z) : a;   // lead — куда бросать, чтобы попасть по бегущей
  switch (e.st) {
    case 'hurt': damp(e, 8); if (e.t > 0.4) { set(e, 'idle'); e.wait = 0.3; } return;
    case 'slip': damp(e, 5); if (e.t > 0.34) set(e, 'idle'); return;
    case 'draw': damp(e, 10); if (e.t < KID.wind - 0.1) e.f = lerpAng(e.f, lead, 0.22); if (e.t < KID.wind) return; shoot(w, e, e.f + (rand(w) - 0.5) * 0.1, 'snow', SPEED * 0.86, 0, 3, { life: 1.4, r: 0.3 }); set(e, 'rest'); return;
    case 'rest': damp(e, 9); if (e.t > KID.rest) { set(e, 'idle'); e.wait = 0.3 + rand(w) * 1; e.side = rand(w) < 0.5 ? -1 : 1; } return;
    default:
  }
  if (!p) { damp(e, 9); return; } e.f = lerpAng(e.f, a, 0.14); if (w.snow.ready > 0) { damp(e, 9); return; }
  const s = !(e.hop > 0) && coming(w, e, false, 2.6); if (s) { e.hop = 1.6; if ((s.id + e.id) % 5 < 2) { set(e, 'slip'); e.vx = Math.cos(s.f) * 8 * e.side; e.vz = -Math.sin(s.f) * 8 * e.side; return; } }
  e.wait -= STEP; if (e.wait <= 0 && d < 15 && w.ents.filter((o) => o.kind === 'snowkid' && o.st === 'draw').length < (up(w, true).length > 2 ? 3 : 2)) { set(e, 'draw'); emit(w, 'draw', { x: e.x, z: e.z }); return; }
  const fwd = d > KID.far ? 1 : d < KID.near ? -1 : 0, x = Math.sin(a) * fwd + Math.cos(a) * e.side * 0.6, z = Math.cos(a) * fwd - Math.sin(a) * e.side * 0.6; steer(e, x * KID.speed, z * KID.speed, 7); const B = w.snow.box; if ((e.x < B.x0 + 1.2 && e.side * Math.cos(a) < 0) || (e.x > B.x1 - 1.2 && e.side * Math.cos(a) > 0)) e.side = -e.side;
}
/** Спутница в игре: бросает, ходит вбок и уворачивается через раз. */
export function snowBot(w, h) {
  const I = { mx: 0, mz: 0, aim: null, run: false, block: false, atk: false, dodge: false }, f = !h.out && near(w, h, up(w, false)); if (!f) return I;
  const a = dirTo(h, f), d = dist(h, f), t = Math.round(w.time * 60) + h.id * 23, side = Math.sin(w.time * 0.9 + h.id * 2) > 0 ? 1 : -1, fwd = d > 9 ? 0.9 : d < 5.5 ? -0.9 : 0, s = coming(w, h, true, 2.4);
  I.mx = Math.sin(a) * fwd + Math.cos(a) * side * 0.4; I.mz = Math.cos(a) * fwd - Math.sin(a) * side * 0.4; I.aim = a + 0.18 * Math.sin(t); I.atk = w.snow.ready <= 0 && d < 12 && t % 76 === 0; if (s && (t + s.id) % 5 === 0) { I.dodge = true; I.mx = Math.cos(s.f); I.mz = -Math.sin(s.f); } return I;
}
