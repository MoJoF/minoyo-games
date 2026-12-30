// Раздел компьютера «Цены» (docs/04 §4): розничная цена каждого товара в $, наценка в процентах,
// массовая установка процентом от закупочной для отмеченных товаров (пользователь 2026-12-07).
// Цена выше 200% закупочной допустима, но такой товар не покупают — это видно в строке.
// Скидки — во вкладке «Скидки» (пользователь 2026-12-07), здесь их нет.

import { PRODUCTS } from '../game/data/products.js';
import { markupPercent, parseDollars, parsePercent } from '../game/economy/pricing.js';
import { formatMoney } from '../rendering/hud.js';
import { categoryLayout, orderCategories } from './category-menu.js';
import { escapeHtml, holdRenderWhilePressed, isEditing } from './html.js';
import { goodsIcon } from './icons.js';
import { button, message, render } from './kit.js';
import { sendCommand } from '../net/command-bus.js';

/** Процент массовой установки, который предлагается по умолчанию (пример из docs/04 §4). */
const DEFAULT_BULK_PERCENT = 195;

export class PricePanel {
  /** @param {HTMLElement} root  панель вкладки */
  constructor(root) {
    this.root = root;
    this.game = null;
    this.category = orderCategories()[0]?.id ?? null;
    /** Отмеченные товары для массовой установки. */
    this.selected = new Set();
    this.bulkPercent = String(DEFAULT_BULK_PERCENT);
    this.message = '';
    this.good = false;
    this.renderedKey = '';
    holdRenderWhilePressed(root);
    root.addEventListener('click', (event) => this.#onClick(event));
    root.addEventListener('change', (event) => this.#onChange(event));
  }

  #onClick(event) {
    const button = event.target.closest('button[data-action]');
    const game = this.game;
    if (!button || !game) return;
    const action = button.dataset.action;
    if (action === 'category') this.category = button.dataset.id;
    if (action === 'select-all') PRODUCTS.forEach((p) => this.selected.add(p.id));
    if (action === 'select-category') PRODUCTS.filter((p) => p.category === this.category).forEach((p) => this.selected.add(p.id));
    if (action === 'select-none') this.selected.clear();
    if (action === 'bulk') {
      this.good = false;
      const percent = parsePercent(this.bulkPercent);
      if (percent === null) this.message = 'Неверный процент';
      else if (this.selected.size === 0) this.message = 'Отметьте товары';
      else {
        const count = this.selected.size;
        sendCommand(game, 'price.percent', { productIds: [...this.selected], percent }).then((result) => {
          this.good = result.ok;
          this.message = result.ok ? `Цены обновлены: ${count}` : result.reason;
          this.renderedKey = '';
        });
      }
    } else {
      this.message = '';
    }
    this.renderedKey = '';
  }

  #onChange(event) {
    const target = event.target;
    const game = this.game;
    if (!game) return;
    const { action, id } = target.dataset;
    if (action === 'pick') {
      if (target.checked) this.selected.add(id);
      else this.selected.delete(id);
      this.renderedKey = '';
      return;
    }
    if (action === 'percent') {
      this.bulkPercent = target.value;
      return;
    }
    if (action !== 'retail') return;
    const cents = parseDollars(target.value);
    this.good = false;
    if (cents === null) {
      this.message = 'Неверная цена: например, 1.50';
      target.value = (game.market.retailPrice(id) / 100).toFixed(2);
    } else {
      sendCommand(game, 'price.set', { productId: id, cents }).then((result) => {
        if (!result.ok) this.message = result.reason;
        this.renderedKey = '';
      });
      this.message = '';
      target.value = (cents / 100).toFixed(2);
    }
    // Поле ещё в фокусе — обновить наценку и пометку строки на месте.
    const cells = this.root.querySelector(`[data-dyn="${id}"]`);
    if (cells) cells.innerHTML = this.#status(game, id);
    this.root.querySelector('[data-answer]').innerHTML = message(this.message, this.good);
  }

  #status(game, productId) {
    const markup = markupPercent(game.market.retailPrice(productId), game.market.purchasePrice(productId));
    const blocked = !game.market.isRetailAllowed(productId);
    if (markup < 100) return '<i class="mark warn">Дешевле закупки</i>';
    return blocked ? '<i class="mark warn">Дорого, не купят</i>' : `наценка ${markup - 100}%`;
  }

  update(game) {
    this.game = game;
    const m = game.market;
    const key = JSON.stringify([this.message, this.category, [...this.selected], PRODUCTS.map((p) => [m.purchasePrice(p.id), m.retailPrice(p.id), m.soldToday(p.id)])]);
    if (key === this.renderedKey || isEditing(this.root)) return;
    this.renderedKey = key;
    render(this.root, this.#html(game));
  }

  #row(game, product) {
    const m = game.market;
    const { id } = product;
    const name = escapeHtml(product.name);
    const sold = m.soldToday(id);
    return `<div class="ui-row${this.selected.has(id) ? ' chosen' : ''}">
      <label class="pick"><input type="checkbox" data-action="pick" data-id="${id}" ${this.selected.has(id) ? 'checked' : ''} aria-label="Отметить: ${name}">${goodsIcon(id)}</label>
      <div class="ui-row-text"><span class="ui-row-title">${name}</span><span class="ui-dim" data-dyn="${id}">${this.#status(game, id)}</span></div>
      <div class="price"><b>${sold}</b><span class="ui-dim">продано</span></div>
      <div class="price"><b>${formatMoney(m.purchasePrice(id))}</b><span class="ui-dim">закупка</span></div>
      <label class="price-input">$<input type="text" inputmode="decimal" data-action="retail" data-id="${id}" value="${(m.retailPrice(id) / 100).toFixed(2)}" aria-label="Цена: ${name}"></label>
    </div>`;
  }

  #html(game) {
    const count = this.selected.size;
    return categoryLayout(this.category, {
      name: 'prices',
      badges: new Map(orderCategories().map(({ id }) => [id, PRODUCTS.filter((p) => p.category === id && this.selected.has(p.id)).length])),
      top: `<div class="ui-actions"><span class="ui-dim">Отметить:</span>
          ${button('Категорию', { action: 'select-category' }, { iconName: 'check' })}
          ${button('Все товары', { action: 'select-all' }, { iconName: 'check' })}
          ${count ? button('Снять', { action: 'select-none' }) : ''}
        </div>`,
      list: PRODUCTS.filter((p) => p.category === this.category).map((p) => this.#row(game, p)).join(''),
      foot: `<div data-answer>${message(this.message, this.good)}</div>
        <div class="foot-line">
          <div class="cart-sum"><b>Отмечено: ${count}</b><span class="ui-dim">Цена от закупочной</span></div>
          <label class="price-input"><input type="text" inputmode="decimal" data-action="percent" value="${escapeHtml(this.bulkPercent)}" aria-label="Процент от закупочной">%</label>
          ${button('Применить', { action: 'bulk' }, { kind: 'primary', disabled: count === 0 })}
        </div>`,
    });
  }
}
