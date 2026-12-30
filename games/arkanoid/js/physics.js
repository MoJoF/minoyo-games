// --- ФИЗИКА: один шаг симуляции (1/60 секунды) ---
// Шаг фиксированный, поэтому скорость игры не зависит от частоты экрана.
// Быстрый мяч двигается подшагами по ≤4 пикселя, чтобы не пролетать сквозь блоки.
import { BALL, AIM, STEEL_RETURN_STEPS } from './config.js';
import { field, state, paddle, keys, isStrict } from './state.js';
import { targetSpeed, placeAttached, attachBall, releaseBall, clampAim, setAim, ownerOf } from './balls.js';
import { damageBrick, isImmune, updateBricks, countRequired } from './bricks.js';
import { updateBoss, updateProjectiles, hitBoss } from './boss.js';
import { updatePowerupTimers, updateCapsules, updateLasers } from './powerups.js';
import { updateEffects, spawnParticles, showNotice } from './effects.js';
import { resetCombo } from './scoring.js';
import { sound } from './sound.js';
import { loseLife, levelCleared, advanceAfterClear } from './game.js';

const SUBSTEP_PX = 4;
const TRAIL_LENGTH = 8;
const CATCH_RELEASE_STEPS = 120;      // клейкая платформа отпускает мяч сама через 2 сек
const STEEL_RETURN_RELEASE_STEPS = 240;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Защита от застревания мяча в бесконечных циклах (между блоками и потолком, стенками и т.д.)
function applyAntiStuck(ball) {
  ball.hitsWithoutPaddle++;
  const spd = targetSpeed();

  // 1. Защита от чисто вертикального зацикливания
  if (Math.abs(ball.dx) < 1.2) {
    const sign = ball.dx === 0 ? (Math.random() > 0.5 ? 1 : -1) : Math.sign(ball.dx);
    ball.dx = sign * 1.5;
  }
  // 2. Защита от чисто горизонтального зацикливания
  if (Math.abs(ball.dy) < 0.8) {
    const sign = ball.dy === 0 ? 1 : Math.sign(ball.dy);
    ball.dy = sign * 1.2;
  }
  // 3. Микро-отклонение (±2-3 градуса), чтобы траектория не была замкнутой
  const angle = Math.atan2(ball.dy, ball.dx) + (Math.random() - 0.5) * 0.06;
  ball.dx = spd * Math.cos(angle);
  ball.dy = spd * Math.sin(angle);

  // 4. Долго без касания платформы — мягко наклоняем мяч вниз
  if (ball.hitsWithoutPaddle > 25 && ball.dy < 0) {
    ball.dy += 0.45;
    const cur = Math.hypot(ball.dx, ball.dy);
    if (cur > 0) {
      ball.dx = (ball.dx / cur) * spd;
      ball.dy = (ball.dy / cur) * spd;
    }
  } else if (ball.hitsWithoutPaddle > 40) {
    ball.dy = Math.abs(ball.dy);
    ball.hitsWithoutPaddle = 0;
  }
}

export function movePaddleByKeys() {
  if (paddle.stun > 0) return;
  if (keys.left) paddle.x -= paddle.speed;
  if (keys.right) paddle.x += paddle.speed;
  paddle.x = clamp(paddle.x, 0, field.w - paddle.width);
}

// Q / E поворачивают прицел, пока мяч лежит на платформе
export function rotateAimByKeys() {
  const dir = (keys.aimRight ? 1 : 0) - (keys.aimLeft ? 1 : 0);
  if (dir && state.balls.some(b => b.attached)) setAim(state.aim + dir * AIM.keyStep);
}

function followAttached() {
  state.balls.forEach(ball => { if (ball.attached) placeAttached(ball); });
}

function circleHitsRect(ball, x, y, w, h) {
  const cx = clamp(ball.x, x, x + w);
  const cy = clamp(ball.y, y, y + h);
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  return dx * dx + dy * dy < ball.radius * ball.radius;
}

// Отскок от прямоугольника: сторону удара определяем по позиции до подшага.
function bounceOffRect(ball, prevX, prevY, x, y, w, h) {
  const outX = prevX < x || prevX > x + w;
  const outY = prevY < y || prevY > y + h;
  ball.x = prevX;
  ball.y = prevY;
  if (outX && !outY) {
    ball.dx = -ball.dx;
  } else if (outY && !outX) {
    ball.dy = -ball.dy;
  } else if (outX && outY) {
    // Удар в угол: отражаемся по той оси, с которой мяч подлетел дальше
    const gapX = prevX < x ? x - prevX : prevX - (x + w);
    const gapY = prevY < y ? y - prevY : prevY - (y + h);
    if (gapX > gapY) ball.dx = -ball.dx;
    else if (gapY > gapX) ball.dy = -ball.dy;
    else { ball.dx = -ball.dx; ball.dy = -ball.dy; }
  } else {
    ball.dy = -ball.dy;
  }
}

function collideWalls(ball) {
  if (ball.x - ball.radius <= 0) {
    ball.x = ball.radius;
    ball.dx = Math.abs(ball.dx);
    sound.hitWall();
    applyAntiStuck(ball);
  } else if (ball.x + ball.radius >= field.w) {
    ball.x = field.w - ball.radius;
    ball.dx = -Math.abs(ball.dx);
    sound.hitWall();
    applyAntiStuck(ball);
  }
  if (ball.y - ball.radius <= 0) {
    ball.y = ball.radius;
    ball.dy = Math.abs(ball.dy);
    sound.hitWall();
    applyAntiStuck(ball);
  }
}

// Портал переносит мяч к парному порталу, направление полёта сохраняется.
function collidePortals(ball) {
  if (ball.portalCooldown > 0) return;
  for (const p of state.portals) {
    if (p.hp <= 0 || !p.partner) continue;
    if (!circleHitsRect(ball, p.x, p.y, p.width, p.height)) continue;

    const out = p.partner;
    const speed = Math.hypot(ball.dx, ball.dy) || 1;
    const dirX = ball.dx / speed;
    const dirY = ball.dy / speed;
    const tx = Math.abs(dirX) > 0.001 ? (out.width / 2 + ball.radius + 3) / Math.abs(dirX) : Infinity;
    const ty = Math.abs(dirY) > 0.001 ? (out.height / 2 + ball.radius + 3) / Math.abs(dirY) : Infinity;
    const t = Math.min(tx, ty);
    spawnParticles(ball.x, ball.y, '#a78bfa', 8);
    ball.x = clamp(out.x + out.width / 2 + dirX * t, ball.radius, field.w - ball.radius);
    ball.y = Math.max(ball.radius, out.y + out.height / 2 + dirY * t);
    ball.portalCooldown = 15;
    ball.trail.length = 0;
    spawnParticles(ball.x, ball.y, '#a78bfa', 8);
    sound.portal();
    return;
  }
}

function collideBoss(ball, prevX, prevY) {
  const boss = state.boss;
  if (!boss || boss.dead) return;
  if (!circleHitsRect(ball, boss.x, boss.y, boss.w, boss.h)) return;
  bounceOffRect(ball, prevX, prevY, boss.x, boss.y, boss.w, boss.h);
  ball.steelSince = null;
  state.scorer = ownerOf(ball);
  hitBoss(state.effects.fire > 0 ? 3 : 1, ball.x, ball.y);
  state.scorer = null;
  applyAntiStuck(ball);
}

// Удар по неразрушимому блоку. Возвращает false, если мяч вернули на платформу.
function hitSteelLike(ball) {
  sound.hitSteel();
  spawnParticles(ball.x, ball.y, '#e2e8f0', 8);

  // Таймер «10 секунд только сталь»: запускается первым стальным ударом,
  // сбрасывается любым другим блоком или платформой. Пауза не считается.
  if (ball.steelSince === null) {
    ball.steelSince = state.levelSteps;
  } else if (state.levelSteps - ball.steelSince >= STEEL_RETURN_STEPS) {
    attachBall(ball, 0, STEEL_RETURN_RELEASE_STEPS);
    showNotice('⚙️ 10 сек только сталь — мяч возвращён!');
    return false;
  }
  return true;
}

function collideBricks(ball, prevX, prevY) {
  const { bricks } = state;
  for (let r = 0; r < bricks.length; r++) {
    const row = bricks[r];
    for (let c = 0; c < row.length; c++) {
      const b = row[c];
      if (b.hp <= 0 || b.isPortal || b === ball.ignoreBrick) continue;
      if (!circleHitsRect(ball, b.x, b.y, b.width, b.height)) continue;

      ball.ignoreBrick = b;
      ball.ignoreSteps = 4;

      if (isImmune(b)) {
        if (!hitSteelLike(ball)) return false;
        bounceOffRect(ball, prevX, prevY, b.x, b.y, b.width, b.height);
        applyAntiStuck(ball);
        return true;
      }

      ball.steelSince = null;
      const fire = state.effects.fire > 0;
      state.scorer = ownerOf(ball); // очки — игроку, чей мяч
      const result = damageBrick(b, fire ? 'fire' : 'ball');
      state.scorer = null;
      // Огненный мяч пролетает сквозь разбитые блоки
      if (!(fire && result === 'destroyed')) {
        bounceOffRect(ball, prevX, prevY, b.x, b.y, b.width, b.height);
        applyAntiStuck(ball);
      }
      return true;
    }
  }
  return true;
}

// Отбой мяча платформой p в точке x (общая часть для физики и онлайн-подтверждений).
// Возвращает false, если мяч прилип (клейкая платформа).
export function bounceFromPaddle(ball, p, x) {
  const center = p.x + p.width / 2;
  ball.owner = p;
  ball.hitsWithoutPaddle = 0;
  ball.steelSince = null;
  ball.crossStep = null;
  resetCombo();
  state.speedRamp = Math.min(BALL.rampMax, state.speedRamp + BALL.rampPerHit);

  if (state.effects.catch > 0) {
    // Прицел по месту касания (как раньше), дальше игрок может его повернуть
    if (!state.balls.some(b => b.attached && ownerOf(b) === p)) {
      p.aim = clampAim(clamp((x - center) / (p.width / 2), -1, 1) * (60 * Math.PI) / 180);
    }
    ball.x = x;
    attachBall(ball, x - center, CATCH_RELEASE_STEPS, p);
    sound.hitPaddle();
    return false;
  }

  const hitPoint = clamp((x - center) / (p.width / 2 + ball.radius), -1, 1);
  const bounceAngle = hitPoint * (75 * Math.PI) / 180; // максимум 75 градусов
  const speed = targetSpeed();
  ball.x = x;
  ball.dx = speed * Math.sin(bounceAngle);
  ball.dy = -speed * Math.cos(bounceAngle);
  ball.y = p.y - ball.radius - 0.1;
  sound.hitPaddle();
  return true;
}

// Отскок от платформы: учитывается радиус мяча, поэтому край платформы тоже ловит мяч.
// Платформы других игроков в онлайне ловят мяч через подтверждение (online.js).
function collidePaddle(ball) {
  if (ball.dy <= 0) return true;
  for (const p of state.paddles) {
    if (p.remote) continue;
    if (ball.y > p.y + p.height / 2) continue; // уже ниже платформы — не спасти
    if (!circleHitsRect(ball, p.x, p.y, p.width, p.height)) continue;
    return bounceFromPaddle(ball, p, ball.x);
  }
  return true;
}

// Один подшаг мяча. Возвращает false, если движение мяча в этом шаге закончилось.
function moveSub(ball, f) {
  const prevX = ball.x;
  const prevY = ball.y;
  ball.x += ball.dx * f;
  ball.y += ball.dy * f;

  collideWalls(ball);
  collidePortals(ball);
  collideBoss(ball, prevX, prevY);
  if (!collideBricks(ball, prevX, prevY)) return false;
  return collidePaddle(ball);
}

function normalizeSpeed(ball) {
  const cur = Math.hypot(ball.dx, ball.dy);
  if (cur === 0) return;
  const s = targetSpeed();
  ball.dx = (ball.dx / cur) * s;
  ball.dy = (ball.dy / cur) * s;
}

function updateBalls() {
  for (const ball of state.balls) {
    if (ball.portalCooldown > 0) ball.portalCooldown--;
    if (ball.ignoreSteps > 0 && --ball.ignoreSteps === 0) ball.ignoreBrick = null;

    if (ball.attached) {
      placeAttached(ball);
      if (ball.stickSteps > 0 && --ball.stickSteps === 0) releaseBall(ball);
      continue;
    }

    normalizeSpeed(ball);
    const n = Math.max(1, Math.ceil(targetSpeed() / SUBSTEP_PX));
    for (let i = 0; i < n; i++) {
      if (!moveSub(ball, 1 / n)) break;
    }

    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > TRAIL_LENGTH) ball.trail.shift();

    // Мяч прошёл линию платформ вниз — запоминаем где и когда (для онлайн-отбоев)
    if (ball.crossStep === null && ball.dy > 0 && ball.y - ball.radius > paddle.y + paddle.height / 2) {
      ball.crossStep = state.levelSteps;
      ball.crossX = ball.x;
    }
  }

  // Упавшие мячи. Обычно жизнь теряется, когда не осталось ни одного мяча;
  // на «Невозможном» — как только упал любой. В онлайне ждём, не отбил ли его гость.
  const fallen = state.balls.filter(b => b.y - b.radius > field.h &&
    (state.lossGraceSteps === 0 || (b.crossStep !== null && state.levelSteps - b.crossStep > state.lossGraceSteps)));
  if (fallen.length === 0) return;
  if (isStrict()) {
    loseLife();
    return;
  }
  state.balls = state.balls.filter(b => !fallen.includes(b));
  if (state.balls.length === 0) loseLife();
}

function runScheduled() {
  if (state.scheduled.length === 0) return;
  const due = state.scheduled.filter(e => e.at <= state.levelSteps);
  if (due.length === 0) return;
  state.scheduled = state.scheduled.filter(e => e.at > state.levelSteps);
  due.forEach(e => e.run());
}

export function step() {
  if (state.hitStop > 0) {
    state.hitStop--;
    return;
  }
  updateEffects();

  if (state.gameState === 'SERVE') {
    movePaddleByKeys();
    rotateAimByKeys();
    followAttached();
    return;
  }
  if (state.gameState === 'CLEAR') {
    if (--state.clearInfo.steps <= 0) advanceAfterClear();
    return;
  }
  if (state.gameState !== 'PLAYING') return;

  state.levelSteps++;
  runScheduled();
  state.paddles.forEach(p => { if (p.stun > 0) p.stun--; });
  updatePowerupTimers();
  movePaddleByKeys();
  rotateAimByKeys();
  updateBricks();
  updateBoss();
  updateBalls();
  if (state.gameState !== 'PLAYING') return;

  updateCapsules();
  updateLasers();
  updateProjectiles();

  if (countRequired() === 0 && (!state.boss || state.boss.dead)) {
    levelCleared();
  }
}
