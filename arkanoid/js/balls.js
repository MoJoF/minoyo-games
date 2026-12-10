// --- МЯЧИ: создание, подача, прилипание, мультимяч ---
import { BALL, AIM, getDifficulty } from './config.js';
import { field, state, paddle, isStrict } from './state.js';
import { addFloater } from './effects.js';
import { sound } from './sound.js';

let nextBallId = 1;

export function createBall(x, y, dx = 0, dy = 0, owner = null) {
  return {
    id: nextBallId++,       // для онлайна: мяч узнаётся по номеру в снимках
    x, y, dx, dy,
    radius: BALL.radius,
    owner,                  // платформа, которая последней отбила мяч (null — своя)
    attached: false,
    attachOffset: 0,
    stickSteps: 0,          // через сколько шагов прилипший мяч сорвётся сам (0 — ждёт игрока)
    hitsWithoutPaddle: 0,
    steelSince: null,       // levelSteps первого удара по стали в текущей серии
    portalCooldown: 0,
    ignoreBrick: null,      // блок, о который только что ударились (защита от двойного отскока)
    ignoreSteps: 0,
    crossStep: null,        // онлайн: шаг, когда мяч прошёл линию платформ вниз
    crossX: 0,
    trail: []
  };
}

export const ownerOf = (ball) => ball.owner || paddle;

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
  const p = ownerOf(ball);
  const center = p.x + p.width / 2;
  const maxOffset = p.width / 2 - ball.radius;
  ball.attachOffset = Math.max(-maxOffset, Math.min(maxOffset, ball.attachOffset));
  ball.x = center + ball.attachOffset;
  ball.y = p.y - ball.radius - 1;
}

export function attachBall(ball, offset, stickSteps = 0, owner = null) {
  if (owner) ball.owner = owner;
  ball.attached = true;
  ball.attachOffset = offset;
  ball.stickSteps = stickSteps;
  ball.dx = 0;
  ball.dy = 0;
  ball.hitsWithoutPaddle = 0;
  ball.steelSince = null;
  ball.crossStep = null;
  ball.trail.length = 0;
  placeAttached(ball);
}

// Мячи для подачи на каждой платформе: 1 обычно, 2 на «Невозможном».
// Прицел — случайно влево или вправо.
export function serveBalls() {
  const count = getDifficulty(state.difficulty).balls;
  state.balls = [];
  state.paddles.forEach(p => {
    for (let i = 0; i < count; i++) {
      const ball = createBall(0, 0, 0, 0, p);
      const offset = count === 1 ? 0 : (i === 0 ? -24 : 24);
      attachBall(ball, offset);
      state.balls.push(ball);
    }
    p.aim = (Math.random() > 0.5 ? 1 : -1) * AIM.default;
    p.aimTouched = false;
  });
}

export const clampAim = (a) => Math.max(-AIM.max, Math.min(AIM.max, a));

// Игрок повернул прицел — подсказка подачи становится прозрачнее
export function setAim(a, p = paddle) {
  p.aim = clampAim(a);
  p.aimTouched = true;
}

// Угол вылета каждого мяча, лежащего на платформе p: по прицелу, два мяча слегка расходятся.
export function aimAngles(p = paddle) {
  const attached = state.balls.filter(b => b.attached && ownerOf(b) === p);
  return attached.map((ball, i) => {
    const spread = attached.length > 1 ? (i - (attached.length - 1) / 2) * 2 * AIM.spread : 0;
    return { ball, angle: clampAim(p.aim + spread) };
  });
}

function launchAt(ball, angle, speed) {
  ball.attached = false;
  ball.stickSteps = 0;
  ball.dx = speed * Math.sin(angle);
  ball.dy = -speed * Math.cos(angle);
  ball.y = ownerOf(ball).y - ball.radius - 1;
}

// Подача: мячи летят туда, куда смотрит прицел. p — одна платформа, без p — все.
export function launchServe(p = null) {
  const speed = targetSpeed();
  (p ? [p] : state.paddles).forEach(pd => aimAngles(pd).forEach(({ ball, angle }) => launchAt(ball, angle, speed)));
}

// Отрыв прилипшего мяча (клей, возврат со стали) — тоже по прицелу его платформы.
export function releaseBall(ball) {
  if (!ball.attached) return;
  const p = ownerOf(ball);
  const found = aimAngles(p).find(a => a.ball === ball);
  launchAt(ball, found ? found.angle : clampAim(p.aim), targetSpeed());
  sound.hitPaddle();
}

// Отпустить прилипшие мячи: платформы p или все.
export function releaseAllCaught(p = null) {
  let released = false;
  state.balls.forEach(ball => {
    if (ball.attached && (!p || ownerOf(ball) === p)) {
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
      const ball = createBall(src.x, src.attached ? src.y - 4 : src.y, ndx, ndy, src.owner);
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
