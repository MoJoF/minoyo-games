// Арпеджио и перебор: аккорд, рассыпанный по времени.
import { seeded } from './random.js';

/** В каком порядке звучат ноты аккорда. Каждая функция получает число нот и отдаёт порядок номеров на один круг. */
export const ORDERS = {
  up: (n) => range(n), down: (n) => range(n).reverse(), updown: (n) => [...range(n), ...range(n).slice(1, -1).reverse()], downup: (n) => [...range(n).reverse(), ...range(n).slice(1, -1)],
  converge: (n) => range(n).map((i) => (i % 2 ? n - 1 - (i >> 1) : i >> 1)), diverge: (n) => ORDERS.converge(n).reverse(),
  thumb: (n) => range(Math.max(1, n - 1)).flatMap((i) => [0, i + 1 < n ? i + 1 : 0]), pinky: (n) => range(Math.max(1, n - 1)).flatMap((i) => [i, n - 1]),
  skip: (n) => [...range(n).filter((i) => i % 2 === 0), ...range(n).filter((i) => i % 2)], alberti: (n) => (n < 3 ? range(n) : [0, 2, 1, 2]), wave: (n) => range(n).flatMap((i) => (i + 1 < n ? [i, i + 1] : [i])),
};
const range = (n) => Array.from({ length: n }, (_, i) => i);

/**
 * Рассыпает аккорд в арпеджио.
 * @param {number[]} notes - Ноты аккорда снизу вверх.
 * @param {number} beats - Сколько долей звучит аккорд.
 * @param {object} [o] - Рисунок.
 * @param {string} [o.order] - Имя из ORDERS, 'random' или свой порядок номеров через пробел: '0 2 1 3'. Номер больше числа нот уходит на октаву выше, точка это пауза.
 * @param {number} [o.step] - Длина шага в долях: 0.25 это шестнадцатые, 1/3 это триоли.
 * @param {number} [o.octaves] - На сколько октав растянуть.
 * @param {number} [o.gate] - Какую часть шага звучит нота. Больше единицы: ноты наплывают друг на друга.
 * @param {string} [o.mask] - Какие шаги звучат: 'x.xxX.x.'; X громче, o тише. Повторяется по кругу.
 * @param {number|string} [o.seed] - Зерно для order: 'random'.
 * @param {number} [o.from] - С какого шага начать круг: так рисунок не сбивается на новом аккорде.
 * @returns {{ at: number, dur: number, midi: number, vel: number }[]} Ноты: доля начала, длина в долях, высота, сила от 0 до 1.
 */
export function arpeggiate(notes, beats, { order = 'up', step = 0.25, octaves = 1, gate = 0.8, mask = 'x', seed = 1, from = 0 } = {}) {
  const wide = Array.from({ length: octaves }, (_, o) => notes.map((m) => m + 12 * o)).flat(), count = Math.round(beats / step), out = [], rnd = seeded(seed);
  const own = /^[\d.\s]+$/.test(order) ? order.trim().split(/\s+/).map((t) => (t === '.' ? null : Number(t))) : null, circle = own ?? (order === 'random' ? null : ORDERS[order](wide.length));
  for (let i = 0; i < count; i++) {
    const hit = mask[(from + i) % mask.length], k = circle ? circle[(from + i) % circle.length] : Math.floor(rnd() * wide.length); if (hit === '.' || k === null) continue;
    out.push({ at: i * step, dur: step * gate, midi: wide[k % wide.length] + 12 * Math.floor(k / wide.length), vel: hit === 'X' ? 1 : hit === 'o' ? 0.45 : 0.75 });
  }
  return out;
}

/**
 * Удар по струнам: ноты начинаются одна за другой.
 * @param {number[]} notes - Ноты снизу вверх.
 * @param {number} beats - Длина в долях.
 * @param {number} [spread] - Пауза между струнами в долях; отрицательная значит удар сверху вниз.
 * @returns {object[]} Ноты, как у arpeggiate.
 */
export const strum = (notes, beats, spread = 0.03) => (spread < 0 ? [...notes].reverse() : notes).map((midi, i) => ({ at: i * Math.abs(spread), dur: beats - i * Math.abs(spread), midi, vel: 0.8 - i * 0.04 }));
