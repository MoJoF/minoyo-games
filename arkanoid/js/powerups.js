// --- БОНУСЫ: капсулы, эффекты, лазеры ---
import { POWERUPS, POWERUP_DROP_CHANCE, PADDLE, MAX_LIVES } from './config.js';
import { field, state, paddle, isStrict } from './state.js';
import { addFloater, spawnParticles } from './effects.js';
import { splitBalls, releaseAllCaught } from './balls.js';
import { damageBrick, forEachBrick } from './bricks.js';
import { hitBoss } from './boss.js';
import { sound } from './sound.js';
import { updateUI } from './ui.js';

const CAPSULE_W = 38;
const CAPSULE_H = 16;
const CAPSULE_SPEED = 2.2;
const LASER_SPEED = 10;
const LASER_COOLDOWN = 22;

function availableTypes() {
  return Object.entries(POWERUPS).filter(([key, p]) => {
    if (isStrict() && p.notStrict) return false;
    if (key === 'life' && state.lives >= MAX_LIVES) return false;
    return true;
  });
}

function pickType() {
  const types = availableTypes();
  const total = types.reduce((sum, [, p]) => sum + p.weight, 0);
  let roll = Math.random() * total;
  for (const [key, p] of types) {
    roll -= p.weight;
    if (roll <= 0) return key;
  }
  return types[0][0];
}

export function maybeDropCapsule(x, y) {
  if (Math.random() >= POWERUP_DROP_CHANCE) return;
  state.capsules.push({ type: pickType(), x: x - CAPSULE_W / 2, y, w: CAPSULE_W, h: CAPSULE_H });
}

// Ширина платформы по активным эффектам; центр платформы сохраняется.
function updatePaddleWidth() {
  let target = PADDLE.width;
  if (state.effects.wide > 0) target = PADDLE.wideWidth;
  else if (state.effects.shrink > 0) target = PADDLE.narrowWidth;
  if (paddle.width === target) return;
  const center = paddle.x + paddle.width / 2;
  paddle.width = target;
  paddle.x = Math.max(0, Math.min(field.w - paddle.width, center - paddle.width / 2));
}

function applyPowerup(type) {
  const p = POWERUPS[type];
  const fx = state.effects;
  sound.powerup(!!p.bad);
  sound.vibrate(20);
  addFloater(p.name, paddle.x + paddle.width / 2, paddle.y - 18, p.color, 15);

  switch (type) {
    case 'wide': fx.wide = p.steps; fx.shrink = 0; break;
    case 'shrink': fx.shrink = p.steps; fx.wide = 0; break;
    case 'laser': fx.laser = p.steps; break;
    case 'catch': fx.catch = p.steps; break;
    case 'slow': fx.slow = p.steps; break;
    case 'fire': fx.fire = p.steps; break;
    case 'multi': splitBalls(); break;
    case 'life':
      state.lives = Math.min(MAX_LIVES, state.lives + 1);
      updateUI();
      break;
  }
  updatePaddleWidth();
}

// Таймеры эффектов и автоматическая стрельба лазерами.
export function updatePowerupTimers() {
  const fx = state.effects;
  const hadCatch = fx.catch > 0;
  for (const key of Object.keys(fx)) {
    if (fx[key] > 0) fx[key]--;
  }
  if (hadCatch && fx.catch === 0) releaseAllCaught();
  updatePaddleWidth();

  if (fx.laser > 0 && paddle.stun === 0) {
    if (paddle.laserCooldown > 0) {
      paddle.laserCooldown--;
    } else {
      paddle.laserCooldown = LASER_COOLDOWN;
      state.lasers.push({ x: paddle.x + 8, y: paddle.y - 4 });
      state.lasers.push({ x: paddle.x + paddle.width - 8, y: paddle.y - 4 });
      sound.laser();
    }
  }
}

export function updateCapsules() {
  const caps = state.capsules;
  for (let i = caps.length - 1; i >= 0; i--) {
    const cap = caps[i];
    cap.y += CAPSULE_SPEED;
    const caught =
      cap.y + cap.h >= paddle.y &&
      cap.y <= paddle.y + paddle.height &&
      cap.x + cap.w >= paddle.x &&
      cap.x <= paddle.x + paddle.width;
    if (caught) {
      caps.splice(i, 1);
      applyPowerup(cap.type);
    } else if (cap.y > field.h) {
      caps.splice(i, 1);
    }
  }
}

export function updateLasers() {
  const lasers = state.lasers;
  for (let i = lasers.length - 1; i >= 0; i--) {
    const l = lasers[i];
    l.y -= LASER_SPEED;
    let hit = false;

    const boss = state.boss;
    if (boss && !boss.dead && l.x >= boss.x && l.x <= boss.x + boss.w && l.y <= boss.y + boss.h && l.y >= boss.y) {
      hitBoss(1, l.x, l.y);
      hit = true;
    }

    if (!hit) {
      forEachBrick(b => {
        if (hit) return;
        if (l.x >= b.x && l.x <= b.x + b.width && l.y <= b.y + b.height && l.y >= b.y - LASER_SPEED) {
          if (b.isPortal) return; // лазер проходит сквозь портал
          hit = true;
          const res = damageBrick(b, 'laser');
          if (res === 'immune') spawnParticles(l.x, b.y + b.height, '#e2e8f0', 3);
        }
      });
    }

    if (hit || l.y < 0) lasers.splice(i, 1);
  }
}

// Сброс бонусов при потере жизни и смене уровня.
export function clearPowerups() {
  for (const key of Object.keys(state.effects)) state.effects[key] = 0;
  state.capsules = [];
  state.lasers = [];
  paddle.laserCooldown = 0;
  updatePaddleWidth();
}
