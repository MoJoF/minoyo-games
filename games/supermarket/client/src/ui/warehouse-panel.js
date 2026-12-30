// Раздел компьютера «Склад» (этап 12г, пользователь 2026-12-07: сводка по товарам).
// Сверху — место на складе и коробки, ниже — товары по категориям: сколько коробок и штук. Только просмотр.

import { CATEGORIES, PRODUCTS } from '../game/data/products.js';
import { warehouseSummary } from '../game/items/stock-summary.js';
import { goodsIcon } from './icons.js';
import { bar, button, empty, render, row, section, stat, stats } from './kit.js';

export class WarehousePanel {
  /** @param {HTMLElement} root  панель вкладки */
  constructor(root) {
    this.root = root;
    this.renderedKey = '';
  }

  update(game) {
    const s = warehouseSummary(game);
    const key = JSON.stringify([[...s.products], s.cells, s.freeCells, s.emptyBoxes, s.outsideBoxes, s.outsideUnits]);
    if (key === this.renderedKey) return;
    this.renderedKey = key;
    render(this.root, this.#html(s));
  }

  #html(s) {
    const used = s.cells - s.freeCells;
    const groups = Object.entries(CATEGORIES).map(([category, { name }]) => {
      const list = PRODUCTS.filter((p) => p.category === category && s.products.has(p.id));
      if (list.length === 0) return '';
      return `<h4>${name}</h4><div class="ui-grid">${list.map((p) => {
        const { boxes, units } = s.products.get(p.id);
        return row({ pic: goodsIcon(p.id), title: p.name, note: `Коробок: ${boxes}`, aside: `<b>${units} шт.</b>` });
      }).join('')}</div>`;
    }).join('');
    const boxes = [...s.products.values()].reduce((sum, e) => sum + e.boxes, 0);
    const place = s.cells === 0
      ? `${empty('На складе ещё нет стеллажей')}${button('Купить стеллаж', { goto: 'build' }, { iconName: 'hammer' })}`
      : `<div class="ui-meter"><span>Занято</span>${bar(used / s.cells, used === s.cells ? 'bad' : '')}<b>${used} из ${s.cells}</b></div>`;
    return `<div class="ui-stack" data-pane="warehouse">
      ${section('Место на складе', 'shelf', `${place}
        ${stats(stat('Коробок с товаром', boxes), stat('Пустых коробок', s.emptyBoxes), stat('Ещё не занесено', s.outsideBoxes, s.outsideBoxes ? 'gold' : ''))}`)}
      ${section('Товары на складе', 'box', groups || `${empty('Пока пусто')}${button('Заказать товар', { goto: 'order' }, { iconName: 'cart' })}`)}
    </div>`;
  }
}
