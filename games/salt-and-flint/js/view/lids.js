// Верх зданий над туманом. Туман лежит по клеткам земли, а высокий дом закрывает собой и клетки, которых никто не видел: здесь эта часть рисуется заново.
import { SIGHT } from './eyes.js';
import { DIM } from './fog.js';
import { HALF_H } from './iso.js';
import { makeCanvas } from './sprites.js';

const PAD = 10;      // запас вокруг рисунка: колья стройки
const SHARPEN = 3;   // сколько раз маска умножается на себя: полупрозрачная память исчезает, чёрное остаётся

/**
 * Закрывает ли рисунок здания клетки, которых никто не видел.
 * @param {Uint8Array} levels - Уровни клеток из createEyes.
 * @param {number} n - Сторона карты.
 * @param {{ x: number, y: number, size: number, h: number }} place - Верхняя клетка здания, его сторона и высота рисунка в пикселях.
 * @param {number} most - Самая большая высота земли в пикселях.
 * @returns {boolean} Да, если хоть одна такая клетка есть.
 */
export function overDark(levels, n, { x, y, size, h }, most) {
  const far = Math.max(0, x + y - Math.ceil((h + most) / HALF_H)), near = Math.min(2 * n - 2, x + y + size * 2 + 1);
  for (let k = far; k <= near; k++) for (let u = x - y - size - 1; u <= x - y + size + 1; u++) {
    if ((k + u) & 1) continue; const cx = (k + u) / 2, cy = (k - u) / 2;
    if (cx < 0 || cy < 0 || cx >= n || cy >= n || levels[cy * n + cx] === SIGHT.never) return true;
  }
  return false;
}

/**
 * @param {object} relief - Рельеф из createRelief.
 * @param {object} eyes - Глаза игрока.
 * @param {object} fog - Туман из createFog.
 * @param {object} houses - Рисование зданий из createHouses.
 */
export function createLids(relief, eyes, fog, houses) {
  const kept = new Map();
  /** Рисунок здания, от которого осталось только то, что лежит на чёрном. */
  function bake(o, spin, wave, old) {
    const w = o.img.width + PAD * 2, h = o.img.height + PAD * 2, left = o.left - PAD, top = o.top - PAD, canvas = old?.canvas.width === w && old.canvas.height === h ? old.canvas : makeCanvas(w, h), mask = makeCanvas(w, h), g = canvas.getContext('2d'), m = mask.getContext('2d');
    m.imageSmoothingEnabled = false; m.translate(-left, -top); fog.lay(m, [left, top, left + w, top + h]); m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'destination-in'; for (let i = 0; i < SHARPEN; i++) m.drawImage(mask, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.translate(-left, -top); houses.draw(g, o, spin, wave); g.setTransform(1, 0, 0, 1, 0, 0);
    if (o.h.old) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = DIM; g.fillRect(0, 0, w, h); }
    g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0); return { canvas, left, top };
  }
  return {
    /** Дорисовывает поверх тумана здания, которые он срезал. Зовётся сразу после тумана. */
    draw(c, shown, spin, wave) {
      const used = new Set();
      for (const o of shown) {
        const { h } = o; if (!overDark(eyes.levels, eyes.n, { x: h.x, y: h.y, size: o.size, h: o.img.height }, relief.most)) continue;
        const key = `${fog.version}|${h.old ? 0 : spin}|${h.old ? 0 : wave}|${h.work}|${h.done}|${!!h.old}`; let lid = kept.get(h.id);
        if (lid?.key !== key) { lid = { ...bake(o, spin, wave, lid), key }; kept.set(h.id, lid); }
        used.add(h.id); c.drawImage(lid.canvas, lid.left, lid.top);
      }
      for (const id of kept.keys()) if (!used.has(id)) kept.delete(id);
    },
  };
}
