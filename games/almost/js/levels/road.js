// Ночная трасса: прямая дорога до горизонта, розовое небо и Млечный Путь ровно над разметкой. Машина заглохла; впереди по очереди звонят телефоны у дороги.
import { TEXT } from '../../texts.js';
import { CELL, cellOf } from '../map.js';
import { LAYER as L } from '../textures.js';
import { clamp, lerp } from '../math.js';
import { depth, noise, site, tri } from '../site.js';
import { decor, E, N, NOTE, S, W } from '../decor.js';
import { quest } from '../quest.js';

const WIDE = 116, LONG = 660, X = 30, FROM = 300, TO = 34, CALL = [[34.1, 236, W], [22.6, 166, E], [34.1, 92, W]];   // X — разделительная полоса нашей стороны; метры
export function build(seed) {
  const B = site(seed, WIDE, LONG, { floor: L.turf }), D = decor(B), { m, rng } = B, at = (x, z) => cellOf(m, x, z), wild = noise(rng);
  B.each(0, 0, WIDE - 1, LONG - 1, (c, i, j) => { const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, ours = x > 25 && x < 35.5, other = x > 9 && x < 19; m.floor[c] = ours || other ? L.asphalt : x > 35.5 && x < 36.5 || x > 24 && x < 25 ? L.gravel : L.turf; m.grow[c] = m.floor[c] === L.turf ? (wild(x / 5, z / 7) > 0.66 ? 3 : 2) : 0; if (x < 4 || x > 36.4 || z < 22 || z > 312) m.stuff[c] = 1; });
  // разметка: сплошные по краям, прерывистая посередине
  const mark = (x, z, len, w = 0.14) => D.beam(x, 0, z, w, 0.014, len, L.white); for (let z = 5; z < LONG / 2; z += 10) for (const x of [25.6, 34.6, 9.6, 18.4]) mark(x, z, 10); for (let z = 4; z < LONG / 2; z += 8) for (const x of [X, 14]) mark(x, z, 3);
  // отбойник, столбики с огоньком, провода вдоль поля
  for (let z = 2.5; z < LONG / 2; z += 5) { D.beam(36.4, 0.5, z, 0.08, 0.32, 5, L.metal); D.beam(36.5, 0, z, 0.12, 0.72, 0.16, L.metal); } for (let z = 15; z < LONG / 2; z += 25) for (const x of [24.4, 36.1]) { D.beam(x, 0, z, 0.1, 0.95, 0.12, L.white); D.glow({ x, y: 0.8, z, w: 0.12, h: 0.12, d: 0.14, layer: L.lit, self: 1.1 }); }
  { let was = null; for (let z = 6; z < LONG / 2; z += 22) { D.beam(5, 0, z, 0.2, 7, 0.2, L.oldwood); D.beam(5, 6.3, z, 1.8, 0.12, 0.12, L.oldwood); if (was) for (const s of [-0.7, 0.7]) D.wire([5 + s, 6.5, was], [5 + s, 6.5, z]); was = z; } }
  // телефоны и щиты: сколько ни иди, до дома столько же
  CALL.forEach(([x, z, f]) => { const s = Math.sin(f); D.beam(x, 0, z, 0.5, 1.75, 0.44, L.paintB, 0, true); D.beam(x, 1.75, z, 0.62, 0.1, 0.56, L.metal); D.beam(x + s * 0.27, 1.02, z, 0.06, 0.5, 0.3, L.felt); D.beam(x + s * 0.33, 1.1, z - 0.06, 0.07, 0.34, 0.09, L.metal); D.beam(x, 1.85, z, 0.06, 1.2, 0.06, L.metal); D.beam(x, 3, z, 0.05, 0.5, 0.9, [NOTE, NOTE, L.metal], 0); D.plate({ x: x + s * 0.03, z: z + 0.22, a: S }, 1.5, 0.4, 0.3, NOTE); m.lamps.push({ x: x + s * 0.8, z, kind: 0, bare: 1, far: 9, k: 1.3 }); D.glow({ x, y: 2.86, z, w: 0.16, h: 0.12, d: 0.4, self: 2 }); });
  for (const [z, note] of [[272, 1], [204, 1], [128, 1], [56, 2]]) { D.sign(35.6, z, S, NOTE + note, 2.6, 1.3, 2.2, L.metal); m.lamps.push({ x: 35, z: z + 1.6, kind: 0, bare: 1, far: 6, k: 0.8 }); }
  // на встречной всё стоит: грузовик, легковые; люди вышли и смотрят вверх
  const truck = (x, z, f) => { const P = tri(L.paintA), G = tri(L.glass), K = tri(L.felt), M = tri(L.metal), C = tri(L.shutter), T = [[0, 2.1, -1.6, 2.5, 2.7, 7.4, C], [0, 0.62, -0.6, 2.2, 0.24, 9.4, M], [0, 1.5, 3.5, 2.4, 1.8, 2, P], [0, 2.7, 3.3, 2.3, 0.7, 1.6, P], [0, 2.45, 4.32, 2.1, 0.9, 0.08, G], [-1.21, 2.3, 3.5, 0.03, 0.7, 1.2, G], [1.21, 2.3, 3.5, 0.03, 0.7, 1.2, G], [0, 0.6, 4.6, 2.4, 0.3, 0.16, M]]; for (const s of [-1, 1]) for (const b of [3.4, -2.6, -3.9]) T.push([s * 1.1, 0.5, b, 0.3, 1, 0.7, K], [s * 1.1, 0.5, b, 0.3, 0.7, 1, K]); B.thing({ x, z, a: f + Math.PI, w: 2.6, d: 10, h: 3.5, parts: T }, true); };
  const lights = (x, z, f, wide, ahead, y, on) => { for (const s of [-1, 1]) D.glow({ x: x + s * wide, y, z: z - Math.cos(f) * ahead, w: 0.28, h: 0.2, d: 0.06, self: 3, on }); m.lamps.push({ x, z: z - Math.cos(f) * (ahead + 3), kind: 0, bare: 1, far: 12, k: 2, on }); };
  truck(14, 216, S); lights(14, 216, S, 0.85, 4.75, 0.85); for (const [x, z, skin] of [[12, 247, L.paintA], [16.2, 184, L.paintB], [11.8, 118, L.paintA], [16, 74, L.paintB]]) { D.car(x, z, S, skin); lights(x, z, S, 0.55, 2.12, 0.78); }
  const men = [[16.4, 209, 'back2'], [12, 222.6, 'back0'], [10.6, 245, 'back1'], [18, 181, 'back3'], [14, 116, 'back1'], [13.4, 112, 'odd1'], [18, 72, 'back2'], [22, 140, 'back0'], [33, 62, 'odd3']]; for (const [x, z, k] of men) B.prop(k, x, z);
  // чёрные деревья в поле и на пустой обочине
  D.trees(26, 38.5, 8, 57, 322, ['tree1', 'tree1', 'bush', 'tree2'], { gap: 9, keep: () => true }); for (let q = 0; q < 34; q++) { const left = q % 2, x = left ? rng() * 3.6 : 38 + rng() * 19, z = 6 + rng() * 316; B.prop(rng.pick(['tree1', 'bush', 'tree2']), x, z); }
  // машина, на которой приехали, и она же — в конце дороги
  for (const [z, on] of [[FROM + 3, undefined], [TO - 2.4, 3]]) { D.car(32.4, z, N, L.paintB); if (on !== undefined) { lights(32.4, z, N, 0.55, 2.12, 0.78, on); m.lamps.push({ x: 31, z, kind: 0, bare: 1, far: 6, k: 1.4, on }); D.glow({ x: 32.4, y: 1.18, z: z + 0.25, w: 1.46, h: 0.3, d: 1.7, layer: L.lit, self: 0.9, on }); } else for (const s of [-1, 1]) for (const e of [-2.12, 2.12]) D.glow({ x: 32.4 + s * 0.68, y: 0.8, z: z + e, w: 0.16, h: 0.12, d: 0.06, layer: L.lit, self: 1.8, kind: 1 }); }
  const marks = CALL.map(([x, z, f]) => ({ x: x + Math.sin(f) * 0.3, z, a: f, out: B.open(x + Math.sin(f) * 0.95, z) })), door = { x: 31.5, z: TO - 2.2, a: W }; return B.done({ start: B.open(X + 0.6, FROM), exit: { ...door, out: B.open(30.7, door.z) }, marks, mids: [B.open(X, 200), B.open(X, 130), B.open(X, 60)], radio: [32.4, TO - 2.4], face: 0 });
}
const Q = quest({ marks: 3, turn: true }), T = () => TEXT.levels.road.signs, mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
export const road = {
  id: 'road', build, ...Q,
  look: { kit: [L.turf, L.asphalt, L.gravel, L.white, L.felt, L.glass, L.shutter, L.paintA, L.paintB, L.mirror, L.oldwood, L.lit], lamp: [1, 0.84, 0.62], ambient: [0.012, 0.009, 0.014], fog: [0.34, 0.1, 0.2], far: 120, torch: 1.7, sky: { top: [0.045, 0.012, 0.05], cloud: [0.3, 0.05, 0.16], cover: 0.16, speed: 0.4, veil: [0.95, 0.09, 0.36], band: [0.72, 0.3, 0.42], dream: [1, 0.25, 0.8, 0], ridge: [0.05, 0.016, 0.034, 0.022] }, day: [0.17, 0.065, 0.12], sunlight: [0.3, 0.09, 0.17], sun: { a: -0.7, up: 0.5 }, sway: [0, 0.1] },
  /** После каждого звонка сияние разгорается, а земля темнеет. */
  mood(w) { const k = Q.stage(w, 10) / 3; return { day: mix(road.look.day, [0.1, 0.045, 0.11], k), sky: { ...road.look.sky, dream: [1 + 0.5 * k, 0.25 + 1.1 * k, 0.8, 0], top: mix(road.look.sky.top, [0.02, 0.008, 0.04], k) } }; },
  notes: () => [{ w: 0.9, h: 0.5, look: 'poster', rows: [T().sos] }, { w: 2.6, h: 1.3, look: 'enamel', rows: T().far }, { w: 2.6, h: 1.3, look: 'enamel', rows: T().near }],
  /** Звонит всегда один — следующий. */
  step(w, m, api, dt) { Q.step(w, m, api, dt); const i = w.task.on.filter(Boolean).length, s = m.spots.marks[i]; if (s && w.t > (w.task.next ?? 6)) { w.task.next = w.t + 4.2; api.event('sound', null, { name: 'ring', x: s.x, z: s.z, far: 95, vol: 0.95 }); } },
  /** Лампочка на том телефоне, который звонит. */
  extra(w, m, t) { const i = w.task.on.filter(Boolean).length, s = m.spots.marks[i]; if (!s) return []; const on = Math.sin(t * 9) > 0 ? 3 : 0.5; return [{ x: CALL[i][0], y: 3.32, z: s.z, a: 0, w: 0.2, h: 0.16, d: 0.2, layer: L.paintB, self: on, fl: 0, ce: 40 }]; },
  dread: (w, m, p) => clamp(0.08 + depth(m, p) * 0.1 + Q.stage(w) * 0.09), hum: 0, distant: '', noise: { mark: 'insert', power: 'light' },
  sounds: (w, m) => [['wind', 'wind', 0.2], ['bugs', 'crickets', 0.13 * (1 - Q.stage(w) / 3)], ['motor', 'engine', w.open ? 0.5 : 0, { at: { x: m.spots.exit.x, z: m.spots.exit.z }, far: 60 }], ['truck', 'engine', 0.2, { at: { x: 14, z: 216 }, far: 26, rate: 0.8 }]],
};
