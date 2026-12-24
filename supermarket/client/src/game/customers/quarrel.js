// Ссоры в очереди (пользователь 2026-12-24): в длинной очереди двое соседей могут поспорить. Мирит игрок
// (удерживать E рядом) или охранник; не помирили — один бросает покупки и уходит, репутация −1.
// Числа придуманы. Чистая логика без DOM.
//
// customers.quarrel: { a, b — id покупателей, checkoutId, left — секунд до ухода } или null.

import { returnToShelves } from '../items/stock.js';

/** С какой длины очереди спорят, как часто проверяется и с каким шансом. */
export const QUARREL_QUEUE = 5;
export const QUARREL_CHECK_SECONDS = 10;
export const QUARREL_CHANCE = 0.2;
export const QUARREL_SECONDS = 30;
/** Помирить: столько держать E; охраннику — столько же, делённое на скорость. */
export const CALM_SECONDS = 1.5;

const inQueue = (c, checkoutId) => c && c.checkoutId === checkoutId && (c.state === 'queued' || c.state === 'at-register');

export function updateQuarrel(dt, game, customers) {
  const q = customers.quarrel;
  if (q) {
    const a = customers.byId(q.a);
    const b = customers.byId(q.b);
    // Подошла очередь одного из них — спорить не о чем.
    if (!inQueue(a, q.checkoutId) || !inQueue(b, q.checkoutId)) {
      customers.quarrel = null;
      return;
    }
    q.left -= dt;
    if (q.left > 0) return;
    customers.quarrel = null;
    returnToShelves(game, b.basket);
    customers.walkOut(b);
    game.rep.change(-1);
    game.notifications.push('Ссора в очереди: покупатель ушёл', 'warning');
    return;
  }
  customers.quarrelIn -= dt;
  if (customers.quarrelIn > 0) return;
  customers.quarrelIn = QUARREL_CHECK_SECONDS;
  for (const [checkoutId, queue] of customers.queues) {
    if (queue.length < QUARREL_QUEUE || customers.rng() >= QUARREL_CHANCE) continue;
    // Первого уже обслуживают; спорят двое соседей за ним.
    const i = 1 + Math.floor(customers.rng() * (queue.length - 2));
    const [a, b] = [customers.byId(queue[i]), customers.byId(queue[i + 1])];
    if (!inQueue(a, checkoutId) || !inQueue(b, checkoutId) || b.regular) continue;
    customers.quarrel = { a: a.id, b: b.id, checkoutId, left: QUARREL_SECONDS };
    game.notifications.push('В очереди ссорятся', 'warning');
    return;
  }
}

/** Помирили. @returns {boolean} было кого */
export function calmQuarrel(game) {
  const { customers } = game;
  const q = customers.quarrel;
  if (!q) return false;
  for (const id of [q.a, q.b]) customers.say(customers.byId(id), 'peace');
  customers.quarrel = null;
  game.rep.change(1);
  game.stats.quarrelsCalmed += 1;
  return true;
}
