// --- ВИЗУАЛЬНЫЕ ЭФФЕКТЫ: искры, взрывы, вспышки, всплывающий урон, тряска экрана ---
// Только картинка: на правила игры не влияют.
import { PALETTE } from "./config.js";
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
  if (!(game.map && game.map.air)) add({ type: "scorch", x, y, life: 25, maxLife: 25, size: 28 * scale, rotation: Math.random() * Math.PI });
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

// Язык пламени огнемёта: летит, растёт и гаснет.
function flameFx(x, y, vx, vy, size) {
  add({ type: "flame", x, y, vx, vy, life: 0.32, maxLife: 0.32, size });
}

// Один «тик» огнемёта: четыре языка пламени в конусе. Гостям уходит одной записью.
export function flameBurst(x, y, angle, reach, cone, carryX = 0, carryY = 0) {
  recordEvent(["flame", r1(x), r1(y), Math.round(angle * 100) / 100, r1(reach), Math.round(cone * 100) / 100]);
  for (let index = 0; index < 4; index += 1) {
    const spreadAngle = angle + (Math.random() * 2 - 1) * cone;
    const speed = reach * (2.6 + Math.random() * 1.2);
    flameFx(x, y, Math.cos(spreadAngle) * speed + carryX, Math.sin(spreadAngle) * speed + carryY, 6 + Math.random() * 5);
  }
}

// Молния теслы: ломаная от точки до точки.
function zigzag(startX, startY, endX, endY) {
  const points = [{ x: startX, y: startY }];
  const length = Math.hypot(endX - startX, endY - startY);
  const segments = Math.max(2, Math.round(length / 26));
  const normalX = -(endY - startY) / (length || 1);
  const normalY = (endX - startX) / (length || 1);
  for (let index = 1; index < segments; index += 1) {
    const t = index / segments;
    const offset = (Math.random() * 2 - 1) * 11;
    points.push({ x: startX + (endX - startX) * t + normalX * offset, y: startY + (endY - startY) * t + normalY * offset });
  }
  points.push({ x: endX, y: endY });
  return points;
}

export function teslaArc(startX, startY, endX, endY, palette, life = 0.16) {
  recordEvent(["zap", r1(startX), r1(startY), r1(endX), r1(endY), Math.max(0, PALETTE.indexOf(palette)), life]);
  game.beams.push({ points: zigzag(startX, startY, endX, endY), life, maxLife: life, palette, tesla: true });
}

// Луч дрона-помощника (лечение, щит, перехват): пунктир от дрона к цели, color — цвет дрона
export function healBeam(startX, startY, endX, endY, color = "#7dffb0") {
  recordEvent(["heal", r1(startX), r1(startY), r1(endX), r1(endY), color]);
  game.beams.push({ startX, startY, endX, endY, life: 0.45, maxLife: 0.45, heal: true, color });
}

// Импульс глушилки: кольцо расходится на radius
export function pulseRing(x, y, radius, color) {
  recordEvent(["pulse", r1(x), r1(y), radius, color]);
  add({ type: "ring", x, y, life: 0.45, maxLife: 0.45, size: radius, color });
  add({ type: "ring", x, y, life: 0.3, maxLife: 0.3, size: radius * 0.7, color: "#ffffff" });
}

// «Оглушение» (финал «Завода»): от танка медленно расходится широкая синяя волна
export function stunWave(x, y) {
  recordEvent(["stunwave", r1(x), r1(y)]);
  add({ type: "ring", x, y, life: 1.4, maxLife: 1.4, size: 1400, color: "#3d9bff", width: 22 });
  add({ type: "ring", x, y, life: 1.1, maxLife: 1.1, size: 1000, color: "#9fdcff", width: 12 });
  add({ type: "ring", x, y, life: 0.6, maxLife: 0.6, size: 420, color: "#ffffff", width: 8 });
}

// Разряд глушилки (W1, «Каньон Ветров»): от грузовика расходятся голубые кольца радиусом radius
export function jamWave(x, y, radius) {
  recordEvent(["jamwave", r1(x), r1(y), radius]);
  add({ type: "ring", x, y, life: 0.9, maxLife: 0.9, size: radius, color: "#6fd3ff", width: 16 });
  add({ type: "ring", x, y, life: 0.7, maxLife: 0.7, size: radius * 0.75, color: "#bff0ff", width: 9 });
  add({ type: "ring", x, y, life: 0.4, maxLife: 0.4, size: radius * 0.35, color: "#ffffff", width: 6 });
}

// «Колокольный звон» (новый финал «Рождества», депо): от колокольни расходится широкая золотая волна. bellRungAt —
// когда звонили (performance.now, мс): по нему качается колокол на колокольне (render-depot.js)
export let bellRungAt = -Infinity;
export function bellWave(x, y) {
  recordEvent(["bellwave", r1(x), r1(y)]);
  bellRungAt = performance.now();
  add({ type: "ring", x, y, life: 2.2, maxLife: 2.2, size: 3600, color: "#ffd15f", width: 30 });
  add({ type: "ring", x, y, life: 1.7, maxLife: 1.7, size: 2600, color: "#fff3c4", width: 16 });
  add({ type: "ring", x, y, life: 1.2, maxLife: 1.2, size: 1500, color: "#ffb938", width: 12 });
  add({ type: "ring", x, y, life: 0.6, maxLife: 0.6, size: 360, color: "#ffffff", width: 8 });
}

// Луч телепортации (финал «Рождества», котёл): с неба в точку бьёт столб голубого света, у основания — кольца
export function teleportBeam(x, y) {
  recordEvent(["beam", r1(x), r1(y)]);
  add({ type: "beam", x, y, life: 1.5, maxLife: 1.5, size: 70 });
  add({ type: "ring", x, y, life: 0.9, maxLife: 0.9, size: 220, color: "#bfefff", width: 14 });
  add({ type: "ring", x, y, life: 0.6, maxLife: 0.6, size: 120, color: "#ffffff", width: 8 });
  sparksFx(x, y, "#bfefff", 16, 260);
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
  else if (kind === "pulse") pulseRing(a, b, c, d);
  else if (kind === "stunwave") stunWave(a, b);
  else if (kind === "jamwave") jamWave(a, b, c);
  else if (kind === "bellwave") bellWave(a, b);
  else if (kind === "beam") teleportBeam(a, b);
  else if (kind === "flame") flameBurst(a, b, c, d, e);
  else if (kind === "heal") healBeam(a, b, c, d, e);
  else if (kind === "zap") teslaArc(a, b, c, d, PALETTE[e] || PALETTE[0], event[6]);
  else return false;
  return true;
}

export function updateEffects(dt) {
  // Сцена может трясти камеру всё время (game.ambientShake, финал «Завода») — тряска не стихает ниже него
  game.shake = Math.max(game.ambientShake || 0, game.shake - dt * 40);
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
