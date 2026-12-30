// Отрисовка взаимодействия: бирюзовые уголки у активной цели, подсказка над головой, прогресс удержания,
// сообщение об отказе (docs/08 §5, docs/09 §3). Только отображает состояние.

/** Уголки вокруг цели (пользователь 2026-12-24): бирюзовые с тёмным контуром, чтобы не терялись на светлом. */
const FRAME_COLOR = '#2fe0d0';
const FRAME_OUTLINE = '#23304a';
const PROGRESS_BG = '#1f2a3a';
const PROGRESS_FILL = '#ffd83a';
/** Текст отказа на UI-панели. */
export const MESSAGE_COLOR = '#8a2a2a';

/** Шаг между клавишами подсказки в ряд, px. */
const KEY_STEP = 20;

/** Высота персонажа над ногами, чтобы подсказка встала над головой. */
export const HEAD_OFFSET = 54;

/** Выделение: четыре уголка толщиной 2 px, стороны между ними открыты. */
export function drawFrame(ctx, x, y, w, h) {
  const arm = Math.round(Math.min(9, Math.max(4, Math.min(w, h) / 3)));
  for (const [color, grow] of [[FRAME_OUTLINE, 1], [FRAME_COLOR, 0]]) {
    ctx.fillStyle = color;
    for (const right of [false, true]) {
      for (const bottom of [false, true]) {
        const armX = right ? x + w - arm : x;
        const armY = bottom ? y + h - arm : y;
        ctx.fillRect(armX - grow, (bottom ? y + h - 2 : y) - grow, arm + grow * 2, 2 + grow * 2);
        ctx.fillRect((right ? x + w - 2 : x) - grow, armY - grow, 2 + grow * 2, arm + grow * 2);
      }
    }
  }
}

export function drawProgress(ctx, progress, centerX, y, width = 24) {
  const x = Math.round(centerX - width / 2);
  ctx.fillStyle = PROGRESS_BG;
  ctx.fillRect(x - 1, y - 1, width + 2, 6);
  ctx.fillStyle = PROGRESS_FILL;
  ctx.fillRect(x, y, Math.round(width * Math.min(Math.max(progress, 0), 1)), 4);
}

/**
 * @param {import('../game/interaction/interaction-controller.js').InteractionController} interaction
 * @param {{ footX: number, footY: number }} foot  позиция ног игрока на холсте
 * @param {{ x: number, y: number }} cam
 * @param {string | string[]} interactLabel  подпись кнопки (или нескольких) по последнему устройству
 * @param {{ key: (label: string, centerX: number, bottomY: number) => void,
 *           label: (text: string, centerX: number, bottomY: number, color?: string) => void }} ui
 *        отрисовка подсказок в UI-текстурах (ui-container.js)
 */
export function drawInteraction(ctx, interaction, foot, cam, interactLabel, ui, { hintOffsetX = 0, frameRect = null, headStack = 0, hideMessage = false } = {}) {
  const target = interaction.hintTarget;
  if (frameRect) {
    // Рамка уже в координатах экрана (например, вокруг слота стеллажа).
    drawFrame(ctx, frameRect.x, frameRect.y, frameRect.w, frameRect.h);
  } else if (target) {
    const { x, y, w, h } = target.rect;
    drawFrame(ctx, x - cam.x, y - cam.y, w, h);
  }

  const headY = foot.footY - HEAD_OFFSET;
  if (interaction.hold) {
    drawProgress(ctx, interaction.hold.progress, foot.footX, headY - 8);
  } else if (target) {
    // Несколько клавиш (например, E — выложить и R — забрать) — в ряд.
    const labels = Array.isArray(interactLabel) ? interactLabel : [interactLabel];
    labels.forEach((label, i) => ui.key(label, foot.footX + hintOffsetX + i * KEY_STEP, headY));
  }

  if (interaction.message && !hideMessage) {
    // Над подсказкой; headStack — высота того, что уже нарисовано над головой (иконка коробки со счётчиком).
    ui.label(interaction.message.text, foot.footX, headY - Math.max(headStack, 18) - 1, MESSAGE_COLOR);
  }
}
