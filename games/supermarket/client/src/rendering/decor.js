// Декор (этап 15в, решения пользователя 2026-12-08): только отображение.
// Вещи на улице и их столкновения — game/world/street-decor.js. Остальное не мешает ходить. Выключается настройкой «Декор» (docs/10 §3).
// Места фиксированные. ВРЕМЕННО: места и рисунки предложены Claude и одобрены пользователем 2026-12-08.
// Новогодние украшения улицы — пользователь 2026-12-24; большая ёлка и гирлянды — winter.js.
//
// wall: true — плакат на верхней стене (вид спереди), рисуется сразу после пола. Если на этой колонке стены
// висит оборудование (настенная полка), плакат не рисуется — иначе полка закрывала бы его наполовину.
// Остальное стоит на полу и сортируется по нижнему краю вместе с персонажами и оборудованием;
// если в клетке стоит оборудование, предмет декора не рисуется.
// until: помещение — предмет стоит, пока оно не открыто.

import { TILE } from '../game/world/tile-map.js';
import { GROUND_INSET, PARKING_SIGN, STREET_DECOR, STREET_HOLIDAY } from '../game/world/street-decor.js';
import { objectTiles } from '../game/world/equipment-catalog.js';
import { EXTRA_SPRITES, SPRITE_SCALE, WORLD_SPRITES } from './sprite-catalog.js';
import { drawSheetRect } from './sprite-draw.js';

/** id сцены -> предметы декора. col, row — клетка; dx — сдвиг по X в пикселях игры. */
export const DECOR = Object.freeze({
  hall: Object.freeze([
    // Плакаты на верхней стене зала (настенная полка начальной расстановки — колонки 9–11).
    { sprite: 'poster-sale', col: 6, row: 1, wall: true },
    { sprite: 'poster-fruit', col: 15, row: 1, wall: true },
    ...STREET_DECOR,
  ]),
  office: Object.freeze([
    { sprite: 'poster-fruit', col: 7, row: 1, wall: true },
    { sprite: 'plant', col: 1, row: 3 },
    { sprite: 'plant', col: 8, row: 3 },
  ]),
  bakery: Object.freeze([
    { sprite: 'poster-sale', col: 3, row: 1, wall: true },
    { sprite: 'poster-fruit', col: 9, row: 1, wall: true },
    { sprite: 'flour-table', col: 2, row: 7, dx: 8 },
    { sprite: 'flour-sack', col: 7, row: 7 },
    { sprite: 'flour-sack', col: 8, row: 7, dx: 2 },
    { sprite: 'plant', col: 10, row: 3 },
  ]),
  cafe: Object.freeze([
    { sprite: 'poster-fruit', col: 3, row: 1, wall: true },
    { sprite: 'poster-sale', col: 10, row: 1, wall: true },
    { sprite: 'plant', col: 1, row: 3 },
    { sprite: 'plant', col: 12, row: 3 },
  ]),
});

/** Новогодние украшения: своя настройка. На их месте обычный декор не стоит. */
export const HOLIDAY_DECOR = Object.freeze({
  hall: STREET_HOLIDAY,
});

/** Видим ли предмет: место существует и не занято оборудованием. */
export function decorVisible(item, scene) {
  const { map } = scene;
  if (item.col < 0 || item.row < 0 || item.col >= map.cols || item.row >= map.rows) return false;
  for (const object of scene.objects) {
    for (const tile of objectTiles(object)) {
      if (item.wall ? tile.col === item.col && map.kindAt(tile.col, tile.row) === TILE.WALL_FACE : tile.col === item.col && tile.row === item.row) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Видимые предметы сцены.
 * @param {{ decor?: boolean, holiday?: boolean, rooms: Record<string, boolean> }} options  настройки и открытые помещения
 */
export function sceneDecor(scene, { decor = true, holiday = true, rooms }) {
  const festive = holiday ? (HOLIDAY_DECOR[scene.id] ?? []).filter((item) => !item.until || !rooms[item.until]) : [];
  const taken = new Set(festive.map((item) => `${item.col},${item.row}`));
  const usual = decor ? (DECOR[scene.id] ?? []).filter((item) => !taken.has(`${item.col},${item.row}`)) : [];
  const sign = scene.id === 'hall' && rooms.parking ? [PARKING_SIGN] : [];
  return [...usual, ...festive, ...sign].filter((item) => decorVisible(item, scene));
}

/** Середины ламп фонарей, px мира: вечером от них свет. */
export function lampLights(items, ts) {
  const { h } = spriteSize({ sprite: 'lamp' });
  return items.filter((item) => item.sprite === 'lamp').map((item) => ({ x: (item.col + 0.5) * ts + (item.dx ?? 0), y: (item.row + 1) * ts - GROUND_INSET - h + 12 }));
}

function spriteSize(item) {
  const asset = EXTRA_SPRITES[item.sprite] ? 'extra' : 'world';
  const rect = EXTRA_SPRITES[item.sprite] ?? WORLD_SPRITES[item.sprite];
  return { asset, rect, w: rect[2] * SPRITE_SCALE, h: rect[3] * SPRITE_SCALE };
}

/** Плакаты на стене: рисуются после пола, под всем остальным. */
export function drawWallDecor(ctx, assets, items, cam, ts) {
  for (const item of items) {
    if (!item.wall) continue;
    const { asset, rect, w, h } = spriteSize(item);
    drawSheetRect(ctx, assets[asset], rect, Math.round(item.col * ts + (ts - w) / 2 - cam.x), Math.round(item.row * ts + (ts - h) / 2 - cam.y));
  }
}

/** Предметы на полу — элементы сортировки по глубине (как оборудование в scene-renderer.js). */
export function groundDecorDrawables(items, ts, { holiday = true } = {}) {
  return items
    .filter((item) => !item.wall)
    .map((item) => {
      const { asset, rect, w, h } = spriteSize(item);
      const bottom = (item.row + 1) * ts - GROUND_INSET;
      return {
        sortY: bottom,
        draw: (ctx, assets, cam) => {
          const x = Math.round(item.col * ts + (ts - w) / 2 + (item.dx ?? 0) - cam.x);
          drawSheetRect(ctx, assets[asset], rect, x, bottom - h - cam.y);
          // Под Новый год на фонаре венок.
          if (holiday && item.sprite === 'lamp') {
            const wreath = WORLD_SPRITES.wreath;
            drawSheetRect(ctx, assets.world, wreath, Math.round(x + (w - wreath[2]) / 2), bottom - h - cam.y + 26, false, 1);
          }
        },
      };
    });
}
