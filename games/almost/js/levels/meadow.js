// Луг с домами: ночь, трава и десяток домов на отшибе. В окнах горит свет, но подойдёшь — гаснет. В трёх домах лежат ключи от дома на холме.
import { CELL, cellOf } from '../map.js';
import { LAYER as L } from '../textures.js';
import { clamp, lerp, smooth } from '../math.js';
import { depth, facing, site } from '../site.js';
import { decor, E, N, S, W } from '../decor.js';
import { quest } from '../quest.js';

const SIZE = 240, mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), SKINS = [L.siding, L.oldwood, L.brick, L.siding];
export function build(seed) {
  const B = site(seed, SIZE, SIZE, { floor: L.turf }), D = decor(B), { m, rng } = B, C = SIZE / 4; m.grow.fill(2);
  B.each(0, 0, SIZE - 1, SIZE - 1, (c, i, j) => { const e = Math.min(i, j, SIZE - 1 - i, SIZE - 1 - j); if (e < 34) m.stuff[c] = 1; else if (Math.sin(i * 0.11 + seed) + Math.sin(j * 0.13 + i * 0.05) > 1.2) m.grow[c] = 3; });
  const path = (x0, z0, x1, z1, wide = 0.8) => { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.35), bow = (rng() - 0.5) * d * 0.2; for (let k = 0; k <= n; k++) { const t = k / n, o = Math.sin(t * Math.PI) * bow, x = x0 + (x1 - x0) * t - (z1 - z0) / d * o, z = z0 + (z1 - z0) * t + (x1 - x0) / d * o; for (let a = -wide; a <= wide; a += 0.4) for (let b = -wide; b <= wide; b += 0.4) if (a * a + b * b < wide * wide) { const c = cellOf(m, x + a, z + b); if (c >= 0 && !m.wall[c] && !m.ceil[c]) { m.grow[c] = 0; m.floor[c] = L.soil; } } } };
  const start = [C, SIZE / 2 - 20], items = [], doors = [], houses = [];
  /** Дом W×H клеток; дверь смотрит на юг или на север, внутри одна или две комнаты. */
  const house = (cx, cz, big, k) => {
    const w = big ? 18 : 13 + Math.floor(rng() * 4), h = big ? 14 : 11 + Math.floor(rng() * 3), x0 = Math.round(cx * 2 - w / 2), z0 = Math.round(cz * 2 - h / 2), x1 = x0 + w - 1, z1 = z0 + h - 1, south = cz < C + 6, skin = big ? L.siding : SKINS[k % 4]; B.house(x0, z0, x1, z1, { skin, inner: big ? L.homely : L.homely, floor: L.boards, ceil: L.ceil, top: 2.9 }); B.each(x0 - 1, z0 - 1, x1 + 1, z1 + 1, (c) => { m.grow[c] = 0; });
    const dz = south ? z1 : z0, dx = x0 + 3 + Math.floor(rng() * (w - 8)), side = south ? S : N, wx = (x0 + x1 + 1) / 2 * CELL, wz = (z0 + z1 + 1) / 2 * CELL, face = { x: (dx + 1) * CELL, z: south ? (z1 + 1) * CELL : z0 * CELL, a: side }; if (!big) B.gap(dx, dz, 2, 'x', { door: rng() < 0.75 }); B.gable(x0, z0, x1, z1, 2.9, { skin: L.shingle, side: skin, rise: 1.5 + rng() * 0.6 });
    D.beam(face.x, 0, face.z + (south ? 0.6 : -0.6), 1.8, 0.06, 1.1, L.oldwood); D.beam(face.x, 2.3, face.z + (south ? 0.55 : -0.55), 1.7, 0.08, 1.1, L.shingle); D.beam(wx + (rng() - 0.5) * 3, 3.2, wz, 0.6, 1.9, 0.6, L.brick);
    for (const [s, n0, len] of [[S, z1 + 1, w], [N, z0, w], [E, x1 + 1, h], [W, x0, h]]) for (let q = 1.6; q < len * CELL - 1; q += 2.3) { const ew = s === E || s === W, x = ew ? n0 * CELL : x0 * CELL + q, z = ew ? z0 * CELL + q : n0 * CELL; if (s === side && Math.abs(x - face.x) < 1.5) continue; D.pane({ x, z, a: s }, 1.55, 0.95, 1.05, { lit: true, id: houses.length }); }
    // внутри: перегородка, кровать, стол, шкаф
    if (!big) {
      const cut = x0 + Math.floor(w * (dx - x0 > w / 2 ? 0.42 : 0.62)); if (w > 13 && Math.abs(cut - dx) > 2 && Math.abs(cut - dx - 1) > 2) { B.wall(cut, z0 + 1, cut, z1 - 1, L.homely); B.gap(cut, z0 + Math.floor(h / 2) - 1, 2, 'z', { low: 2.1 }); }
      const X = (i) => i * CELL, put = (kind, x, z, a) => { const c = cellOf(m, x, z); if (c >= 0 && !m.wall[c] && !m.stuff[c]) D.put(kind, x, z, a); }; put('bed', X(x0 + 2), south ? X(z0 + 3) : X(z1 - 2), south ? S : N); put('wardrobe', X(x1 - 1.4), south ? X(z0) + 0.8 : X(z1 + 1) - 0.8, south ? S : N); put('table', X(x1 - 3), wz, E); put('stool', X(x1 - 3) - 1, wz, E); if (rng() < 0.6) put('drawers', X(x0) + 0.85, wz + (south ? 1.2 : -1.2), E);
      if (rng() < 0.45) B.prop(['back3', 'odd0', 'back1', 'odd3'][houses.length % 4], X(x0 + 2) + 0.2, south ? X(z1) - 0.3 : X(z0 + 1) + 0.3); m.lamps.push({ x: wx, z: wz, kind: 2 });
    }
    houses.push({ x: wx, z: wz }); doors.push({ ...face, out: [face.x, face.z + (south ? 1.2 : -1.2)], x0, z0, x1, z1 });
  };
  house(C, 31, true, 0); const ring = [[34, 40], [86, 42], [27, 62], [93, 64], [44, 57], [76, 60], [36, 84], [84, 86]].map(([x, z]) => [x + (rng() - 0.5) * 5, z + (rng() - 0.5) * 4]); ring.forEach(([x, z], k) => house(x, z, false, k + Math.floor(rng() * 4)));
  const order = rng.mix([1, 2, 3, 4, 5, 6, 7, 8]), far = [order.find((i) => i < 3), order.find((i) => i > 2 && i < 7), order.find((i) => i > 6)]; doors.forEach((d) => path(...d.out, C + (rng() - 0.5) * 8, d.z + (C - d.z) * 0.35, 0.7)); path(...start, ...doors[0].out, 1.1);
  for (const i of far) { const d = doors[i], [x, z] = B.open((d.x0 + 4 + rng() * 3) * CELL, (d.z0 + d.z1 + 1) / 2 * CELL); items.push([x, z]); m.lamps.push({ x, z, kind: 0, bare: 1, far: 3, k: 0.5 }); }
  // деревья, колодец, заборы, бельё на верёвке, бочки сена
  const home = doors[0]; for (const s of [-1, 1]) D.post(home.x + s * 2.4, home.z + 1.6, { h: 2.6, far: 9, k: 1.2, skin: L.oldwood, kind: s > 0 ? 1 : 0 });
  D.beam(C + 5, 0, C + 4, 1.5, 0.8, 1.5, L.brick, 0, true); for (const s of [-0.7, 0.7]) D.beam(C + 5 + s, 0, C + 4, 0.1, 2, 0.1, L.oldwood); D.beam(C + 5, 2, C + 4, 1.9, 0.08, 1.2, L.shingle);
  for (const i of [3, 5, 8]) { const d = doors[i], z = d.a === S ? d.z + 5 : d.z - 5; D.fence(d.x - 6, z, d.x - 1.2, z); D.fence(d.x + 1.2, z, d.x + 6, z); }
  for (let k = 0; k < 9; k++) { const a = rng() * 6.283, d = 14 + rng() * 26, [x, z] = [C + Math.sin(a) * d, C + Math.cos(a) * d], c = cellOf(m, x, z); if (c >= 0 && m.grow[c] && !m.stuff[c]) D.beam(x, 0, z, 1.5, 1.2, 1.1, L.sand, rng() * 3, true); }
  { const x = C - 9, z = C + 9; for (const s of [0, 6]) D.beam(x + s, 0, z, 0.1, 2.1, 0.1, L.oldwood, 0, true); D.wire([x, 2, z], [x + 6, 2, z]); for (const [k, l] of [[1.4, L.cloth], [3, L.homely], [4.6, L.cloth]]) D.beam(x + k, 0.9, z, 1.1, 1.05, 0.02, l); }
  const away = (x, z) => m.grow[cellOf(m, x, z)] > 0 && Math.hypot(x - start[0], z - start[1]) > 5 && items.every((q) => Math.hypot(q[0] - x, q[1] - z) > 3); D.trees(34, 18, 18, SIZE / 2 - 18, SIZE / 2 - 18, ['tree1', 'tree0', 'tree2', 'bush'], { keep: away, gap: 5 }); B.each(0, 0, SIZE - 1, SIZE - 1, (c, i, j) => { if (Math.min(i, j, SIZE - 1 - i, SIZE - 1 - j) < 33 && Math.min(i, j, SIZE - 1 - i, SIZE - 1 - j) > 20 && rng() < 0.02) B.prop(['pine', 'tree1', 'pine', 'tree0'][c % 4], (i + 0.5) * CELL, (j + 0.5) * CELL); });
  for (let k = 0, t = 0; k < 7 && t < 300; t++) { const a = rng() * 6.283, d = 12 + rng() * 28, x = C + Math.sin(a) * d, z = C + Math.cos(a) * d, c = cellOf(m, x, z); if (c >= 0 && m.grow[c] && !m.stuff[c] && Math.hypot(x - start[0], z - start[1]) > 16) { B.prop(['back0', 'odd1', 'back2', 'odd2', 'back1', 'scare', 'back3'][k++], x, z); } }
  const e = home, exit = facing(e.x, e.z, e.a, 0.9); m.props.push({ kind: 'exit', x: e.x, z: e.z, a: e.a });
  return B.done({ start: B.open(...start), items, exit: { ...exit, out: B.open(...exit.out) }, houses, mids: [2, 4, 6].map((i) => B.open(...doors[i].out)), face: 0 });
}
const Q = quest({ item: 'key', need: 3, up: 0.05 });
const NIGHT = { fog: [0.03, 0.042, 0.07], top: [0.006, 0.012, 0.035], cloud: [0.03, 0.04, 0.062], day: [0.075, 0.095, 0.15], sunlight: [0.07, 0.09, 0.13] }, DAWN = { fog: [0.55, 0.4, 0.36], top: [0.12, 0.2, 0.38], cloud: [0.6, 0.38, 0.34], day: [0.3, 0.29, 0.32], sunlight: [0.5, 0.3, 0.17] };
export const meadow = {
  id: 'meadow', build, ...Q,
  look: { kit: [L.turf, L.soil, L.siding, L.oldwood, L.brick, L.shingle, L.homely, L.boards, L.lit, L.sand, L.felt], lamp: [1, 0.76, 0.42], ambient: [0.012, 0.013, 0.018], fog: NIGHT.fog, far: 54, torch: 1.9, sky: { top: NIGHT.top, cloud: NIGHT.cloud, disk: [0.5, 0.56, 0.66], at: [0.5, 0.5], cover: 0.42, stars: 1, size: 0.99955, speed: 0.6 }, day: NIGHT.day, sunlight: NIGHT.sunlight, sun: { a: 0.5, up: 0.7 }, sway: [0, 0.16] },
  mood(w) { const k = Q.stage(w, 45), t = smooth(2, 3, k); if (!t) return null; return { fog: mix(NIGHT.fog, DAWN.fog, t), day: mix(NIGHT.day, DAWN.day, t), sunlight: mix(NIGHT.sunlight, DAWN.sunlight, t), sky: { ...meadow.look.sky, top: mix(NIGHT.top, DAWN.top, t), cloud: mix(NIGHT.cloud, DAWN.cloud, t), disk: mix([0.5, 0.56, 0.66], [0.3, 0.3, 0.3], t), stars: 1 - t } }; },
  /** Окна гаснут, когда к дому кто-нибудь подходит. */
  dim(q, w, t, m) { const h = m.spots.houses[q.id]; if (!h) return 1; let d = 99; for (const p of w.pl) if (!p.away) d = Math.min(d, Math.hypot(p.x - h.x, p.z - h.z)); return smooth(13, 19, d) * (0.9 + 0.1 * Math.sin(t * 0.7 + q.id * 2)); },
  dread: (w, m, p) => clamp(0.16 + depth(m, p) * 0.12 + Q.stage(w) * 0.1), hum: 0, distant: '', noise: { power: 'open' },
  sounds: (w) => [['bugs', 'crickets', 0.2], ['wind', 'wind', 0.16 + 0.05 * Q.stage(w)]],
};
