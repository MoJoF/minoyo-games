// Постоянные покупатели (пользователь 2026-12-24): люди с именами и привычками. Появляются по одному, приходят
// в своё время за любимыми товарами. Не нашли — просят привезти; нашли — теплее относятся (сердечки 0–5).
// На пяти сердечках дарят подарок и советуют магазин друзьям. Имена, вкусы и числа придуманы. Без DOM.

import { getProduct } from '../data/products.js';

export const MAX_HEARTS = 5;
/** Шанс, что знакомый зайдёт сегодня, и на сколько минут он может опоздать. */
export const VISIT_CHANCE = 0.65;
export const VISIT_SPREAD_MINUTES = 60;
/** Подарок на пяти сердечках. */
export const GIFT_CENTS = 100_00;
export const GIFT_REPUTATION = 2;
/** Каждый друг магазина приводит ещё покупателей. */
export const FRIEND_FLOW = 0.02;

/** day — с какого дня заходит, hour — во сколько. Порядок — порядок game.regulars.list. */
export const REGULARS = Object.freeze([
  { id: 'zina', name: 'Баба Зина', skin: { sheet: 'female', index: 17 }, day: 2, hour: 8, likes: ['bread', 'eggs', 'buckwheat'] },
  { id: 'pasha', name: 'Студент Паша', skin: { sheet: 'male', index: 16 }, day: 3, hour: 20, likes: ['pasta', 'ketchup', 'chips'] },
  { id: 'olga', name: 'Мама Оля', skin: { sheet: 'female', index: 5 }, day: 5, hour: 17, likes: ['corn-flakes', 'apple-juice', 'butter'] },
  { id: 'kolya', name: 'Дядя Коля', skin: { sheet: 'male', index: 18 }, day: 7, hour: 9, likes: ['bread', 'mustard', 'sausages'] },
  { id: 'nina', name: 'Учительница Нина', skin: { sheet: 'female', index: 16 }, day: 9, hour: 16, likes: ['sugar', 'cookies', 'milk'] },
  { id: 'max', name: 'Спортсмен Макс', skin: { sheet: 'male', index: 9 }, day: 11, hour: 11, likes: ['bananas', 'water', 'chicken'] },
  { id: 'artur', name: 'Повар Артур', skin: { sheet: 'male', index: 15 }, day: 13, hour: 10, likes: ['tomatoes', 'cheese', 'steak'] },
  { id: 'liza', name: 'Художница Лиза', skin: { sheet: 'female', index: 19 }, day: 15, hour: 14, likes: ['ice-cream', 'oranges', 'chocolate'] },
].map(Object.freeze));

const BY_ID = new Map(REGULARS.map((r) => [r.id, r]));

export function getRegular(id) {
  return BY_ID.get(id);
}

export class Regulars {
  constructor() {
    /** comesAt — игровая минута сегодняшнего прихода или null; wish — что просит привезти. */
    this.list = REGULARS.map(({ id }) => ({ id, visits: 0, hearts: 0, wish: null, gifted: false, comesAt: null }));
  }

  /** Сколько друзей у магазина. */
  get friends() {
    return this.list.filter((r) => r.gifted).length;
  }

  get flow() {
    return FRIEND_FLOW * this.friends;
  }

  /** Магазин открылся: кто сегодня зайдёт. */
  startDay(game, rng) {
    this.list.forEach((r, i) => {
      const { day, hour } = REGULARS[i];
      r.comesAt = null;
      if (game.day.day < day || rng() >= VISIT_CHANCE) return;
      r.comesAt = hour * 60 + Math.floor(rng() * VISIT_SPREAD_MINUTES);
    });
  }

  /** Кому пора прийти (каждый — один раз за день). */
  arriving(minutes) {
    const come = this.list.filter((r) => r.comesAt !== null && r.comesAt <= minutes);
    for (const r of come) r.comesAt = null;
    return come;
  }

  /** За чем придёт: любимое и то, о чём просил. */
  listFor(id) {
    const { wish } = this.list.find((r) => r.id === id);
    const { likes } = getRegular(id);
    return wish && !likes.includes(wish) ? [...likes, wish] : [...likes];
  }

  /** Уходит: bought — что купил из list. */
  visited(game, id, list, bought) {
    const r = this.list.find((x) => x.id === id);
    const { name } = getRegular(id);
    const missing = list.filter((productId) => !bought.has(productId));
    r.visits += 1;
    let hearts = missing.length === 0 ? 1 : 0;
    if (r.wish !== null && bought.has(r.wish)) {
      hearts += 1;
      r.wish = null;
      game.notifications.push(`${name}: «Привезли! Спасибо!»`, 'success');
    } else if (r.wish !== null) hearts -= 1;
    if (r.wish === null && missing.length > 0) {
      r.wish = missing[0];
      game.notifications.push(`${name} просит: ${getProduct(r.wish).name}`, 'info');
    }
    r.hearts = Math.max(0, Math.min(MAX_HEARTS, r.hearts + hearts));
    if (r.hearts < MAX_HEARTS || r.gifted) return;
    r.gifted = true;
    game.applyMoney('reward', GIFT_CENTS);
    game.rep.change(GIFT_REPUTATION);
    game.notifications.push(`${name} теперь ваш друг. Подарок: $${GIFT_CENTS / 100}`, 'success');
  }
}
