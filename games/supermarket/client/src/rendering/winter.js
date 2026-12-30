// Новый год на улице (пользователь 2026-12-24: «добавь на улицу новогодние декорации») и парковка на той же площади.
// Сквозь вещи не пройти: их места и основания — game/world/street-decor.js. Ёлка, щит, гирлянды — с настройкой «Новогодние украшения»;
// снег на земле, машины и разметка — всегда. Остальные украшения — в decor.js.

import { DAY_END_MINUTES } from '../game/economy/day-cycle.js';
import { BOARD, GROUND_INSET, TREE } from '../game/world/street-decor.js';
import { TILE } from '../game/world/tile-map.js';
import { drawPixelText } from './pixel-shapes.js';
import { SPRITE_SCALE, WORLD_SPRITES } from './sprite-catalog.js';
import { drawSheetRect, drawSprite, spriteSize } from './sprite-draw.js';

/** Площадь: первая колонка, ряд начала парковки, место машины — колонок и рядов. */
const SQUARE_COL = 27;
const PARKING_ROW = 9;
const STALL_COLS = 3;
const STALL_ROWS = 2;
const STALLS_IN_ROW = 3;
const STALL_COLOR = 'rgba(255, 229, 186, 0.8)';
const CARS = ['car-1', 'car-2', 'car-3', 'car-4'];

/** Огоньки перемигиваются, раз в секунду. */
const BLINKS_PER_SECOND = 1.4;
const blink = (time) => Math.floor(time * BLINKS_PER_SECOND) % 2;

/** Место парковки ли клетка площади. */
const isStall = (row, parking) => parking && row >= PARKING_ROW;

/** Клетка площади: снег или расчищенный асфальт. */
export function drawLotTile(ctx, assets, col, row, x, y, ts, parking) {
  const stall = isStall(row, parking);
  const [bx, by] = WORLD_SPRITES[stall ? 'lot' : 'snow'];
  drawSheetRect(ctx, assets.world, [bx + (col & 1) * 16, by + (row & 1) * 16, 16, 16], x, y);
  if (!stall) {
    // Край снега нависает над дорогой.
    const [ex, ey, ew] = WORLD_SPRITES['snow-edge'];
    if (col === SQUARE_COL) drawSheetRect(ctx, assets.world, [ex, ey + (row & 1) * 16, ew, 16], x - ew * SPRITE_SCALE, y);
    return;
  }
  ctx.fillStyle = STALL_COLOR;
  if ((row - PARKING_ROW) % STALL_ROWS === 0) ctx.fillRect(x, y, ts, 2);
  if ((col - SQUARE_COL) % STALL_COLS === 0 && col !== SQUARE_COL) ctx.fillRect(x, y, 2, ts);
}

/**
 * Машины покупателей: на машине приезжает каждый второй, место — по номеру покупателя.
 * @returns {{ sortY: number, draw: Function }[]}
 */
export function carDrawables(game, map, ts) {
  if (!game.rooms.parking) return [];
  const stalls = STALLS_IN_ROW * Math.floor((map.rows - PARKING_ROW) / STALL_ROWS);
  const cars = new Map();
  for (const { id } of game.customers.customers) {
    const n = Number.parseInt(id.replace(/\D/g, ''), 10) || 0;
    const stall = (n * 5) % stalls;
    if (n % 2 === 0 && !cars.has(stall)) cars.set(stall, CARS[Math.floor(n / 2) % CARS.length]);
  }
  const { w, h } = spriteSize(CARS[0]);
  return [...cars].map(([stall, sprite]) => {
    const x = (SQUARE_COL + (stall % STALLS_IN_ROW) * STALL_COLS) * ts + (STALL_COLS * ts - w) / 2;
    const bottom = (PARKING_ROW + (Math.floor(stall / STALLS_IN_ROW) + 1) * STALL_ROWS) * ts - 8;
    return { sortY: bottom, draw: (ctx, assets, cam) => drawSprite(ctx, assets, sprite, Math.round(x) - cam.x, bottom - h - cam.y) };
  });
}

/** Главная ёлка, поздравление и гирлянды между фонарями площади (фонари — в decor.js). */
const BOARD_TEXT = 'С Новым годом!';
const GARLANDS = [{ col: 27.5, row: 3 }, { col: 31.5, row: 3 }];
/** Верх гирлянды над нижним краем фонаря, px. */
const GARLAND_LIFT = 74;

/** Верхний левый угол предмета, который стоит в клетке. */
function placeOf({ col, row }, id, ts) {
  const { w, h } = spriteSize(id);
  return { x: (col + 0.5) * ts - w / 2, y: (row + 1) * ts - GROUND_INSET - h, w };
}

export function winterDrawables(time, ts) {
  const lit = blink(time);
  const tree = placeOf(TREE, 'fir-big', ts);
  const star = spriteSize('fir-star');
  const board = placeOf(BOARD, 'board', ts);
  return [
    {
      sortY: (TREE.row + 1) * ts - 3, // подарки — перед ёлкой
      draw: (ctx, assets, cam) => {
        const [x, y] = [tree.x - cam.x, tree.y - cam.y];
        drawSprite(ctx, assets, 'fir-big', x, y);
        drawSprite(ctx, assets, `fir-lights-${lit}`, x, y);
        drawSprite(ctx, assets, 'fir-star', x + tree.w / 2 - star.w / 2 + 1, y - star.h + 12);
      },
    },
    {
      sortY: (BOARD.row + 1) * ts - 2,
      draw: (ctx, assets, cam) => {
        const [x, y] = [board.x - cam.x, board.y - cam.y];
        drawSprite(ctx, assets, 'board', x, y);
        drawPixelText(ctx, BOARD_TEXT, x + (board.w - BOARD_TEXT.length * 8) / 2, y + 20, '#fff7f0', null);
      },
    },
    ...GARLANDS.map(({ col, row }) => ({
      sortY: (row + 1) * ts - 2,
      draw: (ctx, assets, cam) => {
        const [x, y] = [col * ts - cam.x, (row + 1) * ts - GARLAND_LIFT - cam.y];
        drawSprite(ctx, assets, 'garland', x, y);
        drawSprite(ctx, assets, `garland-${lit}`, x, y);
      },
    })),
  ];
}

/** Лампочки вдоль витрины: на стене зала, которая смотрит на улицу. */
export function drawStorefront(ctx, assets, map, cam, height, ts, time) {
  const col = 19;
  const lit = blink(time);
  for (let row = Math.floor(cam.y / ts); row * ts < cam.y + height; row += 1) {
    if (map.kindAt(col, row) !== TILE.WALL || map.kindAt(col + 1, row) !== TILE.SIDEWALK) continue;
    for (const half of [0, 1]) {
      const n = row * 2 + half;
      const [sx, sy] = WORLD_SPRITES[(n & 1) === lit ? 'bulbs-on' : 'bulbs-off'];
      drawSheetRect(ctx, assets.world, [sx + (n & 3) * 5, sy, 4, 4], col * ts + 8 - cam.x, row * ts + 4 + half * 16 - cam.y);
    }
  }
}

/** Сумерки на улице: с 18:00 темнеет, к 22:00 — темнее всего. 0…1. */
const DUSK_FROM_MINUTES = 18 * 60;

export function duskOf(day) {
  return Math.max(0, Math.min(1, (day.minutes - DUSK_FROM_MINUTES) / (DAY_END_MINUTES - DUSK_FROM_MINUTES)));
}

/** Свет вечером: фонари (место — середина лампы) и ёлка. */
export function drawStreetLights(ctx, assets, dusk, lamps, holiday, time, cam, width, height, ts) {
  if (dusk <= 0) return;
  const lights = lamps.map(({ x, y }) => ({ x, y, r: 72, color: '255, 214, 140', power: 0.5 }));
  if (holiday) lights.push({ x: (TREE.col + 0.5) * ts, y: TREE.row * ts - 40, r: 130, color: '255, 190, 130', power: 0.24 });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const { x, y, r, color, power } of lights) {
    const [cx, cy] = [x - cam.x, y - cam.y];
    if (cx + r < 0 || cy + r < 0 || cx - r > width || cy - r > height) continue;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    glow.addColorStop(0, `rgba(${color}, ${(power * dusk).toFixed(3)})`);
    glow.addColorStop(1, `rgba(${color}, 0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  // Огоньки ёлки не темнеют вместе с улицей.
  if (holiday) {
    const tree = placeOf(TREE, 'fir-big', ts);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = dusk;
    drawSprite(ctx, assets, `fir-lights-${blink(time)}`, tree.x - cam.x, tree.y - cam.y);
  }
  ctx.restore();
}
