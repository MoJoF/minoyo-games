// Снабжение: где отряд получает пайки и как устаёт без них.
import { BUILDINGS, SUPPLY } from '../data/rules.js';
import { footprint } from './grid.js';

/** Клетки вплотную к зданию. */
function around(b, n) {
  const { size } = BUILDINGS[b.kind], cells = [];
  for (let k = 0; k < size; k++) for (const [x, y] of [[b.x + k, b.y - 1], [b.x + k, b.y + size], [b.x - 1, b.y + k], [b.x + size, b.y + k]]) if (x >= 0 && y >= 0 && x < n && y < n) cells.push(y * n + x);
  return cells;
}

/**
 * Какие здания связаны дорогой с базой.
 * @param {object} grid - Клетки матча.
 * @param {object[]} bases - Штабы и склады.
 * @param {object[]} ends - Полевые склады.
 * @returns {Set<number>} Номера связанных полевых складов. Стоящий вплотную к базе тоже связан.
 */
export function linkedByRoad(grid, bases, ends) {
  const { n, road } = grid, seen = new Uint8Array(n * n), stack = [], touch = new Set();
  const visit = (c) => { touch.add(c); if (road[c] && !seen[c]) { seen[c] = 1; stack.push(c); } };
  for (const b of bases) around(b, n).forEach(visit);
  while (stack.length) { const c = stack.pop(), x = c % n; for (const t of [x > 0 ? c - 1 : -1, x < n - 1 ? c + 1 : -1, c - n, c + n]) if (t >= 0 && t < n * n) { touch.add(t); visit(t); } }
  return new Set(ends.filter((b) => footprint(b.x, b.y, BUILDINGS[b.kind].size, n).some((c) => touch.has(c))).map((b) => b.id));
}

/**
 * Зоны снабжения команды.
 * @param {object} grid - Клетки матча.
 * @param {object[]} buildings - Все здания.
 * @param {(side: number) => boolean} friend - Своя ли сторона.
 * @returns {{ id: number, x: number, y: number, r: number }[]} Круги.
 */
export function supplyZones(grid, buildings, friend) {
  const own = buildings.filter((b) => b.done && friend(b.side)), linked = linkedByRoad(grid, own.filter((b) => b.kind === 'keep' || b.kind === 'store'), own.filter((b) => BUILDINGS[b.kind].link));
  return own.filter((b) => BUILDINGS[b.kind].supply && (!BUILDINGS[b.kind].link || linked.has(b.id))).map((b) => ({ id: b.id, x: b.x + BUILDINGS[b.kind].size / 2, y: b.y + BUILDINGS[b.kind].size / 2, r: BUILDINGS[b.kind].supply }));
}

/** Попадает ли точка в одну из зон. */
export const inSupply = (zones, x, y) => zones.some((z) => (z.x - x) ** 2 + (z.y - y) ** 2 <= z.r * z.r);

/**
 * Запас и стойкость отряда через секунду.
 * @param {{ food: number, grit: number }} squad - Свой запас в секундах и стойкость от 0 до 100.
 * @param {boolean} fed - В зоне снабжения и есть что раздать.
 * @returns {{ food: number, grit: number }} Новые значения.
 */
export function tire({ food, grit }, fed) {
  if (fed) return { food: Math.min(SUPPLY.carried, food + SUPPLY.refill), grit: Math.min(100, grit + SUPPLY.rest) };
  return food > 0 ? { food: Math.max(0, food - 1), grit } : { food: 0, grit: Math.max(0, grit - SUPPLY.tire) };
}

/**
 * Как быстро бьётся отряд с такой стойкостью.
 * @param {number} grit - Стойкость.
 * @returns {number} Множитель от 0 до 1.
 */
export const gritPace = (grit) => (grit < SUPPLY.broken ? SUPPLY.pace.broken : grit < SUPPLY.weak ? SUPPLY.pace.weak : 1);
