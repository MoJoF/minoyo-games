// Игры праздника «Все смотрят вверх»: светлячки, барабан, кольца, рыбка и показ салюта. Домик с данго — dango.js, как всё это выглядит — festdraw.js и festhud.js.
// Состояние — поля мира: w.dango, w.drum, w.toss, w.scoop, w.show и w.flies. Ведёт их хозяин истории, гости сети видят в снимке.
import { STEP, dist, isPlayer } from './sim.js';
import { clamp, rand } from './math.js';
import { DRUM, FULL, PEGS, ROWS } from './festdraw.js';
import { STAND, openStall, stepDango } from './dango.js';
import { FAR, heardOf, programOf, shellsOf } from './sky.js';

/** Пока идёт такая игра, героиня не ходит: кнопки заняты делом. */
export const GAMES = ['dango', 'drum', 'toss', 'scoop', 'show'];
export const busy = (w) => !!(w.dango || w.drum || w.toss || w.scoop || w.show);
export function clearFest(w) { for (const k of GAMES) w[k] = null; w.flies = null; w.carry = {}; }

// ---------------------------------------------------------------- барабан
/** Танец: удары по долям. Доля — BEAT секунд; на сколько можно промахнуться; сколько раз можно сбиться подряд и всего. */
export const BEAT = 0.58, NEAR = 0.17, LEAD = BEAT * 4, SLIPS = 6;
const BARS = [[0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 2.5, 3], [0, 1, 2, 2.5, 3], [0, 0.5, 1, 2, 3], [0, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 2.5, 3], [0, 1, 2, 3, 3.5]];
export const NOTES = BARS.flatMap((B, i) => B.map((b) => LEAD + (i * 4 + b) * BEAT)), LAST = NOTES.at(-1) + 0.9;
function stepDrum(w, S, us, inputs, emit) {
  const D = w.drum, was = D.t; D.t += STEP; D.flash = Math.max(0, D.flash - STEP); const hit = (n, ok) => { D.done[n] = ok ? 1 : 2; if (ok) { D.good++; D.row = 0; D.step++; D.flash = 0.2; } else { D.slip++; D.row++; D.laugh = 1; } };
  D.laugh = Math.max(0, D.laugh - STEP); NOTES.forEach((t, n) => { if (!D.done[n] && D.t > t + NEAR) hit(n, false); });
  for (const h of us) {
    const I = inputs[h.player] || {}; if (I.skip) { w.drum = null; return; } if (!(I.next || I.atk || I.use)) continue; let best = -1, m = 0.34; NOTES.forEach((t, n) => { const d = Math.abs(D.t - t); if (!D.done[n] && d < m) { m = d; best = n; } });
    emit(w, 'taiko', { x: DRUM[0], z: DRUM[1], good: best >= 0 && m <= NEAR }); if (best >= 0) hit(best, m <= NEAR); else D.flash = 0.2;
  }
  const half = Math.floor(D.t / BEAT * 2); if (half !== Math.floor(was / BEAT * 2) && D.t < LAST) emit(w, 'tick', { n: half });   // по этим половинкам играет флейта: audio.js
  if (D.slip >= SLIPS) { w.drum = null; S.say('drumLost'); } else if (D.t > LAST) { S.f.drumBest = Math.max(S.f.drumBest || 0, D.good); w.drum = null; S.say(S.q('drum') === 1 ? 'drumWon' : D.good === NOTES.length ? 'drumClean' : 'drumAgain'); }
}
export { DRUM, FULL, PEGS, ROWS };

// ---------------------------------------------------------------- кольца
/** Три колышка: где стоят и на сколько можно промахнуться. Средний — главный приз, и кольцо на него не налезет. */
export const RINGS = 5; const GRIP = 0.1, FLIGHT = 0.7;
export const aimAt = (t) => Math.sin(t * 2.1) * 0.95;
function stepToss(w, S, us, inputs, emit) {
  const G = w.toss; G.t += STEP;
  if (G.fly) { G.fly.t += STEP; if (G.fly.t < FLIGHT) return; const peg = PEGS.findIndex((p) => Math.abs(p - G.fly.x) < GRIP); G.last = peg < 0 ? 'miss' : peg === 1 ? 'bounce' : 'hit'; if (peg === 1) S.f.tossOdd = 1; else if (peg >= 0) { G.won++; G.on.push(peg); } emit(w, peg === 1 ? 'clack' : peg < 0 ? 'thud' : 'serve', {}); G.fly = null; G.rest = 0.6; return; }
  if ((G.rest -= STEP) > 0) return; if (!G.left) { w.toss = null; if (G.won) S.coin(G.won); S.say(S.f.tossOdd && S.q('rings') === 0 ? 'tossOdd' : 'tossEnd'); return; }
  for (const h of us) { const I = inputs[h.player] || {}; if (I.skip) { w.toss = null; return; } if (I.next || I.atk || I.use) { G.left--; G.fly = { t: 0, x: aimAt(G.t) }; emit(w, 'toss', { x: h.x, z: h.z }); return; } }
}

// ---------------------------------------------------------------- золотая рыбка
/** Сачок бумажный: от быстрых движений и от воды он мокнет и рвётся. Поле — от −1 до 1 в обе стороны. */
export const NETS = 3, REACH = 0.2; const CALM = 0.55;
const pond = (w) => [0, 1, 2, 3, 4, 5].map((i) => ({ i, x: rand(w) * 1.6 - 0.8, z: rand(w) * 1.6 - 0.8, f: rand(w) * 6.28, gold: i === 0, t: rand(w) * 3 }));
function stepScoop(w, S, us, inputs, emit) {
  const G = w.scoop; G.t += STEP; G.rest = Math.max(0, G.rest - STEP); const h = us[0], I = us.map((e) => inputs[e.player] || {}).find((q) => Math.hypot(q.mx || 0, q.mz || 0) > 0.1 || q.next || q.atk || q.use || q.skip) || {}; if (!h || I.skip) { w.scoop = null; return; }
  const v = Math.hypot(I.mx || 0, I.mz || 0) * (I.run ? 1.5 : 1); G.vx += ((I.mx || 0) * (I.run ? 1.5 : 1) - G.vx) * 0.12; G.vz += ((I.mz || 0) * (I.run ? 1.5 : 1) - G.vz) * 0.12; G.x = clamp(G.x + G.vx * 0.85 * STEP, -1, 1); G.z = clamp(G.z + G.vz * 0.85 * STEP, -1, 1); const fast = Math.hypot(G.vx, G.vz);
  G.wet = Math.min(1, G.wet + STEP * (0.022 + Math.max(0, fast - CALM) * 0.42)); const tear = () => { G.nets--; G.wet = 0; G.rest = 0.7; G.x = 0; G.z = 0.9; G.last = 'tear'; emit(w, 'rip', {}); if (G.nets < 1) { w.scoop = null; S.say('koiLost'); } };
  for (const f of G.fish) { f.t -= STEP; const d = Math.hypot(f.x - G.x, f.z - G.z), scared = d < 0.42 && fast > CALM; if (scared) { f.f = Math.atan2(f.x - G.x, f.z - G.z); f.dash = 0.6; } else if (f.t < 0) { f.t = 1 + rand(w) * 2; f.f += (rand(w) - 0.5) * 2.4; } f.dash = Math.max(0, (f.dash || 0) - STEP); const sp = (f.gold ? 0.17 : 0.12) + (f.dash > 0 ? 0.9 : 0); f.x += Math.sin(f.f) * sp * STEP; f.z += Math.cos(f.f) * sp * STEP; if (Math.abs(f.x) > 0.94 || Math.abs(f.z) > 0.94) { f.x = clamp(f.x, -0.94, 0.94); f.z = clamp(f.z, -0.94, 0.94); f.f = Math.atan2(-f.x, -f.z) + rand(w) - 0.5; } }
  if (G.wet >= 1) { tear(); return; } if (!(I.next || I.atk || I.use) || G.rest > 0) return; G.rest = 0.5; const f = [...G.fish].sort((a, b) => Math.hypot(a.x - G.x, a.z - G.z) - Math.hypot(b.x - G.x, b.z - G.z))[0]; if (!f || Math.hypot(f.x - G.x, f.z - G.z) > REACH) { G.wet += 0.2; G.last = 'miss'; emit(w, 'plop', { x: h.x, z: h.z }); return; }
  if (G.wet > 0.82) { tear(); return; } emit(w, 'bite', { x: h.x, z: h.z }); if (f.gold) { w.scoop = null; S.say(S.q('koi') === -1 ? 'koiMore' : 'koiWon'); return; } G.fish = G.fish.filter((q) => q !== f); G.got++; G.wet += 0.12; G.last = 'small'; S.coin(1);
}

// ---------------------------------------------------------------- светлячки и сто фонарей
/** Ряды фонарей: у какого столба их кормят; сколько роёв нужно ряду; сколько можно нести. Как висят — GARLANDS в festdraw.js. */
export const HANDS = 3;
const HOMES = [[-24, 20], [-30, 10], [-26, -4], [-20, -18], [-30, -14], [24, 22], [31, 12], [27, -10], [20, -20], [32, -2], [12, 26], [-12, 27]], SHY = 5.2, TOUCH = 1.7;
const loud = (h) => ['dodge', 'iai', 'leap', 'hook', 'ult', 'attack'].includes(h.st) || (h.st === 'move' && Math.hypot(h.vx, h.vz) > 5.2);
export const lampsOf = (T) => ROWS.map((_, i) => Math.min(FULL, T.f['row' + i] || 0));
function stepFlies(w, S, us, emit) {
  if (S.q('lamps') !== 1 || S.T.place !== 'meadow') { w.flies = null; return; } w.flies ||= HOMES.map(([x, z], i) => ({ i, x, z, st: 'fly', t: i * 1.7 })); w.carry ||= {};
  for (const o of w.flies) {
    o.t += STEP; const [hx, hz] = HOMES[o.i]; if (o.st === 'hid') { if (o.t > o.long) { o.st = 'fly'; o.t = o.i; o.x = hx; o.z = hz; } continue; } o.x = hx + Math.sin(o.t * 0.31 + o.i) * 2.6; o.z = hz + Math.cos(o.t * 0.23 + o.i * 2) * 2.2;
    for (const h of us) { const d = dist(h, o); if (loud(h) && d < SHY) { o.st = 'hid'; o.t = 0; o.long = 6; emit(w, 'shy', { x: o.x, z: o.z }); if (!S.f.tip_fly) { S.f.tip_fly = 1; S.note('flyShy'); } break; } if (d < TOUCH && (w.carry[h.player] || 0) < HANDS) { w.carry[h.player] = (w.carry[h.player] || 0) + 1; o.st = 'hid'; o.t = 0; o.long = 20; emit(w, 'glow', { x: o.x, z: o.z }); if (!S.f.tip_carry) { S.f.tip_carry = 1; S.note('flyCarry'); } break; } }
  }
  for (const h of us) {
    let n = w.carry[h.player] || 0; if (!n) continue; if (loud(h)) { h.jog = (h.jog || 0) + STEP; if (h.jog > 0.7) { h.jog = 0; w.carry[h.player] = --n; emit(w, 'shy', { x: h.x, z: h.z }); S.note('flyLost'); if (!n) continue; } } else h.jog = 0;
    ROWS.forEach(([x, z], i) => { const has = S.f['row' + i] || 0; if (n < 1 || has >= FULL || Math.hypot(h.x - x, h.z - z) > 2.5) return; const put = Math.min(n, FULL - has); S.f['row' + i] = has + put; w.carry[h.player] = n -= put; emit(w, 'lamps', { x, z, full: has + put >= FULL }); S.note('rowLit', lampsOf(S.T).reduce((a, b) => a + b, 0) * 20 / FULL); emit(w, 'save', {}); });
  }
}

// ---------------------------------------------------------------- показ
/** Чьи лица показать издалека: только тех, с кем говорили, и только там, где горит фонарь. */
const farOf = (S) => FAR.map((f, i) => [f, i]).filter(([f]) => S.lit(f.place) && (S.heard(f.id + '0') || S.heard(f.id)) && !(f.id === 'old' && S.q('gatekeeper') >= 2) && !(f.id === 'old' && S.q('gatekeeper') === -1)).map(([, i]) => i).slice(0, 4);
function stepShow(w, S, us, inputs, emit) {
  const G = w.show, P = programOf(G), a = G.t; if (!a) { const H = w.ents.filter(isPlayer), apart = G.kind === 'final' && S.f.beside === 'alone'; H.forEach((h, i) => { h.x = h.px = apart && !h.friend ? 10.2 + i * 1.4 : (i - (H.length - 1) / 2) * 1.6; h.z = h.pz = apart && !h.friend ? -19.6 : -18.4; h.f = Math.PI; h.vx = h.vz = 0; h.st = 'idle'; }); }   // все в ряд, лицом к реке; кто решил смотреть в стороне — стоит в стороне
  G.t += STEP; for (const e of heardOf(P.list, a, G.t)) emit(w, e.type, e);
  for (const h of us) { h.f = Math.PI; if ((inputs[h.player] || {}).skip && G.t > 1) G.t = Math.max(G.t, P.end); } if (G.t < P.end) return; w.show = null; S.say(G.kind === 'final' ? 'afterShow' : 'ownDone');
}

const START = {
  dango: (w, S, shift) => openStall(w, S, shift),
  drum: (w) => { w.drum = { t: 0, done: {}, good: 0, slip: 0, row: 0, step: 0, flash: 0, laugh: 0 }; },
  toss: (w) => { w.toss = { t: 0, left: RINGS, fly: null, rest: 0.4, won: 0, on: [], last: '' }; },
  scoop: (w) => { w.scoop = { t: 0, x: 0, z: 0.9, vx: 0, vz: 0, wet: 0, nets: NETS, rest: 0.4, got: 0, fish: pond(w), last: '' }; },
  show: (w, S, kind) => { w.show = { kind, mine: shellsOf(S.T), far: kind === 'final' ? farOf(S) : [], t: 0 }; },
};
/** Начать игру праздника. Начнётся, когда кончится разговор. */
export function startFest(w, S, kind, ...args) { clearFest(w); START[kind](w, S, ...args); }
/** Где стоят героини во время игры: место и куда смотрят. */
const POST = { drum: [0, 1.7, 0], show: null, toss: null, scoop: null };
export function stepFest(w, S, us, inputs, emit) {
  stepFlies(w, S, us, emit); if (!busy(w)) return false; for (const h of w.ents) if (isPlayer(h)) h.hint = null;
  if (w.drum) { us.forEach((h, i) => { h.x = POST.drum[0] + (i ? (i % 2 ? 1 : -1) * 1.1 : 0); h.z = POST.drum[1]; h.f = 0; h.vx = h.vz = 0; }); stepDrum(w, S, us, inputs, emit); if (!w.drum) us.forEach((h, i) => { h.x = h.px = i * 1.2; h.z = h.pz = 7.6; }); } else if (w.toss) stepToss(w, S, us, inputs, emit); else if (w.scoop) stepScoop(w, S, us, inputs, emit); else if (w.show) stepShow(w, S, us, inputs, emit);
  else if (w.dango) {
    const end = stepDango(w, S, us, inputs, (_, type, data) => emit(w, type, data)); if (!end) return true; w.dango = null; us.forEach((h, i) => { h.x = h.px = STAND[0] - 1.8 + i * 1.2; h.z = h.pz = STAND[1] + 4.6; h.f = Math.PI; }); if (end.coins) S.coin(end.coins); S.f.stallLast = end.coins; S.f.stallServed = (S.f.stallServed || 0) + end.served;
    if (end.left) S.say('dangoLeft'); else if (end.shift === 'free') { const best = end.coins > (S.f.stallBest || 0); if (best) S.f.stallBest = end.coins; S.say(best ? 'stallBest' : 'stallDone'); } else S.say('shiftEnd' + end.shift);
  }
  return true;
}
