// --- РИСОВАНИЕ ТРЕНАЖЁРА (DLC «Сбой»): виртуальный полигон ---
// Пол — тёмно-синяя сетка-«каркас», стены — светящиеся голубые блоки, укрытия — голограммы ящиков.
// Сбои: плитки пола мигают и сдвигаются, по экрану пробегают полосы «разрыва». Подключается из render.js.
import { TOON_OUTLINE } from "./config.js";

export const SIM_TILE = 80;

// Пол: сетка с яркими линиями каждые 4 клетки, редкие «битые» клетки (уже в кэше земли).
export function paintSimGrid(g, map, random) {
  const glow = g.createRadialGradient(map.width / 2, map.height / 2, 200, map.width / 2, map.height / 2, Math.max(map.width, map.height) * 0.7);
  glow.addColorStop(0, "rgba(40,90,140,.25)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, map.width, map.height);
  for (const [step, color, width] of [[SIM_TILE, "rgba(90,200,255,.14)", 1], [SIM_TILE * 4, "rgba(110,220,255,.32)", 2]]) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let x = 0; x <= map.width; x += step) {
      g.moveTo(x, 0);
      g.lineTo(x, map.height);
    }
    for (let y = 0; y <= map.height; y += step) {
      g.moveTo(0, y);
      g.lineTo(map.width, y);
    }
    g.stroke();
  }
  // Точки на пересечениях крупной сетки
  g.fillStyle = "rgba(160,235,255,.55)";
  for (let x = 0; x <= map.width; x += SIM_TILE * 4) {
    for (let y = 0; y <= map.height; y += SIM_TILE * 4) g.fillRect(x - 2, y - 2, 4, 4);
  }
  // Битые клетки: залиты блёклым цветом, как недогруженная текстура
  const cells = map.width * map.height / (SIM_TILE * SIM_TILE * 40);
  for (let index = 0; index < cells; index += 1) {
    const x = Math.floor(random() * map.width / SIM_TILE) * SIM_TILE;
    const y = Math.floor(random() * map.height / SIM_TILE) * SIM_TILE;
    g.fillStyle = random() < 0.5 ? "rgba(255,80,200,.07)" : "rgba(80,255,200,.06)";
    g.fillRect(x + 1, y + 1, SIM_TILE - 2, SIM_TILE - 2);
  }
}

function glowRect(g, x, y, w, h, fill, line, blur) {
  g.save();
  g.shadowColor = line;
  g.shadowBlur = blur;
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
  g.restore();
  g.strokeStyle = line;
  g.lineWidth = 2;
  g.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

// Стена / блок полигона: тёмное тело, светящийся обод, внутренняя сетка и диагональ «каркаса».
export function drawSimBlock(g, obstacle, time) {
  const { x, y, w, h } = obstacle;
  g.fillStyle = "rgba(0,0,0,.35)";
  g.fillRect(x + 6, y + 9, w, h);
  const pulse = 0.6 + Math.sin(time * 2 + x * 0.01 + y * 0.013) * 0.15;
  glowRect(g, x, y, w, h, "#12304a", "rgba(110,220,255," + pulse + ")", 10);
  g.save();
  g.beginPath();
  g.rect(x + 3, y + 3, w - 6, h - 6);
  g.clip();
  g.strokeStyle = "rgba(110,220,255,.18)";
  g.lineWidth = 1;
  g.beginPath();
  for (let gx = x + 20; gx < x + w; gx += 20) {
    g.moveTo(gx, y);
    g.lineTo(gx, y + h);
  }
  for (let gy = y + 20; gy < y + h; gy += 20) {
    g.moveTo(x, gy);
    g.lineTo(x + w, gy);
  }
  g.moveTo(x, y);
  g.lineTo(x + w, y + h);
  g.stroke();
  g.restore();
}

// Укрытие-голограмма: полупрозрачный ящик, чем меньше прочности — тем сильнее мерцает.
export function drawHoloCrate(g, obstacle, time, ratio) {
  const { x, y, w, h } = obstacle;
  const flicker = ratio < 0.5 && Math.sin(time * 40 + x) > 0.6 ? 0.35 : 1;
  g.save();
  g.globalAlpha = flicker;
  glowRect(g, x, y, w, h, "rgba(80,255,200,.18)", "rgba(120,255,210,.85)", 8);
  g.strokeStyle = "rgba(120,255,210,.5)";
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + w, y + h);
  g.moveTo(x + w, y);
  g.lineTo(x, y + h);
  g.stroke();
  g.restore();
}

// Сбои полигона в мире (поверх пола, под танками): клетки вспыхивают розовым/зелёным и съезжают в сторону.
// strength 0…1 — сколько сбоев (растёт по миссиям DLC). Детерминированно по времени — у всех одинаково.
export function drawSimGlitches(g, map, camera, time, strength = 0.3) {
  if (strength <= 0) return;
  const frame = Math.floor(time * 8);
  const cols = Math.ceil(camera.width / SIM_TILE) + 2;
  const rows = Math.ceil(camera.height / SIM_TILE) + 2;
  const startX = Math.floor(camera.x / SIM_TILE);
  const startY = Math.floor(camera.y / SIM_TILE);
  const count = Math.round(3 + strength * 10);
  g.save();
  for (let index = 0; index < count; index += 1) {
    const seed = hash(frame * 31 + index * 7);
    const cx = (startX + Math.floor(seed * cols)) * SIM_TILE;
    const cy = (startY + Math.floor(hash(seed * 1000 + index) * rows)) * SIM_TILE;
    if (cx < 0 || cy < 0 || cx >= map.width || cy >= map.height) continue;
    const shift = (hash(seed * 77) - 0.5) * 24;
    g.fillStyle = index % 2 ? "rgba(255,70,200,.22)" : "rgba(70,255,210,.18)";
    g.fillRect(cx + shift, cy, SIM_TILE, SIM_TILE);
    g.strokeStyle = index % 2 ? "rgba(255,120,220,.6)" : "rgba(120,255,220,.55)";
    g.lineWidth = 1.5;
    g.strokeRect(cx + shift + 1, cy + 1, SIM_TILE - 2, SIM_TILE - 2);
  }
  g.restore();
}

// Полосы «разрыва» по экрану (в экранных координатах): редкие, короткие, сдвиг цвета.
export function drawScreenTear(g, viewW, viewH, time, strength = 0.3) {
  if (strength <= 0) return;
  const frame = Math.floor(time * 12);
  if (hash(frame * 13) > strength * 0.5) return;
  const bands = 1 + Math.floor(hash(frame * 3) * 3);
  g.save();
  for (let index = 0; index < bands; index += 1) {
    const y = hash(frame * 17 + index) * viewH;
    const height = 3 + hash(frame * 5 + index) * 14;
    g.fillStyle = index % 2 ? "rgba(255,60,190,.16)" : "rgba(60,240,255,.16)";
    g.fillRect(0, y, viewW, height);
  }
  g.restore();
}

function hash(value) {
  const s = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

// Инструмент Гайки (находка DLC): гаечный ключ.
export function drawWrench(g, x, y) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.7);
  g.fillStyle = "#c9d3dd";
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 2.5;
  g.beginPath();
  g.roundRect(-3.5, -4, 7, 20, 3);
  g.fill();
  g.stroke();
  g.beginPath();
  g.arc(0, -8, 7, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = "#0d1a2b";
  g.fillRect(-2.5, -16, 5, 8);
  g.restore();
}
