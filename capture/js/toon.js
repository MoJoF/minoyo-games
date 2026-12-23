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

export function toonShape(g, points, fill, outline = 3) {
  g.beginPath();
  points.forEach(([x, y], index) => (index ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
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
