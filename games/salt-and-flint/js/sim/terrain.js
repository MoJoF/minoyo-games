// Земля карты: из фигур js/data/maps.js получаются клетки.
import { cellNoise } from './random.js';

export const GROUND = { grass: 0, water: 1, shallow: 2, rock: 3, dirt: 4, flowers: 5, iron: 6, salt: 7, cliff: 8, crag: 9, cracked: 10 };
/** Что растёт вокруг: луг, сухая степь, пустыня. Лежит отдельно от земли: скала бывает и на лугу, и в песках. */
export const LAND = { grass: 0, steppe: 1, sand: 2 };
const SOLID = new Set([GROUND.water, GROUND.rock, GROUND.iron, GROUND.cliff, GROUND.crag]);
/** По этой земле не ходят. */
export const isSolid = (ground) => SOLID.has(ground);

/** На склон круче CLIMB ступеней на клетку не подняться. Склон, отвёрнутый от зрителя, не круче BACK: иначе холм закрыл бы то, что за ним. */
export const CLIMB = 1, BACK = 2;
const RAMP = 2, WAYS = { e: [1, 0], s: [0, 1], w: [-1, 0], n: [0, -1] };   // подъём на плато шириной 2·RAMP + 1 клеток

/**
 * Расстояние от точки до отрезка.
 * @param {number} px - Точка x.
 * @param {number} py - Точка y.
 * @param {number[]} a - Начало отрезка [x, y].
 * @param {number[]} b - Конец отрезка [x, y].
 * @returns {number} Расстояние в клетках.
 */
export function segmentDistance(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len)) : 0;
  const ex = px - a[0] - dx * t, ey = py - a[1] - dy * t;
  return Math.sqrt(ex * ex + ey * ey);
}

/**
 * Лежит ли клетка в пятне: у края пятно редеет.
 * @param {number[]} spot - [x, y, радиус, густота].
 * @param {number} x - Клетка x.
 * @param {number} y - Клетка y.
 * @param {number} noise - Случайное число клетки от 0 до 1.
 * @returns {boolean} Попала ли клетка.
 */
export function inSpot([sx, sy, radius, density], x, y, noise) {
  const d = Math.sqrt((x - sx) ** 2 + (y - sy) ** 2) / radius;
  return d < 1 && noise < density * Math.min(1, (1 - d) * 2.4);
}

/**
 * Плавный шум: соседние клетки похожи.
 * @param {number} x - Клетка x.
 * @param {number} y - Клетка y.
 * @param {number} seed - Зерно.
 * @param {number} [size] - Размер пятен в клетках.
 * @returns {number} От 0 до 1.
 */
export function softNoise(x, y, seed, size = 4) {
  const i = Math.floor(x / size), j = Math.floor(y / size), u = x / size - i, v = y / size - j;
  return (cellNoise(i, j, seed) * (1 - u) + cellNoise(i + 1, j, seed) * u) * (1 - v) + (cellNoise(i, j + 1, seed) * (1 - u) + cellNoise(i + 1, j + 1, seed) * u) * v;
}

/**
 * Высоты карты в ступенях: холмы пологие, у плато ровный верх, обрывы и подъёмы.
 * @param {object} map - Описание карты.
 * @returns {{ high: Uint8Array, ramp: Uint8Array }} Высота каждой клетки и клетки подъёмов.
 */
export function buildHeights(map) {
  const n = map.size, high = new Uint8Array(n * n), ramp = new Uint8Array(n * n), raise = (x, y, h) => { if (x >= 0 && y >= 0 && x < n && y < n) high[y * n + x] = Math.max(high[y * n + x], h); };
  const away = (x, y, [cx, cy, rx, ry]) => Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2) + (softNoise(x, y, map.seed + 11) - 0.5) * 0.4;
  for (const hill of map.hills) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = 1 - away(x, y, hill); if (d > 0) raise(x, y, Math.min(hill[4], Math.ceil(d * Math.min(hill[2], hill[3]) * 0.6))); }
  for (const mesa of map.mesas) {
    const [cx, cy, , , h, ways] = mesa, top = (x, y) => away(x, y, mesa) < 1;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (top(x, y)) raise(x, y, h);
    for (const way of ways) {
      const [dx, dy] = WAYS[way]; let edge = 0; while (top(cx + dx * edge, cy + dy * edge)) edge++;
      for (let k = -RAMP; k <= RAMP; k++) for (let i = Math.floor(edge / 2); i < edge + h; i++) { const x = cx + dx * i - dy * k, y = cy + dy * i + dx * k; raise(x, y, Math.min(h, h - 1 - i + edge)); if (x >= 0 && y >= 0 && x < n && y < n && i >= edge - 1) ramp[y * n + x] = 1; }
    }
  }
  for (let c = n * n - 1; c >= 0; c--) { const x = c % n; if (x) high[c - 1] = Math.max(high[c - 1], high[c] - BACK); if (c >= n) high[c - n] = Math.max(high[c - n], high[c] - BACK); }
  return { high, ramp };
}

/**
 * Где обрыв: клетка, с которой сосед резко уходит вниз. Стоять на кромке нельзя, поэтому между соседними проходимыми клетками перепад всегда мал.
 * @param {Uint8Array} high - Высоты.
 * @param {number} n - Сторона карты.
 * @param {number} c - Клетка.
 * @returns {boolean} Обрыв ли это.
 */
export function isCliff(high, n, c) {
  const x = c % n, low = high[c] - CLIMB; return (x > 0 && high[c - 1] < low) || (x < n - 1 && high[c + 1] < low) || (c >= n && high[c - n] < low) || (c < n * n - n && high[c + n] < low);
}

/**
 * Собирает землю карты.
 * @param {object} map - Описание карты из js/data/maps.js.
 * @returns {{ size: number, ground: Uint8Array, land: Uint8Array, high: Uint8Array, trees: number[], crags: number[] }} Тип земли, край, высота по клеткам, клетки с деревьями и верхние клетки больших скал 2×2.
 */
export function buildTerrain(map) {
  const n = map.size, ground = new Uint8Array(n * n), land = new Uint8Array(n * n).fill(LAND[map.base]), { high, ramp } = buildHeights(map), trees = [], crags = [];
  const nearBase = (x, y) => map.starts.some((p) => Math.sqrt((x - p.x - 2) ** 2 + (y - p.y - 2) ** 2) < 6.5);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, a = cellNoise(x, y, map.seed), b = cellNoise(x, y, map.seed + 50), wave = (softNoise(x, y, map.seed + 23) - 0.5) * 5;
    for (const [lx, ly, r, kind] of map.lands) if (Math.sqrt((x - lx) ** 2 + (y - ly) ** 2) < r + wave) land[i] = LAND[kind];
    let river = Infinity;
    if (map.ponds.some(([px, py, r]) => Math.sqrt((x - px) ** 2 + (y - py) ** 2) < r - a * 0.8)) { ground[i] = GROUND.water; continue; }
    if (map.river) for (let k = 1; k < map.river.points.length; k++) river = Math.min(river, segmentDistance(x, y, map.river.points[k - 1], map.river.points[k]));
    if (map.river && river < map.river.width / 2 + 0.5) { ground[i] = map.fords.some(([fx, fy, r]) => (x - fx) ** 2 + (y - fy) ** 2 < r * r) ? GROUND.shallow : GROUND.water; continue; }
    if (isCliff(high, n, i)) { ground[i] = GROUND.cliff; continue; }
    if (ramp[i] ? a < 0.6 : map.dirt.some((s) => inSpot(s, x, y, a))) ground[i] = land[i] === LAND.sand ? GROUND.cracked : GROUND.dirt;
    else if (land[i] === LAND.grass && map.flowers.some((s) => inSpot(s, x, y, a))) ground[i] = GROUND.flowers;
    if (nearBase(x, y) || ramp[i]) continue;
    if (map.iron.some((s) => inSpot(s, x, y, b))) ground[i] = GROUND.iron; else if (map.rocks.some((s) => inSpot(s, x, y, b))) ground[i] = GROUND.rock; else if (map.salt.some((s) => inSpot(s, x, y, b))) ground[i] = GROUND.salt;
    else if ((!map.river || river > map.river.width / 2 + 1.5) && map.forests.some((s) => inSpot(s, x, y, b))) { ground[i] = GROUND.grass; trees.push(i); }
  }
  // Большая скала встаёт, только если под ней ровно и пусто
  const wood = new Set(trees);
  for (const [x, y] of map.crags) { const cells = [y * n + x, y * n + x + 1, (y + 1) * n + x, (y + 1) * n + x + 1]; if (nearBase(x, y) || cells.some((c) => ramp[c] || wood.has(c) || isSolid(ground[c]) || ground[c] === GROUND.shallow || high[c] !== high[cells[0]])) continue; for (const c of cells) ground[c] = GROUND.crag; crags.push(cells[0]); }
  return { size: n, ground, land, high, trees, crags };
}
