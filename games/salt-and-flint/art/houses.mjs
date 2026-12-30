// Здания: воксельные модели. Клетка 16×16 вокселей, один воксель — один пиксель по высоте и вдоль стены.
import { Pic, P, Vox, mat, hash, rnd, sheet } from './px.mjs';
import './ground.mjs';
const M = {
  steel: mat('st3', 'st2', 'st1', 'st4'), hull: mat('st2', 'st1', 'st0', 'st3'), dark: mat('st1', 'st0', 'night', 'st2'), black: mat('st0', 'night', 'ink'), pale: mat('st5', 'st4', 'st3', 'white'),
  conc: mat('c3', 'c2', 'c1', 'st3'), concD: mat('c2', 'c1', 'c0', 'c3'), side: mat('a2', 'a1', 'a0', 'a3'), sideL: mat('a3', 'a2', 'a1', 'white'), glow: mat('a3', 'a3', 'a2'),
  rust: mat('ru3', 'ru2', 'ru1', 'or'), rustD: mat('ru2', 'ru1', 'ru0', 'ru3'), plum: mat('haze', 'plum', 'dusk', 'mist'), plumD: mat('plum', 'dusk', 'night', 'haze'),
  cy: mat('cyL', 'cy', 'cy'), mg: mat('mgL', 'mg', 'mg'), ye: mat('yeL', 'ye', 'ye'), or: mat('orL', 'or', 'or'), gn: mat('gnL', 'gn', 'gn'), white: mat('white', 'white', 'cyL'), leaf: mat('gn', 'gnD', 'g2', 'gnL'),
  yel: mat('ye', 'yeD', 'orD', 'yeL'), pad: mat('c1', 'c2', 'c0', 'c3'), wood: mat('ru2', 'ru1', 'ru0'), glass: mat('cyL', 'cyD', 'w1', 'cyL'),
};
const pick = (list, ...k) => list[Math.floor(hash(...k) * list.length)];
/** Стена с окнами: per — шаг окон, w и h — размер, from — низ первого ряда, step — между рядами. */
const windows = (m, { per = 6, w = 3, h = 3, from = 4, step = 7, lit = ['ye', 'yeL', 'cy', null, 'ye'], seed = 1, dark = 'ink', top = 999, off = 1, seam = 0 } = {}) => mat(m.top, m.left, m.right, m.edge, (f, a, z) => {
  if (f === 'T') return null; const row = Math.floor((z - from) / step), col = Math.floor((a - off) / per), i = (a - off) - col * per, j = (z - from) - row * step;
  if (z >= from && z < top && i < w && j < h && i >= 0) { const c = pick(lit, col, row, seed, f === 'L' ? 1 : 2); return c === null ? dark : j === 0 && c.length < 3 ? c : c; }
  return seam && z % seam === 0 ? (f === 'L' ? m.right : 'ink') : null;
});
/** Бетонные панели или гофра контейнера. */
const ribs = (m, n = 3) => mat(m.top, m.left, m.right, m.edge, (f, a) => (f !== 'T' && a % n === 0 ? (f === 'L' ? m.right : 'ink') : null));
const panels = (m, n = 8, k = 7) => mat(m.top, m.left, m.right, m.edge, (f, a, z, x, y) => (f === 'T' ? ((x % n === 0 || y % n === 0) ? m.left : null) : a % n === 0 || z % k === 0 ? (f === 'L' ? m.right : 'ink') : null));
const hazard = mat('ye', 'ye', 'yeD', null, (f, a, z, x, y) => (((f === 'T' ? x + y : a + z) >> 1) % 2 ? 'ink' : null));
/** Площадка под зданием. */
function pad(v, n, m = panels(M.pad, 8), lights = true) { v.box(1, 1, 0, n - 2, n - 2, 1, m); if (lights) for (let k = 4; k < n - 3; k += 8) { v.put(k, n - 2, 0, M.glow); v.put(n - 2, k, 0, M.glow); } }
function draw(v, w, h, late) { const p = v.render(w, h); late?.(p); return p.outline('ink'); }
/** Полоса света по двум видимым стенам коробки. */
function trim(v, x, y, z, w, d, m) { for (let i = 0; i < w; i++) v.put(x + i, y + d - 1, z, m); for (let j = 0; j < d; j++) v.put(x + w - 1, y + j, z, m); }
/** Узор на левой (y = d) или правой (x = w) стене строками сверху вниз. */
function sign(v, face, at, a, z, rows, leg) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '.') return; const zz = z + rows.length - 1 - j; if (face === 'L') v.put(a + i, at, zz, leg[ch]); else v.put(at, a + r.length - 1 - i, zz, leg[ch]); })); }
const mast = (v, x, y, z, h, tip = M.mg) => { for (let k = 0; k < h; k++) v.put(x, y, z + k, M.pale); v.put(x, y, z + h, tip); };
const ac = (v, x, y, z) => { v.box(x, y, z, 4, 4, 3, M.steel); v.put(x + 1, y + 1, z + 2, M.black); v.put(x + 2, y + 2, z + 2, M.black); };
const crates = (v, list) => { for (const [x, y, s, m, z = 1] of list) v.box(x, y, z, s, s, s, m); };

export const keep = (() => {
  const v = new Vox(64, 64, 72); pad(v, 64);
  v.chamf(6, 6, 1, 52, 52, 12, 5, panels(M.conc, 9, 6)); trim(v, 6, 6, 10, 52, 52, M.glow); for (let k = 0; k < 5; k++) { v.put(57 - k, 53 + k, 10, M.glow); }
  v.chamf(12, 12, 13, 40, 40, 14, 4, windows(M.hull, { per: 5, w: 3, h: 2, from: 16, step: 5, seed: 4, top: 25 })); v.box(12, 12, 26, 40, 40, 1, M.steel);
  v.chamf(18, 18, 27, 28, 28, 17, 4, windows(M.steel, { per: 5, w: 3, h: 3, from: 30, step: 6, seed: 9, lit: ['cy', 'cyL', 'ye', 'cy', null], top: 41 })); trim(v, 18, 18, 43, 28, 28, M.glow);
  v.chamf(16, 16, 44, 32, 32, 3, 5, M.hull); v.cyl(32, 32, 47, 9, 5, M.side); v.cyl(32, 32, 52, 6, 2, M.sideL); mast(v, 32, 32, 54, 16, M.white);
  // ворота на левой стене и орудия по углам
  v.box(24, 56, 1, 16, 4, 10, M.hull); v.box(27, 59, 1, 10, 1, 8, M.black); sign(v, 'L', 59, 27, 2, ['aaaaaaaaaa', 'a...bb...a', 'a..b..b..a', 'a...bb...a', 'a........a'], { a: M.sideL, b: M.glow });
  for (const [x, y] of [[8, 47], [47, 47], [47, 8]]) { v.cyl(x + 3, y + 3, 13, 4, 4, M.steel); v.cyl(x + 3, y + 3, 17, 2.5, 2, M.side); }
  v.line([13, 52, 16], [13, 59, 16], M.pale); v.line([52, 52, 16], [60, 52, 16], M.pale); v.line([52, 13, 16], [60, 13, 16], M.pale);
  v.box(57, 22, 1, 4, 20, 7, windows(M.hull, { per: 5, from: 3, h: 2, lit: ['or', 'ye'] })); sign(v, 'R', 58, 24, 5, ['mmmmmmmm', 'm..mm..m', 'mmmmmmmm'], { m: M.mg });
  crates(v, [[4, 55, 5, M.rust], [10, 57, 4, M.steel], [55, 57, 5, M.side], [60, 52, 3, M.rust]]); return draw(v, 128, 136);
})();
export const house = (() => {
  const v = new Vox(32, 32, 56); pad(v, 32); const w = (s, m = M.hull) => windows(m, { per: 5, w: 3, h: 3, from: 3, step: 9, seed: s });
  v.box(4, 4, 1, 22, 23, 10, windows(M.plum, { per: 6, w: 3, h: 3, from: 5, step: 9, seed: 3 })); v.box(3, 6, 11, 22, 20, 10, windows(M.steel, { per: 5, w: 3, h: 3, from: 15, step: 9, seed: 5 })); v.box(6, 4, 21, 19, 19, 10, windows(M.plum, { per: 5, w: 3, h: 3, from: 25, step: 9, seed: 6 }));
  trim(v, 3, 6, 20, 22, 20, M.side); trim(v, 4, 4, 10, 22, 23, M.side); trim(v, 6, 4, 30, 19, 19, M.glow);
  v.box(12, 26, 1, 5, 1, 6, M.black); v.box(11, 27, 7, 7, 2, 1, M.mg); ac(v, 8, 7, 31); mast(v, 20, 8, 31, 9); v.box(14, 14, 31, 6, 6, 3, M.dark);
  sign(v, 'R', 26, 5, 13, ['mm', 'mw', 'mm', 'wm', 'mm', 'mw', 'mm'], { m: M.mg, w: M.white }); v.box(26, 15, 1, 3, 5, 4, M.rust); return draw(v, 64, 64);
})();
export const lumber = (() => {
  const v = new Vox(32, 32, 40); pad(v, 32); v.box(3, 3, 1, 14, 13, 12, windows(M.rustD, { per: 6, from: 6, h: 3, lit: ['ye', 'or'] })); v.box(2, 2, 13, 16, 15, 1, M.steel); trim(v, 2, 2, 13, 16, 15, M.side);
  v.box(24, 5, 1, 4, 4, 22, M.yel); v.box(8, 6, 23, 20, 2, 2, hazard); v.line([12, 7, 22], [12, 7, 17], M.pale); v.box(10, 5, 14, 5, 5, 3, M.dark); v.box(23, 4, 20, 6, 6, 4, M.steel); v.put(28, 9, 21, M.cy); v.put(27, 9, 21, M.cy); v.put(28, 8, 21, M.cy);
  const r = rnd(5); for (let k = 0; k < 26; k++) { const x = 15 + r() * 10, y = 17 + r() * 9, z = 1 + Math.max(0, 6 - Math.hypot(x - 20, y - 21)) * 1.1 * r(); v.box(Math.round(x), Math.round(y), Math.round(z), 2 + (r() * 4 | 0), 2 + (r() * 3 | 0), 2, pick([M.rust, M.steel, M.rustD, M.hull], k)); }
  crates(v, [[3, 20, 6, M.rust], [4, 21, 5, M.steel, 7], [9, 25, 4, M.rustD]]); return draw(v, 64, 64);
})();
export const quarry = (() => {
  const v = new Vox(32, 32, 34); pad(v, 32, panels(M.concD, 8), false); for (let k = 0; k < 3; k++) for (let y = 0; y < 14 - k * 4; y++) for (let x = 0; x < 16 - k * 4; x++) v.put(13 + k * 2 + x, 14 + k * 2 + y, 0, [M.concD, M.dark, M.black][k]);
  v.box(3, 3, 1, 15, 9, 10, panels(M.conc, 5, 5)); v.box(3, 3, 11, 15, 9, 1, M.steel); trim(v, 3, 3, 11, 15, 9, M.side); v.box(6, 11, 4, 3, 1, 3, M.ye); v.box(12, 11, 4, 3, 1, 3, M.ye);
  v.box(20, 6, 1, 7, 7, 8, M.yel); v.box(21, 7, 9, 5, 5, 5, M.glass); v.line([24, 12, 11], [22, 20, 18], M.steel, 1); v.line([22, 20, 18], [21, 23, 4], M.pale); v.line([21, 23, 6], [21, 23, 1], M.or);
  crates(v, [[3, 20, 6, M.conc], [4, 26, 4, M.conc], [9, 24, 4, M.conc], [4, 21, 4, M.conc, 7], [26, 26, 4, M.conc]]); return draw(v, 64, 64);
})();
export const mine = (() => {
  const v = new Vox(32, 32, 40); pad(v, 32); v.cyl(13, 13, 1, 11, 6, panels(M.conc, 5, 3)); v.cyl(13, 13, 7, 8.5, 3, M.hull); v.cyl(13, 13, 9, 5, 1, M.or);
  for (const [x, y] of [[5, 5], [21, 5], [5, 21], [21, 21]]) v.line([x, y, 6], [13, 13, 30], M.steel); v.box(11, 11, 27, 5, 5, 4, M.dark); v.put(15, 15, 29, M.mg); v.put(15, 14, 29, M.mg); v.put(14, 15, 29, M.mg); v.line([13, 13, 27], [13, 13, 10], M.pale); trim(v, 11, 11, 27, 5, 5, M.side);
  v.line([18, 20, 6], [27, 27, 2], M.dark, 1); for (let k = 0; k < 4; k++) v.box(19 + k * 2, 21 + k * 2, 7 - k, 2, 2, 2, k % 2 ? M.or : M.rust); crates(v, [[24, 5, 5, M.side], [25, 12, 4, M.rust], [3, 26, 4, M.steel]]); return draw(v, 64, 64);
})();
export const saltern = (() => {
  const v = new Vox(32, 32, 40); pad(v, 32); v.box(3, 3, 1, 12, 14, 13, windows(M.hull, { per: 5, from: 5, step: 6, lit: ['cy', 'cyL', null], h: 2 })); v.box(3, 3, 14, 12, 14, 1, M.steel); trim(v, 3, 3, 14, 12, 14, M.side); mast(v, 6, 6, 15, 7, M.cy);
  v.cyl(22, 10, 1, 7, 3, M.steel); v.cyl(22, 10, 4, 6, 13, M.glass); v.cyl(22, 10, 17, 7, 2, M.steel); for (const [x, y, t] of [[24, 15, 9], [27, 13, 6], [22, 16, 5]]) v.box(x, y, 5, 1, 1, t, M.white);
  const spike = (x, y, t, m) => { v.box(x, y, 1, 3, 3, t - 3, m); v.box(x + 1, y + 1, t - 2, 1, 1, 3, M.white); }; spike(8, 21, 10, M.cy); spike(4, 24, 6, M.cy); spike(12, 25, 8, M.mg); spike(17, 23, 6, M.cy); v.box(22, 21, 1, 7, 7, 5, ribs(M.side, 2)); v.box(23, 22, 5, 5, 5, 1, M.cy); return draw(v, 64, 64);
})();
export const store = (() => {
  const v = new Vox(32, 32, 32); pad(v, 32); v.box(3, 3, 1, 25, 9, 9, ribs(M.steel, 3)); v.box(3, 3, 10, 20, 9, 9, ribs(M.side, 3)); v.box(3, 14, 1, 10, 14, 9, ribs(M.rust, 3)); v.box(5, 14, 10, 8, 12, 8, ribs(M.plum, 3)); v.box(16, 18, 1, 11, 10, 8, ribs(M.hull, 3));
  sign(v, 'L', 27, 18, 3, ['c.c.c', 'ccccc', 'c.c.c'], { c: M.cy }); sign(v, 'L', 12, 14, 13, ['www', 'w.w', 'www'], { w: M.sideL }); crates(v, [[24, 13, 4, M.rust], [18, 20, 4, M.steel, 9], [23, 22, 3, M.yel, 9]]); mast(v, 26, 5, 10, 8); return draw(v, 64, 64);
})();
export const market = (() => {
  const v = new Vox(48, 48, 48); pad(v, 48); const stall = (x, y, w, d, roof, neon) => { v.box(x, y, 1, w, d, 4, M.dark); for (let k = 1; k < w - 1; k++) v.put(x + k, y + d - 1, 5, pick([M.or, M.gn, M.cy, M.ye, M.mg], k, x, y)); for (let k = 1; k < d - 1; k++) v.put(x + w - 1, y + k, 5, pick([M.or, M.gn, M.cy, M.ye], k, x, y, 3)); for (const [i, j] of [[0, 0], [w - 1, 0], [0, d - 1], [w - 1, d - 1]]) v.box(x + i, y + j, 5, 1, 1, 8, M.pale); v.box(x - 1, y - 1, 13, w + 2, d + 2, 2, mat(roof.top, roof.left, roof.right, roof.edge, (f, a, z, i, j) => ((f === 'T' ? i + j * 0 : a) % 4 < 2 ? (f === 'T' ? 'st5' : f === 'L' ? 'st4' : 'st3') : null))); trim(v, x - 1, y - 1, 12, w + 2, d + 2, neon); };
  v.box(4, 4, 1, 26, 11, 16, windows(M.plumD, { per: 6, from: 6, step: 6, lit: ['mg', 'ye', 'cy', null] })); v.box(4, 4, 17, 26, 11, 1, M.steel); trim(v, 4, 4, 17, 26, 11, M.glow); v.box(8, 8, 18, 18, 2, 11, M.dark); sign(v, 'L', 10, 9, 19, ['mmmmmmmmmmmmmmmm', 'm..............m', 'm.cc.c.c.cc.cc.m', 'm.c..ccc.c..c..m', 'm.cc.c.c.cc.cc.m', 'm..............m', 'mmmmmmmmmmmmmmmm'], { m: M.mg, c: M.cy });
  stall(5, 24, 12, 8, M.side, M.mg); stall(24, 30, 12, 9, M.side, M.cy); stall(35, 8, 9, 13, M.side, M.mg); stall(6, 38, 11, 6, M.side, M.cy); crates(v, [[20, 21, 4, M.rust], [40, 28, 5, M.steel], [39, 41, 4, M.rust], [21, 41, 3, M.yel]]); return draw(v, 96, 80);
})();
export const garden = (() => {
  const v = new Vox(48, 48, 8); pad(v, 48, M.concD); for (let k = 0; k < 5; k++) { const y = 4 + k * 9; v.box(3, y, 1, 42, 5, 2, M.steel); for (let x = 4; x < 44; x++) for (let j = 1; j < 4; j++) if (hash(x, j, k) > 0.28) v.put(x, y + j, 3, hash(x, k, 9) > 0.86 ? pick([M.mg, M.or, M.ye], x, k) : M.leaf); if (k < 5) for (let x = 6; x < 44; x += 8) v.put(x, y + 4, 2, M.cy); } trim(v, 1, 1, 0, 46, 46, M.side); return draw(v, 96, 64);
})();
export const farm = (() => {
  const v = new Vox(48, 48, 8); pad(v, 48, M.concD); for (const [x, y, w, d, s] of [[3, 3, 20, 20, 1], [25, 3, 20, 20, 2], [3, 25, 20, 20, 3], [25, 25, 20, 20, 4]]) { v.box(x, y, 1, w, d, 1, M.steel); const goo = mat('gnD', 'gnD', 'gnD', null, (f, a, z, i, j) => { const n = Math.sin(i * 0.7 + s) + Math.cos(j * 0.6 + i * 0.25 + s * 2); return n > 0.9 ? 'gn' : n > 0.2 ? 'gnD' : n < -1.5 ? 'gnL' : 'w1'; }); v.box(x + 2, y + 2, 1, w - 4, d - 4, 1, goo); } v.box(23, 2, 1, 2, 44, 2, M.pale); v.box(2, 23, 1, 44, 2, 2, M.pale); v.box(21, 21, 1, 6, 6, 4, M.side); v.put(26, 26, 4, M.cy); trim(v, 1, 1, 0, 46, 46, M.side); return draw(v, 96, 56);
})();
export const mill = (() => {
  const v = new Vox(32, 32, 76); pad(v, 32); v.chamf(4, 4, 1, 24, 24, 9, 4, windows(M.hull, { per: 6, from: 4, h: 3, lit: ['gn', 'ye', 'gnL'] })); trim(v, 4, 4, 9, 20, 24, M.side); v.cyl(16, 16, 10, 9, 5, M.steel); v.cyl(16, 16, 15, 7, 24, mat('gn', 'gnD', 'w1', null, (f, a, z) => (z % 6 === 0 ? (f === 'L' ? 'st4' : 'st2') : (z + a) % 7 === 0 ? 'gn' : null))); v.cyl(16, 16, 39, 8, 3, M.steel); v.cyl(16, 16, 42, 5, 5, M.side); v.cyl(16, 16, 47, 3, 2, M.gn); mast(v, 16, 16, 49, 8, M.gn);
  v.line([26, 12, 9], [26, 12, 26], M.pale); v.line([26, 12, 26], [22, 14, 28], M.pale); v.line([12, 27, 9], [12, 27, 20], M.pale); v.line([12, 27, 20], [14, 22, 22], M.pale); crates(v, [[2, 26, 4, M.gn], [27, 26, 3, M.rust]]); return draw(v, 64, 96);
})();
export const bakery = (() => {
  const v = new Vox(32, 32, 44); pad(v, 32); v.box(4, 4, 1, 22, 19, 14, windows(M.rustD, { per: 7, w: 5, from: 5, h: 5, step: 30, lit: ['ye', 'yeL'] })); v.box(3, 3, 15, 24, 22, 1, M.dark); v.box(3, 23, 10, 24, 5, 1, mat('mg', 'mgD', 'mgD', null, (f, a, z, x) => ((x >> 1) % 2 ? 'st5' : null))); trim(v, 3, 3, 15, 24, 22, M.side);
  // миска лапши на крыше
  sign(v, 'L', 14, 6, 17, ['...m.....m....', '....m...m.....', '..yyyyyyyyyy..', '.wyywyywyywyw.', 'cccccccccccccc', '.cwwccwwccwwc.', '..cccccccccc..', '....cccccc....'], { m: M.mg, y: M.ye, w: M.white, c: M.or }); v.box(6, 12, 16, 14, 2, 1, M.steel);
  for (const x of [7, 12, 17, 22]) { v.put(x, 27, 9, M.pale); v.put(x, 27, 8, M.or); v.put(x, 27, 7, M.or); } v.box(21, 6, 16, 4, 4, 6, M.steel); v.box(22, 7, 22, 2, 2, 2, M.black); crates(v, [[27, 24, 3, M.rust]]); for (const x of [6, 12, 18]) { v.put(x, 28, 1, M.steel); v.put(x, 28, 2, M.mg); } return draw(v, 64, 64);
})();
export const hunter = (() => {
  const v = new Vox(32, 32, 36); pad(v, 32); v.box(3, 3, 1, 17, 15, 11, windows(M.rustD, { per: 6, from: 4, h: 3, lit: ['or', 'ye', null] })); for (let k = 0; k < 5; k++) v.box(2, 2 + k, 12 + k, 19, 17 - k * 2, 1, k % 2 ? M.steel : M.hull); trim(v, 2, 2, 12, 19, 17, M.side);
  const cage = (x, y, s, z = 1) => { v.box(x, y, z, s, s, s, mat('st1', 'night', 'ink', 'st4', (f, a) => (a % 2 ? (f === 'T' ? 'st1' : 'st3') : null))); v.put(x + s - 1, y + s - 2, z + 2, M.mg); v.put(x + s - 2, y + s - 1, z + 2, M.mg); }; cage(22, 5, 7); cage(23, 14, 6); cage(23, 5, 5, 8); v.line([5, 28, 1], [5, 28, 13], M.pale); v.line([17, 28, 1], [17, 28, 13], M.pale); v.line([5, 28, 13], [17, 28, 13], M.pale); for (const x of [7, 10, 13]) { v.box(x, 28, 8, 2, 1, 4, M.rust); v.put(x, 28, 7, M.mg); } mast(v, 7, 7, 17, 8, M.or); v.box(12, 8, 17, 4, 1, 3, M.pale); return draw(v, 64, 64);
})();
export const fishery = (() => {
  const v = new Vox(32, 32, 34); pad(v, 32); v.box(3, 3, 1, 13, 12, 13, windows(M.hull, { per: 5, from: 5, h: 3, lit: ['cy', 'ye'] })); v.box(2, 2, 14, 15, 14, 1, M.steel); trim(v, 2, 2, 14, 15, 14, M.side); const tank = (x, y, w, d, s) => { v.box(x, y, 1, w, d, 9, mat('cy', 'cyD', 'w1', 'cyL', (f, a, z) => { if (f === 'T') return null; const k = hash(Math.floor((a + s) / 4), Math.floor(z / 3), s); return k > 0.72 && (a + s) % 4 < 3 && z % 3 === 1 ? 'or' : k < 0.2 && z % 3 === 0 && a % 4 === 0 ? 'cyL' : null; })); v.box(x, y, 10, w, d, 1, M.steel); }; tank(19, 4, 10, 10, 2); tank(4, 18, 12, 10, 5);
  v.line([14, 14, 15], [24, 22, 22], M.pale); v.line([24, 22, 22], [24, 22, 9], M.cy); v.box(21, 19, 1, 8, 8, 2, M.dark); v.box(22, 20, 2, 6, 6, 1, M.cy); sign(v, 'L', 15, 5, 15, ['.oooo.o', 'owooooo', '.oooo.o'], { o: M.or, w: M.white }); return draw(v, 64, 64);
})();
export const granary = (() => {
  const v = new Vox(32, 32, 52); pad(v, 32); const silo = (x, y, r, h) => { v.cyl(x, y, 1, r, h, mat('st5', 'st4', 'st2', 'white', (f, a, z) => (z % 8 === 0 ? (f === 'L' ? 'st3' : 'st1') : z % 8 === 4 && a % 5 === 0 ? 'cy' : null))); v.cyl(x, y, 1 + h, r - 1, 2, M.side); v.cyl(x, y, 3 + h, r - 4, 1, M.cy); }; silo(10, 10, 7, 30); silo(23, 11, 6, 22); silo(11, 23, 6, 18); v.box(18, 19, 1, 10, 9, 9, windows(M.hull, { per: 5, from: 4, h: 3, lit: ['cy', 'cyL'] })); v.box(18, 19, 10, 10, 9, 1, M.steel); sign(v, 'L', 27, 20, 5, ['c.c.c', '.ccc.', 'c.c.c'], { c: M.white }); v.line([15, 10, 26], [20, 11, 20], M.pale); return draw(v, 64, 72);
})();
export const chapel = (() => {
  const v = new Vox(32, 32, 76); pad(v, 32); v.box(4, 4, 1, 23, 23, 14, windows(M.plumD, { per: 7, w: 4, from: 5, h: 5, step: 30, lit: ['mg', 'cy', 'mgL'] })); v.box(3, 3, 15, 25, 25, 1, M.plum); trim(v, 3, 3, 15, 25, 25, M.mg); v.chamf(7, 7, 16, 17, 17, 18, 3, windows(M.plum, { per: 5, w: 2, from: 19, h: 5, step: 8, lit: ['cy', 'mg', 'haze'], top: 33 })); trim(v, 7, 7, 33, 17, 17, M.glow); v.cyl(15, 15, 34, 6, 6, M.plumD); v.cyl(15, 15, 40, 4, 3, M.mg); mast(v, 15, 15, 43, 14, M.white);
  // вертикальная вывеска
  v.box(24, 8, 14, 4, 5, 32, M.dark); sign(v, 'R', 27, 9, 17, ['ccc', 'c.c', 'ccc', '...', 'mmm', '.m.', '.m.', '...', 'yyy', 'y.y', 'yyy', '...', 'm.m', 'mmm', 'm.m', '...', 'ccc', 'c..', 'ccc', '...', 'yyy'], { c: M.cy, m: M.mg, y: M.ye }); v.box(12, 26, 1, 7, 1, 8, M.black); v.box(11, 27, 9, 9, 2, 1, M.cy); v.box(13, 28, 0, 5, 3, 1, M.mg); return draw(v, 64, 96);
})();
export const barracks = (() => {
  const v = new Vox(48, 48, 44); pad(v, 48); v.chamf(4, 4, 1, 30, 24, 14, 3, panels(M.conc, 8, 7)); v.box(6, 6, 15, 26, 20, 5, windows(M.hull, { per: 5, from: 17, h: 2, lit: ['ye', 'cy', null] })); trim(v, 6, 6, 19, 26, 20, M.glow); v.box(14, 27, 1, 10, 2, 11, M.side); v.box(16, 28, 1, 6, 1, 8, M.black); sign(v, 'L', 28, 14, 9, ['aaaaaaaaaa', 'a........a'], { a: M.sideL }); for (const y of [7, 17]) sign(v, 'R', 34, y, 3, ['aaaaa', 'abbba', 'abbba', 'aabaa', '.aaa.', '..a..'], { a: M.side, b: M.glow }); ac(v, 9, 9, 20); v.cyl(25, 13, 20, 4, 2, M.steel); v.cyl(25, 13, 22, 2, 3, M.side); mast(v, 11, 20, 20, 12, M.mg);
  // плац с голомишенями
  v.box(4, 31, 1, 40, 13, 1, M.dark); for (const x of [8, 18, 28]) { v.box(x, 34, 2, 3, 3, 1, M.steel); sign(v, 'L', 35, x - 1, 3, ['.mm..', '.mm..', 'mmmm.', '.mm..', '.mm..', 'm..m.'], { m: M.mg }); } v.box(38, 5, 1, 6, 22, 6, ribs(M.rust, 3)); v.box(38, 8, 7, 5, 12, 5, ribs(M.steel, 3)); crates(v, [[38, 34, 5, M.side], [39, 40, 4, M.steel]]); trim(v, 4, 31, 1, 40, 13, M.side); return draw(v, 96, 96);
})();
export const workshop = (() => {
  const v = new Vox(48, 48, 48); pad(v, 48); v.box(4, 4, 1, 40, 25, 18, windows(M.hull, { per: 8, w: 5, from: 11, h: 3, step: 30, lit: ['or', 'ye', 'orL'] })); for (let k = 0; k < 3; k++) for (let s = 0; s < 7; s++) v.box(4 + k * 13 + s, 4, 19 + 0, 13 - s, 25, 1 + s, k === 9 ? M.side : M.steel); trim(v, 4, 4, 18, 40, 25, M.glow); v.box(10, 28, 1, 20, 1, 13, M.black); v.box(8, 28, 14, 24, 2, 2, hazard);
  for (const [x, y, h] of [[8, 8, 17], [15, 8, 13]]) { v.cyl(x, y, 19, 2.5, h, M.rustD); v.cyl(x, y, 19 + h, 2, 1, M.or); }
  // недоделанная машина на плацу
  v.box(12, 33, 1, 18, 4, 4, M.dark); v.box(12, 41, 1, 18, 4, 4, M.dark); v.box(13, 35, 4, 15, 8, 5, M.side); v.box(17, 36, 9, 8, 6, 4, M.steel); v.line([25, 39, 11], [34, 39, 11], M.pale); v.box(36, 32, 1, 4, 4, 26, M.yel); v.box(18, 33, 27, 23, 2, 2, hazard); v.line([21, 34, 26], [21, 38, 15], M.pale); v.put(28, 38, 9, M.or); v.put(27, 42, 9, M.yel); crates(v, [[4, 34, 5, M.rust], [4, 41, 4, M.steel], [41, 40, 4, M.rust]]); return draw(v, 96, 88);
})();
/** Секции стыкуются во все стороны: общего контура нет, шов прячется в панелях. */
function block(h, tall, paint) { const v = new Vox(16, 16, h); paint(v); const p = v.render(32, tall); for (let x = 0; x < 32; x++) for (let y = 0; y < tall; y++) if (p.get(x, y)) { if (y > 0 && !p.get(x, y - 1)) p.set(x, y - 1, 'ink'); break; } return p; }
export const palisade = sheet([0, 1, 2].map((s) => block(26, 40, (v) => {
  const body = [M.rust, M.steel, M.rustD][s], tex = mat(body.top, body.left, body.right, null, (f, a, z) => { if (f === 'T') return null; if (z === 11) return f === 'L' ? 'st1' : 'ink'; if (z < 5 && z > 1) return (a + z) % 6 < 3 ? (f === 'L' ? 'ye' : 'yeD') : 'ink'; const k = hash(a >> 2, z >> 2, s, f === 'L' ? 1 : 2); return k > 0.8 ? (f === 'L' ? body.right : 'ink') : null; });
  v.box(0, 0, 0, 16, 16, 13, tex); v.box(1, 1, 13, 14, 14, 1, M.dark); for (const [x, y] of [[2, 13], [13, 13], [13, 2], [2, 2]]) { v.box(x, y, 13, 1, 1, 7, M.pale); v.put(x, y, 20, M.glow); } for (let k = 2; k < 14; k++) for (const z of [15, 18]) if ((k + s) % 5) { v.put(k, 13, z, M.glow); v.put(13, k, z, M.glow); }
})), 3);
export const wall = sheet([0, 1, 2].map((s) => block(40, 56, (v) => {
  const m = mat('c3', 'c2', 'c1', null, (f, a, z) => { if (f === 'T') return null; if (z === 26) return f === 'L' ? 'a3' : 'a2'; if (z === 25 || z === 27) return f === 'L' ? 'st1' : 'ink'; if (z % 9 === 0 || (a === (s * 5 + (Math.floor(z / 9) % 2) * 8) % 16 && z < 25)) return f === 'L' ? 'c1' : 'c0'; const k = hash(a >> 1, z >> 1, s, f === 'L' ? 1 : 2); return k > 0.95 ? (f === 'L' ? 'c3' : 'c2') : k < 0.05 ? (f === 'L' ? 'c1' : 'c0') : null; });
  v.box(0, 0, 0, 16, 16, 29, m); v.box(0, 0, 29, 16, 16, 1, M.conc); for (const [x, y] of s === 1 ? [[1, 9], [9, 9], [9, 1], [1, 1]] : [[0, 9], [9, 9], [9, 0], [0, 0]]) v.box(x, y, 30, 6, 6, 5, M.steel); if (s === 2) { v.box(5, 15, 8, 6, 1, 7, M.black); v.box(6, 15, 9, 4, 1, 1, M.mg); }
})), 3);
function gate(flip) {
  const v = new Vox(32, 32, 52), B = (x, y, z, w, d, h, m) => (flip ? v.box(y, x, z, d, w, h, m) : v.box(x, y, z, w, d, h, m));
  B(0, 0, 0, 32, 32, 1, panels(M.pad)); B(0, 0, 0, 32, 6, 30, panels(M.conc, 8, 9)); B(0, 26, 0, 32, 6, 30, panels(M.conc, 8, 9)); B(0, 0, 28, 32, 32, 9, panels(M.hull, 8, 9)); B(0, 0, 37, 32, 32, 1, M.steel); for (let k = 0; k < 32; k++) { B(k, 31, 34, 1, 1, 1, M.glow); B(31, k, 34, 1, 1, 1, M.glow); }
  B(31, 6, 26, 1, 20, 2, hazard); B(31, 5, 1, 1, 1, 27, M.glow); B(31, 26, 1, 1, 1, 27, M.glow); for (const [x, y] of [[1, 1], [24, 1], [1, 24], [24, 24], [12, 24], [24, 12]]) B(x, y, 38, 7, 7, 5, M.steel); B(12, 12, 38, 6, 6, 4, M.side); B(14, 14, 42, 2, 2, 4, M.glow);
  for (let k = 0; k < 24; k += 5) { B(k + 3, 7, 1, 2, 1, 1, M.ye); B(k + 3, 24, 1, 2, 1, 1, M.ye); } B(31, 12, 29, 1, 8, 4, M.side); B(31, 14, 30, 1, 4, 2, M.glow); return draw(v, 64, 88);
}
export const gatex = gate(false), gatey = gate(true);
export const tower = (() => {
  const v = new Vox(32, 32, 86); v.box(1, 1, 0, 30, 30, 1, panels(M.pad)); v.chamf(2, 2, 1, 28, 28, 8, 4, panels(M.conc, 7, 6)); v.chamf(5, 5, 9, 22, 22, 38, 4, windows(M.conc, { per: 7, w: 2, from: 16, h: 5, step: 13, lit: ['ye', 'cy', null], seam: 13 })); trim(v, 5, 5, 34, 18, 22, M.side); v.chamf(2, 2, 47, 28, 28, 6, 5, panels(M.hull, 7, 6)); trim(v, 6, 6, 50, 24, 24, M.glow); for (let k = 0; k < 5; k++) v.put(29 - k, 25 + k, 50, M.glow);
  v.cyl(16, 16, 53, 9, 3, M.steel); v.cyl(16, 16, 56, 7, 6, M.side, 5); v.box(13, 22, 57, 2, 9, 2, M.pale); v.box(18, 22, 57, 2, 9, 2, M.pale); v.put(13, 31, 58, M.cy); v.put(14, 31, 58, M.cy); v.put(18, 31, 58, M.cy); v.put(19, 31, 58, M.cy); mast(v, 14, 10, 62, 16, M.white); return draw(v, 64, 112);
})();
export const lookout = (() => {
  const v = new Vox(16, 16, 62); v.box(1, 1, 0, 14, 14, 1, M.pad); for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) v.line([x, y, 1], [x < 8 ? 5 : 10, y < 8 ? 5 : 10, 34], M.steel); for (const z of [10, 20, 29]) { const q = 2 + Math.round((z / 34) * 3); for (let k = q; k <= 15 - q; k++) { v.put(k, 15 - q, z, M.pale); v.put(15 - q, k, z, M.pale); } } v.box(3, 3, 35, 10, 10, 6, windows(M.hull, { per: 4, w: 3, from: 37, h: 2, lit: ['cy', 'cyL'] })); trim(v, 3, 3, 35, 10, 10, M.glow); v.box(3, 3, 41, 10, 10, 1, M.steel); v.cyl(8, 8, 42, 2, 4, M.dark); for (let k = -5; k <= 5; k++) for (let z = 0; z < 8; z++) if (Math.hypot(k, z - 4) < 5) v.put(8 + k, 9 + (Math.hypot(k, z - 4) > 3.4 ? 1 : 0), 46 + z, Math.hypot(k, z - 4) > 3.4 ? M.pale : M.side); v.line([8, 9, 50], [8, 13, 50], M.pale); v.put(8, 14, 50, M.mg); return draw(v, 32, 72);
})();
export const depot = (() => {
  const v = new Vox(32, 32, 30); pad(v, 32, panels(M.concD)); v.box(4, 5, 3, 20, 10, 10, ribs(M.side, 3)); v.box(24, 6, 3, 5, 8, 7, M.steel); v.box(28, 7, 7, 1, 6, 2, M.glass); v.put(28, 6, 4, M.ye); v.put(28, 13, 4, M.ye); for (const x of [6, 12, 24]) { v.box(x, 14, 1, 4, 1, 4, M.black); v.put(x + 1, 15, 2, M.pale); v.put(x + 2, 15, 2, M.pale); } sign(v, 'L', 14, 11, 5, ['.ww.', 'wwww', 'wwww', '.ww.'], { w: M.white }); crates(v, [[5, 20, 6, M.steel], [6, 21, 4, M.rust, 7], [12, 22, 5, M.side], [19, 20, 6, M.rust], [20, 21, 4, M.steel, 7], [26, 24, 4, M.steel]]); v.line([15, 18, 1], [15, 18, 16], M.pale); v.put(15, 18, 17, M.glow); v.put(15, 18, 18, M.glow); return draw(v, 64, 56);
})();

// ------------------------------------------------------------ природа: низ в (16, 44), у скал (16, 24)
const plant = (n, h, z, paint, base) => { const v = new Vox(n, n, z); paint(v); const p = v.render(32, h, 16, base - n / 2 - 1); return p.outline('ink'); };
const heap = (v, cx, cy, r, count, seed, mats, up = 1.2) => { const q = rnd(seed); for (let k = 0; k < count; k++) { const a = q() * 6.28, d = Math.sqrt(q()) * r, x = Math.round(cx + Math.cos(a) * d), y = Math.round(cy + Math.sin(a) * d), z = Math.floor((1 - d / r) * r * up * q()); v.box(x - 1, y - 1, Math.max(0, z), 2 + (q() * 4 | 0), 2 + (q() * 3 | 0), 1 + (q() * 2 | 0), mats[Math.floor(q() * mats.length)]); } };
const JUNK = [M.rust, M.rustD, M.steel, M.hull, M.dark];
export const spruce = sheet([0, 1, 2, 3].map((k) => plant(16, 48, 44, (v) => {
  heap(v, 7.5, 7.5, 6, 16, 40 + k, JUNK, 0.7); const t = [34, 28, 38, 22][k], m = k === 3 ? M.rustD : M.steel; for (const [x, y] of [[4, 4], [11, 4], [4, 11], [11, 11]]) v.line([x, y, 0], [7.5, 7.5, t], m); for (const z of [8, 15, 22]) if (z < t - 5) { const q = Math.round(3.5 * (1 - z / t)); for (let i = -q; i <= q; i++) { v.put(8 + i, 8 + q, z, M.pale); v.put(8 + q, 8 + i, z, M.hull); } }
  if (k === 0) { v.box(3, 8, 24, 10, 1, 1, M.pale); v.put(8, 8, t + 1, M.mg); v.put(8, 8, t + 2, M.mg); v.box(3, 8, 20, 1, 1, 4, M.pale); v.box(12, 8, 20, 1, 1, 4, M.pale); } if (k === 1) { v.box(4, 9, 19, 8, 2, 7, M.dark); v.box(5, 11, 20, 6, 1, 5, M.cy); v.put(8, 8, t + 1, M.cy); } if (k === 2) { v.cyl(8, 8, 30, 4, 2, M.hull); v.put(8, 8, t + 1, M.ye); for (const d of [-4, 4]) v.box(8 + d, 8, 32, 1, 1, 4, M.pale); } if (k === 3) v.line([8, 8, t], [12, 5, t - 4], M.rust);
}, 44)), 4);
export const oak = sheet([0, 1, 2, 3].map((k) => plant(16, 48, 34, (v) => {
  if (k < 2) { heap(v, 7.5, 7.5, 8, 34, 60 + k, JUNK, 1.3); v.box(2, 5, 7 + k, 11, 6, 3, k ? M.side && M.plum : M.rust); v.box(4, 5, 10 + k, 6, 6, 3, M.dark); v.box(4, 10, 11 + k, 6, 1, 1, M.glass); v.put(12, 9, 8 + k, M.ye); v.put(12, 6, 8 + k, M.ye); if (k) { v.line([4, 4, 12], [3, 3, 24], M.pale); v.put(3, 3, 25, M.mg); } }
  if (k === 2) { heap(v, 7.5, 7.5, 7, 22, 62, JUNK, 0.8); for (const z of [2, 9, 16]) v.box(3 + (z === 9 ? 1 : 0), 3 + (z === 16 ? 1 : 0), z, 9, 9, 6, panels(z === 9 ? M.steel : M.rust, 4, 3)); v.put(11, 10, 12, M.cy); }
  if (k === 3) { heap(v, 7.5, 7.5, 7, 18, 63, [M.rustD, M.dark, M.hull], 0.7); v.box(5, 5, 0, 5, 5, 14, M.rustD); v.line([7, 7, 13], [12, 4, 20], M.rustD); v.put(9, 9, 9, M.or); }
}, 44)), 4);
export const palm = sheet([0, 1, 2, 3].map((k) => { const p = new Pic(32, 48), dead = k === 3, trunk = dead ? ['ru1', 'ru2'] : ['mgD', 'mg'], leaf = dead ? ['ru1', 'ru2'] : [['gnD', 'gn', 'gnL'], ['cyD', 'cy', 'cyL'], ['gnD', 'gn', 'gnL']][k]; const h = [32, 27, 36, 24][k], bend = [3, -4, 1, 4][k]; const tx = (t) => 16 + Math.round(bend * t * t), ty = (t) => 43 - Math.round(h * t);
  p.disc(16, 43, 5, 2, 'st1'); p.disc(16, 42, 4, 1.4, 'st2'); for (let j = 0; j <= h; j++) { const t = j / h, x = tx(t), y = ty(t); p.set(x, y, trunk[1]); p.set(x + 1, y, trunk[0]); if (j % 4 === 0) p.set(x - 1, y, trunk[1]); } const cx = tx(1), cy = ty(1);
  for (const [dx, dy, fall] of [[-10, -2, 5], [10, -2, 5], [-7, -6, 2], [7, -6, 2], [-11, 4, 5], [11, 3, 6], [0, -7, 0]].slice(0, dead ? 4 : 7)) { let px = cx, py = cy; const n = 11; for (let i = 1; i <= n; i++) { const t = i / n, x = Math.round(cx + dx * t), y = Math.round(cy + dy * Math.sin(t * 1.6) + fall * t * t); p.line(px, py, x, y, leaf[1]); if (i % 2 === 0 && !dead) { p.set(x, y + 1, leaf[0]); p.set(x - Math.sign(dx || 1), y + 2, leaf[0]); } if (i > 8 && !dead) p.set(x, y, leaf[2]); px = x; py = y; } } if (!dead) { p.disc(cx, cy, 1.5, 1.5, 'white'); p.set(cx + 2, cy + 2, 'ye'); p.set(cx - 2, cy + 2, 'ye'); } return p.outline('ink'); }), 4);
const ruin = (seed, m, glow) => plant(18, 32, 20, (v) => { const q = rnd(seed); for (let k = 0; k < 7; k++) { const w = 4 + (q() * 5 | 0), d = 4 + (q() * 5 | 0), x = 2 + (q() * (13 - w) | 0), y = 2 + (q() * (13 - d) | 0), h = 3 + (q() * 11 | 0); v.box(x, y, 0, w, d, h, m); } for (let k = 0; k < 3; k++) { const x = 4 + (q() * 9 | 0), y = 4 + (q() * 9 | 0); v.box(x, y, 5, 1, 1, 9 + (q() * 5 | 0), M.rust); } if (glow) for (let k = 0; k < 26; k++) { const x = 1 + (q() * 15 | 0), y = 1 + (q() * 15 | 0); for (let z = 14; z >= 0; z--) if (v.at(x, y, z) && !v.at(x, y, z + 1)) { v.put(x, y, z, M.or); v.put(x + 1, y, z, M.ye); break; } } }, 25);
const veined = mat('c3', 'c2', 'c1', 'st3', (f, a, z, x, y) => (f !== 'T' && (Math.round(Math.sin(a * 0.9) * 2) + z) % 6 === 0 ? (f === 'L' ? 'or' : 'orD') : null)), rosy = mat('q3', 'q2', 'q1', 'd4', (f, a, z) => (f !== 'T' && z % 4 === 0 ? (f === 'L' ? 'q1' : 'q0') : null));
export const rock = sheet([ruin(11, panels(M.conc, 5, 5)), ruin(27, panels(M.conc, 5, 5))], 2), sandrock = sheet([ruin(13, rosy), ruin(29, rosy)], 2), ironrock = sheet([ruin(12, veined, true), ruin(35, veined, true)], 2);
/** Большие руины 2×2. */
const crags = (seed, sandy) => { const v = new Vox(32, 32, 50), q = rnd(seed), m = sandy ? rosy : windows(M.conc, { per: 5, w: 2, h: 3, from: 5, step: 7, lit: [null, null, null, null, 'cyD', null, 'ye'], seed, dark: 'c0' }); const spot = [[3, 3, 13, 12, 34], [15, 4, 12, 13, 24], [5, 15, 12, 12, 20], [16, 16, 11, 11, 13]]; for (const [x, y, w, d, h] of spot) { const t = h + (q() * 8 | 0) - 3; for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) { const cut = Math.floor((hash(i >> 2, j >> 2, seed, x) * 7) + (i + j) * 0.25); v.box(x + i, y + j, 0, 1, 1, Math.max(3, t - cut), m); } } heap(v, 24, 24, 7, 20, seed + 5, sandy ? [rosy, M.rustD] : [M.conc, M.concD, M.rustD], 0.5); heap(v, 8, 26, 5, 10, seed + 7, sandy ? [rosy] : [M.conc, M.rustD], 0.5); if (!sandy) for (const [x, y] of [[6, 6], [19, 8], [9, 18]]) v.box(x, y, 14, 1, 1, 26, M.rust); return draw(v, 64, 80); };
export const crag = sheet([crags(3), crags(8), crags(5, true), crags(9, true)], 4);
