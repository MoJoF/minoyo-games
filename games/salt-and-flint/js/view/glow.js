// Неоновый отсвет зданий на мокрой земле. Пятно заготовлено точками в два пикселя, ступенями и узором, чтобы не выбиваться из пиксельной картинки.
import { BUILDINGS } from '../data/rules.js';
import { BAYER } from './fog.js';
import { HALF_H, HALF_W } from './iso.js';
import { LIGHTS } from './looks.js';
import { SIDES, makeCanvas, rgb } from './sprites.js';

const STEPS = 5, DOT = 2, POWER = 0.34;   // ступеней яркости; сторона точки в пикселях; яркость в середине

/**
 * Яркость отсвета в точке.
 * @param {number} far - Расстояние от середины: 0 в середине, 1 на краю пятна.
 * @param {number} order - Место точки в узоре от 0 до 1.
 * @returns {number} От 0 до 1 ступенями.
 */
export const glowAt = (far, order) => (far >= 1 ? 0 : Math.max(0, Math.min(STEPS, Math.floor((1 - far) ** 1.6 * STEPS + order))) / STEPS);

export function createGlow() {
  const kept = new Map();
  function spot(color, size) {
    const key = color + size; let img = kept.get(key); if (img) return img;
    const w = Math.round(((size + 2.4) * HALF_W * 2) / DOT), h = w >> 1, [r, g, b] = rgb(color); img = makeCanvas(w * DOT, h * DOT); const c = img.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = glowAt(Math.hypot((x + 0.5) / w - 0.5, (y + 0.5) / h - 0.5) * 2, BAYER[(y & 3) * 4 + (x & 3)] / 16); if (v) { c.fillStyle = `rgba(${r},${g},${b},${v * POWER})`; c.fillRect(x * DOT, y * DOT, DOT, DOT); } }
    kept.set(key, img); return img;
  }
  return {
    /** Кладёт отсвет под готовые здания. list — записи из houses.record. */
    draw(c, list, inView, view) {
      c.globalCompositeOperation = 'lighter';
      for (const o of list) { const { h } = o; if (o.road || !h || !h.done || h.old || LIGHTS[h.kind] === undefined || BUILDINGS[h.kind].line || !inView(o, view)) continue; const img = spot(LIGHTS[h.kind] || SIDES[h.side][1], o.size); c.drawImage(img, o.px - img.width / 2, o.py - o.size * HALF_H - img.height / 2); }
      c.globalCompositeOperation = 'source-over';
    },
  };
}
