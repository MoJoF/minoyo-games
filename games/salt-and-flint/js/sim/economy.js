// Хозяйство: запасы, жильё, еда. Только расчёты.
import { BUILDINGS, RULES, TICKS } from '../data/rules.js';

/**
 * Хватает ли запасов.
 * @param {object} stock - Запасы, например { wood: 10 }.
 * @param {object} cost - Цена.
 * @param {number} [times] - Сколько раз заплатить.
 * @returns {string|null} Чего не хватает или null.
 */
export function lacks(stock, cost, times = 1) {
  for (const [what, much] of Object.entries(cost)) if ((stock[what] ?? 0) < much * times) return what;
  return null;
}

/**
 * Запасы после траты или пополнения.
 * @param {object} stock - Запасы.
 * @param {object} cost - Сколько чего.
 * @param {number} times - На что умножить: -1 потратить, 1 вернуть.
 * @returns {object} Новые запасы, не меньше нуля.
 */
export function changeStock(stock, cost, times) {
  const next = { ...stock };
  for (const [what, much] of Object.entries(cost)) next[what] = Math.max(0, (next[what] ?? 0) + much * times);
  return next;
}

/**
 * Сколько жителей помещается в готовых домах стороны.
 * @param {object[]} buildings - Все здания.
 * @param {number} side - Сторона.
 * @returns {number} Мест.
 */
export const housing = (buildings, side) => buildings.reduce((sum, b) => sum + (b.side === side && b.done ? BUILDINGS[b.kind].housing ?? 0 : 0), 0);

/**
 * На сколько секунд хватит еды, если её не добывать.
 * @param {number} food - Запас.
 * @param {number} eaters - Сколько едоков.
 * @returns {number} Секунды; Infinity, если есть некому.
 */
export const foodLasts = (food, eaters) => (eaters ? (food / eaters) * (RULES.mealTicks / TICKS) : Infinity);

/**
 * Делит жителей по рабочим местам: сначала по одному в каждое здание, потом по второму.
 * @param {{id: number, jobs: number}[]} places - Здания с рабочими местами в порядке постройки.
 * @param {number} people - Сколько жителей может работать.
 * @returns {Map<number, number>} Сколько человек нужно каждому зданию.
 */
export function shareJobs(places, people) {
  const need = new Map(places.map((p) => [p.id, 0])); let left = people, given = true;
  while (left > 0 && given) { given = false; for (const p of places) if (left > 0 && need.get(p.id) < p.jobs) { need.set(p.id, need.get(p.id) + 1); left--; given = true; } }
  return need;
}
