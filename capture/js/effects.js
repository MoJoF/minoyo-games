// --- ВИЗУАЛЬНЫЕ ЭФФЕКТЫ: искры, взрывы, вспышки, всплывающий урон, тряска экрана ---
// Только картинка: на правила игры не влияют.
import { game } from "./state.js";

const MAX_EFFECTS = 400;

function add(effect) {
  if (game.effects.length >= MAX_EFFECTS) game.effects.shift();
  game.effects.push(effect);
}

export function shakeScreen(amount, source) {
  const player = game.player;
  if (source && player) {
    const distance = Math.hypot(source.x - player.x, source.y - player.y);
    amount *= Math.max(0, 1 - distance / 900);
  }
  game.shake = Math.min(18, Math.max(game.shake, amount));
}

export function sparks(x, y, color, count = 6, speed = 160) {
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.4 + Math.random() * 0.8);
    add({
      type: "spark", x, y,
      vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
      life: 0.35, maxLife: 0.35, color, size: 2.5 + Math.random() * 2.5
    });
  }
}

export function muzzleFlash(x, y, angle, size = 1) {
  add({ type: "flash", x, y, angle, life: 0.07, maxLife: 0.07, size });
}

export function floatText(x, y, text, color) {
  add({ type: "text", x: x + (Math.random() - 0.5) * 14, y, vy: -55, life: 0.8, maxLife: 0.8, text, color });
}

export function explosion(x, y, color, scale = 1) {
  add({ type: "scorch", x, y, life: 25, maxLife: 25, size: 28 * scale, rotation: Math.random() * Math.PI });
  add({ type: "ring", x, y, life: 0.45, maxLife: 0.45, size: 60 * scale, color: "#fff3c4" });
  add({ type: "blast", x, y, life: 0.35, maxLife: 0.35, size: 36 * scale });
  sparks(x, y, "#ffb347", Math.round(14 * scale), 260 * scale);
  for (let index = 0; index < 6 * scale; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = 90 + Math.random() * 160;
    add({
      type: "debris", x, y,
      vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
      life: 0.7, maxLife: 0.7, color, size: 4 + Math.random() * 5,
      rotation: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 12
    });
  }
}

export function pickupBurst(x, y, color) {
  add({ type: "ring", x, y, life: 0.4, maxLife: 0.4, size: 40, color });
  sparks(x, y, color, 10, 140);
}

export function updateEffects(dt) {
  game.shake = Math.max(0, game.shake - dt * 40);
  for (const effect of game.effects) {
    effect.life -= dt;
    if (effect.vx !== undefined) {
      effect.x += effect.vx * dt;
      effect.y += effect.vy * dt;
      effect.vx *= 1 - Math.min(1, dt * 4);
      effect.vy *= 1 - Math.min(1, dt * 4);
    } else if (effect.vy !== undefined) {
      effect.y += effect.vy * dt;
    }
    if (effect.spin) effect.rotation += effect.spin * dt;
  }
  game.effects = game.effects.filter((effect) => effect.life > 0);
}
