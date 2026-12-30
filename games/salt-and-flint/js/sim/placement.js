// Можно ли построить здесь.
import { BUILDINGS, RULES } from '../data/rules.js';
import { BLOCK, footprint, rectDistance } from './grid.js';
import { GROUND } from './terrain.js';

/**
 * Проверяет место под здание без учёта цены.
 * @param {object} grid - Клетки матча.
 * @param {object[]} buildings - Все здания.
 * @param {string} kind - Что строим.
 * @param {number} x - Верхняя клетка x.
 * @param {number} y - Верхняя клетка y.
 * @param {number} side - Кто строит.
 * @returns {string|null} Причина отказа (ключ TEXT.why) или null, если можно.
 */
export function checkPlace(grid, buildings, kind, x, y, side) {
  const rule = BUILDINGS[kind], cells = footprint(x, y, rule.size, grid.n);
  if (cells.length < rule.size * rule.size) return 'outside';
  for (const c of cells) {
    if (grid.at[c]) return 'occupied';
    if (grid.block[c] === BLOCK.tree) return 'tree';
    if (grid.block[c] === BLOCK.terrain) return grid.ground[c] === GROUND.water ? 'water' : 'rock';
    if (grid.ground[c] === GROUND.shallow && kind !== 'road') return 'water';
  }
  const mx = x + rule.size / 2, my = y + rule.size / 2;
  if (buildings.some((b) => b.side !== side && rectDistance(mx, my, b.x, b.y, BUILDINGS[b.kind].size) < RULES.enemyGap)) return 'enemy';
  if (rule.near && !hasTree(grid, mx, my, rule.near)) return 'noTrees';
  return null;
}

/** Есть ли дерево не дальше radius клеток. */
export function hasTree(grid, x, y, radius) {
  const { n, block } = grid;
  for (let j = Math.max(0, Math.floor(y - radius)); j < Math.min(n, y + radius); j++) for (let i = Math.max(0, Math.floor(x - radius)); i < Math.min(n, x + radius); i++) {
    if (block[j * n + i] === BLOCK.tree && (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= radius * radius) return true;
  }
  return false;
}

/**
 * Клетки линии для частокола и дороги: шаги только вбок и вниз, без косых щелей.
 * @param {number[]} a - Начало [x, y].
 * @param {number[]} b - Конец [x, y].
 * @param {number} [limit] - Больше стольких клеток не бывает.
 * @returns {number[][]} Клетки [x, y] по порядку.
 */
export function lineCells(a, b, limit = 48) {
  let [x, y] = a; const cells = [[x, y]], dx = Math.abs(b[0] - x), dy = Math.abs(b[1] - y), sx = Math.sign(b[0] - x), sy = Math.sign(b[1] - y);
  for (let i = 0, j = 0; (i < dx || j < dy) && cells.length < limit;) {
    if (j >= dy || (i < dx && (i + 0.5) * dy <= (j + 0.5) * dx)) { x += sx; i++; } else { y += sy; j++; }
    cells.push([x, y]);
  }
  return cells;
}
