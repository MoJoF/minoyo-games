// Экран итогов дня и экран поражения. Итоги видны несколько секунд (game.daySummary.remaining) и закрываются
// сами; поражение — до выбора: новый магазин или главное меню. Гость может только выйти из комнаты.

import { DAY_SUMMARY_SECONDS } from '../game/economy/day-cycle.js';
import { formatMoney, signedMoney } from '../rendering/hud.js';
import { goalTitle } from './event-texts.js';
import { escapeHtml } from './html.js';
import { icon } from './icons.js';
import { bar, button, render, section, stat, stats } from './kit.js';
import { starsRow } from './stars-panel.js';
import { ensureFocus, handleMenuInput } from './menu-navigation.js';
import { fitToCanvas } from './window.js';

/** Что игрок сделал за день: поле счётчика, картинка, название. */
const WORK = [
  ['served', 'cart', 'Касса'],
  ['stocked', 'shelf', 'Полки'],
  ['cleaned', 'trash', 'Уборка'],
  ['caught', 'hand', 'Воры'],
  ['repaired', 'hammer', 'Ремонт'],
];

const line = (name, value, tone = '') => `<li><span>${escapeHtml(name)}</span><b class="${tone}">${value}</b></li>`;

/** Доходы, расходы по статьям и прибыль. */
function moneyCard(day) {
  const other = day.incomeCents - day.revenueCents;
  const lines = [
    line('Выручка', signedMoney(day.revenueCents), 'good'),
    ...(other > 0 ? [line('Другие доходы', signedMoney(other), 'good')] : []),
    ...day.expenses.map((e) => line(e.label, signedMoney(-e.cents), 'bad')),
  ];
  const tone = day.profitCents < 0 ? 'bad' : 'good';
  return section('Деньги', 'coin', `
    <div class="day-profit"><span>Прибыль</span><b class="${tone}">${signedMoney(day.profitCents)}</b></div>
    <ul class="ui-lines">${lines.join('')}</ul>`);
}

function goalCard(goal, done) {
  return section('Задание дня', 'flag', `<p>${escapeHtml(goalTitle(goal))}</p>`, {
    aside: done ? `<b class="good">${icon('check')} Готово</b>` : '<b class="ui-dim">Не выполнено</b>',
  });
}

function reputationCard({ from, to }) {
  const delta = to - from;
  return section('Репутация', 'star', `<div class="ui-meter">${bar(to / 100, 'gold')}<b>${to} из 100</b></div>`, {
    aside: delta === 0 ? '<span class="ui-dim">Без изменений</span>' : `<b class="${delta > 0 ? 'good' : 'bad'}">${delta > 0 ? '+' : ''}${delta}</b>`,
  });
}

/** Кто что сделал — в совместной игре. */
function teamCard(players) {
  const rows = players.map((player) => {
    const done = WORK.filter(([key]) => player[key] > 0)
      .map(([key, iconName, name]) => `<span title="${name}" aria-label="${name}: ${player[key]}">${icon(iconName)}${player[key]}</span>`);
    return `<li><span>${escapeHtml(player.nickname)}</span><span class="day-work">${done.join('') || '<span class="ui-dim">Отдыхает</span>'}</span></li>`;
  });
  return section('Команда', 'people', `<ul class="ui-lines">${rows.join('')}</ul>`);
}

const head = (title, iconName, tone, aside = '') => `<header class="win-head">
    <span class="win-title ${tone}">${icon(iconName)}<span>${title}</span></span>${aside}
  </header>`;

export class DayScreen {
  /**
   * @param {HTMLElement} root  #day-screen
   * @param {{ game: import('../game/game.js').Game, isGuest: () => boolean, onNew: () => void, onExit: () => void }} options
   */
  constructor(root, { game, isGuest, onNew, onExit }) {
    this.root = root;
    this.game = game;
    this.isGuest = isGuest;
    this.renderedKey = '';
    root.addEventListener('click', (event) => {
      const action = event.target.closest('[data-day]')?.dataset.day;
      if (action === 'new') onNew();
      if (action === 'exit') onExit();
    });
  }

  /** Ждёт выбора игрока: клавиши и геймпад выбирают пункт. */
  get choosing() {
    return Boolean(this.game.defeat);
  }

  handleInput(input) {
    if (!this.root.hidden) handleMenuInput(this.root, input);
  }

  /** Каждый кадр. covered — поверх открыто меню паузы или главное меню. */
  update(rect, covered) {
    const { daySummary, defeat } = this.game;
    this.root.hidden = covered || !(daySummary || defeat);
    if (this.root.hidden) {
      this.renderedKey = '';
      return;
    }
    fitToCanvas(this.root, rect);
    const html = defeat ? this.#defeatHtml(defeat) : this.#summaryHtml(daySummary);
    if (html !== this.renderedKey) {
      this.renderedKey = html;
      render(this.root, html);
      if (defeat) ensureFocus(this.root);
    }
    // Полоса до нового дня движется без перерисовки.
    if (!defeat) this.root.querySelector('.day-left > span').style.width = `${Math.max(0, Math.min(1, daySummary.remaining / DAY_SUMMARY_SECONDS)) * 100}%`;
  }

  #summaryHtml(summary) {
    const { events, stats: all } = this.game;
    // Команда из восьми человек занимает почти всю колонку: продажи тогда слева, под деньгами.
    const team = summary.players?.length > 0;
    const sales = section('Продажи', 'cart', stats(stat('Продано', `${summary.stats.unitsSold} шт.`), stat('Покупателей', all.servedToday)));
    return `<div class="win floating fit">
      ${head(`День ${summary.day} закончен`, 'sun', '', '<span class="day-next">Новый день <span class="ui-bar day-left"><span></span></span></span>')}
      <div class="win-body"><div class="ui-cols" data-pane="day-summary">
        <div class="ui-col">${moneyCard(summary.stats)}${team ? sales : ''}</div>
        <div class="ui-col">
          ${team ? '' : sales}
          ${summary.star ? section('Новая звезда!', 'star', starsRow(summary.star), { className: 'star-won' }) : ''}
          ${goalCard(events.goal, summary.goalDone)}
          ${summary.reputation ? reputationCard(summary.reputation) : ''}
          ${team ? teamCard(summary.players) : ''}
        </div>
      </div></div>
    </div>`;
  }

  #defeatHtml(defeat) {
    const { ledger, stats: all } = this.game;
    return `<div class="win floating fit">
      ${head('Магазин закрылся', 'warn', 'bad')}
      <div class="win-body"><div class="ui-cols" data-pane="defeat">
        <div class="ui-col">${moneyCard(defeat.stats)}</div>
        <div class="ui-col">
          ${section('Что случилось', 'coin', `<p>${escapeHtml(defeat.reason)}</p>${stats(stat('Нужно было', formatMoney(this.game.rentCents)), stat('Осталось', formatMoney(this.game.balanceCents), 'bad'))}`)}
          ${section('За всё время', 'star', stats(stat('Дней', defeat.day), stat('Покупателей', all.customersServed), stat('Выручка', formatMoney(ledger.grossRevenueCents), 'gold')))}
          ${this.isGuest()
            ? button('Выйти из комнаты', { day: 'exit' }, { kind: 'primary big', iconName: 'exit' })
            : `${button('Начать новый магазин', { day: 'new' }, { kind: 'primary big', iconName: 'play' })}
               ${button('В главное меню', { day: 'exit' }, { iconName: 'exit' })}`}
        </div>
      </div></div>
    </div>`;
  }
}
