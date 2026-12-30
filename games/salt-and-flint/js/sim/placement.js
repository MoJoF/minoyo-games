// Можно ли построить здесь.
import { BUILDINGS, RULES } from '../data/rules.js';
import { BLOCK, footprint, rectDistance } from './grid.js';
import { GROUND, LAND } from './terrain.js';

const NEED = { tree: 'noTrees', rock: 'noRock', iron: 'noIron', salt: 'noSalt', water: 'noWater' };

/**
 * Проверяет место под здание без учёта цены.
 * @param {object} grid - Клетки матча.
 * @param {object[]} buildings - Все здания.
 * @param {string} kind - Что строим.
 * @param {number} x - Верхняя клетка x.
 * @param {number} y - Верхняя клетка y.
 * @param {(side: number) => boolean} foe - Чужая ли это сторона.
 * @param {(cell: number) => boolean} [seen] - Видели ли эту клетку.
 * @returns {string|null} Причина отказа (ключ TEXT.why) или null, если можно.
 */
export function checkPlace(grid, buildings, kind, x, y, foe, seen = () => true) {
  const rule = BUILDINGS[kind], cells = footprint(x, y, rule.size, grid.n), { high } = grid;
  if (cells.length < rule.size * rule.size) return 'outside';
  if (!cells.every(seen)) return 'unseen';
  const line = rule.over ? new Set(buildings.filter((b) => !foe(b.side) && BUILDINGS[b.kind].line && !BUILDINGS[b.kind].flat).map((b) => b.id)) : null;
  for (const c of cells) {
    if (grid.at[c] && line?.has(grid.at[c])) continue;
    if (grid.at[c]) return 'occupied';
    if (grid.block[c] === BLOCK.tree) return 'tree';
    if (grid.block[c] === BLOCK.terrain) return grid.ground[c] === GROUND.water ? 'water' : grid.ground[c] === GROUND.cliff ? 'slope' : 'rock';
    if (grid.ground[c] === GROUND.shallow && kind !== 'road') return 'water';
    if (high[c] !== high[cells[0]]) return 'slope';
    if (rule.soil && grid.land[c] === LAND.sand) return 'noSoil';
  }
  const mx = x + rule.size / 2, my = y + rule.size / 2;
  if (buildings.some((b) => foe(b.side) && rectDistance(mx, my, b.x, b.y, BUILDINGS[b.kind].size) < RULES.enemyGap)) return 'enemy';
  if (rule.near && !hasNear(grid, rule.near.what, mx, my, rule.near.r)) return NEED[rule.near.what];
  return null;
}

/**
 * Есть ли поблизости то, без чего здание не работает.
 * @param {object} grid - Клетки матча.
 * @param {'tree'|'rock'|'iron'|'salt'|'water'} what - Что ищем.
 * @param {number} x - Середина здания x.
 * @param {number} y - Середина здания y.
 * @param {number} radius - На сколько клеток вокруг.
 * @returns {boolean} Нашлось ли.
 */
export function hasNear(grid, what, x, y, radius) {
  const { n, block, ground } = grid;
  for (let j = Math.max(0, Math.floor(y - radius)); j < Math.min(n, y + radius); j++) for (let i = Math.max(0, Math.floor(x - radius)); i < Math.min(n, x + radius); i++) {
    const c = j * n + i; if ((what === 'tree' ? block[c] === BLOCK.tree : ground[c] === GROUND[what] || (what === 'rock' && ground[c] === GROUND.crag)) && (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= radius * radius) return true;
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

/**
 * Вдоль какой оси карты должен смотреть проём ворот, чтобы стена шла поперёк него.
 * @param {(x: number, y: number) => boolean} isWall - Есть ли на клетке стена, частокол, башня или другие ворота.
 * @param {number} x - Верхняя клетка ворот x.
 * @param {number} y - Верхняя клетка ворот y.
 * @returns {'x'|'y'|null} Ось проёма; null, если стены рядом нет или она подходит с двух сторон поровну.
 */
export function gateAxis(isWall, x, y) {
  let alongX = 0, alongY = 0; const side = [0, 1];
  for (const k of side) for (const d of [-1, 2]) { if (isWall(x + d, y + k)) alongX++; if (isWall(x + k, y + d)) alongY++; }
  // Рядом поровну или пусто: смотрим на стену под самими воротами
  if (alongX === alongY) for (const k of side) { if (side.every((i) => isWall(x + i, y + k))) alongX++; if (side.every((i) => isWall(x + k, y + i))) alongY++; }
  return alongX === alongY ? null : alongX > alongY ? 'y' : 'x';
}
