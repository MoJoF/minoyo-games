// Замер скорости: одинаковый на всех устройствах спуск к Марсу. Чистые функции, рисует и считает время main.js.
export const DIVE = 12, LOW = 6;            // секунд на спуск и на полёт над грунтом
const TOP = 1.2e7, GROUND = 2;

/**
 * Где камера в этот момент замера.
 *
 * @param {number} t - Секунды от начала.
 * @returns {{high: number, pace: number, over: boolean}} Высота в метрах, скорость вдоль грунта в м/с и закончен ли замер.
 */
export function route(t) { const k = Math.min(1, Math.max(0, t / DIVE)); return { high: Math.exp(Math.log(TOP) + (Math.log(GROUND) - Math.log(TOP)) * k), pace: k < 1 ? 0 : 12, over: t >= DIVE + LOW }; }

/**
 * Итог замера.
 *
 * @param {number[]} frames - Длительности кадров в миллисекундах, хотя бы одна.
 * @returns {{fps: number, worst: number, p99: number}} Средняя частота, самый долгий кадр и граница для 99 из 100.
 */
export function summary(frames) { const s = [...frames].sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0); return { fps: Math.round(1000 * s.length / sum), worst: +s.at(-1).toFixed(1), p99: +s[Math.floor((s.length - 1) * 0.99)].toFixed(1) }; }
