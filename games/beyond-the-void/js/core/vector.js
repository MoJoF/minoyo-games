// Векторы [x, y, z] в обычных числах двойной точности. Входные массивы не меняются.
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Вектор длины 1 в ту же сторону; нулевой остаётся нулевым. */
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** a × ka + b × kb. */
export const mix = (a, ka, b, kb) => [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
export const clamp = (v, low, high) => (v < low ? low : v > high ? high : v);
/** Часть вектора a поперёк единичного n, длиной 1. */
export const across = (a, n) => unit(mix(a, 1, n, -dot(a, n)));
