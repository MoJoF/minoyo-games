// Развёртки для объёмных тел: ткань, кожа, лица, волосы. Каждая часть — прямоугольник, целиком залитый рисунком: форму ему даёт тело (folk.js).
// Лицо и волосы нарисованы вокруг середины головы: x от −38 до 38, макушка −50, подбородок 50.
import { crease, dice, dusk, fill, flecks, form, hair, ink, line, oval, path, stitch, threads, within } from './kit.js';

export const tone = (base, shade, deep, light, line) => ({ base, shade, deep, light, line });
export const SKIN = tone('#cdb394', '#9a7c60', '#64493a', '#ecd9bc', '#3a281d'), PALE = tone('#c9bda4', '#94866c', '#5d5140', '#ebe2cc', '#362c20');
export const SHIRT = tone('#c4c0ac', '#8d8a78', '#5a584b', '#ece9d8', '#33322a'), SUIT = tone('#4d4a45', '#312f2c', '#1c1b19', '#7d7a72', '#100f0e'), KNIT = tone('#7c6650', '#523f30', '#33261d', '#a8917a', '#1e1610'), SKIRT = tone('#555a52', '#373b36', '#1f2220', '#7f857b', '#131513'), SHOE = tone('#2f2923', '#1b1713', '#0f0c0a', '#6a5e52', '#080605');
export const COAT = tone('#6b5a44', '#463a2b', '#2b231a', '#9a8769', '#19130d'), GREY = tone('#5c6064', '#3c3f43', '#232528', '#8b9095', '#121316'), WINE = tone('#6a3a3c', '#452325', '#2a1415', '#966062', '#160909'), MOSS = tone('#5b6047', '#3b3f2d', '#24271b', '#878d6e', '#13150d'), CREAM = tone('#b9ab8c', '#857a60', '#564e3c', '#ded3b7', '#2c271c'), BAG = tone('#5a3d26', '#3a2616', '#22160c', '#8a6544', '#110a05');
export const WHITE = tone('#ddd9ca', '#aaa693', '#77745f', '#f8f5ea', '#3c3a2f'), NAVY = tone('#33456a', '#212e49', '#131b2d', '#5a6f98', '#0a0f1a'), TIE = tone('#c0312b', '#83201c', '#4d110f', '#ec6e62', '#240605');
export const DARK = { shine: '#8d7a66', top: '#5a4839', mid: '#42342a', low: '#2f251e', deep: '#1c1511', line: '#120d0a' }, ASH = { shine: '#d5cdbd', top: '#a39a88', mid: '#837a6a', low: '#625b4e', deep: '#433e35', line: '#2a2620' }, RUST = { shine: '#cfa071', top: '#a5764a', mid: '#7a5230', low: '#54361e', deep: '#352010', line: '#1c1008' };
const EYE = '#17100b', all = (w, h, x = 0, y = 0) => path([[x - 40, y - 40, 1], [x + w + 40, y - 40, 1], [x + w + 40, y + h + 40, 1], [x - 40, y + h + 40, 1]]);

/** Часть листа: прямоугольник w × h с началом в углу. */
export const piece = (id, w, h, paint, q = 1) => ({ id, box: [0, 0, w, h], q, paint: (g) => paint(g, w, h) });
/** Ткань: складки, грязь понизу, нитки. */
export function fabric(g, r, C, w, h, { folds = 14, dirt = 5, step = 1.8 } = {}) {
  const p = all(w, h), box = [-6, -6, w + 6, h + 6]; fill(g, p, C.base); for (let k = 0; k < folds; k++) { const x = r() * w, y = r() * (h - 20), l = 16 + r() * 34; crease(g, [[x, y], [x + (r() - 0.5) * 16, y + l * 0.5], [x + (r() - 0.5) * 26, y + l]], 2.2 + r() * 2, C, 0.8); }
  for (let k = 0; k < dirt; k++) dusk(g, r() * w, h - r() * h * 0.4, 14 + r() * 20, 10 + r() * 16, '#4a3a20', 0.26); threads(g, p, box, C.deep, { step, a: 0.2 }); flecks(g, p, box, w * h / 60, [C.light, C.deep], r, { a: 0.3 });
}
/** Рукав или штанина: складки поперёк на сгибах. bends — на какой высоте, доли. */
export const sleeve = (id, seed, C, w, h, bends = [0.45], more = {}) => piece(id, w, h, (g) => { const r = dice(seed); fabric(g, r, C, w, h, { folds: 4, dirt: 2 }); for (const b of [...bends, ...bends, ...bends]) { const y = b * h + (r() - 0.5) * 44; crease(g, [[-4, y], [w * 0.3, y + 6], [w * 0.6, y + 5 + r() * 5], [w + 4, y - 2]], 2.6, C, 0.9); } if (more.cuff) { line(g, [[-4, h - 9], [w + 4, h - 9]], C.deep, 1.4); stitch(g, [[-4, h - 12], [w + 4, h - 12]], C.light, 0.7); } more.paint?.(g, r); });
/** Кожа: поры, пятна, мягкие тени. */
export function hide(g, r, S, w, h, x = 0, y = 0) { const p = all(w, h, x, y); fill(g, p, S.base); for (let k = 0; k < 6; k++) dusk(g, x + r() * w, y + r() * h, 15, 11, k % 3 ? S.shade : S.light, 0.3); flecks(g, p, [x - 4, y - 4, x + w + 4, y + h + 4], w * h / 24, [S.light, S.shade, '#8a5b48'], r, { a: 0.26, size: 0.9 }); }
export const flesh = (id, seed, S, w, h, paint) => piece(id, w, h, (g) => { const r = dice(seed); hide(g, r, S, w, h); paint?.(g, r); });
/** Глаз без зрачка: тёмная впадина со слабым бликом. */
export const eye = (g, x, y, w, h, t = 0) => { dusk(g, x, y, w * 2.3, h * 2.6, '#4b3226', 0.75, t); fill(g, oval(x, y, w, h, t), EYE); fill(g, oval(x - w * 0.3, y - h * 0.3, w * 0.2, w * 0.17), 'rgba(235,225,200,0.75)'); ink(g, oval(x, y, w, h, t), '#2a1a12', 0.9); };
/** Лицо: кожа, тени у глазниц и носа, а черты рисует draw. */
export const visage = (id, seed, S, draw, box = [-38, -54, 38, 54]) => ({ id, box, q: 1.5, paint(g) { const r = dice(seed), [x0, y0, x1, y1] = box; hide(g, r, S, x1 - x0, y1 - y0, x0, y0); for (const s of [-1, 1]) { dusk(g, s * 26, 20, 16, 24, S.shade, 0.5); dusk(g, s * 6, 14, 5, 12, S.shade, 0.35); } dusk(g, 0, 46, 24, 9, S.shade, 0.5); draw?.(g, r); } });
/** Пряди от темени вниз. Сверху сплошные, снизу — острые кончики на высоте tip(k). */
const strands = (g, r, H, x0, x1, tip, solid) => { fill(g, path([[x0 - 30, -100, 1], [x1 + 30, -100, 1], [x1 + 30, solid, 1], [x0 - 30, solid, 1]]), H.low); const n = Math.round((x1 - x0) / 6.5); for (const pass of [1, 0]) for (let k = -1; k <= n + 1; k++) { const x = x0 + (k + pass * 0.5) / n * (x1 - x0), t = tip(x, pass) + (r() - 0.5) * 9; hair(g, [[x + (r() - 0.5) * 2, -74], [x, lerp(-60, t, 0.35)], [x + (r() - 0.5) * 4, lerp(-60, t, 0.7)], [x + (r() - 0.5) * 6, t]], 7.4, H, r, { lw: 0.8, n: 5, tone: pass, start: 1, belly: 0.3 }); } };
const lerp = (a, b, t) => a + (b - a) * t;
/** Чёлка: длиннее к вискам. */
export const fringe = (id, seed, H, low = -14, side = 5) => ({ id, box: [-42, -60, 42, 30], q: 1.2, paint(g) { const r = dice(seed); strands(g, r, H, -42, 42, (x) => low + Math.abs(x) / 8 * side - 4, -36); } });
/** Волосы на затылке до высоты low. */
export const mane = (id, seed, H, low = 34) => ({ id, box: [-46, -60, 46, low + 8], q: 1.1, paint(g) { const r = dice(seed); strands(g, r, H, -46, 46, (x, pass) => low - pass * 9 - Math.abs(x) * 0.12, low - 26); } });
/** Башмак сбоку: носок справа, подошва на нуле. */
export const shoe = (id, C = SHOE) => ({ id, box: [-17, -32, 40, 2], q: 1.3, paint(g) { const p = path([[-14, -30], [8, -31], [14, -22], [30, -15], [38, -7], [37, 0, 1], [-14, 0, 1], [-16, -14]]); form(g, p, C, { d: 6 }); within(g, p, () => { crease(g, [[10, -26], [16, -18], [14, -8]], 1.8, C); crease(g, [[-8, -24], [-4, -14], [-8, -6]], 1.6, C); fill(g, path([[-20, -4.4, 1], [44, -4.4, 1], [44, 4, 1], [-20, 4, 1]]), C.deep); line(g, [[-18, -4.6], [40, -4.6]], C.light, 0.8); fill(g, path([[-20, -1, 1], [-3, -1, 1], [-4, 3, 1], [-20, 3, 1]]), C.line); }); for (const [x, y] of [[9, -27], [13, -22], [18, -18.4]]) line(g, [[x - 3, y + 1], [x + 3, y - 1]], C.light, 1.1); } });
/** Пуговицы в столбик. */
export const buttons = (g, x, ys, c, w = 3) => { for (const y of ys) { fill(g, oval(x, y, w), c); ink(g, oval(x, y, w), 'rgba(20,14,8,0.8)', 0.8); fill(g, oval(x - w * 0.3, y - w * 0.3, w * 0.28), 'rgba(255,255,255,0.5)'); } };
