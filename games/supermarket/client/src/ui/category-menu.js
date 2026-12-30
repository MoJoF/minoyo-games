// Меню категорий слева от списка товаров: разделы «Заказ», «Цены» и «Скидки».
// Кнопка — data-action="category", data-id — категория; панель сама запоминает выбранную.

import { CATEGORIES, PRODUCTS } from '../game/data/products.js';
import { escapeHtml } from './html.js';
import { goodsIcon } from './icons.js';

/** Категории, в которых есть товары, в порядке CATEGORIES. */
export function orderCategories() {
  return Object.entries(CATEGORIES)
    .filter(([id]) => PRODUCTS.some((p) => p.category === id))
    .map(([id, category]) => ({ id, name: category.name }));
}

/** Товар на картинке категории — первый в ней. */
const coverOf = (category) => PRODUCTS.find((p) => p.category === category).id;

/**
 * Меню слева, список справа, снизу — закреплённая строка действий.
 * @param {string} active
 * @param {{ name: string, categories?: string[], top?: string, list: string, foot?: string, badges?: Map<string, number> }} parts
 *   name — чей это список (прокрутка у каждой категории своя), categories — какие показать, иначе все,
 *   badges — метка у категории
 */
export function categoryLayout(active, { name, categories = null, top = '', list, foot = '', badges = new Map() }) {
  const menu = orderCategories().filter(({ id }) => !categories || categories.includes(id)).map((category) => {
    const on = category.id === active;
    const badge = badges.get(category.id);
    return `<button type="button" class="cat-item${on ? ' active' : ''}" data-action="category" data-id="${category.id}" aria-pressed="${on}">
      ${goodsIcon(coverOf(category.id))}<span>${escapeHtml(category.name)}</span>${badge ? `<i class="nav-badge">${badge}</i>` : ''}
    </button>`;
  }).join('');
  return `<div class="goods-layout">
    <nav class="cat-menu" data-pane="${name}-menu" aria-label="Категории товаров">${menu}</nav>
    <div class="goods-main">
      ${top ? `<div class="goods-top">${top}</div>` : ''}
      <div class="goods-list" data-pane="${name}-${active}">${list}</div>
    </div>
    ${foot ? `<footer class="goods-foot">${foot}</footer>` : ''}
  </div>`;
}
