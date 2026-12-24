// Раздел компьютера «Рабочий день»: открыть и закрыть магазин, задание и событие дня, что требует внимания.

import { eventTitle } from '../game/economy/events.js';
import { formatMoney } from '../rendering/hud.js';
import { sendCommand } from '../net/command-bus.js';
import { attentionList } from './attention.js';
import { goalProgress, goalTitle } from './event-texts.js';
import { holdRenderWhilePressed, isEditing } from './html.js';
import { icon } from './icons.js';
import { bar, button, empty, message, render, row, section, stat, stats } from './kit.js';

export class DayPanel {
  /** @param {HTMLElement} root  панель раздела */
  constructor(root) {
    this.root = root;
    this.game = null;
    this.message = '';
    this.good = false;
    this.renderedKey = '';
    holdRenderWhilePressed(root);
    root.addEventListener('click', (event) => this.#onClick(event.target.closest('button[data-action]')?.dataset.action));
  }

  async #onClick(action) {
    const game = this.game;
    if (!game || !action) return;
    const result = await sendCommand(game, action === 'deliver' ? 'event.deliver' : 'day.toggle');
    this.good = result.ok;
    this.message = !result.ok ? result.reason : action === 'deliver' ? `Заказ отдан: +${formatMoney(result.rewardCents)}` : '';
  }

  /** Компьютер открыли заново — прошлый ответ не нужен. */
  reset() {
    this.message = '';
  }

  update(game) {
    this.game = game;
    const html = this.#html(game);
    if (html === this.renderedKey || isEditing(this.root)) return;
    this.renderedKey = html;
    render(this.root, html);
  }

  #shift(game) {
    const { day } = game;
    const { plan } = game.customers;
    const starting = day.phase === 'closed';
    // Почему кнопка сейчас не сработает — видно сразу, без нажатия.
    const blocked = starting ? day.startBlockReason() : day.endBlockReason(game.customersInside);
    const people = starting
      ? ''
      : `<div class="ui-meter"><span>Покупатели</span>${bar(plan.served / plan.total)}<b>${plan.served} из ${plan.total}</b></div>`;
    return section('Смена', 'sun', `
      <p class="day-status ${day.isOpen ? 'good' : 'bad'}">${day.isOpen ? 'Магазин открыт' : 'Магазин закрыт'}</p>
      ${people}
      ${stats(
        ...(starting ? [] : [stat('В зале', game.customersInside)]),
        stat('Аренда', formatMoney(game.rentCents)),
        stat('Зарплаты', formatMoney(game.staff.dailySalaryCents)),
        ...(game.taxCents > 0 ? [stat('Налог', formatMoney(game.taxCents))] : []),
      )}
      ${button(starting ? 'Начать рабочий день' : 'Закончить рабочий день', { action: 'toggle' }, { kind: 'primary big', id: 'workday-button', disabled: Boolean(blocked) })}
      ${blocked ? `<p class="ui-dim">${blocked}</p>` : ''}
      ${message(this.message, this.good)}`, { className: 'day-shift' });
  }

  #goal(game) {
    const { goal } = game.events;
    const progress = goalProgress(game).replace('/', ' из ');
    return section('Задание дня', 'flag', `
      <p>${goalTitle(goal)}</p>
      ${goal.done ? '' : progress && `<div class="ui-meter">${bar(game.events.goalValue(game) / goal.target)}<b>${progress}</b></div>`}`, {
      aside: goal.done ? `<b class="good">${icon('check')} Готово</b>` : `<b class="gold">+${formatMoney(goal.rewardCents)}</b>`,
    });
  }

  #event(game) {
    const { today } = game.events;
    if (!today) return '';
    const wholesale = today.type === 'wholesale';
    let deliver = '';
    if (wholesale && !today.done) {
      const ready = Math.min(today.boxes, game.events.wholesaleReady(game));
      deliver = `<div class="ui-meter"><span>На складе</span>${bar(ready / today.boxes)}<b>${ready} из ${today.boxes}</b></div>
        ${button('Отдать заказ', { action: 'deliver' }, { id: 'deliver-button', iconName: 'box', disabled: ready < today.boxes })}`;
    }
    return section('Сегодня', 'bell', `<p>${eventTitle(today)}</p>${deliver}`, {
      aside: today.done ? `<b class="good">${icon('check')} Готово</b>` : wholesale ? `<b class="gold">+${formatMoney(today.rewardCents)}</b>` : '',
    });
  }

  #attention(game) {
    const list = attentionList(game).map((item) => row({
      pic: icon(item.icon),
      title: item.title,
      note: item.note,
      aside: item.tab ? button('Открыть', { goto: item.tab, for: item.icon }, { kind: 'small', label: `Открыть: ${item.title}` }) : '',
    }));
    return section('Требует внимания', 'warn', list.join('') || empty('Всё в порядке'));
  }

  #html(game) {
    return `<div class="ui-cols" data-pane="day">
      <div class="ui-col">${this.#shift(game)}${this.#goal(game)}</div>
      <div class="ui-col">${this.#event(game)}${this.#attention(game)}</div>
    </div>`;
  }
}
