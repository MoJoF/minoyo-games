// --- ОТРИСОВКА ---
// Мультяшный стиль: толстый тёмный контур, плоские яркие цвета, блик сверху.
import { MOBILE_ZOOM, PICKUPS, TOON_OUTLINE, VIEW_HEIGHT, VIEW_WIDTH, COVER_MAX_HEALTH, GUARDIAN_HEALTH } from "./config.js";
import { game } from "./state.js";
import { weaponOf } from "./weapons.js";
import { castRay } from "./world.js";

const canvas = document.getElementById("battlefield");
const ctx = canvas.getContext("2d");
const phoneLandscape = window.matchMedia("(pointer: coarse) and (orientation: landscape) and (max-height: 600px)");

let viewW = VIEW_WIDTH;
let viewH = VIEW_HEIGHT;
let pixelRatio = 1;
let groundCache = null;
let groundKey = "";

// --- Камера ---
// Сколько экранных пикселей на единицу карты. На компьютере поле занимает всю ширину панели,
// но не приближает сильнее, чем в 1.6 раза от «вся высота карты в кадре».
const MAX_DESKTOP_ZOOM = 1.6;

export function resizeCanvas() {
  const deviceRatio = Math.min(window.devicePixelRatio || 1, 2);
  const wrap = canvas.parentElement;
  if (phoneLandscape.matches) {
    // Телефон боком: видимая область растягивается на всю ширину экрана.
    wrap.style.width = "";
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    viewH = VIEW_HEIGHT;
    viewW = VIEW_HEIGHT * rect.width / rect.height;
    canvas.width = Math.round(rect.width * deviceRatio);
    canvas.height = Math.round(rect.height * deviceRatio);
    pixelRatio = canvas.height / viewH;
    return;
  }
  const panelWidth = wrap.parentElement.clientWidth;
  const height = wrap.clientHeight;
  if (!panelWidth || !height) return;
  let width = panelWidth;
  let scale = height / VIEW_HEIGHT;
  if (game.map) {
    // Стараемся заполнить ширину картой; если карта уже вся по ширине — поле уже панели.
    const fit = height / VIEW_HEIGHT;
    scale = Math.min(Math.max(panelWidth / game.map.width, fit), fit * MAX_DESKTOP_ZOOM);
    width = Math.min(panelWidth, Math.round(game.map.width * scale));
  }
  wrap.style.width = width + "px";
  viewW = width / scale;
  viewH = height / scale;
  canvas.width = Math.round(width * deviceRatio);
  canvas.height = Math.round(height * deviceRatio);
  pixelRatio = canvas.height / viewH;
}

export function cameraView() {
  const map = game.map || { width: VIEW_WIDTH, height: VIEW_HEIGHT };
  const zoom = phoneLandscape.matches ? MOBILE_ZOOM : 1;
  const width = viewW / zoom;
  const height = viewH / zoom;
  const focus = game.player || { x: map.width / 2, y: map.height / 2 };
  const axis = (center, view, world) => view >= world
    ? (world - view) / 2
    : Math.max(0, Math.min(world - view, center - view / 2));
  return { zoom, width, height, x: axis(focus.x, width, map.width), y: axis(focus.y, height, map.height) };
}

export function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const camera = cameraView();
  const map = game.map || { width: VIEW_WIDTH, height: VIEW_HEIGHT };
  const x = camera.x + (clientX - rect.left) * viewW / rect.width / camera.zoom;
  const y = camera.y + (clientY - rect.top) * viewH / rect.height / camera.zoom;
  return { x: Math.max(0, Math.min(map.width, x)), y: Math.max(0, Math.min(map.height, y)) };
}

// --- Мультяшные примитивы ---
function toonPath(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function toonRect(x, y, w, h, r, fill, outline = 3) {
  toonPath(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.lineWidth = outline;
    ctx.lineJoin = "round";
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
  }
}

function toonCircle(x, y, r, fill, outline = 3) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) {
    ctx.lineWidth = outline;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
  }
}

function toonText(text, x, y, size, fill, weight = 800) {
  ctx.font = weight + " " + size + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size / 4);
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function toonMeter(x, y, w, h, ratio, fill, segments) {
  toonRect(x, y, w, h, h / 2, "#2a2f3d", 0);
  const value = Math.max(0, Math.min(1, ratio));
  if (value > 0) {
    ctx.save();
    toonPath(x, y, w, h, h / 2);
    ctx.clip();
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w * value, h);
    ctx.fillStyle = "rgba(255,255,255,.35)";
    ctx.fillRect(x, y, w * value, h * 0.38);
    ctx.restore();
  }
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 1.5;
  for (let index = 1; index < segments; index += 1) {
    const lineX = x + w * index / segments;
    ctx.beginPath();
    ctx.moveTo(lineX, y);
    ctx.lineTo(lineX, y + h);
    ctx.stroke();
  }
  toonPath(x, y, w, h, h / 2);
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

// --- Земля (рисуется один раз на матч) ---
function buildGround() {
  const map = game.map;
  const key = map.id + ":" + game.modeDef.id;
  if (groundKey === key && groundCache) return groundCache;
  groundKey = key;
  groundCache = document.createElement("canvas");
  groundCache.width = map.width;
  groundCache.height = map.height;
  const g = groundCache.getContext("2d");
  g.fillStyle = map.theme.ground;
  g.fillRect(0, 0, map.width, map.height);
  for (let row = 0; row < Math.ceil(map.height / 40); row += 1) {
    for (let column = 0; column < Math.ceil(map.width / 40); column += 1) {
      const shade = (row * 17 + column * 29) % 4;
      if (shade === 3) continue;
      g.fillStyle = shade === 1 ? map.theme.tileDark : map.theme.tileLight;
      g.fillRect(column * 40, row * 40, 40, 40);
    }
  }
  // Пучки травы и камешки — просто для живости.
  let seed = map.width * 7 + map.height;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let index = 0; index < map.width * map.height / 9000; index += 1) {
    const x = random() * map.width;
    const y = random() * map.height;
    g.fillStyle = random() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)";
    g.beginPath();
    g.ellipse(x, y, 3 + random() * 5, 2 + random() * 3, random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const showBases = game.modeDef.teamBased || game.modeDef.id === "flags4";
  if (showBases) {
    game.usedBases.forEach((base, team) => {
      const palette = game.teams[team] ? game.teams[team].palette : null;
      if (!palette) return;
      g.fillStyle = palette.zone;
      g.fillRect(base.rect.x + 18, base.rect.y + 18, base.rect.w - 36, base.rect.h - 36);
    });
  }
  g.strokeStyle = map.theme.border;
  g.lineWidth = 3;
  g.strokeRect(6, 6, map.width - 12, map.height - 12);
  return groundCache;
}

function drawGround() {
  ctx.drawImage(buildGround(), 0, 0);
  for (const effect of game.effects) {
    if (effect.type !== "scorch") continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, effect.life / 4) * 0.55;
    ctx.translate(effect.x, effect.y);
    ctx.rotate(effect.rotation);
    ctx.fillStyle = "#0d0f0c";
    ctx.beginPath();
    ctx.ellipse(0, 0, effect.size, effect.size * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawWalls() {
  for (const obstacle of game.obstacles) {
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.fillRect(obstacle.x + 4, obstacle.y + 6, obstacle.w, obstacle.h);
    if (obstacle.destructible) {
      const ratio = obstacle.health / COVER_MAX_HEALTH;
      const fill = ratio > 2 / 3 ? "#c0634a" : ratio > 1 / 3 ? "#9c4e3c" : "#7a3d32";
      toonRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 3, fill);
      ctx.save();
      toonPath(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 3);
      ctx.clip();
      ctx.fillStyle = "rgba(255,214,180,.28)";
      ctx.fillRect(obstacle.x, obstacle.y, obstacle.w, 4);
      ctx.strokeStyle = "rgba(40,16,12,.55)";
      ctx.lineWidth = 1.5;
      const horizontal = obstacle.w >= obstacle.h;
      const length = horizontal ? obstacle.w : obstacle.h;
      for (let offset = 13; offset < length; offset += 13) {
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(obstacle.x + offset, obstacle.y);
          ctx.lineTo(obstacle.x + offset, obstacle.y + obstacle.h);
        } else {
          ctx.moveTo(obstacle.x, obstacle.y + offset);
          ctx.lineTo(obstacle.x + obstacle.w, obstacle.y + offset);
        }
        ctx.stroke();
      }
      if (ratio <= 2 / 3) {
        ctx.strokeStyle = "rgba(20,8,6,.75)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(obstacle.x + obstacle.w * 0.3, obstacle.y);
        ctx.lineTo(obstacle.x + obstacle.w * 0.45, obstacle.y + obstacle.h * 0.6);
        ctx.lineTo(obstacle.x + obstacle.w * 0.6, obstacle.y + obstacle.h);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      toonRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 4, "#8a95a0");
      ctx.save();
      toonPath(obstacle.x, obstacle.y, obstacle.w, obstacle.h, 4);
      ctx.clip();
      ctx.fillStyle = "rgba(235,242,248,.35)";
      ctx.fillRect(obstacle.x, obstacle.y, obstacle.w, 5);
      ctx.fillStyle = "rgba(0,0,0,.14)";
      ctx.fillRect(obstacle.x, obstacle.y + obstacle.h - 5, obstacle.w, 5);
      ctx.restore();
    }
  }
}

// --- Флаги, точки, бонусы ---
function drawFlagBase(flag) {
  const palette = game.teams[flag.team].palette;
  ctx.fillStyle = "rgba(12,21,18,.75)";
  ctx.beginPath();
  ctx.arc(flag.home.x, flag.home.y + 8, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = palette.flag;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawFlagShape(x, y, palette, scale = 1.5, wave = 0) {
  const groundY = y + 8;
  const poleTop = groundY - 29 * scale;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath();
  ctx.ellipse(x + 3, groundY + 2, 10 * scale, 4 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = "round";
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.lineWidth = 3 * scale + 3;
  ctx.beginPath();
  ctx.moveTo(x, groundY);
  ctx.lineTo(x, poleTop);
  ctx.stroke();
  ctx.strokeStyle = "#e7eceb";
  ctx.lineWidth = 3 * scale;
  ctx.stroke();
  ctx.lineCap = "butt";
  const flutter = Math.sin(game.elapsed * 6 + wave) * 2 * scale;
  ctx.beginPath();
  ctx.moveTo(x + scale, poleTop);
  ctx.quadraticCurveTo(x + 10 * scale, poleTop + 2 * scale + flutter, x + 20 * scale, poleTop + 6 * scale);
  ctx.quadraticCurveTo(x + 10 * scale, poleTop + 10 * scale + flutter, x + scale, poleTop + 13 * scale);
  ctx.closePath();
  ctx.fillStyle = palette.flag;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
}

function drawPoints() {
  for (const point of game.points) {
    const owner = point.owner >= 0 ? game.teams[point.owner].palette : null;
    const capturing = point.capturingTeam >= 0 ? game.teams[point.capturingTeam].palette : null;
    ctx.beginPath();
    ctx.arc(point.x, point.y, point.radius, 0, Math.PI * 2);
    ctx.fillStyle = owner ? owner.zone.replace(/[\d.]+\)$/, ".22)") : "rgba(255,255,255,.06)";
    ctx.fill();
    ctx.setLineDash(point.contested ? [4, 6] : [12, 8]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = owner ? owner.color : "rgba(255,255,255,.4)";
    ctx.stroke();
    ctx.setLineDash([]);
    if (capturing && point.progress > 0 && point.progress < 1) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, point.radius - 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * point.progress);
      ctx.lineWidth = 7;
      ctx.strokeStyle = capturing.color;
      ctx.stroke();
    }
    toonCircle(point.x, point.y, 20, owner ? owner.color : "#d9e2e0");
    toonText(point.id, point.x, point.y + 8, 22, "#ffffff", 900);
  }
}

function drawPickups() {
  for (const pickup of game.pickups) {
    if (!pickup.active) continue;
    const info = PICKUPS[pickup.type];
    const bob = Math.sin(game.elapsed * 3 + pickup.x) * 3;
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(pickup.x + 2, pickup.y + 14, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = info.color;
    ctx.shadowBlur = 12;
    toonRect(pickup.x - 15, pickup.y - 15 + bob, 30, 30, 8, info.color);
    ctx.restore();
    toonRect(pickup.x - 11, pickup.y - 12 + bob, 22, 6, 3, "rgba(255,255,255,.45)", 0);
    toonText(info.short, pickup.x, pickup.y + 7 + bob, 17, "#ffffff", 900);
  }
}

// --- Танки ---
function drawTankTracks(phase) {
  for (const top of [-23, 12]) {
    toonRect(-24, top, 48, 11, 4, "#2e3342");
    ctx.save();
    toonPath(-22, top + 2, 44, 7, 3);
    ctx.clip();
    ctx.strokeStyle = "#4e566c";
    ctx.lineWidth = 2;
    const offset = ((phase % 7) + 7) % 7;
    for (let x = -29 + offset; x < 26; x += 7) {
      ctx.beginPath();
      ctx.moveTo(x, top + 1);
      ctx.lineTo(x, top + 10);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawTankBarrel(actor, bodyColor) {
  const recoil = actor.recoil * 4;
  if (actor.weaponId === "tweens") {
    [-9, 3].forEach((y, index) => {
      const kick = (actor.barrelSide === (index === 0 ? -1 : 1)) ? recoil : 0;
      toonRect(3 - kick, y, 29, 6, 2.5, bodyColor);
      toonRect(26 - kick, y - 1.5, 8, 9, 2.5, TOON_OUTLINE, 0);
    });
  } else if (actor.weaponId === "railgun") {
    toonRect(2 - recoil, -4.5, 40, 9, 3, "#3a4052");
    ctx.save();
    ctx.shadowColor = "#49eaff";
    ctx.shadowBlur = 8;
    for (const x of [15, 23, 31]) toonRect(x - recoil, -6.5, 4, 13, 1.5, "#69e9ff", 2);
    toonRect(38 - recoil, -3.5, 7, 7, 2, "#c8faff", 2);
    ctx.restore();
  } else {
    toonRect(3 - recoil, -5.5, 31, 11, 3.5, bodyColor);
    toonRect(26 - recoil, -7, 10, 14, 3, TOON_OUTLINE, 0);
  }
}

function drawLaserSight(actor) {
  if (actor.chargeTimer <= 0) return;
  const weapon = weaponOf(actor);
  const progress = 1 - actor.chargeTimer / weapon.charge;
  const tip = actor.radius + 14 * actor.scale;
  const originX = actor.x + actor.aimX * tip;
  const originY = actor.y + actor.aimY * tip;
  const ray = castRay(originX, originY, actor.aimX, actor.aimY, weapon.range);
  ctx.save();
  ctx.globalAlpha = 0.25 + progress * 0.55;
  ctx.strokeStyle = actor.palette.light;
  ctx.lineWidth = 1.5 + progress * 2;
  ctx.setLineDash([10, 7]);
  ctx.lineDashOffset = -game.elapsed * 60;
  ctx.beginPath();
  ctx.moveTo(originX, originY);
  ctx.lineTo(originX + actor.aimX * ray.distance, originY + actor.aimY * ray.distance);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.5 + progress * 0.5;
  ctx.fillStyle = "#e8fdff";
  ctx.shadowColor = "#4beaff";
  ctx.shadowBlur = 8 + progress * 14;
  ctx.beginPath();
  ctx.arc(originX + actor.aimX * 6, originY + actor.aimY * 6, 3 + progress * 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawActor(actor) {
  if (!actor.alive) return;
  const palette = actor.palette;
  const flashing = actor.hitFlash > 0;
  const bodyColor = flashing ? "#ffffff" : palette.color;

  ctx.save();
  ctx.translate(actor.x, actor.y);
  ctx.scale(actor.scale, actor.scale);

  ctx.save();
  ctx.translate(3, 7);
  ctx.rotate(actor.hullAngle);
  toonPath(-25, -24, 50, 48, 10);
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.fill();
  ctx.restore();

  if (actor.invulnerable > 0 && Math.floor(game.elapsed * 10) % 2 === 0) {
    ctx.strokeStyle = "rgba(245,248,255,.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (actor.buffs.damage > 0 || actor.buffs.speed > 0) {
    ctx.save();
    ctx.globalAlpha = 0.45 + Math.sin(game.elapsed * 10) * 0.15;
    ctx.strokeStyle = actor.buffs.damage > 0 ? PICKUPS.damage.color : PICKUPS.speed.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.rotate(actor.hullAngle);
  drawTankTracks(actor.trackPhase);
  toonRect(-19, -14, 38, 28, 7, bodyColor);
  if (!flashing) {
    toonRect(-15, -11, 30, 6, 3, palette.light, 0);
    toonRect(-15, 6, 30, 4, 2, palette.dark, 0);
    toonRect(14, -10, 3.5, 5, 1.5, "#fff3c4", 0);
    toonRect(14, 5, 3.5, 5, 1.5, "#fff3c4", 0);
  }
  ctx.restore();

  ctx.save();
  ctx.rotate(Math.atan2(actor.aimY, actor.aimX));
  drawTankBarrel(actor, bodyColor);
  ctx.restore();
  toonCircle(0, 0, 12.5, bodyColor);
  if (!flashing) {
    toonCircle(-3.5, -4, 5, palette.light, 0);
    toonCircle(0, 0, 3.4, palette.dark, 0);
  }
  ctx.restore();

  const top = actor.y - actor.radius;
  toonMeter(actor.x - 23, top - 21, 46, 8, actor.health / actor.maxHealth,
    actor.health <= 1 ? "#ff5d6a" : "#6ee59f", actor.maxHealth);
  const label = actor.name + (actor.buffs.damage > 0 ? " ×2" : "") + (actor.buffs.speed > 0 ? " »" : "");
  toonText(label, actor.x, top - 28, 15, actor === game.player ? "#fff6c8" : "#ffffff");

  if (actor === game.player) {
    const weapon = weaponOf(actor);
    const reloading = actor.reloadTimer > 0;
    const progress = reloading ? 1 - actor.reloadTimer / weapon.reload : actor.ammo / weapon.magazine;
    toonMeter(actor.x - 22, actor.y + actor.radius + 10, 44, 7, progress,
      reloading ? "#ffc879" : palette.flag, reloading ? 1 : Math.min(weapon.magazine, 12));
  }
  if (actor.carrying) {
    drawFlagShape(actor.x - 8, actor.y - 4, game.teams[actor.carrying.team].palette, 1.1, actor.x);
  }
}

// --- Страж, кристалл, помощник ---
function drawGuardian() {
  const guardian = game.guardian;
  if (!guardian || !guardian.alive) return;
  ctx.save();
  ctx.translate(guardian.x, guardian.y);
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath();
  ctx.ellipse(4, 10, guardian.radius, guardian.radius * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(Math.atan2(guardian.aimY, guardian.aimX) + Math.PI / 2);
  const r = guardian.radius;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.1);
  ctx.lineTo(r, r * 0.8);
  ctx.lineTo(-r, r * 0.8);
  ctx.closePath();
  ctx.fillStyle = guardian.hitFlash > 0 ? "#ffffff" : "#9c55d8";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.strokeStyle = TOON_OUTLINE;
  ctx.stroke();
  toonCircle(0, 0, 7, "#f0d7ff", 3);
  toonCircle(0, 0, 3, TOON_OUTLINE, 0);
  ctx.restore();
  toonMeter(guardian.x - 36, guardian.y - r - 22, 72, 9, guardian.health / GUARDIAN_HEALTH, "#c17cff", 4);
  toonText("СТРАЖ", guardian.x, guardian.y - r - 29, 15, "#edddff");
}

function drawDiamond() {
  const diamond = game.diamond;
  if (!diamond) return;
  const pulse = 1 + Math.sin(game.elapsed * 5) * 0.1;
  const size = diamond.radius * pulse;
  ctx.save();
  ctx.translate(diamond.x, diamond.y);
  ctx.rotate(Math.PI / 4);
  ctx.shadowColor = "#c38aff";
  ctx.shadowBlur = 16;
  toonRect(-size * 0.72, -size * 0.72, size * 1.44, size * 1.44, 3, "#a85cff");
  ctx.shadowBlur = 0;
  toonRect(-size * 0.5, -size * 0.5, size * 0.5, size * 0.5, 2, "#e4c8ff", 0);
  ctx.restore();
}

function drawCompanion() {
  const companion = game.companion;
  if (!companion) return;
  ctx.save();
  ctx.translate(companion.x, companion.y);
  ctx.rotate(Math.atan2(companion.aimY, companion.aimX));
  toonRect(-9, -9, 18, 18, 6, "#ff9d38");
  toonRect(6, -3, 9, 6, 2, TOON_OUTLINE, 0);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = "#ffe0a6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const spin = game.elapsed * 30;
  ctx.moveTo(companion.x + Math.cos(spin) * 13, companion.y - 12 + Math.sin(spin) * 3);
  ctx.lineTo(companion.x - Math.cos(spin) * 13, companion.y - 12 - Math.sin(spin) * 3);
  ctx.stroke();
  ctx.restore();
}

// --- Снаряды и лучи ---
function drawBullets() {
  for (const bullet of game.bullets) {
    const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
    const tailX = bullet.x - bullet.vx / speed * bullet.radius * 3;
    const tailY = bullet.y - bullet.vy / speed * bullet.radius * 3;
    ctx.lineCap = "round";
    ctx.strokeStyle = bullet.boosted ? "rgba(255,138,92,.55)" : "rgba(255,255,255,.35)";
    ctx.lineWidth = bullet.radius * 1.6;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
    ctx.lineCap = "butt";
    toonCircle(bullet.x, bullet.y, bullet.radius, bullet.boosted ? "#ffb08a" : bullet.palette.light, 2);
  }
}

function drawBeams() {
  ctx.save();
  ctx.lineCap = "round";
  for (const beam of game.beams) {
    const alpha = Math.max(0, beam.life / beam.maxLife);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.lineWidth = 14 * alpha + 4;
    ctx.beginPath();
    ctx.moveTo(beam.startX, beam.startY);
    ctx.lineTo(beam.endX, beam.endY);
    ctx.stroke();
    ctx.strokeStyle = beam.palette.color;
    ctx.lineWidth = 12 * alpha + 2;
    ctx.stroke();
    ctx.strokeStyle = "#f3feff";
    ctx.lineWidth = 4 * alpha + 1;
    ctx.stroke();
  }
  ctx.restore();
}

// --- Эффекты ---
function drawEffects() {
  for (const effect of game.effects) {
    const t = effect.life / effect.maxLife;
    if (effect.type === "spark") {
      ctx.globalAlpha = t;
      ctx.fillStyle = effect.color;
      ctx.fillRect(effect.x - effect.size / 2, effect.y - effect.size / 2, effect.size, effect.size);
    } else if (effect.type === "debris") {
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.translate(effect.x, effect.y);
      ctx.rotate(effect.rotation);
      toonRect(-effect.size / 2, -effect.size / 2, effect.size, effect.size, 1.5, effect.color, 2);
      ctx.restore();
    } else if (effect.type === "ring") {
      ctx.globalAlpha = t;
      ctx.strokeStyle = effect.color;
      ctx.lineWidth = 5 * t + 1;
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, effect.size * (1 - t * 0.85), 0, Math.PI * 2);
      ctx.stroke();
    } else if (effect.type === "blast") {
      ctx.globalAlpha = t;
      toonCircle(effect.x, effect.y, effect.size * (1.2 - t * 0.5), t > 0.6 ? "#fff3c4" : "#ff9d38", 4);
    } else if (effect.type === "flash") {
      ctx.save();
      ctx.globalAlpha = t;
      ctx.translate(effect.x, effect.y);
      ctx.rotate(effect.angle);
      ctx.fillStyle = "#fff3c4";
      ctx.beginPath();
      ctx.ellipse(6 * effect.size, 0, 11 * effect.size, 6 * effect.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffb347";
      ctx.beginPath();
      ctx.ellipse(4 * effect.size, 0, 6 * effect.size, 3.5 * effect.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (effect.type === "text") {
      ctx.globalAlpha = Math.min(1, t * 2);
      toonText(effect.text, effect.x, effect.y, 16, effect.color, 900);
    }
  }
  ctx.globalAlpha = 1;
}

// --- Подсказки по краям экрана: где флаги ---
function offscreenTargets() {
  const targets = [];
  const player = game.player;
  if (!player) return targets;
  for (const flag of game.flags) {
    const palette = game.teams[flag.team].palette;
    const position = flag.state === "carried" && flag.carrier ? flag.carrier : flag;
    if (flag.team === player.team && flag.state === "home") continue;
    targets.push({ x: position.x, y: position.y, color: palette.flag, label: flag.team === player.team ? "!" : "⚑" });
  }
  for (const point of game.points) {
    const owner = point.owner >= 0 ? game.teams[point.owner].palette.color : "#d9e2e0";
    targets.push({ x: point.x, y: point.y, color: owner, label: point.id });
  }
  return targets;
}

function drawOffscreenIndicators(camera) {
  const margin = 34;
  for (const target of offscreenTargets()) {
    const sx = (target.x - camera.x) * camera.zoom;
    const sy = (target.y - camera.y) * camera.zoom;
    if (sx >= 0 && sy >= 0 && sx <= viewW && sy <= viewH) continue;
    const cx = viewW / 2;
    const cy = viewH / 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const scale = Math.min((cx - margin) / Math.abs(dx || 1), (cy - margin) / Math.abs(dy || 1));
    const x = cx + dx * scale;
    const y = cy + dy * scale;
    const angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(14, -11);
    ctx.lineTo(14, 11);
    ctx.closePath();
    ctx.fillStyle = target.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = TOON_OUTLINE;
    ctx.stroke();
    ctx.restore();
    toonCircle(x, y, 17, target.color);
    toonText(target.label, x, y + 6, 17, "#ffffff", 900);
  }
}

function drawRespawnCountdown() {
  const player = game.player;
  const centerX = viewW / 2;
  const centerY = viewH / 2;
  toonRect(centerX - 196, centerY - 150, 392, 300, 28, "rgba(17,22,34,.88)", 5);
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.font = "900 140px system-ui, sans-serif";
  ctx.lineWidth = 10;
  ctx.strokeStyle = TOON_OUTLINE;
  const seconds = String(Math.max(0, Math.ceil(player.respawnTimer)));
  ctx.strokeText(seconds, centerX, centerY + 40);
  ctx.fillStyle = "#fff6c8";
  ctx.fillText(seconds, centerX, centerY + 40);
  toonText("ВОЗВРАЩЕНИЕ В БОЙ", centerX, centerY + 100, 26, "#a9d8ff");
}

function drawLowHealth() {
  const player = game.player;
  if (!player || !player.alive || player.health > 1) return;
  const pulse = 0.35 + Math.sin(game.elapsed * 6) * 0.12;
  const gradient = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.35, viewW / 2, viewH / 2, viewH * 0.8);
  gradient.addColorStop(0, "rgba(255,40,60,0)");
  gradient.addColorStop(1, "rgba(255,40,60," + pulse + ")");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, viewW, viewH);
}

// --- Кадр ---
export function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0b1018";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!game.map || !game.player) return;
  const camera = cameraView();
  const shakeX = (Math.random() * 2 - 1) * game.shake;
  const shakeY = (Math.random() * 2 - 1) * game.shake;
  const scale = pixelRatio * camera.zoom;
  ctx.setTransform(scale, 0, 0, scale, -scale * camera.x + shakeX * pixelRatio, -scale * camera.y + shakeY * pixelRatio);

  drawGround();
  drawPoints();
  for (const flag of game.flags) drawFlagBase(flag);
  drawPickups();
  drawWalls();
  for (const flag of game.flags) {
    if (flag.state !== "carried") drawFlagShape(flag.x, flag.y, game.teams[flag.team].palette, 1.5, flag.team);
  }
  drawBeams();
  for (const actor of game.actors) {
    if (actor.alive) drawLaserSight(actor);
  }
  drawBullets();
  drawGuardian();
  drawDiamond();
  for (const actor of game.actors) drawActor(actor);
  drawCompanion();
  drawEffects();

  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawLowHealth();
  drawOffscreenIndicators(camera);
  if (!game.player.alive && game.phase === "running") drawRespawnCountdown();
}

// --- Только визуал: поворот корпуса по ходу, гусеницы, вибрация телефона ---
function normalizeAngle(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function updateTankVisuals(dt) {
  for (const actor of game.actors) {
    const dx = actor.x - actor.renderX;
    const dy = actor.y - actor.renderY;
    const moved = Math.hypot(dx, dy);
    actor.renderX = actor.x;
    actor.renderY = actor.y;
    if (actor === game.player && actor.health < actor.renderHealth && navigator.vibrate) {
      navigator.vibrate(actor.health <= 0 ? 140 : 35);
    }
    actor.renderHealth = actor.health;
    if (moved > 80) {
      actor.hullAngle = Math.atan2(actor.aimY, actor.aimX);
      actor.hullTarget = actor.hullAngle;
      continue;
    }
    if (moved > 0.05) {
      const heading = Math.atan2(dy, dx);
      const reverse = Math.abs(normalizeAngle(heading - actor.hullAngle)) > Math.PI / 2 + 0.2;
      actor.hullTarget = reverse ? heading + Math.PI : heading;
      actor.trackPhase += reverse ? -moved : moved;
    }
    const diff = normalizeAngle(actor.hullTarget - actor.hullAngle);
    const maxTurn = 9 * dt;
    actor.hullAngle = normalizeAngle(actor.hullAngle + Math.max(-maxTurn, Math.min(maxTurn, diff)));
  }
}
