// Пшеничные поля: небо, колосья до пояса и волны, которые идут не от ветра, а к игроку. Зажги три фонаря — посреди поля встанет дверь.
import { cellOf } from '../map.js';
import { LAYER as L } from '../textures.js';
import { clamp, lerp, smooth } from '../math.js';
import { depth, facing, site } from '../site.js';
import { decor } from '../decor.js';
import { quest } from '../quest.js';

const SIZE = 264, EDGE = 46, C = SIZE / 4;   // клеток в стороне поля; у края остаётся полоса, куда не зайти; C — середина в метрах
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
export function build(seed) {
  const B = site(seed, SIZE, SIZE, { floor: L.soil }), D = decor(B), { m, rng } = B, at = (x, z) => cellOf(m, x, z); m.grow.fill(1);
  B.each(0, 0, SIZE - 1, SIZE - 1, (c, i, j) => { if (i < EDGE || j < EDGE || i >= SIZE - EDGE || j >= SIZE - EDGE) m.stuff[c] = 1; });
  /** Дорожка примятых колосьев: чуть петляет. */
  const lane = (x0, z0, x1, z1, wide = 1.1) => { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.4), bow = (rng() - 0.5) * d * 0.35, p = rng() * 6; for (let k = 0; k <= n; k++) { const t = k / n, off = Math.sin(t * Math.PI) * bow + Math.sin(t * 9 + p) * 0.8 * Math.sin(t * Math.PI), x = x0 + (x1 - x0) * t - (z1 - z0) / d * off, z = z0 + (z1 - z0) * t + (x1 - x0) / d * off; for (let a = -wide; a <= wide; a += 0.4) for (let b = -wide; b <= wide; b += 0.4) if (a * a + b * b < wide * wide) { const c = at(x + a, z + b); if (c >= 0) m.grow[c] = rng() < 0.06 ? 3 : 0; } } };
  const turn = rng() * 6.283, spot = (k, r) => [C + Math.sin(turn + k) * r, C + Math.cos(turn + k) * r], start = spot(0, 5), marks = [0, 1, 2].map((i) => spot(0.7 + i * 2.1 + rng() * 0.4, 27 + rng() * 9));
  marks.forEach(([x, z], i) => {
    lane(...(i ? marks[i - 1] : start), x, z); if (i === 2) lane(x, z, ...start, 0.8); lane(x, z, x + 0.1, z + 0.1, 2.6);
    D.post(x, z, { h: 3.6, on: i, far: 17, k: 2.1, skin: L.oldwood, self: 2.4 }); D.glow({ x, y: 3.46, z, w: 0.1, h: 0.12, d: 0.1, self: 0.9, off: i, kind: 1, layer: L.lit });   // еле тлеет, чтобы был виден издали
  });
  // сарай с проломленной крышей у дорожки
  { const [x, z] = spot(3.6, 15), i = Math.round(x * 2), j = Math.round(z * 2); B.house(i, j, i + 11, j + 8, { skin: L.oldwood, floor: L.boards, ceil: 0, top: 2.6 }); B.gap(i + 4, j + 8, 3, 'x', { low: 2.1 }); B.window(i + 2, j, 2, 'x', { sill: 1, low: 1.8 }); D.beam(x + 3, 2.6, z + 2.2, 6.6, 0.1, 5.2, L.shingle); D.put('crates', x + 1.2, z + 1.3, Math.PI); D.put('shelf', x + 4.4, z + 0.8, Math.PI); D.put('stool', x + 3.4, z + 2.6, 1); lane(x + 2.7, z + 5.4, ...start, 0.9); B.prop('back3', x + 4.8, z + 3.2); }
  // столбы с проводами уходят в обе стороны
  { let was = null; for (let x = 6; x < SIZE / 2; x += 13) { const z = C + 13 + Math.sin(x * 0.05 + turn) * 5; for (const w of [0]) D.beam(x, 0, z, 0.2, 6.4, 0.2, L.oldwood, 0, true); D.beam(x, 5.8, z, 0.12, 0.12, 1.7, L.oldwood); if (was) for (const s of [-0.7, 0.7]) D.wire([was[0], 6, was[1] + s], [x, 6, z + s]); was = [x, z]; } }
  const free = (x, z, r) => { const c = at(x, z); return c >= 0 && !m.wall[c] && !m.stuff[c] && m.grow[c] === 1 && Math.hypot(x - start[0], z - start[1]) > r && marks.every(([a, b]) => Math.hypot(a - x, b - z) > 4); };
  const crowd = (n, kinds, r) => { for (let t = 0, k = 0; t < 400 && k < n; t++) { const a = rng() * 6.283, d = 12 + rng() * 30, x = C + Math.sin(a) * d, z = C + Math.cos(a) * d; if (free(x, z, r)) { B.prop(kinds[k++ % kinds.length], x, z); } } };
  crowd(8, ['scare'], 7); crowd(7, ['odd0', 'back1', 'odd3', 'back2', 'odd1', 'back0', 'odd2'], 17);
  // дверь встаёт там, откуда всё началось
  const [ex, ez] = spot(Math.PI, 5), face = Math.atan2(start[0] - ex, -(start[1] - ez)), exit = { ...facing(ex, ez, face, 0.9), hidden: 1 }; for (let a = -2; a <= 2; a += 0.4) for (let b = -2; b <= 2; b += 0.4) m.grow[at(ex + a, ez + b)] = 0; lane(ex, ez, ...start, 1); m.props.push({ kind: 'exit', x: ex, z: ez, a: face, hidden: 1 });
  const out = marks.map(([x, z]) => { const a = Math.atan2(C - x, -(C - z)); return { x, z, a, out: B.open(x + Math.sin(a) * 0.9, z - Math.cos(a) * 0.9) }; });
  return B.done({ start, exit, marks: out, mids: marks.map(([x, z]) => B.open((x + C) / 2, (z + C) / 2)), face: Math.atan2(out[0].x - start[0], -(out[0].z - start[1])) });
}
const Q = quest({ marks: 3 });
// с каждым фонарём гаснет закат: золотой вечер → сумерки → ночь
const DAY = { fog: [0.66, 0.42, 0.2], top: [0.13, 0.2, 0.36], cloud: [0.62, 0.34, 0.2], day: [0.4, 0.31, 0.24], sunlight: [1, 0.56, 0.22] }, DUSK = { fog: [0.3, 0.18, 0.17], top: [0.035, 0.06, 0.15], cloud: [0.2, 0.11, 0.12], day: [0.17, 0.14, 0.16], sunlight: [0.12, 0.05, 0.03] }, NIGHT = { fog: [0.028, 0.036, 0.055], top: [0.004, 0.007, 0.018], cloud: [0.02, 0.026, 0.04], day: [0.055, 0.065, 0.095], sunlight: [0.012, 0.014, 0.022] };
export const wheat = {
  id: 'wheat', build, ...Q, round: true,
  look: { bright: true, kit: [L.soil, L.oldwood, L.boards, L.shingle, L.lit, L.felt], lamp: [1, 0.78, 0.44], ambient: [0.012, 0.012, 0.014], fog: DAY.fog, far: 62, torch: 1.7, sky: { top: DAY.top, cloud: DAY.cloud, disk: [1, 0.5, 0.2], at: [-1.57, 0.09], cover: 0.55, size: 0.9991 }, day: DAY.day, sunlight: DAY.sunlight, sun: { a: -1.57, up: 0.32 }, sway: [0.55, 0.3] },
  mood(w) { const k = Q.stage(w, 16), a = k < 1.4 ? DAY : DUSK, b = k < 1.4 ? DUSK : NIGHT, t = k < 1.4 ? smooth(0, 1.4, k) : smooth(1.4, 3, k), sky = { ...wheat.look.sky, top: mix(a.top, b.top, t), cloud: mix(a.cloud, b.cloud, t), disk: mix([1, 0.5, 0.2], [0, 0, 0], smooth(0.2, 1.3, k)), stars: smooth(1.6, 3, k) }; return { fog: mix(a.fog, b.fog, t), day: mix(a.day, b.day, t), sunlight: mix(a.sunlight, b.sunlight, t), sky, sway: [0.55 + 0.45 * smooth(0, 2.5, k), 0.3 + 0.08 * k] }; },
  dread: (w, m, p) => clamp(0.12 + depth(m, p) * 0.1 + Q.stage(w) * 0.17), hum: 0, distant: '', noise: { mark: 'light', power: 'power' },
  sounds(w, m, p) { const c = cellOf(m, p.x, p.z), k = Q.stage(w), near = p.mv > 0.5 && m.grow[c] === 1 ? 0.3 : 0; return [['wind', 'wind', 0.42 + 0.1 * k + near], ['bugs', 'crickets', 0.16 * smooth(0.8, 2, k)]]; },
};
