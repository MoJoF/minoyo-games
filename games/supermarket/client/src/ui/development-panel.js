// Раздел компьютера «Развитие» (docs/04 §13; пользователь 2026-12-24: очки тратятся на улучшения):
// уровень, прогресс, очки и улучшения по пяти направлениям (economy/upgrades.js).

import { MAX_LEVEL, levelThreshold } from '../game/economy/progression.js';
import { DIRECTIONS, UPGRADES, courseBlockReason, courseCents, upgradeBlockReason } from '../game/economy/upgrades.js';
import { formatMoney } from '../rendering/hud.js';
import { sendCommand } from '../net/command-bus.js';
import { escapeHtml, holdRenderWhilePressed, isEditing } from './html.js';
import { icon } from './icons.js';
import { bar, button, message, render, section } from './kit.js';

const DIRECTION_ICONS = { goods: 'box', staff: 'people', economy: 'coin', equipment: 'gear', service: 'heart' };

/** «1 очко», «2 очка», «5 очков». */
export function pointsText(n) {
  const tens = n % 100;
  const one = n % 10;
  if (tens >= 11 && tens <= 14) return `${n} очков`;
  if (one === 1) return `${n} очко`;
  return one >= 2 && one <= 4 ? `${n} очка` : `${n} очков`;
}

export class DevelopmentPanel {
  /** @param {HTMLElement} root  панель вкладки */
  constructor(root) {
    this.root = root;
    this.game = null;
    this.message = '';
    this.renderedKey = '';
    holdRenderWhilePressed(root);
    root.addEventListener('click', async (event) => {
      const button = event.target.closest('button[data-upgrade], button[data-course]');
      if (!button || !this.game) return;
      const { upgrade } = button.dataset;
      const result = await sendCommand(this.game, ...(upgrade ? ['upgrade.buy', { id: upgrade }] : ['upgrade.course']));
      this.message = result.ok ? '' : result.reason;
      this.renderedKey = '';
    });
  }

  update(game) {
    this.game = game;
    const { level, points, upgrades } = game.progression;
    const key = JSON.stringify([this.message, level, points, upgrades, game.ledger.grossRevenueCents, courseBlockReason(game)]);
    if (key === this.renderedKey || isEditing(this.root)) return;
    this.renderedKey = key;
    render(this.root, this.#html(game));
  }

  #upgradeRow(game, upgrade) {
    const step = game.progression.step(upgrade.id);
    const max = upgrade.costs.length;
    const action = step >= max
      ? `<b class="good">${icon('check')} Готово</b>`
      : button(pointsText(upgrade.costs[step]), { upgrade: upgrade.id }, { label: `Улучшить: ${upgrade.name}, ${pointsText(upgrade.costs[step])}`, disabled: Boolean(upgradeBlockReason(game.progression, upgrade.id)) });
    const steps = upgrade.costs.map((_, i) => `<i class="${i < step ? 'on' : ''}"></i>`).join('');
    return `<div class="ui-row">
      <div class="ui-row-text">
        <span class="ui-row-title">${escapeHtml(upgrade.name)}</span>
        <span class="ui-dim">${escapeHtml(upgrade.text)}</span>
        <span class="steps" role="img" aria-label="Куплено ${step} из ${max}">${steps}</span>
      </div>
      <div class="ui-row-aside">${action}</div>
    </div>`;
  }

  /** Очко развития за деньги. Все очки уже есть — раздела нет. */
  #course(game) {
    const blocked = courseBlockReason(game);
    const price = formatMoney(courseCents(game.progression));
    if (blocked && game.ledger.canAfford(courseCents(game.progression))) return '';
    return section('Курсы', 'star', `<div class="ui-row">
      <div class="ui-row-text"><span class="ui-row-title">Поучиться самому</span><span class="ui-dim">Ещё одно очко развития</span></div>
      <div class="ui-row-aside">${button(price, { course: '' }, { label: `Пройти курсы: ${price}`, disabled: Boolean(blocked) })}</div>
    </div>`);
  }

  #html(game) {
    const { level, points } = game.progression;
    const revenue = game.ledger.grossRevenueCents;
    // Прогресс внутри текущего уровня: от порога текущего до порога следующего.
    const from = levelThreshold(level);
    const to = level < MAX_LEVEL ? levelThreshold(level + 1) : from;
    const progress = level >= MAX_LEVEL
      ? '<span>Выше уже некуда</span>'
      : `${bar((revenue - from) / (to - from))}<span class="ui-dim">До следующего уровня продать на ${formatMoney(to - revenue)}</span>`;
    return `<div class="ui-stack" data-pane="development">
      <section class="ui-card level-card">
        <div class="level-badge"><span>Уровень</span><b>${level}</b></div>
        <div class="level-progress">${progress}</div>
        <div class="level-badge points"><span>Очки</span><b>${points}</b></div>
      </section>
      ${message(this.message)}
      <div class="ui-masonry">
        ${Object.entries(DIRECTIONS).map(([id, name]) => section(name, DIRECTION_ICONS[id], UPGRADES.filter((u) => u.direction === id).map((u) => this.#upgradeRow(game, u)).join(''))).join('')}
        ${this.#course(game)}
      </div>
    </div>`;
  }
}
