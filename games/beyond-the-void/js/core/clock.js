// Время игры: правила считаются ровными шагами, картинка рисуется когда успевает.

/** Шаг правил в секундах. */
export const STEP = 1 / 60;
/** Больше стольких шагов за кадр не догоняем: после паузы вкладки игра продолжит с места, а не промотает минуту. */
export const MOST = 5;

/**
 * Сколько шагов правил сделать в этом кадре.
 *
 * @param {number} rest - Остаток времени с прошлого кадра, секунды.
 * @param {number} passed - Сколько прошло с прошлого кадра, секунды.
 * @returns {{steps: number, rest: number, blend: number}} Число шагов, новый остаток и доля от 0 до 1,
 *   на которую картинка сдвинута от прошлого шага к следующему.
 */
export function advance(rest, passed) {
  const total = rest + (Number.isFinite(passed) && passed > 0 ? passed : 0), due = Math.floor(total / STEP + 1e-9), steps = Math.min(due, MOST), left = due > MOST ? 0 : Math.max(0, total - due * STEP);
  return { steps, rest: left, blend: Math.min(1, left / STEP) };
}
