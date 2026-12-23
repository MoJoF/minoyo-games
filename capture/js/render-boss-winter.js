// --- РИСОВАНИЕ «МЕТЕЛИ» (winter-6; логика — js/boss-winter.js) ---
// Матка роя: сверху (drawQueenTop) и сбоку (drawQueenSide). Сцена 2: небо и горы ущелья, ледяные шпили, грузовые дроны,
// полоса тарана. Сцена 3: прожекторы, их лучи, глаза в темноте, остов на льду. Формы — округлые (js/toon.js).
import { TOON_OUTLINE } from "./config.js";
import { DASH, ICE, LAMP, iceX, lampAngle, lampLit, lampReady } from "./boss-winter.js";
import { drawStrip, roundPath, strip, toonCircle, toonRect, toonShape } from "./toon.js";

const SHELL = { base: "#6d82a6", light: "#93a9cc", dark: "#4c5d7d", belly: "#3d4b66" };

// --- Матка ---
function rotor(g, x, y, r, time, flat = 1, stopped = false) {
  g.fillStyle = "rgba(225,240,255,.42)";
  g.beginPath();
  g.ellipse(x, y, r, r * flat, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(40,50,70,.65)";
  g.lineCap = "round";
  g.lineWidth = Math.max(2.5, r * 0.14);
  const spin = stopped ? x : time * 30 + x;
  g.beginPath();
  g.moveTo(x + Math.cos(spin) * r * 0.86, y + Math.sin(spin) * r * 0.86 * flat);
  g.lineTo(x - Math.cos(spin) * r * 0.86, y - Math.sin(spin) * r * 0.86 * flat);
  g.stroke();
}

function core(mode, time) {
  if (mode === "call") return ["255,255,255", 0.7 + Math.sin(time * 20) * 0.3];
  if (mode === "ringCharge" || mode === "dashAim" || mode === "dash") return ["255,96,110", 0.75 + Math.sin(time * 22) * 0.25];
  if (mode === "freeze") return ["190,245,255", 0.7 + Math.sin(time * 20) * 0.3];
  if (mode === "tired" || mode === "down" || mode === "dying") return ["255,190,90", 0.4 + Math.sin(time * 14) * 0.3];
  return ["127,216,255", 0.55 + Math.sin(time * 3) * 0.2];
}

export function drawQueenTop(g, queen, time, mode, swarmed) {
  const r = queen.radius;
  const flashing = queen.hitFlash > 0;
  const down = mode === "down" || mode === "dying";
  const [tone, glow] = core(mode, time);
  g.save();
  g.fillStyle = "rgba(24,40,66,.28)";
  g.beginPath();
  g.ellipse(queen.x + (down ? 6 : 22), queen.y + (down ? 10 : 34), r * 1.25, r * 0.95, 0, 0, Math.PI * 2);
  g.fill();
  if (swarmed) {
    g.strokeStyle = "rgba(127,216,255," + (0.45 + Math.sin(time * 6) * 0.2) + ")";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(queen.x, queen.y, r + 30, 0, Math.PI * 2);
    g.stroke();
  }
  g.translate(queen.x, queen.y);
  g.save();
  g.rotate(down ? 0.4 : time * 0.6);
  for (let index = 0; index < 6; index += 1) {
    const angle = index * Math.PI / 3;
    const ax = Math.cos(angle) * r * 1.15;
    const ay = Math.sin(angle) * r * 1.15;
    g.lineCap = "round";
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 15;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(ax, ay);
    g.stroke();
    g.strokeStyle = flashing ? "#ffffff" : SHELL.dark;
    g.lineWidth = 9;
    g.stroke();
    // Кольцо вокруг винта
    toonCircle(g, ax, ay, r * 0.46, "rgba(40,52,78,.55)", 5);
    g.strokeStyle = flashing ? "#ffffff" : SHELL.light;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(ax, ay, r * 0.44, 0, Math.PI * 2);
    g.stroke();
    rotor(g, ax, ay, r * 0.38, time, 1, down);
    toonCircle(g, ax, ay, 4.5, SHELL.light, 2);
  }
  g.restore();
  // Корпус: шестигранник с мягкими углами и снежной шапкой
  const hull = (size) => Array.from({ length: 6 }, (_, index) => {
    const angle = index * Math.PI / 3 + Math.PI / 6;
    return [Math.cos(angle) * r * size, Math.sin(angle) * r * size];
  });
  toonShape(g, hull(0.98), flashing ? "#ffffff" : SHELL.base, 4, 18);
  if (!flashing) {
    roundPath(g, hull(0.74), 15);
    g.fillStyle = SHELL.light;
    g.fill();
    g.fillStyle = "rgba(255,255,255,.75)";
    g.beginPath();
    g.ellipse(-r * 0.28, -r * 0.5, r * 0.36, r * 0.15, -0.35, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "rgba(" + tone + "," + glow * 0.35 + ")";
  g.beginPath();
  g.arc(0, 0, r * (mode === "call" || mode === "ringCharge" ? 1.1 : 0.72), 0, Math.PI * 2);
  g.fill();
  toonCircle(g, 0, 0, r * 0.42, flashing ? "#ffffff" : "rgb(" + tone + ")", 3.5);
  snowflake(g, 0, 0, r * 0.3, down ? 0.3 : time);
  g.restore();
}

function snowflake(g, x, y, r, angle) {
  g.strokeStyle = "rgba(255,255,255,.95)";
  g.lineWidth = 2.6;
  g.lineCap = "round";
  g.beginPath();
  for (let index = 0; index < 3; index += 1) {
    const turn = angle + index * Math.PI / 3;
    g.moveTo(x - Math.cos(turn) * r, y - Math.sin(turn) * r);
    g.lineTo(x + Math.cos(turn) * r, y + Math.sin(turn) * r);
  }
  g.stroke();
}

export function drawQueenSide(g, queen, time, mode, swarmed) {
  const r = queen.radius;
  const flashing = queen.hitFlash > 0;
  const falling = mode === "dying";
  const tired = mode === "tired";
  const [tone, glow] = core(mode, time);
  g.save();
  g.translate(queen.x, queen.y + (falling ? 0 : Math.sin(time * 2.2) * 5));
  if (swarmed) {
    g.strokeStyle = "rgba(160,230,255," + (0.5 + Math.sin(time * 6) * 0.2) + ")";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, r + 32, 0, Math.PI * 2);
    g.stroke();
  }
  g.rotate(falling ? -0.45 : mode === "dash" ? -0.2 : tired ? 0.1 + Math.sin(time * 5) * 0.05 : Math.sin(time * 1.4) * 0.04);
  // Балка с тремя винтами
  for (const [x, y, size] of [[-r * 1.25, -r * 0.55, 0.62], [r * 1.25, -r * 0.55, 0.62], [0, -r * 1.15, 0.8]]) {
    g.lineCap = "round";
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(x * 0.4, -r * 0.2);
    g.lineTo(x, y + 6);
    g.stroke();
    g.strokeStyle = flashing ? "#ffffff" : SHELL.dark;
    g.lineWidth = 8;
    g.stroke();
    toonRect(g, x - 9, y - 12, 18, 20, 8, flashing ? "#ffffff" : SHELL.light, 3);
    rotor(g, x, y - 14, r * size, time, 0.17, falling);
  }
  // Корпус-капля и люк роя снизу
  toonRect(g, -r * 0.42, r * 0.42, r * 0.84, r * 0.52, 14, flashing ? "#ffffff" : SHELL.belly, 4);
  if (!flashing) {
    g.fillStyle = mode === "call" ? "rgba(255,255,255," + glow + ")" : "rgba(127,216,255,.35)";
    g.beginPath();
    g.roundRect(-r * 0.26, r * 0.74, r * 0.52, 8, 4);
    g.fill();
  }
  g.beginPath();
  g.ellipse(0, 0, r * 1.08, r * 0.76, 0, 0, Math.PI * 2);
  g.fillStyle = flashing ? "#ffffff" : SHELL.base;
  g.fill();
  g.lineWidth = 4.5;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  if (!flashing) {
    g.save();
    g.clip();
    g.fillStyle = SHELL.dark;
    g.beginPath();
    g.ellipse(0, r * 0.62, r * 1.2, r * 0.42, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#f4f9ff";
    g.beginPath();
    g.ellipse(-r * 0.05, -r * 0.74, r * 0.86, r * 0.32, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // Сосульки под брюхом
    for (const [x, h] of [[-0.78, 16], [-0.6, 26], [0.6, 24], [0.8, 14]]) toonShape(g, [[x * r - 6, r * 0.42], [x * r + 6, r * 0.42], [x * r, r * 0.42 + h]], "#d9f3ff", 2.5, 4);
  }
  const look = queen.aimX > 0 ? 1 : -1;
  g.fillStyle = "rgba(" + tone + "," + glow * 0.4 + ")";
  g.beginPath();
  g.arc(look * r * 0.4, 2, r * 0.62, 0, Math.PI * 2);
  g.fill();
  toonCircle(g, look * r * 0.4, 2, r * 0.38, flashing ? "#ffffff" : "rgb(" + tone + ")", 4);
  snowflake(g, look * r * 0.4, 2, r * 0.25, falling ? 0.2 : time);
  if (tired) {
    // Из корпуса валит пар
    for (let puff = 0; puff < 4; puff += 1) {
      const k = (time * 0.8 + puff * 0.25) % 1;
      g.fillStyle = "rgba(255,255,255," + 0.55 * (1 - k) + ")";
      g.beginPath();
      g.arc((puff - 1.5) * r * 0.4, -r * 0.8 - k * 60, 9 + k * 17, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

// Улетает из сцены 1: растёт, поднимается и тает в снегу
export function queenLeaving(fx, time) {
  const leave = fx && fx.leave;
  return leave && leave[0] === "fly" ? Math.max(0, Math.min(1, (time - leave[1] - 1.2) / 1.7)) : 0;
}

// --- Сцена 2: ущелье ---
const peaks = (key, w, h, seed, body, snow, low, count) => strip(key, w, h, seed, (g, random) => {
  // Мягкие горы: сумма плавных горбов, левый и правый край совпадают
  const humps = Array.from({ length: count }, (_, index) => ({ x: (index + 0.5 + (random() - 0.5) * 0.5) * w / count, r: w / count * (0.55 + random() * 0.35), h: h * (0.45 + random() * 0.5) }));
  const raw = (x) => {
    let sum = 0;
    for (const hump of humps) {
      for (const shift of [-w, 0, w]) {
        const t = Math.abs(x - hump.x - shift) / hump.r;
        sum += ((hump.h - h * low) * Math.exp(-t * t * 2.2)) ** 3; // мягкий максимум: без острых впадин
      }
    }
    return h * low + Math.cbrt(sum);
  };
  // Скользящее среднее: впадины между горами круглые, а не клином
  const smooth = Array.from({ length: w / 4 + 1 }, (_, index) => {
    let sum = 0;
    for (let step = -9; step <= 9; step += 1) sum += raw(index * 4 + step * 9);
    return sum / 19;
  });
  const height = (x) => smooth[Math.round(x / 4)];
  const trace = (drop) => {
    g.beginPath();
    g.moveTo(-2, h);
    for (let x = 0; x <= w; x += 4) g.lineTo(x, h - height(x) + drop);
    g.lineTo(w, h);
    g.closePath();
  };
  trace(0);
  g.fillStyle = snow;
  g.fill();
  g.save();
  g.clip();
  // Скала под снежной шапкой: край шапки волнистый
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) g.lineTo(x, h - height(x) * 0.72 + Math.sin(x / w * Math.PI * 2 * 14) * 9 + Math.sin(x / w * Math.PI * 2 * 5) * 12);
  g.lineTo(w, h);
  g.fill();
  g.restore();
});

const clouds = (key, seed, tone) => strip(key, 1600, 300, seed, (g, random) => {
  for (let cloud = 0; cloud < 6; cloud += 1) {
    const x = 130 + cloud * 262 + random() * 60;
    const y = 90 + random() * 130;
    const size = 0.7 + random() * 0.7;
    g.fillStyle = tone;
    for (const [dx, dy, r] of [[-62, 12, 26], [-28, -6, 36], [14, -14, 42], [54, 2, 32], [82, 14, 20]]) {
      g.beginPath();
      g.arc(x + dx * size, y + dy * size, r * size, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.roundRect(x - 92 * size, y + 10 * size, 192 * size, 28 * size, 14 * size);
    g.fill();
  }
});

// Край ущелья: снежные горбы (низ) и нависший лёд с сосульками (верх)
const rim = (top) => strip(top ? "gorge-top" : "gorge-bottom", 1200, 110, top ? 41 : 43, (g, random) => {
  const count = 10;
  const rise = Array.from({ length: count }, () => 26 + random() * 34);
  if (top) {
    for (let icicle = 0; icicle < 26; icicle += 1) {
      const x = 24 + icicle * 46 + (random() - 0.5) * 20;
      toonShape(g, [[x - 9, 6], [x + 9, 6], [x, 44 + random() * 48]], "#cdeefd", 3, 6);
    }
  }
  const y = (value) => (top ? value : 110 - value);
  g.beginPath();
  g.moveTo(-10, y(-10));
  g.lineTo(-10, y(rise[0] * 0.7));
  for (let index = 0; index < count; index += 1) {
    const x = index * 1200 / count;
    g.quadraticCurveTo(x + 60, y(rise[index] * (top ? 0.95 : 1.4)), x + 120, y(rise[(index + 1) % count] * 0.7));
  }
  g.lineTo(1210, y(-10));
  g.closePath();
  g.fillStyle = top ? "#a9cfe8" : "#f1f7fd";
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
});

export function drawGorgeBackdrop(g, map, camera, time) {
  const view = { x: camera.x - 20, y: camera.y - 20, width: camera.width + 40, height: camera.height + 40 };
  const sky = g.createLinearGradient(0, 0, 0, map.height);
  sky.addColorStop(0, "#5b7fc4");
  sky.addColorStop(0.55, "#a9c8ee");
  sky.addColorStop(1, "#ffe3d2");
  g.fillStyle = sky;
  g.fillRect(view.x, view.y, view.width, view.height);
  // Низкое солнце
  const sunX = map.width * 0.66;
  const sunY = map.height * 0.6;
  const sun = g.createRadialGradient(sunX, sunY, 20, sunX, sunY, 330);
  sun.addColorStop(0, "rgba(255,246,214,.95)");
  sun.addColorStop(0.16, "rgba(255,232,190,.6)");
  sun.addColorStop(1, "rgba(255,226,190,0)");
  g.fillStyle = sun;
  g.fillRect(sunX - 330, sunY - 330, 660, 660);
  drawStrip(g, peaks("gorge-far", 1600, 460, 21, "#8fa9d6", "#d3e2f6", 0.24, 6), view, view.x + time * 16, map.height + 10);
  g.globalAlpha = 0.75;
  drawStrip(g, clouds("gorge-clouds-far", 5, "#ffffff"), view, view.x + time * 34, map.height * 0.62, 1.1);
  g.globalAlpha = 1;
  drawStrip(g, peaks("gorge-near", 1500, 380, 27, "#5f7db3", "#e9f2fc", 0.2, 5), view, view.x + time * 70, map.height + 30);
  g.globalAlpha = 0.9;
  drawStrip(g, clouds("gorge-clouds-near", 9, "#f7fbff"), view, view.x + time * 120, map.height + 70, 1.3);
  g.globalAlpha = 1;
}

// Ледяные шпили: сверху — сосулька, снизу — пик; проём подсвечен
export function drawSpires(g, map, fx, time) {
  for (const ice of (fx && fx.ice) || []) {
    const x = iceX(ice, map, time);
    if (x < -120 || x > map.width + 220) continue;
    const top = ice[1] - ice[2] / 2;
    const bottom = ice[1] + ice[2] / 2;
    const spire = (tipY, baseY) => {
      const wide = ICE.base + 8;
      const narrow = ICE.tip;
      const away = Math.sign(baseY - tipY);
      const knee = tipY + (baseY - tipY) * 0.55;
      g.beginPath();
      g.moveTo(x - wide, baseY + away * 30);
      g.bezierCurveTo(x - wide, knee, x - narrow - 12, knee, x - narrow, tipY + away * 26);
      g.quadraticCurveTo(x - narrow * 0.7, tipY - away * 6, x, tipY - away * 4);
      g.quadraticCurveTo(x + narrow * 0.7, tipY - away * 6, x + narrow, tipY + away * 26);
      g.bezierCurveTo(x + narrow + 12, knee, x + wide, knee, x + wide, baseY + away * 30);
      g.closePath();
      const tone = g.createLinearGradient(x - wide, 0, x + wide, 0);
      tone.addColorStop(0, "#e6f8ff");
      tone.addColorStop(0.45, "#a5daf3");
      tone.addColorStop(1, "#6da9d6");
      g.fillStyle = tone;
      g.fill();
      g.lineWidth = 4.5;
      g.strokeStyle = TOON_OUTLINE;
      g.stroke();
      // Блики
      g.strokeStyle = "rgba(255,255,255,.85)";
      g.lineCap = "round";
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(x - narrow * 0.4, tipY + away * 34);
      g.quadraticCurveTo(x - narrow * 0.9, tipY + (baseY - tipY) * 0.35, x - wide * 0.55, tipY + (baseY - tipY) * 0.72);
      g.stroke();
    };
    spire(top, 0);
    spire(bottom, map.height);
  }
}

export function drawGorgeRims(g, map, camera, time) {
  const view = { x: camera.x - 20, y: camera.y, width: camera.width + 40, height: camera.height };
  drawStrip(g, rim(true), view, view.x + time * ICE.speed, 84);
  drawStrip(g, rim(false), view, view.x + time * ICE.speed, map.height + 26);
  // Снег навстречу
  g.strokeStyle = "rgba(255,255,255,.75)";
  g.lineCap = "round";
  for (let flake = 0; flake < 46; flake += 1) {
    const speed = 420 + (flake * 37) % 300;
    const span = map.width + 200;
    const x = span - ((time * speed + flake * 173) % span) - 100;
    const y = (flake * 97 + Math.sin(time * 1.5 + flake) * 24 + map.height) % map.height;
    g.lineWidth = 2 + flake % 3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 12 + speed * 0.03, y - 3);
    g.stroke();
  }
}

// Грузовой дрон над танком: два винта, крюк и два троса. Рисуется до танка
export function drawCarrier(g, actor, time) {
  const tilt = Math.max(-0.22, Math.min(0.22, (actor.velX || 0) / 900));
  const y = -52;
  g.save();
  g.translate(actor.x, actor.y);
  g.scale(actor.scale || 1, actor.scale || 1);
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 3;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(-8 + tilt * 40, y + 8);
  g.quadraticCurveTo(-20, y + 24, -20, -4);
  g.moveTo(8 + tilt * 40, y + 8);
  g.quadraticCurveTo(20, y + 24, 20, -4);
  g.stroke();
  g.translate(tilt * 40, y);
  g.rotate(tilt);
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(-30, -4);
  g.lineTo(30, -4);
  g.stroke();
  g.strokeStyle = "#a8b4c8";
  g.lineWidth = 4;
  g.stroke();
  toonRect(g, -16, -11, 32, 20, 10, actor.palette.color, 3);
  g.fillStyle = actor.palette.light;
  g.beginPath();
  g.roundRect(-10, -8, 18, 5, 2.5);
  g.fill();
  for (const side of [-1, 1]) {
    toonRect(g, side * 30 - 5, -13, 10, 14, 5, "#7e8aa0", 2.5);
    rotor(g, side * 30, -15, 21, time + side, 0.2);
  }
  g.restore();
}

// Полоса тарана: по ней матка пролетит через весь экран
export function drawDashLane(g, map, queen, fx, time) {
  if (!fx || !fx.dash) return;
  const mode = queen.bossState ? queen.bossState.mode : "";
  if (mode !== "dashAim" && mode !== "dash") return;
  const [y, at] = fx.dash;
  const ready = Math.max(0, Math.min(1, 1 - (at - time) / DASH.aim));
  g.save();
  g.globalAlpha = mode === "dash" ? 0.3 : 0.2 + 0.25 * ready + Math.sin(time * 24) * 0.06;
  g.fillStyle = "#ff3b4e";
  g.beginPath();
  g.roundRect(-60, y - DASH.half, map.width + 120, DASH.half * 2, 40);
  g.fill();
  g.globalAlpha = 0.9;
  g.strokeStyle = "#ffd1d6";
  g.lineWidth = 7;
  g.lineCap = "round";
  g.lineJoin = "round";
  // Стрелки влево бегут по полосе
  for (let x = map.width - ((time * 520) % 170); x > 0; x -= 170) {
    g.beginPath();
    g.moveTo(x + 15, y - 22);
    g.lineTo(x - 10, y);
    g.lineTo(x + 15, y + 22);
    g.stroke();
  }
  g.restore();
}

// --- Сцена 3: прожекторы ---
export function drawLampGround(g, map, fx, time) {
  const lamps = (fx && fx.lamps) || [];
  map.lampPosts.forEach((spot, index) => {
    const lamp = lamps[index] || [0, 0, 0, 0];
    const lit = lampLit(lamp, time);
    const ready = lampReady(lamp, time);
    const hold = fx && fx.hold ? fx.hold[index] || 0 : 0;
    g.save();
    g.translate(spot.x, spot.y);
    g.fillStyle = lit ? "rgba(255,236,170,.3)" : ready ? "rgba(255,224,138,.2)" : "rgba(120,150,190,.14)";
    g.beginPath();
    g.arc(0, 0, LAMP.r, 0, Math.PI * 2);
    g.fill();
    g.lineCap = "round";
    g.lineWidth = 5;
    g.strokeStyle = lit ? "#fff0b0" : ready ? "#ffd15f" : "rgba(150,175,205,.6)";
    g.setLineDash([15, 13]);
    g.lineDashOffset = ready && !lit ? -time * 26 : 0;
    g.stroke();
    g.setLineDash([]);
    const ring = (share, color) => {
      g.strokeStyle = color;
      g.lineWidth = 9;
      g.beginPath();
      g.arc(0, 0, LAMP.r - 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * share);
      g.stroke();
    };
    if (hold > 0) ring(Math.min(1, hold), "#fff0b0");
    else if (lit) ring(Math.min(1, (lamp[0] - time) / LAMP.burn), "#ffd15f");
    else if (!ready) ring(Math.min(1, 1 - (lamp[1] - time) / LAMP.cool), "rgba(150,190,230,.75)");
    g.restore();
  });
  const crash = fx && fx.crash;
  if (crash) {
    const since = time - crash[2];
    if (since < 0) {
      // Сейчас упадёт сюда
      g.strokeStyle = "#ff5a68";
      g.lineWidth = 6;
      g.setLineDash([16, 12]);
      g.beginPath();
      g.arc(crash[0], crash[1], 130, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = "rgba(255,70,84,.2)";
      g.fill();
    } else {
      // Вмятина во льду с мягкими трещинами
      g.save();
      g.translate(crash[0], crash[1]);
      g.fillStyle = "rgba(90,140,190,.35)";
      g.beginPath();
      g.ellipse(0, 8, 78, 60, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(255,255,255,.8)";
      g.lineWidth = 5;
      g.lineCap = "round";
      for (let crack = 0; crack < 7; crack += 1) {
        const angle = crack * 0.9 + 0.3;
        const reach = 96 + (crack * 37) % 50;
        g.beginPath();
        g.moveTo(Math.cos(angle) * 46, 8 + Math.sin(angle) * 36);
        g.quadraticCurveTo(Math.cos(angle + 0.25) * reach * 0.7, 8 + Math.sin(angle + 0.25) * reach * 0.55, Math.cos(angle) * reach, 8 + Math.sin(angle) * reach * 0.8);
        g.stroke();
      }
      g.restore();
    }
  }
}

// Столб прожектора — сама опора (стена 30×30) и голова, повёрнутая по лучу
export function drawLampPost(g, map, fx, boss, time, obstacle) {
  const index = obstacle.lamp;
  const spot = map.lampPosts[index];
  const lamp = (fx && fx.lamps && fx.lamps[index]) || [0, 0, 0, 0];
  const lit = lampLit(lamp, time);
  const angle = lit ? lampAngle(index, lamp, spot, boss, time) : Math.atan2(map.height / 2 - spot.y, map.width / 2 - spot.x);
  g.save();
  g.translate(spot.x, spot.y);
  g.fillStyle = "rgba(20,36,60,.35)";
  g.beginPath();
  g.ellipse(8, 11, 30, 24, 0, 0, Math.PI * 2);
  g.fill();
  toonCircle(g, 0, 0, 25, "#6f7f99", 4);
  toonCircle(g, 0, 0, 15, "#93a4bf", 3);
  g.rotate(angle);
  toonRect(g, -20, -17, 38, 34, 15, "#d0563f", 4);
  toonRect(g, 10, -21, 15, 42, 7.5, lit ? "#fff6cf" : "#8ea3bd", 4);
  g.restore();
}

// Лучи: мягкий конус. Рисуются в мире, до темноты — а дырку в темноте делает lampLights
export function drawLampBeams(g, map, fx, boss, time) {
  const lamps = (fx && fx.lamps) || [];
  map.lampPosts.forEach((spot, index) => {
    const lamp = lamps[index];
    if (!lamp || !lampLit(lamp, time)) return;
    const angle = lampAngle(index, lamp, spot, boss, time);
    const fade = Math.min(1, (lamp[0] - time) / 0.6);
    const reach = LAMP.reach;
    const wide = Math.tan(LAMP.half) * reach;
    g.save();
    g.translate(spot.x, spot.y);
    g.rotate(angle);
    const tone = g.createLinearGradient(20, 0, reach, 0);
    tone.addColorStop(0, "rgba(255,246,196," + 0.42 * fade + ")");
    tone.addColorStop(0.6, "rgba(255,240,180," + 0.22 * fade + ")");
    tone.addColorStop(1, "rgba(255,240,180,0)");
    g.fillStyle = tone;
    g.beginPath();
    g.moveTo(20, -15);
    g.lineTo(reach, -wide);
    g.quadraticCurveTo(reach + 90, 0, reach, wide);
    g.lineTo(20, 15);
    g.quadraticCurveTo(12, 0, 20, -15);
    g.fill();
    g.restore();
  });
}

// Дырки в темноте от лучей (render.js, nightLights)
export function lampLights(map, fx, boss, time, add) {
  const lamps = (fx && fx.lamps) || [];
  map.lampPosts.forEach((spot, index) => {
    const lamp = lamps[index];
    add(spot.x, spot.y, 150, 0.75);
    if (!lamp || !lampLit(lamp, time)) return;
    const angle = lampAngle(index, lamp, spot, boss, time);
    for (let along = 60; along < LAMP.reach; along += 60 + along * 0.09) {
      const wide = along * Math.tan(LAMP.half);
      add(spot.x + Math.cos(angle) * along, spot.y + Math.sin(angle) * along, wide * 1.5 + 40, 0.85 * (1 - along / LAMP.reach * 0.5));
    }
  });
}

// Поверх темноты: глаз матки и огоньки на винтах — видно, где она. seen — насколько её уже поймали лучом
export function drawQueenEyes(g, queen, fx, time) {
  const mode = queen.bossState ? queen.bossState.mode : "";
  const [tone, glow] = core(mode, time);
  const r = queen.radius;
  g.save();
  g.translate(queen.x, queen.y);
  g.globalCompositeOperation = "lighter";
  const halo = g.createRadialGradient(0, 0, 4, 0, 0, r * 1.5);
  halo.addColorStop(0, "rgba(" + tone + "," + 0.7 * glow + ")");
  halo.addColorStop(1, "rgba(" + tone + ",0)");
  g.fillStyle = halo;
  g.beginPath();
  g.arc(0, 0, r * 1.5, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = "source-over";
  for (let index = 0; index < 6; index += 1) {
    const angle = time * 0.6 + index * Math.PI / 3;
    g.fillStyle = index % 2 ? "rgba(255,110,120,.85)" : "rgba(150,225,255,.85)";
    g.beginPath();
    g.arc(Math.cos(angle) * r * 1.15, Math.sin(angle) * r * 1.15, 4.5, 0, Math.PI * 2);
    g.fill();
  }
  const seen = (fx && fx.seen) || 0;
  if (seen > 0) {
    g.lineCap = "round";
    g.lineWidth = 11;
    g.strokeStyle = "rgba(20,28,48,.55)";
    g.beginPath();
    g.arc(0, 0, r * 1.75, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 7;
    g.strokeStyle = "#ffe08a";
    g.beginPath();
    g.arc(0, 0, r * 1.75, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * seen);
    g.stroke();
  }
  g.restore();
}

export function drawWinterWreck(g, x, y) {
  g.save();
  g.translate(x, y);
  g.fillStyle = "rgba(24,34,54,.45)";
  g.beginPath();
  g.ellipse(4, 10, 104, 80, 0, 0, Math.PI * 2);
  g.fill();
  for (const [angle, far, bent] of [[0.3, 74, 1], [1.7, 66, 0.8], [2.9, 88, 1.1], [4.4, 70, 0.9]]) {
    const ax = Math.cos(angle) * far;
    const ay = Math.sin(angle) * far * 0.85;
    g.lineCap = "round";
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(ax * 0.5 - ay * 0.2, ay * 0.5 + ax * 0.2, ax, ay);
    g.stroke();
    g.strokeStyle = "#47536b";
    g.lineWidth = 8;
    g.stroke();
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 9;
    g.beginPath();
    g.ellipse(ax, ay, 20 * bent, 15, angle, 0.4, Math.PI * 1.8);
    g.stroke();
    g.strokeStyle = "#6d7d99";
    g.lineWidth = 4;
    g.stroke();
  }
  toonShape(g, Array.from({ length: 6 }, (_, index) => {
    const angle = index * Math.PI / 3 + 0.35;
    return [Math.cos(angle) * 44, Math.sin(angle) * 40];
  }), "#414d66", 4.5, 17);
  toonCircle(g, 2, 0, 18, "#1d2433", 3.5);
  g.fillStyle = "rgba(255,255,255,.85)";
  g.beginPath();
  g.ellipse(-16, -27, 24, 8, -0.4, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
