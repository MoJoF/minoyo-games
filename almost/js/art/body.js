// Общая анатомия героев: кисти рук, фонарик. Рука висит вниз от сустава: x = 0 — её ось, y растёт к пальцам.
import { blend, both, crease, dice, dusk, fill, flecks, form, glow, ink, limb, line, oval, path, rails, soft, solid, stitch, threads, tube, within } from './kit.js';

/** Кисть от запястья y вниз. s — где наружная сторона (1 справа); view: 0 спереди, 1 сзади, 2 сбоку. */
export function hand(g, S, s, y, { k = 1, view = 0 } = {}) {
  g.save(); g.translate(0, y); g.scale(view === 2 ? -k : s * k, k); const O = { d: 1.6, lw: 0.75 }, thumb = () => form(g, tube([[-3.6, 2, 2.6], [-6.8, 8, 2.5], [-7.6, 14, 2.1], [-6.6, 19, 1.3]]), S, O);
  if (view === 0) thumb();
  form(g, path([[-4.4, -5], [-5.4, 3], [-5.6, 11], [-4.8, 17], [0, 18], [4.6, 16], [5.8, 10], [5.4, 3], [4.4, -5]]), S, { d: 2.6, lw: 0 }); line(g, [[-4.4, -4], [-5.4, 3], [-5.6, 11]], S.line, 0.75); line(g, [[4.4, -4], [5.4, 3], [5.8, 10]], S.line, 0.75);
  for (const [x, l, w, b] of [[4, 11, 1.9, 0.6], [1.6, 13.6, 2.05, 0.2], [-1, 14.4, 2.1, -0.3], [-3.6, 13, 2.05, -0.8]]) { form(g, tube([[x, 13, w], [x + b * 0.5 + 0.5, 13 + l * 0.42, w * 0.98], [x + b + 0.2, 13 + l * 0.78, w * 0.86], [x + b - 0.9, 13 + l, w * 0.58]]), S, O); line(g, [[x + b * 0.5 - w * 0.6, 13 + l * 0.45], [x + b * 0.5 + w * 0.8, 13 + l * 0.47]], S.deep, 0.5); if (view) fill(g, oval(x + b - 0.7, 13 + l - 0.6, w * 0.42, 1.2), S.light); }
  dusk(g, 0, 15, 6, 3, S.shade, 0.5); for (const x of [-2.4, 0.3, 2.9]) line(g, [[x, 12], [x + 0.2, 15.5]], S.deep, 0.6); if (view === 2) thumb(); g.restore();
}
const BLACK = { base: '#2c2f36', shade: '#15171c', deep: '#07080b', light: '#8b93a3', line: '#050608' };
/** Фонарик сбоку: рукоятка в кулаке, свет вправо. */
export function torch(g) { form(g, path([[-15, -3.4, 1], [10, -3.6, 1], [17, -6.4], [25, -6.6, 1], [25, 6.6, 1], [17, 6.4], [10, 3.6, 1], [-15, 3.4, 1]]), BLACK, { d: 3 }); for (const x of [-10, -7, -4, -1, 2]) line(g, [[x, -3.2], [x, 3.2]], '#0a0b0e', 0.8); fill(g, path([[24, -6.2, 1], [27, -5.6, 1], [27, 5.6, 1], [24, 6.2, 1]]), blend(g, 0, -6, 0, 6, '#fff7da', '#ffffff', '#ffe9ac')); solid(g, oval(6, -4, 2.4, 1), { base: '#c23b2c', shade: '#7c2018', line: '#3c0d09' }, { d: 1, lw: 0.5 }); }
/** Фонарик спереди: стекло горит, пальцы обхватывают рукоятку. */
export function lens(g, S) { form(g, path([[-8, 2], [-9, 9], [-6, 15], [4, 16], [9, 11], [8, 2]]), S, { d: 3, lw: 0.75 }); for (const [x, y] of [[-6.4, 9.4], [-2.4, 11.4], [2, 11.4], [6, 9]]) form(g, oval(x, y, 2.4, 4), S, { d: 1.4, lw: 0.6 }); fill(g, oval(0, 0, 30), glow(g, 0, 0, 30, 'rgba(255,244,205,0.75)', 'rgba(255,240,190,0)')); form(g, oval(0, 0, 8.6), BLACK, { d: 3 }); fill(g, oval(0, 0, 6.6), glow(g, -1, -1, 7, '#ffffff', '#ffe9ac')); ink(g, oval(0, 0, 3.4), 'rgba(255,255,255,0.8)', 0.8); }
export const TORCH = [{ id: 'torch', box: [-18, -10, 31, 10], paint: torch }], LENS = (S) => [{ id: 'lens', box: [-31, -31, 31, 31], q: 0.8, paint: (g) => lens(g, S) }];
/** Таз всех трёх сторон. k — полнота. */
export const HIPS = (C, k = 1) => (view) => [view === 2 ? { id: 'hips', box: [-26 * k, -26, 22 * k, 35], paint: (g) => hips(g, C, k) } : { id: 'hips', box: [-40 * k, -24, 40 * k, 52], paint: (g) => { g.scale(k, 1); pelvis(g, view, C); } }];

const worn = (g, C, x, y, rx, ry, a) => fill(g, oval(x, y, rx, ry), blend(g, 0, y - ry, 0, y + ry, `rgba(${C.worn},0)`, `rgba(${C.worn},${a})`, `rgba(${C.worn},0)`));
/** Штанина: ось вниз от бедра, колено на L1, щиколотка на LEG. s — наружная сторона, C — ткань, k — полнота, cuff — подворот. */
export function trouser(g, s, view, C, { L1, LEG, k = 1, cuff = true }) {
  const r = dice(view * 7 + s + 60), side = view === 2, L = (side ? [[-16, 20, 18], [16, 22, 18.5], [60, 18, 17], [104, 14.5, 14.5], [L1 - 6, 12.5, 14], [L1 + 14, 13, 12], [L1 + 40, 15.6, 10.4], [L1 + 74, 13.6, 9.6], [LEG - 14, 11, 10.4], [LEG + 3, 11.4, 11.4]] : [[-18, 11, 12], [10, 17, 19.4], [56, 15.6, 18], [100, 12.8, 14.6], [L1 - 8, 12, 13], [L1 + 10, 11.6, 12.4], [L1 + 42, 11.8, 13.8], [L1 + 80, 10.6, 11.8], [LEG - 14, 10.4, 11], [LEG + 3, 11, 11.8]]).map(([y, a, b]) => [y, a * k, b * k]), p = limb(L, s), box = [-24 * k, -20, 24 * k, LEG + 4];
  form(g, p, C, { d: 8, lw: 0, base: blend(g, -20 * k, 0, 20 * k, 0, ...C.round) });
  within(g, p, () => {
    const c = side ? 2 : s * 1.5; worn(g, C, c, 58, 9, 52, 0.42); worn(g, C, c, L1 + 2, 9, 15, 0.45); worn(g, C, c - 1, L1 + 58, 6, 36, 0.3);   // потёртости
    threads(g, p, box, C.dark, { step: 1.35, an: 1.1, a: 0.2, w: 0.45 }); threads(g, p, box, C.pale, { step: 1.35, an: 1.1, a: 0.12, w: 0.4 }); flecks(g, p, box, 420, [C.pale, C.deep], r, { a: 0.25, size: 0.55, long: 2 });
    if (side) { for (const [y, w] of [[L1 - 12, 2], [L1 + 6, 2.4], [L1 + 15, 1.6]]) crease(g, [[-14, y - 4], [-5, y + 2], [6, y + 1]], w, C); line(g, [[-1, 10], [0, 50], [0, L1], [-2, LEG]], C.deep, 0.8); stitch(g, [[1, 10], [2, 50], [2, L1], [0, LEG]], C.stitch, 0.55); }
    else { for (const [y, a, w] of [[L1 - 14, 3, 1.8], [L1 + 7, -3, 2.1], [L1 + 14, 4, 1.5]]) crease(g, [[-s * 11, y + a], [0, y + 3], [s * 11, y - a * 0.4]], w, C); if (view === 1) for (const y of [L1 - 4, L1 + 3]) crease(g, [[-10, y], [0, y + 3], [10, y - 1]], 2, C); const seam = L.slice(1).map(([y, , b]) => [s * (b - 2.4), y]); line(g, seam, C.deep, 0.8); stitch(g, seam.map(([x, y]) => [x - s * 1.6, y]), C.stitch, 0.55); }
    for (const [y, w] of [[LEG - 34, 1.4], [LEG - 26, 1.8], [LEG - 19, 1.6], ...(cuff ? [] : [[LEG - 11, 2], [LEG - 4, 1.8]])]) crease(g, [[-11 * k, y], [0, y + 3.4], [11 * k, y - 1.4]], w, C);
  }); rails(g, L, s, C.line, 0.95);
  const w = 12.5 * k; if (!cuff) { line(g, [[-w, LEG + 2.6], [0, LEG + 4], [w, LEG + 2.6]], C.line, 1.1); return; }
  const u = path([[-w, LEG - 14, 1], [w, LEG - 14, 1], [w + 0.5, LEG + 3, 1], [0, LEG + 5], [-w - 0.5, LEG + 3, 1]]); form(g, u, C.cuff, { d: 5 }); threads(g, u, box, C.dark, { step: 1.3, an: -1.1, a: 0.28 }); stitch(g, [[-w, LEG - 11.6], [w, LEG - 11.6]], C.stitch, 0.7); dusk(g, 0, LEG - 15.5, 13, 2.6, C.deep, 0.7);
}
/** Таз спереди и сзади, начало — сустав бедра. Книзу растворяется, поэтому шва с ногами не видно. */
export function pelvis(g, view, C) {
  const p = path(both([[0, -22], [33, -22, 1], [37, 2], [37.4, 28], [30, 50], [8, 46], [0, 38]])), fade = (c) => blend(g, 0, 0, 0, 50, c, c + 'ee', c + '00'); fill(g, p, fade(C.base));
  within(g, p, () => { threads(g, p, [-40, -22, 40, 28], C.dark, { step: 1.35, an: 1.1, a: 0.2, w: 0.45 });
    for (const q of [-1, 1]) { dusk(g, q * 36, 10, 9, 34, C.deep, 0.5); crease(g, [[q * 3, 30], [q * 14, 23], [q * 27, 24]], 2.4, C); crease(g, [[q * 3, 36], [q * 12, 37], [q * 22, 44]], 1.8, C); if (view === 0) { line(g, [[q * 33, 1], [q * 26, 13], [q * 15, 2]], C.deep, 1); stitch(g, [[q * 33, 3.4], [q * 26, 15.4], [q * 13, 2]], C.stitch, 0.6); fill(g, oval(q * 16, 4.4, 1.3), C.stitch); fill(g, oval(q * 31.4, 4.4, 1.3), C.stitch); } else { fill(g, path([[q * 9, 3, 1], [q * 28, 1, 1], [q * 27, 22], [q * 18.5, 28, 1], [q * 10, 23]]), `rgba(${C.worn},0.22)`); dusk(g, q * 18, 28, 12, 4, C.deep, 0.5); stitch(g, [[q * 10.4, 4.6], [q * 11, 21], [q * 18.5, 26], [q * 25.8, 21], [q * 26.6, 2.8]], C.stitch, 0.6); line(g, [[q * 11, 12], [q * 18.5, 16], [q * 26, 11]], C.stitch, 0.7); } }
    line(g, [[0, -2], [0.8, 32]], C.deep, 1.1); if (view === 0) stitch(g, [[4.4, -2], [4, 16], [0.8, 24]], C.stitch, 0.6); });
  g.save(); g.globalAlpha = 0.9; for (const q of [-1, 1]) line(g, [[q * 34, -18], [q * 37.2, 4], [q * 37.4, 24]], C.line, 0.9); g.restore();
}
/** Таз сбоку: отдельная часть под ближней ногой. Начало — сустав бедра. */
export function hips(g, C, k = 1) {
  g.save(); g.scale(k, 1); const p = path([[-19, -24], [17, -24], [19, 2], [18, 22], [4, 32], [-15, 29], [-23.4, 10]]); form(g, p, C, { d: 7, lw: 0, base: C.round[1] }); within(g, p, () => { threads(g, p, [-26, -24, 24, 36], C.dark, { step: 1.35, an: 1.1, a: 0.2, w: 0.45 }); worn(g, C, -12, 6, 9, 18, 0.3); line(g, [[-15, 4], [-3, 11], [-1, -4]], C.deep, 0.9); stitch(g, [[-15, 6], [-3, 13], [1, -4]], C.stitch, 0.6); }); line(g, [[-19, -22], [-23.4, 10], [-15, 29], [2, 32]], C.line, 0.95); line(g, [[17, -22], [19, 2], [18.4, 18]], C.line, 0.95); g.restore();
}
