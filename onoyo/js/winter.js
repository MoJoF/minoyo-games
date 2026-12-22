// Зимние вещи: ёлки с гирляндами, подарки, снеговики, снежные домики, сани. Ставятся в местах так же, как всё остальное в scenery.js.
// Свечение от 1.1 до 1.4 — лампочка мигает: дробная часть решает, когда. Видеокарта считает это сама (gl.js).
import { TAU } from './math.js';

const C = { green: [0.1, 0.34, 0.19], bark: [0.3, 0.2, 0.16], wood: [0.4, 0.25, 0.16], dark: [0.2, 0.15, 0.13], snow: [0.72, 0.79, 0.94], shade: [0.46, 0.54, 0.72], red: [0.92, 0.16, 0.14], gold: [1, 0.8, 0.34], white: [0.95, 0.95, 1], blue: [0.24, 0.46, 0.95], leaf: [0.2, 0.62, 0.3], plum: [0.72, 0.3, 0.72], orange: [1, 0.52, 0.16], paper: [0.95, 0.86, 0.66], rope: [0.74, 0.62, 0.38], glow: [1, 0.78, 0.4], stone: [0.46, 0.47, 0.52], iron: [0.26, 0.24, 0.26] };
/** Цвета лампочек и обёрток. */
export const HUES = [C.red, C.gold, C.blue, [0.3, 0.9, 0.42], C.white, C.orange], WRAPS = [[C.red, C.gold], [C.blue, C.white], [C.leaf, C.red], [C.white, C.red], [C.plum, C.gold], [C.gold, C.blue]];
const tone = (c, k) => c.map((v) => Math.min(1, v * k)), blink = (i) => 1.1 + ((i * 7) % 10) * 0.03;
const turned = (put, x, z, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return (shape, dx, y, dz, sx, sy, sz, col, em = 0, r = 0, tilt = 0) => put(shape, x + dx * c + dz * s, y, z - dx * s + dz * c, sx, sy, sz, col, em, rot + r, tilt); };
const ring = (x, z, r, low) => ({ x, z, r, low });

/** Подарок в обёртке с лентой и бантом. k — размер, i — какая обёртка. */
export function gift(put, x, y, z, k, i, rot = 0, em = 0.1) {
  const [a, b] = WRAPS[i % WRAPS.length], p = turned(put, x, z, rot), h = k * (0.7 + (i % 3) * 0.2); p('box', 0, y + h / 2, 0, k, h, k, a, em); p('box', 0, y + h / 2, 0, k * 1.04, h * 1.03, k * 0.2, b, em + 0.14); p('box', 0, y + h / 2, 0, k * 0.2, h * 1.03, k * 1.04, b, em + 0.14); for (const s of [-1, 1]) p('sph', s * k * 0.17, y + h + k * 0.08, 0, k * 0.34, k * 0.2, k * 0.2, b, em + 0.2, 0, s * 0.5);
}
/** Связка лампочек между точками: провис sag. */
function string(put, ax, ay, az, bx, by, bz, sag, gap = 0.62, seed = 0) { const n = Math.max(3, Math.round(Math.hypot(bx - ax, bz - az) / gap)); for (let i = 0; i <= n; i++) { const k = i / n; put('sph', ax + (bx - ax) * k, ay + (by - ay) * k - Math.sin(k * Math.PI) * sag, az + (bz - az) * k, 0.19, 0.22, 0.19, HUES[(i + seed) % 5], blink(i + seed)); } }

export const WINTER = {
  solid: {
    spruce: (x, z) => [ring(x, z, 0.6)], fir: (x, z, h = 4.6) => [ring(x, z, h > 6 ? 1.5 : 0.7)], gifts: (x, z, n = 3) => [ring(x, z, n > 4 ? 0.9 : 0.55, true)], snowman: (x, z) => [ring(x, z, 0.6)], kadomatsu: (x, z) => [ring(x, z, 0.3, true)], kamakura: (x, z) => [ring(x, z, 1.5)], bank: (x, z, len, rot) => [{ x, z, hx: rot ? 0.5 : len / 2, hz: rot ? len / 2 : 0.5, low: true }],
    lights: (x, z, len, rot) => (rot ? [ring(x, z - len / 2, 0.2), ring(x, z + len / 2, 0.2)] : [ring(x - len / 2, z, 0.2), ring(x + len / 2, z, 0.2)]), icelamp: (x, z) => [ring(x, z, 0.35, true)], sleigh: (x, z) => [ring(x, z, 1.1, true)], block: (x, z) => [ring(x, z, 0.7, true)], rampart: (x, z, len, rot) => [{ x, z, hx: rot ? 0.34 : len / 2, hz: rot ? len / 2 : 0.34 }], snowballs: (x, z) => [ring(x, z, 0.5, true)], flag: (x, z) => [ring(x, z, 0.12, true)], bigbell: (x, z) => [ring(x - 1.9, z, 0.35), ring(x + 1.9, z, 0.35)], barrel: (x, z) => [ring(x, z, 0.75)],
  },
  draw: {
    /** Ёлка высотой h: гирлянда спиралью, шары, звезда. plain — лесная, без украшений. */
    fir(put, lit, rnd, x, z, h = 4.6, plain = 0) {
      const n = Math.round(h * 0.85) + 1, R = h * 0.31, turn = rnd() * TAU; put('cyl', x, h * 0.1, z, 0.16 + h * 0.045, h * 0.24, 0.16 + h * 0.045, C.bark);
      for (let i = 0; i < n; i++) { const k = i / n, r = R * (1 - k * 0.86); put('cone', x, h * (0.2 + 0.74 * k) + h / n * 0.42, z, r * 2, h / n * 1.65, r * 2, tone(C.green, 0.82 + (i % 2) * 0.3 + rnd() * 0.15), 0, turn + i); } if (plain) return;
      const m = Math.round(h * 9.5), turns = h * 0.8; for (let i = 0; i < m; i++) { const k = i / m, a = turn + k * turns * TAU, r = R * (1 - k * 0.92) + 0.06, s = 0.17 + h * 0.008; put('sph', x + Math.sin(a) * r, h * (0.2 + 0.77 * k), z + Math.cos(a) * r, s, s, s, HUES[i % 5], blink(i)); }
      for (let i = 0; i < h * 2.4; i++) { const k = ((i * 0.618) % 1) * 0.8, a = turn + i * 2.4 + 0.6, r = R * (1 - k * 0.9) + 0.02; put('sph', x + Math.sin(a) * r, h * (0.19 + 0.76 * k), z + Math.cos(a) * r, 0.3, 0.32, 0.3, [C.red, C.gold, C.plum][i % 3], 0.42); }
      const s = 0.3 + h * 0.07; for (let i = 0; i < 3; i++) put('box', x, h * 1.02, z, s, s * 0.3, s * 0.3, C.gold, 1, 0, i * TAU / 6 + 0.52); put('sph', x, h * 1.02, z, s * 0.5, s * 0.5, s * 0.5, [1, 0.95, 0.7], 1);
    },
    /** Лесная ель. */
    spruce(put, lit, rnd, x, z, h = 4.4 + rnd() * 3.6) { WINTER.draw.fir(put, lit, rnd, x, z, h, 1); },
    /** Горка подарков: n штук. */
    gifts(put, lit, rnd, x, z, n = 3) { const from = Math.floor(rnd() * 6); for (let i = 0; i < n; i++) { const a = i * 2.4 + rnd(), r = n === 1 ? 0 : 0.2 + 0.24 * Math.sqrt(i) * 1.2, up = i > 3; gift(put, x + Math.sin(a) * r * (up ? 0.5 : 1), up ? 0.44 : 0, z + Math.cos(a) * r * (up ? 0.5 : 1), 0.42 + rnd() * 0.2, from + i, rnd() * 1.6); } },
    snowman(put, lit, rnd, x, z, rot = 0) {
      const p = turned(put, x, z, rot), w = [0.8, 0.86, 1]; p('sph', 0, 0.42, 0, 1.15, 1, 1.15, w, 0.1); p('sph', 0, 1.12, 0, 0.84, 0.78, 0.84, w, 0.12); p('sph', 0, 1.68, 0, 0.58, 0.56, 0.58, w, 0.14); for (const s of [-1, 1]) { p('sph', s * 0.12, 1.76, 0.25, 0.09, 0.09, 0.09, C.dark); p('cyl', s * 0.62, 1.3, 0, 0.06, 0.8, 0.06, C.bark, 0, 0, s * -0.9); }
      p('cone', 0, 1.66, 0.42, 0.13, 0.13, 0.42, C.orange, 0.4); p('cyl', 0, 1.44, 0, 0.66, 0.16, 0.66, C.red, 0.25); p('box', 0.2, 1.24, 0.3, 0.16, 0.42, 0.07, C.red, 0.25); for (let i = 0; i < 3; i++) p('sph', 0, 0.9 + i * 0.2, 0.4 - i * 0.02, 0.09, 0.09, 0.09, C.dark); p('cyl', 0, 1.98, 0, 0.5, 0.24, 0.5, C.wood, 0.05, 0, 0.12); p('cyl', 0.03, 2.12, 0, 0.3, 0.22, 0.3, C.wood, 0.05, 0, 0.12);
    },
    /** Новогодняя ветка у двери: три ствола бамбука, сосна, белый жгут. */
    kadomatsu(put, lit, rnd, x, z) { put('cyl', x, 0.26, z, 0.56, 0.52, 0.56, C.rope); for (let i = 0; i < 3; i++) put('cyl', x + (i - 1) * 0.13, 0.78 + (i === 1 ? 0.2 : 0), z, 0.14, 0.9 + (i === 1 ? 0.3 : 0), 0.14, [0.36, 0.66, 0.3], 0.1); for (let i = 0; i < 6; i++) put('cone', x + Math.sin(i) * 0.24, 0.66, z + Math.cos(i) * 0.24, 0.14, 0.5, 0.14, C.green, 0, i, 0.7); put('sph', x, 0.6, z + 0.28, 0.16, 0.16, 0.16, C.red, 0.5); },
    /** Снежный домик со свечой внутри. */
    kamakura(put, lit, rnd, x, z, rot = 0) { const p = turned(put, x, z, rot); p('sph', 0, 0.4, 0, 3.1, 3.2, 3, C.snow, 0.04); p('sph', 0, 0.62, 1.12, 1.24, 1.5, 0.9, [1, 0.66, 0.3], 0.9); p('sph', 0, 0.6, 1.3, 0.84, 1.1, 0.7, [1, 0.86, 0.5], 1); for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.7; p('sph', Math.sin(a) * 0.8, 0.62 + Math.cos(a) * 0.86, 1.3, 0.4, 0.38, 0.4, C.white, 0.05); } },
    /** Снежный вал вдоль улицы. */
    bank(put, lit, rnd, x, z, len, rot) { const p = turned(put, x, z, rot ? Math.PI / 2 : 0), n = Math.max(2, Math.round(len / 1.1)); for (let i = 0; i < n; i++) p('sph', ((i + 0.5) / n - 0.5) * len, 0.1, (rnd() - 0.5) * 0.2, 1.9, 0.9 + rnd() * 0.5, 1.2 + rnd() * 0.3, tone(C.snow, 0.82 + rnd() * 0.2), 0.02, rnd()); },
    /** Снежная стенка для игры в снежки: два ряда брусков, за ней можно спрятаться. */
    rampart(put, lit, rnd, x, z, len, rot) { const p = turned(put, x, z, rot ? Math.PI / 2 : 0), n = Math.round(len / 0.76); for (let k = 0; k < 2; k++) for (let i = 0; i < n - k; i++) p('box', (i - (n - k - 1) / 2) * 0.76, 0.28 + k * 0.52, 0, 0.72, 0.5, 0.62 - k * 0.1, tone(C.snow, 0.9 + rnd() * 0.24), 0.04, (rnd() - 0.5) * 0.08); for (const s of [-1, 1]) p('sph', s * (len / 2 - 0.2), 0.86, 0, 0.44, 0.4, 0.44, C.snow, 0.06); },
    /** Горка готовых снежков. */
    snowballs(put, lit, rnd, x, z) { for (const [n, y, r] of [[6, 0.16, 0.36], [3, 0.42, 0.18], [1, 0.66, 0]]) for (let i = 0; i < n; i++) put('sph', x + Math.sin(i / n * TAU) * r, y, z + Math.cos(i / n * TAU) * r, 0.34, 0.34, 0.34, [0.86, 0.92, 1], 0.12); },
    /** Флажок на палке: край поля. */
    flag(put, lit, rnd, x, z, i = 0) { put('cyl', x, 0.9, z, 0.08, 1.8, 0.08, C.wood); for (let k = 0; k < 3; k++) put('box', x + 0.16 + k * 0.2, 1.6 - k * 0.03, z, 0.2, 0.44 - k * 0.12, 0.05, i ? C.blue : C.red, 0.35); },
    /** Лампочки на двух столбах через улицу. */
    lights(put, lit, rnd, x, z, len, rot) { const [a, b] = rot ? [0, len / 2] : [len / 2, 0], from = Math.floor(rnd() * 5); for (const s of [-1, 1]) { put('cyl', x + a * s, 1.8, z + b * s, 0.14, 3.6, 0.14, C.wood); put('sph', x + a * s, 3.66, z + b * s, 0.3, 0.24, 0.3, C.snow, 0.05); } string(put, x - a, 3.5, z - b, x + a, 3.5, z + b, 0.55, 0.55, from); },
    /** Ледяной фонарик со свечой. */
    icelamp(put, lit, rnd, x, z) { put('cyl', x, 0.26, z, 0.52, 0.52, 0.52, [0.55, 0.75, 1], 0.3); put('sph', x, 0.52, z, 0.24, 0.3, 0.24, [1, 0.8, 0.42], 1); },
    /** Сани: полозья, короб с мешками риса, фонарик. */
    sleigh(put, lit, rnd, x, z, rot = 0) { drawSleigh(put, x, z, rot); },
    /** Чурбак с топором. */
    block(put, lit, rnd, x, z) { put('cyl', x, 0.35, z, 0.9, 0.7, 0.9, C.bark); put('cyl', x, 0.71, z, 0.82, 0.04, 0.82, tone(C.wood, 1.6)); put('box', x + 0.1, 0.95, z, 0.07, 0.8, 0.07, C.wood, 0, 0.4, 0.5); for (let i = 0; i < 5; i++) put('cyl', x + 1.2 + (i % 3) * 0.34 - (i > 2 ? -0.17 : 0), 0.18 + (i > 2 ? 0.3 : 0), z, 0.32, 0.9, 0.32, tone(C.bark, 1.3), 0, 1.57, 1.57); },
    /** Ступени из брёвен поперёк тропы: n штук, по три метра шириной. */
    steps(put, lit, rnd, x, z, w, n) { for (let i = 0; i < n; i++) { put('box', x + (rnd() - 0.5) * 0.2, 0.09, z - i * 1.02, w, 0.18, 0.26, tone(C.stone, 0.8 + rnd() * 0.4), 0, (rnd() - 0.5) * 0.06); put('box', x, 0.06, z - i * 1.02 + 0.2, w * 0.96, 0.05, 0.12, [0.16, 0.18, 0.28]); } },
    /** Колокол Мисоки: под снежной крышей, с бревном-билом. */
    bigbell(put, lit, rnd, x, z) {
      for (const s of [-1, 1]) for (const t of [-1, 1]) put('box', x + s * 1.9, 2, z + t * 1.1, 0.3, 4, 0.3, C.wood); for (let i = 0; i < 4; i++) put('box', x, 4.1 + i * 0.34, z, 5.6 - i * 1.25, 0.36, 4 - i * 0.95, i % 2 ? [0.26, 0.3, 0.42] : [0.2, 0.23, 0.34]); put('cyl', x, 2.35, z, 1.7, 1.9, 1.7, [0.34, 0.5, 0.42], 0.06); put('sph', x, 3.3, z, 1.64, 0.7, 1.64, [0.34, 0.5, 0.42], 0.06); for (const y of [1.6, 2.1, 2.9]) put('cyl', x, y, z, 1.78, 0.1, 1.78, [0.56, 0.72, 0.56], 0.12);
      put('cyl', x, 2, z + 1.9, 0.26, 2, 0.26, tone(C.wood, 1.3), 0, 0, 0); for (const s of [-0.5, 0.5]) put('cyl', x, 3, z + 1.9 + s, 0.04, 1.9, 0.04, C.rope);
    },
    /** Бочка из-под редьки: крышка чуть приподнята. */
    barrel(put, lit, rnd, x, z) { put('cyl', x, 0.7, z, 1.3, 1.4, 1.3, tone(C.wood, 1.5)); for (const y of [0.25, 0.7, 1.15]) put('cyl', x, y, z, 1.36, 0.1, 1.36, C.rope); put('cyl', x, 1.46, z, 1.36, 0.1, 1.36, tone(C.wood, 1.2), 0, 0, 0.09); put('sph', x, 1.6, z, 0.6, 0.34, 0.5, C.stone); },
  },
};
/** Украсить дом: лампочки под крышей, сосульки, ветки у двери. p — рисует в местных координатах дома, перёд — к +z. */
export function festive(p, W, D, door, seed) {
  const z = D / 2 + 1.02, n = Math.round(W / 0.55); for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * (W + 1.2); p('sph', x, 2.86 - 0.12 * Math.abs(Math.sin(i * 1.05)), z, 0.2, 0.22, 0.2, HUES[(i + seed) % 5], blink(i + seed)); } for (let i = 0; i < W * 1.3; i++) { const x = ((i * 0.618) % 1 - 0.5) * W, l = 0.3 + (i % 4) * 0.12; p('cone', x, 2.66 - l / 2, z - 0.12, 0.1, -l, 0.1, [0.62, 0.82, 1], 0.25); }
  for (const s of [-1, 1]) WINTER.draw.kadomatsu((k, x, y, d, ...r) => p(k, x, y, d, ...r), 1, null, door + s * 1.35, D / 2 + 0.75);
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; p('sph', door + Math.sin(a) * 0.34, 2.9 + Math.cos(a) * 0.34, D / 2 + 0.36, 0.22, 0.22, 0.16, i % 5 === 2 ? C.red : C.green, i % 5 === 2 ? 0.5 : 0.1); }
}
/** Общий стол в усадьбе: двенадцать чашек, моти, мандарины, свечи, ёлка с подарками. Красная чашка у правого края — лишняя. cold — гости разошлись, чашки перевёрнуты. */
export function longTable(put, x, z, time, cold) {
  for (let i = 0; i < 6; i++) put('box', x - 3.92 + i * 1.57, 0.44, z, 1.5, 0.1, 1.2, tone(C.wood, i % 2 ? 1.35 : 1.1), 0, (i % 3 - 1) * 0.015); for (const a of [-4.2, -1.4, 1.4, 4.2]) for (const b of [-0.4, 0.4]) put('box', x + a, 0.2, z + b, 0.14, 0.4, 0.14, C.dark); put('box', x, 0.5, z, 9.3, 0.03, 0.46, cold ? C.snow : C.red, 0.12);
  const cups = [...[-3.8, -1.9, 0, 1.9, 3.8].flatMap((a) => [[a, -0.42], [a, 0.42]]), [-4.42, 0], [4.42, 0]]; cups.forEach(([a, b], i) => { const last = i === 11; put(cold ? 'cone' : 'cyl', x + a, 0.58, z + b, 0.2, 0.17, 0.2, last ? C.red : C.white, last ? 0.4 : 0.16); if (cold || (i % 3 && !last)) return; for (let k = 0; k < 2; k++) { const q = (time * 0.3 + i * 0.37 + k * 0.5) % 1; put('sph', x + a + 0.04 * Math.sin(time + i), 0.72 + q * 0.6, z + b, 0.1 * (1 - q), 0.13 * (1 - q), 0.1 * (1 - q), C.white, 0.4); } });
  if (!cold) for (const [i, a] of [-2.85, -0.95, 0.95, 2.85].entries()) {
    if (i % 2) { put('sph', x + a, 0.58, z, 0.42, 0.2, 0.42, C.white, 0.16); put('sph', x + a, 0.7, z, 0.3, 0.16, 0.3, C.white, 0.18); put('sph', x + a, 0.82, z, 0.16, 0.14, 0.16, C.orange, 0.5); } else for (const [b, c, y] of [[-0.1, 0, 0], [0.1, 0.05, 0], [0, -0.1, 0], [0, 0, 0.14]]) put('sph', x + a + b, 0.6 + y, z + c, 0.18, 0.17, 0.18, C.orange, 0.4);
    put('cyl', x + a + 0.5, 0.62, z, 0.08, 0.2, 0.08, C.white, 0.3); put('cone', x + a + 0.5, 0.8, z, 0.1, 0.2 + 0.03 * Math.sin(time * 9 + i), 0.1, C.gold, 1);
  }
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; WINTER.draw.fir(put, 1, rnd, x, z - 4.4, 5); for (const [i, [a, b]] of [[-1.5, -3.9], [1.4, -4], [-1, -3.3], [0.9, -3.2]].entries()) gift(put, x + a, 0.02, z + b, 0.5, i, i * 0.8);
}
/** Сани и то, что в них. */
export function drawSleigh(put, x, z, rot = 0) {
  const p = turned(put, x, z, rot); for (const s of [-1, 1]) { p('box', s * 0.5, 0.1, 0, 0.09, 0.1, 2.9, C.iron); p('box', s * 0.5, 0.34, 1.6, 0.09, 0.1, 0.6, C.iron); p('box', s * 0.5, 0.52, 1.82, 0.09, 0.42, 0.1, C.iron); for (const t of [-0.9, 0.7]) p('box', s * 0.5, 0.3, t, 0.08, 0.4, 0.08, C.wood); p('box', s * 0.62, 0.86, -0.1, 0.1, 0.56, 2.3, C.red, 0.12); p('box', s * 0.66, 1.16, -0.1, 0.12, 0.08, 2.4, C.gold, 0.3); p('sph', s * 0.7, 1, 1.05, 0.2, 0.2, 0.2, C.gold, 0.7); }
  p('box', 0, 0.56, -0.1, 1.3, 0.1, 2.4, C.wood); p('box', 0, 0.86, -1.26, 1.3, 0.76, 0.1, C.red, 0.12); p('box', 0, 0.82, 1.06, 1.3, 0.5, 0.1, C.red, 0.12); for (const [a, b] of [[-0.24, -0.8], [0.28, -0.7], [0, -0.34]]) p('sph', a, 0.9, b, 0.68, 0.7, 0.66, [0.78, 0.68, 0.5]); gift(p, 0.3, 0.62, 0.36, 0.42, 0, 0.3); gift(p, -0.28, 0.62, 0.5, 0.36, 1, 0.9); p('cyl', -0.62, 1.5, -1.2, 0.07, 1.1, 0.07, C.wood); p('box', -0.62, 2.06, -1.2, 0.34, 0.42, 0.34, C.glow, 1);
}
/** Лошадь Редька: белая, в попоне, с колокольчиком. */
export function horse(put, x, z, rot, gait, time) {
  const p = turned(put, x, z, rot), w = [0.86, 0.84, 0.8], nod = 0.06 * Math.sin(time * 1.3), sw = (i) => Math.sin(gait + i) * 0.22; p('sph', 0, 1.2, 0, 0.72, 0.8, 1.7, w, 0.06); p('box', 0, 1.42, -0.1, 0.78, 0.46, 0.9, C.red, 0.16); p('box', 0, 1.2, -0.1, 0.8, 0.08, 0.92, C.gold, 0.35);
  for (const [i, a, b] of [[0, -0.22, 0.52], [Math.PI, 0.22, 0.52], [Math.PI, -0.22, -0.56], [0, 0.22, -0.56]]) { p('cyl', a, 0.5, b + sw(i) * 0.5, 0.17, 1, 0.17, tone(w, 0.86)); p('cyl', a, 0.1, b + sw(i), 0.2, 0.18, 0.2, C.dark); }
  p('tap', 0, 1.72 + nod * 0.5, 0.86, 0.36, 0.96, 0.44, w, 0.06); p('sph', 0, 2.12 + nod, 1.18, 0.34, 0.4, 0.8, w, 0.08); p('sph', 0, 2.04 + nod, 1.5, 0.26, 0.26, 0.28, [0.7, 0.62, 0.6]); for (const s of [-1, 1]) { p('cone', s * 0.11, 2.42 + nod, 0.98, 0.1, 0.26, 0.1, w); p('sph', s * 0.16, 2.18 + nod, 1.26, 0.07, 0.08, 0.07, C.dark); } for (let i = 0; i < 5; i++) p('sph', 0, 2.3 - i * 0.2 + nod * 0.5, 0.86 - i * 0.12, 0.2, 0.32, 0.26, [0.6, 0.52, 0.42]);
  p('cyl', 0, 1.62, 1.06, 0.5, 0.07, 0.5, C.red, 0.2, 0, 0.4); p('sph', 0, 1.36, 1.3, 0.2, 0.22, 0.2, C.gold, 0.9); p('tap', 0, 1.02, -0.98, 0.16, 0.96, 0.2, [0.6, 0.52, 0.42], 0, 0, 0.06 * Math.sin(time * 2));
}
