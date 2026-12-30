// Камера: что видно и во сколько раз крупнее. Крупность целая, поэтому пиксели остаются ровными; 0.5 — только взгляд издалека.
import { HALF_H, toScreen, toWorld } from './iso.js';

/**
 * Ступени крупности для экрана.
 * @param {number} ratio - Точек экрана в одном пикселе страницы.
 * @returns {number[]} От мелкой к крупной.
 */
export function zoomLevels(ratio) { const top = Math.max(2, Math.round(2 * ratio)), list = ratio < 1.5 ? [0.5] : []; for (let z = 1; z <= top; z++) list.push(z); return list; }

/**
 * @param {object} relief - Рельеф из createRelief.
 */
export function createCamera(relief) {
  const size = relief.n;
  const cam = {
    x: 0, y: size * HALF_H, zoom: 1, w: 1, h: 1, ratio: 1,
    /** Окно изменилось. Размеры в точках экрана, ratio — сколько их в одном пикселе страницы. */
    resize(w, h, ratio) { const was = cam.zoom / cam.ratio; Object.assign(cam, { w, h, ratio }); cam.zoomTo(was * ratio); },
    /** На ступень крупнее или мельче, точка (sx, sy) остаётся на месте. */
    step(by, sx, sy) { const list = zoomLevels(cam.ratio), i = list.indexOf(cam.zoom); cam.zoomTo(list[Math.max(0, Math.min(list.length - 1, i + by))], sx, sy); },
    /** Ближайшая к zoom ступень. */
    zoomTo(zoom, sx = cam.w / 2, sy = cam.h / 2) {
      const [px, py] = cam.pixel(sx, sy); cam.zoom = zoomLevels(cam.ratio).reduce((best, z) => (Math.abs(z - zoom) <= Math.abs(best - zoom) ? z : best));
      cam.x = px - (sx - cam.w / 2) / cam.zoom; cam.y = py - (sy - cam.h / 2) / cam.zoom; cam.clamp();
    },
    /** Сдвиг на столько точек экрана. */
    pan(dx, dy) { cam.x += dx / cam.zoom; cam.y += dy / cam.zoom; cam.clamp(); },
    lookAt(x, y) { [cam.x, cam.y] = relief.point(x, y); cam.clamp(); },
    /** Середина экрана всегда остаётся над картой. */
    clamp() { let [x, y] = toWorld(cam.x, cam.y); x = Math.max(0, Math.min(size, x)); y = Math.max(0, Math.min(size, y)); [cam.x, cam.y] = toScreen(x, y); },
    /** Точка экрана в пиксель рисунка. */
    pixel: (sx, sy) => [(sx - cam.w / 2) / cam.zoom + cam.x, (sy - cam.h / 2) / cam.zoom + cam.y],
    /** Точка экрана в клетки: с учётом высоты земли. */
    world: (sx, sy) => relief.pick(...cam.pixel(sx, sy)),
    /** Пиксель рисунка в точку экрана. */
    toView: (px, py) => [(px - cam.x) * cam.zoom + cam.w / 2, (py - cam.y) * cam.zoom + cam.h / 2],
    /** Видимая часть в пикселях рисунка: лево, верх, право, низ. */
    view: () => [cam.x - cam.w / 2 / cam.zoom, cam.y - cam.h / 2 / cam.zoom, cam.x + cam.w / 2 / cam.zoom, cam.y + cam.h / 2 / cam.zoom],
  };
  return cam;
}
