// --- МЯЧИ: создание, подача, прилипание, мультимяч ---
import { BALL, AIM, getDifficulty } from './config.js';
import { field, state, paddle, isStrict } from './state.js';
import { addFloater } from './effects.js';
import { sound } from './sound.js';

export function createBall(x, y, dx = 0, dy = 0) {
  return {
    x, y, dx, dy,
    radius: BALL.radius,
    attached: false,
    attachOffset: 0,
    stickSteps: 0,          // через сколько шагов прилипший мяч сорвётся сам (0 — ждёт игрока)
    hitsWithoutPaddle: 0,
    steelSince: null,       // levelSteps первого удара по стали в текущей серии
    portalCooldown: 0,
    ignoreBrick: null,      // блок, о который только что ударились (защита от двойного отскока)
    ignoreSteps: 0,
    trail: []
  };
}

// Скорость без бонусов — зависит только от сложности.
export function baseSpeed() {
  return Math.min(BALL.maxSpeed, BALL.baseSpeed * getDifficulty(state.difficulty).speedMult);
}

// Текущая целевая скорость: сложность + ускорение внутри уровня + замедление.
export function targetSpeed() {
  const s = Math.min(BALL.maxSpeed, baseSpeed() * (1 + state.speedRamp));
  return state.effects.slow > 0 ? s * BALL.slowFactor : s;
}

export function placeAttached(ball) {
  const center = paddle.x + paddle.width / 2;
  const maxOffset = paddle.width / 2 - ball.radius;
  ball.attachOffset = Math.max(-maxOffset, Math.min(maxOffset, ball.attachOffset));
  ball.x = center + ball.attachOffset;
  ball.y = paddle.y - ball.radius - 1;
}

export function attachBall(ball, offset, stickSteps = 0) {
  ball.attached = true;
  ball.attachOffset = offset;
  ball.stickSteps = stickSteps;
  ball.dx = 0;
  ball.dy = 0;
  ball.hitsWithoutPaddle = 0;
  ball.steelSince = null;
  ball.trail.length = 0;
  placeAttached(ball);
}

// Мячи для подачи: 1 обычно, 2 на «Невозможном». Прицел — случайно влево или вправо.
export function serveBalls() {
  const count = getDifficulty(state.difficulty).balls;
  state.balls = [];
  for (let i = 0; i < count; i++) {
    const ball = createBall(0, 0);
    const offset = count === 1 ? 0 : (i === 0 ? -24 : 24);
    attachBall(ball, offset);
    state.balls.push(ball);
  }
  state.aim = (Math.random() > 0.5 ? 1 : -1) * AIM.default;
  state.aimTouched = false;
}

export const clampAim = (a) => Math.max(-AIM.max, Math.min(AIM.max, a));

// Игрок повернул прицел — подсказка подачи становится прозрачнее
export function setAim(a) {
  state.aim = clampAim(a);
  state.aimTouched = true;
}

// Угол вылета каждого прилипшего мяча: по прицелу, два мяча слегка расходятся.
export function aimAngles() {
  const attached = state.balls.filter(b => b.attached);
  return attached.map((ball, i) => {
    const spread = attached.length > 1 ? (i - (attached.length - 1) / 2) * 2 * AIM.spread : 0;
    return { ball, angle: clampAim(state.aim + spread) };
  });
}

function launchAt(ball, angle, speed) {
  ball.attached = false;
  ball.stickSteps = 0;
  ball.dx = speed * Math.sin(angle);
  ball.dy = -speed * Math.cos(angle);
  ball.y = paddle.y - ball.radius - 1;
}

// Подача: мячи летят туда, куда смотрит прицел.
export function launchServe() {
  const speed = targetSpeed();
  aimAngles().forEach(({ ball, angle }) => launchAt(ball, angle, speed));
}

// Отрыв прилипшего мяча (клей, возврат со стали) — тоже по прицелу.
export function releaseBall(ball) {
  if (!ball.attached) return;
  const found = aimAngles().find(a => a.ball === ball);
  launchAt(ball, found ? found.angle : clampAim(state.aim), targetSpeed());
  sound.hitPaddle();
}

export function releaseAllCaught() {
  let released = false;
  state.balls.forEach(ball => {
    if (ball.attached) {
      releaseBall(ball);
      released = true;
    }
  });
  return released;
}

function rotate(dx, dy, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [dx * cos - dy * sin, dx * sin + dy * cos];
}

// Мультимяч из капсулы: каждый летящий мяч делится на три (с ограничением общего числа).
export function splitBalls() {
  const flying = state.balls.filter(b => !b.attached);
  const sources = flying.length ? flying : state.balls.slice(0, 1);
  sources.forEach(src => {
    [-0.45, 0.45].forEach(angle => {
      if (state.balls.length >= BALL.maxBalls) return;
      let dx = src.dx;
      let dy = src.dy;
      if (src.attached) {
        dx = 0;
        dy = -targetSpeed();
      }
      const [ndx, ndy] = rotate(dx, dy, angle);
      const ball = createBall(src.x, src.attached ? src.y - 4 : src.y, ndx, ndy);
      state.balls.push(ball);
    });
  });
}

// Блок «X»: из места разрушения вылетает ещё один мяч.
// На «Невозможном» число мячей не меняется — блок работает как обычный.
export function spawnExtraBall(x, y) {
  if (isStrict() || state.balls.length >= BALL.maxBalls) return;
  const speed = targetSpeed();
  const angle = (Math.random() - 0.5) * 1.2;
  const ball = createBall(x, y + 14, speed * Math.sin(angle), speed * Math.cos(angle) * -1);
  // Мяч летит вниз-в-сторону, чтобы не застрять внутри стены блоков
  ball.dy = Math.abs(ball.dy);
  state.balls.push(ball);
  addFloater('+1 мяч', x, y, '#f0abfc', 14);
  sound.powerup(false);
}

export function clampBallToField(ball) {
  ball.x = Math.max(ball.radius, Math.min(field.w - ball.radius, ball.x));
}
