// Поле облаков: розовый пух до пояса и тёплое небо. С неба упали три звезды; отнеси их в ночник у кровати — и к двери сложится лестница.
import { cellOf } from '../map.js';
import { LAYER as L } from '../textures.js';
import { clamp, lerp, smooth } from '../math.js';
import { depth, noise, site, tri } from '../site.js';
import { decor, E, N, S, W } from '../decor.js';
import { quest } from '../quest.js';

const SIZE = 264, C = SIZE / 4, R = 52, STEPS = 15;   // C — середина, где стоит кровать; R — край поля, метры
export function build(seed) {
  const B = site(seed, SIZE, SIZE, { floor: L.fluff }), D = decor(B), { m, rng } = B, at = (x, z) => cellOf(m, x, z), big = noise(rng), small = noise(rng), turn = rng() * 6.283, ring = (a, r) => [C + Math.sin(turn + a) * r, C - Math.cos(turn + a) * r], stair = ring(0, 6.4);
  B.hills((x, z) => { const d = Math.hypot(x - C, z - C), q = Math.hypot(x - stair[0], z - stair[1]); return (big(x / 17, z / 17) * 4.2 + small(x / 5, z / 5) * 0.4) * Math.min(smooth(5, 19, d), smooth(3, 10, q)) + smooth(R - 6, R + 12, d) * 3; });
  const thick = noise(rng); B.each(0, 0, SIZE - 1, SIZE - 1, (c, i, j) => { const x = (i + 0.5) / 2, z = (j + 0.5) / 2, d = Math.hypot(x - C, z - C); if (d > R) m.stuff[c] = 1; m.grow[c] = d > 4.4 && Math.hypot(x - stair[0], z - stair[1]) > 2.6 && rng() < 0.2 + 0.5 * thick(x / 6, z / 6) ? 4 : 0; });
  // кровать, тумбочка, ночник — и больше ни стен, ни пола
  { const O = tri(L.oldwood), P = tri(L.curtain), Y = tri(L.white), G = tri(L.metal); B.thing({ x: C - 0.4, z: C, a: Math.PI, w: 1.06, h: 1.1, d: 1.9, parts: [[0, 0.3, 0, 0.98, 0.12, 1.8, O], [0, 0.45, 0, 0.9, 0.2, 1.72, Y], [0, 0.55, 0.24, 0.96, 0.13, 1.24, P], [0, 0.62, -0.34, 0.97, 0.05, 0.16, Y], [0, 0.6, -0.64, 0.62, 0.14, 0.36, Y], [0, 0.62, -0.92, 1.02, 0.84, 0.06, O], [0, 1.06, -0.92, 0.6, 0.1, 0.07, O], [0, 0.46, 0.92, 1.02, 0.5, 0.06, O], ...[-1, 1].flatMap((s) => [[s * 0.48, 0.55, -0.92, 0.08, 1.1, 0.08, O], [s * 0.48, 0.4, 0.92, 0.08, 0.8, 0.08, O], [s * 0.48, 1.13, -0.92, 0.11, 0.1, 0.11, G]])] }, true);
    B.thing({ x: C + 1.05, z: C + 0.7, a: Math.PI, w: 0.52, h: 0.6, d: 0.46, parts: [[0, 0.56, 0, 0.54, 0.05, 0.48, O], [0, 0.36, 0, 0.48, 0.36, 0.42, O], [0, 0.4, 0.22, 0.38, 0.16, 0.02, Y], [0, 0.4, 0.24, 0.05, 0.05, 0.03, G], ...[-1, 1].flatMap((s) => [[s * 0.2, 0.09, -0.16, 0.05, 0.18, 0.05, O], [s * 0.2, 0.09, 0.16, 0.05, 0.18, 0.05, O]])] }, true); }
  D.beam(C + 1.05, 0.58, C + 0.7, 0.2, 0.04, 0.2, L.metal); D.beam(C + 1.05, 0.62, C + 0.7, 0.05, 0.16, 0.05, L.metal); D.beam(C + 1.05, 0.78, C + 0.7, 0.3, 0.24, 0.3, L.curtain); D.glow({ x: C + 1.05, y: 0.9, z: C + 0.7, w: 0.31, h: 0.25, d: 0.31, layer: L.lit, self: 2, on: 0 }); m.lamps.push({ x: C + 1, z: C, kind: 0, bare: 1, on: 0, far: 14, k: 0.9 }, { x: C, z: C, kind: 0, bare: 1, far: 5, k: 0.35 }); D.beam(C + 0.2, 0.01, C + 1.25, 1.5, 0.02, 0.9, L.curtain, 0.2);
  const start = B.open(...ring(Math.PI, 41)), spots = [0.95, 2.35, 4.2, 5.4], items = rng.mix(spots).slice(0, 3).map((a) => B.open(...ring(a + (rng() - 0.5) * 0.4, 31 + rng() * 10)));
  const free = (x, z, r = 4) => { const c = at(x, z); return c >= 0 && !m.stuff[c] && Math.hypot(x - C, z - C) > 7 && [start, stair, ...items].every((q) => Math.hypot(q[0] - x, q[1] - z) > r); }, put = (kind, a, r, f) => { const [x, z] = ring(a, r); if (free(x, z)) D.put(kind, x, z, f, { y: m.y[at(x, z)] - 0.1 }); };
  put('wardrobe', 1.2, 20, 1); put('sofa', 3.4, 23, 2); put('desk', 4.9, 18, 3); put('stool', 4.98, 19, 3); put('board', 2.6, 28, 0.6); put('mattress', 5.8, 26, 1.4); put('table', 0.3, 33, 0);
  // качели, фонари и зонт воткнуты прямо в облако
  { const [x, z] = ring(2, 14), y = m.y[at(x, z)]; if (free(x, z)) { for (const s of [-1.3, 1.3]) for (const t of [-0.7, 0.7]) B.thing({ x: x + s, z: z + t, y: y - 0.2, a: 0, t: t * -0.36, w: 0.09, h: 2.7, d: 0.09, parts: [[0, 1.3, 0, 0.09, 2.7, 0.09, [L.paintB, L.paintB, L.paintB]]] }); D.beam(x, y + 2.36, z, 2.9, 0.1, 0.1, L.paintB); for (const s of [-0.3, 0.3]) D.beam(x + s, y + 0.55, z, 0.02, 1.8, 0.02, L.metal); D.beam(x, y + 0.5, z, 0.74, 0.05, 0.26, L.oldwood); B.block(x, z, 2.9, 1.2); } }
  for (const [a, r] of [[0.5, 25], [2.9, 36], [4.5, 40], [5.6, 14]]) { const [x, z] = ring(a, r); if (!free(x, z)) continue; const y = m.y[at(x, z)]; D.beam(x, y - 0.2, z, 0.11, 3.5, 0.11, L.white, 0, true); D.beam(x, y + 3.3, z, 0.44, 0.08, 0.44, L.white); D.glow({ x, y: y + 3.1, z, w: 0.26, h: 0.32, d: 0.26, self: 2, kind: r === 36 ? 1 : 0 }); m.lamps.push({ x, z, kind: r === 36 ? 1 : 0, bare: 1, far: 11, k: 1.3 }); }
  for (let t = 0, k = 0; t < 300 && k < 8; t++) { const [x, z] = ring(rng() * 6.283, 14 + rng() * 34); if (free(x, z, 6)) B.prop(['back0', 'odd2', 'back3', 'back1', 'odd0', 'back2'][k++ % 6], x, z); } for (let k = 0; k < 8; k++) { const [x, z] = ring(rng() * 6.283, 20 + rng() * 28); if (free(x, z)) B.prop('tree0', x, z); }
  const a = turn, exit = { x: stair[0], z: stair[1], a: a + Math.PI, out: B.open(stair[0] - Math.sin(a) * 0.9, stair[1] + Math.cos(a) * 0.9), hidden: 1 }; m.lamps.push({ x: exit.out[0], z: exit.out[1], kind: 0, bare: 1, on: 0, far: 9, k: 1.3 });
  return B.done({ start, items, panel: { x: C + 1.05, z: C + 0.7, a: E, out: B.open(C + 1.9, C + 0.7) }, exit, stairs: a, radio: [C, C], mids: [B.open(...ring(1.5, 22)), B.open(...ring(3.8, 24)), B.open(...ring(5.2, 24))], face: a });
}
const Q = quest({ item: 'star', need: 3, panel: true, up: 0.55, wait: 9 }), mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
export const clouds = {
  id: 'clouds', build, ...Q,
  look: { kit: [L.fluff, L.white, L.curtain, L.paintB, L.oldwood, L.lit, L.boards], lamp: [1, 0.8, 0.56], ambient: [0.02, 0.014, 0.02], fog: [0.5, 0.21, 0.33], far: 74, torch: 1.3, sky: { top: [0.1, 0.03, 0.09], cloud: [0.42, 0.2, 0.3], cover: 0.22, speed: 0.5, veil: [1, 0.22, 0.46], band: [0.72, 0.42, 0.52], dream: [0.95, 1.15, 0.35, 1.1], ridge: [0.09, 0.045, 0.12, 0.14] }, day: [0.42, 0.24, 0.32], sunlight: [0.62, 0.3, 0.34], sun: { a: -0.8, up: 0.6 }, sway: [0.16, 0.12], fall: { n: 700, v: [0.22, 0.09, 0.12], big: 0.055, tone: [1, 0.84, 0.93, 0.7] } },
  mood(w) { const k = clamp(Q.stage(w, 9) / 4), b = clouds.look; return { fog: mix(b.fog, [0.24, 0.1, 0.2], k), day: mix(b.day, [0.2, 0.12, 0.2], k), sunlight: mix(b.sunlight, [0.2, 0.09, 0.14], k), sky: { ...b.sky, dream: [0.95 + 0.6 * k, 1.15 + 0.6 * k, 0.35, 1.1] } }; },
  /** Столб света над каждой звездой и лестница, которая складывается ступень за ступенью. */
  extra(w, m, t) {
    const B = [], box = (o) => B.push({ a: 0, fl: 0, ce: 60, ...o }); for (const i of w.it) if (!i.by && !i.on) { const y = m.y[cellOf(m, i.x, i.z)]; box({ x: i.x, y: y + 16, z: i.z, w: 0.05, h: 31, d: 0.05, a: t * 0.4, layer: L.lamp, self: 1.5 + 0.4 * Math.sin(t * 2 + i.id) }); }
    if (w.task.power) { const s = m.spots.exit, a = m.spots.stairs, e = w.t - w.task.at; for (let k = 0; k < STEPS; k++) { const u = smooth(0, 1, clamp((e - k * 0.5) / 1.6)); if (!u) continue; const d = 0.35 + k * 0.42; box({ x: s.x + Math.sin(a) * d, y: 0.14 + k * 0.24 - (1 - u) * 1.2, z: s.z - Math.cos(a) * d, a, w: 1.5 * u, h: 0.12, d: 0.44, layer: L.white, self: 0.25 }); } const u = smooth(0, 1, clamp((e - STEPS * 0.5) / 1.4)), d = 0.6 + STEPS * 0.42, y = STEPS * 0.24, at = (o) => ({ x: s.x + Math.sin(a) * (d + o), z: s.z - Math.cos(a) * (d + o), a }); if (u) { box({ ...at(0.1), y: y - 0.02, w: 1.7, h: 0.12, d: 1.1, layer: L.white, self: 0.25 }); box({ ...at(0.3), y: y + 1.15, w: 1.3 * u, h: 2.24, d: 0.1, layer: L.metal }); box({ ...at(0.24), y: y + 1.1, w: 1.08 * u, h: 2.08, d: 0.06, layer: L.lamp, self: 1.4 * u }); } }
    return B;
  },
  dread: (w, m, p) => clamp(0.03 + depth(m, p) * 0.05 + Q.stage(w) * 0.04), hum: 0, distant: '', noise: { power: 'chime', opened: 'light' },
  sounds: (w, m) => [['wind', 'wind', 0.14], ...w.it.filter((i) => !i.by && !i.on).map((i) => ['star' + i.id, 'whine', 0.16, { at: { x: i.x, z: i.z }, far: 34, rate: 2 }])],
};
