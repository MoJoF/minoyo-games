// Свободный полёт наблюдателя вокруг тела: горизонт всегда ровный, скорость растёт с высотой.
// На этапе 4 его место займёт корабль с настоящей физикой. Чистые функции: состояние не меняется, возвращается новое.
import { across, clamp, cross, mix, unit } from '../core/vector.js';
import { BODIES } from '../data/bodies.js';
import { CAMP } from '../data/camp.js';

export const LOWEST = 2, HIGHEST = 2e7;
const STEEP = 1.5;       // дальше вверх или вниз не наклоняемся: у самой вертикали горизонт теряет смысл

/**
 * Начало полёта: в 24 метрах от корабля, лицом к нему.
 *
 * @returns {{up: number[], ahead: number[], pitch: number, high: number, pace: number[]}} up — направление от центра тела,
 *   ahead — курс вдоль поверхности, pitch — наклон взгляда от горизонта в радианах, high — высота над грунтом в метрах,
 *   pace — скорость вбок, вперёд и вверх в долях полной.
 */
export const start = () => { const { up: ship, body } = CAMP, away = across([-0.1, -0.95, 0.25], ship), up = unit(mix(ship, 1, away, 24 / BODIES[body].terrain.radius)); return { up, ahead: across(mix(away, -1, up, 0), up), pitch: 0, high: 5, pace: [0, 0, 0] }; };

/**
 * Насколько видимый край тела ниже ровной линии взгляда: на грунте 0, далеко в космосе почти прямой угол.
 * Взгляд считаем от него, поэтому при подъёме планета не уходит из кадра.
 */
export const dip = (high, radius) => Math.acos(radius / (radius + high));

/** Повернуть взгляд: yaw вправо, pitch вверх, радианы. radius — радиус тела в метрах. */
export function look(s, yaw, pitch, radius) {
  const side = cross(s.ahead, s.up);
  return { ...s, ahead: across(mix(s.ahead, Math.cos(yaw), side, Math.sin(yaw)), s.up), pitch: clamp(s.pitch + pitch, dip(s.high, radius) - STEEP, STEEP) };
}

/** Полная скорость в метрах в секунду на этой высоте. */
export const topSpeed = (high, fast) => Math.max(6, high * 0.15) * (fast ? 4 : 1);

/** Во сколько раз за секунду меняется высота на полном ходу, показатель степени. */
const climb = (fast) => (fast ? 2.2 : 0.9);

/** Скорость сейчас в метрах в секунду: вдоль поверхности и по высоте вместе. */
export const speedOf = (s, fast) => Math.hypot(topSpeed(s.high, fast) * Math.min(1, Math.hypot(s.pace[0], s.pace[1])), s.high > LOWEST && s.high < HIGHEST ? s.high * s.pace[2] * climb(fast) : 0);

/**
 * Один шаг полёта.
 *
 * @param {object} s - Состояние из start.
 * @param {{x: number, y: number, lift: number, fast: boolean}} wish - Вбок, вперёд, вверх от −1 до 1 и ускорение.
 * @param {number} radius - Радиус тела в метрах.
 * @param {number} dt - Шаг в секундах.
 * @returns {object} Новое состояние.
 */
export function step(s, wish, radius, dt) {
  const soft = 1 - Math.exp(-dt * 5), pace = [wish.x, wish.y, wish.lift].map((v, i) => { const next = s.pace[i] + (v - s.pace[i]) * soft; return Math.abs(next) < 1e-4 && !v ? 0 : next; });
  const top = topSpeed(s.high, wish.fast), side = cross(s.ahead, s.up), far = Math.hypot(pace[0], pace[1]), high = clamp(s.high * Math.exp(pace[2] * dt * climb(wish.fast)), LOWEST, HIGHEST);
  if (!far) return { ...s, pace, high };
  const way = unit(mix(s.ahead, pace[1], side, pace[0])), turn = Math.min(0.2, top * far * dt / (radius + s.high)), up = unit(mix(s.up, Math.cos(turn), way, Math.sin(turn)));
  return { ...s, pace, high, up, ahead: across(mix(s.ahead, 1, s.up, -pace[1] / far * Math.tan(turn)), up) };
}

/** Состояние между двумя шагами, чтобы картинка шла плавно при любой частоте экрана. */
export const between = (a, b, k) => { const up = unit(mix(a.up, 1 - k, b.up, k)); return { ...b, up, ahead: across(mix(a.ahead, 1 - k, b.ahead, k), up), pitch: a.pitch + (b.pitch - a.pitch) * k, high: a.high + (b.high - a.high) * k }; };

/** Куда направлен взгляд с учётом наклона и высоты. */
export const gaze = (s, radius) => { const a = clamp(s.pitch - dip(s.high, radius), -STEEP, STEEP); return mix(s.ahead, Math.cos(a), s.up, Math.sin(a)); };
