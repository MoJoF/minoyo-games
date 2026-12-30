// Школа: уроки давно кончились, звонок ещё нет. На четырёх досках остались цифры — это код от подвала. После каждой цифры звенит звонок, и двери классов открываются сами.
import { TEXT } from '../../texts.js';
import { CELL } from '../map.js';
import { LAYER as L } from '../textures.js';
import { clamp } from '../math.js';
import { depth, facing, site } from '../site.js';
import { decor, E, N, NOTE, S, W } from '../decor.js';
import { quest } from '../quest.js';

const WIDE = 182, LONG = 134, H = 3.2, HALL = 60;   // HALL — где начинается главный коридор, в клетках
export function build(seed) {
  const B = site(seed, WIDE, LONG, { H, wall: L.school, floor: L.lino, ceil: L.ceil }), D = decor(B), { m, rng } = B, room = (x0, z0, x1, z1, o = {}) => B.room(x0, z0, x1, z1, { skin: L.school, floor: L.lino, roof: H, ...o }), rooms = [], marks = [];
  room(8, HALL, 173, HALL + 7); room(86, 8, 93, HALL - 1); room(86, HALL + 8, 93, 104); room(56, 105, 123, 125);
  /** Класс: доска на западной стене, парты рядами, тёмные окна на улицу. up — к северу от коридора. */
  for (const up of [1, 0]) for (let k = 0; k < 9; k++) { const x0 = 8 + k * 19 - (k > 4 ? 0 : 0), x1 = x0 + 17, z0 = up ? HALL - 18 : HALL + 9, z1 = z0 + 16; if (x1 > 84 && x0 < 95) continue; if (x1 > 173) continue; room(x0, z0, x1, z1); B.gap(up ? x1 - 3 : x1 - 4, up ? z1 + 1 : z0 - 1, 2, 'x', { door: true }); rooms.push({ x0, z0, x1, z1, up, k }); }
  // спортзал и столовая по бокам северного коридора, раздевалка в вестибюле
  room(18, 10, 78, 38, { floor: L.boards, roof: 6.4, skin: L.plaster }); B.each(79, 20, 85, 25, (c, i) => { if (m.wall[c]) { m.wall[c] = 0; m.ceil[c] = L.ceil; m.roof[c] = 2.4; m.floor[c] = L.lino; } }); room(101, 10, 161, 38, { floor: L.tile }); B.each(94, 20, 100, 25, (c) => { if (m.wall[c]) { m.wall[c] = 0; m.ceil[c] = L.ceil; m.roof[c] = 2.4; m.floor[c] = L.tile; } });
  D.plate({ x: 43, z: 11.5, a: E }, 2.7, 2.2, 0.42, NOTE + 9); D.plate({ x: 47, z: 11.5, a: W }, 2.7, 2.2, 0.42, NOTE + 10);
  for (const x of [9.6, 38.4]) { const s = x < 20 ? 1 : -1; D.beam(x, 2.7, 12, 0.08, 1.1, 1.7, L.white); D.beam(x + s * 0.35, 2.85, 12, 0.55, 0.04, 0.5, L.paintB); } for (let q = 0; q < 6; q++) m.solids.push({ kind: 'ladder', x: 14 + q * 3.6, z: 5.08, y: 0, a: 0 }); for (const x of [14, 22, 30]) D.bench(x, 18.6, N, 3); for (const [x, z] of [[33, 8], [33.4, 8.3], [12, 15]]) D.put('mattress', x, z, rng() * 6, { stop: false }); for (const z of [6.5, 17.5]) D.beam(24, 0.004, 12, 28, 0.004, 0.06, L.white);
  for (let i = 0; i < 5; i++) for (const z of [8, 12, 16]) if (i || z !== 12) { const x = 54 + i * 5.4; D.put('table', x, z, N); for (const s of [-1, 1]) D.put('stool', x + (rng() - 0.5) * 0.7, z + s * 0.85, s < 0 ? S : N, rng() < 0.3 ? { t: 1.57, stop: true } : {}); } D.beam(79.2, 0, 12, 1, 1.05, 9, L.white, 0, true);
  for (const z of [54.6, 57, 59.4]) for (const x of [31.5, 58.5]) { for (const s of [-2, 2]) D.beam(x + s, 0, z, 0.08, 1.8, 0.08, L.metal, 0, true); D.beam(x, 1.7, z, 4.1, 0.08, 0.3, L.oldwood, 0, true); for (let q = 0; q < 5; q++) if (rng() < 0.5) D.beam(x - 1.7 + q * 0.8, 0.75, z + 0.05, 0.42, 0.95, 0.22, L.cloth, rng() * 0.5); }
  // классы
  const order = rng.mix(rooms.filter((r) => r.k > 0)), first = order.slice(0, 4), full = order[4]; let blank = 4;
  for (const r of rooms) {
    const X = r.x0 * CELL, Z = (r.z0 + r.z1 + 1) / 2 * CELL, i = first.indexOf(r), s = { x: X, z: Z, a: E }; D.beam(X + 0.03, 0.88, Z, 0.05, 1.34, 3.5, L.oldwood); const note = NOTE + (i >= 0 ? i : 4 + blank++ % 4); B.onWall(s, 1.56, 3.3, 1.2, note, L.oldwood, 0.08); if (i >= 0) marks[i] = { x: X + 0.1, z: Z, a: E, out: B.open(X + 1, Z) };
    D.put('desk', X + 1.7, Z + (r.up ? -2.6 : 2.6), E); D.put('stool', X + 0.9, Z + (r.up ? -2.6 : 2.6), E); for (let q = 0; q < 3; q++) for (const o of [-2.6, 0, 2.6]) { const x = X + 3.6 + q * 1.75, z = Z + o; if (rng() < 0.08) continue; D.pupil(x, z, W); D.put('stool', x + 0.6, z, W); if (rng() < 0.4) D.beam(x, 0.755, z + (rng() - 0.5) * 0.6, 0.21, 0.015, 0.3, L.wallD, rng()); if (r === full) B.prop('pion' + (q + Math.round(o)) % 2, x + 1.05, z); }
    for (const o of [2, 4.5, 7]) D.pane({ x: X + o, z: (r.up ? r.z0 : r.z1 + 1) * CELL, a: r.up ? S : N }, 1.75, 1.7, 1.6); if (rng() < 0.6) D.put('cabinet', (r.x1 + 1) * CELL - 0.3, (r.up ? r.z0 : r.z1 + 1) * CELL + (r.up ? 0.6 : -0.6), W); if (i < 0 && r !== full && rng() < 0.3) B.prop('odd' + rng.int(0, 3), (r.x1 + 1) * CELL - 0.7, (r.up ? r.z0 : r.z1 + 1) * CELL + (r.up ? 1.6 : -1.6));
    for (const a of [5, 13]) for (const b of [5, 12]) m.lamps.push({ x: (r.x0 + a) * CELL, z: (r.z0 + b) * CELL, kind: i >= 0 ? (a > 9 ? 1 : 0) : r === full ? (b > 9 ? 0 : 2) : rng() < 0.72 ? 2 : 1 });
  }
  B.lamps(8, HALL, 173, HALL + 7, 13, 8, 0.24, 0.12); B.lamps(86, 8, 93, HALL - 1, 8, 12, 0.3, 0.2); B.lamps(86, HALL + 8, 93, 104, 8, 12, 0.2, 0.1); B.lamps(56, 105, 123, 125, 13, 10, 0.2, 0.1); B.lamps(18, 10, 78, 38, 15, 14, 0.5, 0.15, { far: 11, k: 1.3 }); B.lamps(101, 10, 161, 38, 14, 10, 0.5, 0.15);
  for (const [x, a] of [[20, N], [52, S], [72, N]]) { const z = (a === S ? HALL : HALL + 8) * CELL; D.plate({ x, z, a }, 1.7, 1.3, 0.9, NOTE + 8, L.oldwood); } for (const x of [27, 60, 66]) D.put('stool', x, HALL * CELL + 0.4, S); D.put('cabinet', 81, HALL * CELL + 0.3, S);
  // дверь в подвал — в западном конце коридора, рядом с ней кодовый замок
  const door = { x: 4, z: (HALL + 3) * CELL, a: E }, lock = { x: 4, z: (HALL + 5.6) * CELL, a: E }; m.props.push({ kind: 'exit', ...door, out: [4.6, door.z] }); B.onWall(lock, 1.35, 0.3, 0.42, L.metal, L.metal, 0.08); D.plate({ ...door, z: door.z - 1.35 }, 1.7, 0.9, 0.36, NOTE + 11); for (let q = 0; q < 9; q++) D.glow({ x: 4.09, y: 1.44 - Math.floor(q / 3) * 0.08, z: lock.z + (q % 3 - 1) * 0.08, w: 0.02, h: 0.05, d: 0.05, self: 0.5 }); for (const [k, layer] of [['off', L.paintB], ['on', L.lit]]) D.glow({ x: 4.09, y: 1.53, z: lock.z, w: 0.02, h: 0.03, d: 0.2, layer, self: 2.4, [k]: 4 });
  for (const [k, x, z] of [['back3', 60, 32], ['odd1', 12, 7], ['back1', 71.5, 14.2], ['pion1', 83, 31.4]]) { const [a, b] = B.open(x, z); B.prop(k, a, b); }
  return B.done({ start: B.open(45, 59), exit: { ...facing(door.x, door.z, E, 0.8) }, panel: facing(lock.x, lock.z, E, 0.8), marks, code: marks.map(() => rng.int(1, 9)), mids: [B.open(28, 12), B.open(63, 14), B.open(45, 30), B.open(80, 32)], face: 0 });
}
const Q = quest({ marks: 4, panel: true }), T = () => TEXT.levels.school.signs;
export const school = {
  id: 'school', build, ...Q,
  look: { kit: [L.school, L.lino, L.boards, L.window, L.white, L.oldwood, L.plaster, L.paintB, L.lit], lamp: [1, 0.95, 0.72], ambient: [0.05, 0.054, 0.06], fog: [0.06, 0.068, 0.072], far: 46, torch: 2 },
  notes: (w, m) => [...m.spots.code.map((n, i) => ({ w: 3.3, h: 1.2, look: 'chalk', rows: [T().sum(n, i), ''], paint: (g, x, y) => { g.strokeStyle = '#e9ecdf'; g.lineWidth = 4; g.textAlign = 'center'; g.fillStyle = '#f6f3d8'; g.font = `${y * 0.44}px "Segoe Print", "Comic Sans MS", cursive`; g.fillText(String(n), x / 2, y * 0.68); g.beginPath(); g.ellipse(x / 2, y * 0.66, y * 0.24, y * 0.23, 0.2, 0, 6.6); g.stroke(); } })), ...T().boards.map((rows) => ({ w: 3.3, h: 1.2, look: 'chalk', rows })), { w: 1.3, h: 0.9, look: 'paper', rows: T().wall }, { w: 2.2, h: 0.42, look: 'enamel', rows: [T().gym] }, { w: 2.2, h: 0.42, look: 'enamel', rows: [T().eat] }, { w: 0.9, h: 0.36, look: 'red', rows: [T().cellar] }],
  light: (w) => 1 - 0.11 * Q.stage(w, 5),
  /** Звонок после каждой цифры: через пару секунд двери через одну открываются сами. */
  step(w, m, api, dt) { Q.step(w, m, api, dt); const n = w.task.on.filter(Boolean).length; if (n && n !== w.task.rang && w.t - w.task.turn > 2.5) { w.task.rang = n; api.event('sound', null, { name: 'bell', x: 45, z: (HALL + 4) * CELL, far: 95, vol: 0.7 }); m.doors.forEach((d, i) => { if (i % 2 === n % 2) api.door(i, 1, null); }); } },
  dread: (w, m, p) => clamp(0.14 + depth(m, p) * 0.12 + Q.stage(w) * 0.12), noise: { mark: 'tick', power: 'open' },
  sounds: () => [['draft', 'wind', 0.07]],
};
