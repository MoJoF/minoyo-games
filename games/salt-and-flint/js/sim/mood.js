// Устроенность: как живётся людям. Только расчёты; причины видны игроку, поэтому возвращаются списком.
import { FOODS, MOOD, RATIONS, RULES, TAXES } from '../data/rules.js';
import { foodLasts, foodTotal, housing } from './economy.js';

/**
 * Что сейчас складывается в устроенность.
 * @param {object} state - Состояние матча.
 * @param {number} side - Сторона.
 * @returns {{ key: string, value: number }[]} Причины (ключи TEXT.mood) и вклад каждой; нулевых нет.
 */
export function moodFactors(state, side) {
  const me = state.sides[side], own = state.buildings.filter((b) => b.side === side && b.done), people = state.units.filter((u) => u.side === side), villagers = people.filter((u) => u.kind === 'villager');
  const food = foodTotal(me.stock), lasts = foodLasts(food, people.length, RATIONS[me.ration].eats), kinds = FOODS.filter((k) => me.stock[k] >= MOOD.varietyFrom).length, homes = housing(state.buildings, side);
  const idle = villagers.filter((u) => !u.job && !u.build && !u.enlist).length, chapels = Math.min(MOOD.chapels, own.filter((b) => b.kind === 'chapel').length);
  return [
    { key: food < 1 ? 'hungry' : lasts < MOOD.lowSeconds ? 'lowFood' : 'fed', value: food < 1 ? MOOD.hungry : lasts < MOOD.lowSeconds ? MOOD.lowFood : MOOD.fed },
    { key: 'variety', value: Math.max(0, kinds - 1) * MOOD.variety }, { key: 'ration', value: RATIONS[me.ration].mood }, { key: 'tax', value: TAXES[me.tax].mood },
    { key: villagers.length > homes ? 'crowded' : villagers.length === homes ? 'full' : 'roomy', value: villagers.length > homes ? MOOD.crowded : villagers.length === homes ? MOOD.full : MOOD.roomy },
    { key: 'idle', value: villagers.length > 4 && idle / villagers.length > MOOD.idleShare ? MOOD.idle : 0 }, { key: 'alarm', value: state.tick < me.alarm + RULES.alarmTicks && me.alarm ? MOOD.alarm : 0 },
    { key: 'chapel', value: chapels * MOOD.chapel },
  ].filter((f) => f.value);
}

/**
 * К чему устроенность идёт.
 * @param {{ value: number }[]} factors - Причины из moodFactors.
 * @returns {number} От 0 до 100.
 */
export const moodTarget = (factors) => Math.max(0, Math.min(100, factors.reduce((sum, f) => sum + f.value, MOOD.base)));

/**
 * Во сколько раз дольше обычного ждать нового жителя.
 * @param {number} mood - Устроенность.
 * @returns {number} Множитель; Infinity — никто не придёт.
 */
export const growthPace = (mood) => (mood < MOOD.leave ? Infinity : mood < MOOD.slow ? MOOD.pace.slow : mood < MOOD.good ? MOOD.pace.normal : MOOD.pace.good);

/**
 * Скорость работы.
 * @param {number} mood - Устроенность.
 * @param {boolean} hungry - Кончилась ли еда.
 * @returns {number} Множитель к обычной скорости.
 */
export const workPace = (mood, hungry) => (mood < MOOD.slow ? MOOD.work.bad : mood >= MOOD.good ? MOOD.work.good : 1) * (hungry ? RULES.hungryWork : 1);
