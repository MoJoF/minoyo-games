// Реплики: командир шлёт только ключ, слова берёт экран из texts.js.
import { TICKS } from '../../data/rules.js';

export const HUSH = 20 * TICKS;   // чаще раза в двадцать секунд командир не говорит

/**
 * Сказать, если командир уже молчал достаточно долго.
 * @param {object} ctx - Ход командира из bots.macro.js.
 * @param {string} key - hello, attack, hurt, broke, breach, hero, help, win, lose.
 * @param {object} [data] - Подробности для экрана.
 * @returns {boolean} Сказано ли.
 */
export function say({ w, side, brain }, key, data = {}) {
  if (w.s.tick < brain.quiet) return false;
  brain.quiet = w.s.tick + HUSH; w.emit('bot:says', { side, key, data }); return true;
}
