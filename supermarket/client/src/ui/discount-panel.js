// Раздел компьютера «Скидки» (docs/04 §5; решение пользователя 2026-12-07: скидки назначаются через компьютер).
//
// Сверху — размер новой скидки, один на все кнопки «Назначить»; под ним — действующие скидки и товары категории
// с ценой, которая получится. Досрочно отменённую сегодня снова назначить нельзя.
// Правила — economy/discounts.js; здесь только интерфейс.

import { PRODUCTS } from '../game/data/products.js';
import { DISCOUNT_PERCENTS, discountedPrice } from '../game/economy/discounts.js';
import { formatMoney } from '../rendering/hud.js';
import { categoryLayout, orderCategories } from './category-menu.js';
import { escapeHtml, holdRenderWhilePressed, isEditing } from './html.js';
import { goodsIcon, icon } from './icons.js';
import { button, message, render } from './kit.js';
import { sendCommand } from '../net/command-bus.js';

export class DiscountPanel {
  /** @param {HTMLElement} root  панель вкладки */
  constructor(root) {
    this.root = root;
    this.game = null;
    this.category = orderCategories()[0]?.id ?? null;
    /** Размер новой скидки, %. */
    this.percent = DISCOUNT_PERCENTS[1];
    this.message = '';
    this.good = false;
    this.renderedKey = '';
    holdRenderWhilePressed(root);
    root.addEventListener('click', (event) => this.#onClick(event));
  }

  async #onClick(event) {
    const button = event.target.closest('button[data-action]');
    const game = this.game;
    if (!button || !game) return;
    const { action, id } = button.dataset;
    if (action === 'category') {
      this.category = id;
      this.renderedKey = '';
      return;
    }
    if (action === 'less' || action === 'more') {
      const next = DISCOUNT_PERCENTS.indexOf(this.percent) + (action === 'more' ? 1 : -1);
      this.percent = DISCOUNT_PERCENTS[next] ?? this.percent;
      this.renderedKey = '';
      return;
    }
    const name = PRODUCTS.find((p) => p.id === id)?.name ?? id;
    if (action === 'apply') {
      const { percent } = this;
      const result = await sendCommand(game, 'discount.apply', { productId: id, percent });
      this.good = result.ok;
      this.message = result.ok ? `${name}: скидка ${percent}% до конца дня` : `${name}: ${result.reason}`;
    } else if (action === 'cancel') {
      const result = await sendCommand(game, 'discount.cancel', { productId: id });
      this.good = result.ok;
      this.message = result.ok ? `${name}: скидка отменена до завтра` : `${name}: ${result.reason}`;
    }
    this.renderedKey = '';
  }

  update(game) {
    this.game = game;
    const d = game.discounts;
    const key = JSON.stringify([
      this.message,
      this.category,
      game.discountLimit,
      [...d.active],
      [...d.cancelledToday],
      this.percent,
      PRODUCTS.map((p) => game.market.retailPrice(p.id)),
    ]);
    if (key === this.renderedKey || isEditing(this.root)) return;
    this.renderedKey = key;
    render(this.root, this.#html(game));
  }

  #row(game, product) {
    const d = game.discounts;
    const { id } = product;
    const retail = game.market.retailPrice(id);
    const active = d.percentFor(id);
    const cut = active || this.percent;
    let note = '';
    let aside;
    if (active) {
      note = `<i class="mark good">Скидка ${active}%</i>`;
      aside = button('Отменить', { action: 'cancel', id }, { label: `Отменить скидку: ${product.name}` });
    } else if (d.cancelledToday.has(id)) {
      note = 'Снова можно завтра';
      aside = '';
    } else {
      aside = button('Назначить', { action: 'apply', id }, { label: `Назначить скидку: ${product.name}`, disabled: d.active.size >= game.discountLimit });
    }
    return `<div class="ui-row${active ? ' chosen' : ''}">
      ${goodsIcon(id)}
      <div class="ui-row-text"><span class="ui-row-title">${escapeHtml(product.name)}</span>${note ? `<span class="ui-dim">${note}</span>` : ''}</div>
      <div class="price-cut">${aside ? `<s>${formatMoney(retail)}</s><b>${formatMoney(discountedPrice(retail, cut))}</b>` : `<b>${formatMoney(retail)}</b>`}</div>
      <div class="ui-row-aside">${aside}</div>
    </div>`;
  }

  #html(game) {
    const d = game.discounts;
    const limit = game.discountLimit;
    const rows = (list) => list.map((p) => this.#row(game, p)).join('');
    const active = PRODUCTS.filter((p) => d.active.has(p.id));
    const at = DISCOUNT_PERCENTS.indexOf(this.percent);
    const free = limit - active.length;
    return categoryLayout(this.category, {
      name: 'discounts',
      badges: new Map(orderCategories().map(({ id }) => [id, active.filter((p) => p.category === id).length])),
      top: `<div class="ui-actions">
          <span>Размер скидки</span>
          <div class="stepper">
            ${button('-', { action: 'less' }, { label: 'Меньше', disabled: at <= 0 })}
            <b class="stepper-value">${this.percent}%</b>
            ${button('+', { action: 'more' }, { label: 'Больше', disabled: at >= DISCOUNT_PERCENTS.length - 1 })}
          </div>
          <span class="push ${free > 0 ? 'ui-dim' : 'bad'}">Назначено: ${active.length} из ${limit}</span>
        </div>`,
      list: `${active.length ? `<h4>${icon('percent')}Действуют до конца дня</h4>${rows(active)}<h4>${icon('tag')}Без скидки</h4>` : ''}
        ${rows(PRODUCTS.filter((p) => p.category === this.category && !d.active.has(p.id)))}`,
      foot: message(this.message, this.good),
    });
  }
}
