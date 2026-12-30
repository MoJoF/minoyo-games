// Обучение (пользователь 2026-12-24): заказать товар, выложить, поставить цены выше закупочных, открыть магазин,
// обслужить покупателей, поймать вора. Состояние — game.tutorial: номер текущего шага; TUTORIAL_DONE — пройдено.
// Уже сделанное засчитывается сразу. Подсказки, стрелки и подсветка — ui/tutorial.js. Чистая логика без DOM.

import { productsOnShelves } from '../customers/customers.js';
import { returnSlot } from '../items/stock.js';
import { TEXT } from '../../texts.js';
import { boxesInWorld } from './orders.js';

export const TUTORIAL_REWARD_CENTS = 100_00;
/** Сколько покупателей обслужить. */
export const TUTORIAL_CUSTOMERS = 3;
/** Учебный вор берёт немного. */
const TUTORIAL_STEAL = 3;

const stocked = (game) => productsOnShelves(game.hall) > 0 || game.day.isOpen;

/** Всё, что на полках, дороже закупки, и покупатели это возьмут. */
function priced(game) {
  if (!stocked(game)) return false;
  const { market } = game;
  const slots = game.hall.objects.flatMap((o) => o.slots ?? []).filter((s) => s.count > 0 && s.productId);
  return slots.every(({ productId: id }) => market.retailPrice(id) > market.purchasePrice(id) && market.isRetailAllowed(id));
}

/** Вор приходит, пока его не поймают: в рабочее время и если есть что украсть. */
function sendThief(game) {
  if (!game.day.isOpen || game.day.afterHours || productsOnShelves(game.hall) === 0 || game.customers.thieves.length > 0) return;
  game.customers.spawn(game, game.hall, { thief: true }).quota = TUTORIAL_STEAL;
}

export const TUTORIAL_STEPS = Object.freeze([
  { id: 'order', done: (game) => boxesInWorld(game, { full: true }) > 0 || stocked(game) },
  { id: 'carry', done: (game) => game.sessionList.some((s) => s.carrying?.kind === 'box' && s.carrying.count > 0) || stocked(game) },
  { id: 'stock', done: stocked },
  { id: 'price', done: priced },
  { id: 'open', done: (game) => game.day.isOpen },
  { id: 'serve', done: (game) => game.stats.customersServed >= TUTORIAL_CUSTOMERS },
  { id: 'thief', done: (game) => game.stats.thievesCaught > 0, wait: sendThief },
  { id: 'collect', done: (game) => !(game.hall.items ?? []).some((item) => item.kind === 'goods' && returnSlot(game, item.productId)) },
]);

export const TUTORIAL_DONE = TUTORIAL_STEPS.length;

/** Шаг из сохранений, где обучение было короче: без цен и вора. */
export const oldTutorialStep = (step) => [0, 1, 2, 3, 5][step] ?? TUTORIAL_DONE;

/** Игрок пропускает обучение: подсказок больше нет, но и подарка тоже. */
export function skipTutorial(game) {
  if (game.tutorial >= TUTORIAL_DONE) return { ok: false, reason: TEXT.tutorial.alreadyDone };
  game.tutorial = TUTORIAL_DONE;
  game.notifications.push(TEXT.tutorial.skipped, 'info');
  return { ok: true };
}

/** Шаг мира: сделанное засчитывается; в конце — награда. */
export function updateTutorial(game) {
  const step = TUTORIAL_STEPS[game.tutorial];
  if (!step) return;
  if (!step.done(game)) {
    step.wait?.(game);
    return;
  }
  game.tutorial += 1;
  if (game.tutorial < TUTORIAL_DONE) return;
  game.applyMoney('reward', TUTORIAL_REWARD_CENTS);
  game.notifications.push(TEXT.tutorial.done(TUTORIAL_REWARD_CENTS / 100), 'success');
  game.notifications.push(TEXT.tutorial.guard, 'info');
}
