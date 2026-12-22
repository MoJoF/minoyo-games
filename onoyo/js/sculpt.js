// Скульптор: гладкие сетки героинь из кривых и сечений, лица рисуются на холсте.
// Вершина: точка 3, нормаль 3, цвет 3, свечение, uv 2, гибкость (насколько колышется), материал.
import { add, sub, mul, cross, norm, mix3, dot, lerp, clamp, smooth, TAU } from './math.js';

export const VERT = 14;
export const CLOTH = 0, SKIN = 1, HAIR = 2, FACE = 3, METAL = 4, FINE = 5;   // FINE — тонкие пряди без обводки
const PX = 460;   // точек узора на метр
class Atlas {
  constructor() { this.w = 2048; this.h = 2048; this.d = new Uint8Array(this.w * this.h * 4); this.x = this.y = this.row = 0; }
  put(w, h, at) {
    const G = 4, W = w + G * 2, H = h + G * 2; if (this.x + W > this.w) { this.x = 0; this.y += this.row; this.row = 0; } if (this.y + H > this.h) return null;
    const X = this.x + G, Y = this.y + G; this.x += W; this.row = Math.max(this.row, H);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = at(i / (w - 1), j / (h - 1)), o = ((Y + j) * this.w + X + i) * 4; for (let k = 0; k < 3; k++) this.d[o + k] = clamp(c[k], 0, 1) * 255; this.d[o + 3] = 255; }
    for (let j = -G; j < h + G; j++) for (let i = -G; i < w + G; i++) if (i < 0 || j < 0 || i >= w || j >= h) { const s = ((Y + clamp(j, 0, h - 1)) * this.w + X + clamp(i, 0, w - 1)) * 4, o = ((Y + j) * this.w + X + i) * 4; this.d.copyWithin(o, s, s + 4); }
    return (u, v) => [(X + 0.5 + u * (w - 1)) / this.w, (Y + 0.5 + v * (h - 1)) / this.h];
  }
}
/** Складки ткани: сходящие на нет штрихи тени и света вдоль куска. U, V — размеры куска в метрах. */
function creases(seed, U, V) {
  const n = Math.round(clamp(U * V * 90, 4, 34)), L = Array.from({ length: n }, (_, i) => ({ u: hash(seed + i * 3.1), v: hash(seed + i * 7.7), l: 0.05 + 0.13 * hash(seed + i * 1.9), a: (hash(seed + i * 5.3) - 0.5) * 1.1, w: 0.004 + 0.007 * hash(seed + i * 2.3) }));
  return (u, v) => { let k = 1; for (const q of L) { let x = u - q.u; x = (x - Math.round(x)) * U; const y = (v - q.v) * V, s = Math.sin(q.a), c = Math.cos(q.a), t = (x * s + y * c) / q.l; if (t < -1 || t > 1) continue; const o = x * c - y * s + 0.012 * t * t, w = q.w * (1 - t * t); if (o > -w && o < w * 0.35) k = Math.min(k, 0.76); else if (o >= w * 0.35 && o < w * 0.9) k = Math.max(k, 1.09); } return k * (1 - 0.035 * (Math.sin(u * U * 2600) * Math.sin(v * V * 2600))); };
}
const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** Точка на плавной кривой через pts; лишние координаты (радиусы) сглаживаются так же. */
function curve(pts, t) {
  const n = pts.length - 1, x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), P = (k) => pts[clamp(k, 0, n)];
  return P(i).map((_, k) => cat(P(i - 1)[k], P(i)[k], P(i + 1)[k], P(i + 2)[k], x - i));
}
let ATLAS = null;   // ткани вблизи: узор и складки запекаются в общую картинку, а не в вершины
let LOD = [1, 1];   // густота сетки: поперёк и вдоль
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

class Sculpt {
  constructor() { this.v = []; this.i = []; }
  /** Сетка nu×nv: f(u, v) → { p, c, s, e, uv }; center(v) — ось, от которой нормали смотрят наружу. */
  grid(nu, nv, f, { wrap = false, center = null, kind = CLOTH } = {}) {
    nu = Math.max(4, Math.round(nu * LOD[0])); nv = Math.max(2, Math.round(nv * LOD[1]));
    const W = nu + 1, q = [], n = [], base = this.v.length / VERT;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { q.push(f(i / nu, j / nv)); n.push([0, 0, 0]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * W + i, k = cross(sub(q[a + 1 + W].p, q[a].p), sub(q[a + W].p, q[a + 1].p));
      for (const x of [a, a + 1, a + W, a + W + 1]) { n[x][0] += k[0]; n[x][1] += k[1]; n[x][2] += k[2]; }
    }
    if (wrap) for (let j = 0; j <= nv; j++) { const a = j * W, s = add(n[a], n[a + nu]); n[a] = s; n[a + nu] = s; }
    let side = 0; if (center) q.forEach((x, i) => { side += dot(n[i], sub(x.p, center(Math.floor(i / W) / nv))); });
    // узор — в картинку
    let map = null;
    if (ATLAS && kind === CLOTH && nu * nv >= 40) {
      const len = (a, b) => Math.hypot(...sub(q[a].p, q[b].p)); let U = 0, V = 0;
      for (let j = 0; j <= nv; j++) { let s = 0; for (let i = 0; i < nu; i++) s += len(j * W + i, j * W + i + 1); U = Math.max(U, s); } for (let j = 0; j < nv; j++) V += len(j * W + (nu >> 2), (j + 1) * W + (nu >> 2));
      if (U * V > 0.006) { const big = V > 0.8 && U > 4, k = big ? 0.5 : 1, w = Math.round(clamp(U * PX * k, 24, 1000)), h = Math.round(clamp(V * PX * k, 24, 640)), fold = big ? () => 1 : creases(ATLAS.x + ATLAS.y * 0.37, U, V); map = ATLAS.put(w, h, (u, v) => mul(f(u, v).c, fold(u, v))); if (map) kind = CLOTH + 8; }
    }
    q.forEach((x, i) => { const m = mul(norm(n[i]), side < 0 ? -1 : 1), uv = map ? map(i % W / nu, Math.floor(i / W) / nv) : x.uv || [0, 0]; this.v.push(x.p[0], x.p[1], x.p[2], m[0], m[1], m[2], x.c[0], x.c[1], x.c[2], x.e || 0, uv[0], uv[1], x.s || 0, kind); });
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; this.i.push(base + a, base + a + 1, base + a + W + 1, base + a, base + a + W + 1, base + a + W); }
    return this;
  }
  /** Труба вдоль кривой: pts — [x, y, z, rx, rz]; u = 0 смотрит на ref, u = 0.25 — на +x. */
  tube(pts, c, { n = 16, m = 12, ref = [0, 0, 1], sway = null, kind = CLOTH, em = 0, cap = true, capColor = null, bump = null, from = 0, to = 1 } = {}) {
    const col = typeof c === 'function' ? c : () => c, ax = [];
    for (let j = 0; j <= 40; j++) { const t = j / 40, d = norm(sub(curve(pts, Math.min(1, t + 0.02)).slice(0, 3), curve(pts, Math.max(0, t - 0.02)).slice(0, 3))); const X = norm(cross(d, ref)); ax.push([mul(X, d[1] < 0 ? -1 : 1), mul(cross(X, d), 1)]); }
    const M = cap ? m + 2 : m, at = (v) => (cap ? clamp((v * M - 1) / m, 0, 1) : v), whole = from === 0 && to === 1;
    return this.grid(n, M, (u0, v0) => {
      const v = at(v0), u = lerp(from, to, u0), P = curve(pts, v), [X, Z] = ax[Math.round(v * 40)], end = cap && (v0 < 0.5 / M || v0 > 1 - 0.5 / M), a = u * TAU, b = end ? 0 : 1 + (bump ? bump(u, v) : 0);
      const p = add(P.slice(0, 3), add(mul(X, Math.sin(a) * Math.max(0, P[3]) * b), mul(Z, Math.cos(a) * Math.max(0, P[4] ?? P[3]) * b)));
      return { p, c: end && capColor ? capColor : col(u, v), s: sway ? sway(v, u) : 0, e: typeof em === 'function' ? em(u, v) : em, uv: [u, v] };
    }, { wrap: whole, center: (v) => curve(pts, at(v)).slice(0, 3), kind });
  }
  ball(p, r, c, { n = 14, m = 9, kind = CLOTH, em = 0, s = 0 } = {}) {
    const R = Array.isArray(r) ? r : [r, r, r], col = typeof c === 'function' ? c : () => c;
    return this.grid(n, m, (u, v) => { const a = u * TAU, b = v * Math.PI; return { p: [p[0] + Math.sin(b) * Math.sin(a) * R[0], p[1] + Math.cos(b) * R[1], p[2] + Math.sin(b) * Math.cos(a) * R[2]], c: col(u, v), e: em, s, uv: [u, v] }; }, { wrap: true, center: () => p, kind });
  }
  /** Прядь или лента: плоское сечение, к концу сходит на нет. */
  strand(pts, w, c, { tip = c, thick = 0.4, out = null, sway = [0, 0], kind = HAIR, em = 0, seed = 0, blunt = 0.55, end = 0, n = 10, m = 12 } = {}) {
    const mid = curve(pts, 0.4), o = out || norm([mid[0], 0, mid[2] || 0.01]);
    return this.grid(n, m, (u, v) => {
      const P = curve(pts, v), d = norm(sub(curve(pts, Math.min(1, v + 0.03)), curve(pts, Math.max(0, v - 0.03)))), S = norm(cross(d, o)), O = cross(S, d), a = u * TAU;
      const prof = lerp(blunt, 1, smooth(v * 3)) * lerp(end, 1, Math.sqrt(clamp((1 - v) * 1.7, 0, 1))), groove = 1 + 0.16 * Math.cos(a * 3 + seed);
      const k = 0.88 + 0.12 * Math.cos(a * 3 + seed) + 0.06 * Math.sin(seed * 7);
      return { p: add(P, add(mul(S, Math.sin(a) * w * 0.5 * prof), mul(O, Math.cos(a) * w * 0.5 * thick * prof * groove))), c: mul(mix3(c, tip, smooth((v - 0.35) / 0.65)), k), s: lerp(sway[0], sway[1], v), e: em, uv: [u, v] };
    }, { wrap: true, center: (v) => curve(pts, v), kind });
  }
  /** Юбка: r0, r1 — радиусы [x, z] вверху и внизу; f, t — сектор по углу (0 — перед, 0.25 — +x). */
  skirt(y0, y1, r0, r1, c, { pleats = 0, amp = 0, f = 0, t = 1, n = 72, m = 14, sway = 0.5, z = 0, curveOut = 1, kind = CLOTH, em = 0, hem = null } = {}) {
    return this.grid(n, m, (u, v) => {
      const a = lerp(f, t, u), q = Math.pow(v, curveOut), k = 1 + Math.cos(a * TAU * pleats) * amp * v;
      const y = lerp(y0, y1, v) + (hem ? hem(a) * v : 0);
      return { p: [Math.sin(a * TAU) * lerp(r0[0], r1[0], q) * k, y, Math.cos(a * TAU) * lerp(r0[1], r1[1], q) * k + z * v], c: mul(c(a, v), pleats ? 0.9 + 0.1 * Math.cos(a * TAU * pleats) : 1), s: sway * v * v, e: typeof em === 'function' ? em(a, v) : em, uv: [a, v] };
    }, { wrap: f === 0 && t === 1, center: (v) => [0, lerp(y0, y1, v), z * v], kind });
  }
  flower(p, nrm, r, c, heart = [1, 0.85, 0.4], n = 5) {
    nrm = norm(nrm); const X = norm(cross(Math.abs(nrm[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], nrm)), Y = cross(nrm, X);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, d = add(mul(X, Math.sin(a)), mul(Y, Math.cos(a)));
      this.strand([p, add(add(p, mul(d, r * 0.5)), mul(nrm, r * 0.28)), add(add(p, mul(d, r)), mul(nrm, r * 0.16))], r * 1.15, c, { tip: mix3(c, [1, 1, 1], 0.35), out: nrm, thick: 0.18, kind: CLOTH, end: 0.5, blunt: 0.3, n: 8, m: 5, em: 0.12 });
    }
    return this.ball(add(p, mul(nrm, r * 0.22)), r * 0.24, heart, { em: 0.4, n: 8, m: 6 });
  }
  /** Бант: две петли, узел и хвосты длиной tail. */
  bow(p, w, c, { tail = 0, out = [0, 0, 1], dark = mul(c, 0.6), sway = 0.3, drop = 0.15 } = {}) {
    for (const s of [-1, 1]) {
      this.strand([p, add(p, [s * w * 0.55, w * 0.34, out[2] * w * 0.22]), add(p, [s * w, w * 0.1, out[2] * 0.02]), add(p, [s * w * 0.55, -w * drop * 1.6, out[2] * w * 0.12]), p], w * 0.5, c, { tip: dark, out, thick: 0.3, kind: CLOTH, end: 0.5, n: 10, m: 14 });
      if (tail) this.strand([p, add(p, [s * w * 0.3, -tail * 0.45, out[2] * 0.03]), add(p, [s * w * 0.45, -tail, out[2] * 0.02])], w * 0.36, c, { tip: dark, out, thick: 0.12, kind: CLOTH, end: 0.9, sway: [0, sway], n: 6, m: 8 });
    }
    return this.ball(p, [w * 0.17, w * 0.2, w * 0.14], c, { n: 10, m: 7 });
  }
  chain(pts, c = [0.85, 0.9, 1], w = 0.006) { this.tube(pts.map((p) => [...p, w, w]), (u, v) => (Math.sin(v * 90) > 0 ? c : mul(c, 0.5)), { n: 5, m: 40, kind: METAL, em: 0.25 }); return this; }
  done() { return { v: new Float32Array(this.v), i: new Uint32Array(this.i) }; }
}

// ---------------------------------------------------------------- общие формы тела
const PROFILE = [[0.1, 0.045, 0.042, 0], [0.062, 0.085, 0.056, -0.004], [0.03, 0.14, 0.07, -0.004], [-0.03, 0.16, 0.085, 0], [-0.1, 0.145, 0.102, 0.01], [-0.16, 0.13, 0.108, 0.014], [-0.23, 0.112, 0.086, 0.004], [-0.32, 0.096, 0.074, 0], [-0.4, 0.115, 0.092, 0], [-0.5, 0.148, 0.12, -0.004]];
const bodyAt = (y) => { let i = 0; while (i < PROFILE.length - 2 && PROFILE[i + 1][0] > y) i++; const a = PROFILE[i], b = PROFILE[i + 1], t = clamp((a[0] - y) / (a[0] - b[0]), 0, 1); return a.map((v, k) => lerp(v, b[k], smooth(t) * 0.5 + t * 0.5)); };
/** Слой одежды по телу от y0 до y1, на расстоянии off. */
const layer = (S, y0, y1, off, c, o = {}) => S.tube(Array.from({ length: 11 }, (_, i) => { const y = lerp(y0, y1, i / 10), b = bodyAt(y), g = typeof off === 'function' ? off(i / 10) : off; return [0, y, b[3], b[1] + g, b[2] + g]; }), c, { n: 36, m: 20, cap: false, ...o });

function faceMesh(S) {
  const skin = [1, 1, 1];
  S.grid(40, 30, (u, v) => {
    const a = (u - 0.5) * TAU, b = v * Math.PI; let x = Math.sin(b) * Math.sin(a), y = Math.cos(b), z = Math.sin(b) * Math.cos(a);
    const t = clamp((-0.08 - y) / 0.92, 0, 1), jaw = 1 - 0.3 * Math.pow(t, 2.6) - 0.1 * t; x *= 0.145 * jaw; const front = z > 0 ? 1 : 0.95;
    y = y * (y < 0 ? 0.176 : 0.19); z = (z > 0 ? Math.pow(z, 0.86) : z) * 0.152 * front * (1 - 0.22 * t) + 0.012 * t;
    // скулы, глазницы, носик
    const f = z > 0.05 ? 1 : 0; z -= f * 0.008 * Math.exp(-(((Math.abs(x) - 0.066) / 0.035) ** 2) - ((y + 0.02) / 0.03) ** 2);
    z += f * 0.017 * Math.exp(-((x / 0.012) ** 2) - ((y + 0.072) / 0.018) ** 2);
    return { p: [x, y, z], c: skin, uv: z > 0.0 ? [x / 0.36 + 0.5, y / 0.42 + 0.5] : [0.03, 0.03] };
  }, { wrap: false, center: () => [0, 0, 0], kind: FACE });
}

/** Причёска: шапка с прядями, чёлка, пряди у лица, длинные волосы. */
function hair(S, h) {
  const { c, tip } = h, C = [0, 0.018, -0.014];
  S.grid(72, 16, (u, v) => {
    const a = u * TAU, side = Math.abs(Math.sin(a)), front = Math.cos(a), lim = front > 0 ? lerp(1.32, 1.85, smooth((side - 0.45) / 0.5)) : lerp(1.85, 2.25, -front), b = v * lim;
    const g = 1 + 0.018 * Math.cos(a * 26) * smooth(v * 2) + 0.012 * Math.cos(a * 11 + 1), k = 0.9 + 0.1 * Math.cos(a * 26);
    return { p: [C[0] + Math.sin(b) * Math.sin(a) * 0.172 * g, C[1] + Math.cos(b) * 0.192 * g, C[2] + Math.sin(b) * Math.cos(a) * 0.178 * g], c: mul(c, k), uv: [u * 9, v] };
  }, { wrap: true, center: () => C, kind: HAIR });
  const near = LOD[0] === 1;
  // чёлка: [x внизу, y внизу, ширина, цвет]
  h.bangs.forEach(([x, y, w, col], i) => {
    const o = norm([x * 3, 0.1, 0.5]), z = 0.168 - x * x * 3.2, z1 = 0.176 - x * x * 3;
    S.strand([[x * 0.25, 0.206, 0.03], [x * 0.62, 0.178, 0.112], [x * 0.92, 0.1, z1], [x, (y + 0.1) / 2 - 0.01, z + 0.007], [x * 1.04 + (i % 2 ? 0.006 : -0.006), y, z]], w, col || c, { tip: col || mix3(c, tip, 0.25), out: o, thick: 0.3, seed: i * 1.7, blunt: 0.5, sway: [0, 0.02], em: col ? 0.25 : 0 });
  });
  if (near) {
    // тонкие прядки поверх чёлки и между её локонами
    for (let i = 0; i < 26; i++) {
      const x = -0.145 + 0.29 * (i + 0.6 * hash(i * 2.7)) / 26, b = h.bangs[Math.min(h.bangs.length - 1, Math.floor((x + 0.145) / 0.29 * h.bangs.length))], y = b[1] + 0.035 - 0.06 * hash(i * 4.1), z = 0.171 - x * x * 3.1, w = 0.007 + 0.012 * hash(i * 9.3), cx = x + 0.03 * (hash(i * 6.7) - 0.5);
      S.strand([[x * 0.25, 0.209, 0.03], [x * 0.64, 0.181, 0.114], [x * 0.94, 0.1, z + 0.009], [x, (y + 0.1) / 2, z + 0.014], [cx, y, z + 0.006]], w, mul(b[3] || c, 0.94 + 0.12 * hash(i)), { tip: b[3] || tip, out: norm([x * 3, 0.1, 0.5]), thick: 0.35, kind: FINE, seed: i, sway: [0, 0.035], n: 6, m: 12, em: b[3] ? 0.2 : 0 });
    }
    // выбившиеся волоски
    for (let i = 0; i < 16; i++) { const a = hash(i * 3.3) * TAU, X = Math.sin(a), Z = Math.cos(a), l = 0.05 + 0.09 * hash(i * 8.1), o = 0.006 + 0.012 * hash(i * 2.2); S.strand([[X * 0.06, 0.204, Z * 0.06 - 0.014], [X * 0.13, 0.19 + o * 0.5, Z * 0.13 - 0.014], [X * (0.175 + o), 0.12 + o * 0.4, Z * (0.175 + o) - 0.014], [X * (0.18 + o * 1.7), 0.1 - l, Z * (0.18 + o) - 0.014]], 0.0035, c, { tip, out: [X, 0.3, Z], thick: 0.6, kind: FINE, n: 4, m: 12, sway: [0, 0.09] }); }
    for (const s of [-1, 1]) h.side.forEach(([x, len, w, zz = 0.09, curl = 0], i) => { for (let j = 0; j < 3; j++) { const q = hash(i * 3 + j + s), l = len * (0.7 + 0.5 * q), o = (j - 1) * w * 0.42; S.strand([[s * 0.1, 0.172, 0.05 + o], [s * 0.162, 0.08, 0.08 + o], [s * (x + 0.012), -0.04, zz + o * 1.3], [s * (x + 0.012 - 0.02 * q), -0.04 - l * 0.5, zz + 0.012 + o], [s * (x - 0.02 + curl + 0.03 * q), -0.04 - l, zz + 0.03 + o * 2]], w * (0.2 + 0.15 * q), mul(c, 0.96 + 0.08 * q), { tip, out: [s, 0, 0.6], thick: 0.5, kind: FINE, seed: j, sway: [0, l * 0.55], n: 6, m: 14 }); } });
  }
  // пряди у лица
  for (const s of [-1, 1]) h.side.forEach(([x, len, w, zz = 0.09, curl = 0], i) => {
    S.strand([[s * 0.1, 0.17, 0.05], [s * 0.158, 0.08, 0.08], [s * x, -0.04, zz], [s * (x - 0.004), -0.04 - len * 0.5, zz + 0.012], [s * (x - 0.02 + curl), -0.04 - len, zz + 0.03]], w, c, { tip, out: [s, 0, 0.6], thick: 0.45, seed: i * 2.1 + s, sway: [0, len * 0.5], blunt: 0.4 });
  });
  // длинные волосы: два слоя по дуге затылка
  const N = near ? Math.round(h.back.n * 1.75) : h.back.n, slim = near ? 0.68 : 1, layers = near ? 3 : 2;
  for (let l = 0; l < layers; l++) for (let i = 0; i < N; i++) {
    const q = (i + (l ? 0.5 : 0)) / (N - 1) * 2 - 1; if (Math.abs(q) > 1) continue;
    const a = q * 1.75 + Math.PI + (hash(i * 5 + l) - 0.5) * 0.08, L = h.back.len * (0.86 + 0.2 * hash(i * 3 + l * 11)) * [1, 0.92, 0.8][l], r = [0.135, 0.16, 0.176][l], X = Math.sin(a), Z = Math.cos(a), sp = h.back.spread, wv = h.back.wave * (hash(i + l * 7) - 0.5);
    const pts = [[X * 0.1, 0.13, Z * 0.11 - 0.02], [X * r, 0.0, Z * r - 0.02], [X * (r + sp * 0.25) + wv, -0.06 - L * 0.32, Z * (r + 0.02) - 0.03], [X * (r + sp * 0.65) - wv, -0.06 - L * 0.66, Z * (r + 0.05 + sp * 0.15) - 0.04], [X * (r + sp) + wv * 1.6, -0.06 - L, Z * (r + 0.05 + sp * 0.3) - 0.02]];
    S.strand(pts, h.back.w * slim * (l === 2 ? 0.55 : 1) * (0.75 + 0.5 * hash(i * 11 + l)), mul(c, l ? 0.95 + 0.1 * hash(i * 2 + l) : 0.78), { tip: mul(tip, l ? 1 : 0.85), out: [X, 0, Z], thick: 0.42, seed: i * 1.3 + l, sway: [0, Math.min(1, L)], blunt: 0.7, m: 14 });
  }
}

// ---------------------------------------------------------------- узоры тканей: функции от (угол, высота)
const over = (base, k, c) => mix3(base, c, clamp(k, 0, 1));
/** Цветы на ткани: список [u, v, размер, цвет]; asp — ширина ткани относительно высоты. */
function blooms(base, u, v, list, asp = 1) {
  let c = base;
  for (const [a, b, r, col, n = 5] of list) {
    let du = u - a; du -= Math.round(du); du *= asp; const dv = v - b, d = Math.hypot(du, dv) / r; if (d > 1.15) continue;
    const t = Math.atan2(du, dv) + a * 9, w = Math.abs(Math.cos(t * n / 2)), edge = 0.7 + 0.3 * Math.pow(w, 0.6) - (w > 0.985 ? 0.07 : 0); if (d > edge) { if (d < edge + 0.05) c = mul(c, 0.72); continue; }
    const vein = Math.abs(Math.sin(t * n * 2.5)) < 0.13 && d > 0.3 && d < edge - 0.14, st = d > 0.26 && d < 0.36 && Math.cos(t * n * 2) > 0.72;
    c = d > edge - 0.07 ? mix3(col, [1, 0.92, 0.7], 0.75) : d < 0.17 ? [1, 0.82, 0.35] : st ? [1, 0.93, 0.6] : w < 0.16 && d > 0.24 ? mul(col, 0.55) : mul(mix3(mix3(col, [1, 1, 1], 0.72), col, smooth((d - 0.12) / 0.62)), vein ? 0.84 : 1);
  }
  return c;
}
const scatter = (n, cols, r0, r1, seed = 0) => Array.from({ length: n }, (_, i) => [hash(i * 1.7 + seed), 0.08 + 0.86 * ((i * 0.618 + hash(i + seed) * 0.2) % 1), lerp(r0, r1, hash(i * 5 + seed)), cols[i % cols.length], i % 3 === 0 ? 6 : 5]);
const GOLD = [1, 0.78, 0.36], CRIMSON = [0.86, 0.1, 0.2], WINE = [0.5, 0.06, 0.2], COAL = [0.16, 0.12, 0.17], SNOW = [0.95, 0.95, 1], NAVY = [0.16, 0.2, 0.52], SILVER = [0.82, 0.87, 1], INKY = [0.1, 0.11, 0.16], CYAN = [0.2, 0.9, 1], TEAL = [0.1, 0.68, 0.82], MAGENTA = [0.93, 0.16, 0.58], VIOLET = [0.45, 0.22, 0.8];

// ---------------------------------------------------------------- руки, ноги, рукава
function arm(S, skin) { S.tube([[0, -0.03, 0, 0.03, 0.03], [0, 0.0, 0, 0.043, 0.043], [0, 0.1, 0, 0.04, 0.04], [0, 0.24, 0, 0.034, 0.034], [0, 0.31, 0, 0.034, 0.034]], skin, { kind: SKIN, m: 10 }); }
function hand(S, skin, y = 0.3) {
  S.tube([[0, 0, 0, 0.034, 0.034], [0, 0.08, 0, 0.034, 0.033], [0, 0.22, 0, 0.026, 0.025], [0, y - 0.01, 0, 0.022, 0.02]], skin, { kind: SKIN });
  S.ball([0, y + 0.025, 0], [0.022, 0.04, 0.031], skin, { kind: SKIN });
  for (let i = 0; i < 4; i++) { const z = -0.024 + i * 0.016; S.tube([[0.008, y + 0.05, z, 0.0095], [0.02, y + 0.075, z, 0.009], [0.005, y + 0.09, z, 0.0085], [-0.016, y + 0.075, z, 0.008], [-0.02, y + 0.055, z, 0.006]], skin, { kind: SKIN, n: 7, m: 8 }); }
  S.tube([[0.006, y + 0.01, -0.03, 0.011], [-0.008, y + 0.035, -0.042, 0.01], [-0.026, y + 0.055, -0.03, 0.008]], skin, { kind: SKIN, n: 7, m: 6 });
}
/** Широкий рукав на предплечье: drop — насколько свисает вниз (местная ось +z). */
function sleeve(S, { y0 = -0.03, y1 = 0.27, w = 0.075, w0 = 0.055, drop = 0.2, c, sway = 0.25, inner = [0.1, 0.06, 0.1], n = 40, m = 16 }) {
  const pt = (u, v, k) => { const a = u * TAU, W = lerp(w0, w, smooth(v)) * k, D = lerp(w0, drop, smooth(v * 1.1)) * k, cs = Math.cos(a), dn = cs > 0 ? Math.pow(cs, 0.55) : 0; return [Math.sin(a) * W * (1 - 0.35 * dn), lerp(y0, y1, v) + dn * drop * 0.1, cs > 0 ? dn * D : cs * W]; };
  S.grid(n, m, (u, v) => ({ p: pt(u, v, 1), c: c(u, v), s: sway * Math.max(0, Math.cos(u * TAU)) * v * drop * 3, uv: [u, v] }), { wrap: true, center: (v) => [0, lerp(y0, y1, v), 0.01] });
  S.grid(n, 5, (u, v) => ({ p: pt(u, 1 - v * 0.5, 0.985 - v * 0.1), c: inner, s: sway * Math.max(0, Math.cos(u * TAU)) * drop * 3 * (1 - v * 0.5), uv: [u, v] }), { wrap: true });
}
const ruffle = (S, y, w, drop, c, sway = 0.25) => S.grid(64, 4, (u, v) => { const a = u * TAU, cs = Math.cos(a), dn = cs > 0 ? Math.pow(cs, 0.55) : 0, k = 1 + v * 0.16 + Math.cos(a * 14) * 0.07 * v; return { p: [Math.sin(a) * w * (1 - 0.35 * dn) * k, y + v * 0.05 + dn * drop * 0.1, (cs > 0 ? dn * drop : cs * w) * k], c: mul(c, 0.82 + 0.18 * Math.cos(a * 14)), s: sway * Math.max(0, cs) * drop * 3, uv: [u, v] }; }, { wrap: true, center: () => [0, y, 0] });
/** Нога: бедро и голень с обувью; stock(v) — цвет чулка или null. */
function leg(thigh, shin, skin, t, s, shoe, { heel = 0, boot = false, wide = 1 } = {}) {
  thigh.tube([[0, -0.04, 0, 0.07, 0.075], [0, 0.03, 0, 0.076, 0.08], [0, 0.18, 0, 0.066 * wide, 0.068 * wide], [0, 0.36, 0, 0.05 * wide, 0.052 * wide], [0, 0.47, 0, 0.044 * wide, 0.046 * wide]], (u, v) => t(v) || skin, { kind: SKIN, m: 26 });
  shin.tube([[0, -0.02, 0, 0.044 * wide, 0.046 * wide], [0, 0.1, -0.008, 0.046 * wide, 0.05 * wide], [0, 0.26, -0.004, 0.036 * wide, 0.037 * wide], [0, 0.4, 0, 0.027 * (boot ? 1.3 : 1), 0.029 * (boot ? 1.3 : 1)], [0, 0.45, 0, 0.03, 0.034]], (u, v) => s(v) || skin, { kind: SKIN, m: 26 });
  // стопа: носок вперёд (−z в местных осях голени)
  shin.tube([[0, 0.41, 0.03, 0.028, 0.03], [0, 0.445, -0.01, 0.034, 0.03], [0, 0.465, -0.07, 0.036, 0.022], [0, 0.472, -0.125, 0.026, 0.014]], shoe, { ref: [0, -1, 0], m: 10 });
  for (const y of boot ? [0.3, 0.345, 0.39] : [0.425]) { const r = boot ? 0.045 : 0.037; shin.tube([[0, y, 0, r * wide ** 0.5, r * 1.06 * wide ** 0.5], [0, y + 0.011, 0, r * wide ** 0.5, r * 1.06 * wide ** 0.5]], mul(shoe, 0.62), { n: 20, m: 3, cap: false }); shin.ball([0, y + 0.006, -r * 1.12 * wide ** 0.5], [0.009, 0.009, 0.005], [0.95, 0.85, 0.6], { kind: METAL, n: 8, m: 6 }); }
  if (heel) shin.tube([[0, 0.485, 0.045, 0.04, 0.012], [0, 0.488, -0.05, 0.044, 0.012], [0, 0.488, -0.14, 0.036, 0.012]], mul(shoe, 0.55), { ref: [0, -1, 0], m: 6 });
}

const katana = (S, { grip, wrap, guard, blade, len = 1.05, hamon, em = 0.35 }) => {
  S.tube([[0, -0.24, 0, 0.018, 0.024], [0, 0.07, 0, 0.018, 0.024]], (u, v) => { const a = (v * 9) % 1, b = Math.abs(((u * 2) % 1) - 0.5) * 2; return Math.abs(a - b * 0.5) < 0.17 || Math.abs(1 - a - b * 0.5) < 0.17 ? wrap : grip; }, { n: 16, m: 54 });
  S.ball([0, -0.245, 0], [0.022, 0.016, 0.027], guard, { kind: METAL }); S.tube([[0, 0.07, 0, 0.05, 0.058], [0, 0.086, 0, 0.05, 0.058]], (u) => (Math.cos(u * TAU * 8) > 0.5 ? mul(guard, 0.6) : guard), { n: 32, m: 2, kind: METAL });
  S.tube([[0, 0.085, 0, 0.012, 0.022], [0, 0.12, 0, 0.012, 0.022]], mul(guard, 0.85), { m: 2, kind: METAL });
  S.grid(12, 34, (u, v) => { const a = u * TAU, y = lerp(0.11, len, v), z = -0.055 * v * v, q = v > 0.93 ? (1 - v) / 0.07 : 1; return { p: [Math.sin(a) * 0.0075 * q, y, z + Math.cos(a) * 0.021 * q - (1 - q) * 0.018], c: Math.cos(a) > 0.35 + 0.18 * Math.sin(v * 60) ? hamon(v) : blade(v), e: em + (Math.cos(a) > 0.4 ? 0.4 : 0), uv: [u, v] }; }, { wrap: true, center: (v) => [0, lerp(0.11, len, v), -0.055 * v * v], kind: METAL });
};
const sheath = (S, p, q, c, wrap) => { const d = sub(q, p); S.tube([0, 0.33, 0.66, 1].map((t) => [...add(add(p, mul(d, t)), [0, -0.03 * Math.sin(t * 3.1), 0]), 0.017, 0.026]), (u, v) => (v < 0.05 || v > 0.94 ? GOLD : v > 0.1 && v < 0.2 && Math.sin(v * 300) > 0 ? wrap : c), { n: 12, m: 40, ref: [0, 1, 0] }); };
const hilt = (S, p, q, grip, wrap, guard) => { S.tube([[...p, 0.05, 0.05], [...add(p, mul(norm(sub(q, p)), 0.014)), 0.05, 0.05]], guard, { n: 20, m: 2, kind: METAL, ref: [0, 1, 0] }); S.tube([[...p, 0.018, 0.024], [...q, 0.018, 0.024]], (u, v) => (Math.abs(((v * 6) % 1) - Math.abs(((u * 2) % 1) - 0.5)) < 0.2 ? wrap : grip), { n: 14, m: 36, ref: [0, 1, 0] }); };
/** Полумесяц в плоскости xy: r — радиус, a — куда выпуклый, k — толщина. */
function crescent(S, p, r, a, c, { k = 0.36, em = 0.9, span = 2.05, d = 0.1, plane = null, kind = CLOTH } = {}) {
  const [X, Y] = plane || [[1, 0, 0], [0, 1, 0]], N = cross(X, Y);
  S.grid(8, 36, (u, v) => { const f = a + lerp(-span, span, v), w = r * k * Math.pow(Math.max(0, Math.cos((v - 0.5) * Math.PI)), 0.8) * 0.5, t = u * TAU, R = r - w * 0.4 + Math.cos(t) * w; return { p: add(p, add(add(mul(X, Math.cos(f) * R), mul(Y, Math.sin(f) * R)), mul(N, Math.sin(t) * w * d * 4))), c: typeof c === 'function' ? c(u, v) : c, e: em, uv: [u, v] }; }, { wrap: true, center: (v) => { const f = a + lerp(-span, span, v); return add(p, add(mul(X, Math.cos(f) * r * 0.93), mul(Y, Math.sin(f) * r * 0.93))); }, kind });
}
function umbrella(S, { cloth, ring, flowers, rib, asp = 5 }) {
  // плоскость z = 0, центр в начале, смотрит на +z; изнутри видны спицы
  S.grid(96, 26, (u, v) => { const a = u * TAU, r = v * 0.98, sag = 1 - 0.02 * Math.abs(Math.sin(a * 9)) * v; let c = v > 0.96 ? mul(cloth, 0.55) : v > 0.56 && v < 0.64 ? ring : v < 0.3 ? mul(cloth, 0.6 + v) : cloth; c = blooms(c, u, v, flowers, asp); return { p: [Math.sin(a) * r * sag, Math.cos(a) * r * sag, -0.26 + 0.26 * v * v], c: mul(c, 0.92 + 0.08 * Math.cos(a * 18)), e: 0.18, uv: [u, v] }; }, { wrap: true });
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, P = (r, z) => [Math.sin(a) * r, Math.cos(a) * r, z]; S.tube([[...P(0.03, -0.235), 0.006], [...P(0.5, -0.17), 0.006], [...P(0.99, 0.006), 0.004]], rib, { n: 5, m: 6, ref: [0.3, 0.2, 1] }); S.tube([[...P(0.03, -0.06), 0.004], [...P(0.45, -0.18), 0.004]], mul(rib, 1.2), { n: 4, m: 2, ref: [0.3, 0.2, 1] }); }
  S.tube([[0, 0, -0.3, 0.014], [0, 0, 0.45, 0.014]], mul(rib, 0.8), { n: 8, m: 2, ref: [0, 1, 0] }); S.ball([0, 0, -0.06], 0.03, GOLD, { kind: METAL });
}

// ---------------------------------------------------------------- героини
const parts = (names) => Object.fromEntries(names.map((n) => [n, new Sculpt()]));
const NAMES = ['head', 'torso', 'hips', 'armR', 'armL', 'foreR', 'foreL', 'thighR', 'thighL', 'shinR', 'shinL', 'weapon', 'prop'];
const chestSkin = (skin) => (u, v) => { const x = Math.abs(((u + 0.5) % 1) - 0.5), y = 0.1 - v * 0.22, l = Math.abs(y - 0.036 - x * 0.13), k = x > 0.02 && x < 0.17 ? clamp(1 - l / 0.005, 0, 1) : 0, pit = Math.exp(-((x / 0.016) ** 2) - ((y - 0.045) / 0.012) ** 2); return mix3(skin, [0.86, 0.52, 0.5], Math.max(k * 0.65, pit * 0.6)); };
const neck = (S, skin) => S.tube([[0, 0.04, 0, 0.05, 0.045], [0, 0.1, 0.004, 0.036, 0.036], [0, 0.21, 0.035, 0.036, 0.038]], skin, { kind: SKIN });
/** Спущенная с плеч накидка вокруг груди. */
const drape = (S, c) => { S.tube([[0, -0.035, 0, 0.188, 0.098], [0, -0.07, 0.004, 0.214, 0.128], [0, -0.13, 0.008, 0.212, 0.14], [0, -0.2, 0.006, 0.178, 0.126]], c, { n: 72, m: 18, cap: false, bump: (u, v) => 0.018 * Math.sin(v * 16 + Math.cos(u * TAU) * 3) }); };

function yaomi() {
  const M = parts(NAMES), skin = [1, 0.85, 0.79], c = [0.87, 0.88, 0.95], tip = [0.98, 0.72, 0.78];
  // голова
  const H = M.head; faceMesh(H);
  hair(H, { c, tip, bangs: [[-0.135, -0.03, 0.05], [-0.105, 0.005, 0.055], [-0.07, 0.012, 0.055], [-0.035, -0.004, 0.05], [-0.005, 0.02, 0.05], [0.03, 0.006, 0.045], [0.062, 0.0, 0.034, [0.95, 0.08, 0.16]], [0.09, 0.01, 0.05], [0.125, -0.02, 0.05]], side: [[0.158, 0.34, 0.05], [0.166, 0.5, 0.055, 0.05], [0.15, 0.2, 0.032, 0.115]], back: { n: 13, len: 1.12, spread: 0.13, w: 0.092, wave: 0.05 } });
  for (const s of [-1, 1]) {
    const pts = [[s * 0.082, 0.168, 0.085, 0.031], [s * 0.112, 0.225, 0.125, 0.03], [s * 0.146, 0.3, 0.135, 0.025], [s * 0.15, 0.385, 0.105, 0.016], [s * 0.118, 0.465, 0.055, 0.002]];
    H.tube(pts, (u, v) => (v < 0.14 ? (s > 0 ? INKY : [0.75, 0.16, 0.2]) : v < 0.17 ? GOLD : mix3([0.86, 0.72, 0.62], [1, 0.97, 0.9], smooth(v * 1.6))), { n: 14, m: 24, kind: METAL, em: 0.1, bump: (u, v) => (v > 0.2 ? 0.03 * Math.sin(v * 50) * (1 - v) : 0.1) });
  }
  H.ball([-0.155, 0.15, -0.055], [0.07, 0.072, 0.07], (u, v) => mul(c, 0.86 + 0.14 * Math.cos(u * TAU * 7 + v * 9)), { n: 28, m: 14, kind: HAIR });
  H.flower([-0.178, 0.1, 0.035], [-0.8, 0.2, 0.7], 0.05, [0.92, 0.1, 0.22]); H.flower([-0.135, 0.155, 0.062], [-0.5, 0.5, 0.8], 0.046, [1, 0.94, 0.97], [1, 0.6, 0.7], 6); H.flower([-0.175, 0.035, 0.055], [-0.9, 0, 0.6], 0.04, [1, 0.55, 0.52]); H.flower([-0.2, 0.16, 0.0], [-1, 0.3, 0.2], 0.036, [1, 0.45, 0.6]);
  H.ball([-0.2, -0.015, 0.045], 0.024, (u, v) => (v > 0.45 && v < 0.55 ? [0.4, 0.25, 0.1] : GOLD), { kind: METAL }); H.tube([[-0.2, 0.0, 0.05, 0.007], [-0.208, -0.07, 0.055, 0.007], [-0.21, -0.14, 0.055, 0.007]], (u, v) => mul(CRIMSON, 0.8 + 0.4 * (Math.sin(v * 40) > 0)), { n: 6, m: 24, sway: (v) => v * 0.2 });
  H.ball([-0.211, -0.155, 0.055], 0.02, [0.72, 0.42, 0.95], { em: 0.3, s: 0.2, kind: METAL }); H.tube([[-0.211, -0.17, 0.055, 0.009], [-0.213, -0.2, 0.055, 0.02], [-0.216, -0.3, 0.055, 0.028]], (u) => mul([0.95, 0.16, 0.16], 0.75 + 0.25 * Math.cos(u * TAU * 9)), { n: 27, m: 6, sway: (v) => 0.2 + v * 0.15 });
  for (const [x, y] of [[-0.235, -0.06], [-0.18, -0.08], [-0.232, -0.13], [-0.186, -0.15]]) H.strand([[x, y, 0.05], [x + 0.008, y - 0.03, 0.053], [x, y - 0.06, 0.05]], 0.034, SNOW, { kind: CLOTH, out: [0, 0, 1], thick: 0.1, sway: [0.15, 0.25], end: 0.7 });
  // корпус: чёрный лиф, накидка с золотом, бант с помпоном
  const T = M.torso; neck(T, skin); layer(T, 0.1, -0.12, 0, chestSkin(skin), { kind: SKIN, n: 90, m: 60 }); layer(T, -0.055, -0.46, 0.008, (u, v) => (Math.abs(((u + 0.5) % 1) - 0.5) < 0.012 ? CRIMSON : COAL));
  for (const s of [-1, 1]) { T.strand([[s * 0.055, 0.1, 0.0], [s * 0.05, 0.05, 0.062], [s * 0.028, -0.03, 0.098], [0, -0.1, 0.122]], 0.042, COAL, { kind: CLOTH, out: [0, 0.3, 1], thick: 0.2, end: 1, blunt: 1 }); T.strand([[s * 0.075, 0.085, 0.01], [s * 0.066, 0.04, 0.068], [s * 0.04, -0.035, 0.1], [0, -0.11, 0.122]], 0.02, CRIMSON, { kind: CLOTH, out: [0, 0.3, 1], thick: 0.3, end: 1, blunt: 1 }); }
  drape(T, (u, v) => { if (v < 0.07 || v > 0.95) return GOLD; if (v < 0.16) return COAL; const l = Math.abs(((u * 8 + v * 1.6) % 1) - 0.5), k = Math.abs(((u * 8 - v * 1.6 + 8) % 1) - 0.5); return l < 0.04 || (k < 0.04 && v > 0.5) ? GOLD : hash(Math.floor(u * 90) + Math.floor(v * 14) * 91) > 0.965 ? GOLD : mix3(CRIMSON, WINE, v * 0.6); });
  T.bow([0, -0.15, 0.152], 0.12, [0.92, 0.14, 0.24], { tail: 0.2 }); T.ball([0, -0.135, 0.178], 0.036, (u, v) => mul([1, 0.97, 0.88], 0.9 + 0.1 * Math.sin(u * 60) * Math.sin(v * 40)), { n: 18, m: 12 }); for (const s of [-1, 1]) T.tube([[0, -0.12, 0.165, 0.007], [s * 0.05, -0.06, 0.15, 0.007], [s * 0.06, -0.1, 0.16, 0.007], [0, -0.13, 0.17, 0.007]], (u, v) => mul(CRIMSON, Math.sin(v * 70) > 0 ? 1.1 : 0.7), { n: 6, m: 30 });
  // пояс, юбка, полы, второй меч
  const B = M.hips; B.tube([[0, 0.0, 0, 0.142, 0.115], [0, 0.1, 0, 0.113, 0.092], [0, 0.18, 0, 0.11, 0.09]], (u, v) => (v < 0.06 || v > 0.93 ? GOLD : Math.abs(v - 0.5) < 0.07 ? CRIMSON : (Math.floor(u * 28) + Math.floor(v * 6)) % 2 ? [0.42, 0.06, 0.16] : [0.26, 0.05, 0.12]), { n: 84, m: 20, cap: false });
  B.flower([-0.055, 0.09, 0.105], [-0.3, 0, 1], 0.045, [0.92, 0.12, 0.18]); B.flower([0.03, 0.1, 0.11], [0.2, 0, 1], 0.036, [0.72, 0.52, 0.95], GOLD, 6); B.tube([[-0.055, 0.05, 0.11, 0.006], [-0.06, -0.06, 0.15, 0.006], [-0.07, -0.16, 0.19, 0.006]], CRIMSON, { n: 6, m: 8, sway: (v) => v * 0.2 });
  B.skirt(0.03, -0.4, [0.135, 0.11], [0.27, 0.25], (a, v) => (v > 0.95 ? GOLD : v > 0.86 && v < 0.89 ? GOLD : COAL), { pleats: 22, amp: 0.07, n: 132 }); B.skirt(0.0, -0.45, [0.13, 0.105], [0.262, 0.242], (a, v) => (v > 0.9 ? [0.95, 0.2, 0.3] : [0.6, 0.06, 0.16]), { pleats: 26, amp: 0.09, n: 132 });
  const gold = (a, v, base) => { const r = (cu, cv, R, asp) => { const d = Math.hypot((a - cu) * asp, v - cv) / R; return d < 1 && (d > 0.82 || Math.abs(Math.sin(Math.atan2(v - cv, (a - cu) * asp) * 2)) < 0.22 && d > 0.2); }; return v > 0.965 || (v > 0.9 && v < 0.92) ? GOLD : base; };
  B.skirt(0.05, -0.52, [0.142, 0.118], [0.24, 0.285], (a, v) => { let b = ((a + 0.5) % 1) - 0.5, base = mix3(CRIMSON, WINE, v * 0.55); if (Math.abs(b) > 0.085) return GOLD; const circ = [[0, 0.66, 0.09], [-0.045, 0.4, 0.07], [0.045, 0.28, 0.06]].some(([x, y, r]) => { const d = Math.hypot((b - x) * 2.6, v - y) / r; return d < 1 && (d > 0.8 || Math.abs(Math.abs((b - x) * 2.6) - Math.abs(v - y)) < 0.012); }); return circ || v > 0.965 || (v > 0.88 && v < 0.905) ? GOLD : base; }, { f: -0.095, t: 0.095, n: 30, m: 40 });
  for (const s of [-1, 1]) B.skirt(0.05, -0.74, [0.142, 0.12], [0.27, 0.31], (a, v) => { const b = Math.abs(a - 0.5); if (b < 0.015 || b > 0.205 || v > 0.97) return GOLD; const cl = Math.abs(((v * 5 + Math.floor(b * 30) * 0.37) % 1) - 0.5) < 0.09 && v > 0.45 && hash(Math.floor(v * 5) + s) > 0.3; return cl ? GOLD : mix3(CRIMSON, WINE, v * 0.7); }, { f: s > 0 ? 0.29 : 0.51, t: s > 0 ? 0.49 : 0.71, n: 30, m: 36, sway: 0.9, z: -0.06 });
  B.bow([0, 0.1, -0.12], 0.2, [0.9, 0.13, 0.22], { out: [0, 0, -1], tail: 0.5, sway: 0.7 });
  sheath(B, [0.15, 0.06, 0.12], [0.24, -0.14, -0.62], [0.34, 0.05, 0.12], CRIMSON); hilt(B, [0.148, 0.065, 0.13], [0.11, 0.15, 0.36], [0.6, 0.5, 0.75], GOLD, GOLD); sheath(B, [0.17, 0.0, 0.06], [0.25, -0.24, -0.64], INKY, SNOW);
  for (const [a, f, s] of [['armR', 'foreR', -1], ['armL', 'foreL', 1]]) {
    arm(M[a], skin); M[a].tube([[0, 0.13, 0, 0.056], [0, 0.2, 0, 0.068], [0, 0.32, 0, 0.066]], (u, v) => (v < 0.12 ? GOLD : v < 0.3 ? CRIMSON : COAL), { m: 14, n: 24, cap: false });
    hand(M[f], skin); sleeve(M[f], { drop: 0.25, w: 0.088, w0: 0.066, c: (u, v) => (v > 0.95 ? CRIMSON : (v > 0.86 && v < 0.89) ? GOLD : (() => { const du = Math.abs(((u + 0.5) % 1) - 0.5) * 6, dv = Math.abs(v - 0.62) * 3; const q = Math.max(du, dv); return (q > 0.32 && q < 0.42) || Math.abs(du + dv - 0.5) < 0.05 ? GOLD : mix3(COAL, [0.3, 0.16, 0.22], v); })()), n: 64, m: 40 }); ruffle(M[f], 0.262, 0.09, 0.255, [0.93, 0.14, 0.24]);
  }
  for (const s of ['R', 'L']) leg(M['thigh' + s], M['shin' + s], skin, (v) => (v > 0.58 ? COAL : v > 0.54 ? CRIMSON : null), () => COAL, [0.72, 0.09, 0.15], { heel: 1 });
  katana(M.weapon, { grip: [0.75, 0.1, 0.18], wrap: SNOW, guard: GOLD, blade: (v) => mix3([0.95, 0.85, 0.98], [1, 0.22, 0.28], smooth(v * 1.3)), hamon: (v) => mix3([1, 1, 1], [1, 0.6, 0.6], v), len: 1.16 });
  umbrella(M.prop, { cloth: [0.62, 0.1, 0.32], ring: [0.95, 0.8, 0.88], rib: [0.4, 0.12, 0.2], flowers: scatter(16, [[0.95, 0.65, 0.35], [0.85, 0.35, 0.45]], 0.05, 0.075, 3).map((f) => [f[0], 0.66 + f[1] * 0.27, f[2], f[3], f[4]]), asp: 4.6 });
  return M;
}

function luna() {
  const M = parts(NAMES), skin = [1, 0.87, 0.84], c = [0.94, 0.94, 1], tip = [0.72, 0.8, 1];
  const H = M.head; faceMesh(H);
  hair(H, { c, tip, bangs: [[-0.13, -0.035, 0.045], [-0.1, 0.0, 0.05], [-0.068, 0.012, 0.045], [-0.035, -0.012, 0.045], [-0.005, 0.004, 0.04], [0.028, -0.014, 0.045], [0.06, 0.01, 0.045], [0.095, 0.0, 0.05], [0.13, -0.03, 0.045]], side: [[0.158, 0.42, 0.048], [0.168, 0.62, 0.055, 0.05], [0.148, 0.24, 0.026, 0.118]], back: { n: 15, len: 1.36, spread: 0.24, w: 0.095, wave: 0.1 } });
  // полумесяц, бант, подвески
  crescent(H, [-0.152, 0.165, 0.088], 0.092, -0.7, (u, v) => mix3([0.72, 0.84, 1], [1, 1, 1], 0.5 + 0.5 * Math.cos(u * TAU)), { k: 0.42, em: 0.75, plane: [norm([0.9, 0, 0.42]), [0, 1, 0]] });
  H.flower([-0.165, 0.085, 0.098], [-0.6, 0, 0.8], 0.038, SILVER, [0.4, 0.6, 1], 8); H.bow([-0.17, 0.055, 0.098], 0.09, NAVY, { tail: 0.16, sway: 0.25 });
  H.strand([[-0.17, 0.06, 0.08], [-0.25, 0.05, 0.02], [-0.33, 0.08, -0.06], [-0.42, 0.03, -0.12]], 0.05, NAVY, { kind: CLOTH, out: [0, 1, 0.4], thick: 0.1, end: 0.9, sway: [0, 0.5] });
  for (const [x, l] of [[-0.185, 0.2], [-0.165, 0.27], [-0.148, 0.16]]) { H.chain([[x, 0.05, 0.1], [x - 0.004, 0.05 - l * 0.5, 0.11], [x, 0.05 - l, 0.108]]); H.tube([[x, 0.05 - l, 0.108, 0.001], [x, 0.035 - l, 0.108, 0.012], [x, -0.005 - l, 0.108, 0.001]], [0.45, 0.62, 1], { n: 4, m: 4, em: 0.6, kind: METAL, sway: () => 0.1 }); }
  // корпус: белая блуза с высоким воротом, пелерина
  const T = M.torso; neck(T, skin); layer(T, 0.1, -0.46, 0.008, (u, v) => { const b = ((u + 0.5) % 1) - 0.5; return Math.abs(b) < 0.012 ? NAVY : Math.abs(Math.abs(b) - 0.06) < 0.008 ? SILVER : Math.abs(b) < 0.055 && Math.sin(v * 60) > 0.7 ? [0.8, 0.84, 0.97] : SNOW; }, { n: 72 });
  T.tube([[0, 0.07, 0.0, 0.055, 0.052], [0, 0.13, 0.012, 0.046, 0.046]], (u, v) => (v > 0.75 ? SNOW : v > 0.5 ? NAVY : SNOW), { n: 40, m: 8, cap: false, bump: (u, v) => (v > 0.75 ? 0.1 * Math.cos(u * TAU * 16) : 0) });
  T.skirt(0.075, -0.2, [0.06, 0.052], [0.245, 0.185], (a, v) => (v > 0.96 ? SILVER : v > 0.84 && v < 0.93 ? NAVY : v > 0.79 && v < 0.81 ? SILVER : SNOW), { curveOut: 0.62, pleats: 12, amp: 0.05, n: 96, m: 24, sway: 0.08, f: 0.045, t: 0.955 }); T.skirt(0.06, -0.24, [0.055, 0.05], [0.236, 0.178], (a, v) => (v > 0.9 ? [0.5, 0.58, 0.9] : NAVY), { curveOut: 0.62, pleats: 12, amp: 0.05, n: 96, sway: 0.1, f: 0.06, t: 0.94 });
  T.bow([0, 0.03, 0.095], 0.1, NAVY, { tail: 0.24 }); T.ball([0, 0.03, 0.112], [0.016, 0.02, 0.01], [0.5, 0.7, 1], { em: 0.6, kind: METAL }); T.chain([[-0.12, -0.02, 0.12], [-0.06, -0.1, 0.15], [0.02, -0.13, 0.15], [0.1, -0.06, 0.14], [0.14, -0.01, 0.11]]); T.chain([[0.02, -0.05, 0.13], [0.05, -0.2, 0.12], [0.06, -0.36, 0.1]]); T.flower([0.14, -0.02, 0.12], [0.5, 0, 1], 0.026, SILVER, [0.5, 0.7, 1], 4);
  const B = M.hips; B.tube([[0, 0.05, 0, 0.128, 0.105], [0, 0.13, 0, 0.112, 0.091]], (u, v) => (v < 0.12 || v > 0.88 ? SILVER : NAVY), { n: 40, cap: false }); B.bow([-0.09, 0.08, 0.1], 0.13, NAVY, { tail: 0.36, sway: 0.4 }); B.flower([-0.09, 0.085, 0.125], [-0.4, 0, 1], 0.034, SILVER, [0.5, 0.7, 1], 8);
  B.skirt(0.0, -0.44, [0.135, 0.11], [0.3, 0.28], (a, v) => (v > 0.95 ? [0.75, 0.8, 0.98] : [0.9, 0.92, 1]), { pleats: 24, amp: 0.1, n: 144 }); B.skirt(0.04, -0.38, [0.135, 0.11], [0.3, 0.28], (a, v) => (v > 0.95 ? SILVER : mix3([0.24, 0.24, 0.5], NAVY, v)), { pleats: 18, amp: 0.06, n: 108 });
  B.skirt(0.07, -0.36, [0.132, 0.108], [0.33, 0.31], (a, v) => (v > 0.96 || (v > 0.86 && v < 0.88) ? SILVER : v > 0.88 && Math.sin(a * TAU * 60) > 0.3 ? [0.78, 0.83, 1] : SNOW), { f: 0.075, t: 0.925, pleats: 9, amp: 0.05, n: 108, m: 24, hem: (a) => 0.1 * Math.cos(a * TAU) });
  for (const [f, t] of [[0.32, 0.49], [0.51, 0.68]]) { B.skirt(0.07, -0.86, [0.135, 0.112], [0.4, 0.42], (a, v) => { const e = Math.min(a - f, t - a); return e < 0.008 || v > 0.975 ? SILVER : e < 0.022 || v > 0.93 ? NAVY : SNOW; }, { f, t, n: 36, m: 30, sway: 1, z: -0.12 }); B.skirt(0.06, -0.84, [0.13, 0.107], [0.39, 0.41], () => NAVY, { f, t, n: 18, sway: 1, z: -0.12 }); }
  B.chain([[-0.09, 0.07, 0.13], [-0.02, -0.06, 0.21], [0.08, -0.1, 0.22], [0.16, -0.03, 0.17]], SILVER, 0.008); B.chain([[-0.1, 0.05, 0.13], [-0.13, -0.12, 0.21], [-0.14, -0.26, 0.26]], SILVER, 0.007); B.tube([[-0.14, -0.26, 0.262, 0.001], [-0.14, -0.29, 0.266, 0.02], [-0.14, -0.35, 0.272, 0.001]], [0.5, 0.68, 1], { n: 4, m: 4, em: 0.6, kind: METAL });
  for (const [a, f] of [['armR', 'foreR'], ['armL', 'foreL']]) {
    M[a].tube([[0, -0.03, 0, 0.04], [0, 0.0, 0, 0.058], [0, 0.15, 0, 0.056], [0, 0.32, 0, 0.066]], (u, v) => (Math.abs(((u + 0.5) % 1) - 0.5) < 0.02 ? SILVER : SNOW), { n: 40, bump: (u, v) => 0.04 * Math.sin(v * 25 + u * 8) });
    hand(M[f], skin); sleeve(M[f], { drop: 0.27, w: 0.095, w0: 0.068, c: (u, v) => (v > 0.96 ? SILVER : v > 0.82 && v < 0.91 ? NAVY : v > 0.77 && v < 0.785 ? SILVER : SNOW), inner: [0.2, 0.24, 0.5], n: 56, m: 40 }); ruffle(M[f], 0.262, 0.086, 0.262, [0.9, 0.93, 1]);
  }
  leg(M.thighR, M.shinR, skin, () => null, (v) => (v < 0.3 ? null : v < 0.36 ? NAVY : v < 0.39 ? SILVER : SNOW), NAVY, { heel: 1, boot: true }); leg(M.thighL, M.shinL, skin, (v) => (v > 0.5 && v < 0.55 ? NAVY : null), (v) => (v < 0.3 ? null : v < 0.36 ? NAVY : v < 0.39 ? SILVER : SNOW), NAVY, { heel: 1, boot: true });
  crescent(M.thighL, [0, 0.31, -0.075], 0.022, -1.5, SILVER, { em: 0.5, k: 0.5 });
  // арбалет: серебряная ложа и дуги-полумесяцы; ось y — вперёд, дуги вдоль x
  const W = M.weapon; W.tube([[0, -0.36, 0.02, 0.026, 0.07], [0, -0.24, 0.015, 0.022, 0.045], [0, -0.1, 0.01, 0.024, 0.036], [0, 0.2, 0, 0.024, 0.032], [0, 0.5, 0, 0.018, 0.026]], (u, v) => (v < 0.1 || (v > 0.34 && v < 0.38) || v > 0.95 ? GOLD : Math.abs(Math.sin(v * 30 + Math.cos(u * TAU) * 2)) < 0.16 ? SILVER : NAVY), { n: 20, m: 50, kind: METAL });
  crescent(W, [0, 0.13, -0.02], 0.36, Math.PI / 2, (u, v) => mix3([0.55, 0.7, 1], [1, 1, 1], 0.5 + 0.5 * Math.cos(u * TAU)), { k: 0.24, em: 0.55, d: 0.16, span: 1.75, kind: METAL }); crescent(W, [0, 0.27, -0.02], 0.2, Math.PI / 2, SILVER, { k: 0.2, em: 0.35, d: 0.2, span: 1.9, kind: METAL });
  for (const s of [-1, 1]) { W.tube([[s * 0.34, 0.08, -0.02, 0.004], [0, -0.03, -0.03, 0.004]], [0.8, 0.92, 1], { n: 5, m: 2, em: 0.9 }); W.flower([s * 0.13, 0.43, -0.02], [0, 0, -1], 0.04, SILVER, [0.5, 0.7, 1], 4); }
  W.tube([[0, -0.02, -0.035, 0.009], [0, 0.55, -0.035, 0.009]], [0.75, 0.9, 1], { n: 6, m: 3, em: 0.95 }); W.tube([[0, 0.55, -0.035, 0.026], [0, 0.68, -0.035, 0.001]], [0.9, 0.97, 1], { n: 4, m: 3, em: 1 });
  crescent(M.prop, [0, 0, 0], 0.86, 0.55, (u, v) => mul(mix3([0.62, 0.72, 1], [0.95, 0.97, 1], 0.5 + 0.5 * Math.cos(u * TAU)), 0.9 + 0.1 * Math.sin(v * 40 + u * 20)), { k: 0.42, em: 0.8, d: 0.04 });
  for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.35 + hash(i) * 0.9, s = 0.012 + hash(i + 5) * 0.02, p = [Math.cos(a) * r, Math.sin(a) * r, 0.1]; for (const d of [[1, 0, 0], [0, 1, 0]]) M.prop.tube([[...add(p, mul(d, -s * 2)), 0.001], [...p, s * 0.35], [...add(p, mul(d, s * 2)), 0.001]], [0.9, 0.95, 1], { n: 4, m: 4, em: 1, ref: [0.1, 0.1, 1] }); }
  return M;
}

function aurora() {
  const M = parts(NAMES), skin = [1, 0.87, 0.83], c = [0.9, 0.87, 0.95], tip = [0.93, 0.74, 0.92];
  const H = M.head; faceMesh(H);
  hair(H, { c, tip, bangs: [[-0.135, -0.05, 0.05], [-0.108, -0.015, 0.055], [-0.075, 0.006, 0.055], [-0.04, 0.0, 0.05], [-0.008, 0.014, 0.05], [0.03, 0.006, 0.05], [0.07, 0.022, 0.05], [0.105, 0.012, 0.045], [0.138, -0.02, 0.035]], side: [[0.158, 0.3, 0.046, 0.085, 0.03], [0.15, 0.16, 0.026, 0.115]], back: { n: 7, len: 0.26, spread: 0.03, w: 0.075, wave: 0.04 } });
  H.strand([[0.12, 0.15, 0.06], [0.166, 0.05, 0.075], [0.172, -0.08, 0.08], [0.2, -0.22, 0.07], [0.27, -0.34, 0.05]], 0.034, [0.98, 0.36, 0.66], { tip: [1, 0.6, 0.85], out: [1, 0, 0.4], sway: [0, 0.3], em: 0.1 });
  // пучок, косичка-ободок, цветы
  H.ball([0.02, 0.0, -0.2], [0.115, 0.105, 0.085], (u, v) => mul(c, 0.84 + 0.16 * Math.cos(u * TAU * 6 + v * 10)), { n: 40, m: 20, kind: HAIR }); H.tube(Array.from({ length: 9 }, (_, i) => { const a = i / 8 * TAU; return [0.02 + Math.cos(a) * 0.09, Math.sin(a) * 0.085, -0.2, 0.024]; }), (u, v) => mul(c, 0.8 + 0.2 * Math.sin(v * 80 + u * 6)), { n: 8, m: 60, kind: HAIR, ref: [0, 0, 1], bump: (u, v) => 0.18 * Math.sin(v * 80 + u * 6) });
  for (const [x, l] of [[-0.05, 0.5], [0.06, 0.62], [0.11, 0.42]]) H.strand([[x, -0.06, -0.21], [x * 1.4, -0.06 - l * 0.35, -0.24], [x * 1.9 + 0.02, -0.06 - l * 0.7, -0.22], [x * 2.6 + 0.04, -0.06 - l, -0.24]], 0.06, c, { tip, out: [0, 0, -1], sway: [0, l] });
  const F = (p, n, r, k, h, q) => H.flower(p, n, r, k, h, q); F([0.17, 0.085, -0.01], [1, 0.3, 0.3], 0.052, [0.95, 0.18, 0.32]); F([0.182, 0.01, -0.035], [1, 0, 0.1], 0.044, [1, 0.95, 0.98], [1, 0.6, 0.4], 6); F([0.142, 0.145, -0.035], [0.8, 0.7, 0], 0.044, [1, 0.6, 0.75]); F([0.15, 0.03, -0.115], [0.9, 0.1, -0.6], 0.046, MAGENTA); F([0.17, -0.05, -0.075], [1, -0.3, -0.2], 0.034, [0.4, 0.6, 1]); F([0.12, 0.11, -0.12], [0.7, 0.6, -0.6], 0.036, VIOLET);
  for (const [z, l] of [[-0.02, 0.17], [-0.05, 0.22], [-0.08, 0.14]]) { H.chain([[0.19, -0.03, z], [0.2, -0.03 - l / 2, z], [0.198, -0.03 - l, z]], GOLD, 0.005); H.flower([0.198, -0.035 - l, z], [1, 0, 0.3], 0.018, [1, 0.6, 0.8]); }
  const T = M.torso; neck(T, skin); layer(T, 0.1, -0.12, 0, chestSkin(skin), { kind: SKIN, n: 90, m: 60 }); layer(T, -0.06, -0.46, 0.008, (u, v) => mix3(TEAL, [0.1, 0.4, 0.75], v));
  const list = scatter(22, [MAGENTA, VIOLET, TEAL, [0.98, 0.55, 0.75], NAVY], 0.1, 0.17, 1);
  drape(T, (u, v) => (v < 0.06 ? SNOW : v < 0.1 ? MAGENTA : v > 0.95 ? NAVY : blooms(mix3(TEAL, SNOW, smooth((v - 0.15) * 2.4 + 0.25 * Math.sin(u * TAU * 3))), u, v, list, 5)));
  T.strand([[-0.02, -0.05, 0.12], [0.02, -0.12, 0.15], [0.0, -0.2, 0.14]], 0.05, SNOW, { kind: CLOTH, out: [0, 0, 1], thick: 0.15, end: 1 });
  const B = M.hips; B.tube([[0, 0.0, 0, 0.146, 0.118], [0, 0.1, 0, 0.12, 0.098], [0, 0.2, 0, 0.114, 0.094]], (u, v) => (v < 0.05 || v > 0.95 ? GOLD : v > 0.42 && v < 0.6 ? (Math.sin(u * 200) > 0 ? MAGENTA : [0.75, 0.1, 0.45]) : blooms(NAVY, u, v, scatter(10, [[0.6, 0.7, 1], VIOLET], 0.12, 0.17, 6), 4)), { n: 84, m: 24, cap: false }); B.flower([0, 0.1, 0.108], [0, 0, 1], 0.034, [0.5, 0.95, 1], [1, 1, 1], 6);
  // длинное кимоно с запахом: белая ткань, цветы, волны у подола
  const big = scatter(34, [TEAL, MAGENTA, VIOLET, [0.3, 0.5, 0.95], [0.98, 0.5, 0.75], [0.2, 0.8, 0.8]], 0.05, 0.095, 2);
  const cloth = (a, v) => { const wave = 0.84 + 0.05 * Math.sin(a * TAU * 5) + 0.02 * Math.sin(a * TAU * 13); let q = v > wave ? mix3([0.12, 0.45, 0.85], NAVY, (v - wave) * 5) : mix3(SNOW, [0.78, 0.92, 1], v); if (v > wave && v < wave + 0.018) q = [0.8, 0.95, 1]; q = blooms(q, a, v, big, 1.6); return v > 0.985 ? GOLD : q; };
  B.skirt(0.05, -0.84, [0.144, 0.118], [0.265, 0.27], cloth, { n: 144, m: 64, curveOut: 0.8, sway: 0.45, pleats: 7, amp: 0.045, f: 0.03, t: 0.985 }); B.skirt(0.05, -0.8, [0.15, 0.124], [0.275, 0.285], (a, v) => (a > 0.072 ? (v > 0.98 ? GOLD : MAGENTA) : cloth(a + 0.31, v)), { f: -0.09, t: 0.08, n: 36, m: 48, curveOut: 0.8, sway: 0.4 }); B.skirt(0.0, -0.8, [0.13, 0.105], [0.24, 0.245], (a, v) => (v > 0.9 ? [1, 0.75, 0.88] : [0.95, 0.9, 0.98]), { sway: 0.4 });
  B.bow([0, 0.14, -0.125], 0.24, VIOLET, { out: [0, 0, -1], tail: 0.62, sway: 0.7, dark: MAGENTA }); B.tube([[-0.02, 0.1, 0.115, 0.007], [-0.05, -0.06, 0.15, 0.007], [-0.06, -0.2, 0.19, 0.007]], [0.3, 0.85, 0.95], { n: 6, sway: (v) => v * 0.25 }); B.tube([[-0.06, -0.2, 0.19, 0.01], [-0.062, -0.24, 0.195, 0.02], [-0.064, -0.32, 0.2, 0.026]], (u) => mul([0.3, 0.85, 0.95], 0.75 + 0.25 * Math.cos(u * TAU * 8)), { n: 24, sway: () => 0.28 });
  const white = scatter(26, [[0.95, 0.95, 1], [0.75, 0.7, 0.95], [0.6, 0.75, 1]], 0.07, 0.12, 9), col = scatter(24, [TEAL, MAGENTA, VIOLET, [0.98, 0.55, 0.78]], 0.08, 0.13, 4);
  for (const [a, f, d] of [['armR', 'foreR', 0], ['armL', 'foreL', 1]]) {
    const base = (u, v) => (d ? blooms([0.12, 0.09, 0.2], u, v, white, 1.8) : blooms(mix3(SNOW, [0.6, 0.9, 1], v * 0.6), u, v, col, 1.8));
    arm(M[a], skin); M[a].tube([[0, 0.12, 0, 0.058], [0, 0.2, 0, 0.07], [0, 0.32, 0, 0.068]], (u, v) => (v < 0.1 ? GOLD : base(u, v * 0.5)), { n: 36, m: 20, cap: false });
    hand(M[f], skin); sleeve(M[f], { drop: 0.46, w: 0.075, w0: 0.067, c: (u, v) => (v > 0.96 ? (d ? VIOLET : MAGENTA) : base(u, v)), inner: d ? [0.4, 0.15, 0.6] : [0.8, 0.2, 0.5], sway: 0.35, n: 72, m: 44 });
  }
  for (const s of ['R', 'L']) leg(new Sculpt(), M['shin' + s], skin, () => null, (v) => (v > 0.72 ? SNOW : null), SNOW, { heel: 1 });
  // копьё: белая оплётка, чёрная гарда-цветок, длинный клинок
  const W = M.weapon; W.tube([[0, -0.82, 0, 0.018], [0, 1.02, 0, 0.018]], (u, v) => { const a = (v * 26) % 1; return v < 0.02 || v > 0.985 ? GOLD : Math.abs(a - Math.abs(u * 2 - 1)) < 0.16 ? [0.4, 0.36, 0.7] : SNOW; }, { n: 12, m: 130 }); W.ball([0, -0.83, 0], 0.03, GOLD, { kind: METAL });
  W.flower([0, 1.04, 0.0], [0, 1, 0], 0.085, [0.16, 0.16, 0.32], GOLD, 6); W.flower([0, 1.02, 0.0], [0, -1, 0], 0.06, MAGENTA, GOLD, 5);
  W.grid(12, 30, (u, v) => { const a = u * TAU, y = lerp(1.05, 1.78, v), w = 0.042 * (v > 0.82 ? Math.pow((1 - v) / 0.18, 0.7) : 0.82 + 0.18 * Math.sin(v * 5)); return { p: [Math.sin(a) * 0.011 * (1 - v * 0.5), y, Math.cos(a) * w - 0.03 * v * v], c: Math.abs(Math.cos(a)) > 0.62 + 0.1 * Math.sin(v * 40) ? [0.95, 1, 1] : mix3([0.15, 0.6, 0.98], [0.5, 0.85, 1], v), e: 0.5, uv: [u, v] }; }, { wrap: true, center: (v) => [0, lerp(1.05, 1.78, v), -0.03 * v * v], kind: METAL });
  for (const [q, x] of [[MAGENTA, 0.02], [TEAL, -0.02]]) W.strand([[x, 0.98, 0], [x * 3, 0.88, 0.05], [x * 2, 0.74, 0.04], [x * 4, 0.6, 0.07]], 0.04, q, { kind: CLOTH, out: [0, 0, 1], thick: 0.1, end: 0.8, sway: [0, 0.3] });
  umbrella(M.prop, { cloth: [0.36, 0.14, 0.62], ring: [0.42, 0.17, 0.7], rib: [0.14, 0.08, 0.25], flowers: scatter(64, [[0.85, 0.6, 0.98], [0.95, 0.7, 0.95], [0.65, 0.42, 0.9]], 0.045, 0.085, 8).map((f) => [f[0], 0.2 + f[1] * 0.78, f[2], f[3], f[4]]), asp: 4.2 });
  return M;
}

function reya() {
  const M = parts(NAMES), skin = [0.98, 0.87, 0.85], c = [0.88, 0.92, 1], tip = [0.6, 0.74, 0.92];
  const H = M.head; faceMesh(H);
  hair(H, { c, tip, bangs: [[-0.14, -0.05, 0.045], [-0.11, -0.012, 0.05], [-0.078, -0.03, 0.045], [-0.05, 0.0, 0.05], [-0.018, -0.045, 0.045], [0.012, -0.01, 0.045], [0.04, -0.03, 0.04], [0.075, 0.004, 0.05], [0.108, -0.02, 0.05], [0.14, -0.045, 0.045]], side: [[0.16, 0.2, 0.05, 0.085, -0.02], [0.17, 0.25, 0.055, 0.045, 0.03], [0.148, 0.13, 0.026, 0.115]], back: { n: 11, len: 0.3, spread: 0.1, w: 0.095, wave: 0.09 } });
  // торчащие пряди
  [[0.06, 0.2, 0.02, 0.2, 0.26, 0.06], [-0.05, 0.2, -0.03, -0.14, 0.3, -0.05], [0.12, 0.13, -0.05, 0.27, 0.14, -0.1], [-0.13, 0.1, -0.08, -0.27, 0.06, -0.14], [0.0, 0.2, -0.06, 0.04, 0.31, -0.14], [0.1, 0.02, -0.14, 0.22, -0.04, -0.24], [-0.09, 0.03, -0.15, -0.18, -0.05, -0.26], [0.03, 0.21, 0.04, -0.03, 0.3, 0.1]].forEach(([x, y, z, X, Y, Z], i) => H.strand([[x, y, z], [lerp(x, X, 0.4), lerp(y, Y, 0.65) + 0.015, lerp(z, Z, 0.4)], [X, Y, Z]], 0.055, c, { tip, out: [X - x, 1, Z - z], seed: i, sway: [0, 0.06], blunt: 0.9 }));
  // тёмное украшение: перья, цветы, лента
  for (const [x, y, z, r] of [[-0.24, 0.24, 0.02, 1], [-0.25, 0.17, 0.03, 1], [-0.21, 0.29, -0.02, 1], [-0.24, 0.1, 0.0, 1]]) H.strand([[-0.15, 0.14, 0.04], [lerp(-0.15, x, 0.6), lerp(0.14, y, 0.6) + 0.02, 0.05], [x, y, z]], 0.05, INKY, { tip: [0.12, 0.35, 0.5], kind: CLOTH, out: [-0.3, 0.2, 1], thick: 0.14 });
  H.flower([-0.16, 0.135, 0.072], [-0.7, 0.3, 0.7], 0.05, [0.12, 0.14, 0.24], CYAN, 6); H.flower([-0.178, 0.07, 0.05], [-0.9, 0, 0.5], 0.034, [0.16, 0.2, 0.34], CYAN); H.strand([[-0.17, 0.12, 0.05], [-0.26, 0.1, 0.0], [-0.33, 0.14, -0.06], [-0.42, 0.06, -0.12], [-0.5, 0.09, -0.2]], 0.04, CYAN, { tip: [0.1, 0.5, 0.9], kind: CLOTH, out: [0, 1, 0.3], thick: 0.1, end: 0.7, sway: [0, 0.6], em: 0.6 });
  H.tube([[-0.13, -0.09, 0.03, 0.004], [-0.135, -0.13, 0.04, 0.004]], SILVER, { n: 5, m: 2, kind: METAL }); H.tube([[-0.135, -0.13, 0.04, 0.001], [-0.135, -0.15, 0.04, 0.01], [-0.135, -0.19, 0.04, 0.001]], CYAN, { n: 4, m: 4, em: 0.8 });
  const T = M.torso; neck(T, skin); layer(T, 0.09, -0.46, 0.006, (u, v) => { const b = ((u + 0.5) % 1) - 0.5; return Math.abs(b) < 0.008 ? SILVER : Math.abs(Math.sin(v * 22 + Math.cos(u * TAU * 4) * 3)) < 0.12 ? [0.25, 0.3, 0.42] : INKY; }, { n: 72, m: 40 });
  const ink = (u, v, s) => { const n = Math.sin(u * 31 + s) * Math.sin(v * 17 + s * 2) + 0.5 * Math.sin(u * 67 + v * 41 + s) + 0.3 * Math.sin(u * 140 - v * 90); return n > 0.98; };
  layer(T, 0.07, -0.47, (t) => 0.024 + 0.014 * Math.sin(t * 5), (u, v) => { const e = Math.min(u - 0.085, 0.915 - u); return e < 0.012 ? CYAN : e < 0.055 ? (Math.abs(Math.sin(v * 40)) < 0.25 ? [0.3, 0.4, 0.55] : INKY) : ink(u, v, 1) ? INKY : SNOW; }, { from: 0.085, to: 0.915, n: 80, m: 40 });
  T.tube([[0, 0.03, -0.004, 0.11, 0.085], [0, 0.09, 0.0, 0.112, 0.1], [0, 0.17, 0.0, 0.128, 0.122]], (u, v) => (v > 0.93 || u < 0.135 || u > 0.865 ? SILVER : Math.abs(Math.sin(u * 60 + Math.sin(v * 12))) < 0.14 && v > 0.4 ? [0.2, 0.5, 0.7] : INKY), { from: 0.12, to: 0.88, n: 60, m: 16, cap: false });
  for (const s of [-1, 1]) { T.tube([[s * 0.07, 0.0, 0.115, 0.005], [s * 0.05, -0.1, 0.15, 0.005], [s * 0.07, -0.16, 0.146, 0.005]], SILVER, { n: 5, kind: METAL }); T.ball([s * 0.07, 0.0, 0.112], 0.012, CYAN, { em: 0.7 }); }
  const B = M.hips; B.skirt(0.12, -0.42, [0.142, 0.118], [0.25, 0.25], (a, v) => { const e = Math.min(a - 0.1, 0.9 - a); return e < 0.01 || v > 0.965 ? CYAN : e < 0.045 || v > 0.86 ? (Math.abs(Math.sin(a * 90 + v * 20)) < 0.2 ? [0.25, 0.4, 0.55] : INKY) : ink(a, v, 4) ? INKY : SNOW; }, { f: 0.1, t: 0.9, n: 110, m: 40, sway: 0.7, pleats: 9, amp: 0.05, hem: (a) => 0.1 * Math.cos(a * TAU) });
  B.tube([[0, 0.05, 0, 0.152, 0.126], [0, 0.13, 0, 0.142, 0.118]], (u, v) => (v < 0.12 || v > 0.88 ? SILVER : INKY), { n: 40, m: 10, cap: false }); B.tube([[0, 0.09, 0.118, 0.03, 0.012], [0, 0.092, 0.134, 0.03, 0.03]], SILVER, { ref: [0, 1, 0], n: 4, m: 3, kind: METAL }); B.strand([[-0.05, 0.06, 0.12], [-0.08, -0.1, 0.16], [-0.09, -0.3, 0.2]], 0.045, INKY, { tip: [0.1, 0.45, 0.65], kind: CLOTH, out: [0, 0, 1], thick: 0.12, end: 1, sway: [0, 0.4] });
  B.tube([[0, 0.02, 0, 0.145, 0.118], [0, -0.1, 0, 0.15, 0.125]], [0.17, 0.18, 0.27], { n: 30 });
  sheath(B, [0.165, 0.05, 0.1], [0.27, -0.16, -0.62], INKY, CYAN); sheath(B, [0.18, -0.02, 0.05], [0.29, -0.27, -0.64], [0.14, 0.16, 0.25], SILVER); hilt(B, [0.178, -0.015, 0.06], [0.14, 0.07, 0.3], INKY, SILVER, SILVER);
  for (const [a, f, s] of [['armR', 'foreR', 2], ['armL', 'foreL', 5]]) {
    M[a].tube([[0, -0.04, 0, 0.045], [0, 0.0, 0, 0.072], [0, 0.12, 0, 0.078], [0, 0.24, 0, 0.074], [0, 0.33, 0, 0.066]], (u, v) => (ink(u, v * 1.4, s) ? INKY : v > 0.42 && v < 0.5 ? INKY : v > 0.4 && v < 0.52 ? CYAN : SNOW), { n: 48, m: 36, bump: (u, v) => 0.05 * Math.sin(v * 22 + u * 9) });
    hand(M[f], skin); sleeve(M[f], { drop: 0.1, w: 0.078, w0: 0.074, y1: 0.26, c: (u, v) => (v > 0.95 ? CYAN : v > 0.76 ? INKY : ink(u, v * 1.3, s + 3) ? INKY : SNOW), n: 56, m: 36, sway: 0.1 });
  }
  const pants = [0.17, 0.18, 0.27]; for (const s of ['R', 'L']) leg(M['thigh' + s], M['shin' + s], skin, (v) => (v > 0.4 && v < 0.44 ? SILVER : pants), (v) => (v > 0.42 && v < 0.46 ? CYAN : v > 0.44 ? INKY : pants), INKY, { heel: 1, boot: true, wide: 1.32 });
  katana(M.weapon, { grip: SNOW, wrap: INKY, guard: SILVER, blade: (v) => mix3([0.75, 0.95, 1], [0.15, 0.75, 1], v), hamon: () => [0.95, 1, 1], len: 0.98 });
  return M;
}

// ---------------------------------------------------------------- дракон Рэи и луна
export function dragonParts() {
  const coal = [0.12, 0.14, 0.24], blue = [0.12, 0.7, 1], pale = [0.75, 0.95, 1], h = new Sculpt(), j = new Sculpt(), b = new Sculpt(), t = new Sculpt();
  const scales = (u, v, k = 1) => { const a = (v * 14 * k) % 1, q = Math.abs((((u * 22) + Math.floor(v * 14 * k) * 0.5) % 1) - 0.5); return a > 0.6 + q * 0.7 ? mul(coal, 0.45) : mix3(coal, [0.2, 0.3, 0.55], a * 0.7); };
  // голова: морда вдоль +z
  h.tube([[0, 0.02, -0.55, 0.26, 0.26], [0, 0.06, -0.25, 0.34, 0.3], [0, 0.08, 0.0, 0.31, 0.27], [0, 0.03, 0.25, 0.2, 0.17], [0, 0.0, 0.55, 0.165, 0.12], [0, 0.01, 0.78, 0.16, 0.125], [0, -0.01, 0.9, 0.07, 0.06]], (u, v) => (Math.abs(((u + 0.5) % 1) - 0.5) < 0.05 && v > 0.4 ? [0.2, 0.32, 0.6] : scales(u, v)), { ref: [0, 1, 0], n: 44, m: 44, bump: (u, v) => 0.03 * Math.sin(v * 44) * (1 - v) });
  j.tube([[0, -0.06, -0.28, 0.2, 0.08], [0, -0.1, 0.0, 0.17, 0.08], [0, -0.1, 0.35, 0.12, 0.06], [0, -0.07, 0.68, 0.085, 0.045], [0, -0.05, 0.76, 0.03, 0.02]], (u, v) => (Math.cos(u * TAU) > 0.35 ? [0.1, 0.45, 0.75] : scales(u, v)), { ref: [0, 1, 0], n: 32, m: 30 });
  j.tube([[0, -0.03, 0.0, 0.06, 0.02], [0, 0.0, 0.35, 0.05, 0.016], [0, 0.05, 0.6, 0.02, 0.01]], blue, { ref: [0, 1, 0], em: 0.7 });
  for (const s of [-1, 1]) {
    h.ball([s * 0.2, 0.16, 0.12], [0.05, 0.045, 0.08], pale, { em: 1 }); h.tube([[s * 0.21, 0.17, 0.1, 0.04], [s * 0.3, 0.24, -0.1, 0.03], [s * 0.42, 0.3, -0.45, 0.001]], blue, { em: 1, n: 8 }); h.tube([[s * 0.1, 0.2, 0.26, 0.03], [s * 0.22, 0.25, 0.12, 0.045], [s * 0.3, 0.27, -0.08, 0.02]], coal, { n: 8 });
    h.tube([[s * 0.15, 0.28, -0.2, 0.06], [s * 0.26, 0.5, -0.42, 0.05], [s * 0.3, 0.66, -0.75, 0.035], [s * 0.42, 0.72, -1.05, 0.002]], (u, v) => mix3([0.2, 0.25, 0.4], [0.55, 0.85, 1], v), { n: 12, m: 20, bump: (u, v) => 0.1 * Math.sin(v * 50) * (1 - v), em: 0.1 }); h.tube([[s * 0.22, 0.5, -0.5, 0.035], [s * 0.42, 0.62, -0.55, 0.02], [s * 0.5, 0.78, -0.7, 0.001]], [0.3, 0.45, 0.65], { n: 8 });
    h.ball([s * 0.07, 0.1, 0.8], [0.035, 0.03, 0.045], coal); h.ball([s * 0.075, 0.115, 0.83], 0.016, blue, { em: 1 });
    h.tube([[s * 0.13, 0.03, 0.78, 0.014], [s * 0.4, 0.2, 0.95, 0.012], [s * 0.62, 0.02, 0.7, 0.01], [s * 0.85, 0.2, 0.35, 0.002]], blue, { n: 6, m: 24, em: 0.8, sway: (v) => v * 0.6 });
    for (let i = 0; i < 8; i++) { const z = 0.8 - i * 0.09, x = s * (0.1 + i * 0.008 + (i > 5 ? 0.02 : 0)), l = i === 1 ? 0.2 : 0.09 + 0.03 * (i % 2); h.tube([[x, -0.03, z, 0.022], [x * 1.02, -0.03 - l * 0.6, z + 0.005, 0.015], [x, -0.03 - l, z - 0.02, 0.001]], [0.94, 0.98, 1], { n: 7, m: 6, em: 0.25 }); if (i > 1) j.tube([[x * 0.8, -0.06, z - 0.09, 0.017], [x * 0.85, 0.05, z - 0.1, 0.001]], [0.94, 0.98, 1], { n: 6, m: 4, em: 0.25 }); }
    for (let i = 0; i < 9; i++) { const a = -0.3 + i * 0.3; h.strand([[s * 0.24 * Math.cos(a * 0.6), 0.06 + Math.sin(a) * 0.22, -0.3], [s * (0.42 + 0.05 * (i % 2)), 0.1 + Math.sin(a) * 0.4, -0.55], [s * (0.5 + 0.12 * (i % 3)), 0.12 + Math.sin(a) * 0.55, -0.95 - 0.12 * (i % 2)]], 0.13, i % 3 ? coal : blue, { tip: i % 3 ? [0.15, 0.45, 0.75] : pale, out: [s, 0.4, 0], thick: 0.25, em: i % 3 ? 0.05 : 0.7, sway: [0, 0.5], m: 9 }); }
  }
  // звено тела: длина 1 вдоль +z, светящийся бок, гребень
  b.tube([[0, 0, -0.62, 0.9, 0.86], [0, 0, 0, 1, 0.95], [0, 0, 0.62, 0.9, 0.86]], (u, v) => { const d = Math.abs(((u + 0.5) % 1) - 0.5); return d > 0.4 ? mix3([0.2, 0.5, 0.75], [0.1, 0.25, 0.45], Math.abs(Math.sin(v * 12))) : Math.abs(d - 0.2) < 0.03 ? blue : scales(u, v, 0.35); }, { ref: [0, 1, 0], n: 44, m: 14, cap: false, em: (u) => (Math.abs(Math.abs(((u + 0.5) % 1) - 0.5) - 0.2) < 0.03 ? 0.9 : 0) });
  for (const z of [-0.3, 0.2]) b.strand([[0, 0.85, z], [0, 1.4, z - 0.3], [0, 1.65, z - 0.85]], 0.55, coal, { tip: blue, out: [1, 0, 0], thick: 0.2, em: 0.25, m: 6 });
  // луна с кратерами
  t.ball([0, 0, 0], 1, (u, v) => { let k = 0.92 + 0.05 * Math.sin(u * 40) * Math.sin(v * 23); for (let i = 0; i < 26; i++) { let du = u - hash(i * 3); du -= Math.round(du); const d = Math.hypot(du * 2 * Math.sin(v * 3.14), v - 0.1 - 0.8 * hash(i * 7 + 1)) / (0.02 + 0.07 * hash(i * 13)); if (d < 1) k = Math.min(k, d > 0.82 ? 1.04 : 0.7 + 0.12 * d); } return mix3([0.35, 0.45, 0.85], [0.9, 0.94, 1], (k - 0.6) / 0.42); }, { n: 128, m: 72, em: 0.85 });
  return { head: h.done(), jaw: j.done(), body: b.done(), moon: t.done() };
}

const MAKE = { yaomi, luna, aurora, reya };
/** Части героини; far — облегчённые сетки для боя. */
export function heroParts(kind, far) { LOD = far ? [0.6, 0.5] : [1, 1]; ATLAS = far ? null : new Atlas(); const M = MAKE[kind](), out = {}; for (const n of NAMES) if (M[n].v.length) out[n] = M[n].done(); if (ATLAS) out.atlas = { v: ATLAS.d, w: ATLAS.w, h: ATLAS.h }; ATLAS = null; LOD = [1, 1]; return out; }

// ---------------------------------------------------------------- лица
const FACES = {
  yaomi: { skin: '#ffdcd0', shade: '#f0a8a4', iris: ['#4a0008', '#d60f1c', '#ff7a4a'], ring: '#3a0008', lash: '#3a1a26', brow: '#8f7f90', glow: '#ff3030', tilt: 0.0035, lid: 0.9, mouth: '#b5444f', liner: '#c82a3c' },
  luna: { skin: '#ffe4dd', shade: '#e8b0bc', iris: ['#3a4a86', '#7f9be0', '#d6e6ff'], ring: '#2c3768', lash: '#3c3a55', brow: '#b4b4cf', glow: '#a8c8ff', tilt: -0.002, lid: 0.94, mouth: '#c46a78' },
  aurora: { skin: '#ffe1d8', shade: '#eaa9b8', iris: ['#38207e', '#7e5fe0', '#d7b6ff'], ring: '#2a1760', lash: '#392747', brow: '#ab9cba', glow: '#c08aff', tilt: 0, lid: 0.92, mouth: '#c25370' },
  reya: { skin: '#fbdfd8', shade: '#d9a2b2', iris: ['#00506e', '#0cb9e6', '#b8fbff'], ring: '#003a55', lash: '#1c2030', brow: '#8b97ad', glow: '#35f0ff', tilt: 0.005, lid: 0.86, mouth: '#a8505c' },
};
export const FACE_SIZE = 1024;
/** Лицо в трёх видах рядом: обычное, глаза закрыты, взгляд для ульты. */
export function paintFace(kind) {
  const F = FACES[kind], N = FACE_SIZE, cv = document.createElement('canvas'); cv.width = N * 3; cv.height = N; const x = cv.getContext('2d');
  for (let f = 0; f < 3; f++) {
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = F.skin; x.fillRect(f * N, 0, N, N);
    x.save(); x.beginPath(); x.rect(f * N, 0, N, N); x.clip(); x.setTransform(N / 0.36, 0, 0, -N / 0.42, f * N + N / 2, N / 2); x.lineCap = x.lineJoin = 'round';
    const soft = (cx, cy, r, c, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, c); g.addColorStop(1, c + '00'); x.globalAlpha = a; x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); x.globalAlpha = 1; };
    let g = x.createLinearGradient(0, 0.13, 0, 0.0); g.addColorStop(0, F.shade); g.addColorStop(1, F.shade + '00'); x.globalAlpha = 0.45; x.fillStyle = g; x.fillRect(-0.18, 0, 0.36, 0.21); x.globalAlpha = 1;
    soft(0, -0.165, 0.05, F.shade, 0.45); for (const s of [-1, 1]) soft(s * 0.15, -0.05, 0.05, F.shade, 0.6);
    for (const s of [-1, 1]) { soft(s * 0.086, -0.075, 0.034, '#ff8a88', 0.4); x.strokeStyle = '#ee7078'; x.lineWidth = 0.0009; x.globalAlpha = 0.5; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(s * (0.076 + i * 0.006), -0.08); x.lineTo(s * (0.0795 + i * 0.006), -0.0725); x.stroke(); } x.globalAlpha = 1; }
    // нос: тень сбоку, кончик, блик
    soft(0.006, -0.083, 0.011, F.shade, 0.9); x.strokeStyle = F.mouth; x.lineWidth = 0.0013; x.globalAlpha = 0.7; x.beginPath(); x.moveTo(0.0045, -0.0765); x.quadraticCurveTo(0.0065, -0.0835, 0.0005, -0.0855); x.stroke(); x.globalAlpha = 0.85; x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(-0.0015, -0.0725, 0.0017, 0.0034, 0.2, 0, 7); x.fill(); x.globalAlpha = 0.25; x.fillRect(-0.0022, -0.06, 0.0022, 0.03); x.globalAlpha = 1;
    // губы: линия с нажимом, тень под нижней, блеск
    soft(0, -0.1235, 0.014, F.mouth, 0.42); soft(0, -0.139, 0.013, F.shade, 0.7);
    if (f === 2) { x.fillStyle = '#6d1a2c'; x.beginPath(); x.moveTo(-0.0135, -0.1175); x.quadraticCurveTo(0, -0.1215, 0.0135, -0.1175); x.quadraticCurveTo(0, -0.1345, -0.0135, -0.1175); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-0.0095, -0.1187); x.quadraticCurveTo(0, -0.1207, 0.0095, -0.1187); x.quadraticCurveTo(0, -0.1235, -0.0095, -0.1187); x.fill(); }
    x.fillStyle = F.mouth; x.beginPath(); x.moveTo(-0.0185, -0.1155); x.quadraticCurveTo(-0.009, -0.1215, 0, -0.1188); x.quadraticCurveTo(0.009, -0.1215, 0.0185, -0.1155); x.quadraticCurveTo(0.009, -0.1232, 0, -0.1205); x.quadraticCurveTo(-0.009, -0.1232, -0.0185, -0.1155); x.fill();
    x.fillStyle = '#fff'; x.globalAlpha = 0.6; x.beginPath(); x.ellipse(-0.003, f === 2 ? -0.1325 : -0.1262, 0.0045, 0.0011, 0, 0, 7); x.fill(); x.globalAlpha = 1;
    for (const s of [-1, 1]) {
      x.save(); x.translate(s * 0.0605, -0.03); x.scale(s * 0.98, 1.08); const open = f === 2 ? 0.8 : F.lid, up = (k) => k * open;
      const lid = () => { x.moveTo(-0.034, -0.008); x.bezierCurveTo(-0.03, up(0.028), -0.008, up(0.046), 0.012, up(0.041)); x.bezierCurveTo(0.028, up(0.036), 0.036, up(0.02) + F.tilt, 0.04, up(0.004) + F.tilt); };
      if (f === 1) {
        x.strokeStyle = F.lash; x.lineWidth = 0.0062; x.beginPath(); x.moveTo(-0.033, -0.01); x.quadraticCurveTo(0.004, -0.034, 0.039, -0.006); x.stroke(); x.lineWidth = 0.003; for (const [a, b, c, d] of [[0.028, -0.016, 0.037, -0.024], [0.034, -0.011, 0.045, -0.015], [0.018, -0.02, 0.024, -0.03]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }
      } else {
        soft(0.004, 0.034, 0.045, F.shade, 0.5); soft(0.006, -0.04, 0.03, F.shade, 0.35);
        x.save(); x.beginPath(); lid(); x.bezierCurveTo(0.038, -0.023, 0.02, -0.0325, 0.002, -0.033); x.bezierCurveTo(-0.018, -0.0325, -0.03, -0.022, -0.034, -0.008); x.fillStyle = '#fbfaff'; x.fill(); x.clip();
        soft(0.045, 0, 0.03, '#b9a9c9', 0.6); soft(-0.036, -0.006, 0.014, '#f0a0a0', 0.6);
        const ix = 0.003, iy = 0.001, rx = 0.0238, ry = 0.0345, oval = (a, b, dx = 0, dy = 0) => { x.beginPath(); x.ellipse(ix + dx, iy + dy, a, b, 0, 0, 7); };
        // радужка: тёмный обод, глубина сверху, свет снизу, лучи разной длины
        g = x.createLinearGradient(0, iy + ry, 0, iy - ry); g.addColorStop(0, F.ring); g.addColorStop(0.32, F.iris[0]); g.addColorStop(0.62, F.iris[1]); g.addColorStop(1, F.iris[2]);
        x.fillStyle = F.ring; oval(rx, ry); x.fill(); x.fillStyle = g; oval(rx - 0.0018, ry - 0.002); x.fill();
        for (let i = 0; i < 84; i++) { const a = i / 84 * 6.283, q = hash(i * 1.7 + s), up = Math.sin(a) > 0; x.strokeStyle = i % 3 ? F.iris[2] : F.iris[0]; x.globalAlpha = (up ? 0.16 : 0.5) * (0.4 + 0.6 * q); x.lineWidth = 0.0004 + 0.0006 * q; const r0 = 0.42 + 0.16 * q, r1 = 0.7 + 0.2 * hash(i * 3.1); x.beginPath(); x.moveTo(ix + Math.cos(a) * rx * r0, iy + Math.sin(a) * ry * r0); x.lineTo(ix + Math.cos(a) * rx * r1, iy + Math.sin(a) * ry * r1); x.stroke(); }
        x.globalAlpha = 0.55; x.strokeStyle = F.iris[0]; x.lineWidth = 0.0011; oval(rx * 0.66, ry * 0.62); x.stroke(); x.globalAlpha = 1;
        g = x.createRadialGradient(ix, iy + 0.002, 0.003, ix, iy + 0.002, 0.016); g.addColorStop(0, '#0c0512'); g.addColorStop(0.62, F.ring); g.addColorStop(1, F.ring + '00'); x.fillStyle = g; x.save(); x.translate(ix, iy + 0.002); x.scale(f === 2 ? 0.55 : 0.72, 1.12); x.translate(-ix, -iy - 0.002); x.fillRect(ix - 0.03, iy - 0.03, 0.06, 0.06); x.restore();
        // дуга света внизу и отражение
        soft(ix, iy - 0.023, 0.014, F.iris[2], 0.9); x.strokeStyle = '#ffffff'; x.globalAlpha = 0.6; x.lineWidth = 0.0016; x.beginPath(); x.ellipse(ix, iy, rx * 0.78, ry * 0.8, 0, -2.25, -0.9); x.stroke(); x.globalAlpha = 0.22; x.fillStyle = F.iris[2]; for (const [a, b] of [[0.004, 0.003], [-0.001, 0.0016]]) x.fillRect(ix - 0.019, iy + a, 0.038, b); x.globalAlpha = 1;
        if (f === 2) { soft(ix, iy, 0.034, F.glow, 0.6); x.strokeStyle = F.glow; x.globalAlpha = 0.9; x.lineWidth = 0.0012; oval(rx * 0.86, ry * 0.86); x.stroke(); x.globalAlpha = 1; }
        // тень века двумя ступенями
        for (const [o, a] of [[0, 0.2], [0.008, 0.24]]) { x.fillStyle = '#1c0f26'; x.globalAlpha = a; x.beginPath(); lid(); x.lineTo(0.05, up(0.016) + o - 0.008); x.bezierCurveTo(0.028, up(0.024) + o - 0.006, -0.014, up(0.04) + o - 0.006, -0.034, -0.008); x.fill(); } x.globalAlpha = 1;
        x.fillStyle = '#fff'; x.beginPath(); x.ellipse(ix - s * 0.0088, iy + 0.0145, 0.0058, 0.0078, 0.35 * s, 0, 7); x.fill(); x.beginPath(); x.ellipse(ix + s * 0.0095, iy - 0.0145, 0.0027, 0.0036, 0, 0, 7); x.fill(); x.globalAlpha = 0.8; x.beginPath(); x.arc(ix - s * 0.002, iy + 0.006, 0.0014, 0, 7); x.arc(ix + s * 0.0125, iy - 0.0075, 0.0011, 0, 7); x.fill(); x.globalAlpha = 1;
        x.restore();
        // верхние ресницы: линия с нажимом к внешнему углу, пучки, подсвеченная кромка
        g = x.createLinearGradient(-0.036, 0, 0.05, 0); g.addColorStop(0, F.brow); g.addColorStop(0.3, F.lash); g.addColorStop(1, '#140a14'); x.fillStyle = g; x.beginPath(); lid(); x.lineTo(0.05, up(0.013) + F.tilt); x.bezierCurveTo(0.037, up(0.042) + F.tilt, 0.02, up(0.0495), 0.008, up(0.05)); x.bezierCurveTo(-0.014, up(0.0502), -0.031, up(0.032), -0.0362, -0.009); x.closePath(); x.fill();
        const spike = (a, b, c, d, w) => { const l = Math.hypot(c - a, d - b), nx = -(d - b) / l * w, ny = (c - a) / l * w; x.beginPath(); x.moveTo(a + nx, b + ny); x.quadraticCurveTo((a + c) / 2 + nx, (b + d) / 2 + ny * 0.2, c, d); x.quadraticCurveTo((a + c) / 2 - nx * 0.4, (b + d) / 2 - ny, a - nx, b - ny); x.fill(); };
        x.fillStyle = '#180c18'; for (const [a, b, c, d] of [[0.041, 0.016, 0.057, 0.021], [0.038, 0.024, 0.0535, 0.0345], [0.032, 0.033, 0.0445, 0.047], [0.024, 0.0395, 0.0315, 0.0545], [0.014, 0.044, 0.0175, 0.0575], [0.002, 0.046, 0.001, 0.0565], [-0.01, 0.043, -0.0145, 0.052], [-0.02, 0.034, -0.0265, 0.041]]) spike(a, up(b) + F.tilt * 0.5, c, up(d) + F.tilt, 0.0021);
        x.strokeStyle = F.liner || F.brow; x.lineWidth = 0.0011; x.globalAlpha = 0.75; x.beginPath(); x.moveTo(0.0, up(0.0475)); x.quadraticCurveTo(0.026, up(0.047), 0.041, up(0.022) + F.tilt); x.stroke(); x.globalAlpha = 1;
        // нижнее веко и ресницы
        x.strokeStyle = F.lash; x.globalAlpha = 0.8; x.lineWidth = 0.0013; x.beginPath(); x.moveTo(0.041, -0.004); x.bezierCurveTo(0.036, -0.024, 0.02, -0.0335, 0.002, -0.034); x.stroke(); x.globalAlpha = 0.35; x.beginPath(); x.moveTo(0.002, -0.034); x.quadraticCurveTo(-0.02, -0.033, -0.03, -0.02); x.stroke(); x.globalAlpha = 0.85; x.fillStyle = F.lash; for (const [a, b, c, d] of [[0.037, -0.015, 0.0445, -0.0215], [0.031, -0.0235, 0.0365, -0.0325], [0.022, -0.0295, 0.0245, -0.0385], [0.012, -0.033, 0.012, -0.0405]]) spike(a, b, c, d, 0.0011);
        if (F.liner) { x.fillStyle = F.liner; x.globalAlpha = 0.85; x.beginPath(); x.moveTo(0.043, 0.004); x.quadraticCurveTo(0.041, -0.022, 0.02, -0.034); x.quadraticCurveTo(0.036, -0.026, 0.05, 0.004); x.fill(); }
        // складка века
        x.globalAlpha = 0.7; x.strokeStyle = F.lash; x.lineWidth = 0.0012; x.beginPath(); x.moveTo(-0.026, up(0.046)); x.bezierCurveTo(-0.01, up(0.0625), 0.02, up(0.064), 0.041, up(0.041)); x.stroke(); x.globalAlpha = 1;
      }
      // бровь из отдельных волосков
      const dn = f === 2 ? -0.012 : 0, yb = 0.0685; x.strokeStyle = F.brow; x.lineCap = 'round'; for (let i = 0; i < 30; i++) { const t = i / 29, X = -0.03 + 0.074 * t, Y = yb + dn * (1 - t) + 0.0145 * Math.sin(t * 2.5) - 0.002 * t, w = 0.0062 * (1 - t) ** 0.7 + 0.0012; x.globalAlpha = 0.75; x.lineWidth = 0.0014; x.beginPath(); x.moveTo(X, Y - w * 0.5); x.quadraticCurveTo(X + 0.004, Y + w * 0.2, X + 0.0085, Y + w * 0.35); x.stroke(); } x.globalAlpha = 1; x.restore();
    }
    x.restore();
  }
  return cv;
}
