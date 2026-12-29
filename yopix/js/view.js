// Камера холста: чистые расчёты. Вид { x, y, zoom }: где на экране левый верхний угол рисунка и сколько точек экрана
// занимает один пиксель. Всё в настоящих точках экрана, не в CSS-пикселях, поэтому при целом zoom картинка не мылится.

/** Ступени приближения. Меньше единицы нужны, чтобы большой холст влез в телефон. */
export const ZOOMS = [0.125, 0.25, 0.5, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96];

/** Пиксель рисунка под точкой экрана. Может быть за краем холста. */
export function cellAt(view, x, y) {
  return [Math.floor((x - view.x) / view.zoom), Math.floor((y - view.y) / view.zoom)];
}

/** Следующая ступень приближения: step = 1 ближе, −1 дальше. */
export function nextZoom(zoom, step) {
  const found = step > 0 ? ZOOMS.find((z) => z > zoom + 1e-6) : ZOOMS.findLast((z) => z < zoom - 1e-6);
  return found ?? zoom;
}

/** Ближайшая ступень, не крупнее чем zoom. */
export function snapZoom(zoom) {
  return ZOOMS.findLast((z) => z <= zoom + 1e-6) ?? ZOOMS[0];
}

/** Меняет приближение так, чтобы точка экрана (x, y) осталась на том же месте рисунка. */
export function zoomAt(view, zoom, x, y) {
  const limited = Math.min(ZOOMS.at(-1), Math.max(ZOOMS[0], zoom)), ratio = limited / view.zoom;
  return { x: Math.round(x - (x - view.x) * ratio), y: Math.round(y - (y - view.y) * ratio), zoom: limited };
}

/** Ставит рисунок по центру экрана, самым крупным целым размером, который влезает с полем margin. */
export function fitView(screen, canvas, margin) {
  const room = Math.min((screen.width - margin * 2) / canvas.width, (screen.height - margin * 2) / canvas.height);
  return centerView(screen, canvas, snapZoom(Math.max(room, ZOOMS[0])));
}

/** Ставит рисунок по центру экрана с заданным приближением. */
export function centerView(screen, canvas, zoom) {
  return { x: Math.round((screen.width - canvas.width * zoom) / 2), y: Math.round((screen.height - canvas.height * zoom) / 2), zoom };
}

/** Не даёт увести рисунок с экрана совсем: край остаётся виден хотя бы на keep точек. */
export function keepVisible(view, screen, canvas, keep) {
  const clamp = (at, size, room) => Math.min(room - keep, Math.max(keep - size, at));
  return { zoom: view.zoom, x: clamp(view.x, canvas.width * view.zoom, screen.width), y: clamp(view.y, canvas.height * view.zoom, screen.height) };
}

/** Часть холста, которая видна на экране; null, если не видно ничего. */
export function visibleCells(view, screen, canvas) {
  const [left, top] = cellAt(view, 0, 0), [right, bottom] = cellAt(view, screen.width - 1, screen.height - 1);
  const x = Math.max(0, left), y = Math.max(0, top);
  const width = Math.min(canvas.width, right + 1) - x, height = Math.min(canvas.height, bottom + 1) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

/**
 * Копии рисунка вокруг него самого, когда рисуют без шва.
 * @param {{tileX: boolean, tileY: boolean}} options по каким сторонам повторять
 * @returns {number[][]} левые верхние углы копий, которые видны на экране, в пикселях рисунка; сам рисунок не входит, а совсем крошечный не повторяется
 */
export function tileCorners(view, screen, canvas, { tileX, tileY }) {
  const [left, top] = cellAt(view, 0, 0), [right, bottom] = cellAt(view, screen.width - 1, screen.height - 1);
  const steps = (on, from, to, size) => (on && size * view.zoom >= 8 ? Array.from({ length: Math.floor(to / size) - Math.floor(from / size) + 1 }, (_, i) => (Math.floor(from / size) + i) * size) : [0]);
  return steps(tileY, top, bottom, canvas.height).flatMap((y) => steps(tileX, left, right, canvas.width).map((x) => [x, y])).filter(([x, y]) => x || y);
}

/**
 * Клетка фона под прозрачным: целое число пикселей рисунка, но не мельче 24 CSS-пикселей, чтобы её не путали с самими пикселями.
 * @param {number} zoom точек экрана на пиксель рисунка
 * @param {number} dpr точек экрана в CSS-пикселе
 * @returns {number} сторона клетки в точках экрана
 */
export function checkSize(zoom, dpr) {
  let cells = 1;
  while (cells * zoom < 24 * dpr) cells *= 2;
  return Math.round(cells * zoom);
}
