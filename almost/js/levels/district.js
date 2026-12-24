// Обычный район: солнечный двор между панельными домами. Кажется, выбрались. Но пять вещей здесь неправильные — заметь их все, и найдётся настоящая дверь.
import { TEXT } from '../../texts.js';
import { CELL, cellOf } from '../map.js';
import { LAYER as L } from '../textures.js';
import { clamp, smooth } from '../math.js';
import { depth, facing, site, tri } from '../site.js';
import { decor, E, N, NOTE, S, W } from '../decor.js';
import { quest } from '../quest.js';

const SIZE = 264, HIGH = 14.5, NEED = 5, FLOORS = [1.9, 4.7, 7.5, 10.3, 13.1];
export function build(seed) {
  const B = site(seed, SIZE, SIZE - 8, { floor: L.turf }), D = decor(B), { m, rng } = B, at = (x, z) => cellOf(m, x, z), c2 = (v) => Math.round(v / CELL); m.grow.fill(2);
  const paint = (x0, z0, x1, z1, floor) => B.each(c2(x0), c2(z0), c2(x1) - 1, c2(z1) - 1, (c) => { if (!m.wall[c]) { m.floor[c] = floor; m.grow[c] = 0; } }), marks = [], odd = [];
  // улица, проезды вокруг домов, тротуары
  paint(0, 106, 132, 114, L.asphalt); paint(0, 103.5, 132, 106, L.slab); paint(34, 35, 97, 39.5, L.asphalt); paint(33, 35, 37.5, 106, L.asphalt); paint(92.5, 35, 97, 106, L.asphalt); paint(37, 87, 93, 91, L.asphalt); paint(86, 18, 90.5, 36, L.asphalt); paint(40, 40.5, 91, 42, L.slab); paint(63, 42, 65, 87, L.slab); paint(39, 63, 92, 65, L.slab);
  /** Панельный дом. sides — где подъезды. */
  const doors = [], block = (x0, z0, x1, z1, side, n) => {
    const a = [c2(x0), c2(z0), c2(x1) - 1, c2(z1) - 1]; B.wall(...a, L.slab, HIGH); B.each(a[0] - 1, a[1] - 1, a[2] + 1, a[3] + 1, (c) => { if (!m.wall[c]) { m.grow[c] = 0; m.floor[c] = L.slab; } }); B.flat(...a, HIGH, L.felt, 0.3, 0.3); const along = side === N || side === S, len = along ? x1 - x0 : z1 - z0, spots = Array.from({ length: n }, (_, i) => len * (i + 0.5) / n);
    for (const s of along ? [N, S] : [E, W]) D.facade(...a, s, FLOORS, { step: 3, w: 1.35, h: 1.45, from: 1.5, skip: (q, r) => s === side && r === 0 && spots.some((d) => Math.abs(d - q) < 1.6) }); for (const s of along ? [E, W] : [N, S]) D.facade(...a, s, FLOORS, { step: 3.2, from: 3, w: 0.9, h: 1.2 });
    spots.forEach((d, i) => { const f = { x: along ? x0 + d : side === E ? x1 : x0, z: along ? (side === S ? z1 : z0) : z0 + d, a: side }, out = (k) => [f.x + Math.sin(side) * k, f.z - Math.cos(side) * k]; D.beam(...[out(0.8)[0], 0, out(0.8)[1]], along ? 2.6 : 1.6, 0.05, along ? 1.6 : 2.6, L.concrete); D.beam(...[out(0.9)[0], 2.55, out(0.9)[1]], along ? 3 : 1.8, 0.14, along ? 1.8 : 3, L.concrete); D.blind(f, L.door, 1.15, 2.1); D.plate(f, 2.36, 0.5, 0.28, L.white, L.metal, 1); if (i % 2) D.bench(...out(1.5).map((v, k) => v + (along ? (k ? 0 : 2.2) : k ? 2.2 : 0)), side); doors.push({ ...f, out: B.open(...out(1)) }); });
    // балконы
    for (let q = 6; q < len - 3; q += 6) for (const y of FLOORS.slice(1)) { const s = side === N ? S : side === S ? N : side === E ? W : E, x = along ? x0 + q + 0.75 : s === E ? x1 : x0, z = along ? (s === S ? z1 : z0) : z0 + q + 0.75, k = 0.5; D.beam(x + Math.sin(s) * k, y - 0.95, z - Math.cos(s) * k, along ? 2.6 : 1, 1, along ? 1 : 2.6, rng() < 0.3 ? L.paintA : L.slab); }
  };
  block(38, 24, 86, 34, S, 4); block(21, 42, 31.5, 90, E, 4); block(44, 92, 88, 102, N, 3); block(98.5, 42, 109, 86, W, 4); block(92, 18, 112, 30, S, 1);
  // двор: площадка, качели, горка, песочница, стол
  const [px, pz] = [51, 53]; paint(41, 45, 61, 61, L.sand); const swing = [px - 5, pz + 3.5]; for (const s of [-1.5, 1.5]) for (const q of [-0.5, 0.5]) m.solids.push({ kind: 'own', x: swing[0] + s, z: swing[1] + q * 0.6, y: 0, up: 0, a: 0, t: q * -0.42, w: 0.07, h: 2.3, d: 0.07, parts: [[0, 1.1, 0, 0.07, 2.3, 0.07, tri(L.paintB)]] }); D.beam(swing[0], 2.05, swing[1], 3.2, 0.07, 0.07, L.paintB); for (const s of [-1.5, 1.5]) B.block(swing[0] + s, swing[1], 0.3, 1);
  D.beam(px + 4, 0, pz - 3, 2.6, 0.32, 2.6, L.oldwood, 0, true); D.beam(px + 4, 0.3, pz - 3, 2.3, 0.05, 2.3, L.sand); { const x = px + 4, z = pz + 4; for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) D.beam(x + a, 0, z + b, 0.07, 2.6, 0.07, L.paintA); D.beam(x, 1.6, z, 1.1, 0.06, 1.1, L.metal, 0, true); m.solids.push({ kind: 'own', x: x + 1.9, z, y: 0, up: 0.85, a: -Math.PI / 2, t: 0.52, w: 0.6, h: 0.1, d: 3.1, parts: [[0, 0, 0, 0.6, 0.05, 3.1, tri(L.metal)]] }); B.block(x + 1.7, z, 2.6, 0.6); m.solids.push({ kind: 'ladder', x: x - 0.75, z, y: 0, a: Math.PI / 2, t: 0.16 }); }
  D.put('table', 78, 54, N); D.bench(78, 52.9, S); D.bench(78, 55.1, N); { const x = 72, z = 73; for (const s of [0, 5]) D.beam(x + s, 0, z, 0.1, 2.1, 0.1, L.metal, 0, true); D.wire([x, 2, z], [x + 5, 2, z]); for (const [k, l] of [[1.1, L.cloth], [2.6, L.white], [3.9, L.cloth]]) D.beam(x + k, 0.9, z, 1, 1.05, 0.02, l); }
  // машины, трансформаторная будка, магазин, остановка
  [[40, 37.9, W], [52, 37.9, E], [71, 37.9, W], [35, 58, N], [35, 76, S], [94.8, 72, N], [58, 89.6, E]].forEach(([x, z, f], i) => { if (rng() < 0.85) D.car(x, z, f, i % 2 ? L.paintB : L.paintA); }); D.hut(c2(72), c2(78), 11, 8, N, { door: 'shut', win: 0, skin: L.brick, flat: 0.2, cover: L.felt, top: 3 }); const shop = D.hut(c2(10.5), c2(92), 22, 17, E, { skin: L.brick, inner: L.white, floor: L.tile, flat: 0.3, cover: L.felt, top: 3.6, roof: 3.2, door: 'open', wide: 3, win: 3 }); D.plate(shop, 3, 4, 0.7, NOTE); for (let k = 0; k < 4; k++) D.put('shelf', 12.4 + k * 2.1, 93.6, S); D.put('desk', 17.4, 98, W); paint(21.5, 94, 33, 98, L.slab);
  D.beam(56, 0, 104.4, 5, 2.4, 0.16, L.glass, 0, true); D.beam(56, 2.4, 105.1, 5.4, 0.12, 2, L.paintA); D.bench(56, 104.9, S, 3); for (const [x, z] of [[66, 44], [66, 68], [42, 42.6], [89, 44], [42, 85], [89, 85], [30, 104.6], [76, 104.6], [104, 104.6]]) D.post(x, z, { dead: true, h: 5.4 });
  /** Неправильная вещь: где трогать и откуда. */
  const wrong = (kind, x, z, a, more = {}) => { odd.push(kind); marks.push({ kind, x, z, a, out: B.open(x + Math.sin(a) * 0.95, z - Math.cos(a) * 0.95), ...more }); };
  const all = {
    clock() { const x = 64, z = 61.6; D.beam(x, 0, z, 0.16, 3.4, 0.16, L.metal, 0, true); D.beam(x, 2.3, z, 1.2, 1.2, 0.16, [NOTE + 1, L.metal, L.metal]); wrong('clock', x, z, S); },
    swing() { wrong('swing', swing[0], swing[1], S, { id: marks.length }); },
    notice() { const d = doors[4 + Math.floor(rng() * 4)], z = d.z + 1.7; D.plate({ x: d.x, z, a: d.a }, 1.5, 0.7, 0.95, NOTE + 2, L.oldwood); wrong('notice', d.x + Math.sin(d.a) * 0.1, z, d.a); },
    tree() { const x = 82, z = 68; D.beam(x, 0, z, 2.6, 4.2, 0.05, [NOTE + 3, L.boards, L.boards], 0, true); for (const s of [-0.8, 0.8]) m.solids.push({ kind: 'own', x: x + s, z: z - 0.5, y: 0, up: 0, a: 0, t: 0.42, w: 0.07, h: 2, d: 0.07, parts: [[0, 1, 0, 0.07, 2.1, 0.07, tri(L.boards)]] }); wrong('tree', x, z, S); },
    chalk() { const x = 77.2, z = 82; D.plate({ x: 77.5, z: 80, a: E }, 1.05, 1.2, 2.1, NOTE + 4, L.brick); wrong('chalk', 77.55, 80, E); },
    car() { const x = 46, z = 89.4; m.solids.push(); D.car(x, z, E, L.paintA, { bare: true }); const s = m.solids[m.solids.length - 1]; s.up = 0.45; wrong('car', x, z - 0.95, N, {}); },
    phone() { const x = 39.2, z = 80; for (const [a, b] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) D.beam(x + a, 0, z + b, 0.07, 2.3, 0.07, L.paintB); D.beam(x, 2.3, z, 1.05, 0.12, 1.05, L.paintB); D.beam(x - 0.45, 0.2, z, 0.03, 2.1, 0.9, L.glass); D.beam(x - 0.36, 1.1, z, 0.12, 0.6, 0.4, L.metal, 0, true); D.beam(x - 0.27, 1.3, z - 0.12, 0.06, 0.26, 0.07, L.felt); wrong('phone', x - 0.2, z, E); },
  };
  for (const k of rng.mix(['clock', 'swing', 'notice', 'tree', 'chalk', 'car', 'phone']).slice(0, NEED)) all[k]();
  D.trees(46, 34, 40, 96, 90, ['tree1', 'tree0', 'bush', 'tree1'], { gap: 4, keep: (x, z) => m.grow[at(x, z)] > 0 && marks.every((q) => Math.hypot(q.x - x, q.z - z) > 3.5) && Math.abs(x - 64) > 2 }); B.each(0, 0, SIZE - 1, SIZE - 9, (c, i, j) => { if (i < 26 || i > SIZE - 27 || j < 34 || j > SIZE - 32) m.stuff[c] = 1; });
  for (let q = 0; q < 150; q++) { const s = q % 3, x = s === 0 ? rng() * 12 : s === 1 ? 120 + rng() * 11 : 12 + rng() * 108, z = s === 2 ? rng() * 14 : rng() * 100, c = at(x, z); if (c >= 0 && m.floor[c] === L.turf && !m.wall[c]) B.prop(['tree1', 'tree0', 'pine'][q % 3], x, z); }
  for (const [x0, z0, x1, z1] of [[2, 4, 34, 14], [44, 2, 84, 12], [118, 30, 128, 74], [1, 46, 9, 84], [20, 118, 62, 127], [72, 118, 116, 127]]) { const a = [c2(x0), c2(z0), c2(x1) - 1, c2(z1) - 1]; B.wall(...a, L.slab, HIGH); D.facade(...a, z1 < 20 ? S : z0 > 110 ? N : x0 > 100 ? W : E, FLOORS, { step: 3, w: 1.35, h: 1.45 }); }   // соседние дома за забором: до них не дойти
  for (const [k, x, z] of [['back0', 54.6, 105.2], ['back1', 57.4, 105.3], ['back2', 59.3, 105], ['sit1', 78, 52.9], ['back3', 90, 62], ['odd3', 39.6, 41.3]]) B.prop(k, x, z);
  const home = doors[1 + Math.floor(rng() * 2)]; D.glow({ x: home.x, y: 1.06, z: home.z + 0.09, w: 1.05, h: 2.02, d: 0.03, layer: L.lamp, self: 2.4, on: NEED }); m.lamps.push({ x: home.x, z: home.z + 1.2, kind: 0, bare: 1, on: NEED, far: 7, k: 1.4 });
  return B.done({ start: B.open(64, 100 + 5), exit: { ...facing(home.x, home.z, home.a, 1), out: home.out }, marks, odd, swing, mids: [B.open(64, 85), B.open(36, 60), B.open(94, 60)], face: 0 });
}
const Q = quest({ marks: NEED }), T = () => TEXT.levels.district.signs;
/** Циферблат, на котором тринадцать часов. */
const dial = (g, w) => { const c = w / 2, r = w * 0.4; g.fillStyle = '#f2ecd8'; g.beginPath(); g.arc(c, c, r * 1.1, 0, 7); g.fill(); g.strokeStyle = '#2a2a28'; g.lineWidth = 10; g.stroke(); g.fillStyle = '#2a2a28'; g.font = `bold ${w * 0.085}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let k = 1; k <= 13; k++) { const a = k / 13 * 6.283; g.fillText(String(k), c + Math.sin(a) * r * 0.88, c - Math.cos(a) * r * 0.88); } for (const [a, l, t] of [[0, 0.5, 14], [0, 0.72, 8]]) { g.lineWidth = t; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(a) * r * l, c - Math.cos(a) * r * l); g.stroke(); } };
/** Фанерное дерево: крону намалевали краской, даже подтёки видны. */
const ply = (g, w, h) => { g.fillStyle = '#b9945f'; g.fillRect(0, 0, w, h); for (let k = 0; k < 30; k++) { g.fillStyle = 'rgba(80,54,24,0.12)'; g.fillRect(0, k * h / 30, w, 3 + (k * 7) % 9); } g.fillStyle = '#6a4a2c'; g.fillRect(w * 0.43, h * 0.5, w * 0.14, h * 0.5); g.fillStyle = '#4d7a35'; for (const [x, y, r] of [[0.5, 0.27, 0.3], [0.28, 0.36, 0.22], [0.72, 0.36, 0.22], [0.5, 0.46, 0.28]]) { g.beginPath(); g.arc(x * w, y * h, r * w, 0, 7); g.fill(); } g.fillStyle = '#6b9a48'; for (let k = 0; k < 40; k++) { g.beginPath(); g.arc((0.2 + ((k * 37) % 60) / 100) * w, (0.14 + ((k * 23) % 40) / 100) * h, 12, 0, 7); g.fill(); } g.fillStyle = '#4d7a35'; for (let k = 0; k < 7; k++) g.fillRect(w * (0.3 + k * 0.065), h * 0.55, 5, h * (0.06 + (k % 3) * 0.05)); };
/** Дверь, нарисованная мелом. */
const chalk = (g, w, h) => { g.strokeStyle = '#eef0e2'; g.lineWidth = 9; g.lineCap = 'round'; for (const [a, b, c, d] of [[0.12, 0.05, 0.76, 0.93], [0.24, 0.13, 0.52, 0.3], [0.24, 0.55, 0.52, 0.34]]) { g.strokeRect(a * w, b * h, c * w, d * h); g.globalAlpha = 0.5; g.strokeRect(a * w + 5, b * h - 4, c * w, d * h); g.globalAlpha = 1; } g.beginPath(); g.arc(w * 0.78, h * 0.5, 13, 0, 7); g.stroke(); };
export const district = {
  id: 'district', build, ...Q,
  look: { kit: [L.turf, L.asphalt, L.slab, L.sand, L.window, L.brick, L.felt, L.oldwood, L.boards, L.white, L.glass, L.paintA, L.paintB, L.mirror], lamp: [1, 0.86, 0.6], ambient: [0.05, 0.05, 0.052], fog: [0.66, 0.74, 0.8], far: 104, torch: 1.4, sky: { top: [0.1, 0.27, 0.58], cloud: [0.96, 0.96, 0.97], disk: [1, 0.92, 0.72], at: [2.45, 0.8], cover: 0.36, size: 0.99965, speed: 0 }, day: [0.42, 0.46, 0.52], sunlight: [1.25, 1.08, 0.8], sun: { a: 2.45, up: 0.8 }, sway: [0, 0] },   // ветра нет, облака стоят
  notes: () => [{ w: 4, h: 0.7, look: 'green', rows: [T().shop] }, { w: 1.2, h: 1.2, rows: [], paint: dial }, { w: 0.7, h: 0.95, look: 'paper', rows: T().lost }, { w: 2.6, h: 4.2, rows: [], paint: ply }, { w: 1.2, h: 2.1, look: 'red', rows: [], paint: (g, w, h) => { g.fillStyle = '#8a4b39'; g.fillRect(0, 0, w, h); chalk(g, w, h); } }],
  /** Качели качаются сами, пока их не заметят. */
  extra(w, m, t) { const s = m.spots.swing, i = m.spots.odd.indexOf('swing'), go = i >= 0 && !w.task.on[i] ? Math.sin(t * 2) * 0.5 : 0, B = []; for (const q of [-1, 1]) { const x = s[0] + q * 0.62, k = q < 0 ? go : 0, y = 2.05 - Math.cos(k) * 1.55, z = s[1] + Math.sin(k) * 1.55; B.push({ x, y, z, a: 0, tip: -k, w: 0.5, h: 0.04, d: 0.24, layer: L.boards, fl: 0, ce: 40 }); for (const e of [-0.22, 0.22]) B.push({ x: x + e, y: (y + 2.05) / 2, z: (z + s[1]) / 2, a: 0, tip: -k, w: 0.02, h: 1.55, d: 0.02, layer: L.metal, fl: 0, ce: 40 }); } return B; },
  dread: (w, m, p) => clamp(depth(m, p) * 0.04 + Q.stage(w, 4) * 0.035), hum: 0, distant: '', noise: { mark: 'ping', power: 'light' },
  sounds(w, m, p) { let b = null, v = 1e9; m.spots.marks.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (!w.task.on[i] && d < v) { v = d; b = q; } }); return [['wind', 'wind', 0.07], ['wrong', 'whine', b ? 0.4 : 0, { at: b || m.spots.exit, far: 24, rate: 0.5 }]]; },
};
