// Событие дня и задание дня (пользователь 2026-12-24). Чистая логика без DOM. Числа придуманы.
//
// Событие выбирается, когда начинается новый день (в первый день события нет), и видно с утра — чтобы успеть
// подготовиться: { type, … } или null.
//   rush       — час пик: два часа подряд приходит больше покупателей (from — начало);
//   holiday    — праздник: каждый покупатель берёт больше товаров категории category;
//   inspection — проверка в минуту at: грязь, поломки, завышенные цены — штраф и репутация, всё в порядке — награда;
//   wholesale  — оптовый заказ: отдать boxes полных коробок productId со склада (кнопка в компьютере);
//   sale       — поставщик продаёт категорию category дешевле;
//   rain       — дождь: покупателей меньше, грязи больше.
// Задание дня: { type, target, rewardCents, done }. Цель и награда считаются от вчерашнего дня.

import { CATEGORIES, SUPPLIED_CATEGORIES, getProduct, isBaked } from '../data/products.js';
import { BOX_CAPACITY } from '../items/stock.js';
import { SCENE_ID } from '../world/scenes.js';
import { dirtOf } from '../cleaning/dirt.js';
import { DIRT_SPOTS } from '../reputation/reputation.js';
import { isBroken } from '../world/breakdowns.js';
import { formatClock } from './day-cycle.js';

/** Доля дней без события. */
export const QUIET_DAY_CHANCE = 0.35;
export const EVENT_TYPES = Object.freeze(['rush', 'holiday', 'inspection', 'wholesale', 'sale', 'rain']);
export const RUSH_MINUTES = 120;
/** Во сколько раз больше или меньше покупателей за весь день. */
export const RUSH_FLOW = 1.35;
export const RAIN_FLOW = 0.7;
export const RAIN_DIRT = 2;
export const INSPECTION_REWARD_CENTS = 150_00;
export const INSPECTION_REPUTATION = 3;
export const INSPECTION_FINE_CENTS = 100_00;
/** Репутация за каждое замечание проверки. */
export const INSPECTION_PENALTY = 2;
export const WHOLESALE_PERCENT = 160;
export const WHOLESALE_MAX_BOXES = 3;

export const GOAL_TYPES = Object.freeze(['serve', 'sell', 'revenue', 'clean']);
export const MIN_GOAL_REWARD_CENTS = 50_00;
export const GOAL_REPUTATION = 1;
/** Какую долю покупателей дня нужно обслужить, чтобы выполнить задание. */
export const GOAL_PLAN_SHARE = 0.9;
/** Задание первого дня: без случайностей. */
export const FIRST_GOAL = Object.freeze({ type: 'serve', target: 30, rewardCents: 100_00, done: false });

/** Товары, у которых есть место на полках зала, в порядке полок. */
export function tradedProducts(hall) {
  const ids = new Set();
  for (const object of hall.objects) {
    for (const slot of object.slots ?? []) {
      if (slot.productId) ids.add(slot.productId);
      if (slot.assignedProductId) ids.add(slot.assignedProductId);
    }
  }
  return [...ids];
}

/** Категории, которыми торгует магазин, в порядке CATEGORIES. */
export function tradedCategories(hall) {
  const traded = new Set(tradedProducts(hall).map((id) => getProduct(id)?.category));
  return Object.keys(CATEGORIES).filter((id) => traded.has(id));
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

function createEvent(game, rng) {
  const type = pick(EVENT_TYPES, rng);
  if (type === 'rush') return { type, from: (12 + Math.floor(rng() * 6)) * 60 };
  if (type === 'holiday') {
    const categories = tradedCategories(game.hall);
    return categories.length > 0 ? { type, category: pick(categories, rng) } : null;
  }
  if (type === 'inspection') return { type, at: (10 + Math.floor(rng() * 10)) * 60, done: false };
  if (type === 'wholesale') {
    const products = tradedProducts(game.hall).filter((id) => !isBaked(id));
    if (products.length === 0) return null;
    const productId = pick(products, rng);
    const boxes = 1 + Math.floor(rng() * WHOLESALE_MAX_BOXES);
    const unit = Math.round((game.market.purchasePrice(productId) * WHOLESALE_PERCENT) / 100);
    return { type, productId, boxes, rewardCents: unit * BOX_CAPACITY * boxes, done: false };
  }
  if (type === 'sale') return { type, category: pick(SUPPLIED_CATEGORIES, rng) };
  return { type };
}

/** Цель от вчерашнего дня, умноженного на factor. */
function goalTarget(type, last, factor) {
  if (type === 'serve') return Math.max(20, Math.round(last.customers * factor));
  if (type === 'sell') return Math.max(30, Math.round(last.unitsSold * factor));
  if (type === 'revenue') return Math.max(200_00, Math.round((last.revenueCents * factor) / 1000) * 1000);
  return 1;
}

function createGoal(game, today, rng) {
  const last = game.stats.history.at(-1) ?? { customers: 0, unitsSold: 0, revenueCents: 0 };
  const type = pick(GOAL_TYPES, rng);
  // Чуть больше, чем вчера; в дождь — меньше.
  const factor = today?.type === 'rain' ? RAIN_FLOW : 1.1;
  const target = goalTarget(type, last, factor);
  // Десятая часть вчерашней выручки, с точностью до $10.
  const rewardCents = Math.max(MIN_GOAL_REWARD_CENTS, Math.floor(last.revenueCents / 10_000) * 1000);
  return { type, target, rewardCents, done: false };
}

/** Замечания проверки сейчас. */
export function inspectionProblems(game) {
  const { hall, market } = game;
  const problems = [];
  if (dirtOf(hall).length >= DIRT_SPOTS) problems.push('грязь');
  if (hall.objects.some(isBroken)) problems.push('поломки');
  if (hall.objects.some((o) => o.slots?.some((s) => s.count > 0 && !market.isRetailAllowed(s.productId)))) problems.push('цены');
  return problems;
}

const dollars = (cents) => `$${Math.floor(cents / 100)}`;

/** Название события для игрока. */
export function eventTitle(event) {
  switch (event.type) {
    case 'rush':
      return `Час пик с ${formatClock(event.from)} до ${formatClock(event.from + RUSH_MINUTES)}`;
    case 'holiday':
      return `Праздник: спрашивают «${CATEGORIES[event.category].name}»`;
    case 'inspection':
      return 'Сегодня придёт проверка';
    case 'wholesale':
      return `Оптовый заказ: ${getProduct(event.productId).name}, ${event.boxes} кор.`;
    case 'sale':
      return `Дешевле у поставщика: «${CATEGORIES[event.category].name}»`;
    default:
      return 'Дождь: людей меньше, грязи больше';
  }
}

export class DayEvents {
  constructor() {
    /** Событие сегодняшнего дня или null. */
    this.today = null;
    /** Задание дня. */
    this.goal = { ...FIRST_GOAL };
  }

  is(type) {
    return this.today?.type === type;
  }

  /** Во сколько раз меняется дневной поток. */
  get flow() {
    if (this.is('rush')) return RUSH_FLOW;
    return this.is('rain') ? RAIN_FLOW : 1;
  }

  /** Начало следующего дня (game.js #beginNextDay). */
  newDay(game, rng) {
    this.today = rng() < QUIET_DAY_CHANCE ? null : createEvent(game, rng);
    this.goal = createGoal(game, this.today, rng);
    if (this.today) game.notifications.push(eventTitle(this.today), 'info');
  }

  /** Магазин открылся, известно число покупателей: придёт меньше, чем вчера, — цель ниже. */
  startDay(game) {
    const last = game.stats.history.at(-1);
    if (!last?.customers) return;
    const factor = (game.customers.plan.total * GOAL_PLAN_SHARE) / last.customers;
    this.goal.target = Math.min(this.goal.target, goalTarget(this.goal.type, last, factor));
  }

  /** Сколько сделано по заданию. «Без штрафов» считается в конце дня. */
  goalValue(game) {
    if (this.goal.type === 'serve') return game.stats.servedToday;
    if (this.goal.type === 'sell') return game.ledger.unitsSoldToday;
    if (this.goal.type === 'revenue') return game.ledger.today.get('sales') ?? 0;
    return 0;
  }

  update(game) {
    if (!game.day.isOpen) return;
    if (this.is('inspection') && !this.today.done && game.day.minutes >= this.today.at) this.#inspect(game);
    if (!this.goal.done && this.goal.type !== 'clean' && this.goalValue(game) >= this.goal.target) this.#reward(game);
  }

  /** Конец дня: день без штрафов к репутации. */
  endDay(game) {
    if (!this.goal.done && this.goal.type === 'clean' && !game.rep.penalizedToday) this.#reward(game);
  }

  #reward(game) {
    this.goal.done = true;
    game.stats.goalsDone += 1;
    game.applyMoney('reward', this.goal.rewardCents);
    game.rep.change(GOAL_REPUTATION);
    game.notifications.push(`Задание выполнено: +${dollars(this.goal.rewardCents)}`, 'success');
  }

  #inspect(game) {
    this.today.done = true;
    const problems = inspectionProblems(game);
    if (problems.length === 0) {
      game.rep.change(INSPECTION_REPUTATION);
      game.applyMoney('reward', INSPECTION_REWARD_CENTS);
      game.notifications.push(`Проверка пройдена: +${dollars(INSPECTION_REWARD_CENTS)}`, 'success');
      return;
    }
    // Штраф не больше, чем есть денег.
    const fine = Math.min(INSPECTION_FINE_CENTS * problems.length, Math.max(0, game.balanceCents));
    game.rep.change(-INSPECTION_PENALTY * problems.length);
    game.rep.penalizedToday = true;
    game.applyMoney('fine', -fine);
    game.notifications.push(`Проверка: ${problems.join(', ')}. Штраф ${dollars(fine)}`, 'error');
  }

  /** Сколько полных коробок оптового заказа стоит на складе. */
  wholesaleReady(game) {
    if (!this.is('wholesale')) return 0;
    const fits = (box) => box?.kind === 'box' && box.productId === this.today.productId && box.count === BOX_CAPACITY;
    const warehouse = game.scenes.get(SCENE_ID.WAREHOUSE);
    let n = (warehouse.items ?? []).filter(fits).length;
    for (const object of warehouse.objects) if (object.cells) n += object.cells.filter(fits).length;
    return n;
  }

  /** Отдать оптовый заказ: коробки уходят со стеллажей склада, потом с пола. */
  deliver(game) {
    if (!this.is('wholesale') || this.today.done) return { ok: false, reason: 'Сегодня нет оптового заказа' };
    const { productId, boxes, rewardCents } = this.today;
    if (this.wholesaleReady(game) < boxes) return { ok: false, reason: 'На складе не хватает полных коробок' };
    const warehouse = game.scenes.get(SCENE_ID.WAREHOUSE);
    const fits = (box) => box?.kind === 'box' && box.productId === productId && box.count === BOX_CAPACITY;
    let left = boxes;
    for (const object of warehouse.objects) {
      object.cells?.forEach((box, index) => {
        if (left === 0 || !fits(box)) return;
        object.cells[index] = null;
        left -= 1;
      });
    }
    warehouse.items = (warehouse.items ?? []).filter((item) => {
      if (left === 0 || !fits(item)) return true;
      left -= 1;
      return false;
    });
    this.today.done = true;
    game.applyMoney('wholesale', rewardCents);
    return { ok: true, rewardCents };
  }
}
