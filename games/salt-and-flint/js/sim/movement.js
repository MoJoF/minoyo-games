// Ходьба: шаг к цели, обход препятствий, толкотня.
import { RULES, TICKS } from '../data/rules.js';
import { canStep, isLineOpen, isOpen, nearestOpen } from './grid.js';
import { nextCell } from './field.js';
import { GROUND, LAND } from './terrain.js';

const DIRECT = 12;       // ближе этого идём к точке напрямую, если путь чист
const BODY = 0.55;       // ближе друг к другу люди не стоят

/**
 * Как меняется скорость на клетке.
 * @param {object} grid - Клетки матча.
 * @param {number} cell - Номер клетки.
 * @returns {number} Множитель скорости.
 */
export const groundSpeed = (grid, cell) => (grid.road[cell] ? RULES.roadSpeed : grid.ground[cell] === GROUND.shallow ? RULES.shallowSpeed : grid.land[cell] === LAND.sand ? RULES.sandSpeed : 1);

/** Делает шаг к точке, скользя вдоль препятствий. Меняет u. Возвращает true, если дошёл. */
export function stepTo(grid, u, x, y, speed) {
  const dx = x - u.x, dy = y - u.y, d = Math.sqrt(dx * dx + dy * dy); if (d < 1e-6) return true;
  const inside = isOpen(grid, u.x, u.y), step = Math.min(d, (speed / TICKS) * (inside ? groundSpeed(grid, Math.floor(u.y) * grid.n + Math.floor(u.x)) : 1));
  const mx = (dx / d) * step, my = (dy / d) * step;
  u.act = 'walk'; u.lx = dx / d; u.ly = dy / d;
  if (!inside || canStep(grid, u.x, u.y, u.x + mx, u.y + my)) { u.x += mx; u.y += my; }
  else if (canStep(grid, u.x, u.y, u.x + mx, u.y)) u.x += mx;
  else if (canStep(grid, u.x, u.y, u.x, u.y + my)) u.y += my;
  return d <= step + 1e-6;
}

/**
 * Ведёт человека к цели на один шаг матча. Меняет u.
 * @param {object} w - Мир матча.
 * @param {object} u - Кто идёт.
 * @param {{key: string, x: number, y: number, size: number, cells: () => number[]}} goal - Цель: точка (size 0) или квадрат здания.
 * @param {number} speed - Клеток в секунду.
 * @param {number} [breaker] - Команда, если идёт на штурм.
 * @param {boolean} [ram] - Есть ли чем бить камень.
 * @returns {number} 0 — идёт, -1 — дороги нет, больше нуля — номер чужого здания, которое стоит на пути.
 */
export function travel(w, u, goal, speed, breaker = -1, ram = false) {
  const { grid, fields } = w.view(u.side), dx = goal.x - u.x, dy = goal.y - u.y;
  if (!goal.size && dx * dx + dy * dy < DIRECT * DIRECT && isLineOpen(grid, u.x, u.y, goal.x, goal.y)) { stepTo(grid, u, goal.x, goal.y, speed); return 0; }
  const cell = Math.floor(u.y) * grid.n + Math.floor(u.x), field = fields.get(goal.key, goal.cells, breaker, ram); field.reach(cell); const next = nextCell(grid, field.dist, cell);
  if (next < 0) { if (!isOpen(grid, u.x, u.y)) leave(grid, u, speed); return -1; }
  const wall = grid.at[next];
  if (grid.block[next] && breaker >= 0 && wall && grid.owner[next] !== breaker + 1) return wall;
  stepTo(grid, u, (next % grid.n) + 0.5, Math.floor(next / grid.n) + 0.5, speed);
  return 0;
}

/** Выводит человека с клетки, которую заняли. Меняет u. */
export function leave(grid, u, speed) {
  const c = nearestOpen(grid, u.x, u.y); if (c >= 0) stepTo(grid, u, (c % grid.n) + 0.5, Math.floor(c / grid.n) + 0.5, speed);
}

/** Раздвигает людей, которые стоят слишком тесно. Меняет их места. */
export function separate(w) {
  for (const u of w.s.units) for (const o of w.near(u.x, u.y, BODY)) {
    if (o.id <= u.id) continue;
    let dx = o.x - u.x, dy = o.y - u.y, d = Math.sqrt(dx * dx + dy * dy); if (d >= BODY) continue;
    if (d < 1e-3) { dx = (u.id * 7) % 5 - 2 || 1; dy = (o.id * 3) % 5 - 2; d = Math.sqrt(dx * dx + dy * dy); }
    const push = Math.min(0.06, (BODY - Math.min(d, BODY)) * 0.3) / d, mine = w.view(u.side).grid, his = w.view(o.side).grid;
    if (canStep(mine, u.x, u.y, u.x - dx * push, u.y - dy * push)) { u.x -= dx * push; u.y -= dy * push; }
    if (canStep(his, o.x, o.y, o.x + dx * push, o.y + dy * push)) { o.x += dx * push; o.y += dy * push; }
  }
}
