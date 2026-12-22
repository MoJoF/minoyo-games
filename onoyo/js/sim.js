// Логика боя: без отрисовки, звука и браузера. Один шаг — 1/60 с.
// Состояние — обычные объекты, игроков может быть несколько: так его можно будет передавать по сети.
import { angDiff, clamp, lerpAng, makeRng } from './math.js';
import { COLLIDERS, HALF } from './level.js';

export const STEP = 1 / 60;

// Удары Яоми: dur — длительность, from–to — когда клинок ранит, chain — когда можно начать следующий
export const COMBO = [
  { dur: 0.44, from: 0.12, to: 0.21, chain: 0.27, dmg: 14, reach: 2.2, arc: 1.15, push: 3.2, lunge: 5 },
  { dur: 0.44, from: 0.11, to: 0.21, chain: 0.27, dmg: 14, reach: 2.3, arc: 1.4, push: 3.2, lunge: 5 },
  { dur: 0.62, from: 0.24, to: 0.33, chain: 0.5, dmg: 28, reach: 2.6, arc: 0.8, push: 8, lunge: 7 },
];
export const DODGE = { dur: 0.36, safe: 0.26, speed: 11.5 };
export const PARRY_WINDOW = 0.2;
export const IAI = { wind: 0.2, dash: 0.14, dur: 0.66, speed: 34, dmg: 42, cd: 5 };
export const ULT = { dur: 1.7, every: 0.2, radius: 3.5, dmg: 15, last: 45 };
// Мечник: замах, удар, восстановление
export const FOE = { wind: 0.62, wind2: 0.34, strike: 0.16, rest: 0.75, reach: 2.15, arc: 0.85, dmg: 13 };

const blankInput = () => ({ mx: 0, mz: 0, aim: null, run: false, block: false, atk: false, dodge: false, skill: false, ult: false });

export function newWorld(seed = 1, players = 1) {
  const w = { seed, rng: makeRng(seed), time: 0, nextId: 1, ents: [], wave: 0, waveT: 1.2, kills: 0, over: false, overT: 0, events: [] };
  for (let i = 0; i < players; i++) {
    w.ents.push(makeEnt(w, 'yaomi', i * 1.5, 5, Math.PI, 100, { player: i, ult: 0, cd: 0, buf: null, bufT: 0, combo: 0 }));
  }
  return w;
}

function makeEnt(w, kind, x, z, f, hp, more) {
  return { id: w.nextId++, kind, x, z, px: x, pz: z, f, pf: f, vx: 0, vz: 0, hp, maxHp: hp, st: 'idle', t: 0, stop: 0, hit: [], r: 0.42, ...more };
}
const set = (e, st) => { e.st = st; e.t = 0; e.hit = []; };
const emit = (w, type, data) => w.events.push({ type, ...data });
const alive = (e) => e.hp > 0;
export const isPlayer = (e) => e.player !== undefined;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const dirTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const damp = (e, k) => { const m = Math.exp(-k * STEP); e.vx *= m; e.vz *= m; };
const steer = (e, vx, vz, k) => { const m = 1 - Math.exp(-k * STEP); e.vx += (vx - e.vx) * m; e.vz += (vz - e.vz) * m; };

/** Один шаг мира. inputs[i] — ввод игрока i. */
export function step(w, inputs) {
  w.time += STEP;
  for (const e of w.ents) { e.px = e.x; e.pz = e.z; e.pf = e.f; }
  for (const e of w.ents) {
    if (e.stop > 0) { e.stop -= STEP; if (isPlayer(e)) buffer(e, inputs[e.player] || blankInput()); continue; }
    e.t += STEP;
    if (isPlayer(e)) stepPlayer(w, e, inputs[e.player] || blankInput());
    else stepFoe(w, e);
    e.x += e.vx * STEP; e.z += e.vz * STEP;
  }
  collide(w);
  w.ents = w.ents.filter((e) => !(e.st === 'dead' && !isPlayer(e) && e.t > 2.4));
  stepWaves(w);
}

function stepWaves(w) {
  const heroes = w.ents.filter(isPlayer);
  if (heroes.every((e) => !alive(e))) {
    if (!w.over) { w.over = true; emit(w, 'over', {}); }
    w.overT += STEP;
    return;
  }
  if (w.ents.some((e) => !isPlayer(e) && alive(e))) return;
  w.waveT -= STEP;
  if (w.waveT > 0) return;
  w.wave++; w.waveT = 2.6;
  if (w.wave > 1) for (const h of heroes) if (alive(h)) h.hp = Math.min(h.maxHp, h.hp + 25);
  const n = Math.min(6, w.wave);
  for (let i = 0; i < n; i++) {
    const a = w.rng() * 6.28;
    let x = clamp(heroes[0].x + Math.sin(a) * 7.5, -HALF + 1, HALF - 1), z = clamp(heroes[0].z + Math.cos(a) * 7.5, -HALF + 1, HALF - 1);
    if (Math.hypot(x - heroes[0].x, z - heroes[0].z) < 5) { x = -Math.sign(heroes[0].x || 1) * 6; z = -Math.sign(heroes[0].z || 1) * 6; }
    const e = makeEnt(w, 'swordsman', x, z, 0, 46 + w.wave * 4, { wait: 0.6 + w.rng() * 1.2, side: w.rng() < 0.5 ? -1 : 1, chain: 0 });
    e.f = e.pf = dirTo(e, heroes[0]);
    set(e, 'spawn');
    w.ents.push(e);
    emit(w, 'spawn', { x, z });
  }
  emit(w, 'wave', { n: w.wave });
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
  // без мыши: в сторону движения, с притяжением к ближайшему врагу
  const want = i.mx || i.mz ? Math.atan2(i.mx, i.mz) : e.f;
  let best = null, score = 4.5;
  for (const o of w.ents) {
    if (isPlayer(o) || !alive(o)) continue;
    const d = dist(e, o), off = Math.abs(angDiff(want, dirTo(e, o)));
    if (off < 1.5 && d + off < score) { best = o; score = d + off; }
  }
  e.f = best ? dirTo(e, best) : want;
}

function stepPlayer(w, e, i) {
  e.cd = Math.max(0, e.cd - STEP);
  buffer(e, i);
  if (e.bufT > 0 && (e.bufT -= STEP) <= 0) e.buf = null;
  const fx = Math.sin(e.f), fz = Math.cos(e.f);
  const free = () => { set(e, 'idle'); e.combo = 0; };

  switch (e.st) {
    case 'dead': damp(e, 6); return;
    case 'hurt': damp(e, 9); if (e.t > 0.26) free(); return;
    case 'dodge':
      if (e.t > DODGE.dur * 0.6) damp(e, 10);
      if (e.t >= DODGE.dur) free();
      return;
    case 'attack': {
      const a = COMBO[e.combo];
      if (e.t < a.to) steer(e, fx * a.lunge, fz * a.lunge, 14); else damp(e, 14);
      if (e.t >= a.from && e.t <= a.to) swing(w, e, a);
      if (e.t > a.to && tryMoves(w, e, i)) return;
      if (e.t > a.chain && take(e, 'atk')) { startAttack(w, e, i, (e.combo + 1) % COMBO.length); return; }
      if (e.t >= a.dur) free();
      return;
    }
    case 'iai':
      if (e.t < IAI.wind) damp(e, 16);
      else if (e.t < IAI.wind + IAI.dash) {
        if (!e.dashed) { e.dashed = true; emit(w, 'iai', { x: e.x, z: e.z }); }
        e.vx = fx * IAI.speed; e.vz = fz * IAI.speed;
        for (const o of foesOf(w, e)) if (dist(e, o) < 1.7) strike(w, e, o, IAI.dmg, 5);
      } else damp(e, 22);
      if (e.t >= IAI.dur) free();
      return;
    case 'ult': {
      steer(e, i.mx * 4.5, i.mz * 4.5, 10);
      const n = Math.floor(e.t / ULT.every), last = e.t > ULT.dur - 0.3;
      if (n !== e.tick && !last) { e.tick = n; e.hit = []; emit(w, 'whirl', { x: e.x, z: e.z }); for (const o of foesOf(w, e)) if (dist(e, o) < ULT.radius) strike(w, e, o, ULT.dmg, -1.5); }
      if (last && !e.fin) { e.fin = true; e.hit = []; emit(w, 'burst', { x: e.x, z: e.z }); for (const o of foesOf(w, e)) if (dist(e, o) < ULT.radius + 0.8) strike(w, e, o, ULT.last, 12); }
      if (e.t >= ULT.dur) free();
      return;
    }
    default:
  }

  // idle, move, block — свободное управление
  if (tryMoves(w, e, i)) return;
  if (take(e, 'atk')) { startAttack(w, e, i, 0); return; }
  if (i.block) {
    if (e.st !== 'block') set(e, 'block');
    if (i.aim !== null) e.f = lerpAng(e.f, i.aim, 0.35); else if (i.mx || i.mz) e.f = lerpAng(e.f, Math.atan2(i.mx, i.mz), 0.12);
    steer(e, i.mx * 1.8, i.mz * 1.8, 12);
    return;
  }
  const m = Math.min(1, Math.hypot(i.mx, i.mz));
  const next = m > 0.08 ? 'move' : 'idle';
  if (e.st !== next) set(e, next);
  const sp = i.run ? 7.2 : 4.1;
  steer(e, i.mx * sp, i.mz * sp, 14);
  if (m > 0.08) e.f = lerpAng(e.f, Math.atan2(i.mx, i.mz), 0.24);
}

function tryMoves(w, e, i) {
  if (take(e, 'dodge')) {
    const m = Math.hypot(i.mx, i.mz), a = m > 0.1 ? Math.atan2(i.mx, i.mz) : e.f + Math.PI;
    e.da = angDiff(e.f, a); set(e, 'dodge');
    e.vx = Math.sin(a) * DODGE.speed; e.vz = Math.cos(a) * DODGE.speed;
    emit(w, 'dodge', { x: e.x, z: e.z });
    return true;
  }
  if (e.buf === 'ult' && e.ult >= 100) { e.buf = null; e.ult = 0; set(e, 'ult'); e.tick = -1; e.fin = false; emit(w, 'ult', { x: e.x, z: e.z }); return true; }
  if (e.buf === 'skill' && e.cd <= 0) { e.buf = null; e.cd = IAI.cd; aimAt(w, e, i); set(e, 'iai'); e.dashed = false; emit(w, 'sheathe', { x: e.x, z: e.z }); return true; }
  return false;
}
function startAttack(w, e, i, n) { aimAt(w, e, i); set(e, 'attack'); e.combo = n; emit(w, 'swing', { x: e.x, z: e.z, n }); }

const foesOf = (w, e) => w.ents.filter((o) => alive(o) && isPlayer(o) !== isPlayer(e));
function swing(w, e, a) {
  for (const o of foesOf(w, e)) {
    if (dist(e, o) < a.reach + o.r && Math.abs(angDiff(e.f, dirTo(e, o))) < a.arc) strike(w, e, o, a.dmg, a.push);
  }
}

/** Удар клинком: один раз за замах; учитывает уворот, блок и парирование. */
function strike(w, src, o, dmg, push) {
  if (e_has(src, o) || !alive(o)) return;
  src.hit.push(o.id);
  const a = dirTo(src, o), at = { x: (src.x + o.x) / 2, z: (src.z + o.z) / 2, a };
  if (isPlayer(o)) {
    if ((o.st === 'dodge' && o.t < DODGE.safe) || o.st === 'ult' || (o.st === 'iai' && o.t > IAI.wind && o.t < IAI.wind + IAI.dash)) { emit(w, 'evade', at); return; }
    if (o.st === 'block' && Math.abs(angDiff(o.f, a + Math.PI)) < 1.4) {
      if (o.t <= PARRY_WINDOW) {
        set(src, 'stagger'); src.vx = Math.sin(a) * -4; src.vz = Math.cos(a) * -4; src.stop = o.stop = 0.09;
        o.ult = Math.min(100, o.ult + 18); o.t = 0;
        emit(w, 'parry', at);
        return;
      }
      o.hp = Math.max(1, o.hp - Math.ceil(dmg * 0.2));
      o.vx += Math.sin(a) * 4; o.vz += Math.cos(a) * 4;
      emit(w, 'block', at);
      return;
    }
  } else if (o.st === 'stagger') dmg = Math.round(dmg * 1.8);
  dmg = Math.round(dmg * (0.9 + w.rng() * 0.2));
  o.hp = Math.max(0, o.hp - dmg);
  o.vx = Math.sin(a) * push; o.vz = Math.cos(a) * push;
  src.stop = 0.045; o.stop = 0.07;
  if (isPlayer(src) && src.st !== 'ult') src.ult = Math.min(100, src.ult + dmg * 0.35);
  emit(w, 'hit', { ...at, x: o.x, z: o.z, dmg, hero: isPlayer(o), heavy: dmg >= 25 });
  if (o.hp <= 0) { set(o, 'dead'); if (!isPlayer(o)) w.kills++; emit(w, 'die', { x: o.x, z: o.z, hero: isPlayer(o) }); return; }
  // уже начатый удар мечника сбивают только сильные атаки
  const armored = !isPlayer(o) && o.st === 'strike' && dmg < 25;
  if (o.st !== 'stagger' && !armored) set(o, 'hurt');
}
const e_has = (s, o) => s.hit.includes(o.id);

// ---------------------------------------------------------------- мечник
function stepFoe(w, e) {
  if (e.st === 'dead') { damp(e, 6); return; }
  let p = null;
  for (const h of w.ents) if (isPlayer(h) && alive(h) && (!p || dist(e, h) < dist(e, p))) p = h;
  const d = p ? dist(e, p) : 99, a = p ? dirTo(e, p) : e.f, fx = Math.sin(e.f), fz = Math.cos(e.f);
  switch (e.st) {
    case 'spawn': damp(e, 10); if (e.t > 0.7) set(e, 'idle'); return;
    case 'hurt': damp(e, 8); if (e.t > 0.34) { set(e, 'idle'); e.wait = Math.min(e.wait, 0.35); } return;
    case 'stagger': damp(e, 7); if (e.t > 1.3) { set(e, 'idle'); e.wait = 0.5; } return;
    case 'wind': {
      const need = e.chain ? FOE.wind2 : FOE.wind;
      e.f = lerpAng(e.f, a, e.t < need * 0.75 ? 0.16 : 0.02);
      steer(e, d > 1.7 ? fx * 2 : 0, d > 1.7 ? fz * 2 : 0, 8);
      if (e.t >= need) { set(e, 'strike'); e.vx = fx * 6.5; e.vz = fz * 6.5; emit(w, 'swing', { x: e.x, z: e.z, n: 3 }); }
      return;
    }
    case 'strike':
      damp(e, 7);
      if (e.t < FOE.strike) for (const o of foesOf(w, e)) if (dist(e, o) < FOE.reach + o.r && Math.abs(angDiff(e.f, dirTo(e, o))) < FOE.arc) strike(w, e, o, FOE.dmg, 5);
      if (e.st === 'strike' && e.t > FOE.strike + 0.1) {
        if (!e.chain && w.rng() < 0.4) { set(e, 'wind'); e.chain = 1; } else { set(e, 'rest'); e.chain = 0; }
      }
      return;
    case 'rest': damp(e, 9); if (e.t > FOE.rest) { set(e, 'idle'); e.wait = 0.5 + w.rng() * 1.3; e.side = w.rng() < 0.5 ? -1 : 1; } return;
    default:
  }
  // подходит, кружит на расстоянии и ждёт очереди: одновременно бьют не больше двух
  e.f = lerpAng(e.f, a, 0.12);
  e.wait -= STEP;
  const busy = w.ents.filter((o) => o.st === 'wind' || o.st === 'strike').length;
  if (!p) { steer(e, 0, 0, 8); return; }
  if (e.wait <= 0 && busy < 2) {
    if (d < 2.3) { set(e, 'wind'); e.chain = 0; emit(w, 'warn', { x: e.x, z: e.z }); return; }
    steer(e, Math.sin(a) * 4.4, Math.cos(a) * 4.4, 7);
    return;
  }
  const fwd = clamp(d - 3.7, -1, 1) * 2.6, sx = Math.cos(a) * e.side * 1.3, sz = -Math.sin(a) * e.side * 1.3;
  steer(e, Math.sin(a) * fwd + sx, Math.cos(a) * fwd + sz, 7);
}

// ---------------------------------------------------------------- столкновения
function collide(w) {
  const list = w.ents.filter(alive);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (a.st === 'iai' || b.st === 'iai' || a.st === 'dodge' || b.st === 'dodge') continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.001, over = 1.0 - d;
    if (over > 0) { const k = over * 0.5 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
  }
  for (const e of w.ents) {
    for (const c of COLLIDERS) {
      const dx = e.x - c.x, dz = e.z - c.z, d = Math.hypot(dx, dz) || 0.001, r = c.r + e.r;
      if (d < r) { e.x = c.x + dx / d * r; e.z = c.z + dz / d * r; }
    }
    e.x = clamp(e.x, -HALF + e.r, HALF - e.r); e.z = clamp(e.z, -HALF + e.r, HALF - e.r);
  }
}
