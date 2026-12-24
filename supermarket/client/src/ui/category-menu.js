// Меню категорий слева от таблицы товаров: вкладки «Заказ», «Цены» и «Скидки».
// Кнопка — data-action="category", data-id — категория; панель сама запоминает выбранную.

import { CATEGORIES, PRODUCTS } from '../game/data/products.js';
import { escapeHtml } from './html.js';

/** Категории, в которых есть товары, в порядке CATEGORIES. */
export function orderCategories() {
  return Object.entries(CATEGORIES)
    .filter(([id]) => PRODUCTS.some((p) => p.category === id))
    .map(([id, category]) => ({ id, name: category.name }));
}

/** Меню слева, content — справа. */
export function categoryLayout(active, content) {
  const menu = orderCategories().map(({ id, name }) => {
    const on = id === active;
    return `<button type="button" class="order-category${on ? ' active' : ''}" data-action="category" data-id="${id}" aria-pressed="${on}">${escapeHtml(name)}</button>`;
  }).join('');
  return `
    <div class="order-layout">
      <nav class="order-categories" aria-label="Категории товаров">${menu}</nav>
      <div class="order-main">${content}</div>
    </div>`;
}
