// Гаражи: ночь, света нет нигде. Ряды кирпичных боксов, две канистры, генератор и ворота, которые без тока не откроются.
import { TEXT } from '../../texts.js';
import { CELL, cellOf } from '../map.js';
import { LAYER as L } from '../textures.js';
import { clamp, lerp, smooth } from '../math.js';
import { depth, facing, site } from '../site.js';
import { decor, E, N, NOTE, S, W } from '../decor.js';
import { quest } from '../quest.js';

const WIDE = 190, LONG = 196, BOX = 8, DEEP = 13, HIGH = 2.7, mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));   // бокс: 4 × 6,5 м
export function build(seed) {
  const B = site(seed, WIDE, LONG, { H: 3.12, floor: L.gravel }), D = decor(B), { m, rng } = B, at = (x, z) => cellOf(m, x, z), open = [], shut = [];
  B.each(0, 0, WIDE - 1, LONG - 1, (c, i, j) => { const e = Math.min(i, j, WIDE - 1 - i, LONG - 1 - j); if (e < 20) { m.floor[c] = L.turf; m.grow[c] = e < 17 ? 3 : 2; } if (e < 14) m.stuff[c] = 1; else if (Math.sin(i * 0.21 + seed) + Math.sin(j * 0.17 + i * 0.06) > 1.35) m.floor[c] = L.asphalt; });
  /** Ряд боксов вдоль x: ворота смотрят на север или на юг. */
  const row = (z0, side, x0, n, holes) => {
    const z1 = z0 + DEEP - 1, x1 = x0 + n * BOX, front = side === S ? z1 : z0; B.wall(x0, z0, x1, z1, L.brick, HIGH); B.flat(x0, z0, x1, z1, HIGH, L.felt, 0.3, 0.16);
    for (let k = 0; k < n; k++) {
      const i = x0 + k * BOX, mid = (i + BOX / 2 + 0.5) * CELL, f = { x: mid, z: (side === S ? z1 + 1 : z0) * CELL, a: side }, num = open.length + shut.length; if (holes.includes(k)) {
        B.clear(i + 1, z0 + 1, i + BOX - 1, z1 - 1, { floor: L.concrete, ceil: L.concrete, roof: HIGH }); for (let q = 0; q < 5; q++) { const c = front * WIDE + i + 2 + q; m.cap[c] = m.top[c]; m.wall[c] = m.top[c] = 0; m.low[c] = 23; m.ceil[c] = L.concrete; m.floor[c] = L.concrete; m.roof[c] = HIGH; }
        for (const s of [-1, 1]) D.beam(mid + s * 1.95, 0, f.z + (side === S ? 0.62 : -0.62), 1.3, 2.25, 0.05, L.leaf, s * (side === S ? -1.3 : 1.3), false); open.push({ ...f, x0: i + 1, z0: z0 + 1, x1: i + BOX - 1, z1: z1 - 1, back: side === S ? z0 + 1 : z1 - 1, in: B.mid(i + 1, z0 + 1, i + BOX - 1, z1 - 1) });
      } else { for (const s of [-1, 1]) B.onWall(f, 1.14, 1.32, 2.24, L.leaf, L.metal, 0.06, s * 0.67); shut.push(f); }
      D.plate(f, 2.46, 0.5, 0.26, NOTE + 1 + num % 8, L.metal, 1.45);
    }
  };
  const holes = (n, k) => rng.mix(Array.from({ length: n }, (_, i) => i)).slice(0, k), X = 25; row(24, S, X, 17, holes(17, 5)); const pair = [[60, 0], [98, 1], [136, 2]]; for (const [z, k] of pair) { const cut = 5 + ((k * 3 + Math.floor(rng() * 3)) % 7); for (const [z0, side] of [[z - DEEP + 1, N], [z + 1, S]]) { row(z0, side, X, cut, holes(cut, 2)); row(z0, side, X + cut * BOX + 9, 15 - cut, holes(15 - cut, 2)); } } row(LONG - 24 - DEEP + 2, N, X + 34, 12, holes(12, 3));
  // сетка вокруг, ворота на севере, будка сторожа, генератор
  const x0 = 11, x1 = 84, z0 = 11, z1 = 87.5, gate = 78.5; D.fence(x0, z1, x1, z1, { h: 2.4, skin: L.metal, gap: 0.16, thin: 0.03 }); D.fence(x0, z0, x0, z1, { h: 2.4, skin: L.metal, gap: 0.16, thin: 0.03 }); D.fence(x0, z0, x1, z0, { h: 2.4, skin: L.metal, gap: 0.16, thin: 0.03 }); D.fence(x1, 20.6, x1, z1, { h: 2.4, skin: L.metal, gap: 0.16, thin: 0.03 });
  B.wall(168, 22, 169, 40, L.slab, 3.4); const door = { x: 84, z: 16.5, a: W }; D.beam(84.12, 2.7, 16.5, 0.5, 0.9, 5, L.metal); D.sign(80.5, 20.6, W, NOTE + 9, 1.8, 0.9, 1.1, L.metal);
  D.glow({ x: 83.93, y: 1.35, z: 16.5, w: 0.08, h: 2.7, d: 3.9, layer: L.shutter, self: 0, id: 'gate' }); D.glow({ x: 83.97, y: 1.35, z: 16.5, w: 0.05, h: 2.6, d: 3.8, layer: L.lamp, self: 2, on: 0 });
  const gx = 22, gz = 84.6; D.beam(gx, 0, gz, 2.2, 1.05, 1.1, L.paintB, 0, true); D.beam(gx, 1.05, gz, 1.9, 0.16, 0.9, L.metal); D.beam(gx + 0.8, 1.1, gz + 0.2, 0.12, 0.9, 0.12, L.felt); D.beam(gx - 0.5, 0.35, gz - 0.58, 0.7, 0.5, 0.08, L.metal); D.glow({ x: gx + 0.3, y: 0.7, z: gz - 0.6, w: 0.1, h: 0.1, d: 0.05, self: 2.4, on: 0 }); D.beam(gx, 2.5, gz, 3.4, 0.1, 2.4, L.shutter); for (const [a, b] of [[-1.6, -1.1], [1.6, -1.1], [-1.6, 1.1], [1.6, 1.1]]) D.beam(gx + a, 0, gz + b, 0.1, 2.5, 0.1, L.metal, 0, true);
  // фонари вдоль проездов: оживают от генератора один за другим, провода между ними
  const line = []; for (const z of [40.6 / 1, 21.6, 59.6, 78.6]) for (let x = 17; x < 82; x += 13) line.push([x + (z % 2), z]); line.forEach(([x, z], k) => { const [a, b] = B.open(x, z); D.post(a, b, { on: 0, h: 4.6, far: 13, k: 1.5, kind: k % 7 === 3 ? 1 : 0, dead: false }); if (k % 5) D.wire([line[k - 1][0], 4.4, line[k - 1][1]], [x, 4.4, z]); });
  // что внутри боксов: машины, полки, хлам, люди лицом к стене; в двух самых далёких — канистры
  const start = B.open(22, 79), way = (o) => Math.hypot(o.x - start[0], o.z - start[1]), far = open.slice().sort((a, b) => way(b) - way(a)), first = far[Math.floor(rng() * 3)], second = far.slice(4).sort((a, b) => Math.hypot(b.x - first.x, b.z - first.z) - Math.hypot(a.x - first.x, a.z - first.z))[Math.floor(rng() * 3)], cans = [first, second]; let men = 0;
  open.forEach((o, k) => { const deep = o.a === S ? -1 : 1, X = (u) => lerp(o.x0, o.x1 + 1, u) * CELL, Z = (v) => (o.back + 0.5) * CELL - deep * v, r = rng(), full = cans.includes(o);
    if (full) { D.put('desk', X(0.5), Z(0.35), o.a); m.lamps.push({ x: X(0.5), z: Z(0.8), kind: 1, bare: 1, far: 4.5, k: 0.7 }); } else if (r < 0.34) D.car(X(0.5), Z(2.8), rng() < 0.7 ? o.a : o.a + Math.PI, rng() < 0.5 ? L.paintA : L.paintB, { bare: rng() < 0.3 }); else if (r < 0.75) { D.put('shelf', X(0.5), Z(0.2), o.a); D.put('crates', X(0.2), Z(2.6), rng() * 6); } else { D.put('sofa', X(0.5), Z(0.4), o.a); D.put('table', X(0.5), Z(2), N); }
    if (!full && (r >= 0.34 || k % 2) && way(o) > 14 && men < 9) { men++; B.prop(k % 3 ? 'back' + k % 4 : 'odd' + k % 4, X(r < 0.34 ? 0.12 : 0.78), Z(r < 0.34 ? 1 : 1.5)); }
  });
  for (const [x, z] of [[30, 85.8], [47, 86], [79, 48], [79.6, 66], [16, 43], [15, 62]]) { const f = Math.floor(rng() * 4); const c = at(x, z); if (c >= 0 && !m.wall[c] && open.every((o) => Math.hypot(o.x - x, o.z - z) > 4.8)) f ? D.car(x, z, f * 1.571, f % 2 ? L.paintB : L.paintA, { bare: rng() < 0.4 }) : D.put('crates', x, z, 1); }
  for (let q = 0; q < 130; q++) { const s = q % 4, x = s === 0 ? rng() * 8 : s === 1 ? 87 + rng() * 7 : rng() * 94, z = s === 2 ? rng() * 8 : s === 3 ? 90 + rng() * 7 : rng() * 97, c = at(x, z); if (c >= 0 && !m.wall[c]) B.prop(['tree2', 'pine', 'tree2', 'bush'][q % 4], x, z); }
  const items = cans.map((o) => { const deep = o.a === S ? -1 : 1; return [(o.x0 + o.x1 + 1) / 2 * CELL, (o.back + 0.5) * CELL - deep * 0.35, 0.79]; });
  return B.done({ start, items, panel: facing(gx, gz - 0.5, N, 0.7), exit: { ...door, out: B.open(83, 16.5) }, gate, mids: [B.open(50, 40), B.open(50, 60), B.open(80, 40)], face: 0 });
}
const Q = quest({ item: 'can', need: 2, panel: true, up: 0.79, wait: 14 }), T = () => TEXT.levels.garage.signs;
const NIGHT = { top: [0.006, 0.01, 0.022], cloud: [0.022, 0.028, 0.04], day: [0.026, 0.033, 0.05], fog: [0.012, 0.016, 0.024] }, LIVE = { fog: [0.04, 0.042, 0.044], day: [0.04, 0.046, 0.06] };
export const garage = {
  id: 'garage', build, ...Q,
  look: { kit: [L.gravel, L.turf, L.asphalt, L.brick, L.leaf, L.felt, L.slab, L.shutter, L.paintA, L.paintB, L.glass, L.mirror, L.oldwood], lamp: [1, 0.72, 0.38], ambient: [0.008, 0.009, 0.012], fog: NIGHT.fog, far: 46, torch: 2.3, sky: { top: NIGHT.top, cloud: NIGHT.cloud, disk: [0.1, 0.12, 0.16], at: [5.2, 0.7], cover: 0.75, stars: 0.4, size: 0.9996, speed: 1.4 }, day: NIGHT.day, sunlight: [0, 0, 0], sun: { a: 5.2, up: 0.7 }, sway: [0, 0.22] },
  mood(w) { const k = w.task.power ? smooth(0, 3, w.t - w.task.at) : 0; return k ? { fog: mix(NIGHT.fog, LIVE.fog, k), day: mix(NIGHT.day, LIVE.day, k) } : null; },
  /** Рольставни на воротах ползут вверх, пока идёт отсчёт. */
  extra(w, m) { const s = m.spots.exit, k = w.task.power ? smooth(0, Q.late, w.t - w.task.at) : 0, h = 2.7 * (1 - k * 0.94); return [{ x: s.x - 0.1, y: 2.7 - h / 2, z: s.z, a: Math.PI / 2, w: 3.96, h, d: 0.06, layer: L.shutter, edge: L.metal, fl: 0, ce: 40 }]; },
  dim: (q) => (q.id === 'gate' ? 0 : 1),
  notes: () => [{ w: 1, h: 1, look: 'plank', rows: [] }, ...Array.from({ length: 8 }, (_, k) => ({ w: 0.5, h: 0.26, look: 'enamel', rows: [String(17 + k * 23)] })), { w: 1.8, h: 0.9, look: 'plank', rows: T().gate }],
  dread: (w, m, p) => clamp(0.2 + depth(m, p) * 0.12 + Q.stage(w) * 0.1), hum: 0, noise: { power: 'light', opened: 'gate' },
  sounds: (w, m) => [['wind', 'wind', 0.2], ['bugs', 'crickets', 0.08], ['motor', 'engine', w.task.power ? 0.7 : 0, { at: { x: m.spots.panel.x, z: m.spots.panel.z }, far: 45 }]],
};
