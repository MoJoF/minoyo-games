// Раздел компьютера «Финансы» (этап 12г, пользователь 2026-12-07): сегодня — доходы и расходы по статьям,
// прошлые дни — последние 7, всё время — деньги, покупатели, работа. Только просмотр.

import { LEDGER_CATEGORY } from '../game/economy/ledger.js';
import { formatMoney } from '../rendering/hud.js';
import { empty, render, section, stat, stats } from './kit.js';

/** «+$12» / «-$5»: знак видно и у доходов (дефис: в пиксельном шрифте нет знака «−»). */
function signedMoney(cents) {
  return cents > 0 ? `+${formatMoney(cents)}` : cents < 0 ? `-${formatMoney(-cents)}` : formatMoney(0);
}

export class FinancePanel {
  /** @param {HTMLElement} root  панель вкладки */
  constructor(root) {
    this.root = root;
    this.renderedKey = '';
  }

  update(game) {
    const key = JSON.stringify([
      game.balanceCents,
      [...game.ledger.today],
      game.ledger.unitsSoldToday,
      game.stats.servedToday,
      game.stats.thievesCaught,
      game.stats.coffeeSold,
      game.stats.goalsDone,
      game.stats.repaired,
      game.stats.unitsSpoiled,
      game.stats.history.length,
      game.day.day,
    ]);
    if (key === this.renderedKey) return;
    this.renderedKey = key;
    render(this.root, this.#html(game));
  }

  /** Статьи сегодняшнего дня; sign 1 — доходы, -1 — расходы. */
  #lines(ledger, sign) {
    const lines = Object.entries(LEDGER_CATEGORY)
      .map(([category, name]) => [name, ledger.today.get(category) ?? 0])
      .filter(([, cents]) => cents * sign > 0)
      .map(([name, cents]) => `<li><span>${name}</span><b>${signedMoney(cents)}</b></li>`);
    return lines.length ? `<ul class="ui-lines">${lines.join('')}</ul>` : empty('Пока ничего');
  }

  #html(game) {
    const { ledger, stats: all } = game;
    const today = ledger.dayStats();
    const tone = (cents) => (cents < 0 ? 'bad' : cents > 0 ? 'good' : '');
    const days = all.recentDays().map((d) => `<tr>
        <td>${d.day}</td><td>${formatMoney(d.revenueCents)}</td><td>${formatMoney(d.expensesCents)}</td>
        <td class="${tone(d.profitCents)}">${signedMoney(d.profitCents)}</td><td>${d.unitsSold}</td><td>${d.customers}</td><td>${d.reputation}</td>
      </tr>`).join('');
    return `<div class="ui-stack" data-pane="finance">
      ${section('Сегодня', 'sun', `
        ${stats(
          stat('Прибыль', signedMoney(today.profitCents), tone(today.profitCents)),
          stat('Продано', `${today.unitsSold} шт.`),
          stat('Покупателей', all.servedToday),
        )}
        <div class="ui-split">
          <div><h4>Доходы <b class="good">${formatMoney(today.incomeCents)}</b></h4>${this.#lines(ledger, 1)}</div>
          <div><h4>Расходы <b class="bad">${formatMoney(today.expensesCents)}</b></h4>${this.#lines(ledger, -1)}</div>
        </div>`)}
      ${section('Прошлые дни', 'clock', days
        ? `<table class="ui-table">
            <thead><tr><th>День</th><th>Выручка</th><th>Расходы</th><th>Прибыль</th><th>Продано</th><th>Людей</th><th>Репут.</th></tr></thead>
            <tbody>${days}</tbody>
          </table>`
        : empty('Ни один рабочий день ещё не закончен'))}
      ${section('За всё время', 'star', `
        <h4>Торговля</h4>
        ${stats(stat('Выручка', formatMoney(ledger.grossRevenueCents), 'gold'), stat('Продано', `${ledger.unitsSoldTotal} шт.`), stat('Чашек кофе', all.coffeeSold))}
        <h4>Магазин</h4>
        ${stats(stat('Рабочих дней', all.daysWorked), stat('Покупателей', all.customersServed), stat('Заданий', all.goalsDone))}
        <h4>Порядок</h4>
        ${stats(stat('Поймано воров', all.thievesCaught), stat('Починено', all.repaired), stat('Испортилось', `${all.unitsSpoiled} шт.`))}`)}
    </div>`;
  }
}
