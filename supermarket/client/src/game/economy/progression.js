// Уровни развития (docs/04 §13).
//
//   Уровень растёт автоматически по накопленной валовой выручке. Максимум — 100, за каждый уровень 1 очко.
//   Первый уровень — $1,000 выручки, каждый следующий дороже предыдущего на $250 (пользователь 2026-12-24
//   поручил пересчитать; раньше — $10,000 и +20% за уровень, и до 100-го было практически не дойти):
//   10-й уровень — $21,250, 20-й — $67,500, 50-й — $356,250, 100-й — $1,337,500 выручки.
//   Старые сохранения получают новые уровни и очки при первой же продаже.
// Очки тратятся на улучшения (upgrades.js).

import { noUpgrades } from './upgrades.js';

export const MAX_LEVEL = 100;
export const FIRST_LEVEL_COST_CENTS = 1_000 * 100;
export const LEVEL_COST_STEP_CENTS = 250 * 100;

/** Накопленная выручка, нужная для уровня level (1…100), в центах. */
const THRESHOLDS = (() => {
  const list = [0];
  for (let level = 1; level <= MAX_LEVEL; level += 1) {
    list.push(list[level - 1] + FIRST_LEVEL_COST_CENTS + LEVEL_COST_STEP_CENTS * (level - 1));
  }
  return list;
})();

export function levelThreshold(level) {
  return THRESHOLDS[level];
}

/** Уровень при накопленной валовой выручке. */
export function levelForRevenue(grossRevenueCents) {
  let level = 0;
  while (level < MAX_LEVEL && grossRevenueCents >= THRESHOLDS[level + 1]) level += 1;
  return level;
}

export class Progression {
  constructor() {
    this.level = 0;
    /** Очки развития: 1 за уровень; тратятся на улучшения. */
    this.points = 0;
    /** Купленные ступени улучшений: id → сколько. */
    this.upgrades = noUpgrades();
  }

  /** Сколько ступеней улучшения куплено. */
  step(id) {
    return this.upgrades[id] ?? 0;
  }

  /**
   * Проверка после роста выручки: за несколько порогов сразу — все очки.
   * @returns {number} сколько уровней получено
   */
  update(grossRevenueCents) {
    const level = levelForRevenue(grossRevenueCents);
    const gained = level - this.level;
    if (gained > 0) {
      this.level = level;
      this.points += gained;
    }
    return Math.max(0, gained);
  }
}
