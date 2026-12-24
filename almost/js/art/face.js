// Лица. Своя сетка: середина между глаз — (0, 0) чуть выше глаз, подбородок — y = 84, макушка — y = −92, ширина лица около 120.
import { blend, both, dice, dusk, edge, fill, flecks, fold, glow, ink, line, oval, path, soft, taper, within } from './kit.js';

export const SKIN = { base: '#fce6da', shade: '#eebfae', deep: '#d6968a', light: '#fff6ee', line: '#7d4238', blush: 'rgba(240,120,110,0.34)', none: 'rgba(240,120,110,0)' };
export const SKIN_M = { base: '#f6d9c4', shade: '#dda98f', deep: '#b87a64', light: '#fff0e0', line: '#5f3427', blush: 'rgba(220,110,90,0.12)', none: 'rgba(220,110,90,0)' };

/** Глаз анфас. s — сторона (−1 левый на рисунке), E — { top, mid, low, ring, lash }, man — уже и строже. */
export function eye(g, x, y, s, E, { man = false, open = 1, look = 0 } = {}) {
  g.save(); g.translate(x, y); g.scale(s, 1); const h = (man ? 0.66 : 1) * open, white = path([[-15, 5 * h, 1], [-10, -10 * h], [1, -15 * h], [13, -9 * h], [18, 2 * h, 1], [12, 13 * h], [0, 16 * h], [-10, 12 * h]]);
  fill(g, white, blend(g, 0, -15, 0, 16, '#cfd8ea', '#ffffff', '#f6f8ff')); within(g, white, () => {
    const ix = 1 + look * s, ry = man ? 12.5 : 15.5, rx = man ? 9 : 11.2, iris = oval(ix, man ? -0.5 : 0.5, rx, ry); fill(g, iris, blend(g, 0, -ry, 0, ry, E.top, E.mid, E.low)); within(g, iris, () => { fill(g, oval(ix, ry * 0.72, rx * 0.8, ry * 0.42), E.glow); for (let k = 0; k < 26; k++) { const a = k * 0.2417, u = 0.44 + (k % 3) * 0.05, v = 0.74 + (k * 7 % 5) * 0.045; line(g, [[ix + Math.cos(a) * rx * u, Math.sin(a) * ry * u], [ix + Math.cos(a) * rx * v, Math.sin(a) * ry * v]], k % 2 ? E.ray : E.ring, k % 2 ? 0.8 : 0.45); } dusk(g, ix, -ry * 0.75, rx * 1.2, ry * 0.7, E.ring, 0.75); });
    ink(g, iris, E.ring, 2); fill(g, oval(ix, man ? -1 : 0, rx * 0.42, ry * 0.46), E.ring); g.globalAlpha = 0.42; fill(g, path([[-18, -20], [20, -20], [20, -6 * h], [4, -9 * h], [-12, -4 * h], [-18, 4]]), E.lash); g.globalAlpha = 1;
    fill(g, oval(ix - 4.2 * s, -6.2 * h, man ? 2.2 : 3.5, man ? 2.8 : 4.4), '#ffffff'); fill(g, oval(ix + 4 * s, 6.4 * h, man ? 1.1 : 1.9), 'rgba(255,255,255,0.92)'); fill(g, path([[ix + 1.5 * s, -9.5 * h, 1], [ix + 5.5 * s, -8.4 * h, 1], [ix + 5 * s, -6 * h, 1], [ix + 1.2 * s, -7 * h, 1]]), 'rgba(255,255,255,0.55)');
    fill(g, oval(-13.5, 4 * h, 2.4, 1.8), 'rgba(240,160,150,0.55)'); line(g, [[-12, 11.5 * h], [0, 15.4 * h], [12, 12 * h]], 'rgba(235,170,160,0.7)', 1.6);
  });
  const w = man ? 2.6 : 4.2; fill(g, path([[-17, 6 * h, 1], [-11, -11 * h], [1, -16.5 * h], [14, -10.5 * h], [20, 1.5 * h], [man ? 21 : 26, man ? 0 : -4, 1], [18, 5 * h, 1], [12, -6 * h], [1, -15 * h + w], [-9, -8 * h + w * 0.4]]), E.lash);
  if (!man) { fill(g, taper([[15, -8], [21, -11], [25, -15]], 1.7, 0.2, 0.9), E.lash); fill(g, taper([[10, -12], [15, -16], [18, -20]], 1.4, 0.2, 0.9), E.lash); fill(g, taper([[18, -3], [24, -5], [29, -9]], 1.6, 0.2, 0.9), E.lash); line(g, [[17, 6], [11, 14], [3, 17]], E.lash, 1.5); line(g, [[12, 14], [14, 18]], E.lash, 1.1); line(g, [[6, 16.5], [7, 20]], E.lash, 1); }
  else line(g, [[16, 5], [9, 10.5], [-2, 11.5]], E.lash, 1.1);
  line(g, [[-11, -16 * h - 1], [1, -21.5 * h - (man ? 1.5 : 0)], [15, -16 * h - 1]], E.crease, 1.3); g.restore();
}
/** Бровь: s — сторона, tilt — выше внешний край (плюс) или внутренний (минус). */
export function brow(g, x, y, s, c, w = 2.4, tilt = 0, len = 17) {
  const at = (t) => [x + s * len * (t * 2 - 1), y + (1 - t) * (tilt * 0.6 + 1) + t * (3 - tilt) - Math.sin(t * Math.PI) * 5]; g.globalAlpha = 0.8; fill(g, taper([at(0), at(0.45), at(1)], w, 0.3, 0.5), c); g.globalAlpha = 0.75; for (let k = 0; k < 15; k++) { const [a, b] = at(k / 15); line(g, [[a, b + w * 0.7], [a + s * (3 + k * 0.12), b - w * (0.9 - k * 0.05)]], c, 0.7); } g.globalAlpha = 1;
}

const FRONT = both([[0, -92], [44, -74], [62, -28], [60, 14], [51, 46], [27, 73], [0, 84]]), FRONT_M = both([[0, -92], [44, -74], [60, -28], [58, 14], [53, 46], [32, 73], [11, 86], [0, 88]]);
/** Лицо анфас без волос. mouth: 'smile' | 'calm' | 'shy'. */
export function front(g, S, E, { man = false, mouth = 'calm', brows = E.brow, tilt = 0, eyes = 1 } = {}) {
  const F = path(man ? FRONT_M : FRONT); for (const s of [-1, 1]) { const ear = path([[s * 57, -6], [s * 66, -12], [s * 72, -2], [s * 68, 18], [s * 60, 27], [s * 55, 20]]); fill(g, ear, S.base); line(g, [[s * 61, -4], [s * 67, 2], [s * 62, 16]], S.deep, 1.8); soft(g, ear, S.shade, -s * 4, -2, 0.6, 4); line(g, [[s * 60, 6], [s * 63.5, 9], [s * 60.5, 15]], S.deep, 1.3); ink(g, ear, S.line, 1.8); }
  fill(g, F, blend(g, 0, -60, 0, 88, S.base, S.base, S.base)); within(g, F, () => {
    soft(g, F, S.shade, -17, -6, 0.62, 9); soft(g, F, S.shade, 7, -3, 0.35, 5); soft(g, F, S.light, 9, 4, 0.3, 4); dusk(g, 0, 90, 34, 14, S.shade, 0.55); dusk(g, 0, 26, 9, 20, S.shade, man ? 0.3 : 0.16); fill(g, oval(-3, 22, 2.2, 12), glow(g, -3, 22, 12, 'rgba(255,255,255,0.5)', 'rgba(255,255,255,0)')); for (const s of [-1, 1]) dusk(g, s * (man ? 25 : 28), man ? -4 : -6, 22, 10, S.shade, man ? 0.4 : 0.28); for (const s of [-1, 1]) fill(g, oval(s * 38, 34, 20, 12), glow(g, s * 38, 34, 20, S.blush, S.none)); if (!man) for (const s of [-1, 1]) for (let k = -1; k < 2; k++) line(g, [[s * 40 + k * 5 + 2, 30], [s * 40 + k * 5 - 2, 37]], 'rgba(225,95,90,0.35)', 1);
  }); ink(g, F, S.line, 1.9);
  for (const s of [-1, 1]) { eye(g, s * (man ? 27 : 29), man ? 6 : 9, s, E, { man, open: eyes }); brow(g, s * (man ? 27 : 29), man ? -17 : -25, s, brows, man ? 3.6 : 2.2, tilt, man ? 20 : 16); }
  if (man) { fill(g, path([[2, 12], [6, 34], [10, 41, 1], [1, 44], [-1, 40]]), S.shade); line(g, [[-5, 41], [0, 45], [7, 42]], S.line, 1.7); } else { fill(g, path([[1, 33], [6, 40, 1], [0, 43]]), S.deep); fill(g, oval(-2, 35, 1.8, 3), S.light); }
  const M = { smile: () => { dusk(g, 0, 75, 9, 4, S.deep, 0.35); const m = path([[-12, 56, 1], [0, 59], [12, 55, 1], [6, 66], [-1, 69], [-8, 65]]); fill(g, m, '#a8434a'); within(g, m, () => { fill(g, oval(0, 69, 7, 5), '#ee8d86'); fill(g, path([[-12, 54], [12, 53], [9, 59], [-9, 59.5]]), '#ffffff'); }); ink(g, m, S.line, 1.9); }, calm: () => { fill(g, path([[-10, 63, 1], [-4, 60.6], [0, 61.6], [4, 60.6], [11, 62.4, 1], [6, 67], [0, 68.4], [-6, 67]]), man ? 'rgba(196,112,96,0.42)' : S.blush); line(g, [[-11, 63], [0, 64.5], [12, 62]], S.line, 1.9); dusk(g, 0, 72, 9, 4, S.deep, 0.35); }, shy: () => { fill(g, path([[-8, 61, 1], [-3, 59.6], [1, 60.4], [5, 59.4], [9, 60.5, 1], [4, 65.6], [-3, 65.8]]), 'rgba(232,120,116,0.45)'); line(g, [[-8, 61], [-3, 63.5], [1, 61.5], [5, 63.5], [9, 60.5]], S.line, 2); line(g, [[-3, 68], [4, 68]], S.shade, 2); } }; M[mouth]();
}
const SIDE = [[-6, -92], [34, -78], [50, -42], [51, -18], [47, -2], [51, 14], [60, 31], [59, 36], [52, 41], [52, 50], [54, 55], [51.5, 58.5], [52, 63], [48.5, 69], [47, 78], [37, 86], [18, 80], [-10, 60], [-22, 40], [-46, 26], [-64, -16], [-46, -70]];
const SIDE_M = [[-6, -92], [36, -78], [51, -42], [52, -20], [48, -4], [54, 12], [64, 32], [62, 38], [54, 42], [54.5, 51], [56, 56], [53, 60], [54, 65], [50.5, 71], [51, 82], [41, 90], [20, 84], [-8, 62], [-22, 40], [-46, 26], [-64, -16], [-46, -70]];
/** Лицо в профиль, смотрит вправо. */
export function side(g, S, E, { man = false, brows = E.brow, tilt = 0 } = {}) {
  const F = path(man ? SIDE_M : SIDE); fill(g, F, S.base); within(g, F, () => { soft(g, F, S.shade, 12, -15, 0.66, 9); soft(g, F, S.light, -5, 2, 0.4, 4); dusk(g, 30, -6, 20, 10, S.shade, 0.3); dusk(g, -4, 40, 26, 34, S.shade, 0.5); fill(g, oval(26, 34, 18, 12), glow(g, 26, 34, 18, S.blush, S.none)); }); ink(g, F, S.line, 1.9);
  fill(g, path([[53, 52, 1], [54.5, 55], [51.5, 58.5], [47, 57.5, 1]]), 'rgba(226,116,108,0.4)'); g.save(); g.translate(33, man ? 6 : 9); const h = man ? 0.66 : 1, white = path([[-10, 6 * h, 1], [-3, -10 * h], [9, -15 * h, 1], [12, 0], [9, 14 * h, 1], [-2, 14 * h]]); fill(g, white, blend(g, 0, -15, 0, 15, '#d5ddec', '#ffffff')); within(g, white, () => { const ry = man ? 12 : 15, i = oval(8, 0, 6.6, ry); fill(g, i, blend(g, 0, -ry, 0, ry, E.top, E.mid, E.low)); fill(g, oval(8, ry * 0.7, 4.6, ry * 0.36), E.glow); for (let k = 0; k < 12; k++) { const a = k * 0.5236; line(g, [[8 + Math.cos(a) * 3, Math.sin(a) * ry * 0.48], [8 + Math.cos(a) * 5.2, Math.sin(a) * ry * 0.8]], E.ray, 0.7); } dusk(g, 8, -ry * 0.8, 9, ry * 0.7, E.ring, 0.7); ink(g, i, E.ring, 1.8); fill(g, oval(9, 0, 2.7, ry * 0.45), E.ring); g.globalAlpha = 0.4; fill(g, path([[-12, -18], [14, -18], [14, -7 * h], [-8, -3 * h]]), E.lash); g.globalAlpha = 1; fill(g, oval(6, -6 * h, 2.2, 3.4 * h), '#ffffff'); });
  fill(g, path([[-16, man ? 3 : -1, 1], [-9, -4 * h], [-3, -11.5 * h], [10, -17.5 * h, 1], [12, -13 * h, 1], [0, -8 * h], [-8, 4 * h, 1]]), E.lash); if (!man) { fill(g, taper([[9, -15], [15, -17], [19, -21]], 1.6, 0.2, 0.9), E.lash); line(g, [[-8, 9], [0, 15], [8, 15]], E.lash, 1.4); } line(g, [[-8, -15 * h - 2], [10, -23 * h]], E.crease, 1.3); g.restore();
  fill(g, taper([[18, man ? -13 : -21], [34, man ? -20 : -28], [49, man ? -16 : -26 + tilt]], man ? 3.4 : 2.1, 0.4, 0.5), brows); line(g, [[54, 38], [57, 35]], S.deep, 1.8); line(g, [[54, 55.5], [44, 57.5]], S.line, 2);
  const ear = path([[-14, -6], [-6, -15], [4, -9], [3, 8], [-6, 23], [-13, 16]]); fill(g, ear, S.base); edge(g, ear, S.shade, 3, -3); line(g, [[-8, -6], [-2, -4], [-3, 6], [-8, 12]], S.deep, 1.8); ink(g, ear, S.line, 2.1);
}
export const EYES = {
  aurora: { top: '#123f7d', mid: '#1f8fe6', low: '#6fd6fb', glow: 'rgba(170,240,255,0.75)', ray: 'rgba(190,240,255,0.6)', ring: '#0c2550', lash: '#1b2036', crease: '#b96f62', brow: '#2c6fa8' },
  richard: { top: '#3a2116', mid: '#7f5234', low: '#c39263', glow: 'rgba(240,200,150,0.6)', ray: 'rgba(245,215,170,0.5)', ring: '#22120b', lash: '#201410', crease: '#9a6450', brow: '#3f2719' },
  rachel: { top: '#10306a', mid: '#1492c4', low: '#64e6de', glow: 'rgba(170,255,240,0.75)', ray: 'rgba(200,255,245,0.6)', ring: '#0d2046', lash: '#1d2342', crease: '#bb7568', brow: '#6a8fcf' },
};

/** Закрытые глаза: кожа поверх глаз и ресницы. Показывается на миг, когда герой моргает. view 2 — в профиль. */
export function lids(g, S, E, { man = false, view = 0 } = {}) {
  const one = (x, y, s, w) => { g.save(); g.translate(x, y); g.scale(s, 1); const h = man ? 0.7 : 1, p = path([[-19 * w, 2], [-10 * w, -15 * h], [2, -19 * h], [16 * w, -13 * h], [23 * w, 0], [14 * w, 16 * h], [0, 20 * h], [-13 * w, 14 * h]]); fill(g, p, S.base); within(g, p, () => { dusk(g, 2, -14 * h, 24, 14, S.shade, 0.7); dusk(g, 0, 12 * h, 22, 10, S.shade, 0.35); }); fill(g, taper([[-15 * w, 5 * h], [0, 11 * h], [20 * w, 4 * h]], man ? 1.7 : 2.6, 0.6, 0.4), E.lash); if (!man) for (const [a, b] of [[8, 5], [14, 6], [19, 8]]) line(g, [[a * w, 9 * h - a * 0.1], [a * w + b * 0.7, 9 * h + b * 0.5]], E.lash, 1.4); line(g, [[-11 * w, -4 * h], [1, -1 * h], [15 * w, -5 * h]], E.crease, 1.1); g.restore(); };
  if (view === 2) one(36, man ? 6 : 9, 1, 0.72); else for (const s of [-1, 1]) one(s * (man ? 27 : 29), man ? 6 : 9, s, 1);
}
/** Открытый рот: герой зовёт. */
export function talk(g, S, man = false) { const y = man ? 64 : 62; fill(g, oval(0, y + 1, 17, 12), S.base); dusk(g, 0, y + 13, 12, 5, S.shade, 0.6); const m = path([[-10, y - 5], [0, y - 7], [10, y - 5.5], [9, y + 5], [0, y + 10], [-8.5, y + 5]]); fill(g, m, '#7c2a34'); within(g, m, () => { fill(g, oval(0, y + 9, 7.5, 5), '#e27f7a'); fill(g, path([[-12, y - 9], [12, y - 9], [9, y - 2.6], [-9, y - 2.4]]), '#ffffff'); }); ink(g, m, S.line, 1.8); }
/** Части головы, одинаковые у всех героев. */
export const HEAD = (S, E, o) => (view) => [{ id: 'lids', box: view === 2 ? [12, -14, 62, 32] : [-58, -14, 58, 32], q: 0.56, paint: (g) => lids(g, S, E, { ...o, view }) }, ...(view === 0 ? [{ id: 'talk', box: [-19, 48, 19, 80], q: 0.6, paint: (g) => talk(g, S, o.man) }] : [])];
export { dice, flecks };
