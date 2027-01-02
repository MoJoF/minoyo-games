/** Центр ромба 32×16 до смещения камеры. Допускает дробные координаты при движении.
 * @param {number} x Столбец. @param {number} y Строка. @returns {number[]} Мировые пиксели [u, v]. */
export function project(x, y) {
  return [16 * (x - y), 8 * (x + y)];
}

/** На общей границе выбирает больший индекс. Проверку границ карты выполняет вызывающий код.
 * @param {number} u Горизонталь мира. @param {number} v Вертикаль мира. @returns {number[]} Клетка [x, y]. */
export function unproject(u, v) {
  return [Math.floor(v / 16 + u / 32 + 0.5), Math.floor(v / 16 - u / 32 + 0.5)];
}

/** Ключ отрисовки непересекающихся квадратных оснований, от дальних к ближним.
 * @param {number} x Минимальный столбец. @param {number} y Минимальная строка.
 * @param {number} [size=1] Сторона в клетках. @returns {number} Глубина центра с постоянным сдвигом. */
export function depth(x, y, size = 1) {
  return x + y + size;
}
