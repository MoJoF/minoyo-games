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
 * Отбит ли выстрел клинком. Тяжёлые выстрелы и выстрелы в спину не отбить.
 * @param {number} chance - Доля отбитых выстрелов у этого бойца, от 0 до 1.
 * @param {boolean} heavy - Тяжёлый ли выстрел: плазма или снаряд мортиры.
 * @param {number[]} look - Куда смотрит боец [x, y].
 * @param {number[]} from - Направление от бойца на стрелка [x, y].
 * @param {number} roll - Случайное число от 0 до 1.
 * @returns {boolean} Да, если выстрел отбит.
 */
export const deflects = (chance, heavy, look, from, roll) => !heavy && look[0] * from[0] + look[1] * from[1] > 0 && roll < chance;

/**
 * Каким оружием боец бьёт: герой по зданию зарядом, если тот готов, остальные как обычно.
 * @param {object} rule - Правила бойца из UNITS.
 * @param {boolean} building - Здание ли цель.
 * @param {number} rest - Сколько шагов до следующего заряда.
 * @returns {object} Правила на этот удар; charging — это закладка заряда.
 */
export const weaponFor = (rule, building, rest) => (building && rule.charge && rest <= 0 ? { ...rule, ...rule.charge, breaker: true, charging: true } : rule);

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
