// Объёмные тела: кольца, нанизанные на ось, и рисунок, обёрнутый вокруг них. Из таких оболочек собраны люди, стулья и камера.
// Место точки — [вправо, вверх, вперёд] от того места, где стоит фигура. Рисунков и видеокарты здесь нет, поэтому всё проверяется тестами.
import { clamp, lerp, smooth } from './math.js';

export const EACH = 10;   // чисел на вершину: место (3), нормаль (3), место на листе (2), номер листа, затемнение (больше единицы — светится само)
/** Кусок глины: сюда складываются вершины и треугольники. u — метров в единице рисунка, rough — тело для дальнего плана: граней вчетверо меньше. */
export const clay = (vertices, u = 1, rough = false) => ({ V: new Float32Array(vertices * EACH), I: new Uint16Array(vertices * 6), v: 0, i: 0, u, rough });

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const RIGHT = [1, 0, 0], UP = [0, 1, 0], AHEAD = [0, 0, 1];
/** Стороны кольца, если ось идёт вдоль T: вправо и вперёд. Рука, поднятая вперёд, поворачивается вместе с ними. */
export function frame(T, right = RIGHT) { const R = unit(add(right, T, -dot(right, T))); return [R, cross(T, R)]; }

/**
 * Половина оболочки: спереди или сзади. G — кольца: c середина, R и F стороны, w полуширина, f и b глубина вперёд и назад, ul и ur — края рисунка на листе, v — высота на листе.
 * q0…q1 — какая часть половины (−1…1 — вся, больше — заходит за край), n — граней, e — меньше единицы, если сечение ближе к прямоугольнику,
 * wrap — 1: рисунок обёрнут вокруг тела, 0: спроецирован прямо, как на лице.
 */
export function shell(M, G, { q0 = -1, q1 = 1, n = 7, back = false, e = 1, wrap = 1, layer = 0, shade = 1 } = {}) {
  if (M.rough) { n = Math.max(3, Math.ceil(n / 2)); G = G.filter((_, i) => i < 2 || i > G.length - 3 || i % 2 === 0); }
  const { V, I, u } = M, base = M.v / EACH, sg = back ? 1 : -1, pw = (x, k) => (k === 1 ? x : Math.sign(x) * Math.abs(x) ** k), J = [];
  for (let j = 0; j <= n; j++) { const q = q0 + (q1 - q0) * j / n, t = q * Math.PI / 2, s = sg * Math.sin(t), c = -sg * Math.cos(t); J.push([pw(s, e), pw(c, e), pw(s, 2 - e), pw(c, 2 - e), clamp((Math.sin(t) * (1 - wrap) + q * wrap + 1) / 2)]); }
  let o = M.v; for (let a = 0; a < G.length; a++) {
    const g = G[a], p = G[a - 1] || g, r = G[a + 1] || g, { c, R, F, w } = g, A = cross(R, F), d0 = r.c[0] - p.c[0], d1 = r.c[1] - p.c[1], d2 = r.c[2] - p.c[2], dw = r.w - p.w;
    for (const [s, k, ns, nk, x] of J) {
      const d = k < 0 ? g.b : g.f, dd = k < 0 ? r.b - p.b : r.f - p.f, W = Math.max(w, 0.01), D = Math.max(d, 0.01);
      // вдоль кольца нормаль — как у овала; её наклон — от того, как кольца расширяются
      const n0 = R[0] * ns * D + F[0] * nk * W, n1 = R[1] * ns * D + F[1] * nk * W, n2 = R[2] * ns * D + F[2] * nk * W, t0 = d0 + R[0] * dw * s + F[0] * dd * k, t1 = d1 + R[1] * dw * s + F[1] * dd * k, t2 = d2 + R[2] * dw * s + F[2] * dd * k;
      const h = A[0] * t0 + A[1] * t1 + A[2] * t2, z = (n0 * t0 + n1 * t1 + n2 * t2) * (h < 0 ? -1 : 1), H = Math.abs(h), N0 = n0 * H - A[0] * z, N1 = n1 * H - A[1] * z, N2 = n2 * H - A[2] * z, l = Math.hypot(N0, N1, N2) || 1;
      V[o++] = (c[0] + R[0] * w * s + F[0] * d * k) * u; V[o++] = (c[1] + R[1] * w * s + F[1] * d * k) * u; V[o++] = (c[2] + R[2] * w * s + F[2] * d * k) * u; V[o++] = N0 / l; V[o++] = N1 / l; V[o++] = N2 / l; V[o++] = g.ul + (g.ur - g.ul) * x; V[o++] = g.v; V[o++] = layer; V[o++] = shade * (g.s ?? 1);
    }
  }
  weave(I, M, base, G.length, n); M.v = o;
}
/** Треугольники сетки: m рядов по n граней. */
function weave(I, M, base, m, n) { let i = M.i; for (let a = 0; a < m - 1; a++) for (let j = 0; j < n; j++) { const p = base + a * (n + 1) + j; I[i++] = p; I[i++] = p + 1; I[i++] = p + n + 2; I[i++] = p; I[i++] = p + n + 2; I[i++] = p + n + 1; } M.i = i; }
/** Закрывает концы: крайнее кольцо стягивается в точку. h0 и h1 — насколько она выступает. */
export function closed(G, h0 = 0, h1 = 0) { const a = G[0], b = G[G.length - 1], T0 = unit(add(a.c, (G[1] || a).c, -1)), T1 = unit(add(b.c, (G[G.length - 2] || b).c, -1)), end = (g, T, h) => ({ ...g, c: add(g.c, T, h), w: 0, f: 0, b: 0 }); return [end(a, T0, h0), ...G, end(b, T1, h1)]; }
/** Лоскут: сетка точек at(x, y) → { p, n }, x и y — доли 0…1 слева направо и сверху вниз на рисунке. uv — если место на листе считается иначе. */
export function patch(M, at, [u0, v0, u1, v1], { nx = 6, ny = 6, layer = 0, shade = 1, uv = (x, y) => [u0 + (u1 - u0) * x, v0 + (v1 - v0) * y] } = {}) {
  if (M.rough) { nx = nx > 3 ? Math.ceil(nx / 2) : nx; ny = ny > 3 ? Math.ceil(ny / 2) : ny; }
  const base = M.v / EACH, { V, u } = M; let o = M.v; for (let a = 0; a <= ny; a++) for (let j = 0; j <= nx; j++) { const x = j / nx, y = a / ny, { p, n } = at(x, y); for (const k of p) V[o++] = k * u; for (const k of n) V[o++] = k; for (const k of uv(x, y)) V[o++] = k; V[o++] = layer; V[o++] = shade; } weave(M.I, M, base, ny + 1, nx); M.v = o;
}

/** Обувь: сечения от пятки к носку, рисунок сбоку C — на обе стороны. p — откуда рисунок отсчитан: щиколотка или место на полу. pitch — носок вверх, turn — наружу. */
export function boot(M, C, layer, p, { pitch = 0, turn = 0, W = 11, k = 1 } = {}) {
  const F = unit([turn, Math.sin(pitch), Math.cos(pitch)]), U = unit(add(UP, F, -F[1])), R = cross(U, F), [x0, , x1] = C.box, m = 11, n = 8, L = Array.from({ length: m + 1 }, (_, i) => { const x = lerp(x0 + 0.6, x1 - 0.6, i / m), [top, low] = span(C, x), q = (x - x0) / (x1 - x0) * 2 - 1; return { c: add(add(p, F, x * k), U, -(top + low) / 2 * k), h: (low - top) / 2 * k, w: W * k * (1 - Math.abs(q) ** 3.2) ** 0.55 * (0.86 + 0.14 * smooth(-0.4, 0.5, q)), u: uAt(C, x), y0: vAt(C, low - 0.8), y1: vAt(C, top + 1.4) }; }), G = [{ ...L[0], h: 0, w: 0 }, ...L, { ...L[m], h: 0, w: 0 }];
  for (const back of [1, -1]) patch(M, (x, y) => { const g = G[Math.round(y * (m + 2))], a = (x * 2 - 1) * Math.PI / 2, s = Math.sin(a), c = Math.cos(a) * back; return { p: add(add(g.c, U, g.h * Math.sign(s) * Math.abs(s) ** 0.8), R, g.w * Math.sign(c) * Math.abs(c) ** 0.6), n: unit(add(add([0, 0, 0], U, s), R, c)) }; }, [0, 0, 1, 1], { nx: n, ny: m + 2, layer, uv: (x, y) => { const g = G[Math.round(y * (m + 2))]; return [g.u, g.y0 + (g.y1 - g.y0) * x]; } });
}

// ---------------------------------------------------------------- рисунок части: где у него края
/** Место на листе: C — { box, uv }. */
export const uAt = (C, x) => C.uv[0] + (C.uv[2] - C.uv[0]) * (x - C.box[0]) / (C.box[2] - C.box[0]), vAt = (C, y) => C.uv[1] + (C.uv[3] - C.uv[1]) * (y - C.box[1]) / (C.box[3] - C.box[1]);
const among = (R, t) => { const n = R.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), k = x - i, a = R[i], b = R[i + 1]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
/** Левый и правый край рисунка на высоте y. */
export const edge = (C, y) => among(C.rows, (y - C.box[1]) / (C.box[3] - C.box[1]));
/** Верх и низ рисунка в месте x. */
export const span = (C, x) => among(C.cols, (x - C.box[0]) / (C.box[2] - C.box[0]));
/** Края без зубцов: у волос тело гладкое, а пряди вырезает прозрачность. Возвращает [слева, справа] на высоте y. */
export function hull(C, y) {
  if (!C.hull) { const R = C.rows, n = R.length, k = 5, top = R.map((_, i) => { let a = 1e9, b = -1e9; for (let j = Math.max(0, i - k); j <= Math.min(n - 1, i + k); j++) { a = Math.min(a, R[j][0]); b = Math.max(b, R[j][1]); } return [a, b]; }); C.hull = top.map((_, i) => { let a = 0, b = 0, m = 0; for (let j = Math.max(0, i - k); j <= Math.min(n - 1, i + k); j++) { a += top[j][0]; b += top[j][1]; m++; } return [a / m, b / m]; }); }
  return among(C.hull, (y - C.box[1]) / (C.box[3] - C.box[1]));
}
/** Сплошная середина рисунка на высоте y: полуширина от нуля, без торчащих кончиков. */
export function solid(C, y) {
  if (!C.core) { const n = C.rows.length, m = C.rows.map(([a, b]) => Math.max(2, Math.min(-a, b))), thin = m.map((_, i) => Math.min(...m.slice(Math.max(0, i - 2), i + 3))); C.core = thin.map((_, i) => { const L = thin.slice(Math.max(0, i - 5), i + 6), v = L.reduce((s, x) => s + x, 0) / L.length; return [v, v]; }); }
  return among(C.core, (y - C.box[1]) / (C.box[3] - C.box[1]))[0];
}
/** Измеряет края всех частей листа. d — точки листа, S — его размер. Пустые ряды берут края соседа. */
export function measure(cells, d, S) {
  const N = 72, scan = (n, m, solid, lo, hi) => { const R = []; let last = null; for (let i = 0; i < n; i++) { let a = -1, b = -1; for (let j = 0; j < m; j++) if (solid(i, j)) { if (a < 0) a = j; b = j; } last = a < 0 ? last : [lo + (hi - lo) * a / m, lo + (hi - lo) * (b + 1) / m]; R.push(last); } const first = R.find(Boolean) || [0, 0]; return R.map((r) => r || first); };
  for (const C of Object.values(cells)) { const [x0, y0, x1, y1] = C.uv.map((v) => v * S), W = Math.max(1, Math.round(x1 - x0)), H = Math.max(1, Math.round(y1 - y0)), on = (x, y) => d[(Math.min(S - 1, Math.round(y0 + y)) * S + Math.min(S - 1, Math.round(x0 + x))) * 4 + 3] > 100; C.rows = scan(N, W, (i, j) => on(j, (i + 0.5) / N * H), C.box[0], C.box[2]); C.cols = scan(N, H, (i, j) => on((i + 0.5) / N * W, j), C.box[1], C.box[3]); }
}
