// Где поставить постройку и как провести к ней дорогу.
import { BUILDINGS } from '../../data/rules.js';
import { BLOCK, footprint, nearestOpen } from '../grid.js';
import { lineCells } from '../placement.js';

const REACH = 22;        // дальше стольких клеток от середины штаба не строим
const TRIES = 260;       // столько мест проверяется за один ход: остальные в следующий
const GROVE = 7;         // лесорубу и охотнику нужна роща, а не одинокое дерево

let spiral = null;       // пересчитываемый кэш, на исход не влияет
/**
 * Сдвиги вокруг точки по удалению от неё.
 * @returns {number[][]} Пары [dx, dy].
 */
export function offsets() {
  if (spiral) return spiral;
  spiral = [];
  for (let dy = -REACH; dy <= REACH; dy++) for (let dx = -REACH; dx <= REACH; dx++) spiral.push([dx, dy]);
  return spiral.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1] || a[1] - b[1] || a[0] - b[0]);
}

/**
 * Сколько клеток с деревьями в круге.
 * @param {object} grid - Клетки матча.
 * @param {number} x - Середина x.
 * @param {number} y - Середина y.
 * @param {number} r - Радиус.
 * @param {number} enough - Дальше не считать.
 * @returns {number} Деревьев, не больше enough.
 */
export function treesAround(grid, x, y, r, enough) {
  const { n, block } = grid; let found = 0;
  for (let j = Math.max(0, Math.floor(y - r)); j < Math.min(n, y + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i < Math.min(n, x + r); i++) {
    if (block[j * n + i] === BLOCK.tree && (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= r * r && ++found >= enough) return found;
  }
  return found;
}

/** Свободны ли клетки вокруг: между постройками остаётся проход. Дороги не мешают. */
function roomy(grid, x, y, size) {
  const { n, at, road } = grid;
  for (let j = y - 1; j <= y + size; j++) for (let i = x - 1; i <= x + size; i++) {
    if (i < 0 || j < 0 || i >= n || j >= n) continue;
    const c = j * n + i; if (at[c] && !road[c]) return false;
  }
  return true;
}

/**
 * Ищет место под постройку, начиная от штаба. Поиск режется на куски и продолжается в следующий ход.
 * @param {object} ctx - Ход командира.
 * @param {string} kind - Что строим.
 * @returns {number[]|null} Клетка [x, y]; null — пока не нашли или места нет (тогда brain.fail[kind]).
 */
export function findSite(ctx, kind) {
  const { w, side, brain, place, keep, reserved } = ctx, v = w.view(side), { grid } = v, { n } = grid, rule = BUILDINGS[kind], all = offsets(), areas = v.areas(), home = areas[ctx.door];
  const bx = keep.x + 2 - (rule.size >> 1), by = keep.y + 2 - (rule.size >> 1), woody = rule.near?.what === 'tree';
  let at = brain.seek?.kind === kind ? brain.seek.at : 0, tried = 0;
  for (; at < all.length && tried < TRIES; at++) {
    const x = bx + all[at][0], y = by + all[at][1];
    if (x < 1 || y < 1 || x + rule.size >= n || y + rule.size >= n) continue;
    const c = y * n + x; if (grid.at[c] || grid.block[c]) continue;                                  // дешёвый отсев до полной проверки
    tried++;
    if (footprint(x, y, rule.size, n).some((k) => reserved.has(k)) || !roomy(grid, x, y, rule.size)) continue;
    if (areas[(y + rule.size) * n + x] !== home && areas[c - 1] !== home && areas[c - n] !== home && areas[c + rule.size] !== home) continue;
    if (place(kind, x, y)) continue;
    if (woody && treesAround(grid, x + rule.size / 2, y + rule.size / 2, rule.near.r, GROVE) < GROVE && all[at][0] ** 2 + all[at][1] ** 2 < 17 * 17) continue;
    brain.seek = null; return [x, y];
  }
  if (at < all.length) { brain.seek = { kind, at }; return null; }
  brain.seek = null; brain.fail[kind] = w.s.tick + 2400; return null;
}

/**
 * Вышка на краю разведанного: когда месторождения ещё не видно.
 * @param {object} ctx - Ход командира.
 * @param {number} turn - Номер вышки: от него зависит, в какую сторону смотреть.
 * @returns {boolean} Заложена ли.
 */
export function buildOutpost(ctx, turn) {
  const { keep, command, place, reserved, w, side } = ctx, n = w.grid.n, ways = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
  const [dx, dy] = ways[(turn * 3 + side) % ways.length];
  for (let d = 12; d >= 8; d--) {
    const x = keep.x + 2 + dx * d, y = keep.y + 2 + dy * d;
    if (x < 1 || y < 1 || x >= n - 1 || y >= n - 1 || reserved.has(y * n + x) || place('lookout', x, y)) continue;
    return command({ t: 'build', kind: 'lookout', cells: [[x, y]] }).ok;
  }
  return false;
}

/**
 * Прокладывает дорогу от постройки к штабу: по ней груз несут быстрее.
 * @param {object} ctx - Ход командира.
 * @param {object} b - Своя постройка.
 */
export function buildRoad(ctx, b) {
  const { w, side, keep, command, place, reserved } = ctx, g = w.view(side).grid, n = g.n, size = BUILDINGS[b.kind].size;
  const from = nearestOpen(g, b.x + size / 2, b.y + size + 0.5), to = nearestOpen(g, keep.x + 2, keep.y + 4.5);
  const cells = lineCells([from % n, Math.floor(from / n)], [to % n, Math.floor(to / n)], 16).filter(([x, y]) => !reserved.has(y * n + x) && !place('road', x, y));
  if (cells.length) command({ t: 'build', kind: 'road', cells });
}
