// Поле расстояний: сколько идти до цели от каждой клетки. Одно поле ведёт весь отряд, поэтому сотня бойцов стоит как один.
import { BLOCK } from './grid.js';
import { GROUND } from './terrain.js';

const SIEGE = 70;   // во сколько «шагов» обходится пролом через чужую постройку: дешевле, чем долгий обход

/**
 * Цена прохода через клетку.
 * @param {object} grid - Клетки матча.
 * @param {number} cell - Номер клетки.
 * @param {number} breaker - Сторона, которая идёт на штурм и может ломать чужое (0 и больше), или -1.
 * @returns {number} Цена; Infinity — не пройти.
 */
export function stepCost(grid, cell, breaker) {
  const block = grid.block[cell];
  if (block === BLOCK.building) return breaker >= 0 && grid.owner[cell] !== breaker + 1 ? SIEGE : Infinity;
  if (block) return Infinity;
  return grid.road[cell] ? 7 : grid.ground[cell] === GROUND.shallow ? 16 : 10;
}

/**
 * Считает поле расстояний до целей (алгоритм Дейкстры с двоичной кучей).
 * @param {object} grid - Клетки матча.
 * @param {number[]} goals - Клетки цели. Сами они могут быть заняты: до них доходят вплотную.
 * @param {number} breaker - Кто идёт на штурм, -1 — никто.
 * @returns {Float64Array} Расстояние каждой клетки, Infinity — не дойти.
 */
export function computeField(grid, goals, breaker = -1) {
  const { n } = grid, dist = new Float64Array(n * n).fill(Infinity), heap = [], keys = [];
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
  while (heap.length) {
    const key = keys[0], c = pop(); if (key > dist[c]) continue;
    const x = c % n, y = (c - x) / n;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const nx = x + i, ny = y + j; if ((!i && !j) || nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const t = ny * n + nx, cost = stepCost(grid, t, breaker); if (cost === Infinity) continue;
      if (i && j && (grid.block[y * n + nx] || grid.block[ny * n + x])) continue;   // угол не срезаем
      const d = key + cost * (i && j ? 1.4142 : 1);
      if (d < dist[t]) { dist[t] = d; push(t, d); }
    }
  }
  return dist;
}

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
    if (i && j && (block[y * n + nx] || block[ny * n + x])) continue;
    low = dist[t]; best = t;
  }
  return best;
}

/** Хранит посчитанные поля, пока карта не изменилась. */
export function createFields(grid, limit = 96) {
  const kept = new Map(); let version = grid.version;
  return {
    /** key — имя цели, goals — функция, которая вернёт её клетки. */
    get(key, goals, breaker = -1) {
      if (version !== grid.version) { kept.clear(); version = grid.version; }
      const name = `${key}|${breaker}`; let field = kept.get(name);
      if (field) kept.delete(name); else field = computeField(grid, goals(), breaker);
      kept.set(name, field); if (kept.size > limit) kept.delete(kept.keys().next().value);
      return field;
    },
  };
}
