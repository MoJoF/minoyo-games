// Мебель и хлам: каждая вещь сложена из брусков. Они не двигаются, поэтому попадают в общую сетку уровня (mesh.js).
import { LAYER as L } from './textures.js';
import { CELL } from './map.js';

const W = [L.edge, L.edge, L.edge], S = [L.metal, L.metal, L.metal], C = [L.cloth, L.cloth, L.cloth], B = [L.box, L.box, L.boxTop], D = [L.door, L.edge, L.edge];
/** Бруски: [x, y, z — середина, ширина, высота, глубина, слои широких сторон, боковых и верха]. Спинка вещи — у z = −d/2. */
const legs = (w, h, d, M, k = 0.05) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [a * (w / 2 - k), h / 2, b * (d / 2 - k), k, h, k, M]);
export const STUFF = {
  crate: { w: 0.52, h: 0.4, d: 0.38, parts: [[0, 0.2, 0, 0.52, 0.4, 0.38, B]] },
  crates: { w: 0.95, h: 1.25, d: 0.8, parts: [[-0.2, 0.22, 0, 0.52, 0.44, 0.44, B], [0.25, 0.2, 0.12, 0.42, 0.4, 0.5, B], [-0.1, 0.64, 0.02, 0.6, 0.4, 0.42, B], [0, 1.02, -0.02, 0.46, 0.36, 0.38, B]] },
  table: { w: 1.4, h: 0.75, d: 0.8, parts: [[0, 0.73, 0, 1.4, 0.05, 0.8, W], ...legs(1.36, 0.71, 0.76, W, 0.07)] },
  desk: { w: 1.4, h: 0.75, d: 0.7, parts: [[0, 0.73, 0, 1.4, 0.04, 0.7, W], [0, 0.45, -0.3, 1.3, 0.5, 0.03, W], [0.46, 0.36, 0.02, 0.42, 0.7, 0.62, S], [-0.67, 0.36, 0, 0.04, 0.72, 0.66, W], [-0.2, 0.93, -0.08, 0.42, 0.34, 0.36, S]] },
  cabinet: { w: 0.8, h: 1.9, d: 0.45, parts: [[0, 0.95, 0, 0.8, 1.9, 0.45, S], [-0.02, 1, 0.235, 0.02, 1.7, 0.02, [L.lever, L.metal, L.metal]], [0.08, 1.05, 0.24, 0.03, 0.18, 0.03, S]] },
  drawers: { w: 0.5, h: 1.3, d: 0.6, parts: [[0, 0.65, 0, 0.5, 1.3, 0.6, S], ...[0.2, 0.62, 1.04].flatMap((y) => [[0, y, 0.31, 0.44, 0.36, 0.02, S], [0, y + 0.06, 0.33, 0.16, 0.03, 0.03, W]])] },
  wardrobe: { w: 1.05, h: 2, d: 0.55, parts: [[0, 1, 0, 1.05, 2, 0.5, [L.edge, L.edge, L.edge]], [-0.26, 1.02, 0.26, 0.5, 1.86, 0.03, D], [0.26, 1.02, 0.26, 0.5, 1.86, 0.03, D]] },
  shelf: { w: 1.7, h: 2, d: 0.5, parts: [[-0.83, 1, 0, 0.04, 2, 0.5, S], [0.83, 1, 0, 0.04, 2, 0.5, S], ...[0.1, 0.72, 1.34, 1.96].map((y) => [0, y, 0, 1.64, 0.04, 0.5, S]), [-0.45, 0.32, 0, 0.5, 0.38, 0.38, B], [0.3, 0.92, 0.03, 0.55, 0.34, 0.4, B], [-0.4, 0.88, 0, 0.42, 0.26, 0.36, B], [0.42, 1.55, -0.02, 0.46, 0.36, 0.38, B]] },
  sofa: { w: 1.9, h: 0.85, d: 0.85, parts: [[0, 0.22, 0, 1.9, 0.34, 0.85, C], [0, 0.58, -0.32, 1.9, 0.54, 0.2, C], [-0.86, 0.45, 0.02, 0.2, 0.36, 0.8, C], [0.86, 0.45, 0.02, 0.2, 0.36, 0.8, C], [-0.38, 0.45, 0.08, 0.74, 0.14, 0.6, C], [0.38, 0.45, 0.08, 0.74, 0.14, 0.6, C]] },
  bed: { w: 0.95, h: 0.9, d: 2, parts: [[0, 0.24, 0, 0.92, 0.1, 1.96, S], [0, 0.38, 0, 0.9, 0.2, 1.9, C], [0, 0.52, -0.7, 0.6, 0.12, 0.34, C], [0, 0.55, -0.98, 0.95, 0.75, 0.04, S], [0, 0.4, 0.98, 0.95, 0.5, 0.04, S], ...legs(0.9, 0.2, 1.9, S, 0.05)] },
  mattress: { w: 0.9, h: 0.2, d: 1.9, parts: [[0, 0.1, 0, 0.9, 0.2, 1.9, C]] },
  board: { w: 1, h: 2.1, d: 0.06, parts: [[0, 1.05, 0, 1, 2.1, 0.06, D]] },
  stool: { w: 0.45, h: 0.95, d: 0.45, parts: [[0, 0.46, 0, 0.44, 0.04, 0.44, W], [0, 0.78, -0.2, 0.4, 0.16, 0.03, W], [-0.19, 0.7, -0.2, 0.035, 0.5, 0.035, W], [0.19, 0.7, -0.2, 0.035, 0.5, 0.035, W], ...legs(0.42, 0.44, 0.42, W, 0.04)] },
  paper: { w: 0.21, h: 0.003, d: 0.3, parts: [[0, 0, 0, 0.21, 0.003, 0.3, [L.wallD, L.wallD, L.wallD]]] },
  plank: { w: 1.1, h: 0.03, d: 0.11, parts: [[0, 0.015, 0, 1.1, 0.03, 0.11, W]] },
  ladder: { w: 0.5, h: 2.6, d: 0.08, parts: [[-0.22, 1.3, 0, 0.05, 2.6, 0.07, S], [0.22, 1.3, 0, 0.05, 2.6, 0.07, S], ...Array.from({ length: 8 }, (_, i) => [0, 0.25 + i * 0.3, 0, 0.42, 0.035, 0.05, S])] },
};
/** Бруски и размер вещи: из списка или свои. */
export const shape = (s) => (s.parts ? s : STUFF[s.kind]);
/** Поворот вещи: a — вокруг себя, t — заваливается вперёд, r — набок. */
export function spin({ a = 0, t = 0, r = 0 }) {
  const [ca, sa, ct, st, cr, sr] = [Math.cos(a), Math.sin(a), Math.cos(t), Math.sin(t), Math.cos(r), Math.sin(r)];
  return ([x, y, z]) => { const x1 = x * cr - y * sr, y1 = x * sr + y * cr, y2 = y1 * ct - z * st, z2 = y1 * st + z * ct; return [x1 * ca - z2 * sa, y2, x1 * sa + z2 * ca]; };
}
/** Насколько поднять повёрнутую вещь, чтобы она легла на пол. */
export function lift(s) { if (!s.t && !s.r) return 0; const q = shape(s), f = spin(s); let low = 0; for (const x of [-q.w / 2, q.w / 2]) for (const y of [0, q.h]) for (const z of [-q.d / 2, q.d / 2]) low = Math.min(low, f([x, y, z])[1]); return -low; }
/** Клетки под вещью: те, чью середину она накрывает (край считаем чуть шире). */
export function under(m, s, more = 0.12) {
  const q = shape(s), f = spin(s); let x0 = 9, x1 = -9, z0 = 9, z1 = -9; const flat = !s.t && !s.r, R = Math.hypot(q.w, q.h, q.d), out = [];
  for (const x of [-q.w / 2, q.w / 2]) for (const y of [0, q.h]) for (const z of [-q.d / 2, q.d / 2]) { const p = f([x, y, z]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  for (let j = Math.floor((s.z - R) / CELL); j <= (s.z + R) / CELL; j++) for (let i = Math.floor((s.x - R) / CELL); i <= (s.x + R) / CELL; i++) {
    if (i < 0 || j < 0 || i >= m.w || j >= m.h) continue; const dx = (i + 0.5) * CELL - s.x, dz = (j + 0.5) * CELL - s.z;
    if (flat) { const c = Math.cos(s.a), k = Math.sin(s.a); if (Math.abs(dx * c + dz * k) > q.w / 2 + more || Math.abs(-dx * k + dz * c) > q.d / 2 + more) continue; } else if (dx < x0 - more / 2 || dx > x1 + more / 2 || dz < z0 - more / 2 || dz > z1 + more / 2) continue; out.push(j * m.w + i);
  }
  return out;
}
