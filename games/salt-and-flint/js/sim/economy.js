// Хозяйство: запасы, вместимость, жильё, еда, рынок. Только расчёты.
import { BUILDINGS, DUTY, FOODS, LOT, PRICES, RULES, TICKS } from '../data/rules.js';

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
export const housing = (buildings, side) => Math.min(RULES.villagerLimit, buildings.reduce((sum, b) => sum + (b.side === side && b.done ? BUILDINGS[b.kind].housing ?? 0 : 0), 0));

/**
 * Сколько каждого запаса помещается у стороны.
 * @param {object[]} buildings - Все здания.
 * @param {number} side - Сторона.
 * @returns {{ goods: number, food: number }} Предел на каждый вид материалов и на каждый вид еды.
 */
export function capacity(buildings, side) {
  const own = buildings.filter((b) => b.side === side && b.done), sum = (what) => own.reduce((a, b) => a + (BUILDINGS[b.kind][what] ?? 0), 0);
  return { goods: sum('goods'), food: sum('food') };
}

/**
 * Сколько ещё поместится.
 * @param {string} what - Вид запаса.
 * @param {object} stock - Запасы.
 * @param {{ goods: number, food: number }} caps - Пределы из capacity.
 * @returns {number} Свободное место; для монет Infinity.
 */
export const room = (what, stock, caps) => (what === 'coins' ? Infinity : Math.max(0, (FOODS.includes(what) ? caps.food : caps.goods) - (stock[what] ?? 0)));

/**
 * Вся еда вместе.
 * @param {object} stock - Запасы.
 * @returns {number} Сколько паек можно раздать.
 */
export const foodTotal = (stock) => FOODS.reduce((sum, k) => sum + (stock[k] ?? 0), 0);

/**
 * Раздаёт еду: каждый раз берёт тот вид, которого больше.
 * @param {object} stock - Запасы.
 * @param {number} much - Сколько нужно съесть.
 * @returns {{ stock: object, eaten: number }} Новые запасы и сколько вышло.
 */
export function eat(stock, much) {
  const next = { ...stock }; let eaten = 0;
  while (eaten < much) { const what = FOODS.reduce((a, b) => (next[b] > next[a] ? b : a)); if (!(next[what] > 0)) break; const bite = Math.min(next[what], 1, much - eaten); next[what] -= bite; eaten += bite; }
  return { stock: next, eaten };
}

/**
 * На сколько секунд хватит еды, если её не добывать.
 * @param {number} food - Запас.
 * @param {number} eaters - Сколько едоков.
 * @param {number} [share] - Доля пайка.
 * @returns {number} Секунды; Infinity, если есть некому.
 */
export const foodLasts = (food, eaters, share = 1) => (eaters ? (food / (eaters * share)) * (RULES.mealTicks / TICKS) : Infinity);

/**
 * Делит жителей по рабочим местам: сначала здания, которые игрок поставил вперёд, потом остальные, по одному за круг.
 * @param {{id: number, jobs: number, duty?: number}[]} places - Здания с рабочими местами в порядке постройки.
 * @param {number} people - Сколько жителей может работать.
 * @returns {Map<number, number>} Сколько человек нужно каждому зданию.
 */
export function shareJobs(places, people) {
  const need = new Map(places.map((p) => [p.id, 0])); let left = people;
  for (const group of [places.filter((p) => p.duty === DUTY.first), places.filter((p) => (p.duty ?? DUTY.normal) === DUTY.normal)]) {
    for (let given = true; left > 0 && given;) { given = false; for (const p of group) if (left > 0 && need.get(p.id) < p.jobs) { need.set(p.id, need.get(p.id) + 1); left--; given = true; } }
  }
  return need;
}

/**
 * Сделка на рынке: одна партия.
 * @param {object} stock - Запасы.
 * @param {string} what - Чем торгуют.
 * @param {'buy'|'sell'} way - Купить или продать.
 * @param {{ goods: number, food: number }} caps - Пределы запасов.
 * @returns {{ stock?: object, why?: string }} Новые запасы или причина отказа.
 */
export function deal(stock, what, way, caps) {
  const price = PRICES[what]; if (!price) return { why: 'unknown' };
  if (way === 'sell') return stock[what] < LOT ? { why: what } : { stock: changeStock(changeStock(stock, { [what]: LOT }, -1), { coins: price.sell }, 1) };
  if (stock.coins < price.buy) return { why: 'coins' }; if (room(what, stock, caps) < LOT) return { why: 'full' };
  return { stock: changeStock(changeStock(stock, { coins: price.buy }, -1), { [what]: LOT }, 1) };
}
