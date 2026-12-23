// Логика боя: без отрисовки, звука и браузера. Один шаг — 1/60 с.
// Состояние — обычные объекты, игроков может быть несколько: так его можно будет передавать по сети.
import { angDiff, clamp, lerpAng, rand } from './math.js';
import { roomOf } from './level.js';
import { HEROES } from './heroes.js';
import { FOES, stepFoe, spawnFoe, budgetWave } from './foes.js';
import { freshMods, giveBoon, has, offerFor } from './boons.js';
import { CHAPTERS, LAST, SCENES, placeOf } from './run.js';
import { stepStory, stepTalk, storyInputs, tale } from './story.js';
import { tolled } from './misoka.js';
import { judged } from './spar.js';
import { openSchool, stepSchool, taught } from './school.js';
import { busy } from './festplay.js';
import { TOSS, splat, stepKid, toss } from './snowball.js';

export const STEP = 1 / 60;

export const DODGE = { dur: 0.36, safe: 0.26, speed: 11.5 };
export const IAI = { wind: 0.2, dash: 0.14, dur: 0.66, speed: 34, dmg: 42 };
// Ульты: время мира стоит, пока играет сцена; в миг hit урон получают все враги во дворе
export const ULTS = {
  yaomi: { hit: 3.2, dur: 4.0, dmg: 140, push: 6 },
  luna: { hit: 3.6, dur: 4.4, dmg: 130, push: 3 },
  aurora: { hit: 3.3, dur: 4.2, dmg: 130, push: 9 },
  reya: { hit: 3.4, dur: 4.2, dmg: 135, push: 5 },
};
export const BLAST = { fire: 0.16, dur: 0.52, speed: 22, dmg: 34, radius: 2.5 };           // Луна: разрывной болт
export const LEAP = { wind: 0.12, land: 0.52, dur: 0.82, range: 6.5, dmg: 38, radius: 2.5 };  // Аврора: прыжок
export const HOOK = { throw: 0.16, max: 0.6, speed: 30, range: 9, dmg: 24 };                  // Рэя: крюк
export const EAT = 0.6, RICE = 3, HEAVY = 20;   // история: сколько секунд есть, сколько порций риса помещается, с какого урона удар стоит двух жизней
const BOLT = { speed: 27, life: 0.52 }, GUEST = 0.34;   // GUEST — доля здоровья босса у редкого гостя
export { FOE } from './foes.js';

const blankInput = () => ({ mx: 0, mz: 0, aim: null, run: false, block: false, atk: false, dodge: false, skill: false, ult: false, use: false, swap: false, heal: false, next: false, skip: false, pick: 0 });

/**
 * heroes — кто играет: ['yaomi'], ['luna', 'reya']; null — пустое место.
 * mode: 'waves' — бесконечные волны во дворе, 'run' — забег по главам, 'school' — обучение; историю начинает newStory из story.js.
 */
export function newWorld(seed = 1, heroes = ['yaomi'], mode = 'waves') {
  const w = {
    seed, rs: seed >>> 0, mode, time: 0, nextId: 1, ents: [], shots: [], zones: [], room: { s: 0, theme: 'yard', boss: false }, depth: 0,
    phase: 'fight', phaseT: 0, scene: null, line: 0, left: 0, wave: 0, waveT: 1.2, kills: 0, parries: 0, over: false, won: false, overT: 0, events: [],
  };
  heroes.forEach((k, i) => { if (k) addHero(w, i, k, (i - (heroes.length - 1) / 2) * 1.5); });
  if (mode === 'run') { enterRoom(w, 1); talk(w, 'start'); } if (mode === 'school') openSchool(w);
  return w;
}
/** Героиня на месте i; можно звать и посреди игры. */
export function addHero(w, i, kind, x = 0) {
  const e = makeEnt(w, kind, x, 5, Math.PI, HEROES[kind].hp, { player: i, ult: 0, cd: 0, buf: null, bufT: 0, combo: 0, m: freshMods(), boons: {}, offer: null, echo: 0, hits: 0 });
  w.ents.push(e); w.ents.sort((a, b) => (a.player ?? 9) - (b.player ?? 9)); return e;
}
export function dropHero(w, i) { w.ents = w.ents.filter((e) => e.player !== i); }

/** Где сейчас можно быть: весь двор, всё место или круг поединка с боссом. */
export const edges = (w) => w.arena || w.snow?.box || roomOf(w.room).b;
export const inside = (w, x, z, pad = 1) => { const b = edges(w); return [clamp(x, b.x0 + pad, b.x1 - pad), clamp(z, b.z0 + pad, b.z1 - pad)]; };
export function makeEnt(w, kind, x, z, f, hp, more) {
  return { id: w.nextId++, kind, x, z, px: x, pz: z, f, pf: f, vx: 0, vz: 0, hp, maxHp: hp, st: 'idle', t: 0, stop: 0, hit: [], r: 0.42, ...more };
}
export const set = (e, st) => { e.st = st; e.t = 0; e.hit = []; };
/** by — место игрока, который вызвал событие: по сети своё показываем сразу, чужое — со слов хозяина комнаты. */
export const emit = (w, type, data, src) => w.events.push({ type, ...data, by: src ? src.player : undefined });
export const alive = (e) => e.hp > 0;
export const isPlayer = (e) => e.player !== undefined;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const dirTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const damp = (e, k) => { const m = Math.exp(-k * STEP); e.vx *= m; e.vz *= m; };
export const steer = (e, vx, vz, k) => { const m = 1 - Math.exp(-k * STEP); e.vx += (vx - e.vx) * m; e.vz += (vz - e.vz) * m; };

/** Неуязвима: уворот, рывки и ульты. */
export function safe(e) {
  switch (e.st) {
    case 'dodge': return e.t < DODGE.safe;
    case 'iai': return e.t > IAI.wind && e.t < IAI.wind + IAI.dash;
    case 'leap': return e.t > LEAP.wind && e.t < LEAP.land + 0.12;
    case 'hook': return e.t > HOOK.throw;
    case 'ult': return true;
    case 'slip': return e.t < 0.24;
    default: return false;
  }
}
const PASS = new Set(['iai', 'dodge', 'leap', 'hook', 'ult', 'slip']);   // проходят сквозь бойцов

/** Один шаг мира. inputs[i] — ввод игрока i. */
export function step(w, inputs) {
  w.time += STEP;
  for (const e of w.ents) { e.px = e.x; e.pz = e.z; e.pf = e.f; }
  if (w.mode === 'run' && w.phase !== 'fight' && w.phase !== 'clear') { stepPause(w, inputs); return; }
  if (w.mode === 'story') { if (w.phase !== 'fight') { stepTalk(w, inputs); return; } inputs = storyInputs(w, inputs); }
  const halt = w.ents.some((e) => e.st === 'ult' && !e.fin), held = w.mode === 'story' && busy(w);   // held — идёт игра праздника: кнопки заняты ею, а не боем. Время остановлено: двигается только та, что его остановила
  for (const e of w.ents) {
    if (halt && !(e.st === 'ult' && !e.fin)) { if (isPlayer(e)) buffer(e, inputs[e.player] || blankInput()); continue; }
    if (e.stop > 0) { e.stop -= STEP; if (isPlayer(e)) buffer(e, inputs[e.player] || blankInput()); continue; }
    e.t += STEP;
    if (isPlayer(e)) stepPlayer(w, e, held ? blankInput() : inputs[e.player] || blankInput());
    else if (e.kind === 'snowkid') stepKid(w, e); else { stepFoe(w, e); if (e.psn > 0) poison(w, e); }
    e.x += e.vx * STEP; e.z += e.vz * STEP;
  }
  if (halt) return;
  stepShots(w);
  stepZones(w);
  collide(w);
  w.ents = w.ents.filter((e) => !(e.st === 'dead' && !isPlayer(e) && e.t > 2.4 && !(w.mode === 'run' && FOES[e.kind].boss)));
  if (w.mode === 'story') { stepStory(w, inputs); return; }
  if (w.school) { stepSchool(w, inputs); return; }
  if (fallen(w)) return;
  if (w.mode === 'run') stepRun(w); else stepWaves(w);
}

/** Все героини пали — конец. */
function fallen(w) {
  const heroes = w.ents.filter(isPlayer);
  if (heroes.some(alive)) return false;
  if (!w.over) { w.over = true; emit(w, 'over', {}); }
  w.overT += STEP;
  return true;
}
const foesLeft = (w) => w.ents.some((e) => !isPlayer(e) && alive(e));

function stepWaves(w) {
  if (foesLeft(w)) return;
  w.waveT -= STEP;
  if (w.waveT > 0) return;
  w.wave++; w.waveT = 2.6;
  const heroes = w.ents.filter(isPlayer), W = w.wave;
  if (W > 1) for (const h of heroes) if (alive(h)) h.hp = Math.min(h.maxHp, h.hp + 25); else if (heroes.length > 1) revive(h, 0.4);
  if (W % 10 === 0) spawnFoe(w, CHAPTERS[(W / 10 - 1) % 3].boss, 1 + (W - 10) * 0.03);
  else if (W % 10 === 5) spawnFoe(w, W % 20 === 5 ? 'oni' : 'kitsune', GUEST + W * 0.01);
  else {
    const pool = ['swordsman', ...(W > 2 ? ['swordsman', 'archer'] : []), ...(W > 4 ? ['assassin'] : []), ...(W > 6 ? ['ronin'] : [])], n = Math.min(6 + heroes.length - 1, W + heroes.length - 1);
    for (let i = 0; i < n; i++) spawnFoe(w, pool[Math.floor(rand(w) * pool.length)], (46 + W * 4) / 50);
  }
  emit(w, 'wave', { n: W });
}

// ---------------------------------------------------------------- забег
export const revive = (h, k) => { h.hp = Math.max(1, Math.round(h.maxHp * k)); set(h, 'idle'); h.fall = 0; };
export function phase(w, p) { w.phase = p; w.phaseT = 0; if (p !== 'fight' && p !== 'clear') for (const e of w.ents) if (isPlayer(e) && alive(e)) { set(e, 'idle'); e.vx = e.vz = 0; e.buf = null; } }
function talk(w, id) { w.scene = id; w.line = 0; phase(w, 'story'); }
/** Героини входят в комнату на глубине depth. */
function enterRoom(w, depth) {
  const p = placeOf(depth), heroes = w.ents.filter(isPlayer);
  w.depth = depth; w.room = { s: 1 + Math.floor(rand(w) * 1e6), theme: p.chapter.theme, boss: p.kind === 'boss' };
  w.ents = heroes; w.shots = []; w.zones = []; w.wave = 0; w.waveT = 1; w.left = p.kind === 'fight' ? 3 : 1;
  heroes.forEach((h, i) => { h.x = h.px = (i - (heroes.length - 1) / 2) * 1.6; h.z = h.pz = 6; h.f = h.pf = Math.PI; if (has(h, 'calm')) h.ult = Math.max(h.ult, 40); });
  phase(w, 'fight');
  if (p.kind === 'boss') { w.left = 0; w.wave = 1; spawnFoe(w, p.chapter.boss, 1); talk(w, p.chapter.boss + '0'); }   // босс ждёт в глубине двора и говорит первым
}
function stepRun(w) {
  w.phaseT += STEP;
  const p = placeOf(w.depth), heroes = w.ents.filter(isPlayer);
  if (w.phase === 'clear') {
    if (w.phaseT < (p.kind === 'boss' ? 2.6 : 1.5)) return;
    for (const h of heroes) { if (alive(h)) h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * (p.kind === 'boss' ? 0.5 : 0.14))); else revive(h, 0.4); }
    if (w.depth >= LAST) { talk(w, 'end'); return; }
    if (p.kind === 'boss') talk(w, p.chapter.boss + '1'); else offer(w);
    return;
  }
  if (foesLeft(w)) return;
  w.waveT -= STEP; if (w.waveT > 0) return;
  if (w.left <= 0) { w.shots = w.shots.filter((s) => !s.foe); w.zones = []; phase(w, 'clear'); emit(w, 'clear', { boss: p.kind === 'boss' }); return; }
  w.left--; w.wave++; w.waveT = 0.9;
  const hp = 1 + 0.09 * (w.depth - 1);
  const guest = p.kind === 'elite' && p.chapter.guest && rand(w) < 0.4;   // редкий гость вместо обычной элиты
  if (guest) spawnFoe(w, p.chapter.guest, GUEST * hp, false, [0, -5]); else if (p.kind === 'elite') spawnFoe(w, p.chapter.elite, hp, true);
  if (!guest) for (const k of budgetWave(w, p.chapter.pool, (p.kind === 'elite' ? 1.8 : 1.6) + w.depth * 0.45 + w.wave * 0.7)) spawnFoe(w, k, hp);
  emit(w, 'wave', { n: w.wave });
}
function offer(w) {
  const rich = placeOf(w.depth).kind !== 'fight';
  for (const h of w.ents) if (isPlayer(h)) { h.offer = offerFor(h, () => rand(w), rich); h.offerT = 0; }
  phase(w, 'boon');
}
/** Разговоры, выбор бонуса и переход: бой стоит. */
function stepPause(w, inputs) {
  w.phaseT += STEP;
  for (const e of w.ents) e.t += STEP;
  const heroes = w.ents.filter(isPlayer), I = (h) => inputs[h.player] || blankInput();
  if (!heroes.length) { w.over = true; w.overT += STEP; return; }
  if (w.phase === 'story') {
    const all = heroes.some((h) => I(h).skip);
    if (!all && !(w.phaseT > 0.25 && heroes.some((h) => I(h).next)) && w.phaseT < 25) return;
    w.phaseT = 0; w.line = all ? SCENES[w.scene].length : w.line + 1;
    if (w.line < SCENES[w.scene].length) return;
    const was = w.scene; w.scene = null;
    if (was === 'end') { w.over = w.won = true; phase(w, 'end'); emit(w, 'won', {}); } else if (was.endsWith('1')) offer(w); else { phase(w, 'fight'); w.waveT = 0.6; }
  } else if (w.phase === 'boon') {
    for (const h of heroes) {
      if (!h.offer) continue;
      const n = I(h).pick || (heroes.length > 1 && w.phaseT > 60 ? 1 : 0);   // в компании никто не ждёт ушедшего бесконечно
      if (n >= 1 && n <= h.offer.length && w.phaseT > 0.3) { const id = h.offer[n - 1]; giveBoon(h, id); h.offer = null; emit(w, 'boon', { id }, h); }
    }
    if (heroes.every((h) => !h.offer)) phase(w, 'travel');
  } else if (w.phase === 'travel') { if (w.phaseT > 0.7) enterRoom(w, w.depth + 1); } else w.overT += STEP;
}

// ---------------------------------------------------------------- игрок
function buffer(e, i) {
  // неготовые приёмы не занимают буфер, иначе они глушили бы удар и уворот
  const want = i.ult && e.ult >= 100 ? 'ult' : i.skill && e.cd <= 0.2 ? 'skill' : i.dodge ? 'dodge' : i.atk ? 'atk' : null;
  if (want) { e.buf = want; e.bufT = 0.26; }
}
const take = (e, what) => { if (e.buf !== what) return false; e.buf = null; return true; };

function aimAt(w, e, i) {
  if (i.aim !== null) { e.f = i.aim; return; }
  // в сторону движения, с притяжением к ближайшему врагу. Стоит на месте — годится любой, хоть за спиной, но тот, что спереди, важнее
  const go = i.mx || i.mz, want = go ? Math.atan2(i.mx, i.mz) : e.f, wide = go ? 1.5 : 3.2, turn = go ? 1 : 0.6;
  const lock = w.snow ? 16 : HEROES[e.kind].lock; let best = null, score = lock;
  for (const o of w.ents) {
    if (isPlayer(o) || !alive(o) || o.out) continue;
    const d = dist(e, o), off = Math.abs(angDiff(want, dirTo(e, o)));
    if (off < wide && d + off * turn < score) { best = o; score = d + off * turn; }
  }
  e.f = best ? dirTo(e, best) : want;
}

/** От кого закрываться: тот, кто уже замахнулся, или летящий снаряд. Игрок ведёт в другую сторону — слушаемся его. Нет угрозы — null. */
function menace(w, e, i) {
  const go = i.mx || i.mz, want = go ? Math.atan2(i.mx, i.mz) : 0, fits = (o) => !go || Math.abs(angDiff(want, dirTo(e, o))) < 1.9; let best = null, m = 1e9;
  for (const o of w.ents) { if (isPlayer(o) || !alive(o) || o.out || !['wind', 'strike'].includes(o.st)) continue; const d = dist(e, o); if (d < (FOES[o.kind]?.boss ? 16 : 7) && d < m && fits(o)) { m = d; best = o; } }
  for (const s of w.shots) { if (!s.foe) continue; const d = dist(e, s); if (d < 7 && d - 2 < m && fits(s)) { m = d - 2; best = s; } }
  return best && dirTo(e, best);
}

function stepPlayer(w, e, i) {
  e.cd = Math.max(0, e.cd - STEP); if (e.echo > 0) e.echo -= STEP; if (e.dusk > 0) e.dusk -= STEP; if (e.grace > 0) e.grace -= STEP;
  buffer(e, i);
  if (e.bufT > 0 && (e.bufT -= STEP) <= 0) e.buf = null; if (w.snow && (e.out || e.buf === 'skill' || e.buf === 'ult')) e.buf = null;   // в снежках приёмов нет, а кто вылетел — сидит
  const fx = Math.sin(e.f), fz = Math.cos(e.f);
  const free = () => { set(e, 'idle'); e.combo = 0; };

  const H = HEROES[e.kind];
  switch (e.st) {
    case 'dead': damp(e, 6); return;
    case 'sat': damp(e, 9); if (!e.out) free(); return;
    case 'toss':   // бросает снежок: можно идти
      steer(e, i.mx * 3.4, i.mz * 3.4, 12); if (e.t >= TOSS.at && !e.fired) { e.fired = true; toss(w, e); } if (e.t > TOSS.at && tryMoves(w, e, i)) return; if (e.t >= TOSS.dur) free(); return;
    case 'hurt': damp(e, 9); if (e.t > 0.26) free(); return;
    case 'eat': damp(e, 12); if (e.t >= EAT) { const n = Math.ceil(e.maxHp * 0.6); e.hp = Math.min(e.maxHp, e.hp + n); emit(w, 'heal', { x: e.x, z: e.z, n }, e); free(); } return;   // стоит и ест: сбить можно
    case 'dodge':
      if (e.t > DODGE.dur * 0.6) damp(e, 10);
      if (has(e, 'shade') && e.t < DODGE.safe) for (const o of foesOf(w, e)) if (dist(e, o) < 1.3 + o.r) strike(w, e, o, 14, 2);
      if (e.t >= DODGE.dur) free();
      return;
    case 'attack': {
      const a = H.combo[e.combo];
      if (a.shot) {   // стрельба: можно медленно идти
        steer(e, i.mx * 2.4, i.mz * 2.4, 12);
        if (e.t >= a.from && !e.fired) { e.fired = true; const n = a.shot.n > 1 ? a.shot.n + 2 * has(e, 'fan') : 1; for (let k = 0; k < n; k++) shoot(w, e, e.f + (k - (n - 1) / 2) * a.shot.spread, 'bolt', BOLT.speed, a.dmg, a.push, { pierce: !!has(e, 'pierce') }); }
      } else if (e.t < a.to) steer(e, fx * a.lunge, fz * a.lunge, 14); else damp(e, 14);
      if (!a.shot && e.t >= a.from && e.t <= a.to) { swing(w, e, a); if (e.combo === 2 && has(e, 'petal') && !e.fired) { e.fired = true; shoot(w, e, e.f, 'petal', 17, 16, 4, { pierce: true, r: 0.8 }); } }
      if (e.t > a.to && tryMoves(w, e, i)) return;
      if (e.t > a.chain && take(e, 'atk')) { startAttack(w, e, i, (e.combo + 1) % H.combo.length); return; }
      if (e.t >= a.dur) free();
      return;
    }
    case 'iai':
      if (e.t < IAI.wind) damp(e, 16);
      else if (e.t < IAI.wind + IAI.dash) {
        if (!e.dashed) { e.dashed = true; emit(w, 'iai', { x: e.x, z: e.z }, e); if (has(e, 'saya')) shoot(w, e, e.f, 'petal', 26, 22, 4, { pierce: true, r: 1, life: 0.6 }); }
        e.vx = fx * IAI.speed; e.vz = fz * IAI.speed;
        for (const o of foesOf(w, e)) if (dist(e, o) < 1.7) strike(w, e, o, IAI.dmg * (has(e, 'saya') ? 1.33 : 1), 5);
      } else damp(e, 22);
      if (e.t >= IAI.dur) free();
      return;
    case 'ult': {
      const u = ULTS[e.kind]; damp(e, 20);
      if (e.t >= u.hit && !e.fin) {
        e.fin = true; emit(w, 'finale', { x: e.x, z: e.z, kind: e.kind }, e);
        for (const o of foesOf(w, e)) if (w.mode !== 'story' || dist(e, o) < 17) { strike(w, e, o, u.dmg, u.push); if (alive(o)) set(o, 'stagger'); }
      }
      if (e.t >= u.dur) free();
      return;
    }
    case 'blast':
      if (e.t < BLAST.fire) damp(e, 14);
      else if (!e.fired) { e.fired = true; shoot(w, e, e.f, 'blast', BLAST.speed, BLAST.dmg, 6); e.vx = fx * -10; e.vz = fz * -10; } else damp(e, 6);
      if (e.t >= BLAST.dur) free();
      return;
    case 'leap':
      if (e.t < LEAP.wind) damp(e, 14);
      else if (e.t < LEAP.land) { const s = e.leap / (LEAP.land - LEAP.wind); e.vx = fx * s; e.vz = fz * s; } else {
        damp(e, 30);
        if (!e.fin) { e.fin = true; emit(w, 'slam', { x: e.x, z: e.z }, e); hitAround(w, e, LEAP.radius, LEAP.dmg, 7); if (has(e, 'quake')) for (const o of foesOf(w, e)) if (!FOES[o.kind].boss && dist(e, o) < LEAP.radius + o.r) set(o, 'stagger'); }
      }
      if (e.t >= LEAP.dur) free();
      return;
    case 'hook': {
      if (e.t < HOOK.throw) { damp(e, 14); return; }
      if (e.done) { damp(e, 16); if (e.t > e.done + 0.24) free(); return; }
      const o = w.ents.find((q) => q.id === e.goal && alive(q)); if (o) { e.hx = o.x; e.hz = o.z; }
      const to = { x: e.hx, z: e.hz }, left = dist(e, to);
      if (left < (o ? 1.45 : 0.6) || e.t > HOOK.max) {
        e.done = e.t; e.vx *= 0.15; e.vz *= 0.15;
        if (o && left < 2.4) { strike(w, e, o, HOOK.dmg, 1.5); if (alive(o) && !FOES[o.kind].boss) { set(o, 'stagger'); o.vx = o.vz = 0; } }
        return;
      }
      e.f = dirTo(e, to); e.vx = Math.sin(e.f) * HOOK.speed; e.vz = Math.cos(e.f) * HOOK.speed;
      return;
    }
    default:
  }

  // idle, move, block — свободное управление
  if (tryMoves(w, e, i)) return;
  if (i.heal && !w.snow && e.pips && e.rice > 0 && e.hp < e.maxHp) { e.rice--; set(e, 'eat'); emit(w, 'eat', { x: e.x, z: e.z }, e); return; }
  if (take(e, 'atk')) { startAttack(w, e, i, 0); return; }
  if (i.block) {
    if (e.st !== 'block') { e.hasty = !e.neat && w.time - (e.shield ?? -9) < 0.34; e.shield = w.time; e.neat = false; set(e, 'block'); }   // hasty — блок жмут наугад, раз за разом: точного парирования так почти не выйдет
    const by = i.aim ?? menace(w, e, i); if (by !== null) e.f = lerpAng(e.f, by, 0.35); else if (i.mx || i.mz) e.f = lerpAng(e.f, Math.atan2(i.mx, i.mz), 0.12);
    steer(e, i.mx * 1.8, i.mz * 1.8, 12);
    return;
  }
  const m = Math.min(1, Math.hypot(i.mx, i.mz));
  const next = m > 0.08 ? 'move' : 'idle';
  if (e.st !== next) set(e, next);
  const sp = (i.run ? H.run : H.walk) * e.m.speed;
  steer(e, i.mx * sp, i.mz * sp, 14);
  if (m > 0.08) e.f = lerpAng(e.f, Math.atan2(i.mx, i.mz), 0.24);
}

function tryMoves(w, e, i) {
  if (take(e, 'dodge')) {
    const m = Math.hypot(i.mx, i.mz), a = m > 0.1 ? Math.atan2(i.mx, i.mz) : e.f + Math.PI;
    e.da = angDiff(e.f, a); set(e, 'dodge');
    e.vx = Math.sin(a) * DODGE.speed; e.vz = Math.cos(a) * DODGE.speed;
    if (has(e, 'echo')) e.echo = 1.4;
    emit(w, 'dodge', { x: e.x, z: e.z }, e);
    return true;
  }
  const H = HEROES[e.kind];
  if (e.buf === 'ult' && e.ult >= 100 && !w.ents.some((o) => o.st === 'ult')) {   // две сцены разом не идут
    e.buf = null; e.ult = 0; aimAt(w, e, i); if (e.kind === 'reya') { const b = edges(w); if (Math.min(e.x - b.x0, b.x1 - e.x, e.z - b.z0, b.z1 - e.z) < 4.5) e.f = Math.atan2(e.x - (b.x0 + b.x1) / 2, e.z - (b.z0 + b.z1) / 2); }   // у стены — спиной ко двору, иначе камера окажется за оградой
    e.pf = e.f; e.vx = e.vz = 0; set(e, 'ult'); e.fin = false;
    emit(w, 'ult', { x: e.x, z: e.z, kind: e.kind }, e);
    return true;
  }
  if (e.buf === 'skill' && e.cd <= 0) {
    e.buf = null; e.cd = H.skillCd * e.m.cd; aimAt(w, e, i); set(e, H.skill); e.dashed = e.fired = e.fin = false; e.done = 0;
    if (H.skill === 'leap') { const o = target(w, e, LEAP.range, 0.7); if (o) e.f = dirTo(e, o); e.leap = o ? Math.max(0.6, dist(e, o) - 0.7) : 4.5; }
    if (H.skill === 'hook') { const o = target(w, e, HOOK.range, 0.7); e.goal = o ? o.id : 0; e.hx = o ? o.x : e.x + Math.sin(e.f) * 5.5; e.hz = o ? o.z : e.z + Math.cos(e.f) * 5.5; }
    emit(w, H.skill === 'iai' ? 'sheathe' : H.skill, { x: e.x, z: e.z }, e);
    return true;
  }
  return false;
}
function startAttack(w, e, i, n) { aimAt(w, e, i); if (w.snow) { set(e, w.snow.ready > 0 ? 'idle' : 'toss'); e.fired = false; return; } set(e, 'attack'); e.combo = n; e.fired = false; if (!HEROES[e.kind].combo[n].shot) emit(w, 'swing', { x: e.x, z: e.z, n }, e); }

export const foesOf = (w, e) => w.ents.filter((o) => alive(o) && isPlayer(o) !== isPlayer(e));
const hitAround = (w, e, r, dmg, push) => { for (const o of foesOf(w, e)) if (dist(e, o) < r + o.r) strike(w, e, o, dmg, push); };
/** Ближайший враг в конусе взгляда. */
function target(w, e, range, cone) {
  let best = null, score = Infinity;
  for (const o of foesOf(w, e)) { const d = dist(e, o), off = Math.abs(angDiff(e.f, dirTo(e, o))); if (d < range && off < cone && d + off * 4 < score) { best = o; score = d + off * 4; } }
  return best;
}

// ---------------------------------------------------------------- снаряды и зоны
export function shoot(w, e, f, kind, speed, dmg, push, more = {}) {
  const x = e.x + Math.sin(f) * 0.7, z = e.z + Math.cos(f) * 0.7, foe = !isPlayer(e);
  w.shots.push({ id: w.nextId++, owner: e.id, foe, kind, x, z, px: x, pz: z, f, vx: Math.sin(f) * speed, vz: Math.cos(f) * speed, dmg, push, life: foe ? 2.6 : BOLT.life, hit: [], ...more });
  emit(w, 'shot', { x, z, kind, f }, e);
}
function stepShots(w) {
  const { colliders, boxes, b } = roomOf(w.room);
  for (const s of w.shots) {
    s.px = s.x; s.pz = s.z; s.x += s.vx * STEP; s.z += s.vz * STEP; s.life -= STEP;
    const own = w.ents.find((e) => e.id === s.owner); if (!own && !s.foe) { s.life = 0; continue; }
    const src = own || s, wide = BLAST.radius * (own && has(own, 'cluster') ? 1.4 : 1);
    let stop = s.life <= 0 || s.x < b.x0 || s.x > b.x1 || s.z < b.z0 || s.z > b.z1 || colliders.some((c) => !c.low && Math.hypot(c.x - s.x, c.z - s.z) < c.r) || boxes.some((c) => !c.low && Math.abs(c.x - s.x) < c.hx && Math.abs(c.z - s.z) < c.hz);
    for (const o of w.ents) {
      if (stop || !alive(o) || isPlayer(o) !== !!s.foe || dist(s, o) >= o.r + (s.r || 0.3)) continue;
      if (s.kind === 'blast') { stop = true; continue; } if (s.kind === 'snow') { if (splat(w, s, src, o)) stop = true; continue; }
      const res = strike(w, src, o, s.dmg, s.push, s); if (!res || res === 'evade') continue;
      if (res === 'parry') {   // отбитый снаряд летит обратно в того, кто стрелял
        const f = own && alive(own) ? dirTo(s, own) : s.f + Math.PI, v = Math.hypot(s.vx, s.vz) * 1.3; Object.assign(s, { foe: false, owner: o.id, f, vx: Math.sin(f) * v, vz: Math.cos(f) * v, dmg: s.dmg * 2.5, hit: [], life: 1.2, back: true }); break;
      }
      if (s.back && s.kind === 'thunder' && alive(o)) { o.poise = 0; set(o, 'stagger'); }   // своя же молния открывает
      if (!s.pierce) stop = true;
    }
    if (!stop) continue;
    if (s.kind === 'blast') { emit(w, 'boom', { x: s.x, z: s.z }, src); for (const o of foesOf(w, own)) if (dist(s, o) < wide + o.r) strike(w, own, o, s.dmg * (has(own, 'cluster') ? 1.3 : 1), s.push, s); } else emit(w, s.kind === 'snow' ? 'splat' : 'chip', { x: s.x, z: s.z }, src);
    s.life = 0;
  }
  w.shots = w.shots.filter((s) => s.life > 0);
}
/** Опасные места на земле: круг с задержкой, расходящееся кольцо, полоса, пояс с безопасной серединой (r0). Простой блок от них не спасает: уйти, увернуться или парировать в самый миг удара. */
export function zone(w, k, x, z, more) { w.zones.push({ id: w.nextId++, k, x, z, t: 0, hit: [], raw: true, ...more }); }
function stepZones(w) {
  for (const q of w.zones) {
    if (q.off) continue; q.t += STEP;
    const src = w.ents.find((e) => e.id === q.owner) || q;
    if (q.k === 'ring') { q.r = q.v * q.t; if (q.r > q.max) { q.end = true; continue; } } else if (q.t < q.at) continue; else if (!q.end) { q.end = true; if (q.k === 'blast' && !q.show) emit(w, q.bolt ? 'bolt' : 'burst', { x: q.x, z: q.z, r: q.r }); else if (q.chain) emit(w, 'lash', { x: q.x, z: q.z, f: q.f, len: q.len }); }
    for (const o of w.ents) {
      if (!isPlayer(o) || !alive(o) || q.show) continue;
      const d = dist(q, o), dx = o.x - q.x, dz = o.z - q.z, along = dx * Math.sin(q.f) + dz * Math.cos(q.f), side = Math.abs(dx * Math.cos(q.f) - dz * Math.sin(q.f));
      if (q.k === 'ring' ? Math.abs(d - q.r) < 0.5 : q.k === 'beam' ? along > -0.5 && along < q.len && side < q.w + 0.3 : d < q.r + 0.2 && !(q.r0 && d < q.r0 - 0.2)) { if (q.toll && o.friend) continue; const how = strike(w, src, o, q.dmg, q.push || 5, q); if (q.toll && w.toll && (how === 'parry' || how === 'hit')) q.how = how; }
    }
  }
  if (w.toll) for (const q of w.zones) if (q.toll && q.how) { const ok = q.how === 'parry'; q.how = null; q.end = q.end || ok; if (!w.ghost) tolled(tale(w), w, ok); if (!w.toll) break; }   // игра у колокола: отбитая волна гаснет
  w.zones = w.zones.filter((q) => !q.end);
}
function swing(w, e, a) {
  const reach = a.reach * e.m.reach;
  for (const o of foesOf(w, e)) if (dist(e, o) < reach + o.r && Math.abs(angDiff(e.f, dirTo(e, o))) < a.arc) strike(w, e, o, a.dmg, a.push);
}

/** Урон без замаха: яд, молния, шипы. */
function wound(w, src, o, dmg) {
  if (!alive(o) || o.spar) return; dmg = Math.round(dmg); o.hp = Math.max(o.yields ? 1 : 0, o.hp - dmg);
  emit(w, 'hit', { x: o.x, z: o.z, a: 0, dmg, hero: isPlayer(o), soft: true }, src); if (o.hp <= 0) kill(w, src, o);
}
function kill(w, src, o) {
  set(o, 'dead'); emit(w, 'die', { x: o.x, z: o.z, hero: isPlayer(o), boss: !isPlayer(o) && !!FOES[o.kind].boss }, src);
  if (isPlayer(o)) return;
  w.kills++;
  if (FOES[o.kind].boss) { w.zones = []; w.shots = w.shots.filter((s) => !s.foe); for (const e of w.ents) if (!isPlayer(e) && alive(e)) { e.hp = 0; set(e, 'dead'); } }   // со смертью босса исчезает и свита
  if (src && isPlayer(src) && alive(src)) { if (src.pips) { src.sip = (src.sip || 0) + src.m.leech / 4; if (src.sip >= 8) { src.sip -= 8; src.hp = Math.min(src.maxHp, src.hp + 1); } } else src.hp = Math.min(src.maxHp, src.hp + src.m.leech); if (src.st === 'iai' && has(src, 'iai2')) src.cd = 0; }
}
function poison(w, e) {
  e.psn -= STEP; e.psnT = (e.psnT || 0) + STEP; if (e.psnT < 0.5) return;
  e.psnT = 0; wound(w, w.ents.find((q) => q.id === e.psnBy) || null, e, e.psnD);
}

/** Удар отбили: у обычного врага он выбивает стойку, у босса срывает весь приём, а несколько подряд открывают его надолго. close — отбит сам удар, а не снаряд. */
function balk(w, src, close, at) {
  const F = !isPlayer(src) && FOES[src.kind]; if (!F || !alive(src) || src.kneel) return;
  if (!F.boss) { if (close) set(src, src.spar ? 'hurt' : 'stagger'); return; }
  if (w.time - (src.balked ?? -9) < 0.3 || src.st === 'stagger' || src.st === 'spawn') return; src.balked = w.time;   // залп, отбитый разом, — это один раз
  for (const q of w.zones) if (q.owner === src.id) q.end = q.off = true;
  if (src.st === 'act' && src.act === 'roar' && src.t < 0.45) return;   // рёв, с которого начинается ярость, не прервать
  src.hid = src.up = false; src.cl = src.grab = 0; at.balk = true; if (!close || Math.hypot(src.vx, src.vz) > 5) src.vx = src.vz = 0;
  if ((src.poise = (src.poise || 0) + 1) >= F.poise) { src.poise = 0; set(src, 'stagger'); at.broke = true; } else set(src, 'recoil');
}

/** Попадание: один раз за замах; учитывает уворот, блок и парирование. by — снаряд или зона, если бьёт не сам боец. Возвращает, чем кончилось. */
export function strike(w, src, o, dmg, push, by = src) {
  if (o.spar) { if (by.hit.includes(o.id)) return null; by.hit.push(o.id); emit(w, 'block', { x: (by.x + o.x) / 2, z: (by.z + o.z) / 2, a: dirTo(by, o) }, src); return 'block'; }   // Гэн на разминке подставляет метлу
  const how = land(w, src, o, dmg, push, by); if (src.spar && how) (w.school ? taught : judged)(w, o, how); return how;
}
function land(w, src, o, dmg, push, by) {
  if (by.hit.includes(o.id) || !alive(o)) return null;
  by.hit.push(o.id);
  const a = dirTo(by, o), at = { x: (by.x + o.x) / 2, z: (by.z + o.z) / 2, a }, hero = isPlayer(src), own = by === src;
  if (o.sleep) { o.wake = true; dmg *= 1.5; at.sly = true; }   // застали врасплох
  if (o.grace > 0) return null;   // после удара — миг передышки: одна ошибка не стоит всех жизней
  if (safe(o) || (o.hid && src.st !== 'ult')) { emit(w, 'evade', at, o); return 'evade'; }
  if (isPlayer(o)) {
    // точное парирование отбивает всё, даже круги на земле и волны; простой блок — только то, что бьёт спереди
    const faced = by.raw || Math.abs(angDiff(o.f, a + Math.PI)) < 1.4, exact = o.st === 'block' && faced && o.t <= HEROES[o.kind].parry * (o.hasty ? 0.35 : 1);
    if (exact || (o.st === 'block' && !by.raw && faced)) {
      const thorn = () => { if (has(o, 'thorn') && own) wound(w, o, src, 12); };
      if (exact) {
        w.parries++; o.ult = Math.min(100, o.ult + 18 * o.m.ult); o.t = 0; o.stop = 0.09; o.neat = true; o.hasty = false;
        at.shot = !own; if (own) {
          src.stop = 0.09; src.vx = Math.sin(a) * -4; src.vz = Math.cos(a) * -4;
        }
        balk(w, src, own || by.raw, at);
        emit(w, 'parry', at, o); thorn();
        if (has(o, 'tsuba')) { o.cd = 0; shoot(w, o, dirTo(o, src), 'petal', 24, 20, 4, { pierce: true, r: 1, life: 0.5 }); }
        if (has(o, 'sunset')) o.dusk = 1.6;
        if (has(o, 'mirror')) for (const q of foesOf(w, o)) if (dist(o, q) < 3) wound(w, o, q, 25);
        return 'parry';
      }
      if (has(o, 'guard')) o.ult = Math.min(100, o.ult + 6); else if (o.pips) { if (dmg >= HEAVY) set(o, 'hurt'); } else o.hp = Math.max(1, o.hp - Math.ceil(dmg * 0.2 * o.m.take));
      o.vx += Math.sin(a) * 4; o.vz += Math.cos(a) * 4;
      emit(w, 'block', at, o); thorn();
      return 'block';
    }
    if (by.soft) { emit(w, 'block', at, o); o.stop = 0.05; return 'hit'; }   // игра у колокола: промах считают, а жизнь не отнимают
    dmg *= o.m.take * (o.friend ? 0.5 : 1); if (o.pips) { o.grace = 0.9; const base = dmg >= HEAVY * o.m.take ? 2 : 1; dmg = Math.floor(base * o.m.take * (o.friend ? 0.5 : 1) + rand(w)); }
  } else {
    const F = FOES[o.kind];
    if (hero) {
      const m = src.m; dmg *= m.dmg * (src.friend ? 0.5 : 1); if (has(src, 'fury') && src.hp < src.maxHp / 3) dmg *= 1.4;
      if (src.echo > 0 && src.st !== 'dodge') { dmg *= 1.6; src.echo = 0; }
      if (src.dusk > 0) { dmg *= 2; src.dusk = 0; }
      if (F.boss || o.elite) dmg *= 1 + m.hunt; if (F.ward) dmg *= F.ward(o);
      if (o.st === 'stagger') {
        const fin = HEROES[src.kind].finisher + m.fin; dmg *= F.boss ? Math.min(fin, 1.8) : fin;
        if (HEROES[src.kind].finisher > 2 && src.st === 'attack') { emit(w, 'execute', at, src); if (has(src, 'twin')) src.cd = 0; }
      }
      if (m.crit && rand(w) < m.crit) { dmg *= 2; at.crit = true; }
      if (has(src, 'venom')) { o.psn = 4; o.psnD = 2 * has(src, 'venom'); o.psnBy = src.id; }
    }
    // ронин стоит в защите: спереди его почти не достать, пока он не ударил сам
    if (F.guard && ['idle'].includes(o.st) && src.st !== 'ult' && by.kind !== 'blast' && Math.abs(angDiff(o.f, a + Math.PI)) < 1) { dmg *= 0.35; push *= 0.3; at.guard = true; }
    // мечник закрылся: удары спереди отскакивают, приём героини сбивает защиту
    if (o.st === 'guard' && Math.abs(angDiff(o.f, a + Math.PI)) < 1.2) { if (hero && (own ? src.st !== 'attack' : by.kind === 'blast')) at.broke = true; else { dmg *= 0.12; push *= 0.2; at.guard = true; o.rung = true; } }
  }
  if (!o.pips) dmg = Math.round(dmg * (0.9 + rand(w) * 0.2));
  o.hp = Math.max(o.yields ? 1 : 0, o.hp - dmg);   // yields — сдаётся, а не погибает
  const heft = isPlayer(o) ? 1 : FOES[o.kind].heft * (o.elite ? 0.6 : 1); if (heft > 0.2) { o.vx = Math.sin(a) * push * heft; o.vz = Math.cos(a) * push * heft; }
  if (own) src.stop = o.st === 'guard' && at.guard ? 0.12 : 0.045; o.stop = own ? (heft > 0.2 ? 0.07 : 0.02) : 0.03;
  if (hero && src.st !== 'ult' && (own || by.kind)) src.ult = Math.min(100, src.ult + dmg * 0.35 * src.m.ult);
  emit(w, 'hit', { ...at, x: o.x, z: o.z, dmg, hero: isPlayer(o), heavy: dmg >= 25 }, src);
  if (hero && has(src, 'spark') && ++src.hits % 4 === 0) {
    const near = foesOf(w, src).filter((q) => q !== o && dist(q, o) < 6).sort((p, q) => dist(p, o) - dist(q, o)).slice(0, 2);
    for (const q of near) { emit(w, 'spark', { x: o.x, z: o.z, tx: q.x, tz: q.z }, src); wound(w, src, q, 12 * has(src, 'spark')); }
  }
  if (o.hp <= 0) {
    if (isPlayer(o) && has(o, 'phoenix') && !o.risen) { o.risen = true; o.grace = 2; o.hp = Math.max(1, Math.round(o.maxHp * 0.4)); set(o, 'hurt'); emit(w, 'phoenix', { x: o.x, z: o.z }, o); return 'hit'; }
    kill(w, src, o); return 'hit';
  }
  // уже начатый удар сбивают только сильные атаки, тяжёлых врагов — почти ничто
  const F = !isPlayer(o) && FOES[o.kind], armored = F && (F.boss || at.guard || (dmg < 25 && (o.st === 'strike' || ((F.heavy || o.elite) && o.st !== 'idle'))));
  if (at.broke) { set(o, 'stagger'); return 'hit'; }
  // два удара подряд в лицо — и мечник закрывается: одной кнопкой толпу не пройти
  if (F && F.wise && hero && w.mode === 'story' && w.tale.place !== 'estate' && !o.sleep) { o.took = w.time - (o.tookT ?? -9) < 1.2 ? (o.took || 0) + 1 : 1; o.tookT = w.time; if (o.took > 1 && !armored && o.st !== 'stagger' && w.time > (o.shut || 0) && Math.abs(angDiff(o.f, a + Math.PI)) < 1.2) { o.took = 0; o.shut = w.time + 4; set(o, 'guard'); return 'hit'; } }
  if (o.st !== 'stagger' && !armored) set(o, 'hurt');
  return 'hit';
}

// ---------------------------------------------------------------- столкновения
function collide(w) {
  const list = w.ents.filter(alive);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (PASS.has(a.st) || PASS.has(b.st) || a.up || b.up || a.hid || b.hid) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.001, over = a.r + b.r + 0.16 - d;
    if (over > 0) { const s = isPlayer(a) && isPlayer(b) && !!a.friend !== !!b.friend ? (a.friend ? 1 : 0) : 0.5, k = over * s / d, m = over * (1 - s) / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * m; b.z += dz * m; }   // подруга, за которую не играют, уступает дорогу
  }
  const { colliders, boxes: walls, wet } = roomOf(w.room), b = edges(w), boxes = w.blocks?.length ? [...walls, ...w.blocks] : walls;   // blocks — сани, накрытый стол, занятая постель: см. blockers в story.js
  for (const e of w.ents) {
    for (const c of colliders) {
      const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz) || 0.001, r = c.r + e.r;
      if (d < r) { e.x = c.x + dx / d * r; e.z = c.z + dz / d * r; }
    }
    for (const c of boxes) {   // из прямоугольника — в ближайшую сторону
      const dx = e.x - c.x, dz = e.z - c.z, ox = c.hx + e.r - Math.abs(dx), oz = c.hz + e.r - Math.abs(dz);
      if (ox > 0 && oz > 0) { if (ox < oz) e.x += Math.sign(dx || 1) * ox; else e.z += Math.sign(dz || 1) * oz; }
    }
    // глубже мелководья не войти: шаг скользит вдоль берега
    if (wet && !e.up && wet(e.x, e.z)) { if (!wet(e.x, e.pz)) e.z = e.pz; else if (!wet(e.px, e.z)) e.x = e.px; else { e.x = e.px; e.z = e.pz; } }
    e.x = clamp(e.x, b.x0 + e.r, b.x1 - e.r); e.z = clamp(e.z, b.z0 + e.r, b.z1 - e.r);
  }
}
