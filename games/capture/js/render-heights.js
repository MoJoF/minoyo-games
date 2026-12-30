// --- РИСОВАНИЕ ВЕРХНЕГО ЯРУСА (js/heights.js): плато, съезды и мосты «Карьера» ---
// Плато и съезды — часть земли (рисуются один раз, в картинку карты). Мосты — отдельно, каждый кадр: нижние танки,
// мины и снаряды проходят под настилом, верхние — по нему. Если под мостом свой танк, настил становится прозрачным.
import { TOON_OUTLINE } from "./config.js";

const FACE = 18; // высота обрыва на картинке

const LOOKS = {
  summer: {
    shadow: "rgba(0,0,0,.3)", face: "#7b6a50", faceDark: "#55482f", top: "rgba(232,240,170,.17)", rim: "rgba(255,250,215,.6)",
    stone: ["#948364", "#b3a283"], ramp: ["#a08a62", "#8a7650"], groove: "rgba(60,45,25,.4)", curb: "#8d7c60",
    deck: ["#a9814f", "#b98f5a"], rail: "#7d5a34"
  },
  winter: {
    shadow: "rgba(40,60,90,.34)", face: "#66717f", faceDark: "#47515f", top: "rgba(255,255,255,.5)", rim: "rgba(255,255,255,.95)",
    stone: ["#8b96a3", "#b3bdc8"], ramp: ["#e3ebf3", "#b9c6d4"], groove: "rgba(70,95,130,.4)", curb: "#8b96a3",
    deck: ["#a98d6d", "#bb9f80"], rail: "#6f5a45"
  }
};
const lookOf = (map) => (map.theme.style === "winter" ? LOOKS.winter : LOOKS.summer);

// Псевдослучайное число от места — камни не «прыгают»
function noise(a, b) {
  const value = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function circle(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
}

function paintPlateau(g, plateau, look) {
  const { x, y, r } = plateau;
  g.fillStyle = look.shadow;
  circle(g, x + 16, y + FACE + 14, r + 4);
  g.fill();
  // Обрыв: виден с южной стороны
  g.fillStyle = TOON_OUTLINE;
  g.beginPath();
  g.arc(x, y + FACE, r + 3, 0, Math.PI);
  g.arc(x, y, r + 3, Math.PI, Math.PI * 2);
  g.closePath();
  g.fill();
  g.fillStyle = look.face;
  g.beginPath();
  g.arc(x, y + FACE, r, 0, Math.PI);
  g.arc(x, y, r, Math.PI, Math.PI * 2);
  g.closePath();
  g.fill();
  g.strokeStyle = look.faceDark;
  g.lineWidth = 3;
  g.beginPath();
  for (let index = 1; index < 46; index += 1) {
    const angle = index / 46 * Math.PI + (noise(index, r) - 0.5) * 0.05;
    const px = x + Math.cos(angle) * (r - 1);
    const py = y + Math.sin(angle) * (r - 1);
    g.moveTo(px, py + 3);
    g.lineTo(px + (noise(index, x) - 0.5) * 5, py + FACE * (0.5 + noise(index, y) * 0.5));
  }
  g.stroke();
}

function paintTop(g, map, plateau, look) {
  const { x, y, r } = plateau;
  g.fillStyle = map.theme.ground;
  circle(g, x, y, r);
  g.fill();
  g.fillStyle = look.top;
  g.fill();
  g.save();
  g.clip();
  for (let index = 0; index < r * r / 900; index += 1) {
    const angle = noise(index, r + 1) * Math.PI * 2;
    const distance = Math.sqrt(noise(index, r + 2)) * r;
    g.fillStyle = index % 2 ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.06)";
    g.beginPath();
    g.ellipse(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, 4 + noise(index, 3) * 9, 3 + noise(index, 4) * 4, angle, 0, Math.PI * 2);
    g.fill();
  }
  // Каменная кромка: край видно издалека
  g.strokeStyle = look.stone[0];
  g.lineWidth = 18;
  circle(g, x, y, r);
  g.stroke();
  g.strokeStyle = look.rim;
  g.lineWidth = 3;
  circle(g, x, y, r - 10);
  g.stroke();
  g.restore();
  const count = Math.round(r * Math.PI * 2 / 34);
  for (let index = 0; index < count; index += 1) {
    const angle = (index + noise(index, r) * 0.6) / count * Math.PI * 2;
    const size = 5 + noise(index, r + 5) * 5;
    circle(g, x + Math.cos(angle) * (r - 5), y + Math.sin(angle) * (r - 5), size);
    g.fillStyle = look.stone[index % 2];
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
}

function paintRamp(g, ramp, look) {
  const { x, y, angle, width, length } = ramp;
  const half = width / 2;
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = look.shadow;
  g.beginPath();
  g.moveTo(-10, -half - 6);
  g.lineTo(length * 0.9, -half - 2);
  g.lineTo(length * 0.9, half + 2);
  g.lineTo(-10, half + 6);
  g.closePath();
  g.fill();
  const slope = g.createLinearGradient(-26, 0, length, 0);
  // У вершины съезд плавно переходит в землю плато
  slope.addColorStop(0, look.ramp[0] + "00");
  slope.addColorStop(0.24, look.ramp[0]);
  slope.addColorStop(1, look.ramp[1]);
  g.fillStyle = slope;
  g.beginPath();
  g.moveTo(-26, -half);
  g.lineTo(length - 6, -half);
  g.quadraticCurveTo(length + 14, 0, length - 6, half);
  g.lineTo(-26, half);
  g.closePath();
  g.fill();
  // Стрелки вверх: куда подъём
  g.lineCap = "round";
  g.lineJoin = "round";
  for (let step = 0; step < 3; step += 1) {
    const at = length * 0.82 - step * 32;
    g.strokeStyle = look.groove;
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(at, -half * 0.45);
    g.lineTo(at - 15, 0);
    g.lineTo(at, half * 0.45);
    g.stroke();
  }
  // Бортики
  for (const side of [-1, 1]) {
    for (const [color, thick] of [[TOON_OUTLINE, 13], [look.curb, 8], [look.stone[1], 3]]) {
      g.strokeStyle = color;
      g.lineWidth = thick;
      g.beginPath();
      g.moveTo(-4, side * half);
      g.lineTo(length * 0.85, side * half);
      g.stroke();
    }
  }
  g.restore();
}

function bridgeFrame(bridge) {
  return {
    x: bridge.a.x, y: bridge.a.y,
    angle: Math.atan2(bridge.b.y - bridge.a.y, bridge.b.x - bridge.a.x),
    length: Math.hypot(bridge.b.x - bridge.a.x, bridge.b.y - bridge.a.y)
  };
}

// В картинку земли (render.js, buildGround): после дорог, чтобы они не легли на обрывы
export function paintHeights(g, map) {
  const upper = map.upper;
  if (!upper) return;
  const look = lookOf(map);
  for (const bridge of upper.bridges) {
    const frame = bridgeFrame(bridge);
    g.save();
    g.translate(frame.x + 10, frame.y + 20);
    g.rotate(frame.angle);
    g.fillStyle = look.shadow;
    g.fillRect(0, -bridge.width / 2, frame.length, bridge.width);
    g.restore();
  }
  for (const plateau of upper.plateaus) paintPlateau(g, plateau, look);
  for (const plateau of upper.plateaus) paintTop(g, map, plateau, look);
  for (const ramp of upper.ramps) paintRamp(g, ramp, look);
}

// Настил моста; under — под ним свой танк
export function drawBridgeDeck(g, map, bridge, under) {
  const look = lookOf(map);
  const frame = bridgeFrame(bridge);
  const half = bridge.width / 2;
  const from = -16;
  const to = frame.length + 16;
  g.save();
  g.translate(frame.x, frame.y);
  g.rotate(frame.angle);
  g.globalAlpha = under ? 0.42 : 1;
  g.fillStyle = TOON_OUTLINE;
  g.fillRect(from - 2, -half - 4, to - from + 4, bridge.width + 8);
  const count = Math.round((to - from) / 17);
  const plank = (to - from) / count;
  for (let index = 0; index < count; index += 1) {
    g.fillStyle = look.deck[Math.floor(noise(index, frame.x) * 2)];
    g.fillRect(from + index * plank + 1, -half, plank - 2, bridge.width);
    g.fillStyle = "rgba(255,255,255,.12)";
    g.fillRect(from + index * plank + 1, -half, 3, bridge.width);
  }
  for (const side of [-1, 1]) {
    g.fillStyle = TOON_OUTLINE;
    g.fillRect(from - 2, side * half - 6, to - from + 4, 12);
    g.fillStyle = look.rail;
    g.fillRect(from, side * half - 4, to - from, 8);
    for (let at = from + 6; at <= to; at += 58) {
      circle(g, at, side * half, 7);
      g.fillStyle = look.rail;
      g.fill();
      g.lineWidth = 2.5;
      g.strokeStyle = TOON_OUTLINE;
      g.stroke();
    }
  }
  g.restore();
}

// Мини-карта: плато светлее земли, съезды и мосты — полосками
export function paintMinimapHeights(g, map, scale) {
  const upper = map.upper;
  if (!upper) return;
  const winter = map.theme.style === "winter";
  const strip = (x, y, angle, from, to, width, color) => {
    g.save();
    g.translate(x * scale, y * scale);
    g.rotate(angle);
    g.fillStyle = color;
    g.fillRect(from * scale, -width / 2 * scale, (to - from) * scale, width * scale);
    g.restore();
  };
  for (const plateau of upper.plateaus) {
    circle(g, plateau.x * scale, plateau.y * scale, plateau.r * scale);
    g.fillStyle = winter ? "#f7fbff" : "#6d8a56";
    g.fill();
    g.lineWidth = Math.max(1, 14 * scale);
    g.strokeStyle = winter ? "#66717f" : "#54462e";
    g.stroke();
  }
  for (const ramp of upper.ramps) strip(ramp.x, ramp.y, ramp.angle, -20, ramp.length, ramp.width * 0.8, winter ? "#c3d0dd" : "#a08a62");
  for (const bridge of upper.bridges) {
    const frame = bridgeFrame(bridge);
    strip(frame.x, frame.y, frame.angle, -14, frame.length + 14, bridge.width * 0.8, "#c9a26a");
  }
}
