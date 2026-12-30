// Клетки матча: что где стоит и где можно пройти. Строится из состояния матча, в сохранение не входит.
import { BUILDINGS } from '../data/rules.js';
import { isSolid } from './terrain.js';

/** Чем занята клетка. */
export const BLOCK = { free: 0, terrain: 1, tree: 2, building: 3 };

/** Вдоль какой оси карты открыт проём ворот: так хранится в grid.gate, 0 — ворот на клетке нет. */
const PASS = { x: 1, y: 2 };

/**
 * Клетки под зданием.
 * @param {number} x - Верхняя клетка здания x.
 * @param {number} y - Верхняя клетка здания y.
 * @param {number} size - Сторона здания.
 * @param {number} n - Сторона карты.
 * @returns {number[]} Номера клеток. Клетки за краем карты пропускаются.
 */
export function footprint(x, y, size, n) {
  const cells = [];
  for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) if (i >= 0 && j >= 0 && i < n && j < n) cells.push(j * n + i);
  return cells;
}

/**
 * Расстояние от точки до квадрата здания.
 * @param {number} px - Точка x.
 * @param {number} py - Точка y.
 * @param {number} x - Угол квадрата x.
 * @param {number} y - Угол квадрата y.
 * @param {number} size - Сторона; 0 — это просто точка.
 * @returns {number} Расстояние, внутри квадрата 0.
 */
export function rectDistance(px, py, x, y, size) {
  const dx = Math.max(x - px, 0, px - x - size), dy = Math.max(y - py, 0, py - y - size);
  return Math.sqrt(dx * dx + dy * dy);
}

/** Собирает клетки матча по земле, деревьям и зданиям.
 * teams — команда каждой стороны. У каждой команды свой вид (views): в нём её ворота открыты, остальное общее.
 */
export function buildGrid(terrain, trees, buildings, teams) {
  const n = terrain.size, grid = { n, teams, ground: terrain.ground, land: terrain.land, high: terrain.high, block: new Uint8Array(n * n), owner: new Uint8Array(n * n), hard: new Uint8Array(n * n), at: new Int32Array(n * n), road: new Uint8Array(n * n), gate: new Uint8Array(n * n), version: 1, views: [] };
  for (let i = 0; i < n * n; i++) if (isSolid(terrain.ground[i])) grid.block[i] = BLOCK.terrain;
  for (const cell of Object.keys(trees)) grid.block[cell] = BLOCK.tree;
  grid.views = Array.from({ length: Math.max(...teams) + 1 }, () => Object.create(grid, { block: { value: grid.block.slice() } }));
  for (const b of buildings) stamp(grid, b, true);
  return grid;
}

/** Меняет занятость клетки для всех команд. */
export function setBlock(grid, cell, value) { grid.block[cell] = value; for (const v of grid.views) v.block[cell] = value; }

/** Ставит здание на клетки или убирает его. Меняет grid. */
export function stamp(grid, b, on) {
  const rule = BUILDINGS[b.kind], team = grid.teams[b.side];
  for (const c of footprint(b.x, b.y, rule.size, grid.n)) {
    grid.at[c] = on ? b.id : 0; grid.owner[c] = on ? team + 1 : 0; grid.hard[c] = on && rule.stone ? 1 : 0; grid.gate[c] = on && rule.gate ? PASS[rule.gate] : 0;
    if (!rule.open) { setBlock(grid, c, on ? BLOCK.building : BLOCK.free); if (on && rule.gate) grid.views[team].block[c] = BLOCK.free; }
    if (b.kind === 'road') grid.road[c] = on && b.done ? 1 : 0;
  }
  grid.version++;
}

/** Свободна ли точка для ходьбы. */
export const isOpen = (grid, x, y) => x >= 0 && y >= 0 && x < grid.n && y < grid.n && grid.block[Math.floor(y) * grid.n + Math.floor(x)] === BLOCK.free;

/**
 * Стоит ли между соседними по стороне клетками боковая кладка своих ворот. Занятые клетки не в счёт: их и так не пройти.
 * @param {object} grid - Клетки матча (вид команды).
 * @param {number} a - Клетка.
 * @param {number} b - Соседняя клетка: слева, справа, сверху или снизу.
 * @returns {boolean} Да, если пройти мешает кладка.
 */
export function isBarred(grid, a, b) {
  const { gate, at, block } = grid, one = gate[a], two = gate[b];
  if ((!one && !two) || at[a] === at[b] || block[a] || block[b]) return false;
  const way = Math.abs(a - b) === 1 ? PASS.x : PASS.y;
  return (one > 0 && one !== way) || (two > 0 && two !== way);
}

/**
 * Мешает ли кладка ворот шагнуть из клетки наискосок. Мимо угла ворот тоже не срезают.
 * @param {object} grid - Клетки матча (вид команды).
 * @param {number} from - Откуда.
 * @param {number} side - Клетка сбоку от неё по x.
 * @param {number} next - Клетка рядом с ней по y.
 * @param {number} to - Куда.
 * @returns {boolean} Да, если хоть одна из четырёх сторон закрыта.
 */
export function isCornerBarred(grid, from, side, next, to) {
  const { gate } = grid; if (!gate[from] && !gate[side] && !gate[next] && !gate[to]) return false;
  return isBarred(grid, from, side) || isBarred(grid, from, next) || isBarred(grid, side, to) || isBarred(grid, next, to);
}

/**
 * Можно ли сделать короткий шаг, меньше клетки: место свободно, и по дороге нет кладки ворот.
 * @param {object} grid - Клетки матча (вид команды).
 * @param {number} x0 - Откуда x.
 * @param {number} y0 - Откуда y.
 * @param {number} x1 - Куда x.
 * @param {number} y1 - Куда y.
 * @returns {boolean} Можно ли.
 */
export function canStep(grid, x0, y0, x1, y1) {
  if (!isOpen(grid, x1, y1)) return false;
  const { n } = grid, ax = Math.floor(x0), ay = Math.floor(y0), bx = Math.floor(x1), by = Math.floor(y1);
  if (ax === bx && ay === by) return true;
  const a = ay * n + ax, b = by * n + bx;
  return ax !== bx && ay !== by ? !isCornerBarred(grid, a, ay * n + bx, by * n + ax, b) : !isBarred(grid, a, b);
}

/**
 * Можно ли пройти от точки до точки по прямой.
 * @param {object} grid - Клетки матча.
 * @param {number} x0 - Откуда x.
 * @param {number} y0 - Откуда y.
 * @param {number} x1 - Куда x.
 * @param {number} y1 - Куда y.
 * @returns {boolean} Свободен ли весь отрезок с запасом на плечи бойца.
 */
export function isLineOpen(grid, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy), steps = Math.ceil(len * 3);
  if (!steps) return true;
  const sx = (-dy / len) * 0.25, sy = (dx / len) * 0.25; let px = x0, py = y0;
  for (let k = 1; k <= steps; k++) {
    const x = x0 + (dx * k) / steps, y = y0 + (dy * k) / steps;
    if (!canStep(grid, px, py, x, y) || !canStep(grid, x, y, x + sx, y + sy) || !canStep(grid, x, y, x - sx, y - sy)) return false;
    px = x; py = y;
  }
  return true;
}

/**
 * Делит карту на куски, внутри которых можно дойти пешком.
 * @param {object} grid - Клетки матча.
 * @returns {Int32Array} Номер куска для каждой клетки, 0 — клетка занята.
 */
export function labelAreas(grid) {
  const { n, block } = grid, label = new Int32Array(n * n), stack = []; let next = 0;
  for (let s = 0; s < n * n; s++) {
    if (label[s] || block[s]) continue;
    label[s] = ++next; stack.push(s);
    while (stack.length) {
      const c = stack.pop(), x = c % n;
      for (const d of [x > 0 ? -1 : 0, x < n - 1 ? 1 : 0, -n, n]) { const t = c + d; if (d && t >= 0 && t < n * n && !label[t] && !block[t] && !isBarred(grid, c, t)) { label[t] = next; stack.push(t); } }
    }
  }
  return label;
}

/**
 * Ближайшая к точке свободная клетка, если нужно — только из одного куска карты.
 * @param {object} grid - Клетки матча.
 * @param {number} x - Точка x.
 * @param {number} y - Точка y.
 * @param {Int32Array} [label] - Куски карты из labelAreas.
 * @param {number} [area] - Нужный кусок.
 * @returns {number} Номер клетки или -1, если таких нет.
 */
export function nearestOpen(grid, x, y, label, area) {
  const { n, block } = grid, cx = Math.max(0, Math.min(n - 1, Math.floor(x))), cy = Math.max(0, Math.min(n - 1, Math.floor(y)));
  let best = -1, close = Infinity;
  for (let r = 0; r < n; r++) {
    if (r - 1 > Math.sqrt(close)) break;
    for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i += Math.abs(j - cy) === r ? 1 : 2 * r || 1) {
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      const c = j * n + i; if (block[c] || (area && label[c] !== area)) continue;
      const d = (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2; if (d < close) { close = d; best = c; }
    }
  }
  return best;
}
