// Уровень 1. Жёлтые комнаты: найти три предохранителя, вставить в щиток, поднять рубильник и по стрелкам уйти к двери под табло.
// Место ровное и почти пустое, давит однообразием: кварталы комнат, залы, тесные клетушки, одинаковые комнаты и коридор, конца которому не видно.
// Каждый вынутый предохранитель убавляет свет. Стоящие люди ничего не делают.
import { CELL, cellOf, createMap, field, midOf } from '../map.js';
import { divide, furnish, hang, hinge, mend, openNear, signs, spread, wallNear } from '../gen.js';
import { clamp, makeRng } from '../math.js';

const PLOT = 56, FUSES = 3, HALF = 2;   // квартал — 28 метров; HALF — сколько клеток длинного коридора по обе стороны от его середины
// виды поверхностей: номера слоёв в textures.js
export const SKIN = { wallA: 1, wallB: 2, wallC: 3, floorA: 4, floorB: 5, ceil: 6 };
/** Кварталы: H — высота потолка, dim — какая доля ламп погасла сразу. */
const KINDS = {
  rooms: { H: 2.7, dim: 0.1 },    // обычные комнаты
  hall: { H: 2.7, dim: 0.22 },    // зал со столбами
  tight: { H: 2.15, dim: 0.45 },  // клетушки под низким потолком
  twins: { H: 2.7, dim: 0 },      // шестнадцать одинаковых комнат, и в одной что-то не так
  rows: { H: 2.4, dim: 0.34 },    // коридоры бок о бок
  void: { H: 2.4, dim: 0.72 },    // пустое и низкое, почти без света
};

/** side — сколько кварталов в ряду: в игре четыре, за меню хватает двух. */
export function build(seed, side = 4) {
  const SIZE = PLOT * side, rng = makeRng(seed), m = createMap(SIZE, SIZE), at = (i, j) => j * SIZE + i, cut = () => Array.from({ length: side + 1 }, (_, k) => (k === 0 ? 0 : k === side ? SIZE - 1 : k * PLOT + rng.int(-4, 4)));
  // обои и ковёр меняются пятнами: по ним запоминают дорогу
  const patches = Array.from({ length: side * side + 6 }, (_, i) => ({ x: rng() * SIZE, z: rng() * SIZE, wall: [SKIN.wallA, SKIN.wallA, SKIN.wallB, SKIN.wallC][i % 4], floor: i % 3 === 2 ? SKIN.floorB : SKIN.floorA })), skin = new Uint8Array(SIZE * SIZE);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) { let b = patches[0], d = 1e9; for (const s of patches) { const q = (s.x - i) ** 2 + (s.z - j) ** 2; if (q < d) { d = q; b = s; } } const c = at(i, j); skin[c] = b.wall; m.floor[c] = b.floor; m.ceil[c] = SKIN.ceil; }
  const put = (x0, z0, x1, z1) => { for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) m.wall[at(i, j)] = skin[at(i, j)]; };

  // кварталы: начало — обычные комнаты в углу, остальные вперемешку
  const X = cut(), Z = cut(), kinds = ['rooms', ...rng.mix(['rooms', 'hall', 'twins', ...rng.mix(['rooms', 'rooms', 'rooms', 'hall', 'hall', 'tight', 'tight', 'twins', 'rows', 'rows', 'void', 'void'])].slice(0, side * side - 1))], zones = [];
  const long = rng() < 0.5 ? 'x' : 'z', mid = side >> 1, line = (long === 'x' ? Z : X)[mid];   // длинный коридор идёт вдоль long через всю карту, по границе кварталов
  for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
    const kind = kinds[i * side + j], q = { kind, ...KINDS[kind], i, j, x0: X[i] + 1, x1: X[i + 1] - 1, z0: Z[j] + 1, z1: Z[j + 1] - 1, rooms: [] }, n = long === 'x' ? j : i, [a, b] = long === 'x' ? ['z0', 'z1'] : ['x0', 'x1'];
    if (n === mid) q[a] += HALF + 1; if (n === mid - 1) q[b] -= HALF + 1; zones.push(q); for (let z = q.z0 - 1; z <= q.z1 + 1; z++) for (let x = q.x0 - 1; x <= q.x1 + 1; x++) { const c = at(x, z); m.roof[c] = q.H; m.wall[c] = x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1 ? skin[c] : 0; }
  }
  const SHAPE = {
    rooms(q) {
      divide(rng, m, skin, q, { lo: 7, hi: 15, odds: 0.5, doors: 0.42, most: 70 });
      // отдельные перегородки посреди больших комнат: стоят без смысла и сбивают с дороги. Вокруг всегда можно пройти
      for (const [x0, z0, x1, z1] of q.rooms) { const w = x1 - x0 + 1, h = z1 - z0 + 1; if (Math.min(w, h) < 9 || rng() < 0.4) continue; if (rng() < 0.5) { const l = rng.int(2, w - 6), x = rng.int(x0 + 3, x1 - 2 - l), z = rng.int(z0 + 3, z1 - 3); put(x, z, x + l, z); if (rng() < 0.4) put(x, z, x, Math.min(z + 2, z1 - 3)); } else { const l = rng.int(2, h - 6), z = rng.int(z0 + 3, z1 - 2 - l), x = rng.int(x0 + 3, x1 - 3); put(x, z, x, z + l); if (rng() < 0.4) put(x, z, Math.min(x + 2, x1 - 3), z); } }
    },
    hall(q) { const s = rng.int(8, 11), w = rng.int(1, 2); for (let i = q.x0 + s - 2; i < q.x1 - w - 1; i += s) for (let j = q.z0 + s - 2; j < q.z1 - w - 1; j += s) if (rng() < 0.9) put(i, j, i + w, j + w); },
    tight(q) { divide(rng, m, skin, q, { lo: 5, hi: 8, odds: 0.3, doors: 0 }); },
    /** Все комнаты, проёмы, лампы и стулья — на одних и тех же местах. */
    twins(q) {
      const n = 4, w = Math.floor((q.x1 - q.x0 + 2) / n), h = Math.floor((q.z1 - q.z0 + 2) / n); for (let k = 1; k < n; k++) { put(q.x0 + k * w - 1, q.z0, q.x0 + k * w - 1, q.z1); put(q.x0, q.z0 + k * h - 1, q.x1, q.z0 + k * h - 1); } put(q.x0 + n * w - 1, q.z0, q.x1 + 1, q.z1); put(q.x0, q.z0 + n * h - 1, q.x1, q.z1 + 1);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = q.x0 + i * w, z = q.z0 + j * h, a = x + (w >> 1) - 2, b = z + (h >> 1) - 2; q.rooms.push([x, z, x + w - 2, z + h - 2]); for (let k = 0; k < 3; k++) { if (i < n - 1) { const c = at(x + w - 1, b + k); m.wall[c] = 0; m.low[c] = 21; } if (j < n - 1) { const c = at(a + k, z + h - 1); m.wall[c] = 0; m.low[c] = 21; } } }
    },
    rows(q) { const along = rng() < 0.5, lo = along ? q.z0 : q.x0, hi = along ? q.z1 : q.x1, from = along ? q.x0 : q.z0, to = along ? q.x1 : q.z1; for (let k = lo + rng.int(3, 5); k < hi - 3; k += rng.int(4, 6)) { if (along) put(from, k, to, k); else put(k, from, k, to); for (let g = rng.int(1, 2); g > 0; g--) { const s = rng.int(from + 1, to - 4); for (let t = s; t < s + 3; t++) { const c = along ? at(t, k) : at(k, t); m.wall[c] = 0; m.low[c] = 21; } } } },
    void() {},
  };
  // длинный коридор
  for (let k = 1; k < SIZE - 1; k++) for (let s = -HALF; s <= HALF; s++) { const c = long === 'x' ? at(k, line + s) : at(line + s, k); m.wall[c] = 0; m.roof[c] = 2.4; } for (let k = 0; k < SIZE; k++) for (const s of [-HALF - 1, HALF + 1]) { const c = long === 'x' ? at(k, line + s) : at(line + s, k); m.wall[c] = skin[c]; }
  put(0, 0, SIZE - 1, 0); put(0, SIZE - 1, SIZE - 1, SIZE - 1); put(0, 0, 0, SIZE - 1); put(SIZE - 1, 0, SIZE - 1, SIZE - 1);
  for (const q of zones) SHAPE[q.kind](q);
  /** Проём в стене шириной w: от клетки c в обе стороны, пока не выйдет на пол; over — вдоль стены, out — поперёк. */
  const gate = (c, w, over, out) => { for (let s = 0; s < w; s++) for (const d of [out, -out]) for (let k = 0, q = c + s * over; k < 6 && (m.wall[q] || !k); k++, q += d) { m.wall[q] = 0; m.low[q] = 21; } };
  const gates = (n, lo, hi, cell, over, out) => { for (let k = 0; k < n; k++) { const w = rng.int(2, 5); let best = lo + 1, v = 1e9; for (let t = 0; t < 8; t++) { const s = rng.int(lo + 1, hi - w), c = cell(s); let bad = 0; for (let a = 0; a < w; a++) for (const d of [out, -out]) for (let b = 1; b < 6 && m.wall[c + a * over + d * b]; b++) bad++; if (bad < v) { v = bad; best = s; } } gate(cell(best), w, over, out); } };
  for (const q of zones) for (const [n, edge, lo, hi, cell, over, out, way] of [[q.i, X, q.z0, q.z1, (s) => at(q.x0 - 1, s), SIZE, 1, 'z'], [q.j, Z, q.x0, q.x1, (s) => at(s, q.z0 - 1), 1, SIZE, 'x']]) {
    if (n) gates(rng.int(2, 3), lo, hi, cell, over, out);
    if (n + 1 === mid && long === way) gates(rng.int(2, 3), lo, hi, (s) => (way === 'z' ? at(q.x1 + 1, s) : at(s, q.z1 + 1)), over, out);   // с этой стороны квартал выходит в длинный коридор
  }
  hinge(m); mend(m, skin); hinge(m, true);

  // важные места: начало в своём углу, щиток на полпути, выход дальше всех, предохранители — подальше друг от друга
  const inside = (q, k = 2) => [(rng.int(q.x0 + k, q.x1 - k) + 0.5) * CELL, (rng.int(q.z0 + k, q.z1 - k) + 0.5) * CELL];
  /** Поместится ли на потолке лампа: ровный потолок без стен. */
  const free = (i, j) => { for (let a = -2; a < 2; a++) for (let b = -1; b < 1; b++) { const k = at(i + a, j + b); if (m.wall[k] || m.low[k] || m.roof[k] !== m.roof[at(i, j)]) return false; } return true; };
  const point = (i, j) => openNear(m, (i + 0.5) * CELL, (j + 0.5) * CELL), mids = []; for (const q of zones) { const L = q.rooms.length ? rng.mix(q.rooms.slice()).slice(0, 6).map(([a, b, c, d]) => point((a + c) >> 1, (b + d) >> 1)) : [[0.5, 0.5], [0.2, 0.25], [0.8, 0.75], [0.22, 0.78], [0.78, 0.2]].map(([a, b]) => point(Math.round(q.x0 + (q.x1 - q.x0) * a), Math.round(q.z0 + (q.z1 - q.z0) * b))); q.mids = L; mids.push(...L); }
  const start = zones[0].mids[0], way = field(m, null, ...start), far = (p) => way[cellOf(m, ...p)], byWay = mids.slice().sort((a, b) => far(a) - far(b));
  let exit = null; for (const p of byWay.slice().reverse()) { exit = hang(m, p, 1.5, 2.65); if (exit) break; }
  let panel = null; for (const p of byWay.slice(Math.floor(byWay.length * (0.36 + rng() * 0.2)))) { panel = hang(m, p, 1, 2.35); if (panel && Math.hypot(panel.x - exit.x, panel.z - exit.z) > 14 * side - 20) break; }
  const items = spread(m, mids.filter(([x, z]) => far([x, z]) > 150 && free(Math.round(x / CELL), Math.round(z / CELL))), [start, panel.out, exit.out], FUSES, rng), max = Math.max(...byWay.map(far));
  m.spots = { start, panel, exit, items, mids, way, long: max }; m.props.push({ kind: 'panel', ...panel }, { kind: 'exit', ...exit }); for (const [x, z] of items) m.props.push({ kind: 'chair', x, z });
  // стрелки: пока щиток мёртвый — к нему, и от начала, и от предохранителей; после рубильника — к выходу
  for (const p of [start, ...items]) signs(m, p, panel.out, 0, 22, 6); signs(m, panel.out, exit.out, 1, 16);

  // люди: немного и далеко друг от друга, у начала их нет
  const { stand, byWall, man } = furnish(m, [start, panel.out, exit.out, ...items, ...mids.slice(0, 1), ...m.props.map((p) => p.out).filter(Boolean)]); let last = rng.int(0, 3); const next = () => (last = (last + rng.int(1, 3)) % 4);
  const deep = (x, z) => { const d = far([x, z]); return d > 260 && d < 64000 && Math.hypot(x - start[0], z - start[1]) > 16; }, person = (x, z, tight = 9) => deep(x, z) && man(next, x, z, tight), times = (n, f) => { for (let k = 0; k < n; k++) f(k); }, tries = (n, f) => { for (let k = 0; k < n; k++) if (f()) return true; return false; }, some = (...names) => rng.pick(zones.filter((q) => names.includes(q.kind)));
  // одинаковые комнаты: в каждой стул в одном и том же углу, а в одной вместо него — человек
  for (const q of zones) if (q.kind === 'twins') { const odd = rng.int(0, q.rooms.length - 1); q.rooms.forEach(([x0, z0, x1, z1], k) => { const x = (x1 - 1.5) * CELL, z = (z0 + 2) * CELL; if (k === odd && person(x, z)) q.odd = k; else stand('stool', x, z, { a: 0.5 }); }); }
  /** Сцены: вещи стоят так, будто кто-то расставил их нарочно. */
  const SCENES = {
    /** Ряды стульев перед голой стеной. */
    rows: () => { const q = some('hall', 'rooms', 'void'); return q && tries(14, () => { const [x, z] = inside(q, 6), w = wallNear(m, x, z, 4.4, 2.2); if (!w || !deep(w.x, w.z)) return false; let n = 0; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { const d = 1.9 + r * 1.05, s = (c - 2) * 0.95; if (stand('stool', w.x + Math.sin(w.a) * d + Math.cos(w.a) * s, w.z - Math.cos(w.a) * d + Math.sin(w.a) * s, { a: w.a }, 0)) n++; } return n > 8; }); },
    /** Стулья кругом, посреди стоит человек. */
    ring: () => { const q = some('hall', 'void', 'rooms'); return q && tries(30, () => { const [x, z] = inside(q, 7); if (!person(x, z)) return false; times(9, (k) => { if (k !== 4) stand('stool', x + Math.sin(k / 9 * 6.283) * 2.1, z - Math.cos(k / 9 * 6.283) * 2.1, { a: k / 9 * 6.283 }, 0); }); return true; }); },
    /** Длинный стол, накрытый ни для кого; оттуда доносится музыка. */
    table: () => { const q = some('hall', 'void'); return q && tries(30, () => { const [x, z] = inside(q, 10); if (!deep(x, z) || !stand('table', x, z, {}, 0)) return false; for (const k of [-2, -1, 1, 2]) stand('table', x + k * 1.41, z, {}, 0); for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) if (rng() < 0.85) stand('stool', x + k * 0.78, z + s * 0.85, { a: s < 0 ? 0 : Math.PI }, -0.12); m.spots.radio = [x, z]; return true; }); },
    /** Кровать посреди пустоты. */
    bed: () => { const q = some('void', 'hall'); return q && tries(20, () => { const [x, z] = inside(q, 9); return deep(x, z) && stand('bed', x, z, { a: rng() * 6.283 }) && (q.lit = [...(q.lit || []), [x, z]]); }); },
    /** Матрасы в ряд на полу. */
    beds: () => { const q = some('rooms'); return q && tries(14, () => { const [x, z] = inside(q, 4), w = wallNear(m, x, z, 5, 0.5); if (!w || !deep(w.x, w.z)) return false; let n = 0; for (let k = -2; k <= 2; k++) if (stand('mattress', w.x + Math.sin(w.a) * 1.05 + Math.cos(w.a) * k * 1.15, w.z - Math.cos(w.a) * 1.05 + Math.sin(w.a) * k * 1.15, { a: w.a }, 0)) n++; return n > 2; }); },
    /** Шкафы плечом к плечу. */
    closets: () => { const q = some('rooms', 'rows'); return q && tries(14, () => { const [x, z] = inside(q, 4), w = wallNear(m, x, z, 6.4, 2.1); if (!w || !deep(w.x, w.z)) return false; let n = 0; for (let k = -2; k <= 2; k++) if (stand('wardrobe', w.x + Math.sin(w.a) * 0.3 + Math.cos(w.a) * k * 1.07, w.z - Math.cos(w.a) * 0.3 + Math.sin(w.a) * k * 1.07, { a: w.a + Math.PI }, -0.02)) n++; return n > 2; }); },
  };
  for (const k in SCENES) { SCENES[k](); if (k === 'rows' && side > 2) SCENES[k](); }
  // ещё несколько людей: в клетушках, в пустоте, в коридорах; и один — в длинном коридоре, на самом виду
  for (const q of zones) if (['tight', 'void', 'rows'].includes(q.kind) || (q.kind === 'hall' && rng() < 0.4)) tries(12, () => person(...inside(q)));
  if (side > 2) tries(20, () => { const k = (rng.int(20, SIZE - 20) + 0.5) * CELL, s = (line + rng.int(-1, 1) + 0.5) * CELL; return long === 'x' ? person(k, s) : person(s, k); });
  // чужие вещи: редко, чтобы место оставалось пустым
  for (const q of zones) {
    if (q.kind === 'twins') continue; times(3, () => { const [x, z] = inside(q); byWall(rng.pick(['crate', 'crates', 'stool', 'drawers', 'cabinet', 'desk']), x, z); }); if (rng() < 0.6) stand('stool', ...inside(q), { a: rng() * 6.283, t: rng.pick([0, 1.57]) });
    times(9, () => { const [x, z] = inside(q), c = cellOf(m, x, z); if (!m.wall[c] && !m.stuff[c] && !m.doorAt[c]) m.solids.push({ kind: rng() < 0.85 ? 'paper' : 'plank', x, z, y: 0, up: 0.002 + rng() * 0.004, a: rng() * 6.283 }); });
    if (rng() < 0.5) { const [x, z] = inside(q), w = wallNear(m, x, z, 0.6), a = w && [w.x + Math.sin(w.a) * 0.35, w.z - Math.cos(w.a) * 0.35]; if (w && !m.stuff[cellOf(m, ...a)] && ![panel, exit].some((p) => Math.hypot(p.x - w.x, p.z - w.z) < 2)) m.props.push({ kind: 'sign', x: a[0], z: a[1] }); }
  }

  m.spots.mids = mids.filter((p) => !m.stuff[cellOf(m, ...p)]);

  // лампы: в комнатах посередине, в залах рядами. Чем дальше от начала, тем больше погасших
  const lamp = (i, j, dim, kind) => { if (!free(i, j)) return; const d = way[at(i, j)], dead = clamp(dim + (d > 6e4 ? 0 : d / max) * 0.3), r = rng(); m.lamps.push({ x: i * CELL, z: j * CELL, kind: kind ?? (r < dead ? 2 : r < dead + 0.12 ? 1 : 0) }); };
  for (const q of zones) {
    if (q.rooms.length) q.rooms.forEach(([x0, z0, x1, z1], n) => { const w = x1 - x0 + 1, h = z1 - z0 + 1, nx = Math.max(1, Math.round(w / 7)), nz = Math.max(1, Math.round(h / 7)); if (q.kind === 'twins') lamp(x0 + (w >> 1), z0 + (h >> 1), 0, n === q.odd ? 1 : 0); else for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) lamp(Math.round(x0 + w * (a + 0.5) / nx), Math.round(z0 + h * (b + 0.5) / nz), q.dim); });
    else for (let i = q.x0 + 4; i < q.x1; i += 8) for (let j = q.z0 + 4; j < q.z1; j += q.kind === 'rows' ? 5 : 8) lamp(i, j, q.dim);
  }
  for (let k = 7; k < SIZE - 4; k += 10) lamp(...(long === 'x' ? [k, line] : [line, k]), 0.25);
  // над предохранителем и над кроватью горит одна лампа, а вокруг темно: такой островок видно издалека
  for (const [x, z] of [...items, ...zones.flatMap((q) => q.lit || [])]) { const i = Math.round(x / CELL), j = Math.round(z / CELL); m.lamps = m.lamps.filter((l) => Math.hypot(l.x - x, l.z - z) > 2.2); for (const l of m.lamps) if (Math.hypot(l.x - x, l.z - z) < 9 && Math.hypot(l.x - start[0], l.z - start[1]) > 9) l.kind = 2; if (free(i, j)) m.lamps.push({ x: i * CELL, z: j * CELL, kind: 0 }); }
  return m;
}

/** Сколько предохранителей уже вынуто. */
const taken = (w) => w.it.filter((i) => i.by || i.on).length;
export const yellow = {
  id: 'yellow', build,
  // как здесь светло и далеко видно: цвета 0…1, fog — на скольких метрах всё тонет в дымке
  look: { lamp: [1, 0.91, 0.64], ambient: [0.1, 0.087, 0.052], fog: [0.29, 0.253, 0.13], far: 32, torch: 2, ceiling: true },
  sound: { bed: 'hum', step: 'carpet' },
  begin(w, m) {
    w.it = m.spots.items.map(([x, z], i) => ({ id: i, kind: 'fuse', x, z, up: 0.5, by: 0, on: 0 }));   // by — у кого в руках, on — вставлен
    w.task = { in: 0, power: 0 }; w.open = 0;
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
    if (mine.length) { for (const i of mine) { i.by = 0; i.on = 1; } w.task.in = w.it.filter((i) => i.on).length; api.event('insert', p, { x: t.x, z: t.z }); }
    else if (w.task.in >= FUSES) { w.task.power = 1; w.open = 1; api.event('power', p, { x: t.x, z: t.z }); api.say(p, 'power'); }
    else { api.event('nope', p, { x: t.x, z: t.z }); api.say(p, 'empty'); }
  },
  /** Задание для подсказки сверху: имя строки из TEXT.levels.yellow.goal и числа. */
  goal(w) { const got = taken(w); return w.task.power ? ['exit'] : w.task.in >= FUSES ? ['lever'] : got >= FUSES ? ['panel', w.task.in, FUSES] : ['find', got, FUSES]; },
  sag: true,                         // вынули предохранитель или подняли рубильник — лампы на миг проседают
  /** Сколько света дают лампы, 0…1: с каждым вынутым предохранителем меньше. */
  light: (w, t) => (w.task.power ? 0.5 + 0.08 * Math.sin(t * 0.23) + 0.04 * Math.sin(t * 0.61) : [1, 0.85, 0.71, 0.58][Math.min(FUSES, taken(w))]),
  /** Насколько здесь давит, 0…1: растёт с дорогой и с каждым предохранителем. */
  dread(w, m, p) { const d = m.spots.way[cellOf(m, p.x, p.z)] ?? 0; return clamp(0.1 + (d > 6e4 ? 0 : d / m.spots.long) * 0.38 + taken(w) * 0.12 + (w.task.power ? 0.14 : 0)); },
};
