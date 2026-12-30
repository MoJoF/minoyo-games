// Геймпад: какой он и что с него читается. Чистые функции.

/** Марка по названию из браузера: от неё зависят подписи кнопок. */
export const brandOf = (id = '') => (/045e|xbox|xinput/i.test(id) || !/054c|dualsense|dualshock|playstation|wireless controller|\bps[345]\b/i.test(id) ? 'xbox' : 'ps');

/**
 * Мёртвая зона: стик, который чуть сбит, стоит на месте, а дальше ход плавный с нуля.
 *
 * @param {number} x - Ось от −1 до 1.
 * @param {number} y - Ось от −1 до 1.
 * @param {number} [zone] - Радиус мёртвой зоны.
 * @returns {number[]} Поправленные x и y.
 */
export function dead(x, y, zone = 0.16) { const l = Math.hypot(x, y); if (!(l > zone)) return [0, 0]; const k = Math.min(1, (l - zone) / (0.95 - zone)) / l; return [x * k, y * k]; }

/**
 * Что нажато на геймпаде.
 *
 * @param {{axes: number[], buttons: {pressed: boolean, value: number}[]}} pad - Геймпад из Gamepad API.
 * @returns {{move: number[], look: number[], down: boolean[]}} Левый стик (вверх это +y), правый стик и кнопки.
 */
export function readPad(pad) { const [x, y] = dead(pad.axes[0] ?? 0, pad.axes[1] ?? 0), [lx, ly] = dead(pad.axes[2] ?? 0, pad.axes[3] ?? 0); return { move: [x, -y], look: [lx, -ly], down: pad.buttons.map((b) => b.pressed || b.value > 0.5) }; }
