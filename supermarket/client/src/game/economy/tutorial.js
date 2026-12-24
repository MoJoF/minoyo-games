// Первый день шаг за шагом (пользователь 2026-12-24). Состояние — game.tutorial: номер текущего шага;
// TUTORIAL_STEPS.length — пройдено. Каждый шаг засчитывается, как только сделан, в любом порядке.
// Подсказки, стрелки и подсветка — ui/tutorial.js. Чистая логика без DOM.

import { productsOnShelves } from '../customers/customers.js';
import { boxesInWorld } from './orders.js';

export const TUTORIAL_REWARD_CENTS = 100_00;
/** Сколько покупателей обслужить на последнем шаге. */
export const TUTORIAL_CUSTOMERS = 3;

const stocked = (game) => productsOnShelves(game.hall) > 0 || game.day.isOpen;

export const TUTORIAL_STEPS = Object.freeze([
  { id: 'order', done: (game) => boxesInWorld(game) > 0 || stocked(game) },
  { id: 'carry', done: (game) => game.sessionList.some((s) => s.carrying?.kind === 'box' && s.carrying.count > 0) || stocked(game) },
  { id: 'stock', done: stocked },
  { id: 'open', done: (game) => game.day.isOpen },
  { id: 'serve', done: (game) => game.stats.customersServed >= TUTORIAL_CUSTOMERS },
]);

export const TUTORIAL_DONE = TUTORIAL_STEPS.length;

/** Игрок пропускает обучение: подсказок больше нет, но и подарка тоже. */
export function skipTutorial(game) {
  if (game.tutorial >= TUTORIAL_DONE) return { ok: false, reason: 'Обучение уже закончено' };
  game.tutorial = TUTORIAL_DONE;
  game.notifications.push('Обучение пропущено', 'info');
  return { ok: true };
}

/** Шаг мира: сделанное засчитывается; в конце — награда. */
export function updateTutorial(game) {
  if (game.tutorial >= TUTORIAL_DONE || !TUTORIAL_STEPS[game.tutorial].done(game)) return;
  game.tutorial += 1;
  if (game.tutorial < TUTORIAL_DONE) return;
  game.applyMoney('reward', TUTORIAL_REWARD_CENTS);
  game.notifications.push(`Первые покупатели обслужены! Подарок: $${TUTORIAL_REWARD_CENTS / 100}`, 'success');
}
