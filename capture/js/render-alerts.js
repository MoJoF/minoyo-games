// --- ОТРИСОВКА: подсказки боя поверх мира, ночи и бури ---
// Стрелки врагов у края экрана, дуга попадания вокруг танка, зоны удара и знак «!» над танком, которому пора уезжать.
// Рисуется в координатах экрана (render.js, drawHud), после тьмы и мглы — чтобы их было видно всегда.
import { HURT_TIME, enemyArrows, hurtMarks } from "./alerts.js";
import { TOON_OUTLINE } from "./config.js";
import { viewers } from "./couch.js";
import { layerOf } from "./layers.js";
import { game } from "./state.js";
import { stormHere } from "./terrain.js";
import { HIT } from "./wastes.js";
import { weaponOf } from "./weapons.js";

const ARROW_RANGE = 1500; // дальше врагов не показываем
const ARROW_LIMIT = 8;
const SHOT_SIGHT = 900; // в буре и под землёй выстрел с такого расстояния выдаёт врага
const SHOT_TIME = 0.9;
const FOES = new Set(["tank", "turret", "boss", "queen", "fort", "snowman", "sleigh", "barkhan", "sboy"]);
const RED = "#ff4d5e";

// Когда враг стрелял последний раз: по отдаче ствола — она есть и у гостя
const shots = new WeakMap();
function shotAge(actor) {
  if (actor.recoil > 0.45) shots.set(actor, game.elapsed);
  const at = shots.get(actor);
  return at === undefined || at > game.elapsed ? Infinity : game.elapsed - at;
}

const segmentDistance = (px, py, x, y, dx, dy, length) => {
  const along = Math.max(0, Math.min(length, (px - x) * dx + (py - y) * dy));
  return Math.hypot(px - x - dx * along, py - y - dy * along);
};

// Своя мина не опасна. У гостя снаряды без команды — узнаём её по цвету стрелка.
const ownShell = (bullet, team) => (bullet.team !== undefined ? bullet.team === team
  : game.actors.some((actor) => actor.team === team && actor.palette === bullet.palette));

// Что сейчас ударит по отряду: круги (мины, камни, лазеры) и полосы (таран, заряженный луч). t — 0…1, близость удара.
function dangers(team) {
  const circles = [];
  const lanes = [];
  for (const bullet of game.bullets) {
    if (bullet.kind !== "shell" || ownShell(bullet, team) || bullet.firework) continue;
    circles.push({ x: bullet.targetX, y: bullet.targetY, r: bullet.splash, t: Math.min(1, bullet.age / bullet.flight) });
  }
  if (team === 0) {
    for (const hit of game.wastesHits) {
      const t = (game.elapsed - hit.at) / HIT.warn;
      if (t >= 0 && t < 1) circles.push({ x: hit.x, y: hit.y, r: HIT.radius, t });
    }
    for (const laser of game.lasers) if (laser.warn > 0) circles.push({ x: laser.x, y: laser.y, r: laser.r, t: 1 - Math.min(1, laser.warn / 1.2) });
  }
  for (const actor of game.actors) {
    if (!actor.alive || actor.team === team) continue;
    if (actor.ramAim) lanes.push({ x: actor.x, y: actor.y, dx: actor.ramAim.x, dy: actor.ramAim.y, length: 420, width: actor.radius });
    if (actor.chargeTimer > 0) {
      const weapon = weaponOf(actor);
      if (weapon.charge) lanes.push({ x: actor.x, y: actor.y, dx: actor.aimX, dy: actor.aimY, length: weapon.range, width: 6, thin: true });
    }
  }
  const boss = game.boss;
  if (boss && boss.alive && boss.team !== team && boss.bossState && boss.bossState.mode === "aim") {
    lanes.push({ x: boss.x, y: boss.y, dx: boss.bossState.chargeX, dy: boss.bossState.chargeY, length: 620, width: boss.radius });
  }
  return { circles, lanes };
}

function inDanger(actor, { circles, lanes }) {
  return circles.some((zone) => Math.hypot(zone.x - actor.x, zone.y - actor.y) < zone.r + actor.radius) ||
    lanes.some((lane) => segmentDistance(actor.x, actor.y, lane.x, lane.y, lane.dx, lane.dy, lane.length) < lane.width + actor.radius);
}

export function drawAlerts(ctx, camera, { viewW, viewH, unit, hidden, known }) {
  const me = game.player;
  if (!me || game.phase !== "running" || game.split) return;
  const sx = (x) => (x - camera.x) * camera.zoom;
  const sy = (y) => (y - camera.y) * camera.zoom;
  const own = viewers().filter((actor) => actor.alive);
  const night = Boolean(game.map.theme.night) || layerOf(me) === 1;
  const murky = night || (game.storm || 0) > 0.2;
  const threats = dangers(me.team);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // В темноте и в буре зоны удара повторяем поверх мглы
  if (murky) drawZonesOnTop(ctx, threats, sx, sy, camera.zoom, unit);
  const storm = stormHere(me.x, me.y) > 0.3;
  if (storm) drawShotGlints(ctx, me, sx, sy, unit, hidden);
  for (const actor of own) if (inDanger(actor, threats)) drawDangerSign(ctx, sx(actor.x), sy(actor.y) - (actor.radius + 44) * camera.zoom - 14 * unit, unit);
  for (const mark of hurtMarks()) drawHurtArc(ctx, mark, sx(mark.actor.x), sy(mark.actor.y), camera.zoom, unit);
  if (enemyArrows() && own.length) drawEnemyArrows(ctx, me, own, { viewW, viewH, unit, sx, sy, hidden, known, storm });
  ctx.restore();
}

function drawZonesOnTop(ctx, { circles, lanes }, sx, sy, zoom, unit) {
  const blink = 0.55 + 0.35 * Math.abs(Math.sin(game.elapsed * 9));
  for (const zone of circles) {
    ctx.globalAlpha = blink;
    ctx.strokeStyle = "#ff7a5c";
    ctx.lineWidth = 2.5 * unit;
    ctx.beginPath();
    ctx.arc(sx(zone.x), sy(zone.y), zone.r * zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = "#ff6a4d";
    ctx.beginPath();
    ctx.arc(sx(zone.x), sy(zone.y), zone.r * zoom * zone.t, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const lane of lanes) {
    ctx.globalAlpha = lane.thin ? blink : 0.22;
    ctx.strokeStyle = lane.thin ? "#8fe9ff" : "#ff3b4e";
    ctx.lineWidth = lane.thin ? 2 * unit : lane.width * 2 * zoom;
    ctx.beginPath();
    ctx.moveTo(sx(lane.x), sy(lane.y));
    ctx.lineTo(sx(lane.x + lane.dx * lane.length), sy(lane.y + lane.dy * lane.length));
    ctx.stroke();
  }
}

// Вспышка выстрела сквозь бурю: сам танк не виден, но понятно, откуда бьют
function drawShotGlints(ctx, me, sx, sy, unit, hidden) {
  for (const actor of game.actors) {
    if (!actor.alive || actor.team === me.team) continue;
    const age = shotAge(actor);
    if (age > SHOT_TIME || hidden(actor) || Math.hypot(actor.x - me.x, actor.y - me.y) > SHOT_SIGHT) continue;
    const left = 1 - age / SHOT_TIME;
    ctx.globalAlpha = left * 0.9;
    ctx.fillStyle = "#ffb27a";
    ctx.beginPath();
    ctx.arc(sx(actor.x), sy(actor.y), (4 + left * 5) * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = left * 0.35;
    ctx.beginPath();
    ctx.arc(sx(actor.x), sy(actor.y), (10 + left * 14) * unit, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDangerSign(ctx, x, y, unit) {
  const size = (13 + Math.abs(Math.sin(game.elapsed * 10)) * 2.5) * unit;
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size, y + size * 0.75);
  ctx.lineTo(x - size, y + size * 0.75);
  ctx.closePath();
  ctx.lineWidth = 6 * unit;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  ctx.fillStyle = RED;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 " + Math.round(size * 1.25) + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("!", x, y + size * 0.6);
}

function drawHurtArc(ctx, mark, x, y, zoom, unit) {
  const left = 1 - (game.elapsed - mark.at) / HURT_TIME;
  const radius = (mark.actor.radius + 34) * zoom + (1 - left) * 8 * unit;
  ctx.globalAlpha = Math.min(1, left * 1.6);
  for (const [width, color] of [[11, TOON_OUTLINE], [6.5, RED]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * unit;
    ctx.beginPath();
    ctx.arc(x, y, radius, mark.angle - 0.42, mark.angle + 0.42);
    ctx.stroke();
  }
  // Остриё показывает точную сторону
  const tip = radius + 14 * unit;
  const base = radius + 3 * unit;
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(mark.angle) * tip, y + Math.sin(mark.angle) * tip);
  ctx.lineTo(x + Math.cos(mark.angle - 0.14) * base, y + Math.sin(mark.angle - 0.14) * base);
  ctx.lineTo(x + Math.cos(mark.angle + 0.14) * base, y + Math.sin(mark.angle + 0.14) * base);
  ctx.closePath();
  ctx.fill();
}

// Ближние враги за краем экрана: маленькая стрелка их цвета. Знаем о них ровно столько же, сколько мини-карта;
// где мини-карты нет и в буре — только о тех, кто только что стрелял рядом.
function drawEnemyArrows(ctx, me, own, { viewW, viewH, unit, sx, sy, hidden, known, storm }) {
  const blind = storm || layerOf(me) === 1 || Boolean(game.mission && game.mission.def.noMinimap);
  const list = [];
  for (const actor of game.actors) {
    if (!actor.alive || actor.team === me.team || !FOES.has(actor.kind) || layerOf(actor) !== layerOf(me)) continue;
    const x = sx(actor.x);
    const y = sy(actor.y);
    const reach = (actor.radius || 18) * 0.5;
    if (x > -reach && y > -reach && x < viewW + reach && y < viewH + reach) continue;
    const distance = Math.min(...own.map((mine) => Math.hypot(actor.x - mine.x, actor.y - mine.y)));
    if (distance > ARROW_RANGE) continue;
    const fired = shotAge(actor) < SHOT_TIME && distance < SHOT_SIGHT;
    if (hidden(actor) || (blind ? !fired && !(storm && known(actor)) : !known(actor))) continue;
    // Туда уже показывает крупная стрелка задания (босс, цель)
    if (game.markers.some((marker) => Math.hypot(marker.x - actor.x, marker.y - actor.y) < 80)) continue;
    list.push({ actor, x, y, distance, fired });
  }
  list.sort((a, b) => a.distance - b.distance);
  const edge = 15 * unit;
  const placed = [];
  for (const { actor, x, y, distance, fired } of list) {
    if (placed.length >= ARROW_LIMIT) break;
    const dx = x - viewW / 2;
    const dy = y - viewH / 2;
    const scale = Math.min((viewW / 2 - edge) / Math.abs(dx || 1), (viewH / 2 - edge) / Math.abs(dy || 1));
    const px = viewW / 2 + dx * scale;
    const py = viewH / 2 + dy * scale;
    if (placed.some((other) => Math.hypot(other.px - px, other.py - py) < 16 * unit)) continue;
    placed.push({ px, py });
    const size = (fired ? 13 : 10.5) * unit;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.globalAlpha = fired ? 1 : Math.max(0.6, 1 - distance / ARROW_RANGE * 0.5);
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.75, -size * 0.85);
    ctx.lineTo(-size * 0.3, 0);
    ctx.lineTo(-size * 0.75, size * 0.85);
    ctx.closePath();
    ctx.lineWidth = 4 * unit;
    ctx.strokeStyle = fired ? "#ffffff" : TOON_OUTLINE;
    ctx.stroke();
    ctx.fillStyle = actor.palette.color;
    ctx.fill();
    ctx.restore();
  }
}
