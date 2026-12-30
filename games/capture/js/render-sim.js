// --- РИСОВАНИЕ ТРЕНАЖЁРА (DLC «Сбой»): виртуальный полигон ---
// Пол — тёмно-синяя сетка-«каркас», стены — светящиеся голубые блоки, укрытия — голограммы ящиков.
// Сбои: плитки пола мигают и сдвигаются, по экрану пробегают полосы «разрыва». Подключается из render.js.
import { TOON_OUTLINE } from "./config.js";
import { LEDGE_THICKNESS, isSlideLift, ledgeLife, ledgeShown, ledgeSolid, liftLeft, liftTop } from "./side.js";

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

// Ореол — две широкие полупрозрачные обводки под фигурой вместо shadowBlur: размытая тень у видеокарты —
// отдельный проход через временную текстуру на каждую фигуру в каждом кадре, а блоков «Сбоя» на экране десятки
function haloStroke(g, color, blur, path) {
  if (g.canvas.id !== "battlefield") return; // «8 бит» рисует в свой холст — там свечения нет, иначе после 16 цветов кляксы
  g.save();
  g.strokeStyle = color;
  g.lineJoin = "round";
  const alpha = g.globalAlpha;
  g.globalAlpha = alpha * 0.18;
  g.lineWidth = blur * 1.6;
  path();
  g.stroke();
  g.globalAlpha = alpha * 0.3;
  g.lineWidth = blur * 0.8;
  g.stroke();
  g.restore();
}

function glowRect(g, x, y, w, h, fill, line, blur) {
  haloStroke(g, line, blur, () => {
    g.beginPath();
    g.rect(x, y, w, h);
  });
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
  g.strokeStyle = line;
  g.lineWidth = 2;
  g.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

// --- Сбой «копирует» декор (L6, «Вход», map.ghosts) ---
// Раз в несколько секунд часть блоков на миг перекрашивается в розовый (плавно, ~0.9 с), а рядом с блоком или
// ящиком проступает его полупрозрачная копия, сдвинутая на клетки сетки, и тает. Только картинка: копии не мешают
// ни ехать, ни стрелять. По часам боя (factoryClock) — у хоста и гостей одинаково; не чаще одной смены за раз
// (светочувствительность — как у остальных сбоев).
const TINT_PERIOD = 4.6;
const TINT_TIME = 0.9;
const GHOST_PERIOD = 3.4;
const GHOST_TIME = 1.6;

// 0…1 — насколько блок сейчас «перекрашен»
export function simWallTint(obstacle, time) {
  const window = Math.floor(time / TINT_PERIOD);
  if (hash(window * 5.3) > 0.7) return 0;
  const phase = time - window * TINT_PERIOD - 0.5;
  if (phase < 0 || phase > TINT_TIME) return 0;
  if (hash(obstacle.x * 0.37 + obstacle.y * 0.11 + window * 3.1) > 0.4) return 0;
  return Math.sin(Math.PI * phase / TINT_TIME);
}

// Копии: из блоков и ящиков на экране выбираются 1–2, копия стоит в 1–3 клетках от оригинала
export function drawSimGhosts(g, obstacles, camera, time) {
  const window = Math.floor(time / GHOST_PERIOD);
  const phase = time - window * GHOST_PERIOD - 0.3;
  if (phase < 0 || phase > GHOST_TIME || hash(window * 2.7) > 0.75) return;
  const fade = Math.sin(Math.PI * phase / GHOST_TIME);
  const shown = obstacles.filter((obstacle) => (obstacle.kind === "house" || obstacle.kind === "crate") && obstacle.w < 400 && obstacle.h < 600 &&
    obstacle.x + obstacle.w > camera.x && obstacle.x < camera.x + camera.width && obstacle.y + obstacle.h > camera.y && obstacle.y < camera.y + camera.height);
  if (!shown.length) return;
  const count = 1 + Math.floor(hash(window * 9.1) * 2);
  for (let index = 0; index < count; index += 1) {
    const source = shown[Math.floor(hash(window * 4.7 + index * 1.9) * shown.length)];
    const angle = Math.floor(hash(window * 6.1 + index) * 8) * Math.PI / 4;
    const steps = 1 + Math.floor(hash(window * 8.3 + index) * 3);
    const dx = Math.round(Math.cos(angle)) * steps * SIM_TILE;
    const dy = Math.round(Math.sin(angle)) * steps * SIM_TILE;
    // Копия «доезжает» до места на полклетки и слегка двоится по горизонтали
    const slide = (1 - fade) * 0.5;
    const x = source.x + dx * (1 - slide);
    const y = source.y + dy * (1 - slide);
    const { w, h } = source;
    g.save();
    g.globalAlpha = fade * 0.5;
    g.fillStyle = "rgba(255,80,210,.18)";
    g.fillRect(x - 4, y, w, h);
    g.fillStyle = "rgba(70,255,220,.14)";
    g.fillRect(x + 4, y, w, h);
    g.strokeStyle = "rgba(255,140,230,.9)";
    g.lineWidth = 2;
    g.setLineDash([10, 6]);
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    g.setLineDash([]);
    // Строки развёртки
    g.fillStyle = "rgba(255,255,255,.12)";
    for (let line = y + 4; line < y + h; line += 8) g.fillRect(x, line, w, 2);
    g.restore();
  }
}

// Стена / блок полигона: тёмное тело, светящийся обод, внутренняя сетка и диагональ «каркаса».
// tint 0…1 — сбой перекрасил блок в розовый (L6)
export function drawSimBlock(g, obstacle, time, pixel = false, tint = 0) {
  const { x, y, w, h } = obstacle;
  if (pixel) {
    drawPixelBricks(g, x, y, w, h);
    return;
  }
  g.fillStyle = "rgba(0,0,0,.35)";
  g.fillRect(x + 6, y + 9, w, h);
  const pulse = 0.6 + Math.sin(time * 2 + x * 0.01 + y * 0.013) * 0.15;
  const mix = (a, b) => Math.round(a + (b - a) * tint);
  const body = tint > 0 ? "rgb(" + mix(18, 74) + "," + mix(48, 18) + "," + mix(74, 70) + ")" : "#12304a";
  const rim = tint > 0 ? "rgba(" + mix(110, 255) + "," + mix(220, 90) + "," + mix(255, 215) + "," + pulse + ")" : "rgba(110,220,255," + pulse + ")";
  glowRect(g, x, y, w, h, body, rim, 10);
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

// «8 бит»: блок — кирпичная кладка из трёх цветов палитры, светлый верх
function drawPixelBricks(g, x, y, w, h) {
  g.fillStyle = "#2a5fa8";
  g.fillRect(x, y, w, h);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = "#1d2b53";
  for (let row = 0, by = y; by < y + h; row += 1, by += 20) {
    g.fillRect(x, by + 17, w, 3);
    for (let bx = x + (row % 2 ? 20 : 0); bx < x + w; bx += 40) g.fillRect(bx, by, 3, 17);
  }
  g.restore();
  g.fillStyle = "#7de8ff";
  g.fillRect(x, y, w, 4);
  g.fillStyle = "#0b0c1a";
  g.fillRect(x, y + h - 3, w, 3);
}

// Укрытие-голограмма: полупрозрачный ящик, чем меньше прочности — тем сильнее мерцает.
export function drawHoloCrate(g, obstacle, time, ratio) {
  const { x, y, w, h } = obstacle;
  // Без частого мерцания (светочувствительность): плавно «дышит», меньше 1 раза в секунду
  const flicker = ratio < 0.5 ? 0.6 + 0.25 * Math.sin(time * 4 + x) : 1;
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

// Светочувствительность (эпилепсия): всё, что мигает в «Сбое», — не чаще 3 раз в секунду и плавно
// (проявляется и гаснет), без резких вкл/выкл; крупные полосы через экран — бледные и редкие.
const GLITCH_RATE = 1.5; // смен сбоев в секунду

// Сбои полигона в мире (поверх пола, под танками): клетки проявляются розовым/зелёным, съезжают в сторону и гаснут.
// strength 0…1 — сколько сбоев (растёт по миссиям DLC). Детерминированно по времени — у всех одинаково.
export function drawSimGlitches(g, map, camera, time, strength = 0.3) {
  if (strength <= 0) return;
  const frame = Math.floor(time * GLITCH_RATE);
  const fade = Math.sin(Math.PI * (time * GLITCH_RATE - frame)); // 0 → 1 → 0 за время одного сбоя
  const cols = Math.ceil(camera.width / SIM_TILE) + 2;
  const rows = Math.ceil(camera.height / SIM_TILE) + 2;
  const startX = Math.floor(camera.x / SIM_TILE);
  const startY = Math.floor(camera.y / SIM_TILE);
  const count = Math.round(2 + strength * 6);
  g.save();
  g.globalAlpha = fade;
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

// Полосы «разрыва» по экрану (в экранных координатах): редкие, бледные, плавно проявляются и гаснут.
export function drawScreenTear(g, viewW, viewH, time, strength = 0.3) {
  if (strength <= 0) return;
  const frame = Math.floor(time * GLITCH_RATE);
  if (hash(frame * 13) > strength * 0.4) return;
  const bands = 1 + Math.floor(hash(frame * 3) * 2);
  g.save();
  g.globalAlpha = 0.5 * Math.sin(Math.PI * (time * GLITCH_RATE - frame));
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

// --- Вид сбоку («Шахта»): полки, полки-сбои и лифты ---
// Полка — тонкая светящаяся плита; полка-сбой — розовая, мигает перед тем, как пропасть, а пропав — пунктир-призрак.
// Лифт — плита на двух тросах с огоньками.
// Полка, появившаяся перед танком (appear: true): когда её впервые увидели — для анимации сборки (по часам кадра).
const builtAt = new Map();
export function drawSideLedges(g, map, time, view) {
  const visible = (x, y, w, h) => !view || (x + w > view.x - 40 && x < view.x + view.width + 40 && y + h > view.y - 40 && y < view.y + view.height + 40);
  for (const ledge of map.ledges || []) {
    if (ledge.appear) {
      // Ещё нет — не рисуем; появилась — собирается из каркаса за BUILD_TIME с
      if (!ledgeShown(ledge)) {
        builtAt.delete(ledge);
        continue;
      }
      if (!builtAt.has(ledge)) builtAt.set(ledge, time);
      const k = Math.min(1, (time - builtAt.get(ledge)) / BUILD_TIME);
      if (visible(ledge.x, ledge.y, ledge.w, LEDGE_THICKNESS)) drawBuiltLedge(g, ledge, k, time);
      continue;
    }
    if (!visible(ledge.x, ledge.y, ledge.w, LEDGE_THICKNESS)) continue;
    const blink = Boolean(ledge.blink);
    const solid = ledgeSolid(ledge, time);
    if (!solid) {
      // Пропавшая полка: пунктир, где она появится
      g.save();
      g.globalAlpha = 0.45;
      g.setLineDash([8, 8]);
      g.lineDashOffset = -time * 30;
      g.strokeStyle = "#ff6ad5";
      g.lineWidth = 2;
      g.strokeRect(ledge.x + 1, ledge.y + 1, ledge.w - 2, LEDGE_THICKNESS - 2);
      g.restore();
      continue;
    }
    const life = ledgeLife(ledge, time);
    g.save();
    // Перед исчезновением полка плавно бледнеет (без мигания)
    if (blink && life < 0.3) g.globalAlpha = 0.3 + 0.7 * life / 0.3;
    const line = blink ? "rgba(255,106,213,.95)" : "rgba(110,220,255,.9)";
    glowRect(g, ledge.x, ledge.y, ledge.w, LEDGE_THICKNESS, blink ? "#3a1240" : "#12304a", line, 10);
    // Риски по полке
    g.strokeStyle = blink ? "rgba(255,150,230,.35)" : "rgba(110,220,255,.3)";
    g.lineWidth = 1;
    g.beginPath();
    for (let x = ledge.x + 16; x < ledge.x + ledge.w - 4; x += 16) {
      g.moveTo(x, ledge.y + 3);
      g.lineTo(x - 6, ledge.y + LEDGE_THICKNESS - 3);
    }
    g.stroke();
    g.restore();
  }
  for (const lift of map.lifts || []) {
    if (isSlideLift(lift)) {
      if (visible(lift.x, lift.y1 - 20, lift.x2 - lift.x + lift.w, 60)) drawSlideLift(g, lift, time);
      continue;
    }
    const top = liftTop(lift, time);
    const high = Math.min(lift.y1, lift.y2) - 60;
    if (!visible(lift.x, high, lift.w, Math.max(lift.y1, lift.y2) - high + 30)) continue;
    // Тросы до верхней балки
    g.strokeStyle = "rgba(110,220,255,.35)";
    g.lineWidth = 2;
    g.beginPath();
    for (const x of [lift.x + 10, lift.x + lift.w - 10]) {
      g.moveTo(x, high);
      g.lineTo(x, top);
    }
    g.stroke();
    glowRect(g, lift.x - 6, high - 10, lift.w + 12, 10, "#12304a", "rgba(110,220,255,.6)", 6);
    glowRect(g, lift.x, top, lift.w, LEDGE_THICKNESS + 4, "#1d4466", "rgba(125,255,207,.95)", 12);
    const blinkOn = Math.floor(time * 3) % 2 === 0;
    g.fillStyle = blinkOn ? "#7dffcf" : "#2f7d64";
    g.fillRect(lift.x + 6, top + 5, 6, 6);
    g.fillRect(lift.x + lift.w - 12, top + 5, 6, 6);
  }
}

// Полка «появляется перед танком» (финал «Завода», фаза 3): наполовину виртуальная, наполовину настоящая. k 0…1 —
// сборка: сначала голубой каркас раскрывается от середины, потом проступает стальная плита с заклёпками.
const BUILD_TIME = 0.45;
function drawBuiltLedge(g, ledge, k, time) {
  const { x, y, w } = ledge;
  const h = LEDGE_THICKNESS;
  const frame = Math.min(1, k / 0.5);
  const half = (w / 2) * frame;
  const middle = x + w / 2;
  g.save();
  // Каркас
  g.strokeStyle = "rgba(110,220,255," + (0.9 - 0.4 * k).toFixed(3) + ")";
  g.lineWidth = 2;
  g.strokeRect(middle - half, y, half * 2, h);
  if (k < 1) {
    g.beginPath();
    for (let gx = middle - half; gx < middle + half; gx += 14) {
      g.moveTo(gx, y);
      g.lineTo(gx + 7, y + h);
    }
    g.stroke();
  }
  // Плита: левая часть стальная, правая — голограмма (текстуры смешаны), граница — ступеньками
  const solid = Math.max(0, (k - 0.35) / 0.65);
  if (solid > 0) {
    g.globalAlpha = solid;
    const cut = x + w * (0.45 + 0.15 * Math.sin(x * 0.013));
    g.fillStyle = "#5d6470";
    g.fillRect(x, y, cut - x, h);
    g.fillStyle = "#8a929e";
    g.fillRect(x, y, cut - x, 3);
    g.fillStyle = "#2b2f36";
    for (let rx = x + 8; rx < cut - 4; rx += 22) g.fillRect(rx, y + 6, 3, 3);
    // Ступенчатый край стали
    for (let step = 0; step < 3; step += 1) g.fillRect(cut + step * 6, y + step * 4, 6, h - step * 4);
    g.fillStyle = "rgba(18,48,74,.85)";
    g.fillRect(cut + 6, y, x + w - cut - 6, h);
    g.strokeStyle = "rgba(110,220,255,.85)";
    g.lineWidth = 1.5;
    g.strokeRect(cut + 6, y + 1, x + w - cut - 7, h - 2);
    g.strokeStyle = "rgba(110,220,255,.3)";
    g.beginPath();
    for (let gx = cut + 16; gx < x + w - 4; gx += 12) {
      g.moveTo(gx, y + 2);
      g.lineTo(gx, y + h - 2);
    }
    g.stroke();
    g.globalAlpha = 1;
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
  }
  // Искры сборки
  if (k < 1) {
    g.fillStyle = "rgba(200,250,255,.9)";
    for (let index = 0; index < 6; index += 1) {
      const seed = hash(index * 3.1 + x);
      g.fillRect(middle + (seed - 0.5) * half * 2, y - 6 - seed * 18 * (1 - k), 3, 3);
    }
  }
  g.restore();
}

// Горизонтальный лифт (финал «Завода», фаза 3): стальная площадка над пропастью ездит по голубой направляющей-
// голограмме; снизу — два огонька двигателей.
function drawSlideLift(g, lift, time) {
  const left = liftLeft(lift, time);
  const y = lift.y1;
  const h = LEDGE_THICKNESS + 6;
  g.save();
  // Направляющая: пунктир по всему пути
  g.setLineDash([10, 8]);
  g.lineDashOffset = -time * 20;
  g.strokeStyle = "rgba(110,220,255,.45)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(lift.x, y + h + 10);
  g.lineTo(lift.x2 + lift.w, y + h + 10);
  g.stroke();
  g.setLineDash([]);
  for (const x of [lift.x, lift.x2 + lift.w]) {
    g.fillStyle = "rgba(110,220,255,.7)";
    g.fillRect(x - 3, y + h + 4, 6, 12);
  }
  // Огни двигателей
  for (const x of [left + 22, left + lift.w - 22]) {
    const flame = g.createRadialGradient(x, y + h + 4, 1, x, y + h + 4, 18);
    flame.addColorStop(0, "rgba(255,230,160,.95)");
    flame.addColorStop(0.5, "rgba(255,140,60,.5)");
    flame.addColorStop(1, "rgba(255,90,40,0)");
    g.fillStyle = flame;
    g.fillRect(x - 18, y + h - 2, 36, 26 + Math.sin(time * 20 + x) * 3);
  }
  // Площадка: сталь с жёлто-чёрной полосой
  g.fillStyle = "#6b727e";
  g.fillRect(left, y, lift.w, h);
  g.save();
  g.beginPath();
  g.rect(left, y + h - 7, lift.w, 7);
  g.clip();
  for (let sx = left - 10; sx < left + lift.w; sx += 14) {
    g.fillStyle = "#ffd15f";
    g.beginPath();
    g.moveTo(sx, y + h);
    g.lineTo(sx + 7, y + h);
    g.lineTo(sx + 14, y + h - 7);
    g.lineTo(sx + 7, y + h - 7);
    g.closePath();
    g.fill();
  }
  g.restore();
  g.fillStyle = "#a3abb6";
  g.fillRect(left, y, lift.w, 3);
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 2.5;
  g.strokeRect(left, y, lift.w, h);
  g.restore();
}

// --- «Конвейер»: полосы вида сбоку и порталы между ними ---
// Полоса «сбоку» — тёмное «небо» с горизонтальными линиями и стрелками гравитации; на её границах — порталы:
// мерцающие столбы, где правила меняются.
export function drawSideSpans(g, map, view, time) {
  for (const span of map.sideSpans || []) {
    if (span.x2 < view.x - 60 || span.x1 > view.x + view.width + 60) continue;
    const top = Math.max(0, view.y - 20);
    const bottom = Math.min(map.height, view.y + view.height + 20);
    g.save();
    // За стеклом вдали цех (map.backdrop, финал «Завода») — без «неба», только порталы
    if (!map.backdrop) drawSpanSky(g, span, top, bottom, time);
    // Порталы на границах
    for (const x of [span.x1, span.x2]) {
      if (x <= 0 || x >= map.width || span.plain) continue;
      drawBarrier(g, x, top, bottom, time);
    }
    g.restore();
  }
  // Отдельные барьеры (финал «Завода»: перед лентой с крюками) — такие же, как на границах полос
  for (const x of map.barriers || []) {
    if (x < view.x - 60 || x > view.x + view.width + 60) continue;
    drawBarrier(g, x, Math.max(0, view.y - 20), Math.min(map.height, view.y + view.height + 20), time);
  }
}

// Небо полосы вида сбоку
function drawSpanSky(g, span, top, bottom, time) {
  const sky = g.createLinearGradient(0, top, 0, bottom);
  sky.addColorStop(0, "rgba(40,10,60,.55)");
  sky.addColorStop(1, "rgba(10,30,60,.35)");
  g.fillStyle = sky;
  g.fillRect(span.x1, top, span.x2 - span.x1, bottom - top);
  // Горизонтальные линии «горизонта»
  g.strokeStyle = "rgba(255,106,213,.08)";
  g.lineWidth = 2;
  g.beginPath();
  for (let y = Math.floor(top / 80) * 80; y < bottom; y += 80) {
    g.moveTo(span.x1, y);
    g.lineTo(span.x2, y);
  }
  g.stroke();
  // Стрелки вниз — здесь тянет к полу
  g.fillStyle = "rgba(255,106,213,.13)";
  const drift = (time * 40) % 160;
  for (let x = span.x1 + 120; x < span.x2 - 60; x += 320) {
    for (let y = Math.floor(top / 160) * 160 + drift; y < bottom; y += 160) {
      g.beginPath();
      g.moveTo(x - 14, y);
      g.lineTo(x + 14, y);
      g.lineTo(x, y + 18);
      g.closePath();
      g.fill();
    }
  }
}

// Барьер: мерцающий розовый столб, где правила меняются
function drawBarrier(g, x, top, bottom, time) {
  g.save();
  const glow = g.createLinearGradient(x - 40, 0, x + 40, 0);
  glow.addColorStop(0, "rgba(255,106,213,0)");
  glow.addColorStop(0.5, "rgba(255,106,213," + (0.35 + 0.15 * Math.sin(time * 6)) + ")");
  glow.addColorStop(1, "rgba(255,106,213,0)");
  g.fillStyle = glow;
  g.fillRect(x - 40, top, 80, bottom - top);
  g.fillStyle = "rgba(255,230,250,.7)";
  for (let index = 0; index < 14; index += 1) {
    const seed = hash(Math.floor(time * 3) * 7 + index + x);
    g.fillRect(x - 3 + (seed - 0.5) * 30, top + seed * (bottom - top), 3, 14 + seed * 30);
  }
  g.restore();
}

// Бегущий экран: всё левее линии стирается «сбоем». Розово-чёрная завеса с рваным краем.
export function drawScrollCurtain(g, line, view, time) {
  if (line < view.x - 10) return;
  const top = view.y - 20;
  const height = view.height + 40;
  const left = view.x - 20;
  g.save();
  g.fillStyle = "rgba(20,4,30,.78)";
  g.fillRect(left, top, line - left, height);
  // Рваный край: полосы разной длины
  const frame = Math.floor(time * 3);
  for (let y = Math.floor(top / 18) * 18; y < top + height; y += 18) {
    const reach = hash(frame * 13 + y) * 46;
    g.fillStyle = hash(y + frame) > 0.5 ? "rgba(255,70,200,.55)" : "rgba(70,255,220,.35)";
    g.fillRect(line - 6, y, 6 + reach, 14);
  }
  const glow = g.createLinearGradient(line - 90, 0, line + 10, 0);
  glow.addColorStop(0, "rgba(255,70,200,0)");
  glow.addColorStop(1, "rgba(255,70,200,.45)");
  g.fillStyle = glow;
  g.fillRect(line - 90, top, 100, height);
  g.restore();
}

// --- «Память»: острова над пустотой, площадки-телепорты, машины памяти ---
// Пустота — почти чёрная, с медленными искрами; края островов светятся (цвет острова — island.tint).
export function drawIslands(g, map, view, time) {
  const inView = (x, y, w, h) => x + w > view.x - 40 && x < view.x + view.width + 40 && y + h > view.y - 40 && y < view.y + view.height + 40;
  g.save();
  g.fillStyle = "#03060d";
  for (const rect of map.voids || []) {
    if (inView(rect.x, rect.y, rect.w, rect.h)) g.fillRect(rect.x - 0.5, rect.y - 0.5, rect.w + 1, rect.h + 1);
  }
  // Искры в пустоте: детерминированные, медленно плывут вверх
  const left = Math.floor(view.x / 140) - 1;
  const top = Math.floor(view.y / 140) - 1;
  for (let column = left; column < left + view.width / 140 + 3; column += 1) {
    for (let row = top; row < top + view.height / 140 + 3; row += 1) {
      const seed = hash(column * 92821 + row * 6151);
      if (seed > 0.45) continue;
      const x = column * 140 + seed * 120;
      const y = row * 140 + ((hash(seed * 999) * 140 - time * 12 * (0.5 + seed)) % 140 + 140) % 140;
      if ((map.islands || []).some((island) => x > island.x - 6 && x < island.x + island.w + 6 && y > island.y - 6 && y < island.y + island.h + 6)) continue;
      g.fillStyle = seed < 0.15 ? "rgba(255,106,213,.55)" : "rgba(125,220,255,.45)";
      g.fillRect(x, y, 2 + seed * 3, 2 + seed * 3);
    }
  }
  for (const island of map.islands || []) {
    if (!inView(island.x, island.y, island.w, island.h)) continue;
    const tint = island.tint || "rgba(110,220,255,.8)";
    haloStroke(g, tint, 18, () => {
      g.beginPath();
      g.rect(island.x, island.y, island.w, island.h);
    });
    g.strokeStyle = tint;
    g.lineWidth = 3;
    g.strokeRect(island.x, island.y, island.w, island.h);
    // «Обрыв»: тёмная полоса под южным краем — остров висит над пустотой
    const drop = g.createLinearGradient(0, island.y + island.h, 0, island.y + island.h + 70);
    drop.addColorStop(0, "rgba(40,70,110,.75)");
    drop.addColorStop(1, "rgba(40,70,110,0)");
    g.fillStyle = drop;
    g.fillRect(island.x + 8, island.y + island.h + 2, island.w - 16, 70);
    if (island.label) {
      g.font = "700 22px system-ui, sans-serif";
      g.textAlign = "left";
      g.fillStyle = "rgba(220,240,255,.35)";
      g.fillText(island.label, island.x + 16, island.y + 30);
    }
  }
  g.restore();
}

// Площадка: кольцо с вращающимися засечками. Открытая — бирюзовая и пульсирует, запертая — тусклая красная с замком.
export function drawTeleports(g, pads, time, radius) {
  for (const pad of pads || []) {
    const open = pad.open;
    const sending = Boolean(pad.to);
    const color = !sending ? "rgba(125,220,255,.55)" : open ? "#7dffcf" : "#ff5a7a";
    g.save();
    g.translate(pad.x, pad.y);
    g.fillStyle = open && sending ? "rgba(125,255,207,.14)" : "rgba(255,255,255,.04)";
    g.beginPath();
    g.arc(0, 0, radius, 0, Math.PI * 2);
    g.fill();
    if (open && sending) {
      haloStroke(g, color, 14 + 6 * Math.sin(time * 5), () => {
        g.beginPath();
        g.arc(0, 0, radius, 0, Math.PI * 2);
      });
    }
    g.strokeStyle = color;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, radius, 0, Math.PI * 2);
    g.stroke();
    g.rotate(time * (open ? 1.6 : 0.2));
    for (let index = 0; index < 6; index += 1) {
      g.rotate(Math.PI / 3);
      g.fillStyle = color;
      g.fillRect(radius * 0.55, -2, radius * 0.25, 4);
    }
    g.rotate(-time * (open ? 1.6 : 0.2));
    if (sending && !open) {
      // Замок
      g.fillStyle = "#ff5a7a";
      g.fillRect(-7, -2, 14, 11);
      g.strokeStyle = "#ff5a7a";
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(0, -3, 5, Math.PI, 0);
      g.stroke();
    } else if (sending) {
      g.fillStyle = "rgba(200,255,240," + (0.5 + 0.4 * Math.sin(time * 6)) + ")";
      g.beginPath();
      g.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

// Машина памяти (станок отца, маяк, пульт): сломана — серая, искрит красным; чинится — зелёная полоса растёт;
// починена — светится бирюзой.
export function drawMemoryMachine(g, actor, time) {
  const w = actor.width;
  const h = actor.height;
  const x = actor.x - w / 2;
  const y = actor.y - h / 2;
  const share = Math.max(0, Math.min(1, actor.health / actor.maxHealth));
  const fixed = actor.fixed || share >= 0.999; // у гостя флага нет — хватает полной полосы
  g.save();
  glowRect(g, x, y, w, h, fixed ? "#123c3a" : "#1e2633", fixed ? "rgba(125,255,207,.95)" : "rgba(160,170,190,.6)", fixed ? 16 : 4);
  // Корпус: панель с «экраном»
  g.fillStyle = fixed ? "rgba(125,255,207,.25)" : "rgba(255,90,122," + (0.15 + 0.08 * (1 + Math.sin(time * 4))) + ")";
  g.fillRect(x + w * 0.15, y + h * 0.15, w * 0.7, h * 0.35);
  // Полоса ремонта
  g.fillStyle = "rgba(0,0,0,.5)";
  g.fillRect(x + 6, y + h - 14, w - 12, 8);
  g.fillStyle = fixed ? "#7dffcf" : "#7dffb0";
  g.fillRect(x + 6, y + h - 14, (w - 12) * share, 8);
  if (!fixed && Math.floor(time * 3 + actor.x) % 5 === 0) {
    g.fillStyle = "#ffcf6a";
    g.fillRect(x + w * hash(Math.floor(time * 3) + actor.x), y + h * 0.2, 3, 3);
  }
  // Ключ над сломанной — сюда лучом
  if (!fixed) {
    g.font = "700 18px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillStyle = "rgba(255,207,106," + (0.6 + 0.4 * Math.sin(time * 4)) + ")";
    g.fillText("🔧", actor.x, y - 10);
  }
  g.restore();
}

// --- «Сбой»: глитч-плитки и ядро босса ---
// Плитка-метка мигает розовой рамкой (чем ближе провал, тем чаще); провалившаяся — чёрная дыра с рваными
// пиксельными краями и бегущими полосами.
export function drawGlitchTiles(g, tiles, time) {
  for (const tile of tiles || []) {
    const half = tile.size / 2;
    const x = tile.x - half;
    const y = tile.y - half;
    g.save();
    if (tile.warn > 0) {
      // Предупреждение: заливка плавно пульсирует (2–3 раза в секунду) и густеет к провалу
      const rate = tile.warn < 0.5 ? 3 : 2;
      const pulse = 0.5 + 0.5 * Math.sin(time * rate * Math.PI * 2);
      g.fillStyle = "rgba(255,70,200," + (0.08 + 0.12 * pulse + (tile.warn < 0.5 ? 0.08 : 0)).toFixed(3) + ")";
      g.fillRect(x, y, tile.size, tile.size);
      g.strokeStyle = "#ff6ad5";
      g.lineWidth = 3;
      g.setLineDash([10, 6]);
      g.strokeRect(x + 3, y + 3, tile.size - 6, tile.size - 6);
    } else {
      g.fillStyle = "#02030a";
      g.fillRect(x, y, tile.size, tile.size);
      // Рваный край
      const seed = Math.floor(time * 3);
      for (let index = 0; index < 10; index += 1) {
        const along = hash(seed + index * 7 + tile.x) * tile.size;
        const depth = 6 + hash(index + tile.y + seed) * 10;
        g.fillStyle = index % 2 ? "#ff6ad5" : "#29adff";
        if (index % 4 === 0) g.fillRect(x + along, y, 6, depth);
        else if (index % 4 === 1) g.fillRect(x + along, y + tile.size - depth, 6, depth);
        else if (index % 4 === 2) g.fillRect(x, y + along, depth, 6);
        else g.fillRect(x + tile.size - depth, y + along, depth, 6);
      }
      g.fillStyle = "rgba(125,232,255,.25)";
      g.fillRect(x, y + ((time * 120) % tile.size), tile.size, 3);
    }
    g.restore();
  }
}

// Ядро «Сбоя»: квадратное «ядро» из пиксельных блоков, которые дрожат и меняют цвет, глаз смотрит на цель.
// В третьей фазе (damageScale) — трещины и чаще меняет цвета (но не чаще 3 раз в секунду).
export function drawSboyCore(g, actor, time, flashing) {
  const size = actor.radius * 1.5;
  const block = size / 6;
  const phase = actor.bossState ? actor.bossState.phase : 1;
  g.save();
  g.translate(actor.x, actor.y);
  // Ореол
  g.fillStyle = "rgba(255,70,200," + (0.12 + 0.06 * Math.sin(time * 4)) + ")";
  g.beginPath();
  g.arc(0, 0, actor.radius * 1.4, 0, Math.PI * 2);
  g.fill();
  for (let row = 0; row < 6; row += 1) {
    for (let column = 0; column < 6; column += 1) {
      const edge = row === 0 || row === 5 || column === 0 || column === 5;
      const corner = (row === 0 || row === 5) && (column === 0 || column === 5);
      if (corner) continue;
      const seed = hash(row * 13 + column * 7 + Math.floor(time * (phase === 3 ? 3 : 2)));
      const jitter = seed > 0.85 ? (seed - 0.85) * 40 : 0;
      g.fillStyle = flashing ? "#ffffff" : edge ? (seed > 0.5 ? "#7e4fd0" : "#9b1d3a") : seed > 0.7 ? "#ff6ad5" : seed > 0.35 ? "#e2502e" : "#ffb347";
      g.fillRect(-size / 2 + column * block + jitter, -size / 2 + row * block, block - 1, block - 1);
    }
  }
  // Глаз
  const aimX = actor.aimX || 0;
  const aimY = actor.aimY || 1;
  g.fillStyle = "#0b0c1a";
  g.fillRect(-block, -block, block * 2, block * 2);
  g.fillStyle = "#7de8ff";
  g.fillRect(-block * 0.5 + aimX * block * 0.5, -block * 0.5 + aimY * block * 0.5, block, block);
  if (phase === 3) {
    g.strokeStyle = "#0b0c1a";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-size / 2, -size / 4);
    g.lineTo(-block, 0);
    g.lineTo(-block * 2, size / 2);
    g.moveTo(size / 2, size / 5);
    g.lineTo(block, -block);
    g.stroke();
  }
  g.restore();
}
