// Отладочный контрольный лист спрайтов (?sprites=goods|equipment|extra|world|characters).
// Нужен, чтобы проверить координаты каталога глазами и дать имена предметам.
// Под каждым спрайтом — его номер (порядок в sprite-catalog.js).

import { PRODUCTS } from '../game/data/products.js';
import { ATLAS_SPRITES, CHARACTER_SHEETS, EXTRA_SPRITES, WORLD_SPRITES, goodsSprite } from './sprite-catalog.js';
import { drawCharacter } from './sprite-draw.js';
import { drawPixelText } from './pixel-shapes.js';

const GROUPS = {
  // Товары мелкие: рисуем в масштабе 2, оборудование — в масштабе 1, чтобы поместилось.
  goods: {
    scale: 2,
    items: () => PRODUCTS.map((product, i) => ({ label: String(i + 1), ...goodsSprite(product.id) })),
  },
  equipment: {
    scale: 1,
    items: () => Object.values(ATLAS_SPRITES).map((rect, i) => ({ label: String(i + 1), rect })),
  },
  // Лист extra.png (этап 15б): мелкие спрайты — масштаб 3; подпись — номер в EXTRA_SPRITES.
  extra: {
    scale: 3,
    asset: 'extra',
    items: () => Object.values(EXTRA_SPRITES).map((rect, i) => ({ label: String(i + 1), rect })),
  },
  world: {
    scale: 1,
    asset: 'world',
    items: () => Object.values(WORLD_SPRITES).map((rect, i) => ({ label: String(i + 1), rect })),
  },
};

export function renderSpriteSheet(ctx, assets, group, width, height) {
  ctx.fillStyle = '#e8e8f0';
  ctx.fillRect(0, 0, width, height);
  drawPixelText(ctx, `ЛИСТ: ${group.toUpperCase()}`, 4, 4, '#222');

  if (group === 'characters') {
    renderCharacters(ctx, assets);
    return;
  }

  const { scale, items, asset = 'atlas' } = GROUPS[group];
  let x = 4;
  let y = 20;
  let rowH = 0;
  for (const item of items()) {
    const [sx, sy, sw, sh] = item.rect;
    const w = sw * scale;
    const h = sh * scale;
    if (x + w > width - 4) {
      x = 4;
      y += rowH + 12;
      rowH = 0;
    }
    ctx.fillStyle = '#cfd2e0';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    const image = assets[item.asset ?? asset];
    if (image) ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
    drawPixelText(ctx, item.label, x, y + h + 2, '#222');
    x += Math.max(w, item.label.length * 8) + 6;
    rowH = Math.max(rowH, h);
  }
  if (y + rowH > height) console.warn('[sprite-sheet] content does not fit the screen');
}

function renderCharacters(ctx, assets) {
  // Мужчины — слева, женщины — справа: по пять в ряд, спереди и сбоку.
  Object.entries(CHARACTER_SHEETS).forEach(([sheetName, parts], side) => {
    const count = parts.reduce((sum, part) => sum + part.count, 0);
    for (let index = 0; index < count; index += 1) {
      const skin = { sheet: sheetName, index };
      const x = 20 + side * 320 + (index % 5) * 62;
      const y = 62 + Math.floor(index / 5) * 86;
      drawCharacter(ctx, assets, skin, 'down', 1, x, y);
      drawCharacter(ctx, assets, skin, 'left', 0, x + 28, y);
      drawPixelText(ctx, `${sheetName[0].toUpperCase()}${index}`, x - 8, y + 4, '#222');
    }
  });
}
