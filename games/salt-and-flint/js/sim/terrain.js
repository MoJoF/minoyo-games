// Земля карты: из фигур js/data/maps.js получаются клетки.
import { cellNoise } from './random.js';

export const GROUND = { grass: 0, water: 1, shallow: 2, rock: 3, dirt: 4, flowers: 5 };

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
 * Собирает землю карты.
 * @param {object} map - Описание карты из js/data/maps.js.
 * @returns {{ size: number, ground: Uint8Array, trees: number[] }} Тип земли по клеткам и клетки с деревьями.
 */
export function buildTerrain(map) {
  const n = map.size, ground = new Uint8Array(n * n), trees = [];
  const nearBase = (x, y) => [[map.start, 6.5], [map.camp, 5]].some(([p, r]) => Math.sqrt((x - p.x - 2) ** 2 + (y - p.y - 2) ** 2) < r);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, a = cellNoise(x, y, map.seed), b = cellNoise(x, y, map.seed + 50);
    let river = Infinity;
    for (let k = 1; k < map.river.points.length; k++) river = Math.min(river, segmentDistance(x, y, map.river.points[k - 1], map.river.points[k]));
    if (river < map.river.width / 2 + 0.5) { ground[i] = map.fords.some(([fx, fy, r]) => (x - fx) ** 2 + (y - fy) ** 2 < r * r) ? GROUND.shallow : GROUND.water; continue; }
    if (map.dirt.some((s) => inSpot(s, x, y, a))) ground[i] = GROUND.dirt;
    else if (map.flowers.some((s) => inSpot(s, x, y, a))) ground[i] = GROUND.flowers;
    if (nearBase(x, y)) continue;
    if (map.rocks.some((s) => inSpot(s, x, y, b))) ground[i] = GROUND.rock;
    else if (river > map.river.width / 2 + 1.5 && map.forests.some((s) => inSpot(s, x, y, b))) { ground[i] = GROUND.grass; trees.push(i); }
  }
  return { size: n, ground, trees };
}
