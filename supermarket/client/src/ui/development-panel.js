// Вкладка компьютера «Развитие» (docs/04 §13; пользователь 2026-12-24: очки тратятся на улучшения):
// уровень, прогресс, очки и улучшения по пяти направлениям (economy/upgrades.js).

import { MAX_LEVEL, levelThreshold } from '../game/economy/progression.js';
import { DIRECTIONS, UPGRADES, upgradeBlockReason } from '../game/economy/upgrades.js';
import { formatMoney } from '../rendering/hud.js';
import { sendCommand } from '../net/command-bus.js';
import { escapeHtml, holdRenderWhilePressed } from './html.js';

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
      const button = event.target.closest('button[data-upgrade]');
      if (!button || !this.game) return;
      const result = await sendCommand(this.game, 'upgrade.buy', { id: button.dataset.upgrade });
      this.message = result.ok ? '' : result.reason;
      this.renderedKey = '';
    });
  }

  update(game) {
    this.game = game;
    const { level, points, upgrades } = game.progression;
    const key = JSON.stringify([this.message, level, points, upgrades, game.ledger.grossRevenueCents]);
    if (key === this.renderedKey) return;
    this.renderedKey = key;
    this.root.innerHTML = this.#html(game);
  }

  #upgradeRow(game, upgrade) {
    const step = game.progression.step(upgrade.id);
    const max = upgrade.costs.length;
    const blocked = upgradeBlockReason(game.progression, upgrade.id);
    const action = step >= max
      ? '<span class="staff-note">Готово</span>'
      : `<button type="button" data-upgrade="${upgrade.id}"${blocked ? ' disabled' : ''}>Улучшить: ${pointsText(upgrade.costs[step])}</button>`;
    const steps = upgrade.costs.map((_, i) => `<span class="upgrade-step${i < step ? ' on' : ''}"></span>`).join('');
    return `<tr>
      <td class="cell-wrap">${escapeHtml(upgrade.name)}<br><span class="staff-dim">${escapeHtml(upgrade.text)}</span></td>
      <td aria-label="Куплено ${step} из ${max}">${steps}</td>
      <td>${action}</td>
    </tr>`;
  }

  #html(game) {
    const { level, points } = game.progression;
    const revenue = game.ledger.grossRevenueCents;
    let progress;
    if (level >= MAX_LEVEL) {
      progress = '<p>Достигнут максимальный уровень.</p>';
    } else {
      // Прогресс внутри текущего уровня: от порога текущего до порога следующего.
      const from = levelThreshold(level);
      const to = levelThreshold(level + 1);
      const fill = Math.max(0, Math.min(100, Math.floor(((revenue - from) / (to - from)) * 100)));
      progress = `
        <p>До уровня ${level + 1}: <span class="efficiency-bar level-bar"><span style="width:${fill}%"></span></span>
          <span class="staff-dim">осталось продать на ${formatMoney(to - revenue)}</span></p>`;
    }
    const directions = Object.entries(DIRECTIONS).map(([id, name]) => `
      <h3>${name}</h3>
      <table class="panel-table upgrade-table"><tbody>${UPGRADES.filter((u) => u.direction === id).map((u) => this.#upgradeRow(game, u)).join('')}</tbody></table>`).join('');
    return `
      <h3>Уровень ${level} <span class="staff-dim">из ${MAX_LEVEL}</span></h3>
      ${progress}
      <p>Очки развития: <span class="upgrade-points">${points}</span></p>
      <p class="staff-message" role="status">${escapeHtml(this.message)}</p>
      ${directions}`;
  }
}
