// Как двигается один человечек: бег, прыжок, приземление на полки. Чистые функции, без экрана и сети.
import { W } from './level.js';

export const HALF = 8, TALL = 22;                  // половина ширины и рост
export const RUN = 132, GRAVITY = 900, JUMP = 382; // при JUMP человечек поднимается на ~80
export const BOOST = 1.32, SPRING = 1.55;          // во сколько раз выше с головы напарника и с пружины
const COYOTE = 0.1, BUFFER = 0.12, FALL = 420;

/**
 * Новый человечек, стоящий на месте.
 *
 * @param {number} x - Середина.
 * @param {number} y - Высота ступней.
 * @returns {object} Состояние человечка.
 */
export const body = (x, y) => ({ x, y, vx: 0, vy: 0, face: 1, on: null, coyote: 0, buffer: 0, held: false, cut: true, bubble: false, age: 0 });

/**
 * Опора, на которую человечек приземлился за этот шаг. Полки пропускают снизу вверх.
 *
 * @param {number} x - Середина человечка.
 * @param {number} fromY - Высота ступней до шага.
 * @param {number} toY - Высота ступней после шага.
 * @param {Array<{x:number,w:number,y:number}>} supports - Опоры: левый край, ширина, высота верха.
 * @returns {?object} Самая высокая из пересечённых опор или null.
 */
export function landing(x, fromY, toY, supports) {
  let best = null;
  for (const s of supports) {
    if (x + HALF <= s.x || x - HALF >= s.x + s.w) continue;
    if (fromY >= s.y - 0.001 && toY <= s.y && (!best || s.y > best.y)) best = s;
  }
  return best;
}

/**
 * Один шаг человечка. Исходное состояние не меняется.
 *
 * @param {object} p - Состояние из body() или прошлого шага.
 * @param {{x:number, jump:boolean}} input - Куда бежать (-1…1) и держат ли прыжок.
 * @param {Array<object>} supports - Опоры (см. landing), у каждой есть kind и id.
 * @param {number} dt - Секунды.
 * @returns {{p:object, event:(null|'jump'|'boost'|'spring'|'land')}} Новое состояние и что случилось.
 */
export function stepBody(p, input, supports, dt) {
  const q = { ...p };
  let event = null;
  q.vx = input.x * RUN;
  if (input.x) q.face = Math.sign(input.x);
  q.x = Math.max(HALF, Math.min(W - HALF, q.x + q.vx * dt));
  q.buffer = input.jump && !q.held ? BUFFER : Math.max(0, q.buffer - dt);
  q.held = input.jump;
  q.coyote = q.on ? COYOTE : Math.max(0, q.coyote - dt);
  if (q.buffer > 0 && q.coyote > 0) {
    const boosted = q.on === 'head';
    q.vy = JUMP * (boosted ? BOOST : 1);
    event = boosted ? 'boost' : 'jump';
    q.buffer = q.coyote = 0;
    q.cut = false;
    q.on = null;
  }
  // отпустил кнопку на взлёте — прыжок ниже
  if (!q.cut && !input.jump && q.vy > 0) { q.vy *= 0.5; q.cut = true; }
  q.vy = Math.max(-FALL, q.vy - GRAVITY * dt);
  const toY = q.y + q.vy * dt;
  const s = q.vy <= 0 ? landing(q.x, q.y, toY, supports) : null;
  if (!s) { q.y = toY; q.on = null; return { p: q, event }; }
  q.y = s.y;
  if (s.kind === 'spring') { q.vy = JUMP * SPRING; q.cut = true; q.on = null; q.coyote = 0; return { p: q, event: 'spring' }; }
  if (!p.on) event ||= 'land';
  q.vy = 0;
  q.on = s.id;
  return { p: q, event };
}
