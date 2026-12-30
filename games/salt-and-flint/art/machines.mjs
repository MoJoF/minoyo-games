// Машины: бур-пробойник и плазменная мортира. Модель одна, развёрнутая носом вправо-вниз или вправо-вверх. Ось a идёт к носу, b к видимому борту.
import { Pic, Vox, mat, sheet } from './px.mjs';
const M = {
  steel: mat('st3', 'st2', 'st1', 'st4'), hull: mat('st2', 'st1', 'st0', 'st3'), dark: mat('st1', 'st0', 'night', 'st2'), black: mat('st0', 'night', 'ink'), pale: mat('st5', 'st4', 'st3', 'white'), side: mat('a2', 'a1', 'a0', 'a3'), glow: mat('a3', 'a3', 'a2'),
  rust: mat('ru3', 'ru2', 'ru1', 'or'), rustD: mat('ru2', 'ru1', 'ru0', 'ru3'), cy: mat('cyL', 'cy', 'cy'), mg: mat('mgL', 'mg', 'mg'), mgD: mat('mgD', 'mgD', 'plum'), ye: mat('yeL', 'ye', 'ye'), or: mat('orL', 'or', 'or'), orD: mat('or', 'orD', 'orD'), white: mat('white', 'white', 'cyL'),
};
const hazard = mat('ye', 'ye', 'yeD', null, (f, a, z, x, y) => (((f === 'T' ? x + y : a + z) >> 1) % 2 ? 'ink' : null));
/** Построитель в осях машины: n сторона поля, back разворачивает её носом вправо-вверх. */
function rig(n, tall, back) {
  const v = new Vox(n, n, tall), put = (a, b, z, m) => (back ? v.put(b, n - 1 - a, z, m) : v.put(a, b, z, m));
  return {
    v, put, box(a, b, z, la, lb, h, m) { for (let k = 0; k < h; k++) for (let j = 0; j < lb; j++) for (let i = 0; i < la; i++) put(a + i, b + j, z + k, m); },
    /** Точка на рисунке: для вспышек поверх контура. */
    spot: (ox, oy, a, b, z) => { const [x, y] = back ? [b, n - 1 - a] : [a, b]; return [Math.round(ox + x - y), Math.round(oy + (x + y) / 2 - z)]; },
  };
}
/** Гусеница: тёмная лента со светлыми траками, step сдвигает их при езде. */
function track(r, a, b, la, lb, h, step) { for (let k = 0; k < h; k++) for (let j = 0; j < lb; j++) for (let i = 0; i < la; i++) { if ((i === 0 || i === la - 1) && (k === 0 || k === h - 1)) continue; const rim = k === 0 || k === h - 1 || i < 1 || i > la - 2; r.put(a + i, b + j, k, rim ? ((i + (k ? -step : step) + 40) % 4 < 2 ? M.steel : M.black) : (i - 2) % 5 < 3 && k > 0 ? M.hull : M.black); } }
const star = (p, [x, y], big, c, C) => p.rows(x - (big ? 3 : 1), y - (big ? 3 : 1), big ? ['...c...', '.c.C.c.', '..CwC..', 'cCwwwCc', '..CwC..', '.c.C.c.', '...c...'] : ['.C.', 'CwC', '.C.'], { c, C, w: 'white' });

// ------------------------------------------------------------ бур: 48×48, опора (24, 36)
const ram = [0, 1].flatMap((back) => Array.from({ length: 9 }, (_, f) => {
  const r = rig(34, 26, back), step = f >= 1 && f <= 4 ? f - 1 : 0, out = { 5: -2, 6: 3, 7: 1 }[f] ?? 0, spin = f >= 5 ? f * 2 : f, wreck = f === 8;
  if (wreck) {
    r.box(4, 9, 0, 17, 15, 2, M.black); r.box(6, 11, 1, 13, 11, 4, M.rustD); r.box(8, 12, 5, 6, 5, 2, M.dark); r.box(14, 18, 5, 4, 3, 3, M.rust); r.box(5, 20, 1, 12, 3, 2, M.hull); for (let k = 0; k < 8; k++) r.box(22 + k, 13 + (k >> 1), 0, 1, Math.max(1, 6 - (k >> 1) * 2), Math.max(1, 5 - k), k % 3 ? M.steel : M.orD); r.put(9, 15, 7, M.or); r.put(15, 20, 8, M.ye); r.put(12, 21, 5, M.or); return r.v.render(48, 48, 24, 19).outline('ink');
  }
  track(r, 3, 8, 20, 4, 6, step); track(r, 3, 21, 20, 4, 6, step); r.box(4, 12, 2, 18, 9, 4, M.black);
  r.box(4, 10, 6, 17, 13, 5, M.hull); r.box(4, 10, 8, 17, 13, 1, M.side); r.box(20, 10, 6, 2, 13, 5, hazard); r.box(6, 11, 11, 9, 11, 4, M.steel); r.box(7, 12, 15, 7, 9, 1, M.side); r.box(15, 12, 12, 1, 9, 2, M.cy); for (let k = 7; k < 13; k += 2) r.put(k, 21, 12, M.cy);
  for (const b of [11, 19]) { r.box(3, b, 9, 2, 2, 7, M.dark); r.box(3, b, 16, 2, 2, 1, M.or); } r.put(20, 11, 11, M.ye); r.put(20, 21, 11, M.ye);
  for (let a = 0; a < 12 + Math.max(0, out); a++) { const at = 20 + a + Math.min(0, out), q = at < 23 ? 4.6 : Math.max(0.4, 5.4 * (1 - (a - 3 - Math.max(0, out)) / 9.5)); if (at > 33) continue; for (let j = -6; j <= 6; j++) for (let k = -6; k <= 6; k++) { if (j * j + k * k > q * q) continue; const turn = Math.atan2(k, j) / Math.PI * 3 + a * 0.8 + spin; r.put(at, 16 + j, 8 + k, at < 23 ? M.dark : ((turn % 3) + 3) % 3 < 1 ? M.orD : M.pale); } }
  const p = r.v.render(48, 48, 24, 19).outline('ink'); if (f === 6 || f === 7) { const [x, y] = r.spot(24, 19, 32, 16, 8), up = back ? -1 : 1; star(p, [Math.min(44, x), y], f === 6, 'or', 'yeL'); for (const [i, j] of f === 6 ? [[2, -5], [-3, -6], [4, 3], [-1, 6]] : [[3, -3], [-2, -4]]) p.set(Math.min(47, x + i), y + j * up, 'ye'); }
  return p;
}));

// ------------------------------------------------------------ мортира: 64×64, опора (32, 49)
const mortar = [0, 1].flatMap((back) => Array.from({ length: 10 }, (_, f) => {
  const r = rig(42, 44, back), step = f === 1 || f === 2 ? f : 0, charge = { 3: 1, 4: 2, 5: 3, 6: 3 }[f] ?? 0, kick = { 6: 3, 7: 2, 8: 1 }[f] ?? 0, up = f >= 3 && f <= 8;
  if (f === 9) {
    r.box(4, 10, 0, 28, 20, 2, M.black); r.box(6, 12, 2, 22, 15, 3, M.rustD); r.box(10, 14, 5, 9, 9, 4, M.dark); for (let k = 0; k < 14; k++) r.box(18 + k, 19 + (k >> 2), 3 + (k < 6 ? 2 : 0), 1, 6, 5, k % 5 === 0 ? M.mgD : M.hull); for (const a of [6, 24]) r.box(a, 27, 0, 5, 3, 5, M.black); r.put(12, 16, 9, M.or); r.put(17, 21, 9, M.ye); r.put(24, 24, 9, M.mg); r.put(9, 24, 5, M.or); return r.v.render(64, 64, 32, 28).outline('ink');
  }
  for (const b of [9, 27]) track(r, 4, b, 30, 5, 7, step * 2); r.box(5, 14, 3, 28, 13, 4, M.black); r.box(4, 12, 7, 30, 17, 4, M.hull); r.box(4, 12, 9, 30, 17, 1, M.side); r.box(33, 12, 7, 1, 17, 4, hazard);
  if (up) for (const [a, b] of [[1, 8], [35, 8], [1, 30], [35, 30]]) { r.box(a, b, 0, 4, 3, 1, M.pale); r.box(a + 1, b + 1, 1, 1, 1, 9, M.pale); r.box(Math.min(a, 30) + (a < 9 ? 1 : 0), b < 20 ? b + 1 : b - 2, 9, 5, 4, 1, M.steel); }
  r.box(24, 14, 11, 8, 13, 5, M.steel); r.box(31, 15, 13, 1, 11, 2, M.cy); r.box(25, 26, 13, 5, 1, 2, M.cy); r.box(25, 15, 16, 6, 11, 1, M.side);          // кабина
  for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) if (i * i + j * j < 60) { r.put(13 + i, 20 + j, 11, M.steel); r.put(13 + i, 20 + j, 12, i * i + j * j > 40 ? M.glow : M.hull); }
  r.box(8, 13, 13, 10, 3, 9, M.steel); r.box(8, 25, 13, 10, 3, 9, M.steel); r.box(10, 28, 16, 5, 1, 4, M.side);                                              // станина ствола
  const L = 26, dir = [0.62, 0.785]; for (let t = -3; t < L; t += 0.5) { const a = 10 + (t - kick) * dir[0], z = 14 + (t - kick) * dir[1], ring = Math.round(t + 3) % 7 < 2 && t > 0, lit = ring && Math.floor((t + 3) / 7) <= charge && charge > 0, q = ring ? 4.7 : t > L - 3 ? 4.6 : 3.8; for (let j = -5; j <= 5; j++) for (let k = -5; k <= 5; k++) { if (j * j + k * k > q * q) continue; if (t > L - 2 && j * j + k * k < 7) { if (charge > 1) r.put(a - k * dir[1], 20 + j, z + k * dir[0], M.white); continue; } r.put(a - k * dir[1], 20 + j, z + k * dir[0], ring ? (lit ? M.mg : M.mgD) : t > L - 3 ? M.pale : M.steel); } }
  const p = r.v.render(64, 64, 32, 28).outline('ink'), muzzle = r.spot(32, 28, 10 + (L + 2) * dir[0], 20, 14 + (L + 2) * dir[1]);
  if (f === 5) star(p, muzzle, false, 'mg', 'mgL'); if (f === 6) { const [x, y] = muzzle; p.disc(x, y, 6, 6, 'mg').disc(x, y, 4.4, 4.4, 'mgL').disc(x, y, 2.6, 2.6, 'white'); for (const [i, j] of [[8, -6], [-8, -5], [9, 3], [0, -9], [-6, 6]]) p.set(x + i, y + j, 'mgL'); } if (f === 7) { const [x, y] = muzzle; for (const [i, j, q] of [[0, -2, 3], [4, -5, 2], [-4, -5, 2.4]]) p.disc(x + i, y + j, q, q, 'haze'); p.disc(x, y - 2, 1.4, 1.4, 'mist'); }
  return p;
}));

// ------------------------------------------------------------ голограмма над синтезатором: кольцо данных вокруг бака, ось (24, 24)
const sails = Array.from({ length: 4 }, (_, f) => {
  const p = new Pic(48, 48); for (const [rx, ry, y, from, to, way] of [[20, 7, 24, 'gn', 'gnD', 1], [17, 6, 14, 'cy', 'cyD', -1]]) for (let k = 0; k < 96; k++) {
    const a = (k / 96) * Math.PI * 2, x = 24 + Math.cos(a) * rx, z = y + Math.sin(a) * ry, far = Math.sin(a) < 0; if (far && Math.abs(x - 24) < 11) continue; const lit = (((k * way - f * 3) % 12) + 12) % 12; if (lit < 8) p.set(x, z, far ? to : from); if (lit === 2 && !far) p.set(x, z, 'white'); if (lit < 3 && !far) p.set(x, z - 1, from);
  } return p;
});
// ------------------------------------------------------------ голографическое полотнище: крепится левым краем
const flag = Array.from({ length: 4 }, (_, f) => {
  const p = new Pic(20, 16); for (let x = 0; x < 17; x++) { const wave = Math.round(Math.sin((x / 17) * 5 - (f * Math.PI) / 2) * 1.4 * (x / 10)), tall = x > 13 ? 10 - (x - 13) * 2 : 10; for (let j = 0; j < tall; j++) { const y = 3 + wave + j + Math.floor((10 - tall) / 2), edge = j === 0 || j === tall - 1 || x === 0; p.set(x, y, edge ? 'a3' : (j + f) % 3 === 0 ? 'a0' : 'a1'); } }
  const at = (x) => Math.round(Math.sin((x / 17) * 5 - (f * Math.PI) / 2) * 1.4 * (x / 10)); for (const [x, y] of [[6, 5], [7, 6], [8, 7], [7, 8], [6, 9], [5, 7]]) p.set(x, y + at(x) + 1, 'a3'); return p;
});
export const files = { ram: sheet(ram, 9), trebuchet: sheet(mortar, 10), sails: sheet(sails, 4), flag: sheet(flag, 4) };
