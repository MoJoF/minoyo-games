// Перевод клеток мира в пиксели рисунка и обратно. Клетка — ромб 64×32.

/** Половина ширины и высоты ромба в пикселях рисунка. */
export const HALF_W = 32, HALF_H = 16;

/**
 * Клетки в пиксели рисунка.
 * @param {number} x - Клетка x.
 * @param {number} y - Клетка y.
 * @returns {[number, number]} Точка в пикселях рисунка; начало — верхний угол карты.
 */
export const toScreen = (x, y) => [(x - y) * HALF_W, (x + y) * HALF_H];

/**
 * Пиксели рисунка в клетки.
 * @param {number} px - Пиксель x.
 * @param {number} py - Пиксель y.
 * @returns {[number, number]} Точка на карте в клетках.
 */
export const toWorld = (px, py) => [(px / HALF_W + py / HALF_H) / 2, (py / HALF_H - px / HALF_W) / 2];

/**
 * Порядок рисования: что дальше от зрителя, рисуется раньше.
 * @param {number} x - Верхняя клетка или точка x.
 * @param {number} y - Верхняя клетка или точка y.
 * @param {number} [size] - Сторона здания, у людей 0.
 * @returns {number} Глубина середины предмета.
 */
export const depthOf = (x, y, size = 0) => x + y + size;
