// Кафе (пользователь 2026-12-24): после покупок часть людей садится за столик и ждёт заказ; подаёт игрок
// (удерживать E рядом с гостем) или бариста. Не дождались — уходят. Числа придуманы. Чистая логика без DOM.
// Состояния гостя — customers.js: to-cafe → to-seat → waiting → eating → from-cafe → leaving.

import { CAFE_TABLES } from '../world/scenes.js';

/** Доля оплативших, которые идут в кафе, если есть место. */
export const CAFE_CHANCE = 0.35;
export const CAFE_PATIENCE_SECONDS = 90;
export const EAT_SECONDS = 15;
/** Подать заказ: столько игрок держит E. */
export const SERVE_SECONDS = 1.5;
/** Чек; с открытой пекарней к кофе берут десерт. */
export const CAFE_CENTS = 10_00;
export const CAFE_DESSERT_CENTS = 6_00;

/** Места: слева и справа от каждого столика; direction — лицом к столику. */
export const CAFE_SEATS = Object.freeze(
  CAFE_TABLES.flatMap(([col, row]) => [
    Object.freeze({ col: col - 1, row, table: [col, row], direction: 'right' }),
    Object.freeze({ col: col + 1, row, table: [col, row], direction: 'left' }),
  ]),
);

/** Первое свободное место или -1. */
export function freeSeat(customers) {
  const taken = new Set(customers.map((c) => c.seat));
  return CAFE_SEATS.findIndex((_, index) => !taken.has(index));
}

export function cafeCheckCents(game) {
  return CAFE_CENTS + (game.rooms.bakery ? CAFE_DESSERT_CENTS : 0);
}

/** Подать заказ: гость платит и ест. @returns {boolean} */
export function serveGuest(game, guest) {
  if (guest?.state !== 'waiting') return false;
  guest.state = 'eating';
  guest.timer = 0;
  game.applyMoney('cafe', cafeCheckCents(game));
  game.stats.cafeServed += 1;
  return true;
}
