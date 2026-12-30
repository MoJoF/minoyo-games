// Берег реки: клетки воды угловатые, а рисуется плавная линия. На ход матча не влияет.
import { cellNoise } from '../sim/random.js';
import { grain } from './surface.js';

/** Чем закрашен пиксель у берега. С номера BANK идут сплошные цвета из SHADES. */
export const SHORE = { dry: 1, shallow: 2, deep: 3, bank: 4 };
/** Кромка берега, обрыв посветлее, обрыв в тени, пена — по краям земли из LAND: луг, степь, пески. */
export const SHADES = [
  [[106, 146, 80], [122, 74, 50], [74, 47, 42], [165, 207, 207]],
  [[176, 154, 92], [145, 88, 58], [95, 58, 46], [165, 207, 207]],
  [[242, 220, 170], [201, 160, 102], [176, 138, 85], [165, 207, 207]],
];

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

/** Доли трёх клеток вдоль оси в точке: середина и соседи, всего полторы клетки в каждую сторону. */
function spread(t) { const d = t - Math.floor(t) - 0.5; return [0.5 * (0.5 - d) ** 2, 0.75 - d * d, 0.5 * (0.5 + d) ** 2]; }

/**
 * Насколько точка «в воде»: среднее по клеткам 3×3, поэтому берег идёт плавной линией, а не ступеньками по клеткам.
 * В самой середине клетки её природа сохраняется: суша не выглядит водой, а узкая вода не пропадает.
 *
 * @param {(x: number, y: number) => number} at - 1, если клетка из этой воды, иначе 0.
 * @param {number} x - Точка карты x.
 * @param {number} y - Точка карты y.
 * @returns {number} От 0 до 1; берег там, где значение проходит через 0.5.
 */
export function wetness(at, x, y) {
  const i = Math.floor(x), j = Math.floor(y), wx = spread(x), wy = spread(y); let sum = 0;
  for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) sum += at(i + a - 1, j + b - 1) * wx[a] * wy[b];
  const off = Math.hypot(x - i - 0.5, y - j - 0.5);
  return at(i, j) ? Math.max(sum, 0.62 - off) : Math.min(sum, 0.38 + off);
}

const ripple = (x, y) => (smooth((i, j) => cellNoise(i, j, 63), x * 3, y * 3) - 0.5) * 0.14;   // мелкая неровность линии берега
const shoal = (x, y) => (grain(x, y, 91, 0.9) - 0.5) * 0.34 + (grain(x, y, 93, 0.3) - 0.5) * 0.12;   // извивы края мели
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];   // порядок точек узора перехода 4×4
const ABOVE = 10, ROWS = ABOVE + 32 + 2, COLS = 34;        // берегу нужны строки выше плитки (обрыв), строка ниже и по паре столбцов по бокам
const BANK_TALL = 8, FAR = 26;                              // высота обрывчика; с какого расстояния в пикселях берётся наклон берега

/**
 * Раскладывает плитку 64×32 у берега по пикселям.
 * @param {(x: number, y: number) => number} wet - 1, если в клетке вода или мель.
 * @param {(x: number, y: number) => number} deep - 1, если в клетке глубокая вода.
 * @param {number} cx - Клетка x.
 * @param {number} cy - Клетка y.
 * @returns {Uint8Array} 64·32 чисел из SHORE; номер bank + k означает цвет SHADES[край][k].
 */
export function shoreTile(wet, deep, cx, cy) {
  const out = new Uint8Array(64 * 32), field = new Float32Array(COLS * ROWS), wets = new Uint8Array(COLS * ROWS);
  const spot = (p, j) => [cx + (j + 0.5) / 32 + (p * 2 + 1 - 32) / 64, cy + (j + 0.5) / 32 - (p * 2 + 1 - 32) / 64];   // кромка рисуется парами пикселей, как и вся графика
  for (let j = -ABOVE; j < ROWS - ABOVE; j++) for (let p = -1; p < COLS - 1; p++) {
    const [x, y] = spot(p, j), at = (j + ABOVE) * COLS + p + 1; field[at] = wetness(wet, x, y); wets[at] = field[at] + ripple(x, y) > 0.5 ? 1 : 0;
  }
  /** Смотрит ли берег у точки экрана на зрителя: 1 — обрыв виден целиком, 0 — берег идёт по экрану отвесно или отвернулся. Наклон берётся крупно, чтобы мелкие изгибы не рвали обрыв на штрихи. */
  const facing = (x, y) => {
    const at = (sx, sy) => wetness(wet, x + sy / 32 + sx / 64, y + sy / 32 - sx / 64), gx = at(FAR, 0) - at(-FAR, 0), gy = at(0, FAR) - at(0, -FAR);
    return Math.max(0, Math.min(1, (gy / (Math.hypot(gx, gy) || 1) - 0.6) / 0.22));
  };
  for (let j = 0; j < 32; j++) for (let p = 0; p < 32; p++) {
    const at = (j + ABOVE) * COLS + p + 1, k = p * 2; let code = SHORE.dry;
    if (wets[at]) {
      const [x, y] = spot(p, j), depth = wetness(deep, x, y) + shoal(x, y);
      code = depth > 0.5 + (DITHER[(j & 3) * 4 + (p & 3)] / 16 - 0.47) * 0.22 ? SHORE.deep : SHORE.shallow;
      let far = 1; while (far <= BANK_TALL + 1 && wets[at - far * COLS]) far++;   // сколько пикселей до суши над точкой
      const solid = Math.max(0, Math.min(1, (depth - 0.3) / 0.3)), tall = far <= BANK_TALL + 1 && solid ? Math.round(BANK_TALL * solid * facing(...spot(p, j - far + 1))) : 0;   // к мели обрывчик сходит на нет
      if (tall >= 2 && far <= tall) code = SHORE.bank + (far <= 1 ? 0 : far <= tall / 2 + 1 ? 1 : 2);
      else if ((tall >= 2 && far === tall + 1) || (tall < 2 && far === 1) || !wets[at + COLS] || ((!wets[at - 1] || !wets[at + 1]) && j % 5 < 3)) code = SHORE.bank + 3;
    }
    out[j * 64 + k] = out[j * 64 + k + 1] = code;
  }
  return out;
}
