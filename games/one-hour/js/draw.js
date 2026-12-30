// Рисование: для каждой точки экрана ищем, во что упирается взгляд. Все предметы — настоящие объёмы, поэтому рояль можно
// повернуть и наклонить как угодно, а люди сами заходят за углы. Без DOM: сцену можно собрать и в Node.
// Экран: X = x − y, Y = (x + y) / 2 − z. Взгляд идёт вдоль (1, 1, 1), поэтому глубина точки — это просто её высота z.
import { level } from './levels.js';

const SUN = [0.3, 0.6, 0.74], TONES = 6, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rgb = (h) => (0xff000000 | (parseInt(h.slice(5, 7), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(1, 3), 16)) >>> 0;
const noise = (x, y, z = 0) => { let h = (Math.floor(x) * 374761393 + Math.floor(y) * 668265263 + Math.floor(z) * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- материалы: цвет и рисунок
const RAMPS = [], TEX = [], NAMES = {};
/** Шесть тонов одного приглушённого цвета: тень уходит в синеву, свет — в тепло. */
function ramp(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), cold = [44, 42, 66], warm = [250, 232, 200];
  return Uint32Array.from({ length: TONES }, (_, i) => { const k = [0.42, 0.6, 0.79, 1, 1, 1][i], up = [0, 0, 0, 0, 0.16, 0.34][i], down = [0.42, 0.26, 0.11, 0, 0, 0][i]; const [r, g, b] = c.map((v, j) => { let q = v * k; q += (cold[j] - q) * down; q += (warm[j] - q) * up; return clamp(Math.round(q), 0, 255); }); return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0; });
}
function def(name, hex, tex) { NAMES[name] = RAMPS.length; RAMPS.push(ramp(hex)); TEX.push(tex || null); }
export const mat = (n) => NAMES[n];
const grid = (v, n) => ((v % n) + n) % n < 1;
def('asphalt', '#7c7a7e', (x, y) => { const n = noise(x / 2, y / 2); return n > 0.93 ? -0.9 : n < 0.05 ? 0.7 : 0; }); def('paving', '#978f88', (x, y) => (grid(x, 16) || grid(y - 40, 15) ? -1 : noise(x / 16, (y - 40) / 15) > 0.7 ? -0.5 : 0));
def('kerb', '#a9a59d', (x, y, z, f) => (f && grid(x + y, 20) ? -1 : 0)); def('brick', '#a07a66', (x, y, z, f) => { if (!f) return 0; const u = f === 1 ? y : x, r = Math.floor(z / 5); return grid(z, 5) ? -0.66 : grid(u + (r & 1 ? 5 : 0), 10) ? -0.66 : noise(Math.floor((u + (r & 1 ? 5 : 0)) / 10), r, 3) > 0.75 ? 0.5 : 0; });
def('plinth', '#77706e'); def('dark', '#3b3642'); def('frame', '#cfc6b4'); def('glass', '#6d8391', (x, y, z, f) => (f && ((x + y + z) % 23 + 23) % 23 < 5 ? 1.4 : 0)); def('lit', '#d8b87c');
def('soil', '#6a5449', (x, y) => (noise(x / 2, y / 2) > 0.7 ? -0.8 : 0)); def('petal', '#b9708a'); def('petal2', '#d3b3c0'); def('leaf', '#6c8262', (x, y, z) => { const n = noise(x / 3, y / 3, z / 3); return n > 0.68 ? 0.9 : n < 0.25 ? -0.9 : 0; });
def('wood', '#a5835f', (x, y, z, f) => (grid(f ? z : y, 5) ? -0.8 : 0)); def('iron', '#5c626b'); def('pole', '#8d8477'); def('paper', '#ddd3bd', (x, y, z, f) => (f && grid(z, 2.5) ? -1.2 : 0)); def('bark', '#6f5a4c', (x, y, z) => (noise(x, y, z / 4) > 0.6 ? -0.8 : 0));
def('sand', '#c4ad82', (x, y) => (noise(x / 3, y / 3) > 0.75 ? -0.5 : 0)); def('truck', '#7391a0', (x, y, z, f) => (f && z > 26 && z < 28 ? -1 : 0)); def('tyre', '#3f3c45');
def('tile', '#a89c88', (x, y) => ((Math.floor(x / 14) + Math.floor(y / 14)) & 1 ? -0.95 : 0)); def('tile2', '#9d9488', (x, y, z, f) => (f ? (grid(z, 25) ? -0.7 : 0) : (Math.floor(x / 15) + Math.floor(y / 15)) & 1 ? -0.8 : 0));
def('tile3', '#a39a90', (x, y, z, f) => f ? (grid(z, 25) ? -0.7 : 0) : (Math.floor(x / 20) + Math.floor(y / 20)) & 1 ? -0.75 : grid(x, 20) || grid(y, 20) ? -0.3 : 0); def('tile4', '#a3978c', (x, y, z, f) => (f ? (grid(z, 25) ? -0.7 : 0) : grid(x, 12) || grid(y, 12) ? -0.7 : noise(x / 12, y / 12) > 0.75 ? -0.8 : 0));
def('step', '#a49c93', (x, y, z, f) => (f ? 0 : (Math.round(z / 5) & 1 ? -0.66 : 0) + (noise(x / 2, y / 2) > 0.9 ? -0.6 : 0))); def('paint', '#7f9c8c', (x, y, z) => (noise(x / 5, y / 5, z / 7) > 0.93 ? -0.5 : 0)); def('paint2', '#7f8fa8', (x, y, z) => (noise(x / 5, y / 5, z / 7) > 0.93 ? -0.5 : 0)); def('mat', '#9a6a58', (x, y) => (grid(y, 5) ? -0.8 : 0)); def('mat2', '#6f7a5c', (x, y) => (grid(x + y, 6) ? -0.8 : 0)); def('chalk', '#cfc7b2', (x, y, z) => (noise(x / 9, y / 9, z / 6) > 0.92 ? -0.5 : 0));
def('mail', '#6f7fa0', (x, y, z, f) => (f && grid(z, 9) ? -1 : 0)); def('door2', '#8a5f4e', (x, y, z, f) => (f && (grid(z, 15) || grid(y, 9)) ? -0.9 : 0)); def('brass', '#c9a45c'); def('glow', '#f0b45c'); def('pot', '#a86a50');
def('tile5', '#9f9a8e', (x, y, z, f) => (f ? (grid(z, 25) ? -0.7 : 0) : ((Math.floor(x / 10) + Math.floor(y / 10)) & 1 ? -0.55 : 0) + (noise(x / 10, y / 10) > 0.86 ? -0.6 : 0))); def('tile6', '#a8988a', (x, y, z, f) => { if (f) return grid(z, 25) ? -0.7 : 0; const r = Math.floor(y / 12), u = x + (r & 1 ? 12 : 0); return grid(y, 12) || grid(u, 24) ? -0.7 : noise(u / 24, r) > 0.7 ? -0.5 : 0; });
def('parquet', '#a98560', (x, y, z, f) => { if (f) return grid(z, 25) ? -0.7 : 0; const a = Math.floor(x / 12) + Math.floor(y / 12) & 1; return grid(a ? x : y, 4) ? -0.7 : a ? -0.3 : 0; }); def('wallp', '#a7867f', (x, y, z, f) => { const u = f === 1 ? y : x; return ((Math.floor(u) % 14) + 14) % 14 < 5 ? 0.5 : ((Math.floor(u) % 14) + 14) % 14 === 9 && Math.floor(z) % 9 < 3 ? -0.8 : 0; });
def('moss', '#8c9270', (x, y, z) => (noise(x / 5, y / 5, z / 7) > 0.93 ? -0.5 : 0)); def('teal', '#6f9698', (x, y, z) => (noise(x / 5, y / 5, z / 7) > 0.9 ? -0.6 : 0)); def('dusty', '#a8817d', (x, y, z) => (noise(x / 5, y / 5, z / 7) > 0.93 ? -0.5 : 0)); def('mustard', '#b29a63', (x, y, z) => (noise(x / 5, y / 5, z / 7) > 0.93 ? -0.5 : 0)); def('plum', '#857a98', (x, y, z) => (noise(x / 5, y / 5, z / 7) > 0.93 ? -0.5 : 0));
def('sepia', '#a08a6c'); def('night', '#48507a'); def('water', '#7fa9b8'); def('sunset', '#e0955f', (x, y, z) => (z > 98 ? -1 : z > 90 ? -0.4 : z < 80 ? 1 : 0)); def('rug', '#9a5f5c', (x, y) => { const u = Math.abs(x - 95), v = Math.abs(y - 57); return u > 34 || v > 26 ? 0.9 : grid(u + v, 9) ? -0.9 : 0; }); def('orange', '#c08452'); def('duck', '#e0bd58'); def('soot', '#6e6470');
def('skin', '#d9a884'); def('skin2', '#b98a68'); def('eye', '#322c3a'); def('red', '#b7604f'); def('mint', '#7fae9a'); def('blue', '#64789f'); def('ochre', '#c69a4c'); def('navy', '#4b5068'); def('jean', '#66738a'); def('hair', '#5c4336'); def('ginger', '#b56a3f'); def('grey', '#aaa6a4'); def('boot', '#4a4048'); def('white', '#ddd8cc'); def('pink', '#c58f94'); def('lilac', '#93829f');
def('lacquer', '#4b3a40', (x, y, z, f) => 0); def('lid', '#5c464a'); def('keys', '#e6dfcf'); def('gold', '#c8a259'); def('card', '#b99870'); def('clay', '#b0604a'); def('tarp', '#7d8a6a', (x, y, z) => (noise(x / 8, y / 8, z / 5) > 0.7 ? -0.7 : 0)); def('cream', '#d9cfb8');

const toneOf = (nx, ny, nz) => 1.1 + 2.8 * Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) + 0.8 * Math.max(0, nz), FACE = [4, 2, 3];
const tint = (m, tone, i, j) => RAMPS[m][clamp(Math.floor(tone + BAYER[(i & 3) + (j & 3) * 4] * 0.35), 0, TONES - 1)];

// ---------------------------------------------------------------- неподвижная обстановка
/** Нарисовать место один раз: цвет, глубина и всё, что нужно, чтобы потом положить на него движущиеся тени. */
export function bake(L) {
  const top = Math.max(...L.boxes.map((b) => b.z1)), X0 = -L.size[1] - 30, X1 = L.size[0] + 30, Y0 = -top - 10, Y1 = (L.size[0] + L.size[1]) / 2 + 30, w = Math.ceil(X1 - X0), h = Math.ceil(Y1 - Y0);
  const F = { w, h, ox: X0, oy: Math.floor(Y0), col: new Uint32Array(w * h).fill(rgb('#2c2a3a')), dep: new Float32Array(w * h).fill(-1e9), id: new Uint16Array(w * h), tone: new Float32Array(w * h), mat: new Uint8Array(w * h) };
  L.boxes.forEach((b, n) => {
    const m = mat(b.mat), tex = TEX[m], i0 = Math.floor(b.x0 - b.y1 - F.ox), i1 = Math.ceil(b.x1 - b.y0 - F.ox), j0 = Math.floor((b.x0 + b.y0) / 2 - b.z1 - F.oy), j1 = Math.ceil((b.x1 + b.y1) / 2 - b.z0 - F.oy);
    for (let j = Math.max(0, j0); j < Math.min(h, j1); j++) for (let i = Math.max(0, i0); i < Math.min(w, i1); i++) {
      const X = i + F.ox + 0.5, Y = j + F.oy + 0.5, px = Y + X / 2, py = Y - X / 2, ax = b.x1 - px, ay = b.y1 - py, t = Math.min(ax, ay, b.z1); if (t < Math.max(b.x0 - px, b.y0 - py, b.z0)) continue;
      const k = j * w + i; if (t <= F.dep[k]) continue; const f = t === b.z1 ? 0 : t === ax ? 1 : 2; F.dep[k] = t; F.id[k] = n + 1; F.mat[k] = m; F.tone[k] = FACE[f] + (tex ? tex(px + t, py + t, t, f) : 0) + f * 1e-4;
    }
  });
  // тени от солнца: предметы разложены по клеткам там, куда падает их тень, чтобы не проверять все подряд
  const ux = SUN[0] / SUN[2], uy = SUN[1] / SUN[2], cells = new Map(), C = 24, key = (a, b) => a * 4096 + b;
  L.boxes.forEach((b, n) => { if (b.z1 - b.z0 < 1.5 && b.z0 < 1) return; const a0 = Math.floor((b.x0 - b.z1 * ux) / C), a1 = Math.floor((b.x1 - b.z0 * ux) / C), c0 = Math.floor((b.y0 - b.z1 * uy) / C), c1 = Math.floor((b.y1 - b.z0 * uy) / C); for (let a = a0; a <= a1; a++) for (let c = c0; c <= c1; c++) { const q = key(a + 999, c + 999); (cells.get(q) || cells.set(q, []).get(q)).push([b, n + 1]); } });
  const soft = L.air === 'yard' ? 1.5 : 0.8; F.shade = soft;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i; if (!F.id[k]) continue; const X = i + F.ox + 0.5, Y = j + F.oy + 0.5, z = F.dep[k], x = Y + X / 2 + z, y = Y - X / 2 + z, list = cells.get(key(Math.floor((x - z * ux) / C) + 999, Math.floor((y - z * uy) / C) + 999)); if (!list) continue;
    for (const [b, n] of list) { if (n === F.id[k] || b.z1 <= z + 0.3) continue; const lo = Math.max((b.x0 - x) / SUN[0], (b.y0 - y) / SUN[1], (b.z0 - z) / SUN[2]), hi = Math.min((b.x1 - x) / SUN[0], (b.y1 - y) / SUN[1], (b.z1 - z) / SUN[2]); if (hi > Math.max(lo, 0.4)) { F.tone[k] -= soft; F.mat[k] |= 128; break; } }
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i; if (!F.id[k]) continue; let t = F.tone[k]; const id = F.id[k], z = F.dep[k], edge = (q) => F.id[q] !== id && F.dep[q] < z - 5;
    if ((i && edge(k - 1)) || (i < w - 1 && edge(k + 1)) || (j && edge(k - w)) || (j < h - 1 && edge(k + w))) t -= 1.4; else if (j < h - 1 && F.id[k + w] === id && F.tone[k] % 0.1 < 1 && F.dep[k + w] < z - 0.3 && FACE[0] - (t % 100) < 0.6) t += 0.7;   // контур и светлая кромка
    if (L.dark) { const X = i + F.ox + 0.5, Y = j + F.oy + 0.5, x = Y + X / 2 + z, y = Y - X / 2 + z; t -= L.dark; for (const [a, b, c, r, v] of L.lamps || []) { const d = Math.hypot(a - x, b - y, (c - z) * 0.8) / r; if (d < 1) t += v * (1 - d * d); } }
    F.tone[k] = t; F.col[k] = tint(F.mat[k] & 127, t, i, j);
  }
  // где на полу стоит вода: по этой карте потом бегут блики
  if (L.wet) { F.wet = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; if (!F.id[k] || Math.abs(F.dep[k] - L.boxes[F.id[k] - 1].z1) > 0.01) continue; const X = i + F.ox + 0.5, Y = j + F.oy + 0.5, z = F.dep[k], x = Y + X / 2 + z, y = Y - X / 2 + z; if (TOP.has(F.mat[k] & 127) && L.wet.some(([a, b, c, d]) => x > a && x < c && y > b && y < d)) F.wet[k] = 1; } }
  return F;
}
const TOP = new Set(['tile5', 'step'].map(mat)), baked = new Map();
/** Готовая обстановка. Держим только три последних места: на телефоне память не резиновая. */
export function scene(id) { let F = baked.get(id); if (!F) { F = bake(level(id)); for (const k of baked.keys()) if (baked.size > 2) baked.delete(k); } baked.delete(id); baked.set(id, F); return F; }
/** Вода на полу: бегущие блики. much — сколько её, от 0 до 1. */
export function shine(V, much, t) {
  const F = V.F; if (!F?.wet || much <= 0.02) return; const dx = V.ox - F.ox, dy = V.oy - F.oy; for (let j = Math.max(0, -dy); j < Math.min(V.h, F.h - dy); j++) for (let i = Math.max(0, -dx); i < Math.min(V.w, F.w - dx); i++) { const q = (j + dy) * F.w + i + dx; if (!F.wet[q]) continue; const k = j * V.w + i; if (V.id[k]) continue; const X = i + V.ox, Y = j + V.oy, row = Math.floor(Y / 3), run = X + noise(row, 7) * 90 + (row & 1 ? t : -t) * 7, spark = Y % 3 === 0 && noise(Math.floor(run / 11), row) > 1.02 - much * 0.2, c = V.col[k];
    if (spark) V.col[k] = RAMPS[NAMES.water][4]; else if (BAYER[(X & 3) + (Y & 3) * 4] < much * 1.3) V.col[k] = (0xff000000 | (((c & 0xfefefe) >>> 1) + ((RAMPS[NAMES.water][2] & 0xfefefe) >>> 1))) >>> 0; }
}
/** Свет этажа: весь кадр умножается на цвет c. */
export function glow(V, c) { const [r, g, b] = c.map((v) => Math.round(v * 256)), C = V.col; for (let k = 0; k < C.length; k++) { const q = C[k], R = ((q & 255) * r) >> 8, G = (((q >>> 8) & 255) * g) >> 8, B = (((q >>> 16) & 255) * b) >> 8; C[k] = (0xff000000 | ((B > 255 ? 255 : B) << 16) | ((G > 255 ? 255 : G) << 8) | (R > 255 ? 255 : R)) >>> 0; } }

// ---------------------------------------------------------------- движущиеся предметы
/** Поворот: рысканье a, наклон вдоль p и вбок r. Строки — оси предмета в мире. */
export function turn(a, p = 0, r = 0) { const c = Math.cos(a), s = Math.sin(a), n = Math.hypot(1, p), m = Math.hypot(1, r), X = [c / n, s / n, p / n], Y0 = [-s / m, c / m, r / m], dot = X[0] * Y0[0] + X[1] * Y0[1] + X[2] * Y0[2], Y = Y0.map((v, i) => v - X[i] * dot), l = Math.hypot(...Y), y = Y.map((v) => v / l); return [X, y, [X[1] * y[2] - X[2] * y[1], X[2] * y[0] - X[0] * y[2], X[0] * y[1] - X[1] * y[0]]]; }

/** Список деталей с общим положением: удобно собирать фигуру в её собственных осях. */
export function figure(x, y, z, a, k = 1, p = 0, r = 0, spin = 0, pivot = 0, rise = 0) {
  const R = turn(a, p, r), parts = []; if (spin) { const c = Math.cos(spin), q = Math.sin(spin), [, Y, Z] = R; R[1] = Y.map((v, i) => v * c - Z[i] * q); R[2] = Z.map((v, i) => v * c + Y[i] * q); x -= R[2][0] * pivot; y -= R[2][1] * pivot; z += rise - R[2][2] * pivot; }
  const put = (lx, ly, lz) => [x + (R[0][0] * lx + R[1][0] * ly + R[2][0] * lz) * k, y + (R[0][1] * lx + R[1][1] * ly + R[2][1] * lz) * k, z + (R[0][2] * lx + R[1][2] * ly + R[2][2] * lz) * k];
  const f = { parts, put,
    /** Брусок: середина, полный размер; own — свой поворот в осях мира; cut — срезающие плоскости [nx, ny, d]; tex — рисунок. */
    box(lx, ly, lz, w, d, h, m, o = {}) { parts.push({ c: put(lx, ly, lz), R: o.own || R, h: [w * k / 2, d * k / 2, h * k / 2], m: mat(m), cut: o.cut, tex: o.tex, k }); return f; },
    ball(lx, ly, lz, w, d, h, m, tex, own) { parts.push({ c: put(lx, ly, lz), R: own || R, h: [w * k / 2, d * k / 2, h * k / 2], m: mat(m), round: true, tex, k }); return f; },
    /** Палка между двумя точками фигуры: руки и ноги. */
    rod(A, B, thick, m) { const a0 = put(...A), b0 = put(...B); return f.bar(a0, b0, thick, m); },
    bar(a0, b0, thick, m) { const d = [0, 1, 2].map((i) => b0[i] - a0[i]), l = Math.hypot(...d) || 1, X = d.map((v) => v / l), u = Math.abs(X[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], y = [u[1] * X[2] - u[2] * X[1], u[2] * X[0] - u[0] * X[2], u[0] * X[1] - u[1] * X[0]], q = Math.hypot(...y), Y = y.map((v) => v / q), Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]; parts.push({ c: [0, 1, 2].map((i) => (a0[i] + b0[i]) / 2), R: [X, Y, Z], h: [l / 2 + thick * k * 0.25, thick * k / 2, thick * k / 2], m: mat(m), k }); return f; } };
  return f;
}

export const view = (w, h) => ({ w, h, ox: 0, oy: 0, col: new Uint32Array(w * h), dep: new Float32Array(w * h), id: new Uint16Array(w * h), tone: null });
/** Положить на экран кусок готовой обстановки. */
export function lay(V, F, ox, oy, back = rgb('#2c2a3a')) {
  V.ox = ox; V.oy = oy; V.F = F; V.col.fill(back); V.dep.fill(-1e9); V.id.fill(0); if (!F) return;
  const dx = ox - F.ox, dy = oy - F.oy, i0 = Math.max(0, -dx), i1 = Math.min(V.w, F.w - dx); if (i1 <= i0) return;
  for (let j = Math.max(0, -dy); j < Math.min(V.h, F.h - dy); j++) { const from = (j + dy) * F.w + dx, to = j * V.w; V.col.set(F.col.subarray(from + i0, from + i1), to + i0); V.dep.set(F.dep.subarray(from + i0, from + i1), to + i0); }
}
function bounds(V, P, grow = 0, whole = false) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of P) { const ex = Math.abs(p.R[0][0] - p.R[0][1]) * p.h[0] + Math.abs(p.R[1][0] - p.R[1][1]) * p.h[1] + Math.abs(p.R[2][0] - p.R[2][1]) * p.h[2], ey = [0, 1, 2].reduce((s, i) => s + Math.abs((p.R[i][0] + p.R[i][1]) / 2 - p.R[i][2]) * p.h[i], 0), X = p.c[0] - p.c[1] - V.ox, Y = (p.c[0] + p.c[1]) / 2 - p.c[2] - V.oy; a = Math.min(a, X - ex); b = Math.max(b, X + ex); c = Math.min(c, Y - ey); d = Math.max(d, Y + ey); } if (whole) return [Math.floor(a) - grow, Math.ceil(b) + 1 + grow, Math.floor(c) - grow, Math.ceil(d) + 1 + grow]; return [Math.max(0, Math.floor(a) - grow), Math.min(V.w, Math.ceil(b) + 1 + grow), Math.max(0, Math.floor(c) - grow), Math.min(V.h, Math.ceil(d) + 1 + grow)]; }

/** Нарисовать фигуру. id — её номер: по нему потом ложится контур. */
export function paint(V, parts, id) {
  for (const p of parts) {
    const [i0, i1, j0, j1] = bounds(V, [p]), { R, h, c } = p, D = R.map((r) => r[0] + r[1] + r[2]), tones = p.round ? null : R.map((r, a) => (D[a] >= 0 ? toneOf(...r) : toneOf(-r[0], -r[1], -r[2])));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const X = i + V.ox + 0.5, Y = j + V.oy + 0.5, ax = Y + X / 2 - c[0], ay = Y - X / 2 - c[1], az = -c[2], o0 = R[0][0] * ax + R[0][1] * ay + R[0][2] * az, o1 = R[1][0] * ax + R[1][1] * ay + R[1][2] * az, o2 = R[2][0] * ax + R[2][1] * ay + R[2][2] * az; let t, tone, face = 0, l0, l1, l2;
      if (p.round) {
        const q0 = o0 / h[0], q1 = o1 / h[1], q2 = o2 / h[2], d0 = D[0] / h[0], d1 = D[1] / h[1], d2 = D[2] / h[2], A = d0 * d0 + d1 * d1 + d2 * d2, B = q0 * d0 + q1 * d1 + q2 * d2, E = B * B - A * (q0 * q0 + q1 * q1 + q2 * q2 - 1); if (E < 0) continue; t = (-B + Math.sqrt(E)) / A; if (t <= V.dep[j * V.w + i]) continue;
        l0 = o0 + D[0] * t; l1 = o1 + D[1] * t; l2 = o2 + D[2] * t; const n0 = l0 / h[0] ** 2, n1 = l1 / h[1] ** 2, n2 = l2 / h[2] ** 2, n = Math.hypot(n0, n1, n2); tone = toneOf((R[0][0] * n0 + R[1][0] * n1 + R[2][0] * n2) / n, (R[0][1] * n0 + R[1][1] * n1 + R[2][1] * n2) / n, (R[0][2] * n0 + R[1][2] * n1 + R[2][2] * n2) / n);
      } else {
        let lo = -1e9; t = 1e9; const O = [o0, o1, o2]; for (let a = 0; a < 3; a++) { const d = D[a]; if (Math.abs(d) < 1e-6) { if (Math.abs(O[a]) > h[a]) lo = 1e9; continue; } const u = ((d > 0 ? h[a] : -h[a]) - O[a]) / d, v = ((d > 0 ? -h[a] : h[a]) - O[a]) / d; if (u < t) { t = u; face = a; tone = tones[a]; } if (v > lo) lo = v; }
        if (p.cut) for (const [nx, ny, nd] of p.cut) { const d = nx * D[0] + ny * D[1], u = (nd * p.k - nx * o0 - ny * o1) / (d || 1e-9); if (d > 0) { if (u < t) { t = u; face = 3; tone = toneOf(R[0][0] * nx + R[1][0] * ny, R[0][1] * nx + R[1][1] * ny, R[0][2] * nx + R[1][2] * ny); } } else if (u > lo) lo = u; }
        if (t < lo || t <= V.dep[j * V.w + i]) continue; l0 = o0 + D[0] * t; l1 = o1 + D[1] * t; l2 = o2 + D[2] * t;
      }
      let m = p.m; if (p.tex) { const q = p.tex(l0 / p.k, l1 / p.k, l2 / p.k, face); if (typeof q === 'string') { m = NAMES[q]; if (q === 'eye') tone = 1; } else if (q) tone += q; }
      const k = j * V.w + i; V.dep[k] = t; V.id[k] = id; V.col[k] = tint(m, tone, i + V.ox, j + V.oy);
    }
  }
}
const INK = rgb('#2a2433');
/** Тёмный контур снаружи фигуры, чтобы она не терялась ни на светлом, ни на тёмном. */
export function outline(V, parts, id, ink = INK) {
  const [i0, i1, j0, j1] = bounds(V, parts, 2), w = V.w, out = []; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * w + i; if (V.id[k] === id) continue; const z = V.dep[k]; if ((i && V.id[k - 1] === id && V.dep[k - 1] > z + 1) || (i < w - 1 && V.id[k + 1] === id && V.dep[k + 1] > z + 1) || (j && V.id[k - w] === id && V.dep[k - w] > z + 1) || (j < V.h - 1 && V.id[k + w] === id && V.dep[k + w] > z + 1)) out.push(k); } for (const k of out) V.col[k] = ink;
}
/** Тени движущихся: solids — бруски и шары, которые закрывают солнце. Рисуются до самих предметов. */
export function shadows(V, solids) {
  const F = V.F; if (!F) return; const w = V.w;
  for (const p of solids) {
    const far = Math.ceil(40 + p.h[2] * 2), [a0, a1, b0, b1] = bounds(V, [p], 2, true), sx = (SUN[1] - SUN[0]) * 90, sy = (SUN[2] - (SUN[0] + SUN[1]) / 2) * 90;   // тень ложится только в одну сторону от предмета
    const i0 = Math.max(0, a0 + Math.max(-far, Math.min(0, Math.floor(sx)))), i1 = Math.min(V.w, a1 + Math.min(far, Math.max(0, Math.ceil(sx)))), j0 = Math.max(0, b0 + Math.max(-far, Math.min(0, Math.floor(sy)))), j1 = Math.min(V.h, b1 + Math.min(far, Math.max(0, Math.ceil(sy)))), rr = p.h[0] ** 2 + p.h[1] ** 2 + p.h[2] ** 2, ss = SUN[0] ** 2 + SUN[1] ** 2 + SUN[2] ** 2; const S = p.R.map((r) => r[0] * SUN[0] + r[1] * SUN[1] + r[2] * SUN[2]);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const k = j * w + i; if (V.id[k]) continue; const fi = i + V.ox - F.ox, fj = j + V.oy - F.oy; if (fi < 0 || fj < 0 || fi >= F.w || fj >= F.h) continue; const q = fj * F.w + fi; if (!F.id[q] || F.mat[q] & 128) continue;
      const X = i + V.ox + 0.5, Y = j + V.oy + 0.5, z = V.dep[k], x = Y + X / 2 + z - p.c[0], y = Y - X / 2 + z - p.c[1], u = z - p.c[2], along = x * SUN[0] + y * SUN[1] + u * SUN[2]; if (x * x + y * y + u * u - (along * along) / ss > rr + 0.01) continue; let lo = 0, hi = 90;
      for (let a = 0; a < 3 && lo <= hi; a++) { const o = p.R[a][0] * x + p.R[a][1] * y + p.R[a][2] * u, d = S[a]; if (Math.abs(d) < 1e-6) { if (Math.abs(o) > p.h[a]) hi = -1; continue; } const e = (p.h[a] - o) / d, f = (-p.h[a] - o) / d; lo = Math.max(lo, Math.min(e, f)); hi = Math.min(hi, Math.max(e, f)); }
      if (hi > lo) { V.id[k] = 65535; V.col[k] = tint(F.mat[q] & 127, F.tone[q] - F.shade, fi, fj); }
    }
  }
  for (let k = 0; k < V.id.length; k++) if (V.id[k] === 65535) V.id[k] = 0;
}
