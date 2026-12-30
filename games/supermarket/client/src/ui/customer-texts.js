// Что говорят покупатели: облачка над головой. Кто и когда говорит — в игре (customers.js, поле says).

import { getProduct } from '../game/data/products.js';

const lower = (name) => name[0].toLowerCase() + name.slice(1);

const SAYS = {
  hello: () => ['Здравствуйте!', 'Привет! Я снова тут', 'Добрый день!'],
  thanks: () => ['Спасибо!', 'Хороший магазин!', 'Зайду ещё!', 'До свидания!'],
  missing: (product) => [`А где ${lower(product.name)}?`, `Жаль, нет: ${lower(product.name)}`],
  peace: () => ['Ладно, простите', 'Всё хорошо', 'Давайте мириться'],
  late: () => ['Долго... Я пойду', 'Не дождаться'],
};

/** Реплики ссоры: спорят по очереди. */
const QUARREL = [['Тут моя очередь!', 'Не толкайтесь!'], ['Нет, моя!', 'Сами не толкайтесь!']];
const QUARREL_LINE_SECONDS = 1.6;

/** У каждого покупателя — свои слова. */
const own = (list, id) => list[(Number.parseInt(id.slice(-4), 10) || 0) % list.length];

/** Что сейчас говорит покупатель, или ''. time — секунды, для ссоры. */
export function customerText(game, customer, time) {
  const { quarrel } = game.customers;
  if (quarrel && (quarrel.a === customer.id || quarrel.b === customer.id)) {
    const turn = Math.floor(time / QUARREL_LINE_SECONDS);
    const side = quarrel.a === customer.id ? 0 : 1;
    return turn % 2 === side ? QUARREL[side][Math.floor(turn / 2) % 2] : '';
  }
  if (!customer.says) return '';
  const { what, productId } = customer.says;
  return own(SAYS[what](productId && getProduct(productId)), customer.id);
}
