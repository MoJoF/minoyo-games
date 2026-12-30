// Случайность, которую можно повторить: состояние хранится в матче, поэтому одинаковые матчи идут одинаково.

/**
 * Следующее случайное число.
 * @param {number} state - Целое состояние генератора.
 * @returns {[number, number]} Число от 0 до 1 (не включая 1) и новое состояние.
 */
export function nextRandom(state) {
  const next = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

/**
 * Постоянный «шум» клетки: одно и то же число для одной и той же клетки.
 * @param {number} x - Клетка по x.
 * @param {number} y - Клетка по y.
 * @param {number} seed - Зерно карты.
 * @returns {number} Число от 0 до 1.
 */
export function cellNoise(x, y, seed) {
  let h = Math.imul(x + 101, 374761393) ^ Math.imul(y + 57, 668265263) ^ Math.imul(seed + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
