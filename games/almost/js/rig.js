// Скелет и походка героев. Рисунков здесь нет, поэтому всё проверяется тестами. Объёмное тело на скелет надевает flesh.js.
// Место сустава — [вперёд, вправо, вверх] в единицах рисунка.
// Здесь же плоский портрет для меню: части рисунка — полосы, у каждой ось с суставами.
import { clamp, heading, lerp, smooth, turn } from './math.js';

export const GROUND = 626, FOOT = 24;   // высота земли на рисунке; щиколотка над землёй
/** Мерки: высоты на рисунке сверху вниз, полуширина плеч и бёдер, длины плеча, предплечья и кисти, размер головы. */
export const MEN = {
  aurora: { unit: 2 / 640, head: 137, neck: 198, sh: 213, hip: 340, knee: 478, ankle: 602, wide: 37, hipw: 17, arm: [76, 66, 32], face: 0.47, sit: 148, stride: 0.94, sway: 1.1, seed: 1 },
  richard: { unit: 2 / 640, head: 96, neck: 160, sh: 177, hip: 350, knee: 480, ankle: 602, wide: 47, hipw: 19, arm: [92, 82, 36], face: 0.465, sit: 142, stride: 1, sway: 0.8, seed: 2 },
  rachel: { unit: 2 / 640, head: 159, neck: 218, sh: 233, hip: 336, knee: 482, ankle: 602, wide: 33, hipw: 14, arm: [64, 60, 29], face: 0.475, sit: 146, stride: 0.86, sway: 1, seed: 3 },
};
/** Лев из истории Авроры ростом с Ричарда; маленькая Рэйчел собрана из частей взрослой: голова крупнее, ноги короче. as — чьи рисунки. */
MEN.lev = { ...MEN.richard, unit: 1.96 / 640, stride: 1.02, seed: 4 };
MEN.girl = { ...MEN.rachel, as: 'rachel', unit: 1.5 / 640, head: 222, neck: 292, sh: 308, hip: 414, knee: 516, ankle: 602, wide: 35, hipw: 15, arm: [58, 54, 26], face: 0.62, sit: 96, stride: 0.6, seed: 5 };
/** Метров за полный шаг (левой и правой): по ним же звучат шаги. */
export const PACE = { walk: 1.5, run: 2.3, low: 0.92 };

/** Как фигура движется сейчас: значения плавно догоняют то, что происходит в мире. */
export const calm = (kind) => ({ kind, t: MEN[kind].seed * 1.7, v: 0, go: 0, run: 0, low: 0, li: 0, call: 0, look: 0, dir: 0, cyc: 0, puff: 0, turn: 0, tail: [0, 0, 0, 0] });
/**
 * Шаг движения. o — игрок из мира; dx, dz — на сколько метров сдвинулся; a — куда смотрит; was — куда смотрел.
 * Возвращает true, когда нога коснулась пола: тогда звучит шаг.
 */
export function advance(q, o, dt, dx, dz, a, was) {
  if (!(dt > 0)) return false; const M = MEN[q.kind], k = (r) => 1 - Math.exp(-dt * r), d = Math.hypot(dx, dz), v = d / dt; q.t += dt; q.v = lerp(q.v, v, k(12)); const on = q.v > 0.22;
  q.go = lerp(q.go, on ? 1 : 0, k(on ? 9 : 7)); q.run = lerp(q.run, o.run && on ? 1 : 0, k(6)); q.low = lerp(q.low, o.low ? 1 : 0, k(8)); q.li = lerp(q.li, o.li ? 1 : 0, k(8)); q.look = lerp(q.look, clamp(o.pi || 0, -1, 1), k(10));
  q.call = Math.max(0, q.call - dt / 2.2); q.puff = clamp(q.puff + (q.run > 0.5 ? dt / 4 : -dt / 7));
  // ноги идут туда, куда движется тело: вперёд, боком или спиной вперёд
  let back = 1; if (d > 1e-5) { let g = turn(a, heading(dx, dz)); if (Math.abs(g) > 1.85) { back = -1; g = turn(Math.PI, g); } q.dir += turn(q.dir, clamp(g, -1.2, 1.2)) * k(8); }
  const pace = lerp(lerp(PACE.walk, PACE.run, q.run), PACE.low, q.low), c = q.cyc; q.cyc += back * d / pace; const step = on && Math.floor(q.cyc * 2) !== Math.floor(c * 2);
  // волосы, подол и ленты отстают от тела и качаются
  const w = clamp(turn(was, a) / dt, -8, 8), T = q.tail; q.turn = lerp(q.turn, w, k(9)); for (const [i, to] of [[0, -q.v * back * 9 + Math.sin(q.cyc * 12.566) * 3 * q.go], [1, -q.turn * 7 + Math.sin(q.cyc * 6.283) * 5 * q.go]]) { const n = Math.min(4, Math.ceil(dt / 0.02)), h = dt / n; for (let j = 0; j < n; j++) { T[i + 2] += ((clamp(to, -44, 44) - T[i]) * 62 - T[i + 2] * 5.2) * h; T[i] = clamp(T[i] + T[i + 2] * h, -60, 60); } }
  return step;
}

/** Стопа в доле шага p: [вперёд, вверх, наклон носка]. Пятка касается первой, потом перекат на носок и перенос по воздуху. */
export function foot(p, { duty, reach, lift, heel }) {
  p -= Math.floor(p); const roll = (x, e) => (e > 0 ? [x + 12 - (12 * Math.cos(e) - FOOT * Math.sin(e)), FOOT * Math.cos(e) + 12 * Math.sin(e) - FOOT] : [x + 20 - 20 * Math.cos(e) - FOOT * Math.sin(e), FOOT * Math.cos(e) - 20 * Math.sin(e) - FOOT]);
  if (p < duty) { const u = p / duty, e = 0.34 * (1 - smooth(0, 0.18, u)) - heel * smooth(0.55, 1, u), [x, h] = roll(reach - 2 * reach * u, e); return [x, Math.max(0, h), e]; }
  const u = (p - duty) / (1 - duty), [x0, h0] = roll(-reach, -heel), [x1, h1] = roll(reach, 0.34), s = u * u * (3 - 2 * u), e = lerp(-heel * (1 - smooth(0, 0.55, u)), 0.34, smooth(0.45, 1, u)); return [lerp(x0, x1, s), lerp(h0, h1, s) + lift * Math.sin(Math.PI * u ** 0.8), e];
}
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** Колено: между бедром и щиколоткой, сгибается в сторону hint. */
export function knee(hip, ankle, a, b, hint) {
  const v = add(ankle, hip, -1), l = Math.min(Math.hypot(...v), (a + b) * 0.9995), n = unit(v), x = (a * a - b * b + l * l) / (2 * l), y = Math.sqrt(Math.max(0, a * a - x * x)), d = hint[0] * n[0] + hint[1] * n[1] + hint[2] * n[2], side = unit(add(hint, n, -d)); return add(add(hip, n, x), side, y);
}
const TAU = Math.PI * 2;
/** Где сейчас суставы. sd: 1 — правая рука и нога героя, −1 — левая. */
export function bones(q) {
  const M = MEN[q.kind], go = q.go, run = q.run * go, low = q.low, ph = q.cyc, wave = (k, o = 0) => Math.sin((ph * k + o) * TAU), breath = Math.sin(q.t * (1.8 + q.puff * 3.4)) * (1 + q.puff * 1.6), up = (y) => GROUND - y;
  const step = { duty: lerp(lerp(0.62, 0.37, run), 0.68, low), reach: lerp(lerp(112, 104, run), 58, low) * M.stride * go, lift: lerp(lerp(26, 84, run), 26, low) * go, heel: lerp(lerp(0.8, 1.15, run), 0.6, low) * go };
  const calmStep = (sd) => [sd * 3 - 2, 0, 0], a1 = M.knee - M.hip, a2 = M.ankle - M.knee;
  // таз: опускается, когда ноги разведены, и взлетает в беге
  const dip = go * lerp(8 - 9 * Math.cos(ph * 2 * TAU + 0.35 + Math.PI), 9 + 15 * Math.cos(ph * 2 * TAU - 0.7 * TAU * 0.37 * 2 + 0.4), run) * (1 - low * 0.7), Hh = up(M.hip) - dip - low * M.sit - 1.5 + breath * 0.4, rock = wave(1, 0.02) * go * 3.4 * (1 - run * 0.5);
  const lean = lerp(0.015, 0.05, go) + run * 0.2 + low * 0.42, curl = 0.02 + low * 0.3, back = low * -46 - run * 6, pelvis = [back, -rock, Hh];
  const spine = [M.hip - (M.hip + M.sh) / 2, (M.hip + M.sh) / 2 - M.neck], rib = (L, e) => [Math.sin(e) * L, 0, Math.cos(e) * L];
  const waist = add(pelvis, rib(spine[0], lean)), neck = add(waist, rib(spine[1], lean + curl)), twist = go * lerp(9, 16, run) * (1 - low * 0.5);
  const legs = [], arms = [];
  for (const sd of [1, -1]) {
    const p = ph + (sd > 0 ? 0 : 0.5), S = calmStep(sd), F = go > 0.01 ? foot(p, step) : S, f = lerp(S[0], F[0], go), h = Math.max(0, F[1]) * go, c = Math.cos(q.dir), s = Math.sin(q.dir), spread = M.hipw * (1 - go * 0.45 * (1 - low)) + low * 9 + (1 - go) * 3;
    const hip = [pelvis[0] + Math.cos(p * TAU) * go * 6, sd * M.hipw - rock, Hh + wave(1, sd > 0 ? 0.25 : 0.75) * go * 2.5], ankle = [f * c + low * 3, sd * spread + f * s * 0.8, FOOT + h]; const l = Math.hypot(ankle[0] - hip[0], ankle[1] - hip[1], ankle[2] - hip[2]), most = a1 + a2; if (l > most) { const k = most / l; for (let i = 0; i < 2; i++) ankle[i] = hip[i] + (ankle[i] - hip[i]) * k; ankle[2] = Math.max(FOOT, hip[2] + (ankle[2] - hip[2]) * k); }
    legs.push({ sd, hip, knee: knee(hip, ankle, a1, a2, [1, sd * (0.08 + low * 0.42), 0.12]), ankle, pitch: F[2] * go });
    // руки качаются навстречу ногам
    const w = -Math.cos(p * TAU) * go, hold = sd > 0 ? q.li : 0, call = sd < 0 || !q.li ? (sd < 0 ? smooth(0, 0.18, q.call) * (1 - smooth(0.86, 1, q.call)) : 0) : 0, sh = [neck[0] - 3 + w * twist * 0.6, sd * M.wide - rock * 0.4, neck[2] - (M.sh - M.neck) + breath * 0.5 + low * -2];
    let al = 0.02 + w * 0.44, be = 0.1 + breath * 0.004, el = 0.2 + 0.32 * Math.max(0, w) + go * 0.06, inn = 0.03; al = lerp(al, -0.1 + w * 0.8, run); el = lerp(el, 1.6 + w * 0.3, run); be = lerp(be, 0.2, run); inn = lerp(inn, 0.3, run); al = lerp(al, 0.62 + lean * 0.4 + w * 0.22 + (sd < 0 ? 0.1 : 0), low); el = lerp(el, 0.75, low); be = lerp(be, 0.26, low); inn = lerp(inn, 0.3, low);
      al = lerp(al, 0.3 + w * 0.08, hold); el = lerp(el, 1.22 + q.look * 0.5, hold); be = lerp(be, 0.16, hold); inn = lerp(inn, 0.34, hold); al = lerp(al, 2.5, call); be = lerp(be, 0.42, call); el = lerp(el, 0.42, call); inn = lerp(inn, -0.32 + Math.sin(q.t * 11) * 0.34, call);
    const way = (e, o) => [Math.sin(e) * Math.cos(o), sd * Math.sin(o), -Math.cos(e) * Math.cos(o)], elb = add(sh, way(al, be), M.arm[0]), wr = add(elb, way(al + el, -inn + be * 0.4), M.arm[1]), tip = add(wr, way(al + el + 0.16 + run * 0.5 + hold * 0.2, -inn * 0.6), M.arm[2]); arms.push({ sd, sh, el: elb, wr, tip });
  }
  const nod = low * -0.1 + run * 0.02, tall = M.neck - M.head, hd = add(neck, [Math.sin(0.1 + lean * 0.35 + low * 0.18) * tall, -rock * 0.3, Math.cos(0.1 + lean * 0.35) * tall]);
  const roll = wave(1, 0.1) * go * 0.018 + Math.sin(q.t * 0.6) * 0.012 - q.turn * 0.012;
  return { M, legs, arms, pelvis, waist, neck, head: hd, roll, nod, look: q.look, breath, low, tail: q.tail };
}

/** Полоса: рисунок cell, её суставы на рисунке at и где они сейчас — pts. more: k размер, n рядов, round — скругление у суставов. */
const strip = (cell, at, pts, more = {}) => ({ cell, at, pts, k: 1, n: 14, round: 15, ...more });
/** Жёсткая часть: стоит в точке, повёрнута на угол an. */
export const rigid = (cell, [x, y], an = 0, more = {}) => { const k = more.k || 1; return strip(cell, [0, 80], [[x, y], [x - Math.sin(an) * 80 * k, y + Math.cos(an) * 80 * k]], { n: 1, ...more }); };
/** Герой анфас, стоит спокойно: полосы рисунка в порядке рисования. Из них собран портрет для меню; в игре у героев объёмные тела (flesh.js). */
export function portrait(kind) {
  const B = bones(calm(kind)), { M } = B, long = (M.as || kind) === 'rachel', P = ([, sd, h]) => [-sd, GROUND - h], L = [], put = (...a) => L.push(strip(...a)), letter = (sd) => (sd > 0 ? 'A' : 'B'), a1 = M.knee - M.hip, a2 = M.ankle - M.knee, [b1, b2, b3] = M.arm, k = M.face, [hx, hy] = P(B.head), layer = (cell) => L.push(rigid(cell, [hx, hy], 0, { k }));
  /** Длинные волосы: полоса от затылка вниз. */
  const locks = (cell, dx, from, len) => put(cell, [from, from + len / 3, from + len * 2 / 3, from + len], [0, 1, 2, 3].map((i) => [hx + dx * k, hy + (from + len * i / 3) * k]), { k, round: len / 7 });
  if (long) locks('tail', 0, 20, 455); else layer('back'); for (const g of B.arms) put('arm' + letter(g.sd), [0, b1, b1 + b2, b1 + b2 + b3], [g.sh, g.el, g.wr, g.tip].map(P), { n: 24 });
  for (const g of B.legs) { L.push(rigid('foot' + letter(g.sd), P(g.ankle), 0)); put('leg' + letter(g.sd), [0, a1, a1 + a2], [g.hip, g.knee, g.ankle].map(P), { n: 20, round: 20 }); }
  if (long) { const [px, py] = P(B.pelvis), top = py - (M.hip - 300); put('skirt', [300, 379, 458], [[px, top], [px, top + 79], [px, top + 158]], { n: 16, round: 40 }); } else L.push(rigid('hips', P(B.pelvis), 0)); put('torso', [M.neck, (M.hip + M.sh) / 2, M.hip], [B.neck, B.waist, B.pelvis].map(P), { n: 12, round: 26 });
  layer('head'); if (long) { locks('lockA', -72, 0, 300); locks('lockB', 72, 0, 300); } layer('hair'); if (long) { layer('band'); L.push(rigid('bow', [hx - 80 * k, hy - 28 * k], 0, { k })); } return L;
}

/** Точка на оси с суставами at → pts в месте y: p — где она, T — куда идёт ось. У суставов ось скруглена на round. Годится и для плоского рисунка, и для объёмного тела. */
export function bend(at, pts, k, round, y) {
  const n = at.length, mix = (a, b, t) => a.map((v, q) => v + (b[q] - v) * t), from = (a, b) => a.map((v, q) => v - b[q]), size = (v) => Math.hypot(...v) || 1, on = (v) => { let j = 0; while (j < n - 2 && v > at[j + 1]) j++; const a = pts[j], b = pts[j + 1]; if (v >= at[0] && v <= at[n - 1]) return mix(a, b, (v - at[j]) / (at[j + 1] - at[j])); const d = from(b, a), m = (v < at[0] ? v - at[0] : v - at[n - 1]) * k / size(d); return (v < at[0] ? a : b).map((q, i) => q + d[i] * m); };
  let p, d; for (let j = 1; j < n - 1; j++) { const w = Math.min(round, (at[j] - at[j - 1]) * 0.49, (at[j + 1] - at[j]) * 0.49); if (Math.abs(y - at[j]) >= w) continue; const t = (y - at[j] + w) / (2 * w), a = on(at[j] - w), b = pts[j], c = on(at[j] + w); p = mix(mix(a, b, t), mix(b, c, t), t); d = mix(from(b, a), from(c, b), t); break; }
  if (!p) { p = on(y); d = from(on(y + 0.5), on(y - 0.5)); } const l = Math.hypot(...d); return { p, T: l < 1e-4 ? d.map((_, i) => (i === 1 ? 1 : 0)) : d.map((v) => v / l) };
}
export const POINT = 4;   // чисел на вершину плоской картинки: место (2), место на листе (2)
/** Полосы → вершины и треугольники. cells: { имя: { box, uv } }; unit — метров в единице рисунка. Возвращает новые концы массивов. */
export function skin(strips, cells, unit, V, I, v = 0, i = 0) {
  for (const S of strips) {
    const C = cells[S.cell]; if (!C) continue; const [x0, y0, x1, y1] = C.box, [u0, v0, u1, v1] = C.uv, base = v / POINT;
    for (let a = 0; a <= S.n; a++) { const t = a / S.n, { p: [cx, cy], T: [tx, ty] } = bend(S.at, S.pts, S.k, S.round, y0 + (y1 - y0) * t); for (let b = 0; b < 3; b++) { const X = (x0 + (x1 - x0) * b / 2) * S.k; V[v++] = (cx + ty * X) * unit; V[v++] = (GROUND - (cy - tx * X)) * unit; V[v++] = u0 + (u1 - u0) * b / 2; V[v++] = v0 + (v1 - v0) * t; } }
    for (let a = 0; a < S.n; a++) for (let b = 0; b < 2; b++) { const p = base + a * 3 + b; I[i++] = p; I[i++] = p + 1; I[i++] = p + 4; I[i++] = p; I[i++] = p + 4; I[i++] = p + 3; }
  }
  return [v, i];
}
