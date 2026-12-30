// Поле расстояний: сколько идти до цели от каждой клетки. Одно поле ведёт весь отряд, поэтому сотня бойцов стоит как один.
import { BLOCK, isBarred, isCornerBarred } from './grid.js';
import { GROUND, LAND } from './terrain.js';

const SIEGE = 70, STONE = 420;   // во сколько «шагов» обходится пролом через чужое дерево и через камень, если бить его нечем

/**
 * Цена прохода через клетку.
 * @param {object} grid - Клетки матча.
 * @param {number} cell - Номер клетки.
 * @param {number} breaker - Команда, которая идёт на штурм и может ломать чужое (0 и больше), или -1.
 * @param {boolean} [ram] - Есть ли чем бить камень.
 * @returns {number} Цена; Infinity — не пройти.
 */
export function stepCost(grid, cell, breaker, ram = false) {
  const block = grid.block[cell];
  if (block === BLOCK.building) return breaker >= 0 && grid.owner[cell] !== breaker + 1 ? (grid.hard[cell] && !ram ? STONE : SIEGE) : Infinity;
  if (block) return Infinity;
  return grid.road[cell] ? 7 : grid.ground[cell] === GROUND.shallow ? 16 : grid.land[cell] === LAND.sand ? 11 : 10;
}

/**
 * Поле расстояний до целей (алгоритм Дейкстры с двоичной кучей). Считается не сразу, а по мере надобности:
 * reach(cell) доводит расчёт до клетки и отдаёт её расстояние. Работник у склада стоит почти ничего даже на большой карте,
 * а числа те же, что при полном расчёте.
 * @param {object} grid - Клетки матча (вид команды).
 * @param {number[]} goals - Клетки цели. Сами они могут быть заняты: до них доходят вплотную.
 * @param {number} breaker - Команда, которая идёт на штурм, -1 — никто.
 * @param {boolean} ram - Есть ли чем бить камень.
 * @returns {{ dist: Float64Array, reach: (cell: number) => number }} Infinity — не дойти.
 */
export function openField(grid, goals, breaker = -1, ram = false) {
  const { n } = grid, dist = new Float64Array(n * n).fill(Infinity), settled = new Uint8Array(n * n), heap = [], keys = [];
  const push = (cell, key) => {
    let i = heap.length; heap.push(cell); keys.push(key);
    while (i) { const p = (i - 1) >> 1; if (keys[p] <= key) break; heap[i] = heap[p]; keys[i] = keys[p]; i = p; }
    heap[i] = cell; keys[i] = key;
  };
  const pop = () => {
    const top = heap[0], cell = heap.pop(), key = keys.pop(), len = heap.length; if (!len) return top;
    let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= len) break; if (c + 1 < len && keys[c + 1] < keys[c]) c++; if (keys[c] >= key) break; heap[i] = heap[c]; keys[i] = keys[c]; i = c; }
    heap[i] = cell; keys[i] = key; return top;
  };
  for (const g of goals) { dist[g] = 0; push(g, 0); }
  function expand() {
    const key = keys[0], c = pop(); if (settled[c]) return; settled[c] = 1;
    const x = c % n, y = (c - x) / n;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const nx = x + i, ny = y + j; if ((!i && !j) || nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const t = ny * n + nx; if (settled[t]) continue; const cost = stepCost(grid, t, breaker, ram); if (cost === Infinity) continue;
      const h = y * n + nx, v = ny * n + x;
      if (i && j ? grid.block[h] || grid.block[v] || isCornerBarred(grid, c, h, v, t) : isBarred(grid, c, t)) continue;   // угол не срезаем
      const d = key + cost * (i && j ? 1.4142 : 1);
      if (d < dist[t]) { dist[t] = d; push(t, d); }
    }
  }
  return { dist, reach(cell) { while (!settled[cell] && heap.length) expand(); return dist[cell]; } };
}

/** Поле, посчитанное целиком. */
export function computeField(grid, goals, breaker = -1, ram = false) { const f = openField(grid, goals, breaker, ram); f.reach(-1); return f.dist; }

/**
 * Куда шагнуть из клетки, чтобы стать ближе к цели.
 * @param {object} grid - Клетки матча.
 * @param {Float64Array} dist - Поле расстояний.
 * @param {number} cell - Где стоит.
 * @returns {number} Соседняя клетка или -1, если ближе некуда.
 */
export function nextCell(grid, dist, cell) {
  const { n, block } = grid, x = cell % n, y = (cell - x) / n; let best = -1, low = dist[cell];
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const nx = x + i, ny = y + j; if ((!i && !j) || nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
    const t = ny * n + nx; if (dist[t] >= low) continue;
    const h = y * n + nx, v = ny * n + x;
    if (i && j ? block[h] || block[v] || isCornerBarred(grid, cell, h, v, t) : isBarred(grid, cell, t)) continue;
    low = dist[t]; best = t;
  }
  return best;
}

/** Хранит посчитанные поля, пока карта не изменилась. */
export function createFields(grid, limit = 160) {
  const kept = new Map(); let version = grid.version;
  return {
    /** key — имя цели, goals — функция, которая вернёт её клетки. */
    get(key, goals, breaker = -1, ram = false) {
      if (version !== grid.version) { kept.clear(); version = grid.version; }
      const name = `${key}|${breaker}|${ram ? 1 : 0}`; let field = kept.get(name);
      if (field) kept.delete(name); else field = openField(grid, goals(), breaker, ram);
      kept.set(name, field); if (kept.size > limit) kept.delete(kept.keys().next().value);
      return field;
    },
  };
}
