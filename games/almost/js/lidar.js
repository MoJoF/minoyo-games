// Лидар: луч идёт по той же карте, что и ноги, и там, где он во что-то упёрся, остаётся светящаяся точка. Точки копятся по кругу: новые стирают старые.
// Сеть знает только, включён ли у игрока лидар и куда он смотрит: точки каждый считает сам.
import { CELL, floorAt } from './map.js';
import { shape, spin } from './stuff.js';

export const MOST = 42000, EACH = 5;   // точек в запасе; чисел на точку: место (3), когда появилась, вид (0 стены, 1 вещи, 2 люди, 3 маяк)
/** Кто стоит: голова, туловище, руки, ноги. u — поперёк луча, v — от пола, метров. Возвращает, насколько это место выпукло к лучу; 0 — мимо. */
const body = (u, v) => {
  u = Math.abs(u); const h = 1 - (u / 0.13) ** 2 - ((v - 1.72) / 0.19) ** 2, w = 0.27 - (v - 0.86) * 0.05, round = (x, r) => Math.sqrt(Math.max(0, 1 - (x / r) ** 2)); if (h > 0) return 0.01 + 0.15 * Math.sqrt(h); if (v > 0.86 && v < 1.55 && u < w) return 0.01 + 0.14 * round(u, w);
  if (v > 0.72 && v < 1.42 && u > 0.29 && u < 0.38) return 0.01 + 0.05 * round(u - 0.335, 0.045); return v <= 0.9 && v > 0 && u > 0.03 && u < 0.17 ? 0.01 + 0.08 * round(u - 0.1, 0.07) : 0;
};

export function createLidar(m) {
  const data = new Float32Array(MOST * EACH), near = new Map(); let at = 0, count = 0, from = 0, to = 0;
  // вещи разложены по клеткам: луч спрашивает только о тех, мимо которых проходит
  const put = (o, x, z, r) => { for (let j = Math.floor((z - r) / CELL); j <= (z + r) / CELL; j++) for (let i = Math.floor((x - r) / CELL); i <= (x + r) / CELL; i++) { const c = j * m.w + i; if (!near.has(c)) near.set(c, []); near.get(c).push(o); } };
  for (const s of m.solids) { const q = shape(s), a = s.a || 0; if (q.h < 0.05) continue; put({ kind: 1, x: s.x, z: s.z, y: s.y, w: q.w / 2, h: q.h, d: q.d / 2, c: Math.cos(a), s: Math.sin(a), flat: !s.t && !s.r }, s.x, s.z, Math.hypot(q.w, q.d) / 2); }
  for (const p of m.props) if (p.kind.startsWith('odd') || p.kind === 'mast') put({ kind: p.kind === 'mast' ? 3 : 2, x: p.x, z: p.z, y: floorAt(m, p.x, p.z) }, p.x, p.z, 0.4);
  /** Сколько метров до вещи o по лучу; вне её — бесконечность. */
  function hit(o, x, y, z, dx, dy, dz) {
    if (o.kind > 1) { const l = Math.hypot(dx, dz); if (l < 0.05) return 1e9; const t = ((o.x - x) * dx + (o.z - z) * dz) / (l * l), u = ((o.x - x) * dz - (o.z - z) * dx) / l, v = y + dy * t - o.y; if (t < 0.1) return 1e9; if (o.kind === 3) return Math.abs(u) < 0.12 && v > 0 && v < 1.5 ? t : 1e9; const q = body(u, v); return q ? Math.max(0.05, t - q / l) : 1e9; }
    const X = x - o.x, Z = z - o.z, px = X * o.c + Z * o.s, pz = -X * o.s + Z * o.c, vx = dx * o.c + dz * o.s, vz = -dx * o.s + dz * o.c; let a = 0.05, b = 1e9; for (const [p, v, lo, hi] of [[px, vx, -o.w, o.w], [y - o.y, dy, 0, o.h], [pz, vz, -o.d, o.d]]) { if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) return 1e9; continue; } const s = (lo - p) / v, e = (hi - p) / v; a = Math.max(a, Math.min(s, e)); b = Math.min(b, Math.max(s, e)); } return a < b ? a : 1e9;
  }
  /** Луч из точки: [метров, вид] или null. */
  function cast(dr, x, y, z, dx, dy, dz, max = 26) {
    let i = Math.floor(x / CELL), j = Math.floor(z / CELL), t = 0; const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ti = dx ? CELL / Math.abs(dx) : 1e9, tj = dz ? CELL / Math.abs(dz) : 1e9; let ni = dx ? (dx > 0 ? (i + 1) * CELL - x : x - i * CELL) / Math.abs(dx) : 1e9, nj = dz ? (dz > 0 ? (j + 1) * CELL - z : z - j * CELL) / Math.abs(dz) : 1e9, best = 1e9, kind = 0;
    while (t < max) {
      if (i < 0 || j < 0 || i >= m.w || j >= m.h) return null; const c = j * m.w + i, e = Math.min(ni, nj), Y = y + dy * t, y1 = y + dy * e, door = m.doorAt[c] && !(dr && dr[m.doorAt[c] - 1]?.k > 0.6);
      if ((m.wall[c] && (!m.top[c] || Y < m.y[c] + m.top[c] / 10)) || (door && Y < m.y[c] + 2.1) || (m.low[c] && Y > m.y[c] + m.low[c] / 10)) return best < t ? [best, kind] : [t, 0];
      for (const o of near.get(c) || []) { const h = hit(o, x, y, z, dx, dy, dz); if (h < best) { best = h; kind = o.kind; } } if (best <= e) return best < max ? [best, kind] : null;
      const f = m.y[c] + (m.rise[c] ? 0 : 0); if (y1 < f && dy < 0) return [(f - y) / dy, 0]; if (y1 > m.roof[c] && dy > 0) return [(m.roof[c] - y) / dy, 0]; t = e; if (ni < nj) { ni += ti; i += si; } else { nj += tj; j += sj; }
    } return null;
  }
  const api = {
    data, get count() { return count; },
    /** Что изменилось с прошлого раза: [откуда, сколько] в точках; по кругу — два куска. */
    fresh() { const r = to - from >= MOST ? [[0, MOST]] : from % MOST + (to - from) > MOST ? [[from % MOST, MOST - from % MOST], [0, (to) % MOST]] : [[from % MOST, to - from]]; from = to; return r.filter((q) => q[1] > 0); },
    dot(x, y, z, t, kind) { const o = at * EACH; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = t; data[o + 4] = kind; at = (at + 1) % MOST; count = Math.min(MOST, count + 1); to++; },
    /** n лучей из (x, y, z) в сторону a, pi внутри конуса wide. */
    scan(dr, x, y, z, a, pi, n, t, wide = 0.42, max = 26) {
      const cp = Math.cos(pi), sp = Math.sin(pi), ca = Math.cos(a), sa = Math.sin(a); for (let k = 0; k < n; k++) { const r = Math.sqrt(Math.random()) * Math.tan(wide), q = Math.random() * 6.283, u = Math.cos(q) * r, v = Math.sin(q) * r; let dx = sa * cp + ca * u - sa * sp * v, dy = sp + cp * v, dz = -ca * cp + sa * u + ca * sp * v; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; const h = cast(dr, x, y, z, dx, dy, dz, max); if (h) { const d = Math.max(0.05, h[0] - 0.03); api.dot(x + dx * d, y + dy * d, z + dz * d, t, h[1]); } }
    },
    /** Во все стороны разом: так отвечает маяк. */
    burst(dr, x, y, z, n, t, kind = null, max = 14) { for (let k = 0; k < n; k++) { const dy = Math.random() * 1.7 - 1, q = Math.random() * 6.283, l = Math.sqrt(Math.max(0, 1 - dy * dy)), dx = Math.cos(q) * l, dz = Math.sin(q) * l, h = cast(dr, x, y, z, dx, dy, dz, max); if (h) { const d = Math.max(0.05, h[0] - 0.03); api.dot(x + dx * d, y + dy * d, z + dz * d, t, kind ?? h[1]); } } },
    cast,
  };
  return api;
}
