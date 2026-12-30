// Раздел компьютера «Звёзды»: сколько звёзд у магазина, что нужно для следующей и какие помещения можно открыть.

import { MAX_STARS } from '../game/economy/stars.js';
import { ROOMS, ROOM_IDS, roomBlockReason } from '../game/rooms/rooms.js';
import { formatMoney } from '../rendering/hud.js';
import { sendCommand } from '../net/command-bus.js';
import { holdRenderWhilePressed, isEditing } from './html.js';
import { icon, spriteIcon } from './icons.js';
import { bar, button, message, render, row, section } from './kit.js';

const GOALS = {
  categories: ['shelf', 'Видов товара в зале', 'prices'],
  reputation: ['heart', 'Репутация'],
  cleanDays: ['trash', 'Дней с чистым залом'],
  expansions: ['grow', 'Расширений зала', 'build'],
};

const ROOM_TEXT = {
  parking: ['car-1', 'Приедет больше покупателей'],
  bakery: ['oven', 'Свой хлеб и выпечка'],
  cafe: ['cafe-table', 'Гости пьют кофе после покупок'],
};

/** Ряд звёзд: полученные — золотые. */
export const starsRow = (count) =>
  `<span class="stars" role="img" aria-label="Звёзд: ${count} из ${MAX_STARS}">${Array.from({ length: MAX_STARS }, (_, i) => `<i class="${i < count ? 'on' : ''}">${icon('star')}</i>`).join('')}</span>`;

export class StarsPanel {
  /** @param {HTMLElement} root  панель раздела */
  constructor(root) {
    this.root = root;
    this.game = null;
    this.message = '';
    this.good = false;
    this.renderedKey = '';
    holdRenderWhilePressed(root);
    root.addEventListener('click', async (event) => {
      const id = event.target.closest('button[data-room]')?.dataset.room;
      if (!id || !this.game) return;
      const result = await sendCommand(this.game, 'room.open', { id });
      this.good = result.ok;
      this.message = result.ok ? `${ROOMS[id].name}: открыто!` : result.reason;
    });
  }

  update(game) {
    this.game = game;
    const html = this.#html(game);
    if (html === this.renderedKey || isEditing(this.root)) return;
    this.renderedKey = html;
    render(this.root, html);
  }

  #goal({ id, value, target }) {
    const [iconName, name] = GOALS[id];
    const done = value >= target;
    return `<div class="star-goal${done ? ' done' : ''}">
      ${icon(done ? 'check' : iconName)}<span>${name}</span>${bar(value / target, done ? '' : 'gold')}<b>${Math.min(target, Math.floor(value))} из ${target}</b>
    </div>`;
  }

  #room(game, id) {
    const { name, stars, costCents } = ROOMS[id];
    const [sprite, note] = ROOM_TEXT[id];
    let aside = `<b class="good">${icon('check')} Открыто</b>`;
    if (!game.rooms[id]) {
      aside = game.stars.count < stars
        ? starsRow(stars)
        : button(formatMoney(costCents), { room: id }, { iconName: 'plus', label: `Открыть: ${name}, ${formatMoney(costCents)}`, disabled: !game.ledger.canAfford(costCents) });
    }
    const reason = !game.rooms[id] && game.stars.count >= stars && game.ledger.canAfford(costCents) ? roomBlockReason(game, id) : '';
    return row({ pic: spriteIcon(sprite), title: name, note: reason ? `<span class="warn">${reason}</span>` : note, aside, className: game.stars.count < stars ? 'locked' : '' });
  }

  #html(game) {
    const { stars } = game;
    const goals = stars.goals(game);
    const ready = goals.length > 0 && goals.every((g) => g.value >= g.target);
    const next = goals.length === 0
      ? '<p>О магазине знает весь город!</p>'
      : `${goals.map((g) => this.#goal(g)).join('')}${ready ? '<p class="good">Всё готово: звезда будет вечером</p>' : ''}`;
    return `<div class="ui-stack" data-pane="stars">
      <section class="ui-card star-head">${starsRow(stars.count)}</section>
      ${message(this.message, this.good)}
      <div class="ui-cols flat">
        <div class="ui-col">${section(goals.length === 0 ? 'Все звёзды собраны' : 'Для следующей звезды', 'star', next)}</div>
        <div class="ui-col">${section('Новые помещения', 'key', ROOM_IDS.map((id) => this.#room(game, id)).join(''))}</div>
      </div>
    </div>`;
  }
}
