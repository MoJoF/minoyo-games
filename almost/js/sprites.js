// Листы с частями фигур: герои, жилец и вещи. Рисунки — в папке art, здесь раскладка по листам и портреты.
// На каждую фигуру три листа: спереди, сзади, сбоку. Фигура в игре — плоская картинка, собранная из частей листа.
import { PARTS } from './art/index.js';
import { sheet } from './art/sheet.js';
import { calm, figure, GROUND, MEN, POINT, skin } from './rig.js';

export const BODIES = ['tenant', 'aurora', 'richard', 'rachel'], THINGS = ['fuse', 'chair', 'sign'], ODD = ['odd0', 'odd1', 'odd2', 'odd3'];
/** Все листы: [кто, сторона]. У вещей лист один, у стоящих людей — два. */
export const PAGES = [...BODIES.flatMap((b) => [0, 1, 2].map((v) => [b, v])), ['odd', 0], ['odd', 1], ['things', 0]];
export const pageOf = (kind, view) => (kind === 'things' ? PAGES.length - 1 : kind === 'odd' ? PAGES.length - 3 + view : BODIES.indexOf(kind) * 3 + view);
/** Вещи: метров в единице рисунка. */
export const SIZES = { fuse: 0.24 / 288, chair: 0.72 / 288, sign: 0.42 / 288, odd0: 0.00335, odd1: 0.0031, odd2: 0.0033, odd3: 0.0036 };
const PAD = 5;

/** Раскладывает части по квадрату size: полками, от высоких к низким. Подбирает самую большую чёткость, при которой всё влезло. */
export function pack(parts, size, most = 3.2) {
  for (let k = most; k > 0.2; k *= 0.975) {
    const L = parts.map((p) => ({ p, w: Math.ceil((p.box[2] - p.box[0]) * k * (p.q || 1)) + PAD * 2, h: Math.ceil((p.box[3] - p.box[1]) * k * (p.q || 1)) + PAD * 2 })).sort((a, b) => b.h - a.h || b.w - a.w), shelves = []; let y = 0, ok = true;
    for (const c of L) {   // место ищем и на полке, и под низкими соседями
      let done = false; for (const s of shelves) { for (const d of s.cols) if (d.w >= c.w && s.h - d.y >= c.h) { c.x = d.x; c.y = s.y + d.y; d.y += c.h; done = true; break; } if (done) break; if (size - s.x >= c.w && s.h >= c.h) { c.x = s.x; c.y = s.y; s.cols.push({ x: s.x, w: c.w, y: c.h }); s.x += c.w; done = true; break; } }
      if (done) continue; if (y + c.h > size || c.w > size) { ok = false; break; } shelves.push({ y, h: c.h, x: c.w, cols: [{ x: 0, w: c.w, y: c.h }] }); c.x = 0; c.y = y; y += c.h;
    }
    if (ok) return { k, places: L };
  } throw new Error('parts do not fit');
}
/** Нарисованный лист: холст, раскладка частей и чёткость (точек в единице рисунка). */
export function canvasPage(kind, view, size) {
  const parts = PARTS[kind](view), { k, places } = pack(parts, size), c = sheet(size, size), g = c.getContext('2d', { willReadFrequently: true }), cells = {};
  for (const { p, x, y, w, h } of places) { const z = k * (p.q || 1); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.setTransform(z, 0, 0, z, x + PAD - p.box[0] * z, y + PAD - p.box[1] * z); p.paint(g); g.restore(); cells[p.id] = { box: p.box, uv: [(x + PAD) / size, (y + PAD) / size, (x + PAD + (p.box[2] - p.box[0]) * z) / size, (y + PAD + (p.box[3] - p.box[1]) * z) / size] }; }
  return { c, cells, k, size };
}
export const LEVELS = 5;   // уменьшенных копий листа вместе с ним самим: мельче соседние части сливаются
/** Лист для видеокарты: цвет умножен на прозрачность, поэтому края без каймы. Уменьшенные копии считаем здесь, в фоне. */
export function page(kind, view, size) {
  const P = canvasPage(kind, view, size), d = P.c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, size, size).data; for (let p = 0; p < d.length; p += 4) { const a = d[p + 3]; if (a < 255) { d[p] = d[p] * a / 255; d[p + 1] = d[p + 1] * a / 255; d[p + 2] = d[p + 2] * a / 255; } }
  const levels = [{ size, data: new Uint8Array(d.buffer) }];
  while (levels.length < LEVELS) { const { size: S, data: A } = levels[levels.length - 1], n = S >> 1, B = new Uint8Array(n * n * 4); for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0, i = (y * S + x) * 8; c < 4; c++, i++) B[o++] = (A[i] + A[i + 4] + A[i + S * 4] + A[i + S * 4 + 4] + 2) >> 2; levels.push({ size: n, data: B }); }
  return { levels, cells: P.cells };
}
/** Вещь: одна плоская часть. Рисунок стоит на 640, а земля фигур выше, поэтому сдвиг. */
const still = (cell) => ({ kind: ODD.includes(cell) ? 'odd' : 'things', view: ODD.indexOf(cell) >> 1 & 1, unit: SIZES[cell], strips: [{ cell, at: [0, 80], pts: [[-144, GROUND - 640], [-144, GROUND - 560]], k: 1, wide: null, flip: 1, shade: 1, n: 1, round: 0 }] });
export const STILL = Object.fromEntries([...THINGS, ...ODD].map((t) => [t, still(t)]));
/** Собирает фигуру из листа на обычном холсте: для портретов и проверок. z — точек на единицу рисунка, x — где середина. */
export function compose(g, F, P, z, x = 144) {
  const V = [], I = []; skin(F.strips, P.cells, 1, V, I); const at = (n) => { const o = n * POINT; return [(V[o] + x) * z, (GROUND - V[o + 1]) * z, V[o + 2] * P.size, V[o + 3] * P.size]; };
  for (let i = 0; i < I.length; i += 3) {   // каждый треугольник чуть шире, чем нужно: между соседями нет щелей
    const T = [at(I[i]), at(I[i + 1]), at(I[i + 2])], [a, b, c] = T, d = (b[2] - a[2]) * (c[3] - a[3]) - (c[2] - a[2]) * (b[3] - a[3]); if (!d) continue; const m = (j) => [((b[j] - a[j]) * (c[3] - a[3]) - (c[j] - a[j]) * (b[3] - a[3])) / d, ((c[j] - a[j]) * (b[2] - a[2]) - (b[j] - a[j]) * (c[2] - a[2])) / d], [xu, xv] = m(0), [yu, yv] = m(1), mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3;
    g.save(); g.beginPath(); for (const [px, py] of T) { const l = Math.hypot(px - mx, py - my) || 1; g.lineTo(px + (px - mx) / l * 1.2, py + (py - my) / l * 1.2); } g.clip(); g.transform(xu, yu, xv, yv, a[0] - xu * a[2] - xv * a[3], a[1] - yu * a[2] - yv * a[3]); const u0 = Math.max(0, Math.min(a[2], b[2], c[2]) - 4), v0 = Math.max(0, Math.min(a[3], b[3], c[3]) - 4), w = Math.min(P.size, Math.max(a[2], b[2], c[2]) + 4) - u0, h = Math.min(P.size, Math.max(a[3], b[3], c[3]) + 4) - v0; g.drawImage(P.c, u0, v0, w, h, u0, v0, w, h); g.restore();
  }
}
export { calm, figure, MEN };
