// Игра за одним экраном: игроки одной комнаты — в общем кадре, разных — каждый в своей части холста; HUD общий.

import { VIEW } from '../core/config.js';
import { TEXT } from '../texts.js';
import { drawHud, drawTutorialHint } from './hud.js';
import { drawPixelText } from './pixel-shapes.js';
import { renderScene, sessionFoot } from './scene-renderer.js';
import { drawUiLabel } from './ui-container.js';

/** Цвета игроков — те же, что у карточек в client/styles/menus.css (.couch-seat). */
export const SEAT_COLORS = Object.freeze(['#ff7a6b', '#6bb7ff', '#7fd67f', '#f5d76e']);
const FRAME = 2;
/** Рамка общего кадра, когда рядом есть ещё один. */
const SHARED_FRAME = '#e9f1d8';
const LOST_COLOR = '#b3261e';
/** В узком окне метка игрока — в углу: посередине внизу стоят репутация и уровень. */
const NARROW = 400;
/** В низком окне подсказка обучения закрыла бы персонажа: остаётся стрелка. */
const LOW = 210;

function drawFrame(ctx, { w, h }) {
  ctx.fillRect(0, 0, w, FRAME);
  ctx.fillRect(0, h - FRAME, w, FRAME);
  ctx.fillRect(0, 0, FRAME, h);
  ctx.fillRect(w - FRAME, 0, FRAME, h);
}

/** Рамка части экрана и имя игрока в ней; без имени — «П1». */
function drawSeatFrame(ctx, pane, index, name) {
  const { w, h } = pane;
  ctx.fillStyle = SEAT_COLORS[index];
  drawFrame(ctx, pane);
  const text = name || TEXT.couch.tag(index + 1);
  const tagW = text.length * 8 + 8;
  const x = w < NARROW ? w - tagW : Math.round((w - tagW) / 2);
  ctx.fillRect(x, h - 14, tagW, 14);
  drawPixelText(ctx, text, x + 4, h - 11, '#1b1f26', null);
}

/** Имя под ногами в общем кадре: по цвету видно, где чей персонаж. */
function drawNameTag(ctx, foot, cam, index, name, pane) {
  const text = name || TEXT.couch.tag(index + 1);
  const w = text.length * 8 + 6;
  const x = Math.max(2, Math.min(pane.w - w - 2, Math.round(foot.x) - cam.x - Math.round(w / 2)));
  const y = Math.min(pane.h - 14, Math.round(foot.y) - cam.y + 4);
  ctx.fillStyle = SEAT_COLORS[index];
  ctx.fillRect(x, y, w, 12);
  drawPixelText(ctx, text, x + 3, y + 2, '#1b1f26', null);
}

/**
 * @param {import('../couch/couch.js').Couch} couch  экран уже поделён (couch.arrange)
 * @param {object} options  как у renderScene; подписи кнопок у каждого игрока свои
 */
export function renderSplit(ctx, couch, alpha, assets, options) {
  const { game } = couch;
  const { groups } = couch.layout;
  for (const { pane, sessions, sceneId } of groups) {
    const view = { width: pane.w, height: pane.h };
    const players = sessions.map((session) => {
      const index = couch.seatOf(session);
      const seat = couch.seats[index];
      const input = couch.input(seat);
      const labels = { interactLabel: input?.getInteractLabel(), dropLabel: input?.getDropLabel(), takeLabel: input?.getTakeLabel() };
      return { session, index, seat, input, labels };
    });
    const [first] = players;
    const shared = players.length > 1;
    ctx.save();
    ctx.translate(pane.x, pane.y);
    ctx.beginPath();
    ctx.rect(0, 0, pane.w, pane.h);
    ctx.clip();
    const cam = game.asSession(first.session.id, () => {
      const at = renderScene(ctx, game, alpha, assets, {
        ...options,
        ...first.labels,
        view,
        hud: false,
        ...(shared ? { group: sessions, groupHints: players } : {}),
      });
      if (pane.h >= LOW) drawTutorialHint(ctx, assets, game, view.width, view.height);
      return at;
    });
    if (shared) {
      const scene = game.scenes.get(sceneId);
      for (const { session, index, seat, input } of players) {
        const foot = sessionFoot(session, scene, alpha);
        drawNameTag(ctx, foot, cam, index, seat.name, pane);
        if (!input) drawUiLabel(ctx, assets.atlas, TEXT.couch.lost, foot.x - cam.x, foot.y - cam.y - 80, pane.w, LOST_COLOR);
      }
      if (groups.length > 1) {
        ctx.fillStyle = SHARED_FRAME;
        drawFrame(ctx, pane);
      }
    } else {
      if (!first.input) drawUiLabel(ctx, assets.atlas, TEXT.couch.lost, pane.w / 2, pane.h / 2, pane.w, LOST_COLOR);
      drawSeatFrame(ctx, pane, first.index, first.seat.name);
    }
    ctx.restore();
  }
  drawHud(ctx, assets, game, VIEW.width, VIEW.height, { tutorial: false });
}
