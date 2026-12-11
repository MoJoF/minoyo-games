// --- ВИЗУАЛЬНЫЕ ЭФФЕКТЫ: искры, взрывы, вспышки, всплывающий урон, тряска экрана ---
// Только картинка: на правила игры не влияют.
import { game } from "./state.js";

const MAX_EFFECTS = 400;

// Сетевая игра: хост записывает эффекты и звуки, гости повторяют их у себя (netplay.js).
let recorder = null;
export function setEventRecorder(fn) {
  recorder = fn;
}
export function recordEvent(event) {
  if (recorder) recorder(event);
}
const r1 = (value) => Math.round(value);

function add(effect) {
  if (game.effects.length >= MAX_EFFECTS) game.effects.shift();
  game.effects.push(effect);
}

export function shakeScreen(amount, source) {
  // Тряска без источника — личная (попали в игрока): гостям её не шлём.
  if (source) recordEvent(["shake", amount, r1(source.x), r1(source.y)]);
  const player = game.player;
  if (source && player) {
    const distance = Math.hypot(source.x - player.x, source.y - player.y);
    amount *= Math.max(0, 1 - distance / 900);
  }
  game.shake = Math.min(18, Math.max(game.shake, amount));
}

export function sparks(x, y, color, count = 6, speed = 160) {
  recordEvent(["sparks", r1(x), r1(y), color, count, speed]);
  sparksFx(x, y, color, count, speed);
}

function sparksFx(x, y, color, count, speed) {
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
  recordEvent(["flash", r1(x), r1(y), Math.round(angle * 100) / 100, size]);
  add({ type: "flash", x, y, angle, life: 0.07, maxLife: 0.07, size });
}

export function floatText(x, y, text, color) {
  recordEvent(["text", r1(x), r1(y), text, color]);
  add({ type: "text", x: x + (Math.random() - 0.5) * 14, y, vy: -55, life: 0.8, maxLife: 0.8, text, color });
}

export function explosion(x, y, color, scale = 1) {
  recordEvent(["boom", r1(x), r1(y), color, scale]);
  add({ type: "scorch", x, y, life: 25, maxLife: 25, size: 28 * scale, rotation: Math.random() * Math.PI });
  add({ type: "ring", x, y, life: 0.45, maxLife: 0.45, size: 60 * scale, color: "#fff3c4" });
  add({ type: "blast", x, y, life: 0.35, maxLife: 0.35, size: 36 * scale });
  sparksFx(x, y, "#ffb347", Math.round(14 * scale), 260 * scale);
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
  recordEvent(["burst", r1(x), r1(y), color]);
  add({ type: "ring", x, y, life: 0.4, maxLife: 0.4, size: 40, color });
  sparksFx(x, y, color, 10, 140);
}

// Гость: повторить эффект, записанный хостом. Записи здесь нет — у гостя recorder пустой.
export function replayEffect(event) {
  const [kind, a, b, c, d, e] = event;
  if (kind === "shake") shakeScreen(a, { x: b, y: c });
  else if (kind === "sparks") sparks(a, b, c, d, e);
  else if (kind === "flash") muzzleFlash(a, b, c, d);
  else if (kind === "text") floatText(a, b, c, d);
  else if (kind === "boom") explosion(a, b, c, d);
  else if (kind === "burst") pickupBurst(a, b, c);
  else return false;
  return true;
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
