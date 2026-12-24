// Раздел «Достижения» в меню паузы (docs/12 §5–6; список утверждён пользователем 2026-12-07).
//
//   Слева — «Незавершённые» и «Полученные» и общий процент (по карточкам, каждая ступень — отдельная карточка),
//   справа — карточки по темам: иконка, название, описание, шкала прогресса без чисел.
//   Полученные — яркая иконка и цветная рамка. Редкости нет.
//   Управление как в настройках: пункты — стрелки / крестовина, разделы — LB / RB, назад — B / Esc / X.
// ВРЕМЕННО: иконка — простой пиксельный кубок одного вида (текстур достижений нет).

import { CARDS, cardProgress } from '../game/achievements/achievements.js';
import { escapeHtml as escape } from './html.js';
import { icon } from './icons.js';
import { bar, empty, render } from './kit.js';
import { ensureFocus } from './menu-navigation.js';
import { navIds, nextId, windowHead, windowNav } from './window.js';

const GROUPS = [{ title: 'Показать', items: [['open', 'Ещё не получены', 'flag'], ['earned', 'Полученные', 'trophy']] }];

/** Темы карточек. */
const THEMES = [
  ['Торговля', 'coin', ['first-day', 'revenue', 'day-profit', 'units', 'customers', 'assortment', 'discounts', 'coffee', 'baked', 'cafe']],
  ['Магазин', 'rise', ['stars', 'days', 'level', 'max-level', 'reputation', 'goals', 'upgrades', 'expansions']],
  ['Покупатели', 'heart', ['friends', 'peace']],
  ['Команда и порядок', 'people', ['hired', 'full-staff', 'thieves', 'clean', 'boxes', 'repairs']],
];

/** Пиксельный кубок 8×8 (SVG без сглаживания). */
function trophy(earned) {
  const gold = earned ? '#f5d76e' : '#5b6b70';
  const dark = earned ? '#b8902e' : '#3b464d';
  return `<svg class="ach-icon" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="1" y="0" width="6" height="1" fill="${gold}"/>
    <rect x="0" y="1" width="1" height="2" fill="${dark}"/><rect x="7" y="1" width="1" height="2" fill="${dark}"/>
    <rect x="1" y="1" width="6" height="3" fill="${gold}"/>
    <rect x="2" y="4" width="4" height="1" fill="${dark}"/>
    <rect x="3" y="5" width="2" height="1" fill="${gold}"/>
    <rect x="2" y="6" width="4" height="2" fill="${dark}"/>
  </svg>`;
}

export class AchievementsScreen {
  /**
   * @param {HTMLElement} root  #achievements-screen
   * @param {{ game: import('../game/game.js').Game, onBack?: () => void }} options
   */
  constructor(root, { game, onBack = () => {} }) {
    this.root = root;
    this.game = game;
    this.onBack = onBack;
    this.tab = 'earned';
    this.renderedKey = '';
    root.addEventListener('click', (event) => {
      if (event.target.closest('[data-key="close"]')) this.onBack();
      const tab = event.target.closest('[data-tab]')?.dataset.tab;
      if (tab) this.#setTab(tab);
    });
  }

  get visible() {
    return !this.root.hidden;
  }

  show() {
    // Есть полученные — сначала они; иначе сразу остальные.
    this.tab = this.game.achievements.earned.size > 0 ? 'earned' : 'open';
    this.root.hidden = false;
    this.renderedKey = '';
    this.update(true);
  }

  hide() {
    this.root.hidden = true;
  }

  back() {
    this.onBack();
  }

  /** Соседний раздел (LB / RB). */
  switchTab(dir) {
    this.#setTab(nextId(navIds(GROUPS), this.tab, dir));
  }

  #setTab(id) {
    this.tab = id;
    this.renderedKey = '';
    this.update(true);
  }

  /** Каждый кадр, пока раздел открыт: перерисовка при новых карточках или изменении прогресса. */
  update(focusFirst = false) {
    if (!this.visible) return;
    const game = this.game;
    const earned = game.achievements.earned;
    const cards = CARDS.filter((card) => earned.has(card.id) === (this.tab === 'earned'));
    // Прогресс — с шагом в 1%: чаще перерисовывать незачем.
    const key = JSON.stringify([this.tab, earned.size, cards.map((card) => Math.floor(cardProgress(card, game) * 100))]);
    if (key === this.renderedKey) return;
    this.renderedKey = key;
    if (!render(this.root, this.#html(cards)) || focusFirst) ensureFocus(this.root);
  }

  #card(card) {
    const done = this.game.achievements.earned.has(card.id);
    // Карточка — кнопка без действия: на неё можно перейти стрелками / крестовиной, список прокручивается.
    return `<button type="button" class="ach-card${done ? ' earned' : ''}" data-card="${card.id}">
      ${trophy(done)}
      <span class="ach-text">
        <span>${escape(card.name)}</span>
        <span class="ui-dim">${escape(card.description)}</span>
        ${done ? '' : bar(cardProgress(card, this.game))}
      </span>
    </button>`;
  }

  #html(cards) {
    const { earned, percent } = this.game.achievements;
    const list = THEMES.map(([title, iconName, ids]) => {
      const own = cards.filter((card) => ids.includes(card.achievement.id));
      return own.length ? `<h4>${icon(iconName)}${title}</h4><div class="ui-grid">${own.map((card) => this.#card(card)).join('')}</div>` : '';
    }).join('');
    return `
      <div class="win floating">
        ${windowHead('Достижения', 'trophy')}
        <div class="win-main">
          ${windowNav(GROUPS, this.tab, {
            badges: { earned: earned.size, open: CARDS.length - earned.size },
            foot: `<span>Собрано ${percent}%</span>${bar(percent / 100, 'gold')}`,
          })}
          <div class="win-body"><div class="ui-stack" data-pane="ach-${this.tab}">
            ${list || empty(this.tab === 'earned' ? 'Пока ни одного — всё впереди' : 'Всё собрано!')}
          </div></div>
        </div>
      </div>`;
  }
}
