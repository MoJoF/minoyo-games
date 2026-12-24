// Раздел компьютера «Заказ» (docs/07 §8): корзина из нескольких товаров, одна кнопка «Оформить заказ»
// (пользователь 2026-12-07). Коробки (32 шт.) сразу появляются на улице, деньги списываются сразу.
// Слева — категории (НГ-4а 2026-12-08, category-menu.js), справа — товары выбранной: что уже есть, цена коробки,
// «− число +». Внизу всегда на виду корзина, общая для всех категорий.
// Товар, на который жалуются покупатели, выделен (пользователь 2026-12-08): если не выставить его до закрытия,
// в конце дня упадёт репутация.

import { CATEGORIES, PRODUCTS, SUPPLIED_CATEGORIES, getProduct, isBaked } from '../game/data/products.js';
import { EQUIPMENT_NAMES } from '../game/building/build-mode.js';
import { EMPTY_BOX_COST_CENTS, MAX_ORDER_BOXES, orderCostCents, orderUnitCents } from '../game/economy/orders.js';
import { BOX_CAPACITY } from '../game/items/stock.js';
import { stockSummary } from '../game/items/stock-summary.js';
import { formatMoney } from '../rendering/hud.js';
import { TEXT } from '../texts.js';
import { categoryLayout, orderCategories } from './category-menu.js';
import { escapeHtml, holdRenderWhilePressed, isEditing } from './html.js';
import { goodsIcon, icon } from './icons.js';
import { button, message, render } from './kit.js';
import { sendCommand } from '../net/command-bus.js';

/** «1 коробка», «2 коробки», «5 коробок». */
function boxesText(n) {
  const tens = n % 100;
  const one = n % 10;
  if (tens >= 11 && tens <= 14) return `${n} коробок`;
  if (one === 1) return `${n} коробка`;
  return one >= 2 && one <= 4 ? `${n} коробки` : `${n} коробок`;
}

/** Прошлый заказ помнит браузер: «Повторить прошлый заказ». */
const LAST_ORDER_KEY = 'supermarket.lastOrder';

function readLastOrder() {
  try {
    const lines = JSON.parse(window.localStorage.getItem(LAST_ORDER_KEY) ?? '[]');
    return lines.filter((l) => getProduct(l.productId) && Number.isInteger(l.boxes) && l.boxes > 0);
  } catch {
    return [];
  }
}

function writeLastOrder(lines) {
  try {
    window.localStorage.setItem(LAST_ORDER_KEY, JSON.stringify(lines));
  } catch {
    // Хранилище недоступно: заказ помнится, пока открыта страница.
  }
}

/**
 * Сколько коробок заказать, чтобы заполнить полки: место на полках каждого товара минус то, что уже лежит
 * в коробках. Товар, на который жалуются, — хотя бы одна коробка. Выпечку не заказывают — её пекут.
 * @returns {Map<string, number>} товар → коробок
 */
export function boxesToRefill(game, stock = stockSummary(game)) {
  const room = new Map();
  for (const object of game.hall.objects) {
    for (const slot of object.slots ?? []) {
      const productId = slot.count > 0 ? slot.productId : slot.assignedProductId;
      if (productId && !isBaked(productId)) room.set(productId, (room.get(productId) ?? 0) + game.slotCapacity - slot.count);
    }
  }
  const result = new Map();
  for (const [productId, units] of room) {
    const have = stock.get(productId);
    const boxes = Math.ceil((units - (have ? have.warehouse + have.elsewhere : 0)) / BOX_CAPACITY);
    if (boxes > 0) result.set(productId, Math.min(MAX_ORDER_BOXES, boxes));
  }
  for (const productId of game.rep.missing) {
    if (isBaked(productId)) continue;
    const have = stock.get(productId);
    if (!result.has(productId) && !(have && have.hall + have.warehouse + have.elsewhere > 0)) result.set(productId, 1);
  }
  return result;
}

/** Сколько товара уже есть, шт. */
function haveHtml(stock, productId) {
  const have = stock.get(productId) ?? { hall: 0, warehouse: 0, elsewhere: 0 };
  // Коробки на улице и в руках ещё нужно занести: для владельца это тоже «в коробках».
  const boxed = have.warehouse + have.elsewhere;
  return `<span class="${have.hall ? '' : 'none'}">${icon('shelf')}${have.hall}</span><span class="${boxed ? '' : 'none'}">${icon('box')}${boxed}</span>`;
}

export class OrderPanel {
  /** @param {HTMLElement} root  панель вкладки */
  constructor(root) {
    this.root = root;
    this.game = null;
    /** @type {Map<string, number>} товар → коробок в корзине */
    this.cart = new Map();
    /** Выбранная категория (НГ-4а): по умолчанию первая. */
    this.category = orderCategories()[0]?.id ?? null;
    /** @type {{ productId: string, boxes: number }[]} */
    this.lastOrder = readLastOrder();
    this.message = '';
    this.good = false;
    this.renderedKey = '';
    holdRenderWhilePressed(root);
    root.addEventListener('click', (event) => this.#onClick(event));
    root.addEventListener('input', (event) => this.#onInput(event));
    root.addEventListener('change', () => { this.renderedKey = ''; });
  }

  #setBoxes(productId, boxes) {
    const n = Math.max(0, Math.min(MAX_ORDER_BOXES, Math.floor(boxes) || 0));
    if (n === 0) this.cart.delete(productId);
    else this.cart.set(productId, n);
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
    if (action === 'more') this.#setBoxes(id, (this.cart.get(id) ?? 0) + 1);
    if (action === 'less') this.#setBoxes(id, (this.cart.get(id) ?? 0) - 1);
    if (action === 'clear') this.cart.clear();
    if (action === 'repeat') this.cart = new Map(this.lastOrder.map((l) => [l.productId, l.boxes]));
    let refillMessage = '';
    if (action === 'refill') {
      const refill = boxesToRefill(game);
      for (const [productId, boxes] of refill) this.#setBoxes(productId, Math.max(boxes, this.cart.get(productId) ?? 0));
      if (refill.size === 0) refillMessage = 'Полкам всего хватает';
    }
    if (action === 'checkout') {
      const lines = [...this.cart].map(([productId, boxes]) => ({ productId, boxes }));
      const result = await sendCommand(game, 'order.place', { lines });
      this.good = result.ok;
      if (result.ok) {
        this.cart.clear();
        this.lastOrder = lines;
        writeLastOrder(lines);
        this.message = `Заказано ${boxesText(result.boxes)} на ${formatMoney(result.costCents)}. Коробки на улице у входа`;
      } else {
        this.message = result.reason;
      }
    } else if (action === 'empty-box') {
      const result = await sendCommand(game, 'box.buy');
      this.good = result.ok;
      this.message = result.ok ? TEXT.emptyBox.bought : result.reason;
    } else {
      this.message = refillMessage;
      this.good = true;
    }
    this.renderedKey = '';
  }

  /** Число в поле меняется — сумма строки и итог обновляются сразу, без перерисовки поля. */
  #onInput(event) {
    const input = event.target.closest('input[data-action="boxes"]');
    if (!input || !this.game) return;
    this.#setBoxes(input.dataset.id, Number(input.value));
    this.root.querySelector('.goods-foot').innerHTML = this.#footer(this.game);
  }

  #totals(game) {
    let boxes = 0;
    let cost = 0;
    for (const [productId, n] of this.cart) {
      boxes += n;
      cost += orderCostCents(game, productId, n);
    }
    return { boxes, cost };
  }

  #footer(game) {
    const { boxes, cost } = this.#totals(game);
    const poor = game.balanceCents < cost;
    const list = [...this.cart].map(([productId, n]) => `${getProduct(productId).name} ×${n}`).join(', ');
    return `
      ${message(this.message, this.good)}
      <div class="foot-line">
        <div class="cart-sum">${icon('cart')}<b>${boxes ? boxesText(boxes) : 'Корзина пуста'}</b>${boxes ? `<b class="${poor ? 'bad' : 'gold'}">${formatMoney(cost)}</b>` : ''}
          <span class="ui-dim">${poor ? 'Не хватает денег' : escapeHtml(list)}</span></div>
        ${boxes ? button('', { action: 'clear' }, { iconName: 'trash', label: 'Очистить корзину' }) : ''}
        ${button('Оформить заказ', { action: 'checkout' }, { kind: 'primary', disabled: boxes === 0 || poor })}
      </div>`;
  }

  /** Перерисовка только при изменении данных; пока вводится число — не перерисовывать. */
  update(game) {
    this.game = game;
    const stock = stockSummary(game);
    const key = JSON.stringify([this.category, this.message, game.balanceCents, [...this.cart], [...game.rep.missing], PRODUCTS.map((p) => [orderUnitCents(game, p.id), game.market.asked(p.id)]), [...stock], game.hall.objects.length]);
    if (key === this.renderedKey) return;
    if (isEditing(this.root)) {
      // Пока вводится число, панель не перерисовывается — наличие обновить на месте.
      for (const cell of this.root.querySelectorAll('[data-have]')) cell.innerHTML = haveHtml(stock, cell.dataset.have);
      return;
    }
    this.renderedKey = key;
    render(this.root, this.#html(game, stock));
  }

  #row(game, stock, product) {
    const { id } = product;
    const name = escapeHtml(product.name);
    const boxes = this.cart.get(id) ?? 0;
    const asked = game.market.asked(id);
    const mark = game.rep.missing.has(id)
      ? '<i class="mark warn">Просят</i>'
      : asked > 0 ? '<i class="mark">Спрашивают</i>' : '';
    // Число — только для мыши и клавиатуры: геймпаду хватает «−» и «+».
    return `<div class="ui-row${boxes ? ' chosen' : ''}">
      ${goodsIcon(id)}
      <div class="ui-row-text"><span class="ui-row-title">${name}${mark}</span><span class="have" data-have="${id}">${haveHtml(stock, id)}</span></div>
      <div class="price"><b>${formatMoney(orderUnitCents(game, id) * BOX_CAPACITY)}</b><span class="ui-dim">коробка</span></div>
      <div class="stepper">
        ${button('-', { action: 'less', id }, { label: `Меньше: ${product.name}`, disabled: boxes === 0 })}
        <input type="number" data-nav-skip data-action="boxes" data-id="${id}" min="0" max="${MAX_ORDER_BOXES}" value="${boxes}" aria-label="Коробок: ${name}">
        ${button('+', { action: 'more', id }, { label: `Больше: ${product.name}`, disabled: boxes >= MAX_ORDER_BOXES })}
      </div>
    </div>`;
  }

  #html(game, stock) {
    // Где это продавать; если такого оборудования в зале нет — что купить.
    const { equipment } = CATEGORIES[this.category];
    const placed = game.hall.objects.some((o) => equipment.includes(o.type));
    const place = placed
      ? ''
      : `<p class="ui-note warn">${icon('hammer')}<span>Сначала поставьте в зал: ${escapeHtml(equipment.map((id) => EQUIPMENT_NAMES[id]).join(' или '))}</span>${button('Купить', { goto: 'build' }, { kind: 'small' })}</p>`;
    const sale = game.events.is('sale') && game.events.today.category === this.category ? `<p class="ui-note good">${icon('percent')}<span>Сегодня дешевле</span></p>` : '';
    const missing = new Map();
    for (const id of game.rep.missing) missing.set(getProduct(id).category, (missing.get(getProduct(id).category) ?? 0) + 1);
    const badges = new Map(orderCategories().map(({ id }) => [id, missing.has(id) ? '!' : [...this.cart.keys()].filter((p) => getProduct(p).category === id).length]));
    return categoryLayout(this.category, {
      name: 'order',
      categories: SUPPLIED_CATEGORIES,
      badges,
      top: `<div class="ui-actions">
          ${button('Чего не хватает', { action: 'refill' }, { iconName: 'shelf' })}
          ${button('Прошлый заказ', { action: 'repeat' }, { iconName: 'refresh', disabled: this.lastOrder.length === 0 })}
          ${button(TEXT.emptyBox.buy(formatMoney(EMPTY_BOX_COST_CENTS)), { action: 'empty-box' }, { iconName: 'box', disabled: !game.ledger.canAfford(EMPTY_BOX_COST_CENTS) })}
        </div>${place}${sale}`,
      list: PRODUCTS.filter((p) => p.category === this.category).map((p) => this.#row(game, stock, p)).join(''),
      foot: this.#footer(game),
    });
  }
}
