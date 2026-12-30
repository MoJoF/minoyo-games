// Советы новичку: что полезно сделать дальше. Только чтение состояния, слова лежат в texts.js.
import { BUILDINGS, RAIDS, RULES } from '../data/rules.js';
import { foodLasts, housing } from '../sim/economy.js';

const LOW_FOOD = 60;        // еды меньше чем на столько секунд — пора ставить огород

/**
 * Следующий совет.
 * @param {object} state - Состояние матча.
 * @param {number} side - Сторона игрока.
 * @returns {[string, ...number[]]} Ключ из TEXT.advice и числа для него.
 */
export function nextAdvice(state, side) {
  const mine = state.units.filter((u) => u.side === side), army = mine.filter((u) => u.kind !== 'villager').length, villagers = mine.length - army;
  const own = state.buildings.filter((b) => b.side === side), has = (kind) => own.filter((b) => b.kind === kind).length, waiting = own.some((b) => b.kind === 'garden' && !b.done);
  if (!has('lumber')) return ['lumber'];
  if (!has('garden') || (!waiting && foodLasts(state.sides[side].stock.food, mine.length) < LOW_FOOD)) return ['garden'];
  if (!has('barracks')) return ['barracks'];
  if (army >= RAIDS.storm) return ['storm'];
  if (villagers >= housing(state.buildings, side) && !own.some((b) => BUILDINGS[b.kind].housing && !b.done)) return ['house'];
  return army < RULES.squadSize * 2 ? ['hire'] : ['army', army, RAIDS.storm];
}
