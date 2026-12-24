// Уровень 1. Жёлтые комнаты: найти три предохранителя, вставить в щиток, поднять рубильник и уйти через дверь под табло.
import { CELL, cellOf, createMap, field, midOf } from '../map.js';
import { edge, fill, lines, openNear, spanning, spread, wallNear } from '../gen.js';
import { makeRng } from '../math.js';

const SIZE = 104, FUSES = 3;   // 52 на 52 метра
// виды поверхностей: номера слоёв в textures.js
export const SKIN = { wallA: 1, wallB: 2, wallC: 3, floorA: 4, floorB: 5, ceil: 6 };

export function build(seed) {
  const rng = makeRng(seed), m = createMap(SIZE, SIZE), X = lines(rng, SIZE, 6, 14), Z = lines(rng, SIZE, 6, 14), cols = X.length - 1, rows = Z.length - 1;
  // обои и ковёр меняются пятнами: по ним запоминают дорогу
  const seeds = Array.from({ length: 9 }, (_, i) => ({ x: rng() * SIZE, z: rng() * SIZE, wall: [SKIN.wallA, SKIN.wallA, SKIN.wallB, SKIN.wallC][i % 4], floor: i % 3 === 2 ? SKIN.floorB : SKIN.floorA, dim: i === 3 || i === 7 }));
  const zone = (i, j) => { let b = seeds[0], d = 1e9; for (const s of seeds) { const q = (s.x - i) ** 2 + (s.z - j) ** 2; if (q < d) { d = q; b = s; } } return b; };
  const skin = new Uint8Array(SIZE * SIZE), dim = new Uint8Array(SIZE * SIZE);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) { const s = zone(i, j), c = j * SIZE + i; skin[c] = s.wall; dim[c] = s.dim ? 1 : 0; m.floor[c] = s.floor; m.ceil[c] = SKIN.ceil; }
  const put = (x0, z0, x1, z1) => { for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) m.wall[j * SIZE + i] = skin[j * SIZE + i]; };
  put(0, 0, SIZE - 1, 0); put(0, SIZE - 1, SIZE - 1, SIZE - 1); put(0, 0, 0, SIZE - 1); put(SIZE - 1, 0, SIZE - 1, SIZE - 1);

  // залы: несколько комнат без стен между ними, со столбами
  const hall = new Map(); let halls = 0;
  for (let t = 0; t < 40 && halls < 3; t++) { const a = rng.int(0, cols - 3), b = rng.int(0, rows - 3), w = rng.int(2, 3), h = rng.int(2, 3), all = []; for (let i = a; i < a + w; i++) for (let j = b; j < b + h; j++) all.push(i + ',' + j); if (all.some((k) => hall.has(k))) continue; halls++; for (const k of all) hall.set(k, halls); }

  const links = spanning(rng, cols, rows);
  /** Стена между комнатами: line — где она стоит, from…to — её длина, along: 'z' — вдоль z. */
  const partition = (line, from, to, along, sure) => {
    const one = (k) => (along === 'z' ? k * SIZE + line : line * SIZE + k), len = to - from - 1, r = rng();
    const kind = sure ? (r < 0.34 ? 'open' : r < 0.7 ? 'gap' : 'door') : r < 0.52 ? 'wall' : r < 0.68 ? 'open' : r < 0.88 ? 'gap' : 'door';
    if (kind === 'open') return;
    for (let k = from; k <= to; k++) m.wall[one(k)] ||= skin[one(k)]; if (kind === 'wall') return;
    const wide = kind === 'door' ? 2 : Math.min(len, rng.int(3, 6)), at = from + 1 + rng.int(0, Math.max(0, len - wide)), cells = []; for (let k = at; k < at + wide; k++) { const c = one(k); m.wall[c] = 0; cells.push(c); }
    if (kind === 'door' || rng() < 0.55) for (const c of cells) m.low[c] = 21;
    if (kind === 'door' && rng() < 0.6) { const [a, b] = midOf(m, cells[0]), [c, d] = midOf(m, cells[1]); m.doors.push({ x: (a + c) / 2, z: (b + d) / 2, side: along === 'z' ? 1 : 0, cells }); for (const q of cells) m.doorAt[q] = m.doors.length; }
  };
  const same = (a, b) => hall.has(a) && hall.get(a) === hall.get(b);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if (i + 1 < cols && !same(i + ',' + j, (i + 1) + ',' + j)) partition(X[i + 1], Z[j], Z[j + 1], 'z', links.has(edge(i, j, i + 1, j)));
    if (j + 1 < rows && !same(i + ',' + j, i + ',' + (j + 1))) partition(Z[j + 1], X[i], X[i + 1], 'x', links.has(edge(i, j, i, j + 1)));
  }
  // углы: где сходятся стены — столб, посреди залов — ряд столбов
  for (let i = 1; i < cols; i++) for (let j = 1; j < rows; j++) {
    const c = Z[j] * SIZE + X[i]; if (m.doorAt[c]) continue; const n = [c - 1, c + 1, c - SIZE, c + SIZE].filter((q) => m.wall[q]).length;
    if (n || rng() < 0.7) { m.wall[c] = skin[c]; m.low[c] = 0; if (!n) { put(X[i], Z[j], X[i] + 1, Z[j] + 1); fill(m, m.low, X[i], Z[j], X[i] + 1, Z[j] + 1, 0); } }
  }
  for (const d of m.doors) for (const c of d.cells) { m.wall[c] = 0; }   // столб не должен загородить дверь

  // отдельные перегородки посреди больших комнат: стоят без смысла и сбивают с дороги. Вокруг всегда можно пройти
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x0 = X[i] + 1, x1 = X[i + 1] - 1, z0 = Z[j] + 1, z1 = Z[j + 1] - 1, w = x1 - x0 + 1, h = z1 - z0 + 1; if (Math.min(w, h) < 8 || rng() < 0.45) continue;
    if (rng() < 0.5) { const l = rng.int(2, w - 6), x = rng.int(x0 + 3, x1 - 2 - l), z = rng.int(z0 + 3, z1 - 3); put(x, z, x + l, z); if (rng() < 0.4) put(x, z, x, Math.min(z + 2, z1 - 3)); }
    else { const l = rng.int(2, h - 6), z = rng.int(z0 + 3, z1 - 2 - l), x = rng.int(x0 + 3, x1 - 3); put(x, z, x, z + l); if (rng() < 0.4) put(x, z, Math.min(x + 2, x1 - 3), z); }
  }

  // лампы: по одной на небольшую комнату, рядами — в больших
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x0 = X[i] + 1, x1 = X[i + 1] - 1, z0 = Z[j] + 1, z1 = Z[j + 1] - 1, nx = Math.max(1, Math.round((x1 - x0 + 1) / 7)), nz = Math.max(1, Math.round((z1 - z0 + 1) / 7));
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const x = x0 + (x1 - x0 + 1) * (a + 0.5) / nx, z = z0 + (z1 - z0 + 1) * (b + 0.5) / nz, c = Math.floor(z) * SIZE + Math.floor(x), r = rng();
      m.lamps.push({ x: Math.round(x) * CELL, z: Math.round(z) * CELL, kind: dim[c] ? (r < 0.78 ? 2 : r < 0.92 ? 1 : 0) : r < 0.76 ? 0 : r < 0.88 ? 1 : 2 });
    }
  }

  // важные места: начало, щиток, выход, предохранители — подальше друг от друга
  const mids = []; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const p = openNear(m, (X[i] + X[i + 1] + 1) / 2 * CELL, (Z[j] + Z[j + 1] + 1) / 2 * CELL); mids.push(p); }
  const start = rng.pick(mids), F = field(m, null, ...start), way = (p) => F[cellOf(m, ...p)];
  const byWay = mids.slice().sort((a, b) => way(a) - way(b)), some = (lo, hi) => byWay[Math.floor(byWay.length * (lo + rng() * (hi - lo)))];
  const hang = (p, wide) => { const w = wallNear(m, ...p, wide); return w && { ...w, out: [w.x + Math.sin(w.a) * 0.5, w.z - Math.cos(w.a) * 0.5] }; };
  const exit = hang(some(0.85, 0.99), 1.5); let panel = null; for (let t = 0; t < 30 && !panel; t++) { const p = hang(some(0.3, 0.65), 1); if (p && Math.hypot(p.x - exit.x, p.z - exit.z) > 8) panel = p; } panel ||= hang(some(0.2, 0.5), 1);
  const items = spread(m, mids, [start, panel.out, exit.out], FUSES, rng);
  // четыре места, куда утаскивает: далеко друг от друга
  const deep = spread(m, mids, [start, ...items], 5, rng);
  m.spots = { start, panel, exit, items, deep, mids };
  m.props.push({ kind: 'panel', ...panel }, { kind: 'exit', ...exit });
  for (const [x, z] of items) m.props.push({ kind: 'chair', x, z });
  // немного чужих вещей: стулья и коробки у стен
  for (const [x, z] of rng.mix(mids.slice()).slice(0, 12)) { const w = wallNear(m, x + rng() * 3 - 1.5, z + rng() * 3 - 1.5, 0.6); if (w && ![panel, exit].some((q) => Math.hypot(q.x - w.x, q.z - w.z) < 2)) m.props.push({ kind: rng.pick(['chair', 'box', 'box', 'sign']), x: w.x + Math.sin(w.a) * 0.35, z: w.z - Math.cos(w.a) * 0.35 }); }
  return m;
}

export const yellow = {
  id: 'yellow', build,
  // как здесь светло и далеко видно: цвета 0…1, fog — на скольких метрах всё тонет в дымке
  look: { lamp: [1.02, 0.93, 0.66], ambient: [0.115, 0.1, 0.06], fog: [0.33, 0.29, 0.15], far: 30, ceiling: true },
  sound: { bed: 'hum', step: 'carpet' },
  begin(w, m) {
    w.it = m.spots.items.map(([x, z], i) => ({ id: i, kind: 'fuse', x, z, up: 0.5, by: 0, on: 0 }));   // by — у кого в руках, on — вставлен
    w.task = { in: 0, power: 0 }; w.open = 0;
    const F = field(m, null, ...m.spots.start), far = m.spots.mids.slice().sort((a, b) => F[cellOf(m, ...b)] - F[cellOf(m, ...a)]);
    w.en = Array.from({ length: w.pl.length > 1 ? 2 : 1 }, (_, i) => ({ id: i + 1, kind: 'tenant', x: far[i * 4][0], z: far[i * 4][1], a: 0, st: 'roam', t: 0 }));
  },
  /** Что ещё здесь можно тронуть, кроме вещей и дверей. */
  usable: (w, m) => [{ kind: 'panel', id: 0, x: m.spots.panel.x, z: m.spots.panel.z }, { kind: 'exit', id: 0, x: m.spots.exit.x, z: m.spots.exit.z }],
  /** Подсказка на прицеле: имя строки из TEXT.use. */
  prompt(w, p, t) {
    if (t.kind !== 'panel') return t.kind; if (w.task.power) return null;
    return w.it.some((i) => i.by === p.id) ? 'insert' : w.task.in >= FUSES ? 'lever' : 'panelEmpty';
  },
  use(w, m, p, t, api) {
    if (t.kind !== 'panel' || w.task.power) return;
    const mine = w.it.filter((i) => i.by === p.id);
    if (mine.length) { for (const i of mine) { i.by = 0; i.on = 1; } w.task.in = w.it.filter((i) => i.on).length; api.event('insert', p, { x: t.x, z: t.z }); api.noise(p.x, p.z, 5, p); }
    else if (w.task.in >= FUSES) { w.task.power = 1; w.open = 1; api.event('power', p, { x: t.x, z: t.z }); api.say(p, 'power'); api.noise(p.x, p.z, 26, null); }
    else { api.event('nope', p, { x: t.x, z: t.z }); api.say(p, 'empty'); }
  },
  /** Задание для подсказки сверху: имя строки из TEXT.levels.yellow.goal и числа. */
  goal(w) { const got = w.it.filter((i) => i.by || i.on).length; return w.task.power ? ['exit'] : w.task.in >= FUSES ? ['lever'] : got >= FUSES ? ['panel', w.task.in, FUSES] : ['find', got, FUSES]; },
};
