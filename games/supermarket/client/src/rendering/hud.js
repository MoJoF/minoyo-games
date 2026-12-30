// HUD (docs/09 §2): всегда на экране, скрыть нельзя.
//   слева сверху — баланс и «День N»;
//   справа сверху — время (24 ч; пока магазин закрыт — 08:00) и статус «ОТКРЫТ» (зелёный) / «ЗАКРЫТ» (красный);
//   слева снизу — репутация (значение и шкала) и «Уровень N»; на сенсорном экране — в верхнем ряду после «День N»,
//   иначе их закрывает джойстик (этап 15г, решение пользователя 2026-12-08);
//   у уровня — звёзды магазина;
//   справа под временем — задание и событие дня;
//   справа снизу — уведомления (docs/09 §10). Ping — этап 14.
// Плюс итоги дня (5 с) и экран поражения поверх мира.
// Иконки монеты, календаря, часов, звезды и типов уведомлений — лист extra.png (этап 15б, ВРЕМЕННО нарисованы Claude).
// ВРЕМЕННО: цвета шкалы репутации.

import { VIEW } from '../core/config.js';
import { formatClock } from '../game/economy/day-cycle.js';
import { drawPixelText } from './pixel-shapes.js';
import { EXTRA_SPRITES } from './sprite-catalog.js';
import { drawSheetRect } from './sprite-draw.js';
import { MAX_STARS } from '../game/economy/stars.js';
import { eventShort, goalShort } from '../ui/event-texts.js';
import { tutorialStep } from '../ui/tutorial.js';
import { UI_TEXT_COLOR, UI_WARNING_COLOR, drawUiPanel, drawUiTextBlock, uiContentWidth, uiPanelSize } from './ui-container.js';

const MARGIN = 6;
/** Под временем справа — кнопка паузы (main.js): панели дня левее неё. */
const PAUSE_WIDTH = 24;
const SECOND_ROW = 32;
const GAP = 4;
const CHAR_W = 8;
const OPEN_COLOR = '#2e7d32';
const CLOSED_COLOR = '#b3261e';
const PLUS_COLOR = '#9be37a';
const MINUS_COLOR = '#ff9a9a';

/** Денежный формат: $15000 или $14964.80. */
export function formatMoney(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rest = abs % 100;
  return sign + '$' + dollars + (rest ? '.' + String(rest).padStart(2, '0') : '');
}

/** «+$12» / «-$5»: знак видно и у доходов (дефис: в пиксельном шрифте нет знака «−»). */
export function signedMoney(cents) {
  return cents > 0 ? `+${formatMoney(cents)}` : cents < 0 ? `-${formatMoney(-cents)}` : formatMoney(0);
}

/** Цвет шкалы репутации по диапазону (диапазоны — как множители потока, docs/04 §7). ВРЕМЕННО: цвета. */
export function reputationColor(value) {
  if (value < 20) return '#d64541';
  if (value < 40) return '#e8873a';
  if (value < 60) return '#e8d44d';
  if (value < 80) return '#9bd45a';
  return '#4caf50';
}

/**
 * Где панель «Уровень N»: справа от репутации — внизу слева, а на сенсорном экране — в верхнем ряду после «День N».
 * Нужна кнопке «Чат» (main.js), которая стоит справа от этой панели.
 * @returns {{ x: number, y: number, w: number, h: number }}
 */
export function levelPanelBox(game, height, { touch = false } = {}) {
  const rep = Math.max(0, Math.min(100, Math.round(game.reputation)));
  const panelW = (text, withIcon) => uiPanelSize(uiContentWidth(text, withIcon)).w;
  const repX = touch
    ? VIEW.hudLeft + panelW(formatMoney(game.balanceCents), true) + GAP + panelW(`День ${game.day.day}`, true) + GAP
    : MARGIN;
  const size = uiPanelSize(uiContentWidth(`Уровень ${game.progression.level}`));
  return { x: repX + panelW(`${rep}/100`, true) + GAP, y: touch ? MARGIN : height - MARGIN - 22 - 6, w: size.w, h: size.h };
}

/** Иконка листа extra.png для панели HUD. */
const icon = (assets, id) => ({ image: assets.extra, rect: EXTRA_SPRITES[id] });

/**
 * Левый край панели часов справа сверху (статус «ОТКРЫТ»/«ЗАКРЫТ» — 6 знаков, часы — 5 знаков с иконкой):
 * FPS и индикатор связи ставятся левее (пользователь 2026-12-08: FPS не должен налезать на часы).
 */
export function hudClockLeft(width) {
  const statusW = uiPanelSize(6 * CHAR_W).w;
  const clockW = uiPanelSize(uiContentWidth('00:00', true)).w;
  return width - MARGIN - statusW - GAP - clockW;
}

/**
 * @param {{ touch?: boolean, tutorial?: boolean }} [options]  touch — сенсорное управление: репутация и уровень
 *   в верхнем ряду; tutorial — подсказка обучения (на разделённом экране у каждого игрока своя)
 * @returns {number} нижний край HUD слева сверху (под ним — отладочные строки)
 */
export function drawHud(ctx, assets, game, width, height, { touch = false, tutorial = true } = {}) {
  const atlas = assets.atlas;
  // Слева сверху: баланс и день.
  const balance = drawUiPanel(ctx, atlas, formatMoney(game.balanceCents), VIEW.hudLeft, MARGIN, { icon: icon(assets, 'icon-coin') });
  const dayPanel = drawUiPanel(ctx, atlas, `День ${game.day.day}`, balance.x + balance.w + GAP, MARGIN, { icon: icon(assets, 'icon-calendar') });
  // Каждое изменение баланса — отдельной строкой под ним (docs/09 §2), гаснет через пару секунд.
  let y = MARGIN + balance.h + 2;
  for (const change of game.balanceChanges) {
    const label = (change.cents >= 0 ? '+' : '') + formatMoney(change.cents);
    drawPixelText(ctx, label, VIEW.hudLeft + 4, y, change.cents >= 0 ? PLUS_COLOR : MINUS_COLOR);
    y += 11;
  }

  // Справа сверху: время и статус.
  const status = game.day.isOpen ? 'ОТКРЫТ' : 'ЗАКРЫТ';
  const statusW = uiPanelSize(status.length * CHAR_W).w;
  const statusPanel = drawUiPanel(ctx, atlas, status, width - MARGIN - statusW, MARGIN, { color: game.day.isOpen ? OPEN_COLOR : CLOSED_COLOR });
  const clock = formatClock(game.day.minutes);
  const clockW = uiPanelSize(uiContentWidth(clock, true)).w;
  drawUiPanel(ctx, atlas, clock, statusPanel.x - GAP - clockW, MARGIN, { icon: icon(assets, 'icon-clock') });

  // Задание и событие дня — под временем.
  const right = width - MARGIN - PAUSE_WIDTH;
  const drawRight = (text, top, color) => {
    const size = uiPanelSize(text.length * CHAR_W);
    drawUiPanel(ctx, atlas, text, right - size.w, top, { color });
    return top + size.h + GAP;
  };
  const eventY = drawRight(goalShort(game), SECOND_ROW, game.events.goal.done ? OPEN_COLOR : undefined);
  const event = eventShort(game.events.today);
  if (event) drawRight(event, eventY);
  if (tutorial) drawTutorialHint(ctx, assets, game, width, height);

  // Слева снизу: репутация со шкалой и уровень.
  const rep = Math.max(0, Math.min(100, Math.round(game.reputation)));
  const repX = touch ? dayPanel.x + dayPanel.w + GAP : MARGIN;
  const repPanel = drawUiPanel(ctx, atlas, `${rep}/100`, repX, touch ? MARGIN : height - MARGIN - 22 - 6, { icon: icon(assets, 'icon-star') });
  const barW = repPanel.w;
  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(repX, repPanel.y + repPanel.h + 1, barW, 4);
  ctx.fillStyle = reputationColor(rep);
  ctx.fillRect(repX + 1, repPanel.y + repPanel.h + 2, Math.round(((barW - 2) * rep) / 100), 2);
  const level = drawUiPanel(ctx, atlas, `Уровень ${game.progression.level}`, repPanel.x + repPanel.w + GAP, repPanel.y);
  drawStars(ctx, assets, game.stars.count, level, touch ? level.y + level.h + 1 : level.y - STARS_H - 1);
  // Изменение репутации — короткая надпись у шкалы (docs/09 §5), гаснет через пару секунд:
  // над панелью, а в верхнем ряду — под шкалой.
  let repY = touch ? repPanel.y + repPanel.h + 7 : repPanel.y - 11;
  for (const change of game.rep?.changes ?? []) {
    const label = (change.delta > 0 ? '+' : '') + change.delta;
    drawPixelText(ctx, label, repX + 4, repY, change.delta > 0 ? PLUS_COLOR : MINUS_COLOR);
    repY += touch ? 11 : -11;
  }

  return y;
}

/** Обучение: следующий шаг — по центру внизу; в узком окне — в две строки. */
export function drawTutorialHint(ctx, assets, game, width, height) {
  const step = game.build ? '' : tutorialStep(game)?.text;
  if (!step) return;
  const size = uiPanelSize(uiContentWidth(step, true));
  if (size.w <= width - 8) {
    drawUiPanel(ctx, assets.atlas, step, Math.round((width - size.w) / 2), height - 76, { icon: icon(assets, 'icon-info') });
    return;
  }
  const cut = step.lastIndexOf(' ', Math.ceil(step.length / 2) + 4);
  const lines = [step.slice(0, cut), step.slice(cut + 1)];
  const w = Math.max(...lines.map((line) => line.length)) * CHAR_W + 12;
  drawUiTextBlock(ctx, assets.atlas, lines, Math.round((width - w) / 2), height - 76, { color: UI_TEXT_COLOR });
}

/** Звёзды магазина — полоска у панели уровня: полученные яркие. */
const STARS_H = 13;
const STAR_STEP = 13;

function drawStars(ctx, assets, count, { x, w }, y) {
  const rect = EXTRA_SPRITES['icon-star'];
  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(x, y, w, STARS_H);
  const left = x + Math.round((w - (MAX_STARS - 1) * STAR_STEP - rect[2]) / 2);
  for (let i = 0; i < MAX_STARS; i += 1) {
    ctx.globalAlpha = i < count ? 1 : 0.25;
    drawSheetRect(ctx, assets.extra, rect, left + i * STAR_STEP, y + 2, false, 1);
  }
  ctx.globalAlpha = 1;
}

/** Тип уведомления различается цветом текста и иконкой (docs/09 §10). */
const NOTIFICATION_COLORS = { info: UI_TEXT_COLOR, success: OPEN_COLOR, warning: UI_WARNING_COLOR, error: CLOSED_COLOR };
const NOTIFICATION_ICONS = { info: 'icon-info', success: 'icon-success', warning: 'icon-warning', error: 'icon-error' };

/** Уведомления справа снизу: новые — снизу, старые — выше. */
export function drawNotifications(ctx, assets, notifications, width, height) {
  let bottom = height - MARGIN;
  for (let i = notifications.visible.length - 1; i >= 0; i -= 1) {
    const n = notifications.visible[i];
    const size = uiPanelSize(uiContentWidth(n.text, true));
    const iconId = NOTIFICATION_ICONS[n.type] ?? NOTIFICATION_ICONS.info;
    drawUiPanel(ctx, assets.atlas, n.text, width - MARGIN - size.w, bottom - size.h, { color: NOTIFICATION_COLORS[n.type], icon: icon(assets, iconId) });
    bottom -= size.h + GAP;
  }
}
