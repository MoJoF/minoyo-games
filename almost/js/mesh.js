// Геометрия уровня: из клеток карты — стены, притолоки, пол, потолок и лампы. Соседние одинаковые куски склеиваются в один.
// Вершина: место (3), место на картинке (2), слой, сторона (0 +x, 1 −x, 2 +z, 3 −z, 4 вверх, 5 вниз), свечение (0 нет, 1 лампа, 2 мигает, 3 погасла).
import { CELL } from './map.js';
import { LAYER, METERS } from './textures.js';

export const FLOATS = 8;
export function buildMesh(m) {
  const V = [], I = [], W = m.w, H = m.h, top = m.H;
  const quad = (p, uv, layer, side, glow = 0) => { const n = V.length / FLOATS; for (let k = 0; k < 4; k++) V.push(...p[k], ...uv[k], layer, side, glow); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  /** Стена от точки a до точки b, по высоте от y0 до y1. */
  const face = (ax, az, bx, bz, y0, y1, layer, side) => { const u0 = ax + az, u1 = u0 + Math.hypot(bx - ax, bz - az), v0 = top - y1, v1 = top - y0; quad([[ax, y1, az], [bx, y1, bz], [bx, y0, bz], [ax, y0, az]], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], layer, side); };
  const full = (c) => m.wall[c] && !m.top[c], hi = (c) => (m.wall[c] ? (m.top[c] ? m.top[c] / 10 : top) : 0);
  /** Что видно на границе клетки c со стороны соседа q: [от, до, слой] — стена или притолока. */
  const side = (c, q) => { if (m.wall[c]) { const a = hi(c), b = hi(q); return a > b + 0.01 ? [b, a, m.wall[c]] : null; } if (m.low[c] && !m.low[q] && !m.wall[q]) return [m.low[c] / 10, top, near(c)]; return null; };
  /** Обои притолоки — как у ближайшей стены. */
  function near(c) { for (const q of [c - 1, c + 1, c - W, c + W, c - 2, c + 2, c - 2 * W, c + 2 * W]) if (m.wall[q]) return m.wall[q]; return LAYER.wallA; }
  const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  for (const [d, id, along] of [[1, 0, 'z'], [-1, 1, 'z'], [W, 2, 'x'], [-W, 3, 'x']]) {
    const outer = along === 'z' ? W : H, inner = along === 'z' ? H : W;
    for (let a = 0; a < outer; a++) for (let b = 0; b < inner; b++) {
      const at = (k) => (along === 'z' ? k * W + a : a * W + k), ok = d === 1 ? a < W - 1 : d === -1 ? a > 0 : d === W ? a < H - 1 : a > 0; if (!ok) continue; const s = side(at(b), at(b) + d); if (!s) continue;
      let e = b; while (e + 1 < inner && same(side(at(e + 1), at(e + 1) + d), s)) e++; const p = (a + (d > 0 ? 1 : 0)) * CELL, q0 = b * CELL, q1 = (e + 1) * CELL;
      if (along === 'z') face(p, q0, p, q1, s[0], s[1], s[2], id); else face(q0, p, q1, p, s[0], s[1], s[2], id); b = e;
    }
  }
  /** Плоскости: пол, потолок, низ притолок и верх невысоких стен — полосами по одинаковым клеткам. */
  const flat = (what, side) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const s = what(j * W + i); if (!s) continue; let e = i; while (e + 1 < W && same(what(j * W + e + 1), s)) e++; const k = METERS[s[2]] || 2, x0 = i * CELL, x1 = (e + 1) * CELL, z0 = j * CELL, z1 = z0 + CELL, y = s[0]; quad([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [[x0 / k, z0 / k], [x1 / k, z0 / k], [x1 / k, z1 / k], [x0 / k, z1 / k]], s[2], side); i = e; } };
  flat((c) => (full(c) ? null : [0, 0, m.floor[c]]), 4); flat((c) => (m.ceil[c] && !full(c) && !m.low[c] ? [top, 0, m.ceil[c]] : null), 5);
  flat((c) => (m.low[c] && !m.wall[c] ? [m.low[c] / 10, 0, near(c)] : null), 5); flat((c) => (m.wall[c] && m.top[c] ? [m.top[c] / 10, 0, m.wall[c]] : null), 4);
  for (const l of m.lamps) { const y = top - 0.012; quad([[l.x - 0.6, y, l.z - 0.3], [l.x + 0.6, y, l.z - 0.3], [l.x + 0.6, y, l.z + 0.3], [l.x - 0.6, y, l.z + 0.3]], [[0, 0], [1, 0], [1, 1], [0, 1]], LAYER.lamp, 5, l.kind + 1); }
  return { vertices: new Float32Array(V), indices: new Uint32Array(I) };
}
/** Единичный кубик: из него собраны двери, щиток, табло. Слой 0 — широкие стороны (±z), 1 — боковые, 2 — верх и низ. */
export function buildCube() {
  const V = [], I = [], S = [[[1, 1, 1], [1, 1, -1], [1, -1, -1], [1, -1, 1], 0, 1], [[-1, 1, -1], [-1, 1, 1], [-1, -1, 1], [-1, -1, -1], 1, 1], [[-1, 1, 1], [1, 1, 1], [1, -1, 1], [-1, -1, 1], 2, 0], [[1, 1, -1], [-1, 1, -1], [-1, -1, -1], [1, -1, -1], 3, 0], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], 4, 2], [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1], 5, 2]];
  for (const [a, b, c, d, side, layer] of S) { const n = V.length / FLOATS; [[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]].forEach(([p, u, v]) => V.push(p[0] / 2, p[1] / 2, p[2] / 2, u, v, layer, side, 0)); I.push(n, n + 1, n + 2, n, n + 2, n + 3); } return { vertices: new Float32Array(V), indices: new Uint32Array(I) };
}
