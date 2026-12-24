// Звёзды магазина 1–5 (пользователь 2026-12-24: «звёзды: ассортимент, чистота, репутация, размер зала; каждая
// что-то открывает»). Числа придуманы. Чистая логика без DOM.
//
//   Проверяются в конце дня; за день — не больше одной звезды; полученные не теряются.
//   Чистый день — вечером в зале меньше пятен, чем считается грязью.
//   2 — парковка, 3 — пекарня, 4 — кафе (rooms/rooms.js), 5 — о магазине знает весь город: покупателей больше.

import { dirtOf } from '../cleaning/dirt.js';
import { DIRT_SPOTS } from '../reputation/reputation.js';
import { tradedCategories } from './events.js';

export const MAX_STARS = 5;
/** Пятая звезда: на столько больше покупателей. */
export const FIVE_STAR_FLOW = 0.15;

/** Что нужно, чтобы звёзд стало столько: категорий на полках, репутация, чистых дней, расширений зала. */
export const STAR_GOALS = Object.freeze({
  2: Object.freeze({ categories: 3, reputation: 50, cleanDays: 2, expansions: 0 }),
  3: Object.freeze({ categories: 5, reputation: 60, cleanDays: 7, expansions: 1 }),
  4: Object.freeze({ categories: 7, reputation: 70, cleanDays: 15, expansions: 2 }),
  5: Object.freeze({ categories: 9, reputation: 80, cleanDays: 25, expansions: 4 }),
});

export class StoreStars {
  constructor() {
    this.count = 1;
    /** Дней, закрытых с чистым залом. */
    this.cleanDays = 0;
  }

  /** Прибавка к дневному потоку. */
  get flow() {
    return this.count === MAX_STARS ? FIVE_STAR_FLOW : 0;
  }

  /** Условия следующей звезды: [{ id, value, target }]; все звёзды получены — пусто. */
  goals(game) {
    const goal = STAR_GOALS[this.count + 1];
    if (!goal) return [];
    const now = {
      categories: tradedCategories(game.hall).length,
      reputation: game.reputation,
      cleanDays: this.cleanDays,
      expansions: game.expansionsBy.hall,
    };
    return Object.entries(goal).filter(([, target]) => target > 0).map(([id, target]) => ({ id, value: now[id], target }));
  }

  /** Конец дня. @returns {boolean} получена звезда */
  endDay(game) {
    if (dirtOf(game.hall).length < DIRT_SPOTS) this.cleanDays += 1;
    const goals = this.goals(game);
    if (goals.length === 0 || goals.some((g) => g.value < g.target)) return false;
    this.count += 1;
    game.notifications.push(`Новая звезда! Теперь у магазина: ${this.count}`, 'success');
    return true;
  }
}
