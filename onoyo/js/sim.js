// Логика боя: без отрисовки, звука и браузера. Один шаг — 1/60 с.
// Состояние — обычные объекты, игроков может быть несколько: так его можно будет передавать по сети.
import { angDiff, clamp, lerpAng, makeRng } from './math.js';
import { COLLIDERS, HALF } from './level.js';
import { HEROES } from './heroes.js';

export const STEP = 1 / 60;

export const DODGE = { dur: 0.36, safe: 0.26, speed: 11.5 };
export const IAI = { wind: 0.2, dash: 0.14, dur: 0.66, speed: 34, dmg: 42 };
export const ULT = { dur: 1.7, every: 0.2, radius: 3.5, dmg: 15, last: 45 };
export const BLAST = { fire: 0.16, dur: 0.52, speed: 22, dmg: 34, radius: 2.5 };           // Луна: разрывной болт
export const RAIN = { dur: 0.75, open: 0.35, len: 2.3, every: 0.17, radius: 3.6, dmg: 14 };   // Луна: ливень болтов
export const LEAP = { wind: 0.12, land: 0.52, dur: 0.82, range: 6.5, dmg: 38, radius: 2.5 };  // Аврора: прыжок
export const NOVA = { dur: 1.75, waves: [[0.35, 2.7, 22], [0.8, 4.1, 22], [1.3, 5.6, 40]] };  // Аврора: [время, радиус, урон]
export const HOOK = { throw: 0.16, max: 0.6, speed: 30, range: 9, dmg: 24 };                  // Рэя: крюк
export const SHADOW = { n: 7, every: 0.17, dmg: 25, range: 9 };                               // Рэя: удары из тени
const BOLT = { speed: 27, life: 0.52 };
// Мечник: замах, удар, восстановление
export const FOE = { wind: 0.62, wind2: 0.34, strike: 0.16, rest: 0.75, reach: 2.15, arc: 0.85, dmg: 13 };

const blankInput = () => ({ mx: 0, mz: 0, aim: null, run: false, block: false, atk: false, dodge: false, skill: false, ult: false });

/** heroes — кто играет: ['yaomi'], ['luna', 'reya'] и так далее. */
export function newWorld(seed = 1, heroes = ['yaomi']) {
  const w = { seed, rng: makeRng(seed), time: 0, nextId: 1, ents: [], shots: [], zones: [], wave: 0, waveT: 1.2, kills: 0, over: false, overT: 0, events: [] };
  for (let i = 0; i < heroes.length; i++) {
    w.ents.push(makeEnt(w, heroes[i], (i - (heroes.length - 1) / 2) * 1.5, 5, Math.PI, HEROES[heroes[i]].hp, { player: i, ult: 0, cd: 0, buf: null, bufT: 0, combo: 0 }));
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

/** Неуязвима: уворот, рывки и ульты. */
function safe(e) {
  switch (e.st) {
    case 'dodge': return e.t < DODGE.safe;
    case 'iai': return e.t > IAI.wind && e.t < IAI.wind + IAI.dash;
    case 'leap': return e.t > LEAP.wind && e.t < LEAP.land + 0.12;
    case 'hook': return e.t > HOOK.throw;
    case 'ult': case 'rain': case 'nova': case 'shadow': return true;
    default: return false;
  }
}
const PASS = new Set(['iai', 'dodge', 'leap', 'hook', 'shadow']);   // проходят сквозь бойцов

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
  stepShots(w); stepZones(w);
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
  const n = Math.min(6 + heroes.length - 1, w.wave + heroes.length - 1), lead = heroes.find(alive);
  for (let i = 0; i < n; i++) {
    const a = w.rng() * 6.28;
    let x = clamp(lead.x + Math.sin(a) * 7.5, -HALF + 1, HALF - 1), z = clamp(lead.z + Math.cos(a) * 7.5, -HALF + 1, HALF - 1);
    if (Math.hypot(x - lead.x, z - lead.z) < 5) { x = -Math.sign(lead.x || 1) * 6; z = -Math.sign(lead.z || 1) * 6; }
    const e = makeEnt(w, 'swordsman', x, z, 0, 46 + w.wave * 4, { wait: 0.6 + w.rng() * 1.2, side: w.rng() < 0.5 ? -1 : 1, chain: 0 });
    e.f = e.pf = dirTo(e, lead);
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
  const lock = HEROES[e.kind].lock; let best = null, score = lock;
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

  const H = HEROES[e.kind];
  switch (e.st) {
    case 'dead': damp(e, 6); return;
    case 'hurt': damp(e, 9); if (e.t > 0.26) free(); return;
    case 'dodge':
      if (e.t > DODGE.dur * 0.6) damp(e, 10);
      if (e.t >= DODGE.dur) free();
      return;
    case 'attack': {
      const a = H.combo[e.combo];
      if (a.shot) {   // стрельба: можно медленно идти
        steer(e, i.mx * 2.4, i.mz * 2.4, 12);
        if (e.t >= a.from && !e.fired) { e.fired = true; for (let k = 0; k < a.shot.n; k++) shoot(w, e, e.f + (k - (a.shot.n - 1) / 2) * a.shot.spread, 'bolt', BOLT.speed, a.dmg, a.push); }
      } else if (e.t < a.to) steer(e, fx * a.lunge, fz * a.lunge, 14); else damp(e, 14);
      if (!a.shot && e.t >= a.from && e.t <= a.to) swing(w, e, a);
      if (e.t > a.to && tryMoves(w, e, i)) return;
      if (e.t > a.chain && take(e, 'atk')) { startAttack(w, e, i, (e.combo + 1) % H.combo.length); return; }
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
    case 'blast':
      if (e.t < BLAST.fire) damp(e, 14);
      else if (!e.fired) { e.fired = true; shoot(w, e, e.f, 'blast', BLAST.speed, BLAST.dmg, 6); e.vx = fx * -10; e.vz = fz * -10; } else damp(e, 6);
      if (e.t >= BLAST.dur) free();
      return;
    case 'rain':
      damp(e, 12);
      if (e.t >= RAIN.open && !e.fired) { e.fired = true; w.zones.push({ id: w.nextId++, owner: e.id, x: e.hx, z: e.hz, t: 0, tick: -1, hit: [] }); emit(w, 'rain', { x: e.hx, z: e.hz }); }
      if (e.t >= RAIN.dur) free();
      return;
    case 'leap':
      if (e.t < LEAP.wind) damp(e, 14);
      else if (e.t < LEAP.land) { const s = e.leap / (LEAP.land - LEAP.wind); e.vx = fx * s; e.vz = fz * s; } else {
        damp(e, 30);
        if (!e.fin) { e.fin = true; emit(w, 'slam', { x: e.x, z: e.z }); hitAround(w, e, LEAP.radius, LEAP.dmg, 7); }
      }
      if (e.t >= LEAP.dur) free();
      return;
    case 'nova': {
      steer(e, i.mx * 2, i.mz * 2, 10);
      const v = NOVA.waves[e.tick];
      if (v && e.t >= v[0]) {
        e.tick++; e.hit = []; emit(w, 'nova', { x: e.x, z: e.z, r: v[1], n: e.tick }); hitAround(w, e, v[1], v[2], 5);
        if (e.tick === NOVA.waves.length) for (const o of foesOf(w, e)) if (dist(e, o) < v[1]) set(o, 'stagger');
      }
      if (e.t >= NOVA.dur) free();
      return;
    }
    case 'hook': {
      if (e.t < HOOK.throw) { damp(e, 14); return; }
      if (e.done) { damp(e, 16); if (e.t > e.done + 0.24) free(); return; }
      const o = w.ents.find((q) => q.id === e.goal && alive(q)); if (o) { e.hx = o.x; e.hz = o.z; }
      const to = { x: e.hx, z: e.hz }, left = dist(e, to);
      if (left < (o ? 1.45 : 0.6) || e.t > HOOK.max) {
        e.done = e.t; e.vx *= 0.15; e.vz *= 0.15;
        if (o && left < 2.4) { strike(w, e, o, HOOK.dmg, 1.5); if (alive(o)) { set(o, 'stagger'); o.vx = o.vz = 0; } }
        return;
      }
      e.f = dirTo(e, to); e.vx = Math.sin(e.f) * HOOK.speed; e.vz = Math.cos(e.f) * HOOK.speed;
      return;
    }
    case 'shadow': {
      damp(e, 20);
      const n = Math.floor(e.t / SHADOW.every);
      if (n > e.tick && n < SHADOW.n) {
        e.tick = n;
        const list = foesOf(w, e).filter((o) => Math.hypot(o.x - e.hx, o.z - e.hz) < SHADOW.range);
        if (!list.length) { free(); return; }
        const o = list[n % list.length], a = o.f + (n % 2 ? 2.4 : -2.4), from = { x0: e.x, z0: e.z };
        e.x = e.px = o.x + Math.sin(a) * 1.25; e.z = e.pz = o.z + Math.cos(a) * 1.25; e.vx = e.vz = 0; e.f = e.pf = dirTo(e, o); e.hit = [];
        emit(w, 'blink', { ...from, x: e.x, z: e.z }); strike(w, e, o, n === SHADOW.n - 1 ? SHADOW.dmg * 1.8 : SHADOW.dmg, 1);
      }
      if (e.t >= SHADOW.n * SHADOW.every + 0.25) free();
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
  const sp = i.run ? H.run : H.walk;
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
  const H = HEROES[e.kind];
  if (e.buf === 'ult' && e.ult >= 100) {
    e.buf = null; e.ult = 0; aimAt(w, e, i); set(e, H.ult); e.fin = e.fired = false; e.tick = H.ult === 'nova' ? 0 : -1;
    const o = H.ult === 'rain' && target(w, e, 11, 0.9); e.hx = o ? o.x : e.x + (H.ult === 'rain' ? Math.sin(e.f) * 5 : 0); e.hz = o ? o.z : e.z + (H.ult === 'rain' ? Math.cos(e.f) * 5 : 0);
    emit(w, 'ult', { x: e.x, z: e.z, kind: e.kind });
    return true;
  }
  if (e.buf === 'skill' && e.cd <= 0) {
    e.buf = null; e.cd = H.skillCd; aimAt(w, e, i); set(e, H.skill); e.dashed = e.fired = e.fin = false; e.done = 0;
    if (H.skill === 'leap') { const o = target(w, e, LEAP.range, 0.7); if (o) e.f = dirTo(e, o); e.leap = o ? Math.max(0.6, dist(e, o) - 0.7) : 4.5; }
    if (H.skill === 'hook') { const o = target(w, e, HOOK.range, 0.7); e.goal = o ? o.id : 0; e.hx = o ? o.x : e.x + Math.sin(e.f) * 5.5; e.hz = o ? o.z : e.z + Math.cos(e.f) * 5.5; }
    emit(w, H.skill === 'iai' ? 'sheathe' : H.skill, { x: e.x, z: e.z });
    return true;
  }
  return false;
}
function startAttack(w, e, i, n) { aimAt(w, e, i); set(e, 'attack'); e.combo = n; e.fired = false; if (!HEROES[e.kind].combo[n].shot) emit(w, 'swing', { x: e.x, z: e.z, n }); }

const foesOf = (w, e) => w.ents.filter((o) => alive(o) && isPlayer(o) !== isPlayer(e));
const hitAround = (w, e, r, dmg, push) => { for (const o of foesOf(w, e)) if (dist(e, o) < r + o.r) strike(w, e, o, dmg, push); };
/** Ближайший враг в конусе взгляда. */
function target(w, e, range, cone) {
  let best = null, score = Infinity;
  for (const o of foesOf(w, e)) { const d = dist(e, o), off = Math.abs(angDiff(e.f, dirTo(e, o))); if (d < range && off < cone && d + off * 4 < score) { best = o; score = d + off * 4; } }
  return best;
}

// ---------------------------------------------------------------- снаряды и зоны
function shoot(w, e, f, kind, speed, dmg, push) {
  const x = e.x + Math.sin(f) * 0.7, z = e.z + Math.cos(f) * 0.7;
  w.shots.push({ id: w.nextId++, owner: e.id, kind, x, z, px: x, pz: z, f, vx: Math.sin(f) * speed, vz: Math.cos(f) * speed, dmg, push, life: BOLT.life, hit: [] });
  emit(w, 'shot', { x, z, kind, f });
}
function stepShots(w) {
  for (const s of w.shots) {
    s.px = s.x; s.pz = s.z; s.x += s.vx * STEP; s.z += s.vz * STEP; s.life -= STEP;
    const own = w.ents.find((e) => e.id === s.owner); if (!own) { s.life = 0; continue; }
    let stop = s.life <= 0 || Math.abs(s.x) > HALF || Math.abs(s.z) > HALF || COLLIDERS.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < c.r);
    for (const o of foesOf(w, own)) if (!stop && dist(s, o) < o.r + 0.3) { stop = true; if (s.kind === 'bolt') strike(w, own, o, s.dmg, s.push, s); }
    if (!stop) continue;
    if (s.kind === 'blast') { emit(w, 'boom', { x: s.x, z: s.z }); for (const o of foesOf(w, own)) if (dist(s, o) < BLAST.radius + o.r) strike(w, own, o, s.dmg, s.push, s); } else emit(w, 'chip', { x: s.x, z: s.z });
    s.life = 0;
  }
  w.shots = w.shots.filter((s) => s.life > 0);
}
function stepZones(w) {
  for (const q of w.zones) {
    q.t += STEP;
    const n = Math.floor(q.t / RAIN.every), own = w.ents.find((e) => e.id === q.owner); if (n === q.tick || !own) continue;
    q.tick = n; q.hit = [];
    for (const o of foesOf(w, own)) if (dist(q, o) < RAIN.radius) strike(w, own, o, RAIN.dmg, 0.6, q);
    emit(w, 'drops', { x: q.x, z: q.z });
  }
  w.zones = w.zones.filter((q) => q.t < RAIN.len);
}
function swing(w, e, a) {
  for (const o of foesOf(w, e)) {
    if (dist(e, o) < a.reach + o.r && Math.abs(angDiff(e.f, dirTo(e, o))) < a.arc) strike(w, e, o, a.dmg, a.push);
  }
}

/** Попадание: один раз за замах; учитывает уворот, блок и парирование. by — снаряд или зона, если бьёт не сам боец. */
function strike(w, src, o, dmg, push, by = src) {
  if (by.hit.includes(o.id) || !alive(o)) return;
  by.hit.push(o.id);
  const a = dirTo(by, o), at = { x: (by.x + o.x) / 2, z: (by.z + o.z) / 2, a };
  if (isPlayer(o)) {
    if (safe(o)) { emit(w, 'evade', at); return; }
    if (o.st === 'block' && Math.abs(angDiff(o.f, a + Math.PI)) < 1.4) {
      if (o.t <= HEROES[o.kind].parry) {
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
  } else if (o.st === 'stagger') { dmg *= HEROES[src.kind].finisher; if (HEROES[src.kind].finisher > 2 && src.st === 'attack') emit(w, 'execute', at); }
  dmg = Math.round(dmg * (0.9 + w.rng() * 0.2));
  o.hp = Math.max(0, o.hp - dmg);
  o.vx = Math.sin(a) * push; o.vz = Math.cos(a) * push;
  if (by === src) src.stop = 0.045; o.stop = by === src ? 0.07 : 0.03;
  if (isPlayer(src) && src.st !== HEROES[src.kind].ult && (by === src || by.kind)) src.ult = Math.min(100, src.ult + dmg * 0.35);
  emit(w, 'hit', { ...at, x: o.x, z: o.z, dmg, hero: isPlayer(o), heavy: dmg >= 25 });
  if (o.hp <= 0) { set(o, 'dead'); if (!isPlayer(o)) w.kills++; emit(w, 'die', { x: o.x, z: o.z, hero: isPlayer(o) }); return; }
  // уже начатый удар мечника сбивают только сильные атаки
  const armored = !isPlayer(o) && o.st === 'strike' && dmg < 25;
  if (o.st !== 'stagger' && !armored) set(o, 'hurt');
}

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
    if (PASS.has(a.st) || PASS.has(b.st)) continue;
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
