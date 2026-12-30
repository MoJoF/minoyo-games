// Сцены ульт: камера, свет, разрезы экрана и осколки. Урон и остановку времени считает sim.js,
// здесь только картинка — она целиком выводится из времени e.t.
import { add, sub, mul, norm, cross, lerp, smooth, clamp, mix3 } from './math.js';
import { ULTS, isPlayer } from './sim.js';
import { HALF } from './level.js';
import { HEROES } from './heroes.js';
import { drawDragon, airOf } from './models.js';

const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const glide = (t) => 0.5 - 0.5 * Math.cos(clamp(t, 0, 1) * Math.PI);   // плавный ход камеры
const hash = (n) => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); };
const COLOR = { yaomi: [1, 0.22, 0.32], luna: [0.62, 0.76, 1], aurora: [0.85, 0.45, 1], reya: [0.15, 0.85, 1] };
const NIGHT = { yaomi: [0.5, 0.12, 0.2, 0.86], luna: [0.22, 0.32, 0.75, 0.86], aurora: [0.35, 0.2, 0.7, 0.8], reya: [0.8, 0.96, 1, -1] };

// ---------------------------------------------------------------- картинка, разрезанная на куски
/** Экран — выпуклые многоугольники; каждый разрез делит их прямой и чуть разводит половины. */
class Glass {
  constructor(asp) { this.asp = asp; this.list = [{ base: [[-asp, -1], [asp, -1], [asp, 1], [-asp, 1]], off: [0, 0] }]; }
  cut(p, a, shift, reach = null) {
    const d = [Math.cos(a), Math.sin(a)], n = [-d[1], d[0]], out = [];
    for (const g of this.list) {
      const side = g.base.map((q) => (q[0] + g.off[0] - p[0]) * n[0] + (q[1] + g.off[1] - p[1]) * n[1]), A = [], B = [];
      if (reach && !reach(g)) { out.push(g); continue; }
      g.base.forEach((q, i) => {
        const j = (i + 1) % g.base.length, u = side[i], v = side[j]; if (u >= 0) A.push(q); if (u <= 0) B.push(q);
        if (u * v < 0) { const k = u / (u - v), m = [lerp(q[0], g.base[j][0], k), lerp(q[1], g.base[j][1], k)]; A.push(m); B.push(m); }
      });
      for (const [poly, s] of [[A, 1], [B, -1]]) if (poly.length > 2) out.push({ base: poly, off: [g.off[0] + d[0] * shift * s, g.off[1] + d[1] * shift * s] });
    }
    this.list = out;
  }
  /** Трещины из точки: клинья, поделённые кольцами. */
  burst(p, n, rings) {
    const far = this.asp * 3, out = [], ang = Array.from({ length: n }, (_, i) => (i + 0.6 * hash(i + 3)) / n * 6.283), box = this.list;
    for (let i = 0; i < n; i++) { let r0 = 0; for (const [k, r] of [...rings, far].entries()) { const a = ang[i], b = ang[(i + 1) % n] + (i === n - 1 ? 6.283 : 0), w = 1 + 0.25 * (hash(i * 7 + k) - 0.5), P = (r, a) => [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r], r1 = r * w; const poly = r0 ? [P(r0, a), P(r1, a), P(r1, b), P(r0, b)] : [p, P(r1, a), P(r1, b)]; const c = clip(poly, this.asp); if (c.length > 2) out.push({ base: c, off: [0, 0] }); r0 = r1; } }
    if (out.length) this.list = out; else this.list = box;
  }
  /** k — секунды после разлёта (0 — ещё держится); light — яркость, solid — цвет вместо картинки. */
  draw(o, k, { center = [0, 0], light = 1, solid = null, edge = null, glow = 0 } = {}) {
    this.list.forEach((g, i) => {
      const c = mul2(g.base.reduce((s, q) => [s[0] + q[0], s[1] + q[1]], [0, 0]), 1 / g.base.length), dir = [c[0] - center[0], c[1] - center[1]], h = hash(i * 3.3), h2 = hash(i * 5.7 + 1);
      const v = [dir[0] * (1.1 + h) + (h2 - 0.5) * 0.7, dir[1] * (0.9 + h2) + 0.35 + h * 0.5], grow = 1 + k * (0.5 + h * 1.2), a = k * (h - 0.5) * 7, fx = Math.cos(k * (3 + 9 * h2)), fy = Math.cos(k * (2 + 7 * h)), ca = Math.cos(a), sa = Math.sin(a);
      const at = (q) => { const x = (q[0] - c[0]) * grow * fx, y = (q[1] - c[1]) * grow * fy; return [c[0] + g.off[0] + v[0] * k + x * ca - y * sa, c[1] + g.off[1] + v[1] * k - 2.6 * k * k + x * sa + y * ca]; };
      const P = g.base.map(at), shine = k > 0 ? 0.75 + 0.9 * Math.max(0, fx * fy) ** 6 : 1, col = solid || [light * shine, light * shine, light * shine], put = (n) => o.shard(P[n], g.base[n], col, solid ? 0 : 1);
      for (let n = 1; n < P.length - 1; n++) { put(0); put(n); put(n + 1); }
      if (edge && glow > 0) for (let n = 0; n < P.length; n++) o.line(P[n], P[(n + 1) % P.length], 0.0035, edge, glow);
    });
  }
}
const mul2 = (a, k) => [a[0] * k, a[1] * k];
function clip(poly, asp) {   // многоугольник в границах экрана
  for (const [ax, s, m] of [[0, 1, asp], [0, -1, asp], [1, 1, 1], [1, -1, 1]]) { const out = []; poly.forEach((q, i) => { const r = poly[(i + 1) % poly.length], u = m - q[ax] * s, v = m - r[ax] * s; if (u >= 0) out.push(q); if (u * v < 0) out.push([lerp(q[0], r[0], u / (u - v)), lerp(q[1], r[1], u / (u - v))]); }); poly = out; if (poly.length < 3) return []; }
  return poly;
}

/** Рисование в плоскости экрана: x от −asp до asp, y от −1 до 1. */
function overlay(asp) {
  const S = [], L = [], vert = (A, p, uv, c, a) => A.push(p[0] / asp, p[1], uv[0] / asp * 0.5 + 0.5, uv[1] * 0.5 + 0.5, c[0], c[1], c[2], a);
  return {
    shard: (p, uv, c, a) => vert(S, p, uv, c, a), fill(pts, c) { for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) vert(S, q, q, c, 0); },
    /** Луч: яркая сердцевина и ореол, к концам сходит на нет. */
    line(p, q, w, c, k = 1, taper = false) {
      const d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1, n = [-d[1] / l, d[0] / l], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], off = (s, t) => [s[0] + n[0] * t, s[1] + n[1] * t];
      for (const [W, C] of taper ? [[w * 5, mul(c, k * 0.22)], [w * 2.2, mul(c, k * 0.5)], [w, [k, k, k]]] : [[w, mul(c, k)]]) {
        const pts = taper ? [[p, off(m, W), q], [p, q, off(m, -W)]] : [[off(p, W), off(q, W), off(q, -W)], [off(p, W), off(q, -W), off(p, -W)]]; for (const t of pts) for (const z of t) vert(L, z, z, C, 0);
      }
    },
    done: () => ({ shards: new Float32Array(S), lines: new Float32Array(L) }),
  };
}

// двенадцать и ещё два разреза со всех сторон: [время, точка, угол]
const CUTS = Array.from({ length: 14 }, (_, i) => ({ t: 1.3 + 0.9 * Math.pow(i / 13, 0.8), a: i * 2.39996 + 0.5, o: (hash(i) - 0.5) * 1.1 }));

export function createCine(cast, sound) {
  let C = null;
  return {
    /** Состояние сцены на этот кадр или null. project — точка мира → доля экрана. */
    update(w, e, v, asp, project) {
      if (e && e.st === 'ult' && (!C || C.e !== e || e.t < C.t - 0.3)) C = { e, t: -1, glass: null, cuts: 0, center: [0, 0], f: e.f };
      if (!C) return null;
      const k = C.e.kind, U = ULTS[k], on = C.e.st === 'ult', was = C.t, sky = k === 'luna' || k === 'aurora';
      let t = on ? C.e.t : C.t + 1 / 60; if (sky && !C.glass) t = Math.min(t, U.hit - 0.02); C.t = Math.max(t, was);   // снимок для осколков нужен ещё до удара, даже если кадры редкие
      const h = C.e, past = t - U.hit; if (past > 1.25 || (!on && past < 0)) { C = null; return null; }
      const hit = (x) => was < x && t >= x, F = [Math.sin(C.f), 0, Math.cos(C.f)], S = [Math.cos(C.f), 0, -Math.sin(C.f)], P = (x, y, z) => [h.rx + S[0] * x + F[0] * z, y, h.rz + S[2] * x + F[2] * z], c = COLOR[k], head = v?.head || P(0, 1.77, 0), o = overlay(asp);
      const r = { t, kind: k, past, freeze: past < 0, world: past < 0 ? NIGHT[k] : [0, 0, 0, 0], cam: null, fine: t < 1.05 || (k === 'yaomi' && t > 2.3 && past < -0.18), flash: null, snap: false, name: t > 0.12 && t < 1 ? HEROES[k].ultText.split(' — ')[0].toUpperCase() : '', color: c, P, F, S, C };
      // камера: точка, направление от неё, сколько метров по высоте и ширине должно войти
      const shot = (at, from, tall, wide, fov = 0.5) => { const half = Math.max(tall, wide / asp), d = half / Math.tan(fov / 2); r.cam = { at, eye: add(at, mul(norm(from), d)), fov }; };
      const dir = (x, y, z) => [S[0] * x + F[0] * z, y, S[2] * x + F[2] * z];

      if (hit(0)) sound('flash'); if (hit(0.32)) sound('stop');
      r.flash = t < 0.14 ? [1, 0.95, 0.97, 1 - t / 0.14 * 0.6] : t < 0.4 ? [...c, 0.4 * (1 - span(t, 0.14, 0.4))] : null;
      if (t < 1.05) {   // крупный план: время встало
        const u = smooth(t / 1.05), a = { yaomi: 0.5, luna: -0.42, aurora: 0.42, reya: -0.5 }[k]; shot(add(head, dir(0, -0.06, 0.02)), dir(Math.sin(a * (1 - u * 0.7)), 0.02 + 0.1 * u, Math.cos(a * (1 - u * 0.7))), lerp(0.42, 0.3, u), lerp(0.34, 0.28, u), 0.32);
        const bar = 1 - 0.17 * smooth(t / 0.18) * (1 - span(t, 0.95, 1.05)); for (const s of [-1, 1]) o.fill([[-asp, s], [asp, s], [asp, s * bar], [-asp, s * bar]], [0, 0, 0]);
        if (t > 0.3 && t < 0.62) { const q = span(t, 0.3, 0.62), x = lerp(-asp * 1.3, asp * 1.3, smooth(q)); o.line([x - 0.9, -0.5 + q * 0.2], [x + 0.9, 0.35 + q * 0.2], 0.012, c, 1 - q * 0.6, true); }   // блик по клинку
      }

      if (k === 'yaomi') {
        if (t >= 1.05 && past < 0) { const u = glide(span(t, 1.05, 2.32)); shot(P(0, 0.9, 0), dir(0.7 - 0.9 * u, 0.22 + 0.4 * u, 0.9), lerp(2.3, 3.6, u), lerp(1.8, 2.7, u), 0.55); r.solo = 1.5; }
        if (hit(1.28)) C.glass = new Glass(asp);
        if (t >= 1.28 && t < 2.32) r.snap = true;   // снимок обновляется каждый кадр: под разрезами продолжается танец
        if (t >= 1.28 && t < 2.32 && C.glass) {
          for (const q of CUTS.slice(C.cuts)) if (t >= q.t) { C.glass.cut([-Math.sin(q.a) * q.o, Math.cos(q.a) * q.o], q.a, 0.012 + 0.012 * hash(C.cuts + 9), null); C.cuts++; sound('cut', C.cuts); }
          o.fill([[-asp, -1], [asp, -1], [asp, 1], [-asp, 1]], [0.25, 0, 0.03]); C.glass.draw(o, 0, { edge: c, glow: 0.35, light: 1.1 });
          for (const q of CUTS) { const age = t - q.t; if (age < 0 || age > 0.34) continue; const d = [Math.cos(q.a), Math.sin(q.a)], p = [-d[1] * q.o, d[0] * q.o], L = asp * 2.6, u = smooth(age / 0.07), b = lerp(-L, L, smooth(age / 0.3)); o.line([p[0] + d[0] * Math.max(-L, b - L), p[1] + d[1] * Math.max(-L, b - L)], [p[0] + d[0] * lerp(-L, L, u), p[1] + d[1] * lerp(-L, L, u)], 0.022 * (1 - age / 0.34), c, 1, true); }
        }
        if (t >= 2.32 && past < -0.18) { const u = glide(span(t, 2.2, 3.1)); shot(P(0.02, lerp(1.2, 1.32, u), 0.1), dir(0.85 - 0.45 * u, 0.12, 1), lerp(0.78, 0.66, u), lerp(0.54, 0.46, u), 0.36); if (hit(2.96)) sound('click'); }
        if (past >= -0.18 && C.glass) { const q = Math.max(0, past); if (hit(3.03)) sound('hush'); if (hit(U.hit)) sound('shatter'); o.fill(past < 0 ? [[-asp, -1], [asp, -1], [asp, 1], [-asp, 1]] : [[0, 0], [0, 0], [0, 0]], [1, 0.75, 0.8]); C.glass.draw(o, q, { edge: [1, 0.55, 0.6], glow: past < 0 ? 1 : 0.7 * (1 - q), light: past < 0 ? 0.55 : 1 }); }
      }

      if (k === 'luna') {
        if (t >= 1.05 && t < 2.9) { const q = glide(span(t, 0.9, 2.95)); r.cam = { eye: P(-1.1 + 0.55 * q, 0.55 - 0.2 * q, 2.7 + 0.45 * q), at: P(0.3, 3.1 + 0.6 * q, -4), fov: asp < 1 ? 1.25 : 0.86 }; r.solo = 1.5; r.moon = { at: P(2.2, lerp(3, 12.5, smooth(span(t, 1, 2.1))), -30), r: lerp(8, 9.5, span(t, 1, 2.9)), crack: span(t, 2.52, 2.85) }; r.stars = true; if (hit(1.05)) sound('moon'); }
        if (hit(2.3)) sound('loose'); if (hit(2.5)) { sound('crack'); } if (t > 2.5 && t < 2.62) r.flash = [0.9, 0.95, 1, 0.8 * (1 - span(t, 2.5, 2.62))];
        if (t >= 2.9 && past < 0) { shot(P(0, 0.5, 0), dir(0.4 - 0.4 * glide(span(t, 2.9, U.hit)), 1, 0.8), 6.6, 4.8, 0.55); r.fall = span(t, 2.9, U.hit); if (hit(2.9)) sound('shatter'); r.links = true; }
        if (t > 2.84 && t < 3.04) r.flash = [0.92, 0.96, 1, 1 - Math.abs(t - 2.9) / 0.14];
      }
      if (k === 'aurora') {
        if (hit(1.05)) sound('leap'); if (hit(1.7)) sound('choir'); if (hit(2.5)) sound('loose');
        if (t >= 1.05 && t < 2.68) { const u = glide(span(t, 1.05, 2.68)), y = airOf(h); shot(P(0, y + lerp(1.2, 1.05, u), 0), dir(-0.75 + 0.85 * u, -0.1 - 0.2 * Math.sin(u * 3.14), 1), lerp(1.45, 1.75, u), lerp(1.1, 1.25, u), 0.64); r.curtain = glide(span(t, 1.35, 2.2)); r.stars = true; r.solo = 1.2; }   // один непрерывный облёт
        if (t >= 2.68 && past < 0) { { const u = glide(span(t, 2.68, U.hit)); shot(P(0, 1.6, 0), dir(0.55 - 0.35 * u, 0.66 + 0.1 * u, 1), lerp(6.3, 7.2, u), lerp(4.5, 5.2, u), 0.6); } r.spear = span(t, 2.68, U.hit) ** 1.3; r.links = true; if (hit(2.68)) sound('fall'); }
        if (past >= 0 && past < 0.85) r.spear = 1;
      }
      if (k === 'reya') {
        const eye = P(0.75, 1.15, -3.4); if (hit(1.05)) sound('roar'); if (hit(2.4)) sound('roar');
        if (t >= 1.05 && t < 2.35) { const edge = Math.max(Math.abs(h.rx), Math.abs(h.rz)) > HALF - 8, a = (edge ? Math.atan2(-h.rx, -h.rz) - 0.5 : C.f + 0.5) + glide(span(t, 1.0, 2.4)) * 1.1; shot(P(0, 2.5, 0), [Math.sin(a), 0.02, Math.cos(a)], 3.4, 2.4, 0.72); for (const i of [0, 2]) r.cam.eye[i] = clamp(r.cam.eye[i], 0.4 - HALF, HALF - 0.4); r.dragon = { phase: 0, u: span(t, 1.05, 2.35), open: 0.15 }; }
        if (t >= 2.35 && past < -0.06) { const u = glide(span(t, 2.25, 3.36)), at = P(0.1, 2.6 - 0.4 * u, 4); r.cam = { eye, at, fov: asp < 1 ? 1.25 : 0.95 }; r.dragon = { phase: 1, u, eye, open: 0.15 + 0.75 * smooth(u * 1.3) }; r.shake = 0.05 * u * u; }
        if (t > 3.16 && past < 0) { const q = smooth(span(t, 3.16, 3.31)); if (hit(3.2)) sound('bite'); for (const s of [-1, 1]) { const n = 9, y = s * lerp(1.7, -0.02, q); o.fill([[-asp, s * 2], [asp, s * 2], [asp, y + s * 0.3], [-asp, y + s * 0.3]], [0.01, 0.02, 0.03]); for (let i = 0; i < n; i++) { const x = lerp(-asp, asp, (i + (s > 0 ? 0.5 : 0)) / (n - 1)), w = asp / (n - 1); o.fill([[x - w, y + s * 0.31], [x + w, y + s * 0.31], [x, y - s * 0.28]], [0.01, 0.02, 0.03]); if (q < 0.98) { o.line([x - w, y + s * 0.31], [x, y - s * 0.28], 0.006, c, 1 - q * 0.4); o.line([x + w, y + s * 0.31], [x, y - s * 0.28], 0.006, c, 1 - q * 0.4); } } } }
        if (hit(3.31)) { C.glass = new Glass(asp); for (let i = 0; i < 4; i++) C.glass.cut([(i - 1.5) * 0.34 * asp, 0], 1.05 + 0.05 * i, 0.03); for (let i = 0; i < 7; i++) C.glass.cut([0, (hash(i + 40) - 0.5) * 1.7], hash(i + 20) * 1.2 - 0.6, 0); sound('claw'); }
        if (t >= 3.31 && C.glass) { const q = Math.max(0, past); C.glass.draw(o, q, { solid: [0.02, 0.035, 0.06], edge: c, glow: 0.35 * (1 - q) }); if (past < 0.2) for (let i = 0; i < 4; i++) { const d = [Math.cos(1.05 + 0.05 * i), Math.sin(1.05 + 0.05 * i)], x = (i - 1.5) * 0.34 * asp, u = smooth(span(t, 3.31 + i * 0.018, 3.37 + i * 0.018)); o.line([x + d[0] * 1.35, d[1] * 1.35], [x + d[0] * lerp(1.35, -1.35, u), d[1] * lerp(1.35, -1.35, u)], 0.05 * (1 - span(past, 0, 0.2)), c, 1, true); } if (hit(U.hit)) sound('shatter'); }
      }
      // удар с неба: картинка трескается от места попадания и осыпается
      if (sky && past >= -0.05) {
        if (!C.glass) { r.snap = true; const p = project(P(0, 0, 0)); C.center = p ? [(p[0] * 2 - 1) * asp, 1 - p[1] * 2] : [0, 0]; C.glass = new Glass(asp); C.glass.burst(C.center, k === 'luna' ? 13 : 16, k === 'luna' ? [0.3, 0.75, 1.3] : [0.45, 1.05]); sound('impact'); }
        const q = Math.max(0, past - 0.12); C.glass.draw(o, q, { center: C.center, edge: k === 'luna' ? [0.7, 0.85, 1] : [1, 0.6, 1], glow: q ? 0.8 * (1 - q) : 1, light: q ? 1.35 : 1.5 });
      }
      if (past >= 0 && past < 0.3 && k !== 'reya') r.flash = [...mix3(c, [1, 1, 1], 0.7), (k === 'yaomi' ? 0.6 : 0.85) * (1 - past / 0.3)];
      if (r.cam) r.cam.close = r.fine ? Math.hypot(...sub(r.cam.eye, r.cam.at)) : 0;
      if (r.fine && r.cam) r.solo = Math.max(0.4, r.cam.close - 0.95);   // solo — в кадре только героиня, всё ближе этого расстояния отсекается
      r.over = o.done(); if (!r.over.shards.length && !r.over.lines.length) r.over = null;
      return r;
    },
    /** Всё, чего нет в обычном бою: луна, копьё, сияние, дракон. d: { batch, tri, seg, w, eye, time } */
    draw(r, d) {
      const { P, t, color: c } = r, X = cast.extra, one = (m, o, s, y = [0, 1, 0], z = [0, 0, 1], more = {}) => { z = norm(sub(z, mul(y, y[0] * z[0] + y[1] * z[1] + y[2] * z[2]))); const x = cross(y, z); if (m) cast.figs.push({ mesh: m, m: new Float32Array([x[0] * s, x[1] * s, x[2] * s, 0, y[0] * s, y[1] * s, y[2] * s, 0, z[0] * s, z[1] * s, z[2] * s, 0, ...o, 1]), shadow: false, ...more }); };
      const ray = (p, q, w, col, k = 1) => { const v = norm(cross(sub(q, p), sub(d.eye, p))), a = mul(v, w), b = mul(v, w * 0.3); for (const [m, cl, al] of [[a, col, 0.4 * k], [b, [1, 1, 1], k]]) { d.tri(add(p, m), add(q, m), sub(q, m), cl, al); d.tri(add(p, m), sub(q, m), sub(p, m), cl, al); } };
      const star = (p, s, col, k) => { const v = norm(sub(d.eye, p)), x = norm(cross([0, 1, 0], v)), y = cross(v, x); for (const [a, b] of [[x, y], [y, x]]) for (const q of [-1, 1]) d.tri(add(p, mul(a, s * q)), add(p, mul(b, s * 0.12)), sub(p, mul(b, s * 0.12)), col, k); };
      if (r.stars) for (let i = 0; i < 70; i++) { const a = r.C.f + Math.PI + (hash(i) - 0.5) * 2.4, y = 3 + hash(i + 50) * 34; star([r.P(0, 0, 0)[0] + Math.sin(a) * 42, y, r.P(0, 0, 0)[2] + Math.cos(a) * 42], 0.25 + 0.5 * hash(i + 9) * (0.7 + 0.3 * Math.sin(d.time * 5 + i)), [0.85, 0.92, 1], 0.9); }
      if (r.moon) {
        const m = r.moon, to = norm(sub(d.eye, m.at)); one(X.moon, m.at, m.r, [0, 1, 0], to, { rim: [0.8, 0.9, 1, 0.5] });
        const side = norm(cross([0, 1, 0], to)), up = cross(to, side), pl = (a, q, z = 1.02) => add(add(m.at, mul(to, m.r * z)), add(mul(side, Math.cos(a) * q), mul(up, Math.sin(a) * q)));
        for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, b = (i + 1) / 40 * 6.283, R = m.r * (1.35 + 0.05 * Math.sin(d.time * 3)); d.fan(pl(a, m.r * 0.98, -0.3), pl(b, m.r * 0.98, -0.3), pl(b, R, -0.3), pl(a, R, -0.3), [0.35, 0.5, 1], 0.5); }
        if (t > 2.3) { const u = smooth(span(t, 2.3, 2.5)), a = r.C.tip ||= P(-0.1, 2.3, 0.2), b = add(a, [0, 4, 0]), e = pl(0, 0), B = (k) => add(add(mul(a, (1 - k) ** 2), mul(b, 2 * k * (1 - k))), mul(e, k * k)); for (let i = 0; i < 14; i++) if (i / 14 < u) ray(B(i / 14), B(Math.min(u, (i + 1) / 14)), 0.05 + i * 0.03, [0.5, 0.75, 1], 1 - span(t, 2.6, 2.9) * 0.8); }
        if (m.crack > 0) for (let i = 0; i < 11; i++) { let a = i / 11 * 6.283 + hash(i) * 0.4, q = 0, p = pl(a, 0); for (let j = 0; j < 5; j++) { const L = m.r * 0.23 * (0.7 + 0.6 * hash(i * 9 + j)); if (q > m.r * 0.92 * m.crack) break; q += L; a += (hash(i * 5 + j * 3) - 0.5) * 0.5; const n = pl(a, Math.min(q, m.r * 0.99), 1.04 - 0.55 * (q / m.r) ** 2); ray(p, n, 0.16 * (1.2 - q / m.r), [0.6, 0.8, 1], 1); p = n; } }
      }
      const foes = d.w.ents.filter((q) => !isPlayer(q) && q.hp > 0);
      if (r.fall !== undefined && r.past < 0) for (let i = 0; i < 26; i++) {   // осколки луны падают на врагов и вокруг
        const f = foes[i], a = i * 2.4, R = 1.5 + 6.5 * Math.sqrt((i % 13) / 13), g = f ? [f.rx, 0.3, f.rz] : P(Math.sin(a) * R, 0.2, Math.cos(a) * R), u = clamp(r.fall * 1.25 - hash(i) * 0.25, 0, 1), y = (1 - u) ** 1.0 * 24, p = add(g, [y * 0.35, y, -y * 0.2]), s = 0.35 + 0.6 * hash(i + 7);
        if (u < 1) { d.lump(p, s, t * 5 + i, [0.72, 0.8, 1]); ray(p, add(p, mul(norm([0.35, 1, -0.2]), 4.5)), s * 0.45, [0.45, 0.6, 1], 0.55); } else { d.lump(add(g, [0, 0.1, 0]), s, i, [0.72, 0.8, 1]); star(add(g, [0, 0.6, 0]), 1.2, [0.8, 0.9, 1], 0.8); }
      }
      if (r.links) { const L = foes.map((q) => [q.rx, 1.1, q.rz]); L.sort((a, b) => Math.atan2(a[0], a[2]) - Math.atan2(b[0], b[2])); L.forEach((p, i) => { star(p, 1.5, c, 1); if (L.length > 1) ray(p, L[(i + 1) % L.length], 0.05, c, 0.8); }); }
      if (r.curtain) for (let n = 0; n < 4; n++) for (let i = 0; i < 26; i++) {   // полотна сияния
        const Q = (j) => { const x = (j / 26 - 0.5) * 34; return [x, 1.5 + n * 2 + 1.6 * Math.sin(x * 0.28 + n * 2 + t * 1.6), -9 - n * 4 + 2 * Math.sin(x * 0.45 + n + t * 2)]; }, a = Q(i), b = Q(i + 1), col = [[0.1, 0.9, 0.75], [0.25, 0.6, 1], [0.7, 0.35, 1], [1, 0.3, 0.7]][n], k = r.curtain * (0.4 + 0.25 * Math.sin(i * 1.7 + t * 6 + n));
        d.fan(P(...a), P(...b), P(b[0], b[1] - 1.4, b[2]), P(a[0], a[1] - 1.4, a[2]), col, k); d.fan(P(...a), P(...b), P(b[0], b[1] + 9 + 2 * Math.sin(i), b[2]), P(a[0], a[1] + 9 + 2 * Math.sin(i - 1), a[2]), col, k);
      }
      if (r.curtain) for (let i = 0; i < 36; i++) { const a = i * 0.7 + t * 2.2, R = 0.9 + (i % 6) * 0.35, p = P(Math.sin(a) * R, 4.6 + (i % 12) * 0.32 + 0.2 * Math.sin(t * 4 + i), Math.cos(a) * R); d.lump(p, 0.07, a, i % 3 ? [1, 0.5, 0.78] : [0.4, 0.9, 1]); }
      if (r.spear !== undefined) { const M = cast.get('aurora', true), y = lerp(17, 0, r.spear) + 1.78 * 6.2 - 0.9; if (M) one(M.weapon, P(0, y, 0), 6.2, [0, -1, 0], r.F, { cloth: M.atlas, key: 1.2, rim: [1, 0.7, 1, 0.8], shadow: true }); if (r.past < 0) { ray(P(0, 0, 0), P(0, 34, 0), 0.5 + 0.5 * r.spear, [0.75, 0.45, 1], 0.45); for (let i = 0; i < 5; i++) { const a = i * 1.257 + t, R = 1.6; ray(P(Math.sin(a) * R, y + 4, Math.cos(a) * R), P(Math.sin(a) * R, y + 16, Math.cos(a) * R), 0.12, [[0.2, 0.9, 1], [1, 0.35, 0.8]][i % 2], 0.7); } } }
      if (r.dragon) {
        const g = r.dragon, base = P(0, 0, 0), swirl = (u) => { const a = r.C.f + 2.4 + u * 7.6, R = 4.6 - u * 0.6; return [base[0] + Math.sin(a) * R, 0.7 + u * 4.4 + 0.4 * Math.sin(u * 14), base[2] + Math.cos(a) * R]; }, S = P(-3, 9, 21), mid = P(3.5, 7.5, 11);
        const dive = (u) => { if (u < 0) return add(S, mul(add(r.F, mul(r.S, 0.5 * Math.sin(u * 9))), -u * 40)); const e = mix3(g.eye, P(0.1, 2.5, 4), 0.16); return add(add(mul(S, (1 - u) ** 2), mul(mid, 2 * u * (1 - u))), mul(e, u * u)); };
        const u = g.phase ? g.u * 0.97 : g.u, f = g.phase ? dive : swirl; drawDragon(cast, (k) => f(u - k * (g.phase ? 0.62 : 0.66)), 0.02, g.phase ? 1.9 : 1.3, g.phase ? 0.72 : 0.5, 44, g.open, f(u + 0.02), { shadow: !g.phase, key: 1 });
      }
    },
    get busy() { return !!C; }, reset() { C = null; },
  };
}
