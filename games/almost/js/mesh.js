// Геометрия уровня: из клеток карты — стены, ступени, притолоки, пол, потолок, лампы и мебель. Соседние одинаковые куски склеиваются в один.
// Вершина: место (3), место на картинке (2), слой, нормаль (3), свечение (0 нет, 1 лампа, 2 мигает, 3 погасла, −1 — ступень или мебель), пол и потолок рядом (2).
// Треугольники разложены по квадратам карты: рисуем только те, что рядом и впереди.
import { CELL, ground } from './map.js';
import { LAYER, METERS } from './textures.js';
import { lift, shape, spin } from './stuff.js';

export const FLOATS = 12, CHUNK = 40;   // клеток в стороне квадрата
const FACES = [[[1, 1, 1], [1, 1, -1], [1, -1, -1], [1, -1, 1], [1, 0, 0], 1], [[-1, 1, -1], [-1, 1, 1], [-1, -1, 1], [-1, -1, -1], [-1, 0, 0], 1], [[-1, 1, 1], [1, 1, 1], [1, -1, 1], [-1, -1, 1], [0, 0, 1], 0], [[1, 1, -1], [-1, 1, -1], [-1, -1, -1], [1, -1, -1], [0, 0, -1], 0], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], [0, 1, 0], 2], [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1], [0, -1, 0], 2]];
/** slot(вид) — где этот вид лежит в видеокарте: у каждого места свой набор картинок. */
export function buildMesh(m, slot = (l) => l) {
  const V = [], W = m.w, H = m.h, cw = Math.ceil(W / CHUNK), lists = Array.from({ length: cw * Math.ceil(H / CHUNK) }, () => []);
  /** p — четыре угла, fl и ce — пол и потолок: число или по одному на угол. */
  const quad = (i, j, p, uv, layer, N, glow, fl, ce) => { const n = V.length / FLOATS, S = slot(layer), I = lists[Math.floor(j / CHUNK) * cw + Math.floor(i / CHUNK)]; for (let k = 0; k < 4; k++) V.push(p[k][0], p[k][1], p[k][2], uv[k][0], uv[k][1], S, ...(N[0].length ? N[k] : N), glow, fl[k] ?? fl, ce); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const wall = m.wall, FL = (c) => (wall[c] ? (m.top[c] ? m.y[c] + m.top[c] / 10 : 1e3) : m.y[c]), CE = (c) => (wall[c] && !m.top[c] ? 1e3 : m.low[c] ? m.y[c] + m.low[c] / 10 : m.roof[c]), skinOf = (c, q) => (m.inner[c] && m.ceil[q] ? m.inner[c] : wall[c]);
  /** Обои притолоки или уступа — как у ближайшей стены. */
  function near(c, from = c) { for (let k = 0; k < 7; k++) for (const q of [c - k, c + k, c - W * k, c + W * k]) if (wall[q]) return skinOf(q, from); return LAYER.wallA; }
  /** Высота пола на краях клетки, которыми она касается соседа: в начале и в конце границы. */
  const ends = (c, along, side) => { const f = FL(c), r = wall[c] ? 0 : m.rise[c]; if (!r) return [f, f]; return (m.dir[c] ? 'z' : 'x') === along ? [f - r / 2, f + r / 2] : [f + side * r / 2, f + side * r / 2]; };
  for (const [d, N, along] of [[1, [1, 0, 0], 'z'], [-1, [-1, 0, 0], 'z'], [W, [0, 0, 1], 'x'], [-W, [0, 0, -1], 'x']]) {
    const outer = along === 'z' ? W : H, inner = along === 'z' ? H : W, sg = d > 0 ? 1 : -1;
    for (let a = 0; a < outer; a++) for (let b = 0; b < inner; b++) {
      if (sg > 0 ? a >= outer - 1 : a < 1) continue; const at = (k) => (along === 'z' ? k * W + a : a * W + k), c = at(b);
      /** Что видно на границе клетки c со стороны соседа q: снизу — стена или уступ, сверху — притолока. */
      const look = (c) => { const q = c + d; if (m.hill && !wall[c] && !wall[q] && !m.low[c]) return null; const fq = FL(q), cq = CE(q); if (wall[q] && !m.top[q]) return null; const A = ends(c, along, sg), B = ends(q, along, -sg), R = []; if (wall[c] && !m.top[c]) R.push([B[0], B[1], cq, cq, skinOf(c, q), 0]); else { if (A[0] > B[0] + 0.004 || A[1] > B[1] + 0.004) { const big = A[0] - B[0] > 0.34 || A[1] - B[1] > 0.34; R.push([B[0], B[1], Math.min(A[0], cq), Math.min(A[1], cq), wall[c] ? skinOf(c, q) : big ? (m.floor[c] > 25 ? (m.floor[c] === LAYER.brink ? LAYER.slab : m.floor[c]) : near(c)) : m.floor[c], big ? 0 : -1]); } const cc = CE(c); const hi = m.cap[c] ? Math.min(cq, m.y[c] + m.cap[c] / 10) : cq; if (cc < hi - 0.004 && !(wall[q] && m.roof[q] > 30)) R.push([Math.max(cc, B[0]), Math.max(cc, B[1]), hi, hi, near(c, q), 0]); } return R.length ? { R, fq, cq, B, flat: B[0] === B[1] && A[0] === A[1] } : null; };
      const s = look(c); if (!s) continue; let e = b; const name = (q) => `${q.R}|${q.B}|${q.cq}`, key = s.flat && name(s); if (s.flat) while (e + 1 < inner && (e + 1) % CHUNK) { const n = look(at(e + 1)); if (!n || name(n) !== key) break; e++; }
      const p = (a + (d > 0 ? 1 : 0)) * CELL, q0 = b * CELL, q1 = (e + 1) * CELL, i = along === 'z' ? a : b, j = along === 'z' ? b : a;
      for (const [y0, y1, t0, t1, layer, glow] of s.R) { const k = METERS[layer] || 1, u0 = (p + q0) / k, u1 = (p + q1) / k, P = (q, y) => (along === 'z' ? [p, y, q] : [q, y, p]); quad(i, j, [P(q0, t0), P(q1, t1), P(q1, y1), P(q0, y0)], [[u0, (m.H - t0) / k], [u1, (m.H - t1) / k], [u1, (m.H - y1) / k], [u0, (m.H - y0) / k]], layer, N, glow, [s.B[0], s.B[1], s.B[1], s.B[0]], s.cq); }
      b = e;
    }
  }
  /** Плоскости: пол, потолок, низ притолок и верх невысоких стен — полосами по одинаковым клеткам. */
  const flat = (what, N) => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = j * W + i, s = what(c); if (!s) continue; let e = i; const r = s[4] || 0; if (!r) while (e + 1 < W && (e + 1) % CHUNK) { const n = what(j * W + e + 1); if (!n || n[4] || n[0] !== s[0] || n[1] !== s[1] || n[2] !== s[2] || n[3] !== s[3]) break; e++; } const k = METERS[s[1]] || 2, x0 = i * CELL, x1 = (e + 1) * CELL, z0 = j * CELL, z1 = z0 + CELL, Y = (u, v) => s[0] + ((m.dir[c] ? v : u) - 0.5) * r; quad(i, j, [[x0, Y(0, 0), z0], [x1, Y(1, 0), z0], [x1, Y(1, 1), z1], [x0, Y(0, 1), z1]], [[x0 / k, z0 / k], [x1 / k, z0 / k], [x1 / k, z1 / k], [x0 / k, z1 / k]], s[1], N, 0, [s[2], s[2], s[2], s[2]], s[3]); i = e; } };
  /** Холмы: где земля одинаковая — квадрат метр на метр, иначе по клеткам; наклон в каждом углу свой, поэтому граней не видно. */
  function hills() {
    const G = (x, z) => ground(m, x, z), up = (x, z) => { const a = G(x - 0.7, z) - G(x + 0.7, z), b = G(x, z - 0.7) - G(x, z + 0.7), l = Math.hypot(a, 1.4, b); return [a / l, 1.4 / l, b / l]; };
    const piece = (i, j, n) => { const c = j * W + i, k = METERS[m.floor[c]] || 2, x0 = i * CELL, z0 = j * CELL, x1 = x0 + n * CELL, z1 = z0 + n * CELL, P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y = P.map(([x, z]) => G(x, z)); quad(i, j, P.map(([x, z], q) => [x, y[q], z]), P.map(([x, z]) => [x / k, z / k]), m.floor[c], P.map(([x, z]) => up(x, z)), 0, y, CE(c)); };
    for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) { const c = j * W + i, Q = [c, c + 1, c + W, c + W + 1]; if (Q.every((q) => !wall[q] && m.floor[q] === m.floor[c] && m.roof[q] === m.roof[c])) piece(i, j, 2); else Q.forEach((q, k) => { if (!wall[q]) piece(i + k % 2, j + (k >> 1), 1); }); }
  }
  const UP = [0, 1, 0], DOWN = [0, -1, 0];
  if (m.hill) hills(); else flat((c) => (wall[c] ? null : [m.y[c], m.floor[c], m.y[c], CE(c), m.rise[c]]), UP); flat((c) => (m.ceil[c] && !wall[c] && !m.low[c] ? [m.roof[c], m.ceil[c], m.y[c], m.roof[c]] : m.ceil[c] && wall[c] && m.top[c] ? [m.roof[c], m.ceil[c], m.y[c], m.roof[c]] : null), DOWN);
  flat((c) => (m.low[c] && (!wall[c] || m.top[c]) ? [CE(c), near(c), m.y[c], CE(c)] : null), DOWN); flat((c) => (wall[c] && m.top[c] ? [FL(c), wall[c], m.y[c], m.roof[c]] : null), UP);
  for (const l of m.lamps) { if (l.bare) continue; const i = Math.floor(l.x / CELL), j = Math.floor(l.z / CELL), c = j * W + i, y = m.roof[c] - 0.012; quad(i, j, [[l.x - 0.6, y, l.z - 0.3], [l.x + 0.6, y, l.z - 0.3], [l.x + 0.6, y, l.z + 0.3], [l.x - 0.6, y, l.z + 0.3]], [[0, 0], [1, 0], [1, 1], [0, 1]], LAYER.lamp, DOWN, l.kind + 1, [y, y, y, y], y); }
  const long = (a, b) => [[0, 0], [a, 0], [a, b], [0, b]];   // ткань и дерево не растягиваем: метр картинки — метр вещи
  for (const s of m.solids) {
    const f = spin(s), up = s.y + (s.up ?? lift(s)), i = Math.max(0, Math.min(W - 1, Math.floor(s.x / CELL))), j = Math.max(0, Math.min(H - 1, Math.floor(s.z / CELL))), c = j * W + i;
    for (const [x, y, z, w, h, d, L] of shape(s).parts) for (const [A, B, C, D, N, l] of FACES) quad(i, j, [A, B, C, D].map((q) => { const p = f([x + q[0] * w / 2, y + q[1] * h / 2, z + q[2] * d / 2]); return [p[0] + s.x, p[1] + up, p[2] + s.z]; }), L[l] === LAYER.cloth || L[l] === LAYER.edge || (L[l] > 25 && METERS[L[l]]) ? long((l === 1 ? d : w) / (METERS[L[l]] || 1), (l === 2 ? d : h) / (METERS[L[l]] || 1)) : [[0, 0], [1, 0], [1, 1], [0, 1]], L[l], f(N), -1, [s.y, s.y, s.y, s.y], m.roof[c]);
  }
  let n = 0; const total = lists.reduce((a, l) => a + l.length, 0), indices = new Uint32Array(total), chunks = []; lists.forEach((l, k) => { if (!l.length) return; indices.set(l, n); chunks.push({ x0: (k % cw) * CHUNK * CELL, z0: Math.floor(k / cw) * CHUNK * CELL, from: n, n: l.length }); n += l.length; });
  return { vertices: new Float32Array(V), indices, chunks };
}
/** Единичный кубик: из него собраны двери, щиток, табло. Слой 0 — широкие стороны (±z), 1 — боковые, 2 — верх и низ. */
export function buildCube() {
  const V = [], I = []; for (const [a, b, c, d, N, layer] of FACES) { const n = V.length / FLOATS; [[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]].forEach(([p, u, v]) => V.push(p[0] / 2, p[1] / 2, p[2] / 2, u, v, layer, ...N, 0, 0, 0)); I.push(n, n + 1, n + 2, n, n + 2, n + 3); } return { vertices: new Float32Array(V), indices: new Uint32Array(I) };
}
