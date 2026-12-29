// Вода: чем выше забрались, тем быстрее прибывает; далеко отставшая — догоняет.

export const START = -70;   // где вода в начале
export const GRACE = 3;     // секунды до начала подъёма

/**
 * Скорость воды.
 *
 * @param {number} water - Высота воды.
 * @param {number} top - Высота самого высокого игрока.
 * @param {number} time - Секунды с начала забега.
 * @returns {number} Единиц в секунду, не меньше 0.
 */
export function waterSpeed(water, top, time) {
  if (time < GRACE) return 0;
  const speed = Math.min(50, 14 + Math.max(0, top) * 0.006);
  return top - water > 460 ? speed + (top - water - 460) * 0.6 : speed;
}
