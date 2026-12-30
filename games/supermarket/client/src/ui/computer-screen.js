// Экран компьютера (docs/09 §8): полноэкранный, заменяет HUD, мир продолжает симуляцию,
// закрывается кнопкой X, B (○), Esc или Q. Разделы — слева, по группам (window.js); каждый — своя панель.
// Управление — как в настройках (пользователь 2026-12-07): стрелки / крестовина / стик — пункты,
// E / A (×) — нажать, LB / RB (L1 / R1) или Z / X — разделы.
// Разделы и X в выбор не входят; при открытии и смене раздела фокус — на первом пункте.

import { formatClock } from '../game/economy/day-cycle.js';
import { closeMenuPicker, ensureFocus, focusItemAt, focusedIndex, handleMenuInput } from './menu-navigation.js';
import { formatMoney } from '../rendering/hud.js';
import { DayPanel } from './day-panel.js';
import { OrderPanel } from './order-panel.js';
import { PricePanel } from './price-panel.js';
import { StaffPanel } from './staff-panel.js';
import { BuildPanel } from './build-panel.js';
import { DiscountPanel } from './discount-panel.js';
import { WarehousePanel } from './warehouse-panel.js';
import { FinancePanel } from './finance-panel.js';
import { DevelopmentPanel } from './development-panel.js';
import { StarsPanel } from './stars-panel.js';
import { RegularsPanel } from './regulars-panel.js';
import { tutorialStep } from './tutorial.js';
import { sendCommand } from '../net/command-bus.js';
import { escapeHtml } from './html.js';
import { icon } from './icons.js';
import { fitToCanvas, navIds, nextId, windowHead, windowNav } from './window.js';

const GROUPS = [
  { title: 'Магазин', items: [['day', 'Рабочий день', 'sun'], ['stars', 'Звёзды', 'star'], ['development', 'Развитие', 'rise'], ['finance', 'Финансы', 'coin']] },
  { title: 'Товары', items: [['order', 'Заказ', 'cart'], ['prices', 'Цены', 'tag'], ['discounts', 'Скидки', 'percent'], ['warehouse', 'Склад', 'box']] },
  { title: 'Зал и люди', items: [['build', 'Строительство', 'hammer'], ['staff', 'Персонал', 'people'], ['regulars', 'Покупатели', 'heart']] },
];

const PANELS = {
  day: DayPanel,
  stars: StarsPanel,
  development: DevelopmentPanel,
  finance: FinancePanel,
  order: OrderPanel,
  prices: PricePanel,
  discounts: DiscountPanel,
  warehouse: WarehousePanel,
  build: BuildPanel,
  staff: StaffPanel,
  regulars: RegularsPanel,
};

export class ComputerScreen {
  /**
   * @param {HTMLElement} root  #computer-screen
   * @param {HTMLCanvasElement} canvas  экран повторяет положение и размер холста
   * @param {{ tabHint?: () => string, fps?: () => number | null }} [options]  tabHint — чем листать разделы («LB / RB»),
   *   fps — счётчик кадров в шапке, null — не показывать
   */
  constructor(root, canvas, { tabHint = () => '', fps = () => null } = {}) {
    this.root = root;
    this.canvas = canvas;
    this.tabHint = tabHint;
    this.fps = fps;
    this.game = null;
    this.wasOpen = false;
    this.tab = 'day';
    root.innerHTML = `
      ${windowHead('', 'screen', { close: 'id="computer-close"', closeLabel: 'Закрыть компьютер' })}
      <p class="ui-message good" data-lesson hidden></p>
      <div class="win-main">
        ${windowNav(GROUPS, this.tab, { foot: '<span data-hint></span>' })}
        ${navIds(GROUPS).map((id) => `<div class="win-body" data-panel="${id}"${id === this.tab ? '' : ' hidden'}></div>`).join('')}
      </div>`;
    this.title = root.querySelector('.win-title > span');
    this.status = root.querySelector('.win-status');
    this.hint = root.querySelector('[data-hint]');
    /** Обучение: что здесь сделать и зачем. */
    this.lesson = root.querySelector('[data-lesson]');
    this.panels = [...root.querySelectorAll('[data-panel]')];
    /** Открытый раздел перерисовывается при изменении данных, остальные ждут. */
    this.tabPanels = Object.fromEntries(this.panels.map((el) => [el.dataset.panel, new PANELS[el.dataset.panel](el)]));
    this.tabs = [...root.querySelectorAll('[data-tab]')];
    root.addEventListener('click', (event) => {
      const el = event.target.closest('[data-tab], [data-goto]');
      if (el) this.#showTab(el.dataset.tab ?? el.dataset.goto);
    });
    root.querySelector('#computer-close').addEventListener('click', () => this.#close());
  }

  /** Закрыть компьютер: сразу на экране, в мультиплеере — и на сервере. */
  #close() {
    const game = this.game;
    if (!game) return;
    game.closeComputer();
    sendCommand(game, 'computer.close');
  }

  /** Соседний раздел по кругу (LB / RB, L1 / R1). */
  switchTab(dir) {
    this.#showTab(nextId(navIds(GROUPS), this.tab, dir));
  }

  /**
   * Ввод клавиатуры и геймпада на один шаг симуляции, пока компьютер открыт (main.js).
   * @param {{ nav:{x:number,y:number}, select:boolean, back:boolean, tab:number }} input
   */
  handleInput({ nav, select, back, tab }) {
    if (!this.game?.computerOpen) return;
    // Открытый выпадающий список закрывается первым (B — только он, не компьютер).
    if (back && closeMenuPicker()) return;
    if (back) {
      this.#close();
      return;
    }
    if (tab !== 0) {
      this.switchTab(tab);
      return;
    }
    handleMenuInput(this.root, { nav, select });
  }

  #showTab(name) {
    closeMenuPicker();
    this.tab = name;
    /** Фокус — на первый пункт нового раздела, когда он отрисуется. */
    this.focusFirst = true;
    for (const tab of this.tabs) {
      const active = tab.dataset.tab === name;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    }
    for (const panel of this.panels) panel.hidden = panel.dataset.panel !== name;
  }

  /** Шапка: магазин, день, время, открыт ли он, деньги — видны в любом разделе. */
  #updateHead(game) {
    const { day } = game;
    const key = JSON.stringify([game.shopName, day.day, formatClock(day.minutes), day.isOpen, game.balanceCents, this.tabHint(), this.fps()]);
    if (key === this.headKey) return;
    this.headKey = key;
    this.title.textContent = game.shopName || 'Мой магазин';
    const fps = this.fps();
    this.status.innerHTML = `${fps === null ? '' : `<span class="win-chip ui-dim">${fps} FPS</span>`}
      <span class="win-chip">День ${day.day}</span>
      <span class="win-chip">${icon('clock')}${formatClock(day.minutes)}</span>
      <span class="win-chip ${day.isOpen ? 'good' : 'bad'}">${day.isOpen ? 'Открыт' : 'Закрыт'}</span>
      <span class="win-chip gold">${icon('coin')}${escapeHtml(formatMoney(game.balanceCents))}</span>`;
    const hint = this.tabHint();
    this.hint.textContent = hint ? `${hint} — разделы` : '';
  }

  /** Обучение: полоса с пояснением; светится, что нажать, — раздел, а в нём кнопка. */
  #pointTutorial(game) {
    const step = tutorialStep(game);
    const help = step?.help ?? '';
    if (this.lesson.textContent !== help) this.lesson.textContent = help;
    this.lesson.hidden = !help;
    let wanted = null;
    if (step?.tab && step.tab !== this.tab) wanted = this.tabs.find((el) => el.dataset.tab === step.tab);
    else if (step?.tab) {
      const panel = this.tabPanels[this.tab].root;
      for (const selector of step.press) wanted ??= [...panel.querySelectorAll(selector)].find((el) => !el.disabled);
    }
    for (const el of this.root.querySelectorAll('.pointed')) if (el !== wanted) el.classList.remove('pointed');
    wanted?.classList.add('pointed');
  }

  /** Вызывается каждый кадр: показывает экран, пока компьютер открыт. */
  update(game) {
    this.game = game;
    const open = game.computerOpen;
    this.root.hidden = !open;
    if (!open) {
      if (this.wasOpen) closeMenuPicker();
      this.wasOpen = false;
      return;
    }
    fitToCanvas(this.root, this.canvas.getBoundingClientRect());
    if (!this.wasOpen) {
      this.wasOpen = true;
      this.tabPanels.day.reset();
      this.focusFirst = true;
    }
    this.#updateHead(game);

    // Панели перерисовываются при изменении данных — выбранный пункт остаётся (kit.js), пропал — ближайший по порядку.
    const focused = focusedIndex(this.root);
    this.tabPanels[this.tab].update(game);
    if (this.focusFirst) {
      this.focusFirst = false;
      ensureFocus(this.root);
    } else if (focused >= 0 && focusedIndex(this.root) === -1) {
      focusItemAt(this.root, focused);
    }
    this.#pointTutorial(game);
  }
}
