// Бой: урон и выбор цели. Только расчёты.
import { RULES } from '../data/rules.js';

/**
 * Урон после брони.
 * @param {number} attack - Сила удара.
 * @param {number} armor - Броня цели.
 * @returns {number} Урон, не меньше 1.
 */
export const calculateDamage = (attack, armor) => Math.max(1, attack - armor);

/**
 * Урон зданию: по камню обычное оружие бьёт слабо.
 * @param {number} siege - Сила удара по зданиям.
 * @param {boolean} breaker - Осадная ли это машина.
 * @param {boolean} stone - Каменное ли здание.
 * @returns {number} Урон.
 */
export const siegeDamage = (siege, breaker, stone) => (stone && !breaker ? siege * RULES.stoneGuard : siege);

/**
 * Что даёт высота: сверху стреляют и видят дальше.
 * @param {number} up - На сколько ступеней стрелок выше цели (или смотрящий выше низины).
 * @returns {number} Прибавка в клетках, целая, не меньше нуля.
 */
export const highBonus = (up) => Math.max(0, Math.min(RULES.highMost, Math.floor(up / RULES.highStep)));

/**
 * Кого атаковать: ближайшего врага, жителей в последнюю очередь.
 * @param {{x: number, y: number}} me - Кто выбирает.
 * @param {object[]} others - Враги, которых видно.
 * @param {number} sight - Как далеко видно.
 * @param {number[]} post - Место [x, y], от которого нельзя уходить далеко.
 * @param {number} leash - Насколько далеко от места можно преследовать.
 * @returns {object|null} Цель.
 */
export function chooseTarget(me, others, sight, post, leash) {
  let best = null, low = Infinity;
  for (const o of others) {
    if (o.hp <= 0) continue;
    const d = Math.sqrt((o.x - me.x) ** 2 + (o.y - me.y) ** 2); if (d > sight) continue;
    if (Math.sqrt((o.x - post[0]) ** 2 + (o.y - post[1]) ** 2) > leash + sight / 2) continue;
    const score = d + (o.kind === 'villager' ? 4 : 0); if (score < low) { low = score; best = o; }
  }
  return best;
}
