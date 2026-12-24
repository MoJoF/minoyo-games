// Кукла: скелет, походка и то, как части тела гнутся по суставам. Рисунков здесь нет, поэтому всё проверяется тестами.
// Фигура — плоский рисунок, всегда повёрнутый к камере. Сторон три: спереди, сзади и сбоку, поворотов между ними нет.
// Место сустава — [вперёд, вправо, вверх]: сбоку видно первое и третье, спереди и сзади — второе и третье. Так одна походка годится всем сторонам.
// Части (руки, ноги, волосы) — полосы: у каждой ось с суставами, полоса плавно гнётся вдоль оси.
import { clamp, heading, lerp, smooth, turn } from './math.js';

export const GROUND = 626, FOOT = 24;   // высота земли на рисунке; щиколотка над землёй
/** Мерки: высоты на рисунке сверху вниз, полуширина плеч и бёдер, длины плеча, предплечья и кисти, размер головы. */
export const MEN = {
  aurora: { unit: 2 / 640, head: 137, neck: 198, sh: 213, hip: 340, knee: 478, ankle: 602, wide: 37, hipw: 17, arm: [76, 66, 32], face: 0.47, sit: 148, stride: 0.94, sway: 1.1, seed: 1 },
  richard: { unit: 2 / 640, head: 96, neck: 160, sh: 177, hip: 350, knee: 480, ankle: 602, wide: 47, hipw: 19, arm: [92, 82, 36], face: 0.465, sit: 142, stride: 1, sway: 0.8, seed: 2 },
  rachel: { unit: 2 / 640, head: 159, neck: 218, sh: 233, hip: 336, knee: 482, ankle: 602, wide: 33, hipw: 14, arm: [64, 60, 29], face: 0.475, sit: 146, stride: 0.86, sway: 1, seed: 3 },
  tenant: { unit: 2.6 / 640, head: 106, neck: 168, sh: 178, hip: 352, knee: 484, ankle: 602, wide: 45, hipw: 17, arm: [130, 122, 96], face: 1, sit: 0, stride: 1, sway: 1.6, seed: 4, beast: 1 },
};
/** Метров за полный шаг (левой и правой): по ним же звучат шаги. */
export const PACE = { walk: 1.5, run: 2.3, low: 0.92, beast: 1.84 };
export const TURN = [0.8, 2.34];        // до какого угла видно спереди и с какого — сзади

/** Как фигура движется сейчас: значения плавно догоняют то, что происходит в мире. */
export const calm = (kind) => ({ kind, t: MEN[kind].seed * 1.7, v: 0, go: 0, run: 0, low: 0, li: 0, call: 0, hark: 0, reach: 0, look: 0, dir: 0, cyc: 0, puff: 0, turn: 0, tail: [0, 0, 0, 0], view: -1 });
/**
 * Шаг движения. o — игрок или существо из мира; dx, dz — на сколько метров сдвинулся; a — куда смотрит; was — куда смотрел.
 * Возвращает true, когда нога коснулась пола: тогда звучит шаг.
 */
export function advance(q, o, dt, dx, dz, a, was) {
  if (!(dt > 0)) return false; const M = MEN[q.kind], k = (r) => 1 - Math.exp(-dt * r), d = Math.hypot(dx, dz), v = d / dt; q.t += dt; q.v = lerp(q.v, v, k(12)); const on = q.v > 0.22;
  q.go = lerp(q.go, on ? 1 : 0, k(on ? 9 : 7)); q.run = lerp(q.run, M.beast ? smooth(1.7, 3.4, q.v) : o.run && on ? 1 : 0, k(6)); q.low = lerp(q.low, M.beast ? 0 : o.low ? 1 : 0, k(8)); q.li = lerp(q.li, o.li ? 1 : 0, k(8)); q.look = lerp(q.look, clamp(o.pi || 0, -1, 1), k(10));
  q.call = Math.max(0, q.call - dt / 2.2); q.puff = clamp(q.puff + (q.run > 0.5 ? dt / 4 : -dt / 7)); q.hark = lerp(q.hark, o.st === 'heard' || o.st === 'near' ? 1 : o.st === 'seek' ? 0.45 : 0, k(2.6)); q.reach = lerp(q.reach, o.st === 'go' ? 0.35 + q.run * 0.65 : 0, k(2.4));
  // ноги идут туда, куда движется тело: вперёд, боком или спиной вперёд
  let back = 1; if (d > 1e-5) { let g = turn(a, heading(dx, dz)); if (Math.abs(g) > 1.85) { back = -1; g = turn(Math.PI, g); } q.dir += turn(q.dir, clamp(g, -1.2, 1.2)) * k(8); }
  const pace = (M.beast ? PACE.beast : lerp(lerp(PACE.walk, PACE.run, q.run), PACE.low, q.low)), c = q.cyc; q.cyc += back * d / pace; const step = on && Math.floor(q.cyc * 2) !== Math.floor(c * 2);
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
  const M = MEN[q.kind], B = M.beast, go = q.go, run = q.run * go, low = q.low, ph = q.cyc, wave = (k, o = 0) => Math.sin((ph * k + o) * TAU), breath = Math.sin(q.t * (B ? 1.1 : 1.8 + q.puff * 3.4)) * (1 + q.puff * 1.6), up = (y) => GROUND - y;
  const step = { duty: lerp(lerp(0.62, 0.37, run), 0.68, low), reach: lerp(lerp(112, 104, run), 58, low) * M.stride * go, lift: lerp(lerp(B ? 20 : 26, 84, run), 26, low) * go, heel: lerp(lerp(0.8, 1.15, run), 0.6, low) * go };
  const calmStep = (sd) => [sd * (B ? 6 : 3) - 2, 0, 0], a1 = M.knee - M.hip, a2 = M.ankle - M.knee;
  // таз: опускается, когда ноги разведены, и взлетает в беге
  const dip = go * lerp(8 - 9 * Math.cos(ph * 2 * TAU + 0.35 + Math.PI), 9 + 15 * Math.cos(ph * 2 * TAU - 0.7 * TAU * 0.37 * 2 + 0.4), run) * (1 - low * 0.7), Hh = up(M.hip) - dip - low * M.sit - 1.5 + breath * 0.4 - (B ? 7 : 0), rock = wave(1, 0.02) * go * (B ? 7 : 3.4) * (1 - run * 0.5);
  const lean = lerp(B ? 0.16 : 0.015, B ? 0.24 : 0.05, go) + run * (B ? 0.2 : 0.2) + low * 0.42 + (B ? q.reach * 0.1 : 0), curl = (B ? 0.52 : 0.02) + low * 0.3, back = low * -46 - run * 6, pelvis = [back, -rock, Hh];
  const spine = [M.hip - (M.hip + M.sh) / 2, (M.hip + M.sh) / 2 - M.neck], side = B ? wave(1, 0.1) * go * 0.05 + Math.sin(q.t * 0.7) * 0.02 : -rock * 0.004, rib = (L, e) => [Math.sin(e) * L, side * L * (B ? 1 : 0), Math.cos(e) * L];
  const waist = add(pelvis, rib(spine[0], lean)), neck = add(waist, rib(spine[1], lean + curl)), twist = go * lerp(9, 16, run) * (1 - low * 0.5);
  const legs = [], arms = [];
  for (const sd of [1, -1]) {
    const p = ph + (sd > 0 ? 0 : 0.5), S = calmStep(sd), F = go > 0.01 ? foot(p, step) : S, f = lerp(S[0], F[0], go), h = Math.max(0, F[1]) * go, c = Math.cos(q.dir), s = Math.sin(q.dir), spread = M.hipw * (1 - go * 0.45 * (1 - low)) + low * 9 + (1 - go) * 3;
    const hip = [pelvis[0] + Math.cos(p * TAU) * go * 6, sd * M.hipw - rock, Hh + wave(1, sd > 0 ? 0.25 : 0.75) * go * 2.5], ankle = [f * c + low * 3, sd * spread + f * s * 0.8, FOOT + h]; const l = Math.hypot(ankle[0] - hip[0], ankle[1] - hip[1], ankle[2] - hip[2]), most = a1 + a2; if (l > most) { const k = most / l; for (let i = 0; i < 2; i++) ankle[i] = hip[i] + (ankle[i] - hip[i]) * k; ankle[2] = Math.max(FOOT, hip[2] + (ankle[2] - hip[2]) * k); }
    legs.push({ sd, hip, knee: knee(hip, ankle, a1, a2, [1, sd * (0.08 + low * 0.42), 0.12]), ankle, pitch: F[2] * go });
    // руки качаются навстречу ногам
    const w = -Math.cos(p * TAU) * go, hold = sd > 0 ? q.li : 0, call = sd < 0 || !q.li ? (sd < 0 ? smooth(0, 0.18, q.call) * (1 - smooth(0.86, 1, q.call)) : 0) : 0, sh = [neck[0] - 3 + w * twist * 0.6, sd * M.wide - rock * 0.4, neck[2] - (M.sh - M.neck) + breath * 0.5 + (B ? 0 : low * -2)];
    let al, be, el, inn; if (B) { al = -0.12 - lean * 0.2 + w * lerp(0.26, 0.2, run) + Math.sin(q.t * 0.9 + sd) * 0.025; be = 0.07 + q.hark * 0.1; el = 0.2 + 0.12 * Math.max(0, w) + q.hark * 0.35; inn = 0.02; al = lerp(al, 0.95 + sd * 0.1 + w * 0.1, q.reach * 0.75); el = lerp(el, 0.5, q.reach * 0.75); }
    else { al = 0.02 + w * 0.44; be = 0.1 + breath * 0.004; el = 0.2 + 0.32 * Math.max(0, w) + go * 0.06; inn = 0.03; al = lerp(al, -0.1 + w * 0.8, run); el = lerp(el, 1.6 + w * 0.3, run); be = lerp(be, 0.2, run); inn = lerp(inn, 0.3, run); al = lerp(al, 0.62 + lean * 0.4 + w * 0.22 + (sd < 0 ? 0.1 : 0), low); el = lerp(el, 0.75, low); be = lerp(be, 0.26, low); inn = lerp(inn, 0.3, low);
      al = lerp(al, 0.3 + w * 0.08, hold); el = lerp(el, 1.22 + q.look * 0.5, hold); be = lerp(be, 0.16, hold); inn = lerp(inn, 0.34, hold); al = lerp(al, 2.5, call); be = lerp(be, 0.42, call); el = lerp(el, 0.42, call); inn = lerp(inn, -0.32 + Math.sin(q.t * 11) * 0.34, call); }
    const way = (e, o) => [Math.sin(e) * Math.cos(o), sd * Math.sin(o), -Math.cos(e) * Math.cos(o)], elb = add(sh, way(al, be), M.arm[0]), wr = add(elb, way(al + el, -inn + be * 0.4), M.arm[1]), tip = add(wr, way(al + el + (B ? 0.12 + q.hark * 0.3 - q.reach * 0.35 : 0.16 + run * 0.5 + hold * 0.2), -inn * 0.6 + (B ? 0.06 : 0)), M.arm[2]); arms.push({ sd, sh, el: elb, wr, tip });
  }
  const nod = (B ? 0.78 + lean * 0.3 : low * -0.1 + run * 0.02) , tall = M.neck - M.head, hd = add(neck, [Math.sin(B ? 0.86 - q.hark * 0.34 : 0.1 + lean * 0.35 + low * 0.18) * tall, Math.sin(q.hark * 0.3) * tall * (B ? 1 : 0) - rock * 0.3, Math.cos(B ? 0.86 - q.hark * 0.34 : 0.1 + lean * 0.35) * tall]);
  const roll = B ? q.hark * 0.5 + wave(1, 0.2) * go * 0.07 + Math.sin(q.t * 0.8) * 0.03 + Math.sin(q.t * 23) * 0.006 * (1 + q.hark) : wave(1, 0.1) * go * 0.018 + Math.sin(q.t * 0.6) * 0.012 - q.turn * 0.012;
  return { M, legs, arms, pelvis, waist, neck, head: hd, roll, nod: B ? nod - q.hark * 0.5 : nod, look: q.look, breath, low, tail: q.tail };
}

/** Полоса: рисунок cell, её суставы на рисунке at и где они сейчас — pts. more: k размер, wide ширина у суставов, flip зеркально, shade затемнение, n рядов. */
const strip = (cell, at, pts, more = {}) => ({ cell, at, pts, k: 1, wide: null, flip: 1, shade: 1, n: 14, round: 15, ...more });
/** Жёсткая часть: стоит в точке, повёрнута на угол an. */
const rigid = (cell, [x, y], an, more = {}) => { const k = (more.k || 1) * (more.sy || 1); return strip(cell, [0, 80], [[x, y], [x - Math.sin(an) * 80 * k, y + Math.cos(an) * 80 * k]], { n: 1, ...more }); };
/**
 * Плоская фигура. r — угол между тем, куда она смотрит, и камерой: 0 — смотрит на нас, +π/2 — вправо. Из угла берётся только сторона.
 * Возвращает сторону (0 спереди, 1 сзади, 2 сбоку) и полосы в порядке рисования.
 */
export function figure(q, r) {
  r = turn(0, r); const B = bones(q), { M } = B, ab = Math.abs(r), edge = (v) => (q.view === v ? 0.09 : 0), view = ab < TURN[0] + edge(0) - (q.view === 2 ? 0.05 : 0) ? 0 : ab > TURN[1] - edge(1) + (q.view === 2 ? 0.05 : 0) ? 1 : 2; q.view = view;
  const c = [1, -1, 0][view], s = view === 2 ? (r < 0 ? -1 : 1) : 0, P = ([f, sd, h]) => [f * s - sd * c, GROUND - h], Z = ([f, sd]) => f * c + sd * s, flip = s || 1, L = [], put = (...a) => L.push(strip(...a)), beast = M.beast, tail = B.tail, drift = (k) => tail[0] * s * k - tail[1] * c * k;
  const body = 1 + B.breath * 0.006;
  const letter = (sd) => (view === 2 ? '' : (view === 0) === (sd > 0) ? 'A' : 'B'), legs = B.legs.slice().sort((a, b) => Z(a.knee) + Z(a.hip) - Z(b.knee) - Z(b.hip)), arms = B.arms.slice().sort((a, b) => Z(a.sh) - Z(b.sh)), a1 = M.knee - M.hip, a2 = M.ankle - M.knee;
  const leg = (g, i) => { const dim = view === 2 && i === 0 ? 0.72 : 1, id = letter(g.sd), [ax, ay] = P(g.ankle); const e = g.pitch; if (view === 2) L.push(rigid('foot', [ax, ay], -e * flip, { flip, shade: dim })); else L.push(rigid('foot' + id, [ax, ay], 0, { sy: 1 + (view === 0 ? -0.75 : 0.55) * Math.sin(e) * c * (view === 0 ? 1 : -1), shade: 1 })); put('leg' + id, [0, a1, a1 + a2], [P(g.hip), P(g.knee), P(g.ankle)], { flip, shade: dim, n: 20, round: 20 }); };
  const arm = (g, dim = 1) => { put('arm' + letter(g.sd), [0, M.arm[0], M.arm[0] + M.arm[1], M.arm[0] + M.arm[1] + M.arm[2]], [P(g.sh), P(g.el), P(g.wr), P(g.tip)], { flip, shade: dim, n: 24, round: beast ? 13 : 15 }); if (g.sd > 0 && q.li > 0.4) torch(g); };
  const torch = (g) => { const [x, y] = P(add(g.wr, add(g.tip, g.wr, -1), 0.62)); if (view === 2) L.push(rigid('torch', [x, y], -q.look * flip, { flip })); else if (view === 0) L.push(rigid('lens', [x, y - 4], 0, { shade: 3 })); };
  const trunk = () => put('torso', [M.neck, (M.hip + M.sh) / 2, M.hip], [P(B.neck), P(B.waist), P(B.pelvis)], { flip, wide: [body * (1 + B.breath * 0.004), body, body], n: 12, round: 26 });
  const hang = (id, from, len, sway, more = {}) => put(id, [from, from + len / 3, from + len * 2 / 3, from + len], more.pts, { flip, n: 14, round: len / 7, ...more });
  // юбка: сверху держится на талии, подол отстаёт и расходится от шага
  const skirt = () => { if (q.kind !== 'rachel') return; const y0 = 300, y1 = 458, [px, py] = P(B.pelvis), top = [px + (P(B.waist)[0] - px) * (0.55 - B.low * 0.4), py - (M.hip - y0)], K = legs.map((g) => P(g.knee)[0]), mid = (K[0] + K[1]) / 2, open = Math.abs(K[0] - K[1]), hem = Math.min(GROUND - 16, top[1] + (y1 - y0)), x = lerp(top[0], mid, 0.6) + drift(0.55); put('skirt', [y0, (y0 + y1) / 2, y1], [top, [lerp(top[0], x, 0.42 + B.low * 0.5) + drift(0.1), lerp(top[1], hem, 0.5)], [x, hem]], { flip, wide: [body + B.low * (view === 2 ? 0.45 : 0.1), 1.05 + B.low * (view === 2 ? 0.5 : 0.85), 1 + clamp((open - 34) / 190, 0, 0.42) + B.low * 0.2], n: 16, round: 40 }); };
  // голова: лицо и волосы лежат друг на друге и наклоняются вместе
  const k = M.face, [hx, hy] = P(B.head), nod = view === 2 ? (B.nod - B.look * 0.6) * flip : 0, an = B.roll * (view === 1 ? -1 : 1) + nod, layer = (cell, more = {}) => L.push(rigid(cell, [hx, hy], an, { k, flip, ...more }));
  // длинные волосы: цепочка от затылка вниз
  const locks = (cell, dx, from, len, stiff, more = {}) => { const x0 = hx + dx * k, y0 = hy + from * k, floor = GROUND - 8, pts = [0, 1, 2, 3].map((i) => { const t = i / 3; return [x0 + drift(stiff) * t ** 1.6 + Math.sin(q.t * 1.3 + i + dx) * t * 1.2 + (P(B.waist)[0] - hx) * t * 0.35 * (view === 2 ? 1 : 0.4), Math.min(floor - (3 - i) * 14, y0 + len * k * t - Math.abs(drift(stiff)) * t * 0.16)]; }); hang(cell, from, len, 0, { pts, k, ...more }); };
  const blink = (q.t * 0.9 + M.seed * 1.3) % 3.4 < 0.12, long = q.kind === 'rachel';
  // спереди рука ложится поверх корпуса, только когда предплечье его перекрывает; сзади рук за спиной не бывает
  const over = (g) => view === 0 && Z(g.wr) > Z(B.pelvis) + 10 && Math.abs(P(g.wr)[0] - P(B.pelvis)[0]) < M.wide * 0.92, behind = (g) => !over(g);
  const seat = () => { if (!long) { const [x0, y0] = P(B.pelvis), [x1, y1] = P(B.waist); L.push(rigid('hips', [x0, y0], Math.atan2(x1 - x0, y0 - y1) * 0.8, { flip, sy: view === 2 ? 1 : 1 - B.low * 0.5 })); } };
  if (beast) return { view, strips: monster() };

  if (view === 0) {
    if (long) locks('tail', 0, 20, 455, 0.75); else layer('back');
    const hid = arms.filter(behind), out = arms.filter((g) => !behind(g)), squat = B.low > 0.45; hid.forEach((g) => arm(g)); if (squat) seat(); legs.forEach(leg); if (!squat) seat(); skirt(); trunk(); out.filter((g) => !(g.sd < 0 && q.call > 0)).forEach((g) => arm(g));
    layer('head'); if (blink) layer('lids'); if (q.call > 0.3) layer('talk'); if (long) { locks('lockA', -72, 0, 300, 0.42); locks('lockB', 72, 0, 300, 0.42); } layer('hair'); out.filter((g) => g.sd < 0 && q.call > 0).forEach((g) => arm(g));
  } else if (view === 1) {
    arms.forEach((g) => arm(g)); if (B.low > 0.45) seat(); legs.forEach(leg); if (B.low <= 0.45) seat(); skirt(); trunk(); if (long) { locks('tail', 0, 40, 435, 0.75); layer('band'); } else layer('head');
  } else {
    arm(arms[0], 0.74); leg(legs[0], 0); seat(); leg(legs[1], 1); skirt(); trunk(); if (long) locks('tail', -36 * flip, 10, 470, 0.85); layer('head'); if (blink) layer('lids'); layer('hair'); arm(arms[1]);
  }
  return { view, strips: L };

  /** Жилец: сутулый, ленты отставших обоев висят и качаются. */
  function monster() {
    const ribbon = (cell, at, len, sw, o, dim = 1) => { const [x, y] = at, f = (i) => drift(sw) * (i / 3) ** 1.5 + Math.sin(q.t * 1.1 + o + i * 0.9) * i * 1.3; put(cell, [0, len / 3, len * 2 / 3, len], [0, 1, 2, 3].map((i) => [x + f(i), y + len * i / 3 - Math.abs(f(i)) * 0.12]), { n: 12, round: len / 7, shade: dim }); }, on = (a, b, t, dx = 0, dy = 0) => { const p = P(a), z = P(b); return [lerp(p[0], z[0], t) + dx, lerp(p[1], z[1], t) + dy]; };
    const back = view === 1, near = view === 2 ? arms[1] : B.arms[0], far = view === 2 ? arms[0] : B.arms[1], head = () => { layer('head'); ribbon('ribbonC', [hx + (view === 2 ? 6 * flip : 13) - Math.sin(an) * 52, hy + Math.cos(an) * 52 - 6], 52, 0.5, 2); };
    if (view === 2) { arm(arms[0], 0.66); leg(legs[0], 0); leg(legs[1], 1); ribbon('ribbonA', on(legs[1].knee, legs[1].ankle, 0.1, -5 * flip), 78, 0.4, 1); trunk(); ribbon('ribbonB', on(B.waist, B.pelvis, 0.1, -9 * flip), 98, 0.7, 3); head(); arm(arms[1]); ribbon('ribbonA', on(near.el, near.wr, -0.16, -4 * flip), 84, 0.6, 5); }
    else { if (back) head(); arms.filter(behind).forEach((g) => arm(g)); legs.forEach(leg); ribbon('ribbonA', on(legs[1].knee, legs[1].ankle, 0.12, 6), 78, 0.4, 1); trunk(); ribbon('ribbonB', on(B.waist, B.pelvis, 0.05, 20), 104, 0.7, 3); ribbon('ribbonC', on(B.waist, B.pelvis, 0.75, -24), 66, 0.5, 4); arms.filter((g) => !behind(g)).forEach((g) => arm(g)); ribbon('ribbonA', on(near.el, near.wr, -0.18, 2), 84, 0.6, 5); ribbon('ribbonC', on(far.sh, far.el, 0.4, -4), 58, 0.5, 6); if (!back) head(); }
    return L;
  }
}

/** Точка на оси полосы в месте y рисунка: [x, y, направление вниз (2), ширина]. У суставов ось скруглена. */
export function spine(S, y) {
  const { at, pts, k, round } = S, n = at.length, at1 = (v) => { let j = 0; while (j < n - 2 && v > at[j + 1]) j++; const t = (v - at[j]) / (at[j + 1] - at[j]), a = pts[j], b = pts[j + 1]; if (v < at[0] || v > at[n - 1]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e = v < at[0] ? a : b, m = (v - (v < at[0] ? at[0] : at[n - 1])) * k; return [e[0] + (b[0] - a[0]) / l * m, e[1] + (b[1] - a[1]) / l * m]; } return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  let p, d; for (let j = 1; j < n - 1; j++) { const w = Math.min(round, (at[j] - at[j - 1]) * 0.49, (at[j + 1] - at[j]) * 0.49); if (Math.abs(y - at[j]) >= w) continue; const t = (y - at[j] + w) / (2 * w), a = at1(at[j] - w), b = pts[j], c = at1(at[j] + w), u = 1 - t; p = [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; d = [u * (b[0] - a[0]) + t * (c[0] - b[0]), u * (b[1] - a[1]) + t * (c[1] - b[1])]; break; }
  if (!p) { p = at1(y); const a = at1(y - 0.5), b = at1(y + 0.5); d = [b[0] - a[0], b[1] - a[1]]; }
  let l = Math.hypot(...d); if (l < 1e-4) { d = [0, 1]; l = 1; } let w = 1; if (S.wide) { const W = S.wide; if (y <= at[0]) w = W[0]; else if (y >= at[n - 1]) w = W[n - 1]; else for (let j = 0; j < n - 1; j++) if (y <= at[j + 1]) { w = lerp(W[j], W[j + 1], smooth(0, 1, (y - at[j]) / (at[j + 1] - at[j]))); break; } } return [p[0], p[1], d[0] / l, d[1] / l, w];
}
export const POINT = 5;   // чисел на вершину: место (2), место на картинке (2), затемнение
/** Полосы → вершины и треугольники. cells: { имя: { box, uv } }; unit — метров в единице рисунка. Возвращает новые концы массивов. */
export function skin(strips, cells, unit, V, I, v = 0, i = 0) {
  for (const S of strips) {
    const C = cells[S.cell]; if (!C) continue; const [x0, y0, x1, y1] = C.box, [u0, v0, u1, v1] = C.uv, base = v / POINT;
    for (let a = 0; a <= S.n; a++) { const t = a / S.n, [cx, cy, tx, ty, w] = spine(S, y0 + (y1 - y0) * t); for (let b = 0; b < 3; b++) { const X = (x0 + (x1 - x0) * b / 2) * S.k * w * S.flip; V[v++] = (cx + ty * X) * unit; V[v++] = (GROUND - (cy - tx * X)) * unit; V[v++] = u0 + (u1 - u0) * b / 2; V[v++] = v0 + (v1 - v0) * t; V[v++] = S.shade; } }
    for (let a = 0; a < S.n; a++) for (let b = 0; b < 2; b++) { const p = base + a * 3 + b; I[i++] = p; I[i++] = p + 1; I[i++] = p + 4; I[i++] = p; I[i++] = p + 4; I[i++] = p + 3; }
  }
  return [v, i];
}
