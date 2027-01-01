// Случайность с зерном: одно зерно всегда даёт одну и ту же музыку.

/**
 * Ряд случайных чисел.
 * @param {number|string} seed - Зерно: число или любое слово.
 * @returns {() => number} Функция, которая каждый раз даёт новое число от 0 до 1.
 */
export function seeded(seed) {
  let s = typeof seed === 'number' ? seed | 0 : [...String(seed)].reduce((h, ch) => Math.imul(h ^ ch.codePointAt(0), 16777619), 2166136261) | 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Один из списка. */
export const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
/** Один из списка [значение, вес]. */
export function weighted(rnd, list) { let r = rnd() * list.reduce((a, [, w]) => a + w, 0); for (const [v, w] of list) { r -= w; if (r < 0) return v; } return list.at(-1)[0]; }
