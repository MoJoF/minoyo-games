// Пекарня и кафе: печи с выбором выпечки, стулья, чашки, что ждут гости. Только отображает состояние.

import { BAKED, getProduct } from '../game/data/products.js';
import { BAKE_COLUMNS, BAKE_SECONDS, bakeCostCents } from '../game/rooms/bakery.js';
import { CAFE_PATIENCE_SECONDS, CAFE_SEATS } from '../game/rooms/cafe.js';
import { formatMoney } from './hud.js';
import { HEAD_OFFSET, drawProgress } from './interaction-renderer.js';
import { WORLD_SPRITES } from './sprite-catalog.js';
import { drawGoodsSprite, drawSheetRect, drawSprite, goodsSpriteSize, spriteSize } from './sprite-draw.js';
import { UI_WARNING_COLOR, drawUiBox, drawUiLabel } from './ui-container.js';

// ---------- печь ----------

export function ovenSprite(oven) {
  return oven.baking ? 'oven-on' : oven.ready ? 'oven-ready' : 'oven';
}

/** Середина окошка от верха печи, px. */
const WINDOW_Y = 40;

/** Что в печи: печётся — полоса, готово — выпечка в окошке и над печью. (x, y) — верхний левый угол печи. */
export function drawOvenState(ctx, assets, oven, x, y, w, time) {
  const productId = oven.baking?.productId ?? oven.ready?.productId;
  if (!productId) return;
  const size = goodsSpriteSize(productId);
  const middle = x + w / 2;
  for (const dx of [-size.w - 1, 1]) drawGoodsSprite(ctx, assets, productId, Math.round(middle + dx), Math.round(y + WINDOW_Y + 11 - size.h));
  if (oven.baking) {
    drawProgress(ctx, 1 - oven.baking.left / BAKE_SECONDS, middle, y + 60, 40);
    return;
  }
  const top = Math.round(y - 22 + Math.sin(time * 4) * 2);
  drawUiBox(ctx, assets.atlas, Math.round(middle - 14), top, 28, 26);
  drawGoodsSprite(ctx, assets, productId, Math.round(middle - size.w / 2), Math.round(top + 13 - size.h / 2));
}

const CELL_W = 24;
const CELL_H = 22;
const PICKER_PAD = 5;

/** Место выбора выпечки на экране: над окошком печи. */
function pickerBox(oven, cam, ts) {
  const { w, h } = spriteSize('oven');
  const width = BAKE_COLUMNS * CELL_W + PICKER_PAD * 2;
  const height = Math.ceil(BAKED.length / BAKE_COLUMNS) * CELL_H + PICKER_PAD * 2;
  const x = Math.round(oven.col * ts + w / 2 - width / 2 - cam.x);
  const y = Math.round((oven.row + 1) * ts - h - cam.y + 12 - height);
  return { x, y, w: width, h: height };
}

/** Прямоугольник выпечки в выборе. index — номер в BAKED. */
export function bakeCellRect(oven, index, cam, ts) {
  const box = pickerBox(oven, cam, ts);
  return { x: box.x + PICKER_PAD + (index % BAKE_COLUMNS) * CELL_W, y: box.y + PICKER_PAD + Math.floor(index / BAKE_COLUMNS) * CELL_H, w: CELL_W, h: CELL_H };
}

/** Выбор выпечки у свободной печи: все виды, под ними — название выбранного и цена продуктов. */
export function drawBakePicker(ctx, assets, game, oven, productId, cam, ts, width) {
  const box = pickerBox(oven, cam, ts);
  drawUiBox(ctx, assets.atlas, box.x, box.y, box.w, box.h);
  BAKED.forEach((product, index) => {
    const cell = bakeCellRect(oven, index, cam, ts);
    const size = goodsSpriteSize(product.id);
    drawGoodsSprite(ctx, assets, product.id, Math.round(cell.x + (cell.w - size.w) / 2), Math.round(cell.y + (cell.h - size.h) / 2));
  });
  const cost = bakeCostCents(game, productId);
  const color = game.ledger.canAfford(cost) ? undefined : UI_WARNING_COLOR;
  drawUiLabel(ctx, assets.atlas, `${getProduct(productId).name} ${formatMoney(cost)}`, box.x + box.w / 2, box.y + box.h + 23, width, color);
}

// ---------- кафе ----------

/** Стулья — за людьми, чашки — на столиках у тех, кто уже ест. */
export function cafeDrawables(game, ts) {
  const chair = spriteSize('cafe-chair');
  const cup = spriteSize('coffee-cup');
  const list = CAFE_SEATS.map((seat) => ({
    sortY: seat.row * ts + 4,
    draw: (ctx, assets, cam) => {
      const x = seat.col * ts + (ts - chair.w) / 2 - cam.x;
      drawSheetRect(ctx, assets.world, WORLD_SPRITES['cafe-chair'], x, (seat.row + 1) * ts - chair.h - 2 - cam.y, seat.direction === 'left');
    },
  }));
  for (const c of game.customers.customers) {
    if (c.state !== 'eating') continue;
    const { table: [col, row], direction } = CAFE_SEATS[c.seat];
    const x = (col + 0.5) * ts + (direction === 'right' ? -cup.w + 1 : 1);
    list.push({ sortY: (row + 1) * ts + 0.1, draw: (ctx, assets, cam) => drawSprite(ctx, assets, 'coffee-cup', x - cam.x, row * ts - 4 - cam.y) });
  }
  return list;
}

/** Гость ждёт заказ: чашка над головой и сколько ещё подождёт. (x, y) — ноги на экране. */
export function drawGuestWish(ctx, assets, guest, x, y) {
  const top = y - HEAD_OFFSET - 24;
  drawUiBox(ctx, assets.atlas, x - 14, top, 28, 22);
  drawSprite(ctx, assets, 'coffee-cup', x - 7, top + 4);
  drawProgress(ctx, 1 - guest.timer / CAFE_PATIENCE_SECONDS, x, top + 24);
}
