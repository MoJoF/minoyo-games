// Камера: откуда смотрим и что попадает в кадр. Чистые функции.
import { cross, mix, unit } from '../core/vector.js';

/**
 * Собирает камеру.
 *
 * @param {number[]} eye - Место в метрах от центра тела.
 * @param {number[]} ahead - Куда смотрим, единичный вектор.
 * @param {number[]} up - Где верх; не должен совпадать с ahead.
 * @param {number} tall - Тангенс половины угла обзора по высоте.
 * @param {number} aspect - Ширина кадра, делённая на высоту.
 * @returns {{eye: number[], ahead: number[], right: number[], top: number[], tx: number, ty: number, planes: number[][]}}
 *   Оси кадра, тангенсы половин углов и четыре боковые плоскости обзора нормалями внутрь.
 */
export function makeCamera(eye, ahead, up, tall, aspect) {
  const right = unit(cross(ahead, up)), top = cross(right, ahead), ty = tall, tx = tall * aspect;
  return { eye, ahead, right, top, tx, ty, planes: [unit(mix(ahead, tx, right, 1)), unit(mix(ahead, tx, right, -1)), unit(mix(ahead, ty, top, 1)), unit(mix(ahead, ty, top, -1))] };
}

/** Угол обзора: на узком стоячем экране шире, чтобы по бокам было видно не меньше. */
export const tallFor = (aspect) => 0.68 / Math.max(0.55, Math.min(1, aspect));

/**
 * Матрица для видеокарты: глубина обратная, без дальней границы. Места уже относительно камеры.
 *
 * @param {{ahead: number[], right: number[], top: number[], tx: number, ty: number}} camera - Камера из makeCamera.
 * @param {number} near - Ближняя граница в метрах.
 * @param {boolean} reversed - Умеет ли видеокарта обратную глубину; если нет, глубину пишет шейдер.
 * @returns {Float32Array} Матрица 4×4 по столбцам.
 */
export function projection({ ahead, right, top, tx, ty }, near, reversed) {
  const m = new Float32Array(16);
  for (let c = 0; c < 3; c++) { m[c * 4] = right[c] / tx; m[c * 4 + 1] = top[c] / ty; m[c * 4 + 2] = reversed ? 0 : ahead[c]; m[c * 4 + 3] = ahead[c]; }
  m[14] = reversed ? near : -near; return m;
}
