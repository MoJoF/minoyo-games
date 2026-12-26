// Разделённый экран: сцена каждого игрока в своей части холста, рамки цвета игроков и общий HUD поверх.

import { VIEW } from '../core/config.js';
import { TEXT } from '../texts.js';
import { drawHud, drawTutorialHint } from './hud.js';
import { drawPixelText } from './pixel-shapes.js';
import { renderScene } from './scene-renderer.js';
import { drawUiLabel } from './ui-container.js';

/** Цвета игроков — те же, что у карточек в client/styles/menus.css (.couch-seat). */
export const SEAT_COLORS = Object.freeze(['#ff7a6b', '#6bb7ff', '#7fd67f', '#f5d76e']);
const FRAME = 2;
/** В узком окне метка игрока — в углу: посередине внизу стоят репутация и уровень. */
const NARROW = 400;
/** В низком окне подсказка обучения закрыла бы персонажа: остаётся стрелка. */
const LOW = 210;

/** Рамка части экрана и «П1» в ней. */
function drawSeatFrame(ctx, pane, index) {
  const { w, h } = pane;
  ctx.fillStyle = SEAT_COLORS[index];
  ctx.fillRect(0, 0, w, FRAME);
  ctx.fillRect(0, h - FRAME, w, FRAME);
  ctx.fillRect(0, 0, FRAME, h);
  ctx.fillRect(w - FRAME, 0, FRAME, h);
  const text = TEXT.couch.tag(index + 1);
  const tagW = text.length * 8 + 8;
  const x = w < NARROW ? w - tagW : Math.round((w - tagW) / 2);
  ctx.fillRect(x, h - 14, tagW, 14);
  drawPixelText(ctx, text, x + 4, h - 11, '#1b1f26', null);
}

/**
 * @param {import('../couch/couch.js').Couch} couch
 * @param {object} options  как у renderScene; подписи кнопок у каждого игрока свои
 */
export function renderSplit(ctx, couch, alpha, assets, options) {
  const { game } = couch;
  const panes = couch.panes(VIEW.width, VIEW.height);
  couch.seats.forEach((seat, i) => {
    const pane = panes[i];
    const input = couch.input(seat);
    const view = { width: pane.w, height: pane.h };
    ctx.save();
    ctx.translate(pane.x, pane.y);
    ctx.beginPath();
    ctx.rect(0, 0, pane.w, pane.h);
    ctx.clip();
    game.asSession(seat.id, () => {
      renderScene(ctx, game, alpha, assets, {
        ...options,
        view,
        hud: false,
        interactLabel: input?.getInteractLabel(),
        dropLabel: input?.getDropLabel(),
        takeLabel: input?.getTakeLabel(),
      });
      if (pane.h >= LOW) drawTutorialHint(ctx, assets, game, view.width, view.height);
    });
    if (!input) drawUiLabel(ctx, assets.atlas, TEXT.couch.lost, pane.w / 2, pane.h / 2, pane.w, '#b3261e');
    drawSeatFrame(ctx, pane, i);
    ctx.restore();
  });
  drawHud(ctx, assets, game, VIEW.width, VIEW.height, { tutorial: false });
}
