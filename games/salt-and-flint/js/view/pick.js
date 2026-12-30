// Что под курсором или пальцем.
import { BUILDINGS } from '../data/rules.js';
import { depthOf, toScreen } from './iso.js';
import { LIFT } from './relief.js';

/**
 * Ищет человека рядом с точкой рисунка.
 * @param {object[]} units - Люди матча, которых видно.
 * @param {object} relief - Рельеф из createRelief.
 * @param {number} px - Точка x в пикселях рисунка.
 * @param {number} py - Точка y в пикселях рисунка.
 * @param {number} reach - Насколько можно промахнуться: для пальца больше, чем для мыши.
 * @returns {object|null} Ближайший человек; бойцы важнее жителей.
 */
export function pickUnit(units, relief, px, py, reach) {
  let best = null, low = Infinity;
  for (const u of units) { const [x, y] = relief.point(u.x, u.y), dx = px - x, dy = (py - y + 18) * 0.75, d = Math.sqrt(dx * dx + dy * dy); if (d > reach) continue; const score = d + (u.kind === 'villager' ? 12 : 0); if (score < low) { low = score; best = u; } }
  return best;
}

/**
 * Нижний угол здания в пикселях рисунка. Здание стоит ровно, на высоте своей клетки, даже если земля у края уже пошла вниз.
 * @param {{ x: number, y: number }} b - Здание.
 * @param {number} size - Его сторона в клетках.
 * @param {object} relief - Рельеф из createRelief.
 * @returns {[number, number]} Точка, в которую попадает середина нижнего края рисунка.
 */
export function footOf(b, size, relief) { const [px, py] = toScreen(b.x + size, b.y + size); return [px, py - relief.high[b.y * relief.n + b.x] * LIFT]; }

/**
 * Ищет здание, на рисунок которого пришлась точка.
 * @param {object[]} buildings - Здания, которые игрок видит или помнит.
 * @param {(kind: string) => object|null} mask - Непрозрачные пиксели рисунка здания: { w, h, at(x, y) }.
 * @param {object} relief - Рельеф из createRelief.
 * @param {number} px - Точка x в пикселях рисунка.
 * @param {number} py - Точка y в пикселях рисунка.
 * @returns {object|null} Самое ближнее к зрителю здание.
 */
export function pickBuilding(buildings, mask, relief, px, py) {
  let best = null, front = -Infinity;
  for (const b of buildings) {
    const m = mask(b.kind); if (!m) continue; const { size } = BUILDINGS[b.kind], [x, y] = footOf(b, size, relief), d = depthOf(b.x, b.y, size);
    if (d > front && m.at(Math.floor(px - x + m.w / 2), Math.floor(py - y + m.h))) { front = d; best = b; }
  }
  return best;
}

/**
 * Свои отряды, попавшие в рамку.
 * @param {object[]} units - Люди матча.
 * @param {number} side - Чьи отряды.
 * @param {object} relief - Рельеф из createRelief.
 * @param {number[]} box - Рамка в пикселях рисунка: x0, y0, x1, y1 в любом порядке.
 * @returns {number[]} Номера отрядов.
 */
export function squadsInBox(units, side, relief, [x0, y0, x1, y1]) {
  const l = Math.min(x0, x1), r = Math.max(x0, x1), t = Math.min(y0, y1), b = Math.max(y0, y1), found = new Set();
  for (const u of units) { if (u.side !== side || !u.squad) continue; const [x, y] = relief.point(u.x, u.y); if (x > l && x < r && y - 16 > t && y - 16 < b) found.add(u.squad); }
  return [...found];
}
