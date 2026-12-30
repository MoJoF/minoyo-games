// Берег реки: клетки воды угловатые, а рисуется плавная линия. На ход матча не влияет.
import { cellNoise } from '../sim/random.js';

/** Чем закрашен пиксель у берега. С номера BANK идут сплошные цвета из SHADES. */
export const SHORE = { dry: 1, shallow: 2, deep: 3, bank: 4 };
/** Кромка травы, обрыв посветлее, обрыв в тени, пена. */
export const SHADES = [[106, 146, 80], [122, 74, 50], [74, 47, 42], [165, 207, 207]];

/**
 * Плавное значение между серединами клеток.
 * @param {(x: number, y: number) => number} at - Значение клетки.
 * @param {number} x - Точка карты x.
 * @param {number} y - Точка карты y.
 * @returns {number} Среднее четырёх ближних клеток с учётом расстояния.
 */
export function smooth(at, x, y) {
  const i = Math.floor(x - 0.5), j = Math.floor(y - 0.5), u = x - 0.5 - i, v = y - 0.5 - j;
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

const ripple = (x, y) => (smooth((i, j) => cellNoise(i, j, 63), x * 3, y * 3) - 0.5) * 0.36;   // лёгкая неровность линии

/**
 * Раскладывает плитку 64×32 у берега по пикселям.
 * @param {(x: number, y: number) => number} wet - 1, если в клетке вода или мель.
 * @param {(x: number, y: number) => number} deep - 1, если в клетке глубокая вода.
 * @param {number} cx - Клетка x.
 * @param {number} cy - Клетка y.
 * @returns {Uint8Array} 64·32 чисел из SHORE; номер bank + k означает цвет SHADES[k].
 */
export function shoreTile(wet, deep, cx, cy) {
  const out = new Uint8Array(64 * 32), point = (i, j) => [cx + (j + 0.5) / 32 + (i + 0.5 - 32) / 64, cy + (j + 0.5) / 32 - (i + 0.5 - 32) / 64];
  const isWet = (i, j) => { const [x, y] = point(i, j); return smooth(wet, x, y) + ripple(x, y) > 0.5; }, isDeep = (i, j) => { const [x, y] = point(i, j); return smooth(deep, x, y) + ripple(x + 40, y) > 0.5; };
  for (let j = 0; j < 32; j++) for (let i = 0; i < 64; i++) {
    const k = i >> 1 << 1; let code;                                  // кромка рисуется парами пикселей, как и вся графика
    if (!isWet(k, j)) code = SHORE.dry;
    else if (!isDeep(k, j)) code = !isWet(k, j - 1) || !isWet(k, j + 1) ? SHORE.bank + 3 : SHORE.shallow;
    else if (!isWet(k, j - 1)) code = SHORE.bank; else if (!isWet(k, j - 4)) code = SHORE.bank + 1; else if (!isWet(k, j - 7)) code = SHORE.bank + 2;
    else code = (!isWet(k, j - 8) || !isWet(k, j + 1)) && (k * 5 + j) % 7 ? SHORE.bank + 3 : SHORE.deep;
    out[j * 64 + i] = code;
  }
  return out;
}
