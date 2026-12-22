// Враги и боссы: числа и повадки. Урон, снаряды и опасные зоны — в sim.js.
import { angDiff, clamp, lerpAng, rand } from './math.js';
import { HALF } from './level.js';
import { STEP, alive, damp, dirTo, dist, emit, foesOf, isPlayer, makeEnt, set, shoot, steer, strike, zone } from './sim.js';

// Мечник: замах, удар, восстановление
export const FOE = { wind: 0.62, wind2: 0.34, strike: 0.16, rest: 0.75, reach: 2.15, arc: 0.85, dmg: 13 };
// heft — насколько отлетает от ударов, chain — сколько ударов в серии сверх первого, cost — цена в волне
export const FOES = {
  swordsman: { ...FOE, name: 'мечник', hp: 50, heft: 1, chain: 1, again: 0.4, speed: 4.4, keep: 3.7, cost: 1 },
  archer: { name: 'лучник', hp: 36, heft: 1.1, wind: 0.95, rest: 0.7, dmg: 12, speed: 4.2, keep: 8, cost: 1.4 },
  assassin: { name: 'ассасин', hp: 40, heft: 1.2, wind: 0.36, wind2: 0.22, strike: 0.13, rest: 0.55, reach: 1.75, arc: 1, dmg: 9, chain: 1, again: 0.8, speed: 7, keep: 4.6, cost: 1.6 },
  ronin: { name: 'ронин', hp: 105, heft: 0.45, heavy: true, guard: true, wind: 0.78, wind2: 0.42, strike: 0.18, rest: 1.05, reach: 2.7, arc: 0.95, dmg: 18, chain: 2, again: 0.7, speed: 3.6, keep: 3.4, cost: 2.6 },
  oni: { name: 'АКАГИ, КРАСНЫЙ ОНИ', boss: true, hp: 1300, heft: 0, r: 0.85, scale: 1.7, speed: 3.1, keep: 2.6 },
  kitsune: { name: 'СИРАНУИ, ХОЗЯЙКА ОГНЕЙ', boss: true, hp: 1500, heft: 0, r: 0.5, scale: 1.12, speed: 4.4, keep: 7 },
  shogun: { name: 'КУРОНО, СЁГУН НОЧИ', boss: true, hp: 2300, heft: 0, r: 0.6, scale: 1.3, speed: 4, keep: 3.2 },
};

/** Ставит врага поодаль от героинь. k — множитель здоровья. */
export function spawnFoe(w, kind, k = 1, elite = false, at = null) {
  const F = FOES[kind], heroes = w.ents.filter(isPlayer), lead = heroes.find(alive) || heroes[0]; let x = 0, z = -6;
  if (at) [x, z] = at; else if (!F.boss) for (let i = 0; i < 12; i++) {
    const a = rand(w) * 6.28, d = kind === 'archer' ? 9.5 : 7.5;
    x = clamp(lead.x + Math.sin(a) * d, -HALF + 1, HALF - 1); z = clamp(lead.z + Math.cos(a) * d, -HALF + 1, HALF - 1);
    if (heroes.every((h) => Math.hypot(x - h.x, z - h.z) > 4.8)) break;
  }
  const crowd = 1 + (F.boss ? 0.95 : 0.4) * (heroes.length - 1), hp = Math.round(F.hp * k * crowd * (elite ? 2.6 : 1));
  const e = makeEnt(w, kind, x, z, 0, hp, { wait: 0.6 + rand(w) * 1.2, side: rand(w) < 0.5 ? -1 : 1, chain: 0 });
  if (F.r) e.r = F.r; if (elite) { e.elite = true; e.r = 0.5; }
  if (F.boss) { e.wait = 1.2; e.act = ''; e.rage = 0; e.poise = 0; }
  e.f = e.pf = dirTo(e, lead); set(e, 'spawn'); w.ents.push(e);
  emit(w, 'spawn', { x, z, boss: !!F.boss }); return e;
}
/** Кого позвать на сумму sum: в компании врагов больше. */
export function budgetWave(w, pool, sum) {
  const n = w.ents.filter(isPlayer).length, out = []; sum *= 1 + 0.75 * (n - 1);
  while (sum > 0.8 && out.length < 6 + n) { const fit = pool.filter((k) => FOES[k].cost <= sum + 0.4), k = fit.length ? fit[Math.floor(rand(w) * fit.length)] : 'swordsman'; out.push(k); sum -= FOES[k].cost; }
  return out;
}
const near = (w, e) => { let p = null; for (const h of w.ents) if (isPlayer(h) && alive(h) && (!p || dist(e, h) < dist(e, p))) p = h; return p; };
const harm = (w, e, dmg) => dmg * (e.elite ? 1.25 : 1) * (w.mode === 'run' ? 1 + 0.035 * (w.depth - 1) : 1);
const cut = (w, e, reach, arc, dmg, push = 5) => { for (const o of foesOf(w, e)) if (dist(e, o) < reach + o.r && Math.abs(angDiff(e.f, dirTo(e, o))) < arc) strike(w, e, o, harm(w, e, dmg), push); };

export function stepFoe(w, e) {
  if (e.st === 'dead') { damp(e, 6); return; }
  const F = FOES[e.kind], p = near(w, e), d = p ? dist(e, p) : 99, a = p ? dirTo(e, p) : e.f, fx = Math.sin(e.f), fz = Math.cos(e.f);
  if (F.boss) { stepBoss(w, e, F, p, d, a); return; }
  if (e.slip > 0) e.slip -= STEP;
  switch (e.st) {
    case 'spawn': damp(e, 10); if (e.t > 0.7) set(e, 'idle'); return;
    case 'hurt': damp(e, 8); if (e.t > 0.34) { set(e, 'idle'); e.wait = Math.min(e.wait, 0.35); } return;
    case 'stagger': damp(e, 7); if (e.t > 1.3) { set(e, 'idle'); e.wait = 0.5; } return;
    case 'slip': damp(e, 5); if (e.t > 0.32) { set(e, 'idle'); e.wait = 0.1; } return;
    case 'draw':   // лучник целится: до последней четверти секунды ведёт цель
      damp(e, 10); if (e.t < F.wind - 0.24) e.f = lerpAng(e.f, a, 0.2);
      if (e.t >= F.wind) { shoot(w, e, e.f, 'arrow', 17, harm(w, e, F.dmg), 4); set(e, 'rest'); }
      return;
    case 'wind': {
      const need = e.chain ? F.wind2 : F.wind;
      e.f = lerpAng(e.f, a, e.t < need * 0.75 ? 0.16 : 0.02);
      const go = d > F.reach - 0.45 ? 2 : 0; steer(e, fx * go, fz * go, 8);
      if (e.t >= need) { set(e, 'strike'); const s = e.kind === 'assassin' ? 9 : 6.5; e.vx = fx * s; e.vz = fz * s; emit(w, 'swing', { x: e.x, z: e.z, n: 3 }); }
      return;
    }
    case 'strike':
      damp(e, 7);
      if (e.t < F.strike) cut(w, e, F.reach, F.arc, F.dmg);
      if (e.st === 'strike' && e.t > F.strike + 0.1) {
        if (e.chain < F.chain && rand(w) < F.again) { const n = e.chain + 1; set(e, 'wind'); e.chain = n; } else { set(e, 'rest'); e.chain = 0; }
      }
      return;
    case 'rest':
      if (e.kind === 'assassin') steer(e, -fx * 5, -fz * 5, 7); else damp(e, 9);   // ассасин отскакивает
      if (e.t > F.rest) { set(e, 'idle'); e.wait = 0.5 + rand(w) * 1.3; e.side = rand(w) < 0.5 ? -1 : 1; }
      return;
    default:
  }
  e.f = lerpAng(e.f, a, 0.12); e.wait -= STEP;
  if (!p) { steer(e, 0, 0, 8); return; }
  if (e.kind === 'archer') {
    const drawing = w.ents.filter((o) => o.st === 'draw').length;
    if (e.wait <= 0 && drawing < 2 && d > 3 && d < 13) { set(e, 'draw'); emit(w, 'draw', { x: e.x, z: e.z }); return; }
    const fwd = clamp(d - F.keep, -1, 1) * F.speed * (d < 4 ? 1 : 0.7); go(e, a, fwd, 1.6); return;
  }
  // ассасин уходит от удара в последний миг, но не подряд
  if (e.kind === 'assassin' && !(e.slip > 0) && d < 3.4 && p.st === 'attack' && p.t < 0.05 && Math.abs(angDiff(p.f, a + Math.PI)) < 1 && rand(w) < 0.3) { set(e, 'slip'); e.slip = 2.2; const q = a + Math.PI / 2 * e.side; e.vx = Math.sin(q) * 10; e.vz = Math.cos(q) * 10; return; }
  // подходит, кружит на расстоянии и ждёт очереди: одновременно бьют не больше двух на одну героиню
  const busy = w.ents.filter((o) => o.st === 'wind' || o.st === 'strike').length;
  if (e.wait <= 0 && busy < 1 + w.ents.filter((o) => isPlayer(o) && alive(o)).length) {
    if (d < F.reach + 0.15) { set(e, 'wind'); e.chain = 0; emit(w, 'warn', { x: e.x, z: e.z }); return; }
    // ассасин заходит сбоку и со спины
    const flank = e.kind === 'assassin' && d > 2.6 && Math.abs(angDiff(p.f, a + Math.PI)) < 1.7 ? e.side * 0.75 : 0;
    steer(e, Math.sin(a + flank) * F.speed, Math.cos(a + flank) * F.speed, 7); return;
  }
  go(e, a, clamp(d - F.keep, -1, 1) * 2.6, e.kind === 'assassin' ? 3 : 1.3);
}
function go(e, a, fwd, side) { steer(e, Math.sin(a) * fwd + Math.cos(a) * e.side * side, Math.cos(a) * fwd - Math.sin(a) * e.side * side, 7); }

// ---------------------------------------------------------------- боссы
// Приём: when — годится ли сейчас, dur — длительность, run — что происходит; on(t) — миг t наступил на этом шаге
const mine = (e, more) => ({ owner: e.id, ...more });
const pickHero = (w) => { const l = w.ents.filter((h) => isPlayer(h) && alive(h)); return l[Math.floor(rand(w) * l.length)]; };
const helpers = (w, e, kind, n) => { for (let i = 0; i < n; i++) { const a = e.f + Math.PI / 2 + i * Math.PI; spawnFoe(w, kind, 1, false, [clamp(e.x + Math.sin(a) * 4, -12, 12), clamp(e.z + Math.cos(a) * 4, -12, 12)]); } };
export const ACTS = {
  // --- Акаги
  slam: { dur: 1.75, pose: 'over', at: 0.85, when: (d) => d < 5, run(w, e, on, a) {
    if (e.t < 0.5) e.f = lerpAng(e.f, a, 0.12); damp(e, 10);
    if (on(0.5)) { e.gx = e.x + Math.sin(e.f) * 2.5; e.gz = e.z + Math.cos(e.f) * 2.5; zone(w, 'blast', e.gx, e.gz, mine(e, { r: 2.3, at: 0.35, dmg: harm(w, e, 20), push: 8 })); }
    if (on(0.87)) { emit(w, 'slam', { x: e.gx, z: e.gz, foe: true }); zone(w, 'ring', e.gx, e.gz, mine(e, { v: 7.5, max: 10, r: 0, dmg: harm(w, e, 13) })); }
    if (e.rage && on(1.3)) zone(w, 'ring', e.gx, e.gz, mine(e, { v: 7.5, max: 10, r: 0, dmg: harm(w, e, 13) }));
  } },
  sweep: { dur: 1.35, pose: 'side', at: 0.6, when: (d) => d < 4, run(w, e, on, a) {
    if (e.t < 0.5) e.f = lerpAng(e.f, a, 0.1); damp(e, 8);
    if (on(0.55)) { emit(w, 'swing', { x: e.x, z: e.z, n: 2 }); e.hit = []; e.vx = Math.sin(e.f) * 7; e.vz = Math.cos(e.f) * 7; }
    if (e.t > 0.6 && e.t < 0.74) cut(w, e, 3.2, 1.6, 16, 9);
  } },
  charge: { dur: 1.9, pose: 'charge', at: 0.8, when: (d) => d > 4.5, run(w, e, on, a) {
    if (e.t < 0.65) { e.f = lerpAng(e.f, a, 0.14); damp(e, 10); }
    if (on(0.02)) emit(w, 'roar', { x: e.x, z: e.z });
    if (on(0.65)) { e.hit = []; zone(w, 'beam', e.x, e.z, mine(e, { f: e.f, len: 13, w: 0.9, at: 0.15, dmg: 0, show: true })); }
    if (e.t > 0.8 && e.t < 1.7) {
      e.vx = Math.sin(e.f) * 14; e.vz = Math.cos(e.f) * 14; cut(w, e, 1.25, 2, 18, 10);
      const lim = HALF - e.r - 0.15; if (Math.abs(e.x) > lim || Math.abs(e.z) > lim) { set(e, 'stagger'); e.vx = e.vz = 0; emit(w, 'slam', { x: e.x, z: e.z, foe: true }); }   // врезался в стену — открыт
    } else if (e.t >= 1.7) damp(e, 12);
  } },
  // --- Сирануи
  fan: { dur: 1.3, pose: 'cast', at: 0.55, when: (d) => d > 2.5, run(w, e, on, a) {
    e.f = lerpAng(e.f, a, 0.15); damp(e, 6);
    const n = e.rage ? 7 : 5, volley = (o) => { for (let i = 0; i < n; i++) shoot(w, e, e.f + (i - (n - 1) / 2) * 0.24 + o, 'fire', 10, harm(w, e, 11), 4, { r: 0.35 }); };
    if (on(0.55)) volley(0); if (e.rage && on(0.95)) volley(0.12);
  } },
  rain: { dur: 2.4, pose: 'cast', at: 0.4, when: () => true, run(w, e, on) {
    damp(e, 6); const n = e.rage ? 8 : 5;
    for (let i = 0; i < n; i++) if (on(0.35 + i * 1.5 / n)) { const h = pickHero(w); if (h) zone(w, 'blast', clamp(h.x + h.vx * 0.35, -12, 12), clamp(h.z + h.vz * 0.35, -12, 12), mine(e, { r: 1.7, at: 0.9, dmg: harm(w, e, 16), fire: true })); }
  } },
  blink: { dur: 0.75, pose: 'cast', at: 0.3, when: (d) => d < 5, run(w, e, on) {
    damp(e, 12);
    if (on(0.3)) {
      zone(w, 'blast', e.x, e.z, mine(e, { r: 2.3, at: 0.55, dmg: harm(w, e, 15), fire: true })); emit(w, 'blink', { x: e.x, z: e.z });
      let best = null, far = -1; for (let i = 0; i < 8; i++) { const x = (rand(w) - 0.5) * 21, z = (rand(w) - 0.5) * 21, q = Math.min(...w.ents.filter((h) => isPlayer(h) && alive(h)).map((h) => Math.hypot(h.x - x, h.z - z)), 9); if (q > far) { far = q; best = [x, z]; } }
      e.x = e.px = best[0]; e.z = e.pz = best[1]; const p = near(w, e); if (p) e.f = e.pf = dirTo(e, p); emit(w, 'blink', { x: e.x, z: e.z });
    }
  } },
  claw: { dur: 0.95, pose: 'side', at: 0.42, when: (d) => d < 2.8, run(w, e, on, a) {
    if (e.t < 0.35) e.f = lerpAng(e.f, a, 0.2); damp(e, 8);
    if (on(0.38)) { emit(w, 'swing', { x: e.x, z: e.z, n: 1 }); e.hit = []; e.vx = Math.sin(e.f) * 8; e.vz = Math.cos(e.f) * 8; }
    if (e.t > 0.42 && e.t < 0.54) cut(w, e, 2.2, 1.3, 14);
  } },
  spiral: { dur: 3.3, pose: 'cast', at: 0.5, rage: true, when: () => true, run(w, e, on) {
    damp(e, 8); for (let i = 0; i < 24; i++) if (on(0.5 + i * 0.1)) for (const k of [0, 1]) shoot(w, e, i * 0.42 + k * Math.PI, 'fire', 7.5, harm(w, e, 9), 3, { r: 0.35 });
  } },
  // --- Куроно
  combo: { dur: 2.05, pose: 'combo', at: 0.5, when: (d) => d < 5, run(w, e, on, a) {
    const T = [0.5, 0.95, 1.5], k = T.findIndex((t) => e.t < t + 0.14), t0 = T[k] ?? 9; damp(e, 9);
    if (e.t < t0 - 0.06) e.f = lerpAng(e.f, a, 0.16);
    for (const t of T) if (on(t - 0.05)) { emit(w, 'swing', { x: e.x, z: e.z, n: 2 }); e.hit = []; e.vx = Math.sin(e.f) * 9; e.vz = Math.cos(e.f) * 9; }
    if (k >= 0 && e.t > t0) cut(w, e, 2.8, 1.15, k === 2 ? 22 : 14, k === 2 ? 9 : 4);
  } },
  iaido: { dur: 1.45, pose: 'iai', at: 0.8, when: (d) => d > 3, run(w, e, on, a) {
    damp(e, 14);
    if (e.t < 0.32) e.f = lerpAng(e.f, a, 0.3);
    if (on(0.32)) { emit(w, 'sheathe', { x: e.x, z: e.z }); zone(w, 'beam', e.x, e.z, mine(e, { f: e.f, len: 12, w: 0.8, at: 0.5, dmg: harm(w, e, 26), push: 7 })); }
    if (on(0.8)) emit(w, 'iai', { x: e.x, z: e.z });
    if (e.t > 0.8 && e.t < 0.95) { e.vx = Math.sin(e.f) * 62; e.vz = Math.cos(e.f) * 62; } else if (e.t >= 0.95) damp(e, 40);
    if (e.rage && e.t > 1.3 && (e.again || 0) < 2) { const n = (e.again || 0) + 1; e.t = 0; e.tp = 0; e.again = n; }   // в ярости — трижды подряд
  } },
  crescent: { dur: 1.6, pose: 'combo', at: 0.5, when: (d) => d > 3, run(w, e, on, a) {
    e.f = lerpAng(e.f, a, 0.14); damp(e, 8); for (const t of [0.5, 0.82, 1.14]) if (on(t)) { emit(w, 'swing', { x: e.x, z: e.z, n: 2 }); shoot(w, e, e.f, 'dark', 13, harm(w, e, 13), 5, { r: 0.95 }); }
  } },
  night: { dur: 2.7, pose: 'cast', at: 0.4, rage: true, when: () => true, run(w, e, on) {
    damp(e, 10); if (on(0.05)) emit(w, 'roar', { x: e.x, z: e.z });
    for (const [n, t] of [[0, 0.4], [1, 1.2]]) if (on(t)) for (let i = 0; i < 9; i++) { const q = i * 0.698 + n * 0.35, r = i % 3 ? (n ? 8 : 6) : 3; zone(w, 'blast', clamp(e.x + Math.sin(q) * r, -12, 12), clamp(e.z + Math.cos(q) * r, -12, 12), mine(e, { r: 1.8, at: 1, dmg: harm(w, e, 17) })); }
  } },
  // --- перелом боя: рёв, свита
  roar: { dur: 1.4, pose: 'cast', at: 0.4, never: true, when: () => false, run(w, e, on) {
    damp(e, 10); if (on(0.4)) { emit(w, 'roar', { x: e.x, z: e.z, big: true }); zone(w, 'ring', e.x, e.z, mine(e, { v: 9, max: 7, r: 0, dmg: 6, push: 12 })); helpers(w, e, e.kind === 'shogun' ? 'assassin' : e.kind === 'oni' ? 'swordsman' : 'archer', 2); }
  } },
};
const BOOK = { oni: ['slam', 'sweep', 'charge'], kitsune: ['fan', 'rain', 'blink', 'claw', 'spiral'], shogun: ['combo', 'iaido', 'crescent', 'night'] };

function stepBoss(w, e, F, p, d, a) {
  if (e.st === 'spawn') { damp(e, 10); if (e.t > 1) set(e, 'idle'); return; }
  if (e.st === 'stagger') { damp(e, 8); if (e.t > 2) { set(e, 'idle'); e.wait = 0.3; } return; }
  if (e.st === 'act') {
    const A = ACTS[e.act], was = e.tp || 0; e.tp = e.t; const on = (t) => was < t && e.t >= t; A.run(w, e, on, a);
    if (e.st === 'act' && e.t >= A.dur) { set(e, 'idle'); e.wait = (e.rage ? 0.45 : 0.8) + rand(w) * 0.5; e.side = rand(w) < 0.5 ? -1 : 1; }
    return;
  }
  const begin = (act) => { set(e, 'act'); e.act = act; e.tp = 0; e.again = 0; if (['slam', 'sweep', 'claw', 'combo', 'charge'].includes(act)) emit(w, 'warn', { x: e.x, z: e.z }); };
  e.f = lerpAng(e.f, a, 0.1); e.wait -= STEP;
  if (!p) { steer(e, 0, 0, 8); return; }
  if (!e.rage && e.hp < e.maxHp * 0.5) { e.rage = 1; begin('roar'); return; }
  if (e.rage === 1 && e.kind === 'shogun' && e.hp < e.maxHp * 0.22) { e.rage = 2; begin('roar'); return; }
  if (e.wait <= 0) {
    const fit = BOOK[e.kind].filter((k) => k !== e.act && (!ACTS[k].rage || e.rage) && ACTS[k].when(d)); if (fit.length) { begin(fit[Math.floor(rand(w) * fit.length)]); return; }
  }
  go(e, a, e.wait <= 0 ? F.speed : clamp(d - F.keep, -1, 1) * F.speed * 0.7, 1.2);
}
