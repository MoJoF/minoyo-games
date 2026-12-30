// --- РИСОВАНИЕ КОТЛА (новый финал «Рождества», сцена 4, js/boiler.js) ---
// Тупик депо сверху: рельс к разбитому упору, пролом в крыше (лунный свет и снег), ворота, гирлянды по стенам
// (гаснут по одной — game.puzzle[0]), паровоз «Бубенчика» без брони с раскалённым котлом, метки пара на полу.
import { TOON_OUTLINE } from "./config.js";

const TRACK = 46;
const GARLAND_COLORS = ["#ff5a4f", "#ffd15f", "#7dffb0", "#59baff", "#ff9fe0"];

function toonCircle(g, x, y, r, fill, outline = 3) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (outline) {
    g.lineWidth = outline;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
}

function toonRect(g, x, y, w, h, r, fill, outline = 3) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
  g.fillStyle = fill;
  g.fill();
  if (outline) {
    g.lineWidth = outline;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
}

// Пол: пролом в крыше (лунное пятно и сугроб), рельс со шпалами до разбитого упора, ворота
export function drawBoilerFloor(g, layout, time) {
  const { hole, rail, buffer } = layout;
  // Лунный свет из пролома
  const light = g.createRadialGradient(hole.x, hole.y, 0, hole.x, hole.y, hole.r);
  light.addColorStop(0, "rgba(220,235,255,.42)");
  light.addColorStop(0.7, "rgba(200,220,255,.2)");
  light.addColorStop(1, "rgba(200,220,255,0)");
  g.fillStyle = light;
  g.beginPath();
  g.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
  g.fill();
  // Сугробы под проломом
  g.fillStyle = "rgba(240,246,255,.5)";
  for (const [dx, dy, rx, ry] of [[-180, -150, 90, 40], [150, 170, 110, 46], [-60, 210, 70, 30], [220, -120, 60, 28]]) {
    g.beginPath();
    g.ellipse(hole.x + dx, hole.y + dy, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Рельс
  g.strokeStyle = "#4a3b33";
  g.lineWidth = 10;
  g.beginPath();
  for (let x = rail.x1; x <= rail.x2; x += 30) {
    g.moveTo(x, rail.y - TRACK * 0.7);
    g.lineTo(x, rail.y + TRACK * 0.7);
  }
  g.stroke();
  g.strokeStyle = "#8a96a8";
  g.lineWidth = 5;
  g.beginPath();
  for (const side of [-1, 1]) {
    g.moveTo(rail.x1, rail.y + side * TRACK / 2);
    g.lineTo(rail.x2, rail.y + side * TRACK / 2);
  }
  g.stroke();
  // Разбитый упор: брус перекошен, обломки
  g.save();
  g.translate(buffer.x, buffer.y);
  g.rotate(0.22);
  toonRect(g, -14, -TRACK, 28, TRACK * 2, 4, "#ff5a4f", 3);
  g.fillStyle = "#ffffff";
  for (let y = -TRACK + 8; y < TRACK; y += 22) g.fillRect(-14, y, 28, 9);
  g.restore();
  for (const [dx, dy, w, h, a] of [[40, -70, 30, 10, 0.6], [60, 50, 24, 9, -0.4], [24, 86, 18, 8, 1.1]]) {
    g.save();
    g.translate(buffer.x + dx, buffer.y + dy);
    g.rotate(a);
    toonRect(g, -w / 2, -h / 2, w, h, 2, "#c8423a", 2);
    g.restore();
  }
  // Ворота депо, откуда выкатываются снеговики
  for (const gate of layout.gates) {
    const vertical = gate.vertical;
    g.fillStyle = "#5e6b7e";
    const w = vertical ? 60 : 180;
    const h = vertical ? 180 : 60;
    g.fillRect(gate.x - w / 2, gate.y - h / 2, w, h);
    g.strokeStyle = "#cfe6ff";
    g.lineWidth = 3;
    g.strokeRect(gate.x - w / 2, gate.y - h / 2, w, h);
  }
}

// Гирлянды по стенам: провисший провод с лампочками; горят первые lit, остальные погасли
export function drawBoilerGarlands(g, layout, lit, time) {
  layout.garlands.forEach((strand, index) => {
    const on = index < lit;
    const { a, b } = strand;
    const sag = 34;
    g.strokeStyle = "#2a3a2a";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.quadraticCurveTo((a.x + b.x) / 2 + (strand.sagX || 0) * sag, (a.y + b.y) / 2 + (strand.sagY ?? 1) * sag, b.x, b.y);
    g.stroke();
    const bulbs = 9;
    for (let bulb = 0; bulb <= bulbs; bulb += 1) {
      const t = bulb / bulbs;
      const cx = (a.x + b.x) / 2 + (strand.sagX || 0) * sag;
      const cy = (a.y + b.y) / 2 + (strand.sagY ?? 1) * sag;
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * cx + t * t * b.x;
      const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * cy + t * t * b.y;
      const color = GARLAND_COLORS[(bulb + index) % GARLAND_COLORS.length];
      if (on) {
        const twinkle = 0.7 + 0.3 * Math.sin(time * 3 + bulb * 1.7 + index);
        g.save();
        g.globalAlpha = 0.35 * twinkle;
        toonCircle(g, x, y, 15, color, 0);
        g.restore();
        toonCircle(g, x, y, 6, color, 2);
      } else toonCircle(g, x, y, 5, "#3a3f49", 2);
    }
  });
}

// Снег в проломе крыши (поверх танков): падает только в круге пролома
export function drawHoleSnow(g, layout, time, drawSnow) {
  const { hole } = layout;
  g.save();
  g.beginPath();
  g.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
  g.clip();
  const view = { x: hole.x - hole.r, y: hole.y - hole.r, width: hole.r * 2, height: hole.r * 2 };
  drawSnow(g, view, time, 0, 0.4, 50);
  drawSnow(g, view, time * 1.2, 0, 0.9, 30);
  g.restore();
}

// Паровоз «Бубенчика» без брони: корпус в рваных листах, раскалённый котёл пульсирует; heat 0…1 — жар котла
// (угасает вместе с гирляндами). flashing — попали
export function drawBoilerLoco(g, actor, time, heat) {
  const flashing = actor.hitFlash > 0;
  const s = actor.radius / 40;
  g.save();
  g.translate(actor.x, actor.y);
  g.scale(s, s);
  // Тень и полозья
  g.fillStyle = "rgba(30,40,80,.35)";
  g.fillRect(-50, -30, 104, 68);
  g.strokeStyle = "#c9a34a";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-46, -30);
  g.lineTo(44, -30);
  g.moveTo(-46, 30);
  g.lineTo(44, 30);
  g.stroke();
  // Корпус: красный, с сорванными листами (видно рёбра каркаса)
  toonRect(g, -44, -24, 82, 48, 12, flashing ? "#ffffff" : "#9e2833", 3.5);
  g.strokeStyle = "#3a1d1d";
  g.lineWidth = 3;
  g.beginPath();
  for (let x = -34; x < -4; x += 10) {
    g.moveTo(x, -20);
    g.lineTo(x, 20);
  }
  g.stroke();
  // Обрывки брони по краям
  g.fillStyle = "#e8b83c";
  g.beginPath();
  g.moveTo(-44, -24);
  g.lineTo(-20, -24);
  g.lineTo(-26, -16);
  g.lineTo(-38, -18);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(-44, 24);
  g.lineTo(-30, 24);
  g.lineTo(-36, 17);
  g.closePath();
  g.fill();
  // Котёл: раскалённый цилиндр спереди, пульс жара
  const pulse = 0.5 + 0.5 * Math.sin(time * (3 + heat * 4));
  const glow = heat * (0.55 + pulse * 0.45);
  g.save();
  g.globalAlpha = 0.5 * glow;
  toonCircle(g, 18, 0, 46, "#ff6a2a", 0);
  g.restore();
  const hot = flashing ? "#ffffff" : heat > 0.05 ? "rgb(" + Math.round(120 + 135 * glow) + "," + Math.round(50 + 110 * glow) + ",40)" : "#3a404c";
  toonRect(g, -4, -20, 50, 40, 18, hot, 3);
  // Заклёпки и трещины с жаром
  g.fillStyle = "#3a1d1d";
  for (const [x, y] of [[4, -14], [4, 14], [22, -16], [22, 16], [38, -10], [38, 10]]) {
    g.beginPath();
    g.arc(x, y, 2.4, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = heat > 0.05 ? "rgba(255,240,170," + (0.5 + glow * 0.5) + ")" : "#20242c";
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(10, -6);
  g.lineTo(18, 0);
  g.lineTo(14, 8);
  g.moveTo(28, -12);
  g.lineTo(32, -2);
  g.stroke();
  // Труба и колокольчик (качается, пока есть жар)
  toonCircle(g, 22, 0, 7, "#20242c", 2.5);
  const swing = Math.sin(time * 6) * 4 * heat;
  toonCircle(g, -16, swing, 13, "#ffd15f", 3);
  toonCircle(g, -16, swing, 4, "#a8733c", 2);
  g.restore();
  // Пар из трещин
  const puffs = heat > 0.05 ? 3 : 0;
  for (let index = 0; index < puffs; index += 1) {
    const t = (time * 0.8 + index / puffs) % 1;
    const sx = actor.x + 22 * s - t * 50 + Math.sin(time * 3 + index) * 8;
    const sy = actor.y - t * 70 * s;
    g.fillStyle = "rgba(235,240,248," + (0.6 * (1 - t)) + ")";
    g.beginPath();
    g.arc(sx, sy, (8 + t * 16) * s, 0, Math.PI * 2);
    g.fill();
  }
}

// Метки пара на полу: белый пунктирный круг заполняется к удару; удар — клуб пара
export function drawSteamVents(g, vents, time, warnTime) {
  g.save();
  for (const vent of vents) {
    const { x, y, r } = vent;
    if (vent.warn > 0) {
      const progress = 1 - vent.warn / warnTime;
      g.globalAlpha = 0.85;
      g.strokeStyle = "#e6f4ff";
      g.lineWidth = 3;
      g.setLineDash([10, 8]);
      g.lineDashOffset = -time * 40;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 0.2 + progress * 0.3;
      g.fillStyle = "#ff8a4a";
      g.beginPath();
      g.arc(x, y, r * progress, 0, Math.PI * 2);
      g.fill();
      // Решётка в полу
      g.globalAlpha = 0.9;
      g.strokeStyle = "#3a3f49";
      g.lineWidth = 3;
      g.beginPath();
      for (let k = -2; k <= 2; k += 1) {
        g.moveTo(x - 18, y + k * 7);
        g.lineTo(x + 18, y + k * 7);
      }
      g.stroke();
    } else {
      const fade = Math.max(0, Math.min(1, vent.life / 0.6));
      for (let k = 0; k < 7; k += 1) {
        const a = k / 7 * Math.PI * 2 + time;
        const d = r * (0.2 + (1 - fade) * 0.7);
        g.globalAlpha = fade * 0.8;
        g.fillStyle = "#f4f8ff";
        g.beginPath();
        g.arc(x + Math.cos(a) * d * 0.6, y + Math.sin(a) * d * 0.6 - (1 - fade) * 30, r * (0.35 + (1 - fade) * 0.3), 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.restore();
}
