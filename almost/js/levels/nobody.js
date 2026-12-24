// Уровень 2. Никого: огромное место без существ. Двадцать пять непохожих мест на разной высоте, лестницы, пандусы, брошенная мебель.
// Стоящие люди ничего не делают. Задание: по стрелкам дойти до щитка, поднять рубильник и по новым стрелкам — до выхода.
import { CELL, cellOf, createMap, field, midOf } from '../map.js';
import { divide, edge, furnish, hang, hinge, mend, openNear, signs, spanning } from '../gen.js';
import { clamp, makeRng } from '../math.js';
import { SKIN } from './yellow.js';
import { STUFF } from '../stuff.js';

const SIZE = 400, SIDE = 5, PLAIN = 18;   // 200 на 200 метров; мест в ряду; сколько клеток от края места держим ровными — туда выходят лестницы
const A = SKIN.wallA, B = SKIN.wallB, C = SKIN.wallC, D = 20, RUG = SKIN.floorA, RUG2 = SKIN.floorB, TILE = 21, STONE = 22, CEIL = SKIN.ceil;
/** Виды мест: H — высота потолка, dim — какая доля ламп погасла сразу, step — клеток между лампами. */
const KINDS = {
  rooms: { H: 2.7, wall: [A, B, C], floor: [RUG, RUG2], ceil: CEIL, dim: 0.06, step: 7 },
  maze: { H: 2.15, wall: [B, C], floor: [RUG2], ceil: CEIL, dim: 0.4, step: 8 },
  hall: { H: 5.4, wall: [D, A], floor: [TILE, STONE], ceil: STONE, dim: 0.2, step: 10 },
  pit: { H: 4, wall: [D, C], floor: [TILE], ceil: CEIL, dim: 0.16, step: 8 },
  decks: { H: 4.4, wall: [A, C], floor: [RUG], ceil: CEIL, dim: 0.12, step: 8 },
  waves: { H: 4.6, wall: [A, B], floor: [RUG, RUG2], ceil: CEIL, dim: 0.14, step: 8 },
  store: { H: 3.6, wall: [STONE], floor: [STONE], ceil: STONE, dim: 0.4, step: 9 },
  dump: { H: 3.3, wall: [A, C], floor: [RUG], ceil: CEIL, dim: 0.18, step: 8 },
  arches: { H: 3, wall: [B, A], floor: [RUG], ceil: CEIL, dim: 0.22, step: 8 },
  ward: { H: 2.8, wall: [D], floor: [TILE], ceil: CEIL, dim: 0.28, step: 8 },
};

export function build(seed) {
  const rng = makeRng(seed), m = createMap(SIZE, SIZE), at = (i, j) => j * SIZE + i, skin = new Uint8Array(SIZE * SIZE), cut = () => [0, 1, 2, 3, 4, 5].map((k) => (k === 0 ? 0 : k === SIDE ? SIZE - 1 : k * 80 + rng.int(-5, 5)));
  const X = cut(), Z = cut(), names = Object.keys(KINDS), order = ['rooms', ...rng.mix([...names, ...names, 'rooms', 'hall', 'dump', 'waves'])], zones = [], zoneAt = (i, j) => zones[i * SIDE + j];
  for (let i = 0; i < SIDE; i++) for (let j = 0; j < SIDE; j++) {
    const kind = order[i * SIDE + j], K = KINDS[kind], near = [i && zoneAt(i - 1, j).y, j && zones[i * SIDE + j - 1].y].filter((v, k) => (k ? j : i)); let y = 0;
    if (near.length) { const all = [-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].filter((v) => near.every((q) => Math.abs(q - v) < 2.5)), other = all.filter((v) => near.some((q) => Math.abs(q - v) > 1)); y = rng.pick(rng() < 0.8 && other.length ? other : all); }
    const z = { kind, i, j, x0: X[i] + 1, x1: X[i + 1] - 1, z0: Z[j] + 1, z1: Z[j + 1] - 1, y, H: K.H, wall: rng.pick(K.wall), floor: rng.pick(K.floor), dim: K.dim, step: K.step, flat: !['pit', 'decks', 'waves'].includes(kind) }; zones.push(z);
    for (let b = Z[j]; b <= z.z1 + 1; b++) for (let a = X[i]; a <= z.x1 + 1; a++) { const c = at(a, b), edgeOf = a === X[i] || b === Z[j] || a > z.x1 || b > z.z1; skin[c] = z.wall; m.floor[c] = z.floor; m.ceil[c] = K.ceil; m.y[c] = y; m.roof[c] = y + K.H; m.wall[c] = edgeOf ? z.wall : 0; }
  }
  const put = (x0, z0, x1, z1) => { for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) m.wall[at(i, j)] = skin[at(i, j)]; };
  const split = (q, lo, hi, odds, doors) => divide(rng, m, skin, q, { lo, hi, odds, doors });
  const lift = (i, j, y) => { m.y[at(i, j)] = y; }, SHAPE = {
    rooms: (q) => split(q, 8, 19, 0.4, 0.3), maze: (q) => split(q, 5, 8, 0.24, 0), ward: (q) => split(q, 11, 18, 0.35, 0.45),
    hall(q) { const s = rng.int(8, 10), w = rng.int(1, 2); for (let i = q.x0 + s; i < q.x1 - w - 2; i += s) for (let j = q.z0 + s; j < q.z1 - w - 2; j += s) if (rng() < 0.92) put(i, j, i + w, j + w); },
    /** Котлован: ступени вниз со всех сторон, посреди иногда остров. */
    pit(q) { const deep = rng.int(6, 11), x0 = q.x0 + PLAIN, x1 = q.x1 - PLAIN, z0 = q.z0 + PLAIN, z1 = q.z1 - PLAIN; q.low = deep * 0.2; for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) lift(i, j, q.y - Math.min(deep, Math.min(i - x0, x1 - i, j - z0, z1 - j) + 1) * 0.2); for (const [a, b] of [[x0 - 4, z0 - 4], [x1 + 3, z0 - 4], [x0 - 4, z1 + 3], [x1 + 3, z1 + 3]]) put(a, b, a + 1, b + 1); },
    /** Помосты: площадки разной высоты, с одной стороны у каждой ступени. С краёв можно спрыгнуть. */
    decks(q) { for (let t = 0; t < 60; t++) { const w = rng.int(6, 15), h = rng.int(6, 15), n = rng.int(3, 8), i = rng.int(q.x0 + PLAIN - 8, q.x1 - PLAIN + 8 - w), j = rng.int(q.z0 + PLAIN + 2, q.z1 - PLAIN - 2 - h), s = 1; let ok = true; for (let b = j - n - 2; b <= j + h + 2 && ok; b++) for (let a = i - 2; a <= i + w + 2 && ok; a++) ok = b > q.z0 && b < q.z1 && a > q.x0 && a < q.x1 && m.y[at(a, b)] === q.y; if (!ok) continue; const up = n * 0.22 * s; for (let b = j; b <= j + h; b++) for (let a = i; a <= i + w; a++) lift(a, b, q.y + up); const e = i + rng.int(0, w - 4); for (let k = 1; k < n; k++) for (let a = e; a < e + 4; a++) lift(a, j - k, q.y + up - k * 0.22); } },
    /** Волны: между двумя стенами ковёр уходит вверх и вниз, как холмы. */
    waves(q) { const x0 = q.x0 + PLAIN, len = q.x1 - PLAIN - x0, z0 = q.z0 + PLAIN - 6, z1 = q.z1 - PLAIN + 6, n = 2, top = rng.pick([-1.5, 1.4]), f = (i) => q.y + top * (1 - Math.cos((i - x0) / len * Math.PI * 2 * n)) / 2; for (let i = x0; i < x0 + len; i++) { const a = f(i), b = f(i + 1); for (let j = z0; j <= z1; j++) { const c = at(i, j); m.y[c] = (a + b) / 2; m.rise[c] = b - a; } } for (const j of [z0 - 1, z1 + 1]) { put(x0, j, x0 + len - 1, j); for (let i = x0 + (len >> 1) - 2; i < x0 + (len >> 1) + 2; i++) { m.wall[at(i, j)] = 0; m.low[at(i, j)] = 23; } } },
    store: () => {}, dump(q) { for (let t = 0; t < 7; t++) { const l = rng.int(6, 16), i = rng.int(q.x0 + 10, q.x1 - 10 - l), j = rng.int(q.z0 + 10, q.z1 - 12); if (rng() < 0.5) put(i, j, i + l, j); else put(i, j, i, Math.min(q.z1 - 8, j + l)); } },
    /** Анфилада: стена за стеной, проёмы почти на одной линии и всё ниже. */
    arches(q) { const long = rng() < 0.5; let k = 0; const o = rng.int(28, 44); for (let i = (long ? q.x0 : q.z0) + 8; i < (long ? q.x1 : q.z1) - 6; i += rng.int(6, 8), k++) { const lo = long ? q.z0 : q.x0, hi = long ? q.z1 : q.x1; for (let s = lo; s <= hi; s++) { const c = long ? at(i, s) : at(s, i); m.wall[c] = skin[c]; } for (const g of [o + rng.int(-1, 1), rng.int(4, 20), rng.int(50, 62)]) for (let s = lo + g; s < lo + g + 4; s++) { const c = long ? at(i, s) : at(s, i); m.wall[c] = 0; m.low[c] = Math.max(20, 25 - (k % 6)); } } },
  };
  for (const q of zones) SHAPE[q.kind](q);

  // проходы между местами: лестница или пандус, если пол на разной высоте
  const links = spanning(rng, SIDE, SIDE);
  const pass = (P, Q, along) => {   // from P (меньший номер) к Q; along 'x' — идём вдоль x
    const swap = P.y !== Q.y && P.flat && (!Q.flat || rng() < 0.5), [F, T, dir] = swap ? [Q, P, -1] : [P, Q, 1], dh = T.y - F.y, slope = T.flat && dh && rng() < 0.45, n = dh ? Math.round(Math.abs(dh) / (slope ? 0.1 : 0.2)) : 0, w = rng.int(3, 5), side = slope ? 30 : PLAIN;
    const lo = along === 'x' ? Math.max(P.z0, Q.z0) : Math.max(P.x0, Q.x0), hi = along === 'x' ? Math.min(P.z1, Q.z1) : Math.min(P.x1, Q.x1), s0 = rng.int(lo + side, hi - side - w), line = along === 'x' ? Q.x0 - 1 : Q.z0 - 1, roof = Math.max(F.y, T.y) + 2.5;
    for (let k = -4; k <= n + 4; k++) for (let s = s0 - 1; s <= s0 + w; s++) {
      const c = along === 'x' ? at(line + dir * k, s) : at(s, line + dir * k), rim = s < s0 || s >= s0 + w, stair = k >= 0 && k <= n; if (rim && !stair) continue; m.doorAt[c] && (m.doorAt[c] = 0); if (rim) { m.wall[c] = skin[c]; m.low[c] = 0; continue; }
      m.wall[c] = 0; m.rise[c] = 0; m.low[c] = 0; if (!stair) { m.y[c] = k < 0 ? F.y : T.y; m.roof[c] = k < 0 ? F.y + F.H : T.y + T.H; continue; }
      m.roof[c] = Math.min(roof, Math.max(F.y + F.H, T.y + T.H)); if (slope && k > 0) { m.y[c] = F.y + dh * (k - 0.5) / n; m.rise[c] = dir * dh / n; m.dir[c] = along === 'x' ? 0 : 1; } else m.y[c] = n ? F.y + dh * k / n : F.y; if (dh && !slope) m.floor[c] = STONE;
    }
  };
  for (let i = 0; i < SIDE; i++) for (let j = 0; j < SIDE; j++) { if (i + 1 < SIDE && (links.has(edge(i, j, i + 1, j)) || rng() < 0.55)) pass(zoneAt(i, j), zoneAt(i + 1, j), 'x'); if (j + 1 < SIDE && (links.has(edge(i, j, i, j + 1)) || rng() < 0.55)) pass(zoneAt(i, j), zoneAt(i, j + 1), 'z'); }
  hinge(m); mend(m, skin); hinge(m, true);

  // важные места: щиток далеко, выход ещё дальше и в другой стороне
  const point = (i, j) => openNear(m, (i + 0.5) * CELL, (j + 0.5) * CELL), mids = zones.flatMap((q) => [[0.5, 0.5], [0.2, 0.25], [0.8, 0.75], [0.22, 0.78]].map(([a, b]) => point(Math.round(q.x0 + (q.x1 - q.x0) * a), Math.round(q.z0 + (q.z1 - q.z0) * b)))).filter(Boolean);
  const start = mids[0], way = field(m, null, ...start), far = (p) => way[cellOf(m, ...p)];
  const byWay = mids.slice().sort((a, b) => far(b) - far(a)); let exit = null; for (const p of byWay) { exit = hang(m, p, 1.5, 2.65); if (exit) break; }
  const back = field(m, null, ...exit.out), long = way[cellOf(m, ...exit.out)], score = (p) => Math.min(way[cellOf(m, ...p)], back[cellOf(m, ...p)]); let panel = null; for (const p of mids.slice().sort((a, b) => score(b) - score(a)).slice(rng.int(0, 5))) { panel = hang(m, p, 1, 2); if (panel && Math.hypot(panel.x - exit.x, panel.z - exit.z) > 40) break; }
  const radio = mids.slice().sort((a, b) => Math.abs(far(a) - long * 0.4) - Math.abs(far(b) - long * 0.4))[0];
  m.spots = { start, panel, exit, items: [], mids, radio, way, long }; m.props.push({ kind: 'panel', ...panel }, { kind: 'exit', ...exit });
  signs(m, start, panel.out, 0); signs(m, panel.out, exit.out, 1);

  // вещи. Нельзя загораживать начало, щиток, выход и стрелки
  const { stand, byWall, man: place } = furnish(m, [start, panel.out, exit.out, ...mids, ...m.props.map((p) => p.out).filter(Boolean)]);
  const inside = (q, k = 2) => [(rng.int(q.x0 + k, q.x1 - k) + rng()) * CELL, (rng.int(q.z0 + k, q.z1 - k) + rng()) * CELL], turnOf = () => rng() * 6.283;
  /** Куча: внизу то, что стоит, сверху — наваленное как попало. */
  const heap = (x, z, n) => {
    const R = 0.5 + n * 0.13, high = new Map(); for (let k = 0; k < n * 2; k++) { const a = turnOf(), d = Math.sqrt(rng()) * R, kind = rng.pick(['desk', 'table', 'crates', 'sofa', 'drawers', 'stool', 'cabinet', 'crate']), side = rng() < 0.35; if (stand(kind, x + Math.sin(a) * d, z + Math.cos(a) * d, { a: turnOf(), ...(side ? { r: rng.pick([1.57, -1.57]) } : {}) }, 0)) { const s = m.solids[m.solids.length - 1]; high.set(cellOf(m, s.x, s.z), side ? STUFF[kind].w : kind === 'stool' ? 0.5 : STUFF[kind].h); } }
    for (let k = 0; k < n * 1.6 && high.size; k++) { const c = rng.pick([...high.keys()]), h = high.get(c), kind = rng.pick(['stool', 'stool', 'stool', 'table', 'crate', 'crate', 'drawers']), over = rng() < 0.4, H = STUFF[kind].h, [a, b] = midOf(m, c); if (h > 1.7) continue; m.solids.push({ kind, x: a, z: b, y: m.y[c], up: h - 0.06 + (over ? H : 0), a: turnOf(), t: (rng() - 0.5) * 0.5, r: (over ? Math.PI : 0) + (rng() - 0.5) * 0.5 }); high.set(c, h + (kind === 'stool' ? 0.45 : H) * 0.95); }
    for (let k = 0; k < n / 4 && high.size; k++) { const [a, b] = midOf(m, rng.pick([...high.keys()])); m.solids.push({ kind: rng.pick(['board', 'mattress']), x: a, z: b, y: m.y[cellOf(m, a, b)], a: turnOf(), t: rng.pick([-1, 1]) * (0.25 + rng() * 0.3) }); if (m.solids[m.solids.length - 1].kind === 'mattress') Object.assign(m.solids[m.solids.length - 1], { t: 1.1 }); }
  };
  const loose = (kind, x, z) => { const c = cellOf(m, x, z); if (c >= 0 && !m.wall[c] && !m.stuff[c] && !m.rise[c] && !m.doorAt[c] && [c - 1, c + 1, c - SIZE, c + SIZE].every((k) => m.y[k] === m.y[c])) m.solids.push({ kind, x, z, y: m.y[c], up: 0.002 + rng() * 0.004, a: turnOf() }); }, times = (n, f) => { for (let k = 0; k < n; k++) f(k); };
  const FILL = {
    rooms(q) { for (const [x0, z0, x1, z1] of q.rooms) { const x = (x0 + x1 + 1) / 2 * CELL, z = (z0 + z1 + 1) / 2 * CELL, r = rng(); if (r < 0.3) { byWall('desk', x, z); byWall('stool', x, z); } else if (r < 0.45) { byWall('sofa', x, z); byWall('drawers', x + 1, z); } else if (r < 0.6) byWall(rng.pick(['wardrobe', 'cabinet', 'shelf']), x, z); else if (r < 0.68) stand('table', x, z, { a: turnOf(), r: 1.57 }); } times(6, () => heap(...inside(q, 5), rng.int(3, 6))); times(8, () => stand(rng.pick(['crate', 'crates', 'stool', 'mattress']), ...inside(q), { a: turnOf() })); },
    maze(q) { times(10, () => byWall(rng.pick(['cabinet', 'stool', 'board']), ...inside(q))); times(6, () => stand('stool', ...inside(q), { a: turnOf(), t: 1.57 })); },
    ward(q) { for (const [x0, z0, x1, z1] of q.rooms) for (let x = x0 + 2; x < x1 - 1; x += 4) { stand('bed', x * CELL + 0.25, z0 * CELL + 1.12, {}, -0.05); if (rng() < 0.6) stand('bed', x * CELL + 0.25 + rng(), (z1 + 1) * CELL - 1.4, { a: Math.PI + (rng() - 0.5) * 0.7 }); } times(9, () => stand('mattress', ...inside(q), { a: turnOf() })); times(6, () => byWall('cabinet', ...inside(q))); },
    hall(q) { times(9, () => heap(...inside(q, 6), rng.int(4, 9))); times(20, () => stand('stool', ...inside(q), { a: turnOf(), t: rng.pick([0, 0, 1.57]) })); times(4, () => stand('sofa', ...inside(q, 6), { a: turnOf() })); times(3, () => stand('ladder', ...inside(q, 6), { a: turnOf(), t: 1.57 })); },
    pit(q) { heap((q.x0 + q.x1) / 2 * CELL, (q.z0 + q.z1) / 2 * CELL + 2, 14); times(5, () => heap(...inside(q, 4), 6)); times(16, () => stand('stool', ...inside(q, PLAIN + 9), { a: turnOf(), t: rng.pick([0, 1.57]) })); times(5, () => stand('bed', ...inside(q, 10), { a: turnOf() })); },
    decks(q) { times(90, () => stand(rng.pick(['table', 'stool', 'stool', 'sofa', 'crates', 'drawers', 'desk']), ...inside(q), { a: turnOf() })); },
    waves(q) { times(8, () => byWall('sofa', ...inside(q))); times(20, () => stand('stool', ...inside(q), { a: turnOf() })); times(5, () => heap(...inside(q, 5), rng.int(4, 8))); },
    store(q) { const long = rng() < 0.5; for (let a = q.x0 + 6; a < q.x1 - 6; a += 5) for (let b = q.z0 + 6; b < q.z1 - 6; b += 4) { if ((b - q.z0) % 24 > 17 || rng() < 0.1) continue; const [i, j] = long ? [a, b] : [q.x0 + b - q.z0, q.z0 + a - q.x0]; if (i > q.x1 - 4 || j > q.z1 - 4) continue; stand(rng() < 0.86 ? 'shelf' : 'crates', (i + 0.5) * CELL, (j + 0.5) * CELL, { a: long ? Math.PI / 2 : 0 }, 0); } times(5, () => heap(...inside(q, 4), 3)); times(3, () => stand('ladder', ...inside(q, 4), { a: turnOf(), t: 1.57 })); },
    dump(q) { times(26, () => heap(...inside(q, 6), rng.int(6, 15))); times(45, () => stand(rng.pick(['wardrobe', 'sofa', 'desk', 'mattress', 'bed']), ...inside(q), { a: turnOf() })); },
    arches(q) { times(16, () => stand('stool', ...inside(q), { a: turnOf(), t: rng.pick([0, 1.57]) })); times(6, () => byWall(rng.pick(['cabinet', 'wardrobe', 'desk']), ...inside(q))); },
  };
  for (const q of zones) { FILL[q.kind](q); times(q.kind === 'dump' ? 60 : 34, () => loose('paper', ...inside(q))); times(7, () => loose('plank', ...inside(q))); times(3, () => { const [x, z] = inside(q), c = cellOf(m, x, z); if (!m.wall[c] && !m.stuff[c] && !m.rise[c]) m.props.push({ kind: rng.pick(['chair', 'chair', 'sign']), x, z }); }); }

  // стоящие: поодиночке, а в одном месте — целой толпой. Рядом с началом их нет
  let last = 0; const man = (x, z, tight = 7) => { const c = cellOf(m, x, z); if (c < 0 || way[c] < 260 || Math.hypot(x - start[0], z - start[1]) < 16 || way[c] > 64000) return false; return place(() => (last = (last + rng.int(1, 3)) % 4), x, z, tight); };
  for (const q of zones) { let n = q.kind === 'ward' ? 3 : rng.int(1, 2); for (let t = 0; t < 60 && n; t++) if (man(...inside(q))) n--; }
  const yard = rng.pick(zones.filter((q) => ['hall', 'dump', 'pit'].includes(q.kind) && q.i + q.j > 1)); if (yard) { const [x, z] = [(yard.x0 + yard.x1) / 2 * CELL + 5, (yard.z0 + yard.z1) / 2 * CELL + 5]; for (let t = 0, n = 0; t < 120 && n < 11; t++) if (man(x + (rng() - 0.5) * 9, z + (rng() - 0.5) * 9, 1.3)) n++; }

  // лампы: чем дальше от начала, тем больше погасших
  for (const q of zones) for (let i = q.x0 + (q.step >> 1); i < q.x1 - 1; i += q.step) for (let j = q.z0 + (q.step >> 1); j < q.z1; j += q.step) {
    const c = at(i, j); let ok = true; for (let a = -2; a < 2; a++) for (let b = -1; b < 1; b++) { const k = at(i + a, j + b); ok &&= !m.wall[k] && !m.low[k] && m.roof[k] === m.roof[c]; } if (!ok) continue; const dead = clamp(q.dim + (way[c] > 6e4 ? 0 : way[c] / long) * 0.36), r = rng(); m.lamps.push({ x: i * CELL, z: j * CELL, kind: r < dead ? 2 : r < dead + 0.12 ? 1 : 0 });
  }
  return m;
}

export const nobody = {
  id: 'nobody', build, free: true,   // free — можно выбрать сразу, не проходя первые
  look: { lamp: [0.98, 0.9, 0.66], ambient: [0.1, 0.088, 0.056], fog: [0.25, 0.22, 0.12], far: 40, torch: 2.2, ceiling: true },
  sound: { bed: 'hum', step: 'carpet' },
  hard: [TILE, STONE],               // на этих полах шаги звонкие
  begin(w) { w.it = []; w.task = { in: 3, power: 0 }; w.open = 0; },
  usable: (w, m) => [{ kind: 'panel', id: 0, x: m.spots.panel.x, z: m.spots.panel.z }, { kind: 'exit', id: 0, x: m.spots.exit.x, z: m.spots.exit.z }],
  prompt: (w, p, t) => (t.kind !== 'panel' ? t.kind : w.task.power ? null : 'lever'),
  use(w, m, p, t, api) { if (t.kind !== 'panel' || w.task.power) return; w.task.power = 1; w.open = 1; api.event('power', p, { x: t.x, z: t.z }); api.say(p, 'power'); },
  goal: (w) => [w.task.power ? 'exit' : 'panel'],
  light: (w, t) => (w.task.power ? 0.42 + 0.1 * Math.sin(t * 0.23) + 0.05 * Math.sin(t * 0.61) : 1),
  /** Насколько здесь давит, 0…1: растёт с дорогой, а после рубильника ещё и тускнеют лампы. */
  dread(w, m, p) { const d = m.spots.way[cellOf(m, p.x, p.z)] ?? 0; return clamp((d > 6e4 ? 0 : d / m.spots.long) * 0.65 + (w.task.power ? 0.35 : 0)); },
};
