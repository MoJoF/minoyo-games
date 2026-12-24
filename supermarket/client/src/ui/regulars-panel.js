// Раздел компьютера «Покупатели»: постоянные покупатели — кто заходит, что любит и о чём просит.

import { getProduct } from '../game/data/products.js';
import { MAX_HEARTS, REGULARS } from '../game/customers/regulars.js';
import { formatClock } from '../game/economy/day-cycle.js';
import { escapeHtml, holdRenderWhilePressed, isEditing } from './html.js';
import { goodsIcon, icon, personIcon } from './icons.js';
import { button, empty, render, section, stat, stats } from './kit.js';

const hearts = (count) =>
  `<span class="hearts" role="img" aria-label="Дружба: ${count} из ${MAX_HEARTS}">${Array.from({ length: MAX_HEARTS }, (_, i) => `<i class="${i < count ? 'on' : ''}">${icon('heart')}</i>`).join('')}</span>`;

export class RegularsPanel {
  /** @param {HTMLElement} root  панель раздела */
  constructor(root) {
    this.root = root;
    this.renderedKey = '';
    holdRenderWhilePressed(root);
  }

  update(game) {
    const html = this.#html(game);
    if (html === this.renderedKey || isEditing(this.root)) return;
    this.renderedKey = html;
    render(this.root, html);
  }

  #person(regular, state) {
    const likes = regular.likes.map((id) => `<span title="${escapeHtml(getProduct(id).name)}" aria-label="${escapeHtml(getProduct(id).name)}">${goodsIcon(id)}</span>`).join('');
    const wish = state.wish
      ? `<div class="member-line wish"><span>Просит: ${escapeHtml(getProduct(state.wish).name)}</span>${button('Заказать', { goto: 'order', for: regular.id }, { kind: 'small', label: `Заказать: ${getProduct(state.wish).name}` })}</div>`
      : '';
    return `<article class="member">
      ${personIcon(regular.skin)}
      <div class="member-main">
        <div class="member-line"><span class="ui-row-title">${escapeHtml(regular.name)}</span>${state.gifted ? '<i class="mark">Друг</i>' : ''}</div>
        <div class="member-line">${hearts(state.hearts)}<span class="ui-dim">Заходит около ${formatClock(regular.hour * 60)}</span></div>
        <div class="member-line likes"><span class="ui-dim">Любит</span>${likes}</div>
        ${wish}
      </div>
    </article>`;
  }

  #html(game) {
    const known = REGULARS.map((regular, i) => [regular, game.regulars.list[i]]).filter(([, state]) => state.visits > 0);
    const people = known.length
      ? `<div class="ui-grid">${known.map(([regular, state]) => this.#person(regular, state)).join('')}</div>`
      : empty('Пока все заходят впервые');
    return `<div class="ui-stack" data-pane="regulars">
      ${section('Постоянные покупатели', 'heart', `${known.length ? stats(stat('Знакомых', `${known.length} из ${REGULARS.length}`), stat('Друзей', game.regulars.friends, 'gold')) : ''}${people}`)}
    </div>`;
  }
}
