// Враги и боссы: числа и повадки. Урон, снаряды и опасные зоны — в sim.js.
import { angDiff, clamp, lerpAng, rand } from './math.js';
import { TEXT } from './text.js';
import { through } from './homes.js';
import { roomOf } from './level.js';
import { STEP, alive, damp, dirTo, dist, edges, emit, foesOf, inside, isPlayer, makeEnt, set, shoot, steer, strike, zone } from './sim.js';

// Мечник: замах, удар, восстановление
export const FOE = { wind: 0.62, wind2: 0.34, strike: 0.16, rest: 0.75, reach: 2.15, arc: 0.85, dmg: 13 };
// wise — в истории закрывается после двух ударов подряд; heft — насколько отлетает от ударов, chain — сколько ударов в серии сверх первого, cost — цена в волне
export const FOES = {
  swordsman: { ...FOE, wise: true, hp: 50, heft: 1, chain: 1, again: 0.4, speed: 4.4, keep: 3.7, cost: 1 },
  archer: { hp: 36, heft: 1.1, wind: 0.95, rest: 0.7, dmg: 12, speed: 4.2, keep: 8, cost: 1.4 },
  assassin: { hp: 40, heft: 1.2, wind: 0.36, wind2: 0.22, strike: 0.13, rest: 0.55, reach: 1.75, arc: 1, dmg: 9, chain: 1, again: 0.8, speed: 7, keep: 4.6, cost: 1.6 },
  ronin: { hp: 105, heft: 0.45, heavy: true, guard: true, wind: 0.78, wind2: 0.42, strike: 0.18, rest: 1.05, reach: 2.7, arc: 0.95, dmg: 18, chain: 2, again: 0.7, speed: 3.6, keep: 3.4, cost: 2.6 },
  // только в истории. Копейщик: min — ближе этого копьё не достаёт. Заклинатель: круги под ноги, сбить его — и они погаснут
  spear: { hp: 48, heft: 0.8, wind: 0.8, wind2: 0.42, strike: 0.14, rest: 1, reach: 3.7, min: 1.5, arc: 0.24, dmg: 14, chain: 1, again: 0.4, speed: 4.2, keep: 4.6, cost: 1.6 },
  caster: { hp: 36, heft: 1.1, wind: 0.9, rest: 1.2, dmg: 12, speed: 3.6, keep: 7.5, cost: 1.8 },
  // боссы: quick — во сколько раз короче передышка между приёмами, poise — сколько парирований откроют, rage — при какой доле здоровья начинается новая фаза
  tomoe: { boss: true, hp: 1300, heft: 0, r: 0.5, scale: 1.18, speed: 3.9, keep: 3.7, poise: 3, rage: [0.5], help: 'swordsman' },
  ito: { boss: true, hp: 1450, heft: 0, r: 0.46, scale: 1.12, speed: 5, keep: 5, poise: 3, rage: [0.5], help: 'assassin' },
  shogun: { boss: true, hp: 2300, heft: 0, r: 0.6, scale: 1.3, speed: 4, keep: 3.2, poise: 5, rage: [0.65, 0.3], help: 'ronin' },
  // дополнения: хозяин ста свечей, тень без человека и капитан полудня
  ao: { boss: true, hp: 1450, heft: 0, r: 0.46, scale: 1.14, speed: 4.4, keep: 5, poise: 3, rage: [0.55], help: 'assassin' },
  kage: { boss: true, hp: 1650, heft: 0, r: 0.5, scale: 1.2, speed: 4.4, keep: 3.4, poise: 4, rage: [0.5], help: 'swordsman' },
  hagu: { boss: true, hp: 1600, heft: 0, r: 0.55, scale: 1.2, speed: 4.3, keep: 3.4, poise: 3, rage: [0.6], help: 'spear', quick: 0.45 },
  // Старый Год: семь шуб — семь приёмов. Чьё имя назвали, та шуба падает, и её приёма больше нет (e.gone). ward — во сколько раз слабее по нему бьют: О-Току прикрывает остальных
  year: { boss: true, hp: 1700, heft: 0, r: 0.75, scale: 1.55, speed: 3.7, keep: 3.4, poise: 2, rage: [0.5], help: 'swordsman', ward: (e) => (e.gone?.includes('toku') ? 1 : 0.72) },
  // Гомбэй с молотом для моти: бьёт в такт, как по барабану, и сам от этого устаёт. tires — после скольких приёмов переводит дух
  gombei: { boss: true, hp: 1250, heft: 0, r: 0.72, scale: 1.34, speed: 3.4, keep: 3, poise: 3, rage: [0.5], help: 'swordsman', tires: 4 },
  // Гэн с метлой: разминка у усадьбы, spar.js. Медленный замах для начала и обычный, как у мечника
  broom: { ...FOE, hp: 1, heft: 0, wind: 0.95, rest: 0.5, chain: 0, again: 0, speed: 3, keep: 2.4 }, broomfast: { ...FOE, hp: 1, heft: 0, rest: 0.4, chain: 2, again: 0.6, speed: 4.4, keep: 2.6 },
  straw: { hp: 900, heft: 0 },   // соломенное чучело: стоит и терпит, school.js
  // ребятня из Мисоки: в снежки с ними играет snowball.js
  snowkid: { hp: 1, heft: 0, speed: 4.4, keep: 8, scale: 0.7 },
  // редкие гости: могут встретиться вместо обычной элиты
  oni: { boss: true, poise: 3, rage: [0.5], help: 'swordsman', hp: 1300, heft: 0, r: 0.85, scale: 1.7, speed: 3.1, keep: 2.6 },
  kitsune: { boss: true, poise: 3, rage: [0.5], help: 'archer', hp: 1500, heft: 0, r: 0.5, scale: 1.12, speed: 4.4, keep: 7 },
};
for (const id in FOES) FOES[id].name = TEXT.foes[id];

/** Ставит врага поодаль от героинь. k — множитель здоровья. */
export function spawnFoe(w, kind, k = 1, elite = false, at = null) {
  const F = FOES[kind], heroes = w.ents.filter(isPlayer), lead = heroes.find(alive) || heroes[0]; let x = 0, z = -6;
  if (at) [x, z] = at; else if (!F.boss) for (let i = 0; i < 12; i++) {
    const a = rand(w) * 6.28, d = kind === 'archer' ? 9.5 : 7.5;
    [x, z] = inside(w, lead.x + Math.sin(a) * d, lead.z + Math.cos(a) * d);
    if (heroes.every((h) => Math.hypot(x - h.x, z - h.z) > 4.8)) break;
  }
  const crowd = 1 + (F.boss ? 0.95 : 0.4) * (w.mode === 'story' ? 0 : heroes.length - 1), hp = Math.round(F.hp * k * crowd * (elite ? 2.6 : 1));
  const e = makeEnt(w, kind, x, z, 0, hp, { wait: 0.6 + rand(w) * 1.2, side: rand(w) < 0.5 ? -1 : 1, chain: 0 });
  if (F.r) e.r = F.r; if (elite) { e.elite = true; e.r = 0.5; }
  if (F.boss) { e.wait = 1.2; e.act = ''; e.rage = 0; e.poise = 0; } else if (w.room.skin) e.skin = w.room.skin;   // в чужих краях и враги выглядят иначе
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
/** Удар дугой; near — доля урона вплотную: длинное древко вблизи бьёт слабее. */
const cut = (w, e, reach, arc, dmg, push = 5, near = 1, min = 0) => { for (const o of foesOf(w, e)) { const d = dist(e, o); if (d >= min && d < reach + o.r && Math.abs(angDiff(e.f, dirTo(e, o))) < arc) strike(w, e, o, harm(w, e, dmg) * (d < 1.6 ? near : 1), push); } };

export function stepFoe(w, e) {
  if (e.kind === 'caster' && ['hurt', 'stagger', 'dead'].includes(e.st) && w.zones.some((q) => q.owner === e.id)) w.zones = w.zones.filter((q) => q.owner !== e.id);   // сбили — круги гаснут
  if (e.st === 'dead') { damp(e, 6); return; }
  if (e.kind === 'straw') { damp(e, 20); if (e.st !== 'idle' && e.t > 0.5) set(e, 'idle'); return; }
  if (e.sleep) { rest(w, e); return; }
  const F = FOES[e.kind], p = near(w, e), d = p ? dist(e, p) : 99, a = p ? dirTo(e, p) : e.f, fx = Math.sin(e.f), fz = Math.cos(e.f);
  if (F.boss) { stepBoss(w, e, F, p, d, a); return; }
  if (e.slip > 0) e.slip -= STEP;
  if (e.calm) { damp(e, 9); e.f = lerpAng(e.f, a, 0.08); if (e.st !== 'idle') set(e, 'idle'); return; }   // стоит и смотрит
  switch (e.st) {
    case 'spawn': damp(e, 10); if (e.t > 0.7) set(e, 'idle'); return;
    case 'hurt': damp(e, 8); if (e.t > 0.34) { set(e, 'idle'); e.wait = Math.min(e.wait, 0.35); } return;
    case 'stagger': damp(e, 7); if (e.t > 1.3) { set(e, 'idle'); e.wait = 0.5; } return;
    case 'slip': damp(e, 5); if (e.t > 0.32) { set(e, 'idle'); e.wait = 0.1; } return;
    case 'guard':   // закрылся после двух ударов: спереди не пробить, обойти или сбить приёмом — можно. Сразу за этим — ответный удар
      damp(e, 10); e.f = lerpAng(e.f, a, 0.05);
      if (e.t > (e.rung ? 0.3 : 0.8)) { e.rung = false; if (d < F.reach + 0.6) { set(e, 'wind'); e.chain = F.chain; emit(w, 'warn', { x: e.x, z: e.z }); } else { set(e, 'idle'); e.wait = 0.3; } }
      return;
    case 'cast':   // заклинатель: круг ложится туда, куда бежит героиня
      damp(e, 10); e.f = lerpAng(e.f, a, 0.1);
      if (p) for (const t of [0.2, 0.85]) if (e.t >= t && e.t - STEP < t) zone(w, 'blast', p.x + p.vx * 0.3, p.z + p.vz * 0.3, { owner: e.id, r: 1.6, at: 1, dmg: harm(w, e, F.dmg) });
      if (e.t > 1.9) set(e, 'rest');
      return;
    case 'draw':   // лучник целится: до последней четверти секунды ведёт цель
      damp(e, 10); if (e.t < F.wind - 0.24) e.f = lerpAng(e.f, a, 0.2);
      if (e.t >= F.wind) { shoot(w, e, e.f, 'arrow', 17, harm(w, e, F.dmg), 4); set(e, 'rest'); }
      return;
    case 'wind': {
      const need = e.chain ? F.wind2 : F.wind;
      e.f = lerpAng(e.f, a, e.t < need * 0.75 ? 0.16 : 0.02);
      const go = d > F.reach - 0.45 ? 2 : 0; steer(e, fx * go, fz * go, 8);
      if (e.t >= need) { set(e, 'strike'); const s = e.kind === 'assassin' ? 9 : e.kind === 'spear' ? 4 : 6.5; e.vx = fx * s; e.vz = fz * s; emit(w, 'swing', { x: e.x, z: e.z, n: 3 }); }
      return;
    }
    case 'strike':
      damp(e, 7);
      if (e.t < F.strike) cut(w, e, F.reach, F.arc, F.dmg, 5, 1, F.min);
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
  const gate = w.tale && through(roomOf(w.room), e, p); if (gate) { const q = Math.atan2(gate[0] - e.x, gate[1] - e.z); e.f = lerpAng(e.f, q, 0.2); steer(e, Math.sin(q) * F.speed, Math.cos(q) * F.speed, 7); return; }   // между ними стена дома: идёт через дверь
  if (e.kind === 'archer') {
    const drawing = w.ents.filter((o) => o.st === 'draw').length;
    if (e.wait <= 0 && drawing < 2 && d > 3 && d < 13) { set(e, 'draw'); emit(w, 'draw', { x: e.x, z: e.z }); return; }
    const fwd = clamp(d - F.keep, -1, 1) * F.speed * (d < 4 ? 1 : 0.7); go(e, a, fwd, 1.6); return;
  }
  // вплотную копейщик и заклинатель бессильны: отскакивают, но не сразу и не подряд
  if ((e.kind === 'spear' || e.kind === 'caster') && d < 2.1) { e.tight = (e.tight || 0) + STEP; if (e.tight > 0.55 && !(e.slip > 0)) { e.tight = 0; set(e, 'slip'); e.slip = 3; e.vx = -fx * 13; e.vz = -fz * 13; return; } } else e.tight = 0;
  if (e.kind === 'caster') {
    if (e.wait <= 0 && d > 2.4 && d < 12 && !w.ents.some((o) => o.st === 'cast')) { set(e, 'cast'); emit(w, 'chant', { x: e.x, z: e.z }); return; }
    go(e, a, clamp(d - F.keep, -1, 1) * F.speed * (d < 5 ? 1 : 0.7), 1.2); return;
  }
  // ассасин уходит от удара в последний миг, но не подряд
  if (e.kind === 'assassin' && !(e.slip > 0) && d < 3.4 && p.st === 'attack' && p.t < 0.05 && Math.abs(angDiff(p.f, a + Math.PI)) < 1 && rand(w) < 0.3) { set(e, 'slip'); e.slip = 2.2; const q = a + Math.PI / 2 * e.side; e.vx = Math.sin(q) * 10; e.vz = Math.cos(q) * 10; return; }
  // подходит, кружит на расстоянии и ждёт очереди: одновременно бьют не больше двух на одну героиню
  const busy = w.ents.filter((o) => o.st === 'wind' || o.st === 'strike').length;
  if (e.wait <= 0 && busy < 1 + w.ents.filter((o) => isPlayer(o) && alive(o)).length) {
    if (d < F.reach + 0.15 && d > (F.min || 0)) { set(e, 'wind'); e.chain = 0; emit(w, 'warn', { x: e.x, z: e.z }); return; }
    // ассасин заходит сбоку и со спины
    const flank = e.kind === 'assassin' && d > 2.6 && Math.abs(angDiff(p.f, a + Math.PI)) < 1.7 ? e.side * 0.75 : 0;
    steer(e, Math.sin(a + flank) * F.speed, Math.cos(a + flank) * F.speed, 7); return;
  }
  go(e, a, clamp(d - F.keep, -1, 1) * 2.6, e.kind === 'assassin' ? 3 : 1.3);
}
/** Враг у своего лагеря: стоит, прохаживается, а замаскированный не шевелится. Просыпается сам лагерь — в story.js. */
function rest(w, e) {
  if (e.st !== 'idle' && e.st !== 'spawn') set(e, 'idle'); if (e.st === 'spawn' && e.t > 0.7) set(e, 'idle'); if (e.mask) { damp(e, 12); return; }
  const d = Math.hypot(e.home[0] - e.x, e.home[1] - e.z); if (d > 0.8) { const a = Math.atan2(e.home[0] - e.x, e.home[1] - e.z), v = d > 6 ? 4.5 : 1.5; e.f = lerpAng(e.f, a, 0.08); steer(e, Math.sin(e.f) * v, Math.cos(e.f) * v, 6); } else { damp(e, 9); e.f = lerpAng(e.f, e.look + 0.7 * Math.sin(w.time * 0.6 + e.id), 0.03); }
}
function go(e, a, fwd, side) { steer(e, Math.sin(a) * fwd + Math.cos(a) * e.side * side, Math.cos(a) * fwd - Math.sin(a) * e.side * side, 7); }

// ---------------------------------------------------------------- боссы
// Приём: when — годится ли сейчас, dur — длительность, run — что происходит; on(t) — миг t наступил на этом шаге
const mine = (e, more) => ({ owner: e.id, ...more });
const pickHero = (w) => { const l = w.ents.filter((h) => isPlayer(h) && alive(h)); return l[Math.floor(rand(w) * l.length)]; };
const helpers = (w, e, kind, n) => { for (let i = 0; i < n; i++) { const a = e.f + Math.PI / 2 + i * Math.PI; spawnFoe(w, kind, 1, false, inside(w, e.x + Math.sin(a) * 4, e.z + Math.cos(a) * 4)); } };
/** Серия ударов: hits — мгновения, и каждый можно отбить. o: when, reach, arc, dmg, last — урон последнего, dash — рывок, near, more — что ещё в миг удара. */
const series = (hits, dur, o) => ({
  dur, pose: 'hits', at: hits[0], hits, melee: true, ...o, run(w, e, on, a) {
    const k = hits.findIndex((t) => e.t < t + 0.14), t0 = hits[k] ?? 99, end = k === hits.length - 1; damp(e, 9);
    if (e.t < t0 - 0.06) e.f = lerpAng(e.f, a, 0.16);
    for (const [i, t] of hits.entries()) if (on(t - 0.05)) { emit(w, 'swing', { x: e.x, z: e.z, n: i < hits.length - 1 ? 1 : 2 }); e.hit = []; e.vx = Math.sin(e.f) * (o.dash ?? 9); e.vz = Math.cos(e.f) * (o.dash ?? 9); if (o.more) o.more(w, e, i); }
    if (k >= 0 && e.t > t0 && o.reach) cut(w, e, o.reach, o.arc, end ? o.last ?? o.dmg : o.dmg, end ? 8 : 4, o.near);
  },
});
/** Прыжок на героиню: с мига t0 до t1 в воздухе, опускается в точку (gx, gz). */
const fly = (e, t0, t1) => { e.up = e.t > t0 && e.t < t1; if (e.up) { const k = 1 / Math.max(STEP, t1 - e.t + STEP); e.vx = (e.gx - e.x) * k; e.vz = (e.gz - e.z) * k; } else damp(e, 14); };
export const ACTS = {
  // --- Томоэ: длинная нагината. Вплотную взмахи слабее, а прыжок и ветер — для тех, кто держится далеко
  reap: series([0.6, 1.15], 1.7, { pose: 'reap', when: (d) => d < 5, reach: 3.6, arc: 1.5, dmg: 16, near: 0.5, dash: 6 }),
  lunge: series([0.55, 0.95, 1.4], 1.9, { pose: 'thrust', when: (d) => d > 2.4 && d < 8.5, reach: 3.9, arc: 0.32, dmg: 13, last: 18, dash: 15 }),
  whirl: { dur: 2.5, pose: 'whirl', at: 0.65, hits: [0.65, 1, 1.35, 1.7], melee: true, when: (d) => d < 6, run(w, e, on, a) {
    if (e.t < 0.65 || e.t > 1.95) { damp(e, 8); return; }
    steer(e, Math.sin(a) * 4.6, Math.cos(a) * 4.6, 4); for (const t of this.hits) if (on(t)) { e.hit = []; emit(w, 'swing', { x: e.x, z: e.z, n: 2 }); }
    cut(w, e, 3.1, 7, 11, 7, 0.6);
  } },
  vault: { dur: 1.7, pose: 'vault', at: 0.85, when: (d) => d > 4.2, run(w, e, on, a) {
    if (e.t < 0.35) e.f = lerpAng(e.f, a, 0.2);
    if (on(0.35)) { const h = near(w, e) || e; [e.gx, e.gz] = inside(w, h.x, h.z); zone(w, 'blast', e.gx, e.gz, mine(e, { r: 2.2, at: 0.52, dmg: harm(w, e, 19), push: 8 })); emit(w, 'leap', { x: e.x, z: e.z }); }
    fly(e, 0.35, 0.85);
    if (on(0.87)) { emit(w, 'slam', { x: e.x, z: e.z, foe: true }); if (e.rage) zone(w, 'ring', e.x, e.z, mine(e, { v: 7.5, max: 9, r: 0, dmg: harm(w, e, 12) })); }
  } },
  gale: series([0.6, 1.15], 1.7, { pose: 'reap', rage: 1, melee: false, when: (d) => d > 3, dash: 2, more(w, e) { for (const o of [-0.42, 0, 0.42]) shoot(w, e, e.f + o, 'wind', 12, harm(w, e, 12), 6, { r: 0.8 }); } }),
  // --- Ито: гиря притягивает к серпу, круг цепи не достаёт вплотную
  chain: { dur: 2, pose: 'chain', at: 0.7, hits: [0.7, 1.5], when: (d) => d > 3 && d < 10, run(w, e, on, a) {
    const L = 9.5; damp(e, 10); if (e.t < 0.5) e.f = lerpAng(e.f, a, 0.2);
    if (on(0.05)) emit(w, 'whirr', { x: e.x, z: e.z });
    if (on(0.5)) { e.hit = []; e.grab = 0; zone(w, 'beam', e.x, e.z, mine(e, { f: e.f, len: L, w: 0.45, at: 0.2, dmg: 0, show: true })); }
    if (on(0.7)) emit(w, 'hook', { x: e.x, z: e.z });
    e.cl = e.t < 0.7 ? 0 : e.t < 0.95 ? (e.t - 0.7) / 0.25 * L : Math.max(0, L * (1 - (e.t - 0.95) / 0.25));
    if (e.t > 0.7 && e.t < 0.95 && !e.grab) for (const o of foesOf(w, e)) {
      const x = o.x - e.x, z = o.z - e.z, along = x * Math.sin(e.f) + z * Math.cos(e.f), side = Math.abs(x * Math.cos(e.f) - z * Math.sin(e.f));
      if (along > 0 && along < e.cl + 0.4 && side < 0.45 + o.r && strike(w, e, o, harm(w, e, 8), 1) === 'hit' && alive(o)) { e.grab = o.id; break; }
    }
    const o = e.grab && w.ents.find((q) => q.id === e.grab && alive(q));
    if (o && e.t < 1.2) {   // тянет к себе, пока не подтащит
      const d = dist(e, o), v = Math.min(26, Math.max(0, d - 1.7) * 14); o.f = lerpAng(o.f, dirTo(o, e), 0.3); if (o.st !== 'ult') { set(o, 'hurt'); o.vx = -Math.sin(dirTo(e, o)) * v; o.vz = -Math.cos(dirTo(e, o)) * v; } e.cl = d;
    }
    if (e.t > 1.2 && !o) { e.t = 9; return; }
    if (on(1.42)) { e.hit = []; e.cl = 0; emit(w, 'swing', { x: e.x, z: e.z, n: 2 }); e.f = a; e.vx = Math.sin(a) * 8; e.vz = Math.cos(a) * 8; }
    if (e.t > 1.5 && e.t < 1.64) cut(w, e, 2.3, 1.2, 17, 6);
  } },
  wheel: { dur: 2.3, pose: 'wheel', at: 0.9, when: (d) => d > 1.6, run(w, e, on) {
    damp(e, 10); if (on(0.02)) { emit(w, 'whirr', { x: e.x, z: e.z }); zone(w, 'band', e.x, e.z, mine(e, { r0: 2.3, r: 5.6, at: 0.9, dmg: harm(w, e, 15), push: 7 })); }
    if (on(0.95)) emit(w, 'lash', { x: e.x, z: e.z });
    if (e.rage && on(1)) zone(w, 'blast', e.x, e.z, mine(e, { r: 2.5, at: 0.75, dmg: harm(w, e, 15), push: 7 }));   // в ярости следом бьёт и середину
    if (!e.rage && e.t > 1.5) e.t = 9;
  } },
  sickle: series([0.4, 0.66, 1.05], 1.5, { when: (d) => d < 3.2, reach: 2.2, arc: 1.2, dmg: 9, last: 14, dash: 8 }),
  smoke: { dur: 1.55, pose: 'smoke', at: 0.95, hits: [0.95], when: (d) => d < 3.6 || d > 6.5, run(w, e, on, a) {
    damp(e, 10); e.hid = e.t > 0.3 && e.t < 0.78;
    if (on(0.3)) {
      emit(w, 'smoke', { x: e.x, z: e.z }); const h = pickHero(w) || e, s = h.f + Math.PI + (rand(w) - 0.5) * 1.2;
      const [x, z] = inside(w, h.x + Math.sin(s) * 2, h.z + Math.cos(s) * 2); e.x = e.px = x; e.z = e.pz = z; zone(w, 'blast', e.x, e.z, mine(e, { r: 0.9, at: 0.48, dmg: 0, show: true }));
    }
    if (on(0.78)) { emit(w, 'smoke', { x: e.x, z: e.z }); emit(w, 'warn', { x: e.x, z: e.z }); }
    if (e.t > 0.3 && e.t < 0.9) e.f = a;
    if (on(0.9)) { e.hit = []; emit(w, 'swing', { x: e.x, z: e.z, n: 2 }); e.vx = Math.sin(e.f) * 7; e.vz = Math.cos(e.f) * 7; }
    if (e.t > 0.95 && e.t < 1.09) cut(w, e, 2.4, 1.3, 17, 6);
  } },
  web: { dur: 3.3, pose: 'cast', at: 0.4, rage: 1, when: () => true, run(w, e, on) {   // цепи вылетают из темноты со всех сторон
    damp(e, 8); if (on(0.05)) emit(w, 'whirr', { x: e.x, z: e.z });
    for (let i = 0; i < 6; i++) if (on(0.35 + i * 0.38)) { const h = pickHero(w), f = rand(w) * 6.28; if (h) zone(w, 'beam', h.x - Math.sin(f) * 9, h.z - Math.cos(f) * 9, mine(e, { f, len: 18, w: 0.5, at: 0.75, dmg: harm(w, e, 14), chain: true })); }
  } },
  // --- Акаги
  slam: { dur: 1.75, pose: 'over', at: 0.85, when: (d) => d < 5, run(w, e, on, a) {
    if (e.t < 0.5) e.f = lerpAng(e.f, a, 0.12); damp(e, 10);
    if (on(0.5)) { e.gx = e.x + Math.sin(e.f) * 2.5; e.gz = e.z + Math.cos(e.f) * 2.5; zone(w, 'blast', e.gx, e.gz, mine(e, { r: 2.3, at: 0.35, dmg: harm(w, e, 20), push: 8 })); }
    if (on(0.87)) { emit(w, 'slam', { x: e.gx, z: e.gz, foe: true }); zone(w, 'ring', e.gx, e.gz, mine(e, { v: 7.5, max: 10, r: 0, dmg: harm(w, e, 13) })); }
    if (e.rage && on(1.3)) zone(w, 'ring', e.gx, e.gz, mine(e, { v: 7.5, max: 10, r: 0, dmg: harm(w, e, 13) }));
  } },
  sweep: { dur: 1.35, pose: 'side', at: 0.6, hits: [0.6], melee: true, when: (d) => d < 4, run(w, e, on, a) {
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
      const b = edges(w), lim = e.r + 0.15; if (Math.min(e.x - b.x0, b.x1 - e.x, e.z - b.z0, b.z1 - e.z) < lim) { set(e, 'stagger'); e.vx = e.vz = 0; emit(w, 'slam', { x: e.x, z: e.z, foe: true }); }   // врезался в стену — открыт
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
    for (let i = 0; i < n; i++) if (on(0.35 + i * 1.5 / n)) { const h = pickHero(w); if (h) zone(w, 'blast', ...inside(w, h.x + h.vx * 0.35, h.z + h.vz * 0.35), mine(e, { r: 1.7, at: 0.9, dmg: harm(w, e, 16), fire: true })); }
  } },
  blink: { dur: 0.75, pose: 'cast', at: 0.3, when: (d) => d < 5, run(w, e, on) {
    damp(e, 12);
    if (on(0.3)) {
      zone(w, 'blast', e.x, e.z, mine(e, { r: 2.3, at: 0.55, dmg: harm(w, e, 15), fire: true })); emit(w, 'blink', { x: e.x, z: e.z });
      let best = null, far = -1; for (let i = 0; i < 8; i++) { const [x, z] = w.mode === 'story' ? inside(w, e.x + (rand(w) - 0.5) * 16, e.z + (rand(w) - 0.5) * 16, 2.5) : [(rand(w) - 0.5) * 21, (rand(w) - 0.5) * 21], q = Math.min(...w.ents.filter((h) => isPlayer(h) && alive(h)).map((h) => Math.hypot(h.x - x, h.z - z)), 9); if (q > far) { far = q; best = [x, z]; } }
      e.x = e.px = best[0]; e.z = e.pz = best[1]; const p = near(w, e); if (p) e.f = e.pf = dirTo(e, p); emit(w, 'blink', { x: e.x, z: e.z });
    }
  } },
  claw: { dur: 0.95, pose: 'side', at: 0.42, hits: [0.42], melee: true, when: (d) => d < 2.8, run(w, e, on, a) {
    if (e.t < 0.35) e.f = lerpAng(e.f, a, 0.2); damp(e, 8);
    if (on(0.38)) { emit(w, 'swing', { x: e.x, z: e.z, n: 1 }); e.hit = []; e.vx = Math.sin(e.f) * 8; e.vz = Math.cos(e.f) * 8; }
    if (e.t > 0.42 && e.t < 0.54) cut(w, e, 2.2, 1.3, 14);
  } },
  spiral: { dur: 3.3, pose: 'cast', at: 0.5, rage: 1, when: () => true, run(w, e, on) {
    damp(e, 8); for (let i = 0; i < 24; i++) if (on(0.5 + i * 0.1)) for (const k of [0, 1]) shoot(w, e, i * 0.42 + k * Math.PI, 'fire', 7.5, harm(w, e, 9), 3, { r: 0.35 });
  } },
  // --- Куроно
  combo: series([0.5, 0.95, 1.5], 2.05, { when: (d) => d < 5, reach: 2.8, arc: 1.15, dmg: 14, last: 22 }),
  flurry: series([0.55, 0.76, 0.97, 1.4, 1.61, 1.82, 2.4], 2.9, { when: (d) => d < 4.5, reach: 2.6, arc: 1.1, dmg: 8, last: 20, dash: 7 }),
  ichi: series([0.8, 1.4], 1.95, { pose: 'ichi', when: (d) => d < 4.2, reach: 3, arc: 0.55, dmg: 20, last: 24, dash: 8 }),
  spear: series([0.55, 0.85, 1.15, 1.75], 2.3, { pose: 'thrust', rage: 1, when: (d) => d > 2 && d < 9, reach: 4.4, arc: 0.3, dmg: 13, last: 22, dash: 14 }),
  // молния с высоты: отбитая блоком в последний миг возвращается и открывает самого Куроно
  thunder: { dur: 2.2, pose: 'thunder', at: 0.95, rage: 2, hits: [0.95], when: (d) => d > 2.5, run(w, e, on, a) {
    e.f = lerpAng(e.f, a, 0.2); if (on(0.05)) emit(w, 'roar', { x: e.x, z: e.z });
    if (on(0.3)) [e.gx, e.gz] = inside(w, e.x - Math.sin(a) * 2.5, e.z - Math.cos(a) * 2.5, 2);
    fly(e, 0.3, 1.25);
    if (on(0.95)) shoot(w, e, e.f, 'thunder', 17, harm(w, e, 24), 8, { r: 0.6 });
    for (const [i, t] of [0.6, 1.1, 1.6].entries()) if (on(t)) { const h = pickHero(w), q = rand(w) * 6.28; if (h) zone(w, 'blast', ...inside(w, h.x + Math.sin(q) * i * 1.4, h.z + Math.cos(q) * i * 1.4), mine(e, { r: 1.6, at: 0.9, dmg: harm(w, e, 16), bolt: true })); }
  } },
  iaido: { dur: 1.45, pose: 'iai', at: 0.8, when: (d) => d > 3, run(w, e, on, a) {
    damp(e, 14);
    if (e.t < 0.32) e.f = lerpAng(e.f, a, 0.3);
    if (on(0.32)) { emit(w, 'sheathe', { x: e.x, z: e.z }); zone(w, 'beam', e.x, e.z, mine(e, { f: e.f, len: 12, w: 0.8, at: 0.5, dmg: harm(w, e, 26), push: 7 })); }
    if (on(0.8)) emit(w, 'iai', { x: e.x, z: e.z });
    if (e.t > 0.8 && e.t < 0.95) { e.vx = Math.sin(e.f) * 62; e.vz = Math.cos(e.f) * 62; } else if (e.t >= 0.95) damp(e, 40);
    if (e.rage && e.t > 1.3 && (e.again || 0) < 2) { const n = (e.again || 0) + 1; e.t = 0; e.tp = 0; e.again = n; }   // в ярости — трижды подряд
  } },
  crescent: { dur: 1.6, pose: 'hits', hits: [0.5, 0.82, 1.14], at: 0.5, when: (d) => d > 3, run(w, e, on, a) {
    e.f = lerpAng(e.f, a, 0.14); damp(e, 8); for (const t of [0.5, 0.82, 1.14]) if (on(t)) { emit(w, 'swing', { x: e.x, z: e.z, n: 2 }); shoot(w, e, e.f, 'dark', 13, harm(w, e, 13), 5, { r: 0.95 }); }
  } },
  night: { dur: 2.7, pose: 'cast', at: 0.4, rage: 1, when: () => true, run(w, e, on) {
    damp(e, 10); if (on(0.05)) emit(w, 'roar', { x: e.x, z: e.z });
    for (const [n, t] of [[0, 0.4], [1, 1.2]]) if (on(t)) for (let i = 0; i < 9; i++) { const q = i * 0.698 + n * 0.35, r = i % 3 ? (n ? 8 : 6) : 3; zone(w, 'blast', ...inside(w, e.x + Math.sin(q) * r, e.z + Math.cos(q) * r), mine(e, { r: 1.8, at: 1, dmg: harm(w, e, 17) })); }
  } },
  // --- Аоя: синие огни кругами, дорожка свечей и миг, когда гаснет всё, кроме одной
  wisps: { dur: 2, pose: 'cast', at: 0.5, when: (d) => d > 2.5, run(w, e, on) {
    damp(e, 8); const n = e.rage ? 11 : 9; for (const [k, t] of [0.5, 1, 1.5].entries()) if (on(t) && (k < 2 || e.rage)) for (let i = 0; i < n; i++) shoot(w, e, e.f + (i + k / 2) / n * 6.283, 'wisp', 7.5, harm(w, e, 11), 4, { r: 0.35 });
  } },
  trail: { dur: 1.9, pose: 'cast', at: 0.4, when: (d) => d > 3, run(w, e, on, a) {
    if (e.t < 0.35) e.f = lerpAng(e.f, a, 0.2); damp(e, 9);
    for (let i = 0; i < 7; i++) if (on(0.35 + i * 0.11)) for (const s of e.rage ? [-0.42, 0, 0.42] : [0]) zone(w, 'blast', ...inside(w, e.x + Math.sin(e.f + s) * (2 + i * 1.7), e.z + Math.cos(e.f + s) * (2 + i * 1.7)), mine(e, { r: 1.2, at: 0.6, dmg: harm(w, e, 14), fire: true }));
  } },
  snuff: { dur: 3, pose: 'cast', at: 0.4, rage: 1, when: () => true, run(w, e, on) {   // цел только круг у последней свечи
    damp(e, 10); if (on(0.05)) emit(w, 'roar', { x: e.x, z: e.z });
    if (on(0.3)) { const h = pickHero(w), q = rand(w) * 6.28; if (h) zone(w, 'band', ...inside(w, h.x + Math.sin(q) * 4.6, h.z + Math.cos(q) * 4.6, 3), mine(e, { r0: 2.3, r: 26, at: 1.9, dmg: harm(w, e, 24), push: 5, wick: true })); }
  } },
  fold: series([0.5, 0.8, 1.15, 1.6], 2.1, { when: (d) => d < 4.6, reach: 2.3, arc: 1.2, dmg: 10, last: 17, dash: 9 }),
  // --- Полуденная тень: уходит в землю и встаёт под ногами, режет место крест-накрест
  sink: { dur: 2.3, pose: 'smoke', at: 1.5, when: (d) => d > 2, run(w, e, on, a) {
    e.hid = e.t > 0.25 && e.t < 1.5; if (on(0.25)) emit(w, 'smoke', { x: e.x, z: e.z });
    if (e.hid && e.t < 1.05) steer(e, Math.sin(a) * 7.6, Math.cos(a) * 7.6, 8); else damp(e, 16);
    for (let i = 0; i < 6; i++) if (on(0.3 + i * 0.13)) zone(w, 'blast', e.x, e.z, mine(e, { r: 0.8, at: 0.3, dmg: 0, show: true }));   // бежит пятно на земле
    if (on(1.05)) zone(w, 'blast', e.x, e.z, mine(e, { r: 2.3, at: 0.45, dmg: harm(w, e, 19), push: 8 }));
    if (on(1.5)) { emit(w, 'smoke', { x: e.x, z: e.z }); emit(w, 'slam', { x: e.x, z: e.z, foe: true }); if (e.rage) zone(w, 'ring', e.x, e.z, mine(e, { v: 7.5, max: 9, r: 0, dmg: harm(w, e, 12) })); }
  } },
  cross: { dur: 2.1, pose: 'cast', at: 0.4, when: (d) => d > 1.5, run(w, e, on) {
    damp(e, 9); for (const [k, t] of (e.rage ? [0.35, 0.95] : [0.35]).entries()) if (on(t)) { const h = pickHero(w), f0 = rand(w) * 1.57, n = e.rage ? 3 : 4; if (h) for (let i = 0; i < n; i++) { const f = f0 + i * Math.PI / n; zone(w, 'beam', h.x - Math.sin(f) * 11, h.z - Math.cos(f) * 11, mine(e, { f, len: 22, w: 0.55, at: 0.9 + k * 0.1, dmg: harm(w, e, 15), push: 4 })); } }
  } },
  // --- Хагу: зеркальный щит бросает лучи, полдень расходится кругами
  glare: { dur: 2.7, pose: 'cast', at: 0.5, when: (d) => d > 3, run(w, e, on, a) {
    damp(e, 9); if (e.t < 2) e.f = lerpAng(e.f, a, 0.12); for (let i = 0; i < (e.rage ? 4 : 3); i++) if (on(0.3 + i * 0.48)) { const h = pickHero(w); if (h) zone(w, 'beam', e.x, e.z, mine(e, { f: dirTo(e, h), len: 18, w: 0.8, at: 0.64, dmg: harm(w, e, 17), push: 6 })); }
  } },
  halo: { dur: 3, pose: 'cast', at: 0.4, when: (d) => d < 8, run(w, e, on, a) {   // круг за кругом: шагни туда, где уже погасло
    if (e.rage && on(1.7)) { const h = pickHero(w); if (h) zone(w, 'beam', e.x, e.z, mine(e, { f: dirTo(e, h), len: 18, w: 0.8, at: 0.7, dmg: harm(w, e, 17), push: 6 })); }   // в ярости круги провожает луч
    damp(e, 10); if (on(0.02)) { emit(w, 'roar', { x: e.x, z: e.z }); e.again = rand(w) < 0.5 ? 1 : 0; }
    for (let i = 0; i < 3; i++) if (on(0.2 + i * 0.55)) { const k = e.again ? 2 - i : i, o = mine(e, { at: 0.95, dmg: harm(w, e, 16), push: 5 }); if (k) zone(w, 'band', e.x, e.z, { ...o, r0: k * 2.9, r: (k + 1) * 2.9 }); else zone(w, 'blast', e.x, e.z, { ...o, r: 2.9 }); }
  } },
  // --- Старый Год: coat — чья это шуба. Мешком он бьёт сам, без шуб
  sack: series([0.65, 1.3], 1.9, { when: (d) => d < 5.2, reach: 3.3, arc: 1.4, dmg: 14, last: 18, dash: 7 }),
  pins: { dur: 1.7, pose: 'cast', at: 0.5, coat: 'shino', when: (d) => d > 2.6, run(w, e, on, a) {   // шпильки веером: отбитые летят назад
    damp(e, 8); if (e.t < 1.1) e.f = lerpAng(e.f, a, 0.14); for (const [k, t] of (e.rage ? [0.5, 0.85, 1.2] : [0.5, 0.95]).entries()) if (on(t)) { emit(w, 'swing', { x: e.x, z: e.z, n: 1 }); for (let i = -2; i <= 2; i++) shoot(w, e, e.f + i * 0.2 + (k % 2) * 0.1, 'arrow', 13, harm(w, e, 11), 3, { r: 0.3 }); }
  } },
  mallet: { dur: 1.9, pose: 'over', at: 0.95, coat: 'kyubei', hits: [0.95], when: (d) => d < 6, run(w, e, on, a) {   // молот для моти, с левой руки
    if (e.t < 0.6) e.f = lerpAng(e.f, a, 0.12); damp(e, 10);
    if (on(0.6)) { e.gx = e.x + Math.sin(e.f - 0.3) * 2.6; e.gz = e.z + Math.cos(e.f - 0.3) * 2.6; zone(w, 'blast', e.gx, e.gz, mine(e, { r: 2.4, at: 0.35, dmg: harm(w, e, 20), push: 8 })); }
    for (const t of e.rage ? [0.97, 1.35] : [0.97]) if (on(t)) { emit(w, 'slam', { x: e.gx, z: e.gz, foe: true }); zone(w, 'ring', e.gx, e.gz, mine(e, { v: 7.5, max: 10, r: 0, dmg: harm(w, e, 13) })); }
  } },
  plank: { dur: 2, pose: 'cast', at: 0.4, coat: 'shinta', when: (d) => d > 1.6, run(w, e, on, a) {   // доска ровно в две синты: падает вдоль, потом поперёк
    damp(e, 9); if (e.t < 0.4) e.f = lerpAng(e.f, a, 0.2);
    for (const [k, t] of [0.35, 0.95].entries()) if (on(t)) { const h = pickHero(w); if (h) for (const s of k && e.rage ? [-1.1, 1.1] : [0]) { const f = dirTo(e, h) + k * Math.PI / 2, x = h.x + Math.cos(f) * s, z = h.z - Math.sin(f) * s; zone(w, 'beam', x - Math.sin(f) * 5.5, z - Math.cos(f) * 5.5, mine(e, { f, len: 11, w: 0.75, at: 0.75, dmg: harm(w, e, 16), push: 5 })); } }
  } },
  pounce: { dur: 1.7, pose: 'vault', at: 0.85, coat: 'ryuhei', when: (d) => d > 3.4, run(w, e, on, a) {   // прыжок, как у кота
    if (e.t < 0.35) e.f = lerpAng(e.f, a, 0.2);
    if (on(0.35)) { const h = near(w, e) || e; [e.gx, e.gz] = inside(w, h.x, h.z); zone(w, 'blast', e.gx, e.gz, mine(e, { r: 2.3, at: 0.52, dmg: harm(w, e, 18), push: 8 })); emit(w, 'leap', { x: e.x, z: e.z }); }
    fly(e, 0.35, 0.85); if (on(0.87)) emit(w, 'slam', { x: e.x, z: e.z, foe: true });
  } },
  third: series([0.45, 0.75, 1.75], 2.3, { coat: 'yasuti', when: (d) => d < 5, reach: 3, arc: 1.2, dmg: 11, last: 20, dash: 9 }),   // двое дерутся сразу, третий всегда думает дольше
  allhome: { dur: 1.75, pose: 'smoke', at: 1.05, coat: 'yohei', hits: [1.05], when: () => true, run(w, e, on, a) {   // «Все дома?» — пропадает и заглядывает со спины
    damp(e, 10); e.hid = e.t > 0.3 && e.t < 0.85;
    if (on(0.3)) { emit(w, 'smoke', { x: e.x, z: e.z }); const h = pickHero(w) || e, s = h.f + Math.PI + (rand(w) - 0.5) * 0.9, [x, z] = inside(w, h.x + Math.sin(s) * 2.3, h.z + Math.cos(s) * 2.3); e.x = e.px = x; e.z = e.pz = z; zone(w, 'blast', x, z, mine(e, { r: 1, at: 0.55, dmg: 0, show: true })); }
    if (on(0.85)) { emit(w, 'smoke', { x: e.x, z: e.z }); emit(w, 'warn', { x: e.x, z: e.z }); } if (e.t > 0.3 && e.t < 0.98) e.f = a;
    if (on(1)) { e.hit = []; emit(w, 'swing', { x: e.x, z: e.z, n: 2 }); e.vx = Math.sin(e.f) * 7; e.vz = Math.cos(e.f) * 7; } if (e.t > 1.05 && e.t < 1.19) cut(w, e, 2.7, 1.3, 18, 6);
  } },
  lull: { dur: 2.9, pose: 'cast', at: 0.4, coat: 'toku', when: (d) => d > 1.5, run(w, e, on) {   // колыбельная: медленные круги, их можно переступить рывком или отбить
    damp(e, 10); for (const t of e.rage ? [0.4, 1.1, 1.8] : [0.4, 1.3]) if (on(t)) zone(w, 'ring', e.x, e.z, mine(e, { v: 5.2, max: 11, r: 0, dmg: harm(w, e, 10), push: 3 }));
  } },
  // --- Гомбэй: каждый удар молота ложится в такт праздничного барабана
  pound: { dur: 2.55, pose: 'pound', at: 0.7, hits: [0.7, 1.28, 1.86], when: (d) => d < 6.5, run(w, e, on, a) {   // дон, дон, дон: шаг вперёд — удар
    damp(e, 9); for (const [i, t] of [0.7, 1.28, 1.86].entries()) {
      if (e.t > t - 0.5 && e.t < t - 0.3) e.f = lerpAng(e.f, a, 0.2);
      if (on(t - 0.32)) { e.vx = Math.sin(e.f) * 9; e.vz = Math.cos(e.f) * 9; e.gx = e.x + Math.sin(e.f) * 2.9; e.gz = e.z + Math.cos(e.f) * 2.9; zone(w, 'blast', e.gx, e.gz, mine(e, { r: i === 2 ? 2.6 : 2, at: 0.32, dmg: harm(w, e, i === 2 ? 20 : 14), push: i === 2 ? 8 : 4 })); }
      if (on(t + 0.02)) { emit(w, 'slam', { x: e.gx, z: e.gz, foe: true }); if (i === 2 || e.rage) zone(w, 'ring', e.gx, e.gz, mine(e, { v: 7, max: i === 2 ? 10 : 6, r: 0, dmg: harm(w, e, 12) })); }
    }
  } },
  swipe: series([0.75, 1.33], 1.95, { pose: 'side2', when: (d) => d < 4.6, reach: 3.5, arc: 1.7, dmg: 15, last: 18, dash: 7 }),   // молотом вбок и обратно
  dough: { dur: 2, pose: 'over', at: 0.75, when: (d) => d > 3, run(w, e, on, a) {   // шлёпает по тесту — летят комья
    damp(e, 9); if (e.t < 0.6) e.f = lerpAng(e.f, a, 0.14); for (const [k, t] of (e.rage ? [0.75, 1.15, 1.5] : [0.75, 1.3]).entries()) if (on(t)) { emit(w, 'slam', { x: e.x + Math.sin(e.f) * 1.6, z: e.z + Math.cos(e.f) * 1.6, foe: true }); for (let i = -2; i <= 2; i++) shoot(w, e, e.f + i * 0.26 + (k % 2) * 0.13, 'dough', 9.5, harm(w, e, 11), 4, { r: 0.42 }); }
  } },
  belly: { dur: 1.8, pose: 'vault', at: 0.92, when: (d) => d > 3.6, run(w, e, on, a) {   // прыжок пузом вперёд, тяжёлый и честный
    if (e.t < 0.4) e.f = lerpAng(e.f, a, 0.2); if (on(0.4)) { const h = near(w, e) || e; [e.gx, e.gz] = inside(w, h.x, h.z); zone(w, 'blast', e.gx, e.gz, mine(e, { r: 2.6, at: 0.54, dmg: harm(w, e, 19), push: 9 })); emit(w, 'leap', { x: e.x, z: e.z }); }
    fly(e, 0.4, 0.92); if (on(0.94)) { emit(w, 'slam', { x: e.x, z: e.z, foe: true }); if (e.rage) zone(w, 'ring', e.x, e.z, mine(e, { v: 7, max: 9, r: 0, dmg: harm(w, e, 12) })); }
  } },
  huff: { dur: 2.6, pose: 'huff', at: 9, never: true, when: () => false, run(w, e, on) { damp(e, 10); if (on(0.1)) emit(w, 'huff', { x: e.x, z: e.z }); } },   // выдохся: опёрся на молот и дышит
  // --- перелом боя: рёв, свита
  roar: { dur: 1.4, pose: 'cast', at: 0.4, never: true, when: () => false, run(w, e, on) {
    damp(e, 10); if (on(0.4)) { emit(w, 'roar', { x: e.x, z: e.z, big: true }); zone(w, 'ring', e.x, e.z, mine(e, { v: 9, max: 7, r: 0, dmg: 6, push: 12 })); helpers(w, e, FOES[e.kind].help, FOES[e.kind].help === 'ronin' ? 1 : 2); }
  } },
};
export const BOOK = { tomoe: ['reap', 'lunge', 'whirl', 'vault', 'gale'], ito: ['chain', 'wheel', 'sickle', 'smoke', 'web'], oni: ['slam', 'sweep', 'charge'], kitsune: ['fan', 'rain', 'blink', 'claw', 'spiral'], shogun: ['combo', 'flurry', 'ichi', 'iaido', 'crescent', 'spear', 'night', 'thunder'], ao: ['wisps', 'trail', 'snuff', 'fold', 'smoke'], kage: ['combo', 'sink', 'cross', 'iaido', 'crescent'], hagu: ['reap', 'lunge', 'charge', 'glare', 'halo', 'rain'], year: ['sack', 'pins', 'mallet', 'plank', 'pounce', 'third', 'allhome', 'lull'], gombei: ['pound', 'swipe', 'dough', 'belly'] };

function stepBoss(w, e, F, p, d, a) {
  if (e.st !== 'act') { e.hid = e.up = false; e.cl = e.grab = 0; }
  if (e.st === 'spawn') { damp(e, 10); if (e.t > 1) set(e, 'idle'); return; }
  if (e.st === 'recoil') { damp(e, 7); if (e.t > 0.7) { set(e, 'idle'); e.wait = 0.25 + rand(w) * 0.3; } return; }   // приём сорван парированием
  if (e.st === 'stagger') { damp(e, 8); if (e.t > 2) { set(e, 'idle'); e.wait = 0.3; } return; }
  if (e.st === 'act') {
    const A = ACTS[e.act], was = e.tp || 0; e.tp = e.t; const on = (t) => was < t && e.t >= t; A.run(w, e, on, a);
    if (e.st === 'act' && e.t >= A.dur) { set(e, 'idle'); e.wait = ((e.rage ? 0.45 : 0.8) + rand(w) * 0.5) * (F.quick || 1); e.side = rand(w) < 0.5 ? -1 : 1; }
    return;
  }
  const begin = (act) => { set(e, 'act'); e.act = act; if (F.ward) e.coat = ACTS[act].coat || ''; e.tp = 0; e.again = 0; if (ACTS[act].hits || act === 'slam' || act === 'charge') emit(w, 'warn', { x: e.x, z: e.z }); };
  e.f = lerpAng(e.f, a, 0.1); e.wait -= STEP;
  if (!p) { steer(e, 0, 0, 8); return; }
  if (e.hp < e.maxHp * (F.rage[e.rage] || 0)) { e.rage++; begin('roar'); return; }
  if (F.tires && e.wait <= 0 && (e.toil || 0) >= F.tires) { e.toil = 0; begin('huff'); return; }
  if (e.wait <= 0) {
    const fit = BOOK[e.kind].filter((k) => (k !== e.act || k === 'sack') && (ACTS[k].rage || 0) <= e.rage && !(ACTS[k].coat && e.gone?.includes(ACTS[k].coat)) && ACTS[k].when(d)); if (fit.length) { e.toil = (e.toil || 0) + 1; begin(fit[Math.floor(rand(w) * fit.length)]); return; }
  }
  go(e, a, e.wait <= 0 ? F.speed : clamp(d - F.keep, -1, 1) * F.speed * 0.7, 1.2);
}
