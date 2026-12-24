// Задание и событие дня коротко — для HUD, компьютера и итогов.

import { CATEGORIES, getProduct } from '../game/data/products.js';
import { formatClock } from '../game/economy/day-cycle.js';
import { RUSH_MINUTES } from '../game/economy/events.js';

const dollars = (cents) => `$${Math.floor(cents / 100)}`;

/** Что нужно сделать. */
export function goalTitle(goal) {
  if (goal.type === 'serve') return `Обслужить покупателей: ${goal.target}`;
  if (goal.type === 'sell') return `Продать товаров: ${goal.target}`;
  if (goal.type === 'revenue') return `Заработать ${dollars(goal.target)}`;
  return 'День без потери репутации';
}

/** Сколько уже сделано: «12/30»; у дня без штрафов — пусто. */
export function goalProgress(game) {
  const { goal } = game.events;
  if (goal.type === 'clean') return '';
  const value = Math.min(goal.target, game.events.goalValue(game));
  return goal.type === 'revenue' ? `${dollars(value)}/${dollars(goal.target)}` : `${value}/${goal.target}`;
}

const GOAL_SHORT = { serve: 'Покупатели', sell: 'Продажи', revenue: 'Выручка', clean: 'Без штрафов' };

/** Строка задания в HUD. */
export function goalShort(game) {
  const { goal } = game.events;
  return goal.done ? 'Задание готово' : `${GOAL_SHORT[goal.type]} ${goalProgress(game)}`.trim();
}

/** Строка события в HUD или '' — показывать нечего. */
export function eventShort(event) {
  if (!event || event.done) return '';
  if (event.type === 'rush') return `Час пик ${formatClock(event.from)}-${formatClock(event.from + RUSH_MINUTES)}`;
  if (event.type === 'holiday') return `Праздник: ${CATEGORIES[event.category].name}`;
  if (event.type === 'inspection') return 'Ждём проверку';
  if (event.type === 'wholesale') return `Опт: ${getProduct(event.productId).name}, ${event.boxes} кор.`;
  if (event.type === 'sale') return `Дешевле: ${CATEGORIES[event.category].name}`;
  return 'Дождь';
}

/** Первый день: что сделать дальше, или '' — подсказка больше не нужна. */
export function firstDayStep(game) {
  if (game.day.day !== 1 || game.stats.customersServed > 0) return '';
  const stocked = game.hall.objects.some((o) => o.slots?.some((s) => s.count > 0));
  const boxes = [...game.scenes.values()].some((s) => (s.items ?? []).some((i) => i.kind === 'box' && i.count > 0));
  if (!stocked && !boxes && !game.carrying) return 'Закажите товар на компьютере в кабинете';
  if (!stocked) return 'Возьмите коробку на улице и разложите товар по полкам';
  if (!game.day.isOpen) return 'Откройте магазин на компьютере в кабинете';
  return game.cashier || game.staff.members.some((m) => m.role === 'cashier') ? '' : 'Встаньте за кассу';
}
