// Лица. Своя сетка: середина между глаз — (0, 0) чуть выше глаз, подбородок — y = 84, макушка — y = −92, ширина лица около 120.
import { blend, edge, fill, fold, glow, ink, line, oval, path, taper, within, both } from './kit.js';

export const SKIN = { base: '#fce6da', shade: '#eebfae', deep: '#d6968a', light: '#fff6ee', line: '#7d4238', blush: 'rgba(240,120,110,0.34)', none: 'rgba(240,120,110,0)' };
export const SKIN_M = { base: '#f6d9c4', shade: '#dda98f', deep: '#b87a64', light: '#fff0e0', line: '#5f3427', blush: 'rgba(220,110,90,0.12)', none: 'rgba(220,110,90,0)' };

/** Глаз анфас. s — сторона (−1 левый на рисунке), E — { top, mid, low, ring, lash }, man — уже и строже. */
export function eye(g, x, y, s, E, { man = false, open = 1, look = 0 } = {}) {
  g.save(); g.translate(x, y); g.scale(s, 1); const h = (man ? 0.66 : 1) * open, white = path([[-15, 5 * h, 1], [-10, -10 * h], [1, -15 * h], [13, -9 * h], [18, 2 * h, 1], [12, 13 * h], [0, 16 * h], [-10, 12 * h]]);
  fill(g, white, blend(g, 0, -15, 0, 16, '#cfd8ea', '#ffffff', '#f6f8ff')); within(g, white, () => {
    const ix = 1 + look * s, ry = man ? 12.5 : 15.5, rx = man ? 9 : 11.2, iris = oval(ix, man ? -0.5 : 0.5, rx, ry); fill(g, iris, blend(g, 0, -ry, 0, ry, E.top, E.mid, E.low)); within(g, iris, () => { fill(g, oval(ix, ry * 0.72, rx * 0.8, ry * 0.42), E.glow); for (let k = 0; k < 9; k++) { const a = 0.35 + k * 0.3; line(g, [[ix + Math.cos(a) * rx * 0.45, Math.sin(a) * ry * 0.45], [ix + Math.cos(a) * rx * 0.86, Math.sin(a) * ry * 0.86]], E.ray, 0.7); } });
    ink(g, iris, E.ring, 2); fill(g, oval(ix, man ? -1 : 0, rx * 0.42, ry * 0.46), E.ring); g.globalAlpha = 0.42; fill(g, path([[-18, -20], [20, -20], [20, -6 * h], [4, -9 * h], [-12, -4 * h], [-18, 4]]), E.lash); g.globalAlpha = 1;
    fill(g, oval(ix - 4.2 * s, -6.2 * h, man ? 2.2 : 3.5, man ? 2.8 : 4.4), '#ffffff'); fill(g, oval(ix + 4 * s, 6.4 * h, man ? 1.1 : 1.9), 'rgba(255,255,255,0.92)');
  });
  const w = man ? 2.6 : 4.2; fill(g, path([[-17, 6 * h, 1], [-11, -11 * h], [1, -16.5 * h], [14, -10.5 * h], [20, 1.5 * h], [man ? 21 : 26, man ? 0 : -4, 1], [18, 5 * h, 1], [12, -6 * h], [1, -15 * h + w], [-9, -8 * h + w * 0.4]]), E.lash);
  if (!man) { fill(g, taper([[15, -8], [21, -11], [25, -15]], 1.7, 0.2, 0.9), E.lash); fill(g, taper([[10, -12], [15, -16], [18, -20]], 1.4, 0.2, 0.9), E.lash); fill(g, taper([[18, -3], [24, -5], [29, -9]], 1.6, 0.2, 0.9), E.lash); line(g, [[17, 6], [11, 14], [3, 17]], E.lash, 1.5); line(g, [[12, 14], [14, 18]], E.lash, 1.1); line(g, [[6, 16.5], [7, 20]], E.lash, 1); }
  else line(g, [[16, 5], [9, 10.5], [-2, 11.5]], E.lash, 1.1);
  line(g, [[-11, -16 * h - 1], [1, -21.5 * h - (man ? 1.5 : 0)], [15, -16 * h - 1]], E.crease, 1.3); g.restore();
}
/** Бровь: s — сторона, tilt — выше внешний край (плюс) или внутренний (минус). */
export const brow = (g, x, y, s, c, w = 2.4, tilt = 0, len = 17) => fill(g, taper([[x - s * len, y + tilt * 0.6 + 1], [x - s * 2, y - 4], [x + s * len, y + 3 - tilt]], w, 0.3, 0.5), c);

const FRONT = both([[0, -92], [44, -74], [62, -28], [60, 14], [51, 46], [27, 73], [0, 84]]), FRONT_M = both([[0, -92], [44, -74], [60, -28], [58, 14], [53, 46], [32, 73], [11, 86], [0, 88]]);
/** Лицо анфас без волос. mouth: 'smile' | 'calm' | 'shy'. */
export function front(g, S, E, { man = false, mouth = 'calm', brows = E.brow, tilt = 0, eyes = 1 } = {}) {
  const F = path(man ? FRONT_M : FRONT); for (const s of [-1, 1]) { const ear = path([[s * 57, -6], [s * 66, -12], [s * 72, -2], [s * 68, 18], [s * 60, 27], [s * 55, 20]]); fill(g, ear, S.base); line(g, [[s * 61, -4], [s * 67, 2], [s * 62, 16]], S.deep, 1.8); ink(g, ear, S.line, 2.2); }
  fill(g, F, blend(g, 0, -60, 0, 88, S.base, S.base, S.base)); within(g, F, () => {
    g.globalAlpha = 0.5; edge(g, F, S.shade, -9, -4); g.globalAlpha = 1; for (const s of [-1, 1]) fill(g, oval(s * 38, 34, 20, 12), glow(g, s * 38, 34, 20, S.blush, S.none)); if (!man) for (const s of [-1, 1]) for (let k = -1; k < 2; k++) line(g, [[s * 40 + k * 5 + 2, 30], [s * 40 + k * 5 - 2, 37]], 'rgba(225,95,90,0.35)', 1);
  }); ink(g, F, S.line, 2.4);
  for (const s of [-1, 1]) { eye(g, s * (man ? 27 : 29), man ? 6 : 9, s, E, { man, open: eyes }); brow(g, s * (man ? 27 : 29), man ? -17 : -25, s, brows, man ? 3.6 : 2.2, tilt, man ? 20 : 16); }
  if (man) { fill(g, path([[2, 12], [6, 34], [10, 41, 1], [1, 44], [-1, 40]]), S.shade); line(g, [[-5, 41], [0, 45], [7, 42]], S.line, 1.7); } else { fill(g, path([[1, 33], [6, 40, 1], [0, 43]]), S.deep); fill(g, oval(-2, 35, 1.8, 3), S.light); }
  const M = { smile: () => { const m = path([[-12, 56, 1], [0, 59], [12, 55, 1], [6, 66], [-1, 69], [-8, 65]]); fill(g, m, '#a8434a'); within(g, m, () => { fill(g, oval(0, 69, 7, 5), '#ee8d86'); fill(g, path([[-12, 54], [12, 53], [9, 59], [-9, 59.5]]), '#ffffff'); }); ink(g, m, S.line, 1.9); }, calm: () => { line(g, [[-11, 63], [0, 64.5], [12, 62]], S.line, 2.2); line(g, [[-4, 70], [4, 70]], S.shade, 2); }, shy: () => { line(g, [[-8, 61], [-3, 63.5], [1, 61.5], [5, 63.5], [9, 60.5]], S.line, 2); line(g, [[-3, 68], [4, 68]], S.shade, 2); } }; M[mouth]();
}
const SIDE = [[-6, -92], [34, -78], [50, -42], [51, -18], [47, -2], [51, 14], [60, 31], [59, 36], [52, 41], [52, 50], [54, 55], [51.5, 58.5], [52, 63], [48.5, 69], [47, 78], [37, 86], [18, 80], [-10, 60], [-22, 40], [-46, 26], [-64, -16], [-46, -70]];
const SIDE_M = [[-6, -92], [36, -78], [51, -42], [52, -20], [48, -4], [54, 12], [64, 32], [62, 38], [54, 42], [54.5, 51], [56, 56], [53, 60], [54, 65], [50.5, 71], [51, 82], [41, 90], [20, 84], [-8, 62], [-22, 40], [-46, 26], [-64, -16], [-46, -70]];
/** Лицо в профиль, смотрит вправо. */
export function side(g, S, E, { man = false, brows = E.brow, tilt = 0 } = {}) {
  const F = path(man ? SIDE_M : SIDE); fill(g, F, S.base); within(g, F, () => { g.globalAlpha = 0.55; edge(g, F, S.shade, 5, -9); g.globalAlpha = 1; fill(g, oval(26, 34, 18, 12), glow(g, 26, 34, 18, S.blush, S.none)); }); ink(g, F, S.line, 2.4);
  g.save(); g.translate(33, man ? 6 : 9); const h = man ? 0.66 : 1, white = path([[-10, 6 * h, 1], [-3, -10 * h], [9, -15 * h, 1], [12, 0], [9, 14 * h, 1], [-2, 14 * h]]); fill(g, white, blend(g, 0, -15, 0, 15, '#d5ddec', '#ffffff')); within(g, white, () => { const ry = man ? 12 : 15, i = oval(8, 0, 6.6, ry); fill(g, i, blend(g, 0, -ry, 0, ry, E.top, E.mid, E.low)); fill(g, oval(8, ry * 0.7, 4.6, ry * 0.36), E.glow); ink(g, i, E.ring, 1.8); fill(g, oval(9, 0, 2.7, ry * 0.45), E.ring); g.globalAlpha = 0.4; fill(g, path([[-12, -18], [14, -18], [14, -7 * h], [-8, -3 * h]]), E.lash); g.globalAlpha = 1; fill(g, oval(6, -6 * h, 2.2, 3.4 * h), '#ffffff'); });
  fill(g, path([[-16, man ? 3 : -1, 1], [-9, -4 * h], [-3, -11.5 * h], [10, -17.5 * h, 1], [12, -13 * h, 1], [0, -8 * h], [-8, 4 * h, 1]]), E.lash); if (!man) { fill(g, taper([[9, -15], [15, -17], [19, -21]], 1.6, 0.2, 0.9), E.lash); line(g, [[-8, 9], [0, 15], [8, 15]], E.lash, 1.4); } line(g, [[-8, -15 * h - 2], [10, -23 * h]], E.crease, 1.3); g.restore();
  fill(g, taper([[18, man ? -13 : -21], [34, man ? -20 : -28], [49, man ? -16 : -26 + tilt]], man ? 3.4 : 2.1, 0.4, 0.5), brows); line(g, [[54, 38], [57, 35]], S.deep, 1.8); line(g, [[54, 55.5], [44, 57.5]], S.line, 2);
  const ear = path([[-14, -6], [-6, -15], [4, -9], [3, 8], [-6, 23], [-13, 16]]); fill(g, ear, S.base); edge(g, ear, S.shade, 3, -3); line(g, [[-8, -6], [-2, -4], [-3, 6], [-8, 12]], S.deep, 1.8); ink(g, ear, S.line, 2.1);
}
export const EYES = {
  aurora: { top: '#123f7d', mid: '#1f8fe6', low: '#6fd6fb', glow: 'rgba(170,240,255,0.75)', ray: 'rgba(190,240,255,0.6)', ring: '#0c2550', lash: '#1b2036', crease: '#b96f62', brow: '#2c6fa8' },
  richard: { top: '#3a2116', mid: '#7f5234', low: '#c39263', glow: 'rgba(240,200,150,0.6)', ray: 'rgba(245,215,170,0.5)', ring: '#22120b', lash: '#201410', crease: '#9a6450', brow: '#3f2719' },
  rachel: { top: '#10306a', mid: '#1492c4', low: '#64e6de', glow: 'rgba(170,255,240,0.75)', ray: 'rgba(200,255,245,0.6)', ring: '#0d2046', lash: '#1d2342', crease: '#bb7568', brow: '#6a8fcf' },
};
