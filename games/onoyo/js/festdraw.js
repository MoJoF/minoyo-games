// Как выглядит праздник «Все смотрят вверх»: домик с данго, лавки, барабанная башня, сто фонарей, маски, светлячки и баран. Ставится в местах так же, как всё остальное в scenery.js.
// SUMMER — неподвижные вещи (solid — обо что спотыкаются, draw — как выглядят, light — чем светят), drawFest — находки. То, что движется в играх, рисует festlive.js.
// Из других файлов игры здесь только math.js: этот файл нужен и постройкам, и играм, и по кругу импорты бы сломались.
// Свечение от 1.1 до 1.4 — огонёк мигает: дробная часть решает, когда. Видеокарта считает это сама (gl.js).
import { TAU } from './math.js';

/** Где что стоит на лугу: столбики пяти рядов фонарей, барабан, домик и колышки в лавке Гомбэя. FULL — сколько роёв светлячков нужно ряду. Те же места знают игры. */
export const FULL = 3, ROWS = [[-4.6, 19], [4.6, 19], [-7, -10.6], [7.4, -13.4], [3.4, -2.6]], DRUM = [0, 3], STAND = [15, -3], PEGS = [-0.62, 0.02, 0.66];

const C = { wood: [0.46, 0.3, 0.18], dark: [0.22, 0.16, 0.13], pale: [0.72, 0.54, 0.34], paper: [0.96, 0.9, 0.74], red: [0.9, 0.2, 0.16], white: [0.97, 0.96, 0.92], rope: [0.74, 0.62, 0.38], glow: [1, 0.78, 0.4], stone: [0.46, 0.47, 0.52], iron: [0.3, 0.32, 0.38], leaf: [0.2, 0.5, 0.26], thatch: [0.62, 0.5, 0.28], gold: [1, 0.8, 0.34], skin: [0.95, 0.8, 0.7], pink: [1, 0.6, 0.7], ink: [0.12, 0.1, 0.12] };
/** Цвета шариков, соусов и бумажных фонарей. */
export const DOUGH = { p: [1, 0.58, 0.68], w: [0.98, 0.96, 0.9], g: [0.5, 0.82, 0.4] }, SAUCE = { soy: [0.62, 0.3, 0.1], bean: [0.42, 0.14, 0.2], coal: [1, 0.44, 0.14] };
const LAMP = { gold: [[1, 0.76, 0.34], [1, 0.62, 0.24]], red: [[1, 0.36, 0.22], [1, 0.52, 0.3]], blue: [[0.42, 0.7, 1], [0.62, 0.86, 1]] };
const tone = (c, k) => c.map((v) => Math.min(1, v * k)), blink = (i) => 1.1 + ((i * 7) % 10) * 0.03;
const turned = (put, x, z, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return (shape, dx, y, dz, sx, sy, sz, col, em = 0, r = 0, tilt = 0) => put(shape, x + dx * c + dz * s, y, z - dx * s + dz * c, sx, sy, sz, col, em, rot + r, tilt); };
const box = (x, z, w, d, low) => ({ x, z, hx: w / 2, hz: d / 2, low }), ring = (x, z, r, low) => ({ x, z, r, low });
/** Столбы, между которыми висят сто фонарей: пять рядов по двадцать. Первый столб ряда — тот, у которого кормят светлячков. */
export const GARLANDS = [[ROWS[0], [-9.6, 16], [-9.4, 9.2]], [ROWS[1], [10.4, 15.6], [12.2, 9.4]], [ROWS[2], [-9, -5.6], [-7.6, 0.4]], [ROWS[3], [13.4, -11.2], [20, -9.4]], [ROWS[4], [8.4, 0.4], [10.2, 6]]];
const HANG = 3.5, SAG = 0.62;
/** Где висит фонарь n (0–19) ряда i. */
export function lampAt(i, n) { const L = GARLANDS[i], k = n < 10 ? 0 : 1, q = ((n % 10) + 0.5) / 10, [a, b] = [L[k], L[k + 1]]; return [a[0] + (b[0] - a[0]) * q, HANG - Math.sin(q * Math.PI) * SAG, a[1] + (b[1] - a[1]) * q]; }

/** Полосатый полог: w — ширина вдоль местной x. */
const cloth = (p, w, y, z, d, a, b, tilt = 0) => { const n = Math.round(w / 0.6); for (let i = 0; i < n; i++) { p('box', (i + 0.5) / n * w - w / 2, y, z, w / n, 0.09, d, i % 2 ? a : b, 0.14); p('box', (i + 0.5) / n * w - w / 2, y - 0.2, z + d / 2, w / n - 0.04, 0.34, 0.05, i % 2 ? a : b, 0.18); } };
/** Бумажный фонарь. */
const paper = (p, x, y, z, k, c, on, i = 0) => { p('sph', x, y, z, 0.42 * k, 0.52 * k, 0.42 * k, on ? c : tone(c, 0.3), on ? (i % 4 ? 0.95 : blink(i)) : 0.08); for (const s of [-1, 1]) p('cyl', x, y + s * 0.26 * k, z, 0.2 * k, 0.06 * k, 0.2 * k, C.ink); };
/** Палочка данго: шарики снизу вверх. */
export function stick(put, x, y, z, balls, k = 1, top = '', rot = 0, tilt = 0) {
  const s = Math.sin(tilt), c = Math.cos(tilt), at = (h) => [x - s * h * Math.cos(rot), y + c * h, z + s * h * Math.sin(rot)]; const m = at(0.42 * k); put('cyl', ...m, 0.05 * k, 1.05 * k, 0.05 * k, C.pale, 0.2, rot, tilt);
  [...balls].forEach((b, i) => { const q = at((0.3 + i * 0.26) * k); put('sph', ...q, 0.32 * k, 0.29 * k, 0.32 * k, DOUGH[b] || DOUGH.w, 0.45); }); if (top) { const q = at(0.95 * k); put('sph', ...q, 0.3 * k, 0.14 * k, 0.3 * k, SAUCE[top], top === 'coal' ? 0.9 : 0.3); }
}
/** Маска: лиса, кошка, они, коза, Дзэнкити. p — местные координаты, лицо смотрит вдоль +z. */
export function maskOf(p, face, y, k = 1, em = 0.35) {
  const fox = face === 'fox', cat = face === 'cat', oni = face === 'oni', goat = face === 'goat', c = oni ? [0.92, 0.2, 0.16] : goat ? [0.95, 0.94, 0.9] : face === 'zen' ? [0.98, 0.72, 0.6] : cat ? [1, 0.86, 0.7] : C.white;
  p('sph', 0, y, 0, 0.5 * k, 0.6 * k, 0.2 * k, c, em); p('sph', 0, y - 0.1 * k, 0.1 * k, (fox ? 0.2 : 0.26) * k, 0.24 * k, (fox || goat ? 0.3 : 0.16) * k, c, em);
  for (const s of [-1, 1]) {
    p('sph', s * 0.12 * k, y + 0.06 * k, 0.1 * k, 0.12 * k, (face === 'zen' ? 0.03 : 0.07) * k, 0.06 * k, C.ink, 0, 0, s * (fox ? 0.5 : oni ? -0.5 : 0));
    if (fox || cat) { p('cone', s * 0.17 * k, y + 0.36 * k, 0, 0.18 * k, (fox ? 0.36 : 0.24) * k, 0.1 * k, c, em); p('cone', s * 0.17 * k, y + 0.34 * k, 0.04 * k, 0.09 * k, 0.2 * k, 0.06 * k, C.red, em); for (const j of [0, 1]) p('box', s * 0.19 * k, y - (0.06 + j * 0.07) * k, 0.1 * k, 0.16 * k, 0.025 * k, 0.03 * k, C.red, em, 0, s * (j ? 0.3 : 0)); }
    if (oni) { p('cone', s * 0.13 * k, y + 0.4 * k, 0.03 * k, 0.1 * k, 0.3 * k, 0.1 * k, C.gold, 0.6); p('cone', s * 0.08 * k, y - 0.19 * k, 0.16 * k, 0.05 * k, 0.12 * k, 0.05 * k, C.white, 0.6); p('box', s * 0.12 * k, y + 0.15 * k, 0.11 * k, 0.16 * k, 0.05 * k, 0.05 * k, C.ink, 0, 0, s * 0.4); }
    if (goat) { for (const j of [0, 1, 2]) p('cyl', s * (0.1 + j * 0.05) * k, y + (0.3 + j * 0.1) * k, -0.03 * k, (0.09 - j * 0.02) * k, 0.15 * k, (0.09 - j * 0.02) * k, [0.7, 0.58, 0.4], em, 0, -s * 0.4); p('box', s * 0.3 * k, y + 0.1 * k, 0, 0.2 * k, 0.08 * k, 0.06 * k, c, em, 0, -s * 0.3); }
  }
  if (goat) p('cone', 0, y - 0.38 * k, 0.08 * k, 0.12 * k, -0.24 * k, 0.08 * k, c, em); if (face === 'zen') { for (const s of [-1, 1]) p('box', s * 0.12 * k, y + 0.14 * k, 0.1 * k, 0.14 * k, 0.04 * k, 0.04 * k, C.white, em); p('box', 0, y - 0.16 * k, 0.17 * k, 0.18 * k, 0.04 * k, 0.03 * k, C.ink); p('box', 0, y + 0.32 * k, 0.02 * k, 0.4 * k, 0.12 * k, 0.16 * k, C.white, em); } else if (!goat) p('sph', 0, y - 0.05 * k, (fox ? 0.24 : 0.17) * k, 0.07 * k, 0.05 * k, 0.05 * k, C.ink);
}
/** Баран: облако шерсти и витые рога. chew — жуёт, sit — улёгся. */
export function ram(put, x, z, rot, step = 0, time = 0, chew = 0) {
  const p = turned(put, x, z, rot), w = [0.96, 0.93, 0.84], f = [0.3, 0.24, 0.22], horn = [0.84, 0.68, 0.4], y = 1.02, b = 0.02 * Math.sin(time * 1.9); p('sph', 0, y + b, -0.1, 1.26, 1.2, 1.7, w, 0.16);
  for (let i = 0; i < 16; i++) { const a = i * 2.4, h = 1 - (i + 0.5) / 8, r = Math.sqrt(Math.max(0, 1 - h * h)); p('sph', Math.cos(a) * r * 0.54, y + b + h * 0.5, -0.1 + Math.sin(a) * r * 0.74, 0.5, 0.46, 0.5, tone(w, 0.86 + (i % 3) * 0.1), 0.16); }
  const hy = y + 0.34 + (chew ? 0.04 * Math.sin(time * 12) - 0.3 : 0.02 * Math.sin(time * 1.3)), hz = 0.98; p('sph', 0, hy, hz, 0.46, 0.54, 0.6, f, 0.12); p('sph', 0, hy - 0.12, hz + 0.26, 0.32, 0.3, 0.3, tone(f, 1.5), 0.12); p('sph', 0, hy + 0.3, hz - 0.12, 0.56, 0.34, 0.44, w, 0.18);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) { const a = i * 0.68 - 0.5, r = 0.3 - i * 0.022; p('sph', s * (0.32 + i * 0.02), hy + 0.06 + Math.cos(a) * r, hz - 0.1 - Math.sin(a) * r, 0.24 - i * 0.018, 0.24 - i * 0.018, 0.24 - i * 0.018, tone(horn, i % 2 ? 0.8 : 1.1), 0.2); }
    p('sph', s * 0.17, hy + 0.05, hz + 0.24, 0.09, 0.1, 0.08, [1, 0.86, 0.4], 0.5); p('box', s * 0.17, hy + 0.05, hz + 0.29, 0.07, 0.025, 0.03, C.ink); p('sph', s * 0.06, hy - 0.08, hz + 0.41, 0.05, 0.05, 0.04, C.ink);
    for (const t of [-0.5, 0.38]) p('box', s * 0.32, 0.26, t + Math.sin(step + (s * t > 0 ? 0 : 3.14)) * 0.13, 0.19, 0.54, 0.19, f, 0.08);
  }
  p('sph', 0, y - 0.28, 0.76, 0.2, 0.2, 0.2, C.gold, 0.5);   // колокольчик
}

// ---------------------------------------------------------------- неподвижные вещи
/** Домик: каркас, крыша и вывеска; open — ставни подняты, внутри кухня. */
function house(put, lit, x, z, open) {
  const p = turned(put, x, z, 0), W = 9.4, B = -2.7, F = 1.35, wall = [0.7, 0.58, 0.4]; p('box', 0, 0.07, -0.6, W + 0.5, 0.14, 4.9, tone(C.wood, 0.8));
  for (const [X, Z] of [[-W / 2, B], [W / 2, B], [-W / 2, F], [W / 2, F]]) p('box', X, 1.7, Z, 0.28, 3.4, 0.28, C.dark); p('box', 0, 1.6, B, W, 3, 0.2, wall); for (const s of [-1, 1]) { p('box', s * W / 2, 1.6, -0.7, 0.2, 3, 3.8, wall); p('box', s * W / 2, 1.5, -0.7, 0.24, 0.16, 3.8, C.dark); }
  for (let i = 0; i < 7; i++) p('box', (i - 3) * 1.45, 1.6, B + 0.12, 0.1, 3, 0.06, C.dark);
  const run = 3.35, h = 1.7, a = Math.atan2(h, run), q = turned(put, x, z - 0.65, Math.PI / 2);   // крыша: конёк вдоль дома, солома слоями
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const k = (i + 0.5) / 4; q('box', s * run * k, 3.35 + h * (1 - k) + 0.04 * (i % 2), 0, Math.hypot(run, h) / 4 + 0.12, 0.34, W + 1.6 - i * 0.02, tone(C.thatch, 0.8 + (i % 2) * 0.22), 0.04, 0, -s * a * -1); }
  p('cyl', 0, 5.1, -0.65, 0.42, W + 1.8, 0.42, tone(C.thatch, 0.7), 0.04, 0, Math.PI / 2); for (const s of [-3.6, -1.2, 1.2, 3.6]) p('box', s, 5.16, -0.65, 0.16, 0.6, 0.7, C.dark);
  p('box', 0, 1, F, W - 0.2, 0.14, 0.86, C.pale, 0.06); p('box', 0, 0.5, F, W - 0.3, 0.9, 0.6, tone(C.wood, 0.9)); for (let i = 0; i < 9; i++) p('box', (i - 4) * 1.02, 0.5, F + 0.32, 0.86, 0.72, 0.05, i % 2 ? tone(C.red, 0.8) : C.paper, 0.1);
  if (!open) { for (let i = 0; i < 8; i++) p('box', (i - 3.5) * 1.15, 2.1, F - 0.1, 1.1, 2.1, 0.12, tone(C.wood, 0.7 + (i % 2) * 0.16)); p('box', 1.2, 2.2, F, 0.5, 0.66, 0.04, C.paper, 0.5, 0, 0.12); p('box', 1.2, 2.28, F + 0.03, 0.3, 0.05, 0.03, C.ink); p('box', 1.2, 2.14, F + 0.03, 0.24, 0.05, 0.03, C.ink); for (let i = 0; i < 6; i++) p('cone', -4 + i * 1.7, 0.3, F + 0.9, 0.1, 0.7, 0.1, C.leaf, 0.05, i, 0.2); return; }
  // открыт: шторка с тремя шариками, полки, котёл на очаге, миски
  for (let i = 0; i < 6; i++) { const X = (i - 2.5) * 1.5; p('box', X, 3.02, F + 0.16, 1.44, 0.72, 0.05, [0.16, 0.26, 0.46], 0.14); p('sph', X, 3.02, F + 0.2, 0.36, 0.36, 0.05, [DOUGH.p, DOUGH.w, DOUGH.g][i % 3], 0.5); }
  for (const y of [1.7, 2.4]) { p('box', 0, y, B + 0.34, W - 0.8, 0.08, 0.5, C.pale); for (let i = 0; i < 12; i++) { const c = [[0.4, 0.5, 0.62], C.paper, [0.7, 0.36, 0.24], [0.5, 0.62, 0.42]][(i * 3 + y * 10 | 0) % 4]; if ((i + (y > 2 ? 1 : 0)) % 4) p(i % 2 ? 'cyl' : 'tap', (i - 5.5) * 0.7, y + 0.2, B + 0.34, 0.34, 0.32, 0.34, c, 0.06); } }
  p('cyl', -0.8, 0.52, -1.5, 1.3, 0.9, 1.3, C.stone); for (let i = 0; i < 5; i++) p('sph', -0.8 + Math.sin(i * 1.26) * 0.3, 0.5, -0.92 + 0.05 * i, 0.2, 0.18, 0.16, [1, 0.5, 0.16], blink(i)); p('cyl', -0.8, 1.14, -1.5, 1.2, 0.5, 1.2, C.iron, 0.05); p('cyl', -0.8, 1.41, -1.5, 1.32, 0.08, 1.32, tone(C.iron, 1.5), 0.1);
  p('box', -2.4, 1.1, F, 1.3, 0.08, 0.7, C.white, 0.15); for (const [i, b] of ['p', 'w', 'g'].entries()) { p('tap', 0.3 + i * 0.52, 1.2, F, 0.46, -0.24, 0.46, [0.36, 0.46, 0.6], 0.08); for (let j = 0; j < 4; j++) p('sph', 0.3 + i * 0.52 + Math.sin(j * 1.6) * 0.1, 1.3 + (j > 2 ? 0.1 : 0), F + Math.cos(j * 1.6) * 0.1, 0.2, 0.18, 0.2, DOUGH[b], 0.4); }
  for (const [i, k] of ['soy', 'bean', 'coal'].entries()) { p('cyl', 2.1 + i * 0.52, 1.2, F, 0.36, 0.26, 0.36, C.dark); p('sph', 2.1 + i * 0.52, 1.33, F, 0.32, 0.12, 0.32, SAUCE[k], k === 'coal' ? blink(3) : 0.35); }
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) paper(p, s * (W / 2 + 0.36), 2.9 - i * 0.62, F + 0.4, 0.9, [1, 0.5, 0.36], true, i + 1); stick(put, x + 5.1, 3.4, z + F + 0.5, 'gwp', 2.1); p('cyl', 5.1, 1.7, F + 0.5, 0.1, 3.4, 0.1, C.wood);   // палочка-вывеска в рост человека
}
/** Лавка лицом к +x: полог, прилавок, фонарь. kind — mask, fish, ring. */
function booth(put, lit, x, z, kind) {
  const p = turned(put, x, z, Math.PI / 2), a = kind === 'mask' ? [0.8, 0.24, 0.22] : kind === 'fish' ? [0.2, 0.5, 0.74] : [0.9, 0.62, 0.18]; for (const [X, Z] of [[-1.95, -1.3], [1.95, -1.3], [-1.95, 1.3], [1.95, 1.3]]) p('cyl', X, 1.5, Z, 0.14, 3, 0.14, C.pale); cloth(p, 4.4, 3, 0, 3.4, a, C.white);
  p('box', 0, 1.6, -1.3, 3.8, 2.4, 0.08, tone(a, 0.55), 0.06); if (kind !== 'fish') { p('box', 0, 0.86, 1.1, 3.8, 0.1, 0.9, C.pale, 0.06); p('box', 0, 0.42, 1.1, 3.6, 0.8, 0.7, tone(a, 0.7), 0.08); } for (let i = 0; i < 4; i++) paper(p, (i - 1.5) * 1.2, 2.5, 1.62, 0.7, i % 2 ? [1, 0.84, 0.5] : [1, 0.5, 0.32], true, i + 2);
  if (kind === 'mask') for (let i = 0; i < 8; i++) { const m = turned(put, x - 1.18, z + (i % 4 - 1.5) * 0.9, Math.PI / 2); maskOf(m, ['fox', 'cat', 'zen', 'fox', 'goat', 'oni', 'cat', 'goat'][i], 1.35 + (i > 3 ? 0.78 : 0), 0.9, 0.25); }
  if (kind === 'fish') { for (let i = 0; i < 6; i++) { p('sph', (i - 2.5) * 0.62, 1.9 + (i % 2) * 0.24, -1.1, 0.36, 0.42, 0.36, [0.6, 0.84, 0.96], 0.3); p('sph', (i - 2.5) * 0.62, 1.86 + (i % 2) * 0.24, -1, 0.2, 0.1, 0.12, [1, 0.5, 0.16], 0.7); } p('box', 0, 0.3, 0.4, 3.4, 0.6, 0.1, tone(C.wood, 1.1)); for (let i = 0; i < 5; i++) { p('cyl', -1.5 + i * 0.12, 0.8, 0.5, 0.03, 0.6, 0.03, C.pale, 0, 0, 0.1 * i); p('cyl', -1.5 + i * 0.12 - 0.02 * i, 1.16, 0.5, 0.3, 0.03, 0.3, C.white, 0.4, 0, 1.4); } }
  if (kind === 'ring') for (let i = 0; i < 9; i++) { const c = [[0.9, 0.3, 0.3], [0.3, 0.6, 0.9], [0.98, 0.8, 0.3], [0.5, 0.8, 0.4]][i % 4], X = (i % 5 - 2) * 0.7 + (i > 4 ? 0.35 : 0), y = i > 4 ? 2.1 : 1.3; p('box', X, y - 0.24, -1.05, 0.6, 0.05, 0.36, C.pale); if (i % 3 === 0) { p('sph', X, y, -1.05, 0.34, 0.4, 0.3, c, 0.3); p('sph', X, y + 0.24, -1.05, 0.22, 0.22, 0.2, c, 0.3); } else if (i % 3 === 1) p('cone', X, y, -1.05, 0.34, 0.46, 0.34, c, 0.3); else p('box', X, y - 0.04, -1.05, 0.34, 0.34, 0.3, c, 0.3, 0.4); }
}
const SIGNS = {
  fox(p) { for (const s of [-1, 1]) p('cone', s * 0.5, 0.44, 0, 0.5, 0.9, 0.12, [1, 0.5, 0.16], 0.5, 0, s * -0.16); p('sph', 0, -0.02, 0, 1.5, 1.1, 0.2, [1, 0.5, 0.16], 0.5); p('sph', 0, -0.26, 0.08, 0.7, 0.56, 0.16, C.white, 0.6); for (const s of [-1, 1]) p('box', s * 0.34, 0.06, 0.12, 0.3, 0.07, 0.06, C.ink, 0, 0, s * 0.3); p('sph', 0, -0.24, 0.18, 0.16, 0.12, 0.08, C.ink); },
  moon(p) { p('sph', 0, 0, 0, 1.5, 1.5, 0.2, [1, 0.92, 0.6], 0.9); for (const [a, b, r] of [[-0.3, 0.24, 0.3], [0.26, -0.1, 0.4], [-0.16, -0.36, 0.22]]) p('sph', a, b, 0.09, r, r, 0.06, [0.94, 0.8, 0.44], 0.7); for (const s of [-1, 1]) p('box', s * 0.24, 0.02, 0.14, 0.22, 0.05, 0.04, C.ink); p('box', 0, -0.24, 0.14, 0.26, 0.05, 0.04, C.ink); },
  goat(p) { p('sph', 0, -0.06, 0, 0.9, 1.24, 0.2, C.white, 0.6); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) p('sph', s * (0.24 + i * 0.13), 0.5 + i * 0.12 - (i > 2 ? 0.1 : 0), 0, 0.24 - i * 0.03, 0.24, 0.12, [0.8, 0.64, 0.4], 0.4); p('box', s * 0.62, 0.16, 0, 0.46, 0.18, 0.08, C.white, 0.5, 0, -s * 0.3); p('box', s * 0.2, 0.1, 0.12, 0.2, 0.09, 0.05, C.ink); } p('cone', 0, -0.72, 0.05, 0.3, -0.5, 0.1, C.white, 0.5); p('box', 0, -0.36, 0.12, 0.3, 0.05, 0.05, C.ink, 0, 0, 0.1); },
};
export const SUMMER = {
  solid: {
    dangohouse: (x, z) => [box(x, z - 2.7, 9.6, 0.4), box(x - 4.7, z - 0.7, 0.4, 4), box(x + 4.7, z - 0.7, 0.4, 4), box(x, z + 1.4, 9.4, 0.9, true)], dangoshut: (x, z) => [box(x, z - 0.6, 9.8, 5)], yagura: (x, z) => [box(x, z, 4, 3.4)], podium: (x, z) => [box(x, z, 5.4, 2.6, true)],
    feststall: (x, z, kind) => [box(x + 1.15, z, 0.9, 3.8, true), ring(x - 1.3, z - 1.95, 0.16), ring(x - 1.3, z + 1.95, 0.16)], festbench: (x, z, rot) => [rot ? box(x, z, 0.7, 2.6, true) : box(x, z, 2.6, 0.7, true)], festflag: (x, z) => [ring(x, z, 0.14)], hydrangea: (x, z) => [ring(x, z, 0.75, true)],
    zentable: (x, z) => [box(x, z, 3, 1, true)], mortars: (x, z) => [box(x, z, 5.4, 1, true)], festlamps: (x, z, i) => GARLANDS[i].map(([a, b]) => ring(a, b, 0.14)), festgate: (x, z) => [ring(x - 3.4, z, 0.3), ring(x + 3.4, z, 0.3)], mats: () => [], crookstage: (x, z) => [box(x, z, 8.4, 3.4)],
    badlamps: (x, z, len) => [ring(x - len / 2, z, 0.16), ring(x + len / 2, z + 0.6, 0.16)],
  },
  /** Чем светят эти вещи: [x, y, z, цвет]. */
  light(k, x, z, a, b, c) {
    if (k === 'dangohouse') return [[x - 1.5, 2.2, z + 2.4, 1.7, 1, 0.5], [x + 3, 2.2, z + 2.4, 1.6, 0.9, 0.5]]; if (k === 'feststall') return [[x + 2, 2, z, 1.3, 0.78, 0.4]]; if (k === 'yagura') return [[x, 4.4, z + 2.4, 1.5, 0.8, 0.4]];
    if (k === 'festlamps' && b) { const q = LAMP[c] || LAMP.gold; return [5, 15].map((n) => { const [X, Y, Z] = lampAt(a, n); return [X, Y - 0.4, Z, q[0][0] * 1.7, q[0][1] * 1.7, q[0][2] * 1.7]; }); } return [];
  },
  draw: {
    dangohouse(put, lit, rnd, x, z) { house(put, lit, x, z, true); }, dangoshut(put, lit, rnd, x, z) { house(put, lit, x, z, false); },
    podium(put, lit, rnd, x, z) { for (let i = 0; i < 8; i++) put('box', x + (i - 3.5) * 0.68, 0.46 + (i === 5 ? -0.05 : 0), z, 0.62, 0.12, 2.6, tone(C.wood, 0.6 + ((i * 3) % 4) * 0.1), 0, 0, i === 5 ? 0.06 : 0); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('box', x + a * 2.5, 0.22, z + b * 1.1, 0.24, 0.44, 0.24, C.dark); for (let i = 0; i < 9; i++) put('sph', x - 2.4 + i * 0.6, 0.53, z - 0.9 + ((i * 7) % 5) * 0.42, 0.12, 0.03, 0.1, [0.9, 0.56, 0.62], 0.1); },
    /** Барабанная башня: четыре столба, помост, перила, полосатое полотно и фонари по углам крыши. */
    yagura(put, lit, rnd, x, z) {
      const p = turned(put, x, z, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) { p('box', a * 1.7, 2.9, b * 1.4, 0.24, 5.8, 0.24, C.wood); for (let i = 0; i < 5; i++) p('box', a * 1.7, 0.7 + i * 1.1, b * 1.4, 0.28, 0.5, 0.28, i % 2 ? C.white : C.red, 0.12); } p('box', 0, 2.5, 0, 4.2, 0.2, 3.6, C.pale, 0.05); p('box', 0, 0.5, 0, 3.6, 1, 3, tone(C.wood, 0.7));
      for (const b of [-1, 1]) { for (let i = 0; i < 7; i++) p('box', (i - 3) * 0.56, 1.9, b * 1.74, 0.56, 0.9, 0.05, i % 2 ? C.red : C.white, 0.16); p('box', 0, 3.3, b * 1.76, 4.2, 0.1, 0.1, C.red, 0.1); } for (const a of [-1, 1]) p('box', a * 2.06, 3.3, 0, 0.1, 0.1, 3.6, C.red, 0.1);
      const r = turned(put, x, z, Math.PI / 2); for (const s of [-1, 1]) r('box', s * 1.1, 6.2, 0, 2.6, 0.16, 5, tone(C.red, 0.75), 0.08, 0, -s * 0.5 * -1); r('box', 0, 6.85, 0, 0.3, 0.2, 5.3, C.gold, 0.4); p('sph', 0, 7.2, 0, 0.5, 0.5, 0.5, C.gold, 0.8);
      for (let i = 0; i < 6; i++) for (const b of [-1, 1]) paper(p, (i - 2.5) * 0.76, 5.2, b * 2, 0.95, i % 2 ? [1, 0.84, 0.5] : [1, 0.4, 0.26], true, i + (b > 0 ? 3 : 0)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p('box', s * 1.5, 2.8 + i * 0.6, 1.2, 0.5, 0.06, 0.06, C.pale);
    },
    feststall(put, lit, rnd, x, z, kind) { booth(put, lit, x, z, kind); },
    festbench(put, lit, rnd, x, z, rot) { const p = turned(put, x, z, rot ? Math.PI / 2 : 0); p('box', 0, 0.46, 0, 2.6, 0.1, 0.7, C.red, 0.14); p('box', 0, 0.36, 0.34, 2.6, 0.2, 0.04, tone(C.red, 0.8), 0.14); for (const s of [-1, 1]) p('box', s * 1.1, 0.2, 0, 0.12, 0.4, 0.6, C.wood); p('cyl', -0.6, 0.58, 0, 0.2, 0.16, 0.2, [0.5, 0.62, 0.52], 0.1); p('box', 0.4, 0.53, 0, 0.6, 0.04, 0.32, C.white, 0.2); stick(put, x + (rot ? 0 : 0.2), 0.6, z - (rot ? 0.2 : 0), 'pwg', 0.6, '', rot ? 1.57 : 0, 1.5); },
    festflag(put, lit, rnd, x, z) { const s = x < 0 ? 1 : -1, c = x < 0 ? [0.2, 0.46, 0.78] : [0.86, 0.26, 0.3]; put('cyl', x, 2.7, z, 0.1, 5.4, 0.1, C.pale); put('box', x + s * 0.45, 5.2, z, 1, 0.07, 0.07, C.pale); for (let i = 0; i < 6; i++) put('box', x + s * (0.46 + 0.05 * Math.sin(i * 1.3)), 4.8 - i * 0.66, z + 0.05 * Math.sin(i * 1.7), 0.84, 0.68, 0.05, i % 3 === 1 ? C.white : c, 0.22); put('sph', x + s * 0.46, 4.14, z + 0.06, 0.44, 0.44, 0.06, C.gold, 0.6); put('sph', x, 5.5, z, 0.24, 0.24, 0.24, C.gold, 0.6); },
    hydrangea(put, lit, rnd, x, z) { const T = [[0.42, 0.56, 1], [0.62, 0.46, 0.98], [0.86, 0.56, 0.94], [0.5, 0.78, 1]], c = Math.floor(rnd() * 4); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.72 * Math.sqrt(i / 7); put('sph', x + Math.cos(a) * r, 0.36, z + Math.sin(a) * r, 0.9, 0.62, 0.8, tone(C.leaf, 0.7 + rnd() * 0.5), 0.03); } for (let i = 0; i < 8; i++) { const a = i * 2.4 + 1, r = 0.8 * Math.sqrt((i + 0.4) / 8), y = 0.92 - r * 0.42; put('sph', x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.5, 0.42, 0.5, T[(c + (i % 3 ? 0 : 1)) % 4], 0.2); for (let j = 0; j < 3; j++) put('sph', x + Math.cos(a) * r + Math.sin(j * 2.1) * 0.15, y + 0.16, z + Math.sin(a) * r + Math.cos(j * 2.1) * 0.15, 0.14, 0.12, 0.14, tone(T[c], 1.4), 0.35); } },
    zentable(put, lit, rnd, x, z) {
      put('box', x, 0.86, z, 3, 0.12, 1, C.pale, 0.06); for (const s of [-1, 1]) put('box', x + s * 1.3, 0.42, z, 0.16, 0.84, 0.8, C.wood); for (const [i, c] of [[1, 0.76, 0.26], [0.36, 0.86, 0.44], [0.36, 0.56, 1]].entries()) { put('tap', x - 1.1 + i * 0.44, 1.02, z - 0.2, 0.36, -0.2, 0.36, C.dark); put('sph', x - 1.1 + i * 0.44, 1.1, z - 0.2, 0.3, 0.16, 0.3, c, 0.6); }
      for (let i = 0; i < 3; i++) { put('sph', x + 0.3 + i * 0.44, 1.1, z + 0.1, 0.36, 0.36, 0.36, [0.72, 0.58, 0.4], 0.1); put('box', x + 0.3 + i * 0.44, 1.1, z + 0.1, 0.38, 0.05, 0.38, C.red, 0.3); put('cyl', x + 0.3 + i * 0.44, 1.32, z + 0.1, 0.04, 0.16, 0.04, C.rope, 0.2); } put('box', x - 0.5, 0.94, z + 0.24, 0.7, 0.03, 0.4, C.white, 0.4, 0.2); put('box', x - 0.5, 0.97, z + 0.24, 0.3, 0.02, 0.05, C.ink, 0, 0.6);
      put('cyl', x + 1.9, 1.2, z + 0.4, 0.1, 2.4, 0.1, C.wood); paper(turned(put, x + 1.9, z + 0.4, 0), 0.2, 2.1, 0, 1, [1, 0.8, 0.46], true, 3);
    },
    mortars(put, lit, rnd, x, z) { put('box', x, 0.2, z, 5.6, 0.4, 1.1, C.wood); for (let i = 0; i < 7; i++) { const X = x + (i - 3) * 0.74, h = 1.1 + (i % 2) * 0.24; put('cyl', X, 0.4 + h / 2, z, 0.44, h, 0.44, [0.36, 0.34, 0.32], 0.05, 0, (i - 3) * -0.05); put('cyl', X - (i - 3) * -0.04 * h, 0.42 + h, z, 0.5, 0.1, 0.5, C.rope, 0.1); put('cyl', X, 0.44, z + 0.6, 0.05, 0.4, 0.05, C.rope, 0.3, 0, 0.6); } for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put('sph', x + s * (3.2 + (i % 2) * 0.4), 0.22 + (i > 1 ? 0.3 : 0), z + 0.1 + (i % 2) * 0.2, 0.7, 0.42, 0.5, [0.66, 0.6, 0.46]); },
    /** Ряд фонарей: i — какой, on — горит ли, tone — цвет. */
    festlamps(put, lit, rnd, x, z, i, on, hue) {
      const L = GARLANDS[i], c = LAMP[hue] || LAMP.gold; for (const [a, b] of L) { put('cyl', a, 1.85, b, 0.12, 3.7, 0.12, C.wood); put('sph', a, 3.76, b, 0.2, 0.2, 0.2, C.red, 0.3); }
      for (const k of [0, 1]) { const [a, b] = [L[k], L[k + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), rot = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), y = (q) => HANG + 0.3 - Math.sin(q * Math.PI) * SAG; for (let s = 0; s < 10; s++) { const q = (s + 0.5) / 10, dy = y((s + 1) / 10) - y(s / 10); put('box', a[0] + (b[0] - a[0]) * q, y(q), a[1] + (b[1] - a[1]) * q, len / 10 + 0.06, 0.04, 0.04, C.rope, 0.1, rot, Math.atan2(dy, len / 10)); } }
      for (let n = 0; n < 20; n++) paper(put, ...lampAt(i, n), 1.05, c[n % 2], on, n + i);
    },
    festgate(put, lit, rnd, x, z, sign) {
      for (const s of [-1, 1]) { put('cyl', x + s * 3.4, 2.1, z, 0.34, 4.2, 0.34, C.red, 0.06); put('cyl', x + s * 3.4, 0.2, z, 0.56, 0.4, 0.56, C.dark); put('box', x + s * 3.4, 4.3, z, 0.8, 0.2, 0.7, C.dark); } put('box', x, 3.9, z, 8.2, 0.3, 0.34, C.red, 0.06); put('box', x, 4.5, z, 9, 0.26, 0.7, tone(C.red, 0.7), 0.06); put('box', x, 4.72, z, 9.3, 0.14, 0.9, C.dark);
      if (!sign) { put('box', x + 0.1, 3.3, z + 0.1, 1.9, 0.9, 0.1, tone(C.wood, 0.9), 0.02, 0, 0.1); return; } const b = turned(put, x, z + 0.24, 0); put('cyl', x, 3.5, z + 0.14, 2.6, 0.14, 2.6, C.pale, 0.12, Math.PI / 2, Math.PI / 2); put('cyl', x, 3.5, z + 0.1, 2.9, 0.12, 2.9, C.gold, 0.4, Math.PI / 2, Math.PI / 2); SIGNS[sign]((k, X, y, Z, ...r) => b(k, X, 3.5 + y, Z, ...r)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) paper(put, x + s * (1.9 + i * 0.56), 3.4, z + 0.2, 0.86, [1, 0.6, 0.32], true, i + 1);
    },
    mats(put, lit, rnd, x, z) { const c = [[0.86, 0.3, 0.3], [0.3, 0.5, 0.8], [0.94, 0.74, 0.32]][Math.floor(rnd() * 3)]; put('box', x, 0.05, z, 3.6, 0.06, 2.4, [0.72, 0.68, 0.44], 0.08); for (let i = 0; i < 4; i++) put('box', x, 0.09, z - 0.9 + i * 0.6, 3.6, 0.02, 0.1, tone(c, 0.9), 0.14); for (const s of [-1, 1]) put('box', x + s * 1.2, 0.16, z + 0.3, 0.7, 0.16, 0.7, c, 0.16, s * 0.2); put('cyl', x, 0.2, z - 0.4, 0.8, 0.18, 0.8, C.wood); for (let i = 0; i < 3; i++) put('cyl', x + Math.sin(i * 2.1) * 0.24, 0.36, z - 0.4 + Math.cos(i * 2.1) * 0.24, 0.16, 0.14, 0.16, [0.5, 0.64, 0.56], 0.14); },
    /** Кривой помост шайки: подметённый, со стулом для почётного гостя. */
    crookstage(put, lit, rnd, x, z) { for (let i = 0; i < 11; i++) put('box', x + (i - 5) * 0.78, 0.6 + 0.07 * Math.sin(i * 1.9), z, 0.7, 0.14, 3.4, tone(C.wood, 0.7 + ((i * 5) % 4) * 0.1), 0, 0, 0.05 * Math.sin(i * 2.3)); for (const s of [-1, 1]) { put('box', x + s * 3.9, 2.1, z - 1.4, 0.24, 4.2, 0.24, C.wood, 0, 0, s * 0.08); put('box', x + s * 3.4, 0.26, z + 1.3, 0.3, 0.5, 0.3, C.dark); } put('box', x, 4.1, z - 1.4, 8.6, 0.2, 0.2, C.wood, 0, 0, 0.05); for (let i = 0; i < 9; i++) put('box', x + (i - 4) * 0.86, 2.9 + 0.05 * i - 0.2, z - 1.4, 0.84, 2.1 - (i % 3) * 0.3, 0.06, [[0.7, 0.3, 0.26], [0.86, 0.8, 0.6], [0.36, 0.46, 0.4]][i % 3], 0.08); put('box', x + 2.6, 1.1, z - 0.4, 0.7, 0.08, 0.6, C.pale); put('box', x + 2.6, 1.5, z - 0.7, 0.7, 0.8, 0.08, C.pale); for (const s of [-1, 1]) put('box', x + 2.6 + s * 0.28, 0.9, z - 0.4, 0.08, 0.5, 0.5, C.wood); put('box', x + 2.6, 1.18, z - 0.4, 0.6, 0.1, 0.5, C.red, 0.2); },
    /** Фонари, склеенные рисовой кашей: все разные и все кривые. */
    badlamps(put, lit, rnd, x, z, len) { put('cyl', x - len / 2, 1.5, z, 0.14, 3, 0.14, C.wood, 0, 0, 0.1); put('cyl', x + len / 2, 1.4, z + 0.6, 0.14, 2.8, 0.14, C.wood, 0, 0, -0.12); const n = Math.round(len / 1.2); for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, X = x + (q - 0.5) * len, y = 2.5 - Math.sin(q * 3.14) * 0.5 - q * 0.2, Z = z + q * 0.6, k = 0.7 + rnd() * 0.5; put('box', X, y + 0.36, Z, len / n, 0.04, 0.04, C.rope, 0.05, 0, -Math.cos(q * 3.14) * 0.3); put(i % 3 === 1 ? 'box' : 'sph', X, y, Z, 0.4 * k, 0.5 * k, 0.4 * k, tone(C.paper, 0.7 + rnd() * 0.3), 0.1, rnd(), (rnd() - 0.5) * 0.7); put('sph', X, y - 0.08, Z + 0.2 * k, 0.12, 0.18, 0.04, [1, 0.5, 0.2], 0.4); } },
  },
};

// ---------------------------------------------------------------- находки
/** Кольцо из верёвки: лежит ровно. */
export const hoop = (put, x, y, z, r, c, em = 0.3) => { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; put('box', x + Math.sin(a) * r, y, z + Math.cos(a) * r, r * 0.68, 0.06, 0.07, i % 2 ? c : C.white, em, a); } };
const FACES = ['fox', 'cat', 'oni', 'goat', 'zen'];
/** Находки и приметы праздника. glint — мерцание, up — покачивание, как у остальных. */
export function drawFest(put, m, time, on, who, up, glint) {
  const { x, z } = m;
  switch (m.look) {
    case 'festcart': {   // тележка Нацу: ящики, свёртки, фонарик на палке и флажки
      const p = turned(put, x, z, 0.2); p('box', 0, 0.74, 0, 1.5, 0.14, 2.3, C.pale, 0.06); for (const s of [-1, 1]) { p('box', s * 0.72, 0.98, 0, 0.08, 0.4, 2.3, [1, 0.62, 0.24], 0.16); p('box', s * 0.5, 0.74, 1.75, 0.09, 0.09, 1.4, C.wood); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; p('box', s * 0.86, 0.56 + Math.sin(a) * 0.5, -0.2 + Math.cos(a) * 0.5, 0.1, 0.16, 0.34, C.dark, 0, 0, 0); } }
      p('box', -0.3, 1.1, -0.6, 0.7, 0.6, 0.7, C.wood); p('box', -0.3, 1.42, -0.6, 0.74, 0.06, 0.74, C.red, 0.2); p('sph', 0.36, 1.06, -0.5, 0.6, 0.54, 0.6, [0.36, 0.6, 0.8], 0.14); p('cyl', 0.1, 1.02, 0.4, 0.4, 1.2, 0.4, C.paper, 0.2, Math.PI / 2, Math.PI / 2); p('cyl', 0.62, 1.9, -1, 0.07, 2.4, 0.07, C.wood); p('box', 0.86, 3.06, -1, 0.56, 0.05, 0.05, C.wood); paper(p, 1.1, 2.7 + up * 0.4, -1, 1, [1, 0.66, 0.3], true, 1); for (let i = 0; i < 5; i++) p('cone', -0.7 + i * 0.32, 1.7 - Math.sin(i / 4 * 3.14) * 0.14, -1.05, 0.2, -0.26, 0.04, [C.red, C.white, C.gold, [0.4, 0.7, 1], C.pink][i], 0.4); break;
    }
    case 'pole': put('cyl', x, 1.9, z, 0.22, 3.8, 0.22, tone(C.wood, 0.9), 0, 0, 0.07); for (let i = 0; i < 9; i++) put('box', x - 0.06 + 0.02 * i, 0.8 + i * 0.22, z + 0.11, 0.18, 0.04, 0.03, C.paper, 0.2 + glint * 0.3); put('box', x + 0.1, 3.4, z, 0.5, 0.05, 0.05, C.rope); put('sph', x + 0.34, 3.08, z, 0.34, 0.4, 0.34, [0.5, 0.42, 0.34], 0.06, 0, 0.3); break;
    case 'lard': put('cyl', x, 0.3, z, 1.1, 0.6, 1.1, C.wood); put('box', x, 0.9, z, 0.9, 0.62, 0.6, [1, 0.9, 0.86], 0.2, 0.3); put('box', x, 1.14, z, 0.92, 0.1, 0.62, [0.86, 0.5, 0.4], 0.2, 0.3); put('box', x, 0.9, z, 0.94, 0.12, 0.64, [0.98, 0.7, 0.66], 0.2, 0.3); put('box', x, 0.92, z, 0.14, 0.68, 0.66, C.red, 0.4, 0.3); for (const s of [-1, 1]) put('sph', x + s * 0.14, 1.3, z, 0.26, 0.16, 0.12, C.red, 0.5, 0.3, s * 0.5); break;   // «сало, большое», с бантом
    case 'bigdrum': bigDrum(put, x, z, m.flash || 0); break;
    case 'rowpost': { const n = m.fill || 0; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + time * 0.4; put('sph', x + Math.sin(a) * 0.9, 0.12 + 0.05 * Math.sin(time * 3 + i), z + Math.cos(a) * 0.9, 0.13, 0.13, 0.13, C.gold, 0.8); } for (let i = 0; i < 3; i++) put('sph', x, 1.1 + i * 0.5, z + 0.12, 0.26, 0.3, 0.2, i < n ? C.glow : [0.3, 0.3, 0.34], i < n ? 1 : 0.15); break; }   // три огонька на столбике: сколько роёв уже принесли
    case 'maskrack': { const p = turned(put, x, z, Math.PI / 2); for (const s of [-1, 1]) p('cyl', s * 1.5, 1, 0, 0.08, 2, 0.08, C.wood); p('box', 0, 1.96, 0, 3.2, 0.09, 0.09, C.wood); FACES.forEach((k, i) => { if (m.has && !m.has.includes(k)) { p('cyl', (i - 2) * 0.6, 1.74, 0, 0.04, 0.3, 0.04, C.rope); return; } const q = turned(put, x, z - (i - 2) * 0.6, Math.PI / 2 + 0.06 * Math.sin(time + i)); maskOf(q, k, 1.5, 0.92, 0.4); }); break; }
    case 'fishtub': put('cyl', x, 0.34, z, 1.9, 0.68, 1.9, C.pale); for (const y of [0.16, 0.54]) put('cyl', x, y, z, 1.96, 0.08, 1.96, C.iron); put('cyl', x, 0.66, z, 1.7, 0.06, 1.7, [0.3, 0.6, 0.76], 0.3); for (let i = 0; i < 6; i++) { const a = time * (0.3 + i * 0.05) * (i % 2 ? 1 : -1) + i * 1.05, r = 0.3 + (i % 3) * 0.16, c = i ? [0.62, 0.66, 0.72] : [1, 0.62, 0.14]; put('sph', x + Math.sin(a) * r, 0.71, z + Math.cos(a) * r, 0.12, 0.06, 0.28, c, i ? 0.2 : 0.9, a + (i % 2 ? 1.57 : -1.57)); } break;
    case 'pegs': { put('box', x - 1.2, 1, z, 0.5, 0.1, 2.6, C.wood); PEGS.forEach((q, i) => { const Z = z - q * 1.5, w = i === 1 ? 0.22 : 0.12; put('cyl', x - 1.2, 1.3, Z, w, 0.6, w, i === 1 ? C.gold : C.white, 0.3); put('sph', x - 1.2, 1.62, Z, w * 1.5, w * 1.5, w * 1.5, C.red, 0.4); }); (m.on || []).forEach((k, i) => hoop(put, x - 1.2, 1.1 + i * 0.09, z - PEGS[k] * 1.5, 0.2, C.red, 0.5)); break; }
    case 'ringpile': for (let i = 0; i < 6; i++) hoop(put, x + 0.05 * Math.sin(i * 2), 0.1 + i * 0.08, z + 0.05 * Math.cos(i * 3), 0.34, [C.red, [0.3, 0.6, 0.9], C.gold][i % 3], 0.3 + glint * 0.4); break;
    case 'thickpeg': put('cyl', x, 0.4, z, 0.26, 0.8, 0.26, C.gold, 0.3 + glint * 0.4, 0, 0.2); put('sph', x - 0.09, 0.84, z, 0.36, 0.34, 0.36, C.red, 0.4); break;
    case 'prize': put('cyl', x, 0.4, z, 0.8, 0.8, 0.8, C.red, 0.14); put('box', x, 1.24, z, 0.1, 0.8, 0.1, C.pale, 0.2, 0, 0.3); put('cyl', x - 0.12, 1.6, z, 0.3, 0.66, 0.3, [0.76, 0.56, 0.34], 0.2 + glint * 0.4, 0, 1.4); put('box', x + 0.1, 0.96, z, 0.3, 0.1, 0.12, C.gold, 0.7); break;
    case 'wishes': {   // бамбук с записками: на каждой чьё-то желание
      for (let i = 0; i < 4; i++) { const a = i * 1.7, h = 4.4 - i * 0.6; put('cyl', x + Math.sin(a) * 0.2, h / 2, z + Math.cos(a) * 0.2, 0.13, h, 0.13, [0.34, 0.6, 0.28], 0.05, 0, 0.05 * (i - 1.5)); } for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.4 + (i % 4) * 0.22; put('sph', x + Math.sin(a) * r, 2.4 + i * 0.17, z + Math.cos(a) * r, 0.9, 0.16, 0.34, tone(C.leaf, 1.1 + (i % 3) * 0.2), 0.06, a, 0.3); }
      for (let i = 0; i < 13; i++) { const a = i * 2.39 + 0.4, r = 0.62 + (i % 3) * 0.2; put('box', x + Math.sin(a) * r, 1.5 + (i * 5 % 9) * 0.22 + 0.03 * Math.sin(time * 1.8 + i), z + Math.cos(a) * r, 0.16, 0.5, 0.03, [C.red, C.white, C.gold, [0.46, 0.74, 1], [0.6, 0.9, 0.5], C.pink][i % 6], 0.45, a + 0.3 * Math.sin(time * 0.9 + i * 2)); } break;
    }
    case 'fuse': for (let i = 0; i < 9; i++) put('cyl', x + 0.16 * Math.sin(i * 1.4), 0.05, z - i * 0.2, 0.06, 0.24, 0.06, C.rope, 0.25, Math.PI / 2, Math.PI / 2 + 0.3 * Math.sin(i)); put('cyl', x, 0.5, z + 0.2, 0.08, 1, 0.08, C.wood); put('sph', x, 1.06, z + 0.2, 0.2, 0.26, 0.2, C.glow, blink(2)); break;
    case 'festmask': { put('cyl', x, 0.04, z, 1, 0.05, 1, C.gold, 0.2 + glint * 0.3); maskOf(turned(put, x, z, who ? Math.atan2(who.rx - x, who.rz - z) : 0), m.face, 0.9 + up, 1.1, 0.5 + glint * 0.2); break; }
    case 'listscrap': put('box', x, 0.7 + up, z, 0.6, 0.44, 0.03, C.paper, 0.7 + glint * 0.3, time * 0.7, 0.12); for (const i of [-1, 0, 1]) put('box', x, 0.7 + up + i * 0.12, z, 0.4, 0.04, 0.05, C.ink, 0.1, time * 0.7, 0.12); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put('sph', x + (i - 1.5) * 0.7 + s * 0.09, 0.03, z + 0.7 + s * 0.06, 0.13, 0.03, 0.2, [0.2, 0.15, 0.12]); break;
    case 'cushion': put('sph', x, 0.2, z, 1, 0.34, 1, [0.62, 0.36, 0.62], 0.16 + (m.r > 0 ? glint * 0.3 : 0)); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put('sph', x + a * 0.4, 0.2, z + b * 0.4, 0.2, 0.14, 0.2, C.gold, 0.4); put('sph', x, 0.36, z, 0.14, 0.08, 0.14, C.gold, 0.4); break;
    case 'haulcart': { const p = turned(put, x, z, 0.7); p('box', 0, 0.8, 0, 1.4, 0.16, 2.4, C.wood); for (const s of [-1, 1]) { p('box', s * 0.7, 1, 0, 0.08, 0.4, 2.4, tone(C.wood, 0.8)); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; p('box', s * 0.84, 0.55 + Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0.1, 0.16, 0.34, C.dark); } } for (let i = 0; i < 5; i++) p('sph', (i % 2 - 0.5) * 0.62, 1.2 + (i > 3 ? 0.4 : 0), (i % 4 > 1 ? 0.5 : -0.5) * (i > 3 ? 0 : 1), 0.7, 0.6, 0.86, C.white, 0.2); for (let i = 0; i < 4; i++) p('cyl', 0.3 - i * 0.18, 1.7 + i * 0.04, 0.2, 0.11, 2.6, 0.11, [0.4, 0.66, 0.34], 0.1, Math.PI / 2, Math.PI / 2); p('box', 0, 1.22, 1.2, 0.8, 0.4, 0.04, C.red, 0.4); break; }
    case 'copper': put('sph', x, 0.2, z, 1.7, 0.7, 1.7, [0.36, 0.66, 0.52], 0.15 + glint * 0.3); put('cyl', x, 0.48, z, 1.76, 0.1, 1.76, [0.5, 0.86, 0.66], 0.2 + glint * 0.4); put('cyl', x, 0.5, z, 1.5, 0.1, 1.5, [0.14, 0.24, 0.2]); for (let i = 0; i < 6; i++) put('sph', x + Math.sin(i * 1.1) * 0.86, 0.4, z + Math.cos(i * 1.1) * 0.86, 0.2, 0.16, 0.2, [0.6, 1, 0.76], 0.4 + glint * 0.4); break;
    case 'sulphur': for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.7 * Math.sqrt(i / 9); put('cone', x + Math.sin(a) * r, 0.24, z + Math.cos(a) * r, 0.4, 0.5 + (i % 3) * 0.2, 0.4, [1, 0.92, 0.26], 0.4 + glint * 0.4, a, 0.2); } for (let i = 0; i < 4; i++) { const q = (time * 0.2 + i / 4) % 1; put('sph', x + Math.sin(i * 2 + time * 0.4) * 0.4, 0.5 + q * 1.8, z, 0.5 * (1 - q) + 0.1, 0.4 * (1 - q) + 0.1, 0.4, [0.9, 0.94, 0.86], 0.3 * (1 - q)); } break;
    case 'poster': put('box', x, 1.3, z, 0.12, 2.6, 0.12, C.wood, 0, 0, 0.06); put('box', x, 1.9, z + 0.1, 1.3, 1.1, 0.06, C.paper, 0.3 + glint * 0.3, 0, 0.09); put('sph', x - 0.26, 2, z + 0.15, 0.3, 0.36, 0.05, [1, 0.5, 0.2], 0.5); put('sph', x + 0.3, 1.86, z + 0.15, 0.36, 0.3, 0.05, [0.8, 0.3, 0.3], 0.4); for (let i = 0; i < 2; i++) put('box', x, 1.6 - i * 0.12, z + 0.14, 0.9 - i * 0.3, 0.05, 0.03, C.ink, 0, 0, 0.09); break;
    default: return false;
  }
  return true;
}
/** Большой барабан на козлах: бьют с севера, кожа дрожит от удара. */
function bigDrum(put, x, z, flash) {
  const p = turned(put, x, z, Math.PI / 2), y = 1.42; p('cyl', 0, y, 0, 1.76, 1.3, 1.76, [0.56, 0.2, 0.12], 0.08, 0, Math.PI / 2); for (const s of [-1, 1]) { p('cyl', s * 0.68, y, 0, 1.72 + flash * 0.4, 0.08, 1.72 + flash * 0.4, [0.98, 0.92, 0.76], 0.25 + flash * 3, 0, Math.PI / 2); p('cyl', s * 0.62, y, 0, 1.86, 0.1, 1.86, C.dark, 0, 0, Math.PI / 2); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; p('sph', s * 0.56, y + Math.sin(a) * 0.9, Math.cos(a) * 0.9, 0.12, 0.12, 0.12, C.gold, 0.6); } p('box', s * 0.5, 0.36, 0, 0.16, 0.74, 1.7, C.wood); p('box', s * 0.5, 0.7, 0.62, 0.18, 0.9, 0.18, C.wood, 0, 0, 0); p('box', s * 0.5, 0.7, -0.62, 0.18, 0.9, 0.18, C.wood); }
  for (let i = 0; i < 3; i++) { const a = i * 2.09 + 0.5; p('sph', -0.72, y + Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.05, 0.36, 0.36, C.red, 0.3); }   // три завитка на южной коже
  if (flash > 0) hoop(put, x, 0.1, z, 1.2 + (0.2 - flash) * 14, C.gold, 1);
}
