// Полная темнота: света нет совсем, глаз не привыкает. Есть лидар — он рисует точками то, на что смотришь, — и три маяка, которые раз в несколько секунд отзываются.
import { CELL, cellOf } from '../map.js';
import { LAYER as L } from '../textures.js';
import { edge, hang, spanning } from '../gen.js';
import { clamp } from '../math.js';
import { depth, site } from '../site.js';
import { decor, N, S } from '../decor.js';
import { quest } from '../quest.js';

const SIDE = 4, ROOM = 32, SIZE = SIDE * ROOM + 10;
export function build(seed) {
  const B = site(seed, SIZE, SIZE, { H: 3, wall: L.slab, floor: L.concrete, ceil: L.concrete }), D = decor(B), { m, rng } = B, zones = [], links = spanning(rng, SIDE, SIDE), KINDS = rng.mix(['ring', 'pillars', 'maze', 'racks', 'steps', 'hall', 'pillars', 'racks', 'maze', 'steps', 'hall', 'cells', 'racks', 'cells', 'pillars']);
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const kind = i + j ? KINDS.pop() : 'hall', c = () => rng.int(0, 4), x0 = 6 + i * ROOM + c(), z0 = 6 + j * ROOM + c(), x1 = 3 + (i + 1) * ROOM - c(), z1 = 3 + (j + 1) * ROOM - c(), roof = { hall: 4.6, ring: 5.4, steps: 4.2, maze: 2.5, cells: 2.5 }[kind] || 3; B.clear(x0, z0, x1, z1, { floor: rng() < 0.3 ? L.metal : L.concrete, ceil: L.concrete, roof }); zones.push({ kind, x0, z0, x1, z1, i, j }); }
  const zoneAt = (i, j) => zones[j * SIDE + i], pass = (a, b, x) => { const wide = rng.pick([2, 3, 3, 4]), lo = Math.max(x ? a.z0 : a.x0, x ? b.z0 : b.x0) + 2, hi = Math.min(x ? a.z1 : a.x1, x ? b.z1 : b.x1) - wide - 1, q = rng.int(lo, hi); B.clear(...(x ? [a.x1 + 1, q, b.x0 - 1, q + wide - 1] : [q, a.z1 + 1, q + wide - 1, b.z0 - 1]), { floor: L.concrete, ceil: L.concrete, roof: 2.3 }); (a.ways ||= []).push([x ? a.x1 : q, x ? q : a.z1]); (b.ways ||= []).push([x ? b.x0 : q, x ? q : b.z0]); };
  for (let i = 0; i < SIDE; i++) for (let j = 0; j < SIDE; j++) { if (i + 1 < SIDE && (links.has(edge(i, j, i + 1, j)) || rng() < 0.35)) pass(zoneAt(i, j), zoneAt(i + 1, j), true); if (j + 1 < SIDE && (links.has(edge(i, j, i, j + 1)) || rng() < 0.35)) pass(zoneAt(i, j), zoneAt(i, j + 1), false); }
  const FORM = {
    hall() {}, ring() {}, racks() {},
    pillars(q) { const n = rng.pick([4, 5, 6]); for (let i = q.x0 + 3; i < q.x1 - 2; i += n) for (let j = q.z0 + 3; j < q.z1 - 2; j += n) if (rng() < 0.85) B.wall(i, j, i + (n > 5 ? 1 : 0), j + (n > 5 ? 1 : 0), L.slab); },
    maze(q) { for (let i = q.x0 + 4; i < q.x1 - 2; i += 4) { const cut = rng.int(q.z0 + 1, q.z1 - 4); for (let j = q.z0; j <= q.z1; j++) if (j < cut || j > cut + 2) B.wall(i, j, i, j, L.slab); } },
    cells(q) { const z = Math.round((q.z0 + q.z1) / 2); for (const j of [z - 3, z + 3]) { B.wall(q.x0, j, q.x1, j, L.slab); for (let i = q.x0 + 2; i < q.x1 - 1; i += 6) B.clear(i, j, i + 1, j, { floor: L.concrete, ceil: L.concrete, roof: 2.3 }); } for (let i = q.x0 + 6; i < q.x1 - 2; i += 6) { B.wall(i - 1, q.z0, i - 1, z - 4, L.slab); B.wall(i - 1, z + 4, i - 1, q.z1, L.slab); } },
    steps(q) { for (let k = 0; k < 4; k++) B.each(q.x0 + 4 + k * 2, q.z0 + 4 + k * 2, q.x1 - 4 - k * 2, q.z1 - 4 - k * 2, (c) => { m.y[c] = -0.28 * (k + 1); }); },
  };
  for (const q of zones) FORM[q.kind](q); for (const q of zones) for (const [i, j] of q.ways || []) B.each(i - 2, j - 1, i + 2, j + 3, (c, a, b) => { if (m.wall[c] && a >= q.x0 && a <= q.x1 && b >= q.z0 && b <= q.z1) { m.wall[c] = 0; m.ceil[c] = L.concrete; } }); B.mend(L.slab);
  const mid = (q) => B.open(...B.mid(q.x0, q.z0, q.x1, q.z1)), start = mid(zones[0]), last = zoneAt(SIDE - 1, SIDE - 1); let exit = null; for (let t = 0; t < 40 && !exit; t++) exit = hang(m, B.open((last.x0 + rng() * (last.x1 - last.x0)) * CELL, (last.z0 + rng() * (last.z1 - last.z0)) * CELL), 1.5, 2.7); m.props.push({ kind: 'exit', ...exit });
  // маяки: один — посреди круга стоящих людей, два других — подальше друг от друга
  const ring = zones.find((q) => q.kind === 'ring'), rest = rng.mix(zones.filter((q) => q !== ring && q !== last && q.i + q.j > 1)), far = (a, b) => Math.abs(a.i - b.i) + Math.abs(a.j - b.j), picks = [ring]; for (const least of [3, 2, 1]) for (const q of rest) if (picks.length < 3 && !picks.includes(q) && picks.every((p) => far(p, q) >= least)) picks.push(q);
  const marks = picks.map((q) => { const [x, z] = mid(q), y = m.y[cellOf(m, x, z)]; m.props.push({ kind: 'mast', x, z }); m.stuff[cellOf(m, x, z)] = 1; m.solids.push({ kind: 'own', x, z, y, a: 0, w: 0.2, h: 1.4, d: 0.2, parts: [[0, 0.7, 0, 0.08, 1.4, 0.08, [L.metal, L.metal, L.metal]], [0, 0.05, 0, 0.3, 0.1, 0.3, [L.metal, L.metal, L.metal]]] }); const out = [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].map(([a, b]) => [x + a, z + b]).find((p) => { const q = B.open(...p); return Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.1; }) || B.open(x + 0.5, z), a = Math.atan2(out[0] - x, -(out[1] - z)); return { x, z, a, y: y + 1.2, out }; });
  const key = [start, exit.out, ...marks.map((k) => k.out)], { stand, byWall, man: place } = B.furnish(key), ways = zones.flatMap((q) => (q.ways || []).map(([i, j]) => [i * CELL, j * CELL])), man = (x, z) => { const c = cellOf(m, x, z); if (c < 0 || m.wall[c] || m.stuff[c] || Math.hypot(x - start[0], z - start[1]) < 9 || ways.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.2)) return; place(() => rng.int(0, 3), x, z, 1); };
  { const [x, z] = [marks[0].x, marks[0].z]; for (let k = 0; k < 11; k++) if (k !== 3 && k !== 7) man(x + Math.sin(k * 0.571) * 2.9, z + Math.cos(k * 0.571) * 2.9); }
  for (const q of zones) {
    const inside = () => [(q.x0 + 1 + rng() * (q.x1 - q.x0 - 1)) * CELL, (q.z0 + 1 + rng() * (q.z1 - q.z0 - 1)) * CELL]; if (q.kind === 'racks') for (let i = q.x0 + 4; i < q.x1 - 3; i += 5) for (let j = q.z0 + 4; j < q.z1 - 3; j += 4) if (rng() < 0.85) stand(rng() < 0.8 ? 'shelf' : 'crates', i * CELL, j * CELL, { a: Math.PI / 2 }, 0);
    for (let k = 0; k < (q.kind === 'hall' ? 12 : 4); k++) stand(rng.pick(['stool', 'table', 'crate', 'sofa', 'bed', 'desk']), ...inside(), { a: rng() * 6.283 }); for (let k = 0; k < 3; k++) byWall(rng.pick(['cabinet', 'wardrobe', 'board']), ...inside()); if (q.kind !== 'ring') for (let k = rng.int(1, 3); k > 0; k--) man(...inside());
  }
  return B.done({ start, exit, marks, mids: rest.slice(0, 3).map(mid), face: Math.PI * 0.75 });
}
const Q = quest({ marks: 3 });
export const dark = {
  id: 'dark', build, ...Q, scan: true,
  look: { kit: [L.slab], lamp: [0, 0, 0], ambient: [0, 0, 0], fog: [0, 0, 0], far: 40, torch: 0 },
  /** Кто сейчас отзывается: маяки, до которых ещё не дошли, а потом выход. */
  pings: (w, m) => (w.open ? [[9, { ...m.spots.exit, y: 1.4 }]] : m.spots.marks.map((k, i) => [i, k]).filter(([i]) => !w.task.on[i])),
  dread: (w, m, p) => clamp(0.3 + depth(m, p) * 0.12 + Q.stage(w) * 0.1), hum: 0, noise: { mark: 'ping', power: 'light' },
  sounds: () => [['draft', 'wind', 0.05]],
};
