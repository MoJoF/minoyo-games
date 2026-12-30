// Высота земли на экране: клетки со ступенями высоты превращаются в плавные склоны и обрывы. Только расчёты, состояние матча сюда не входит.
import { toScreen, toWorld } from './iso.js';

/** На столько пикселей рисунка поднимает одна ступень высоты. Задний склон в данных не круче двух ступеней на клетку, поэтому больше 7 нельзя: холм закроет землю за собой. */
export const LIFT = 6;

/** Перепад до стольких ступеней рисуется крутым склоном, больше уже стеной. Ходить по крутому склону всё равно нельзя: это решают правила матча. */
const STEEP = 2;
/** Стена короче стольких клеток выглядит норой посреди склона, поэтому тоже рисуется склоном. */
const SHORT = 6;

/**
 * Настоящие стены обрывов: большие перепады, которые тянутся хотя бы на SHORT клеток подряд.
 * @param {Uint8Array} high - Высота клеток в ступенях.
 * @param {number} n - Сторона карты.
 * @returns {Set<number>} Стена под верхней клеткой c: c * 2 к соседу по x, c * 2 + 1 к соседу по y.
 */
export function wallsOf(high, n) {
  const walls = [], links = new Map(), row = n + 1;
  const root = (k) => { while (links.has(k) && links.get(k) !== k) k = links.get(k); return k; };
  const add = (id, from, to) => { walls.push([id, from]); const a = root(from), b = root(to); links.set(a, b); links.set(b, b); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = y * n + x, near = (y + 1) * row + x + 1;
    if (x < n - 1 && high[c] - high[c + 1] > STEEP) add(c * 2, y * row + x + 1, near);
    if (y < n - 1 && high[c] - high[c + n] > STEEP) add(c * 2 + 1, (y + 1) * row + x, near);
  }
  const sizes = new Map(); for (const [, at] of walls) sizes.set(root(at), (sizes.get(root(at)) ?? 0) + 1);
  return new Set(walls.filter(([, at]) => sizes.get(root(at)) >= SHORT).map(([id]) => id));
}

/**
 * Высоты углов каждой клетки. Клетки, между которыми есть склон, делят один угол, а по разные стороны обрыва у угла две высоты.
 * @param {Uint8Array} high - Высота клеток в ступенях.
 * @param {number} n - Сторона карты.
 * @returns {Float32Array} По четыре числа на клетку: угол (x, y), угол (x + 1, y), угол (x, y + 1), угол (x + 1, y + 1).
 */
export function cornerHeights(high, n) {
  const out = new Float32Array(n * n * 4), walls = wallsOf(high, n);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    // Четыре клетки вокруг угла: 0 дальняя, 1 справа, 2 слева, 3 ближняя к зрителю
    const cells = [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]].map(([x, y]) => (x >= 0 && y >= 0 && x < n && y < n ? y * n + x : -1)), group = [0, 1, 2, 3];
    for (const [far, near] of [[0, 1], [0, 2], [1, 3], [2, 3]]) if (cells[far] >= 0 && cells[near] >= 0 && !walls.has(cells[far] * 2 + (near - far === 2 ? 1 : 0))) { const from = group[near], to = group[far]; for (let k = 0; k < 4; k++) if (group[k] === from) group[k] = to; }
    for (let k = 0; k < 4; k++) if (cells[k] >= 0) { let sum = 0, count = 0; for (let m = 0; m < 4; m++) if (cells[m] >= 0 && group[m] === group[k]) { sum += high[cells[m]]; count++; } out[cells[k] * 4 + 3 - k] = sum / count; }
  }
  return out;
}

/**
 * Высота внутри клетки по её углам.
 * @param {Float32Array} corners - Углы из cornerHeights.
 * @param {number} cell - Клетка.
 * @param {number} u - Доля клетки по x, от 0 до 1.
 * @param {number} v - Доля клетки по y, от 0 до 1.
 * @returns {number} Высота в ступенях, дробная.
 */
export const heightIn = (corners, cell, u, v) => (corners[cell * 4] * (1 - u) + corners[cell * 4 + 1] * u) * (1 - v) + (corners[cell * 4 + 2] * (1 - u) + corners[cell * 4 + 3] * u) * v;

/**
 * Рельеф карты для картинки.
 * @param {{ size: number, high: Uint8Array }} terrain - Земля из buildTerrain.
 */
export function createRelief({ size: n, high }) {
  const corners = cornerHeights(high, n), most = high.reduce((a, b) => Math.max(a, b), 0) * LIFT, within = (v) => Math.max(0, Math.min(n - 1, Math.floor(v)));
  /** На сколько пикселей поднята точка карты. За краем карты высота та же, что у края. */
  const lift = (x, y) => { const cx = within(x), cy = within(y); return heightIn(corners, cy * n + cx, Math.max(0, Math.min(1, x - cx)), Math.max(0, Math.min(1, y - cy))) * LIFT; };
  return {
    n, high, corners, lift,
    /** Самая большая высота карты в пикселях. */
    most,
    /** Точка карты в пиксели рисунка с учётом высоты. */
    point(x, y) { const [px, py] = toScreen(x, y); return [px, py - lift(x, y)]; },
    /** Пиксель рисунка в точку карты: из всего, что легло на этот пиксель, берётся ближнее к зрителю. */
    pick(px, py) { for (let up = most; up > 0; up--) { const [x, y] = toWorld(px, py + up); if (x >= 0 && y >= 0 && x < n && y < n && lift(x, y) >= up - 0.5) return [x, y]; } return toWorld(px, py); },
  };
}
