// Качество картинки: три уровня и подбор под устройство. Чистые функции.

/** scale — доля точек экрана, most — предел плотности точек, steps — шаги атмосферы, sharp — подробность рельефа, shadow — сторона карты теней. */
export const LEVELS = { low: { scale: 0.65, most: 1.5, steps: 6, sharp: 1.2, shadow: 1024 }, mid: { scale: 0.8, most: 2, steps: 8, sharp: 1.5, shadow: 1024 }, high: { scale: 1, most: 2, steps: 10, sharp: 2, shadow: 2048 } };
const ORDER = ['low', 'mid', 'high'];

/**
 * Уровень для автоматического качества. Только вниз: возвращаться наверх нельзя, иначе картинка будет прыгать туда и обратно.
 *
 * @param {string} level - Текущий уровень.
 * @param {number[]} frames - Длительности последних кадров в миллисекундах.
 * @returns {string} Тот же уровень или на один ниже, если половина кадров дольше 1/45 секунды.
 */
export function settle(level, frames) {
  if (frames.length < 60) return level;
  const middle = [...frames].sort((a, b) => a - b)[frames.length >> 1];
  return middle > 1000 / 45 ? ORDER[Math.max(0, ORDER.indexOf(level) - 1)] : level;
}
