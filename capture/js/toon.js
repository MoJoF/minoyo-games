// --- МУЛЬТЯШНЫЕ ПРИМИТИВЫ ДЛЯ ФАЙЛОВ РИСОВАНИЯ БОССОВ (js/render-boss-*.js) ---
// Прямоугольник и круг с тёмной обводкой, готовые полосы фона (рисуются один раз, потом едут с параллаксом).
import { TOON_OUTLINE } from "./config.js";

export function toonRect(g, x, y, w, h, r, fill, outline = 3) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (outline) {
    g.lineWidth = outline;
    g.lineJoin = "round";
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
}

export function toonCircle(g, x, y, r, fill, outline = 3) {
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

// Многоугольник со скруглёнными углами: r — радиус скругления (сам уменьшается на коротких сторонах)
export function roundPath(g, points, r) {
  const count = points.length;
  const [lastX, lastY] = points[count - 1];
  g.beginPath();
  g.moveTo((lastX + points[0][0]) / 2, (lastY + points[0][1]) / 2);
  for (let index = 0; index < count; index += 1) {
    const [x, y] = points[index];
    const [nextX, nextY] = points[(index + 1) % count];
    const [beforeX, beforeY] = points[(index + count - 1) % count];
    const room = Math.min(Math.hypot(x - beforeX, y - beforeY), Math.hypot(nextX - x, nextY - y)) / 2;
    g.arcTo(x, y, nextX, nextY, Math.min(r, room));
    g.lineTo((x + nextX) / 2, (y + nextY) / 2);
  }
  g.closePath();
}

// Язык пламени от точки (x, y) вверх: округлый, качается; w — ширина у основания, h — высота
export function toonFlame(g, x, y, w, h, time, fill) {
  const sway = Math.sin(time * 9 + x) * w * 0.16;
  const tip = Math.sin(time * 13 + x * 0.7) * w * 0.3;
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.bezierCurveTo(x - w * 0.72, y - h * 0.4, x - w * 0.12 + sway, y - h * 0.55, x + tip, y - h);
  g.bezierCurveTo(x + w * 0.2 + sway, y - h * 0.6, x + w * 0.74, y - h * 0.42, x + w / 2, y);
  g.quadraticCurveTo(x, y + w * 0.22, x - w / 2, y);
  g.fill();
}

export function toonShape(g, points, fill, outline = 3, r = 10) {
  roundPath(g, points, r);
  g.fillStyle = fill;
  g.fill();
  if (outline) {
    g.lineWidth = outline;
    g.lineJoin = "round";
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
}

// Повторяемые случайные числа (0…1): картинка одна и та же в каждом кадре и у всех игроков
export function seeded(seed) {
  let value = Math.max(1, Math.floor(seed) % 2147483647);
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

// Полоса фона шириной w: рисуется один раз (paint(g, random)) и повторяется вбок
const strips = new Map();
export function strip(key, w, h, seed, paint) {
  if (!strips.has(key)) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    paint(canvas.getContext("2d"), seeded(seed));
    strips.set(key, canvas);
  }
  return strips.get(key);
}
export function drawStrip(g, image, view, shift, bottom, scale = 1) {
  const w = image.width * scale;
  const h = image.height * scale;
  const offset = ((shift % w) + w) % w;
  for (let x = view.x - offset; x < view.x + view.width; x += w - 0.5) g.drawImage(image, x, bottom - h, w, h);
}
