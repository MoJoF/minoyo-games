// Советы новичку: что полезно сделать дальше. Только чтение состояния, слова лежат в texts.js.
import { BUILDINGS, RATIONS, RULES, STORM } from '../data/rules.js';
import { foodLasts, foodTotal, housing } from '../sim/economy.js';

const LOW_FOOD = 75;        // еды меньше чем на столько секунд — пора ставить огород

/**
 * Следующий совет.
 * @param {object} state - Состояние матча.
 * @param {number} side - Сторона игрока.
 * @returns {[string, ...number[]]} Ключ из TEXT.advice и числа для него.
 */
export function nextAdvice(state, side) {
  const me = state.sides[side], mine = state.units.filter((u) => u.side === side), army = mine.filter((u) => u.kind !== 'villager').length, villagers = mine.length - army;
  const own = state.buildings.filter((b) => b.side === side), has = (kind) => own.some((b) => b.kind === kind), waiting = own.some((b) => b.kind === 'garden' && !b.done);
  if (!has('lumber')) return ['lumber'];
  if (!has('garden') || (!waiting && foodLasts(foodTotal(me.stock), mine.length, RATIONS[me.ration].eats) < LOW_FOOD)) return ['garden'];
  if (!has('barracks')) return ['barracks'];
  if (!has('quarry')) return ['quarry'];
  if (army >= STORM) return ['storm'];
  if (villagers >= housing(state.buildings, side) && !own.some((b) => BUILDINGS[b.kind].housing && !b.done)) return ['house'];
  return army < RULES.squadSize * 2 ? ['hire'] : ['army', army, STORM];
}
