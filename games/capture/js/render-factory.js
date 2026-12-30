// --- РИСОВАНИЕ ЗАВОДА (мир 5): бетон, цеха, трубы, конвейеры, прессы ---
// Подключается из render.js; рисует в тот контекст, который ему передали.
import { TOON_OUTLINE } from "./config.js";
import { BELT_DIRECTIONS, BELT_SPEED } from "./terrain.js";
import { pressPhase } from "./factory.js";
import { hangY, railHooks } from "./hooks.js";
import { game } from "./state.js";

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

function toonBox(g, x, y, w, h, r, fill, outline = 3) {
  roundRect(g, x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (outline) {
    g.lineWidth = outline;
    g.lineJoin = "round";
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
}

// Жёлто-чёрная «зебра» внутри прямоугольника (полоса шириной band по краю или вся заливка).
function hazardStripes(g, x, y, w, h, step = 18, alpha = 1) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = "rgba(240,196,40," + alpha + ")";
  g.fillRect(x, y, w, h);
  g.fillStyle = "rgba(30,30,32," + alpha + ")";
  for (let offset = -h; offset < w + h; offset += step * 2) {
    g.beginPath();
    g.moveTo(x + offset, y + h);
    g.lineTo(x + offset + step, y + h);
    g.lineTo(x + offset + step + h, y);
    g.lineTo(x + offset + h, y);
    g.closePath();
    g.fill();
  }
  g.restore();
}

// Бетонный пол: плиты со швами, пятна, сколы и заплатки. Рисуется один раз в кэш земли.
export function paintConcrete(g, map, random) {
  const area = map.width * map.height;
  const SLAB = 160;
  // Плиты чуть разного тона
  for (let y = 0; y < map.height; y += SLAB) {
    for (let x = 0; x < map.width; x += SLAB) {
      const tone = random();
      g.fillStyle = tone < 0.33 ? "rgba(255,250,235,.035)" : tone < 0.66 ? "rgba(0,0,0,.035)" : "rgba(120,100,70,.04)";
      g.fillRect(x, y, SLAB, SLAB);
    }
  }
  // Швы между плитами
  g.strokeStyle = "rgba(40,38,34,.28)";
  g.lineWidth = 2;
  g.beginPath();
  for (let x = SLAB; x < map.width; x += SLAB) {
    g.moveTo(x, 0);
    g.lineTo(x, map.height);
  }
  for (let y = SLAB; y < map.height; y += SLAB) {
    g.moveTo(0, y);
    g.lineTo(map.width, y);
  }
  g.stroke();
  g.strokeStyle = "rgba(255,250,235,.08)";
  g.lineWidth = 1;
  g.beginPath();
  for (let x = SLAB; x < map.width; x += SLAB) {
    g.moveTo(x + 2, 0);
    g.lineTo(x + 2, map.height);
  }
  g.stroke();
  // Грязные пятна и трещины
  for (let index = 0; index < area / 40000; index += 1) {
    const x = random() * map.width;
    const y = random() * map.height;
    g.fillStyle = random() < 0.5 ? "rgba(50,44,36,.08)" : "rgba(255,240,210,.05)";
    g.beginPath();
    g.ellipse(x, y, 40 + random() * 120, 20 + random() * 60, random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "rgba(30,28,26,.3)";
  g.lineWidth = 1.3;
  for (let index = 0; index < area / 70000; index += 1) {
    let x = random() * map.width;
    let y = random() * map.height;
    g.beginPath();
    g.moveTo(x, y);
    for (let step = 0; step < 4; step += 1) {
      x += (random() - 0.5) * 50;
      y += (random() - 0.5) * 50;
      g.lineTo(x, y);
    }
    g.stroke();
  }
}

// Мелочи на полу завода: масляные пятна, решётки стоков, болты, обрезки металла.
export function drawFactoryDecor(g, item) {
  if (item.kind === "oil") {
    g.fillStyle = "rgba(24,22,26,.35)";
    g.beginPath();
    g.ellipse(item.x, item.y, item.size * 1.3, item.size * 0.8, item.tone * 3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(120,90,180,.12)";
    g.beginPath();
    g.ellipse(item.x - item.size * 0.3, item.y - item.size * 0.2, item.size * 0.5, item.size * 0.25, item.tone * 3, 0, Math.PI * 2);
    g.fill();
    return true;
  }
  if (item.kind === "grate") {
    const size = 18 + item.tone * 10;
    g.fillStyle = "#3e3f42";
    g.fillRect(item.x - size / 2, item.y - size / 2, size, size);
    g.strokeStyle = "#8b8e93";
    g.lineWidth = 1.5;
    g.strokeRect(item.x - size / 2, item.y - size / 2, size, size);
    g.beginPath();
    for (let offset = 4; offset < size; offset += 4) {
      g.moveTo(item.x - size / 2 + offset, item.y - size / 2 + 2);
      g.lineTo(item.x - size / 2 + offset, item.y + size / 2 - 2);
    }
    g.stroke();
    return true;
  }
  if (item.kind === "bolts") {
    for (let index = 0; index < 4; index += 1) {
      const angle = index * 1.7 + item.tone * 6;
      const x = item.x + Math.cos(angle) * item.size * 0.5;
      const y = item.y + Math.sin(angle) * item.size * 0.5;
      g.fillStyle = "rgba(0,0,0,.2)";
      g.beginPath();
      g.arc(x + 1, y + 1.5, 2.6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = index % 2 ? "#a3a7ad" : "#8a7a62";
      g.beginPath();
      g.arc(x, y, 2.4, 0, Math.PI * 2);
      g.fill();
    }
    return true;
  }
  if (item.kind === "scrap") {
    g.save();
    g.translate(item.x, item.y);
    g.rotate(item.tone * 6);
    g.fillStyle = "rgba(0,0,0,.2)";
    g.fillRect(-item.size * 0.6 + 2, -3 + 3, item.size * 1.2, 6);
    g.fillStyle = item.tone < 0.5 ? "#8c5a3a" : "#7d8086";
    g.fillRect(-item.size * 0.6, -3, item.size * 1.2, 6);
    g.fillStyle = "rgba(255,255,255,.2)";
    g.fillRect(-item.size * 0.6, -3, item.size * 1.2, 2);
    g.restore();
    return true;
  }
  return false;
}

// Цех: стены из профлиста, плоская крыша со световыми фонарями и вентиляторами.
export function drawWorkshop(g, obstacle) {
  const { x, y, w, h } = obstacle;
  const tone = obstacle.tone || 0;
  const roof = tone < 0.5 ? "#8d939a" : "#9a8f80";
  g.fillStyle = "rgba(0,0,0,.35)";
  g.fillRect(x + 8, y + 12, w, h);
  toonBox(g, x, y, w, h, 4, tone < 0.5 ? "#6b7178" : "#7a6e60");
  // Крыша с рёбрами профлиста
  const inset = 6;
  g.fillStyle = roof;
  g.fillRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
  g.strokeStyle = "rgba(0,0,0,.16)";
  g.lineWidth = 2;
  const horizontal = w >= h;
  g.beginPath();
  if (horizontal) {
    for (let offset = inset + 8; offset < w - inset; offset += 10) {
      g.moveTo(x + offset, y + inset);
      g.lineTo(x + offset, y + h - inset);
    }
  } else {
    for (let offset = inset + 8; offset < h - inset; offset += 10) {
      g.moveTo(x + inset, y + offset);
      g.lineTo(x + w - inset, y + offset);
    }
  }
  g.stroke();
  // Световые фонари — голубоватые стёкла вдоль крыши
  const long = horizontal ? w : h;
  const count = Math.max(1, Math.floor((long - 40) / 90));
  for (let index = 0; index < count; index += 1) {
    const along = 26 + index * ((long - 52) / Math.max(1, count - 1 || 1));
    const sx = horizontal ? x + along - 14 : x + w / 2 - 12;
    const sy = horizontal ? y + h / 2 - 12 : y + along - 14;
    const sw = horizontal ? 28 : 24;
    const sh = horizontal ? 24 : 28;
    toonBox(g, sx, sy, sw, sh, 2, "#9cc4d6", 2);
    g.fillStyle = "rgba(255,255,255,.35)";
    g.fillRect(sx + 3, sy + 3, sw * 0.4, 3);
  }
  // Вентиляторы по углам
  for (const [fx, fy] of [[x + 20, y + 20], [x + w - 20, y + h - 20]]) {
    if (w < 80 || h < 80) break;
    g.fillStyle = "#4b4f55";
    g.beginPath();
    g.arc(fx, fy, 10, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = "#b8bcc2";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(fx - 7, fy);
    g.lineTo(fx + 7, fy);
    g.moveTo(fx, fy - 7);
    g.lineTo(fx, fy + 7);
    g.stroke();
  }
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 3;
  g.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2);
}

// Труба: длинный цилиндр с хомутами и подпорками; танку не проехать, снаряды перелетают.
export function drawPipe(g, obstacle) {
  const { x, y, w, h } = obstacle;
  const horizontal = w >= h;
  const thick = horizontal ? h : w;
  g.fillStyle = "rgba(0,0,0,.28)";
  g.fillRect(x + 5, y + 8, w, h);
  toonBox(g, x, y, w, h, thick / 2, "#b0623a");
  // Блик и тень по длине
  g.fillStyle = "rgba(255,220,180,.35)";
  if (horizontal) g.fillRect(x + thick / 2, y + 4, w - thick, thick * 0.22);
  else g.fillRect(x + 4, y + thick / 2, thick * 0.22, h - thick);
  g.fillStyle = "rgba(0,0,0,.2)";
  if (horizontal) g.fillRect(x + thick / 2, y + h - thick * 0.3, w - thick, thick * 0.22);
  else g.fillRect(x + w - thick * 0.3, y + thick / 2, thick * 0.22, h - thick);
  // Хомуты
  const long = horizontal ? w : h;
  for (let along = 40; along < long - 20; along += 90) {
    g.fillStyle = "#5a5e64";
    if (horizontal) g.fillRect(x + along, y - 2, 8, h + 4);
    else g.fillRect(x - 2, y + along, w + 4, 8);
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 1.5;
    if (horizontal) g.strokeRect(x + along, y - 2, 8, h + 4);
    else g.strokeRect(x - 2, y + along, w + 4, 8);
  }
}

// Бетонный забор: серые плиты, по верху — «зебра».
export function drawFactoryWall(g, obstacle) {
  const { x, y, w, h } = obstacle;
  g.fillStyle = "rgba(0,0,0,.3)";
  g.fillRect(x + 5, y + 8, w, h);
  toonBox(g, x, y, w, h, 3, "#8e9196");
  const horizontal = w >= h;
  g.strokeStyle = "rgba(0,0,0,.25)";
  g.lineWidth = 2;
  g.beginPath();
  const long = horizontal ? w : h;
  for (let along = 60; along < long; along += 60) {
    if (horizontal) {
      g.moveTo(x + along, y + 2);
      g.lineTo(x + along, y + h - 2);
    } else {
      g.moveTo(x + 2, y + along);
      g.lineTo(x + w - 2, y + along);
    }
  }
  g.stroke();
  const band = Math.min(w, h) * 0.36;
  if (horizontal) hazardStripes(g, x + 3, y + (h - band) / 2, w - 6, band, 10);
  else hazardStripes(g, x + (w - band) / 2, y + 3, band, h - 6, 10);
}

// Конвейеры: резиновая лента с бегущими шевронами, ролики по краям. Каждый кадр (лента движется).
export function drawBelts(g, map, camera, clock) {
  for (const belt of map.conveyors || []) {
    if (belt.x > camera.x + camera.width || belt.y > camera.y + camera.height || belt.x + belt.w < camera.x || belt.y + belt.h < camera.y) continue;
    const [dx, dy] = BELT_DIRECTIONS[belt.dir] || [1, 0];
    const horizontal = dx !== 0;
    const { x, y, w, h } = belt;
    g.fillStyle = "rgba(0,0,0,.3)";
    g.fillRect(x + 4, y + 6, w, h);
    // Рама
    toonBox(g, x, y, w, h, 4, "#5d6066");
    const rim = 7;
    g.save();
    g.beginPath();
    g.rect(x + (horizontal ? 0 : rim), y + (horizontal ? rim : 0), w - (horizontal ? 0 : rim * 2), h - (horizontal ? rim * 2 : 0));
    g.clip();
    g.fillStyle = "#2c2d31";
    g.fillRect(x, y, w, h);
    // Шевроны бегут по ходу ленты
    const speed = belt.speed || BELT_SPEED;
    const step = 40;
    const shift = (clock * speed) % step;
    g.strokeStyle = "rgba(240,196,40,.55)";
    g.lineWidth = 5;
    g.lineCap = "round";
    g.beginPath();
    const across = horizontal ? h : w;
    const long = horizontal ? w : h;
    for (let along = -step; along < long + step; along += step) {
      const pos = along + (dx + dy > 0 ? shift : -shift);
      const tip = 12;
      if (horizontal) {
        const cx = x + pos;
        const sign = dx;
        g.moveTo(cx - sign * tip, y + across * 0.25);
        g.lineTo(cx, y + across / 2);
        g.lineTo(cx - sign * tip, y + across * 0.75);
      } else {
        const cy = y + pos;
        const sign = dy;
        g.moveTo(x + across * 0.25, cy - sign * tip);
        g.lineTo(x + across / 2, cy);
        g.lineTo(x + across * 0.75, cy - sign * tip);
      }
    }
    g.stroke();
    // Поперечные стыки ленты
    g.strokeStyle = "rgba(255,255,255,.07)";
    g.lineWidth = 2;
    g.beginPath();
    for (let along = -step; along < long + step; along += step / 2) {
      const pos = along + (dx + dy > 0 ? shift : -shift);
      if (horizontal) {
        g.moveTo(x + pos, y);
        g.lineTo(x + pos, y + h);
      } else {
        g.moveTo(x, y + pos);
        g.lineTo(x + w, y + pos);
      }
    }
    g.stroke();
    g.restore();
    // Ролики по бортам
    g.fillStyle = "#9aa0a8";
    for (let along = 12; along < (horizontal ? w : h) - 8; along += 32) {
      if (horizontal) {
        g.fillRect(x + along, y + 1.5, 10, 4);
        g.fillRect(x + along, y + h - 5.5, 10, 4);
      } else {
        g.fillRect(x + 1.5, y + along, 4, 10);
        g.fillRect(x + w - 5.5, y + along, 4, 10);
      }
    }
  }
}

// Прессы: на полу — «зебра» по краю; плита висит над полом (тень маленькая), перед ударом пол мигает
// красным и плита опускается, в миг удара — лежит на полу. Рисуется поверх танков.
export function drawPresses(g, map, camera, clock) {
  for (const press of map.presses || []) {
    if (press.x > camera.x + camera.width + 40 || press.y > camera.y + camera.height + 40 ||
      press.x + press.w < camera.x - 40 || press.y + press.h < camera.y - 40) continue;
    const { phase, k } = pressPhase(press, clock);
    const { x, y, w, h } = press;
    // Высота плиты над полом: 1 — поднята, 0 — на полу
    const lift = phase === "down" ? 0 : phase === "warn" ? 1 - k * k * 0.55 : phase === "rise" ? k : 1;
    // Пол под прессом
    if (phase === "warn") {
      const blink = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(clock * (10 + k * 18)));
      g.fillStyle = "rgba(230,40,30," + blink + ")";
      g.fillRect(x, y, w, h);
    }
    // Стойки по бокам (вдоль длинной стороны)
    const vertical = h >= w;
    g.fillStyle = "#4a4d52";
    for (const side of [0, 1]) {
      if (vertical) toonBox(g, x - 14 + side * (w + 14), y + h / 2 - 22, 14, 44, 3, "#4a4d52", 2.5);
      else toonBox(g, x + w / 2 - 22, y - 14 + side * (h + 14), 44, 14, 3, "#4a4d52", 2.5);
    }
    // Тень плиты: чем выше плита, тем тень дальше и светлее
    const shadowShift = 10 + lift * 26;
    g.fillStyle = "rgba(0,0,0," + (0.35 - lift * 0.18) + ")";
    g.fillRect(x + shadowShift * 0.5, y + shadowShift, w, h);
    // Плита: поднятая — полупрозрачная (видно, кто под ней), на полу — сплошная
    const plateY = y - lift * 30;
    g.save();
    g.globalAlpha = phase === "down" ? 1 : 0.55 + (1 - lift) * 0.4;
    toonBox(g, x, plateY, w, h, 4, phase === "down" ? "#6a6f77" : "#7d828a");
    hazardStripes(g, x + 4, plateY + 4, w - 8, 10, 8);
    hazardStripes(g, x + 4, plateY + h - 14, w - 8, 10, 8);
    g.fillStyle = "rgba(255,255,255,.18)";
    g.fillRect(x + 6, plateY + 18, w - 12, 4);
    for (const [bx, by] of [[x + 10, plateY + 24], [x + w - 10, plateY + 24], [x + 10, plateY + h - 22], [x + w - 10, plateY + h - 22]]) {
      g.fillStyle = "#3a3d42";
      g.beginPath();
      g.arc(bx, by, 3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    if (phase === "off") drawStoppedMark(g, press, clock);
  }
}

// Пресс остановлен (P1): над плитой зелёная лампа и тонкие струйки пара из-под стопоров
function drawStoppedMark(g, press, clock) {
  const cx = press.x + press.w / 2;
  const top = press.y - 30;
  g.fillStyle = "rgba(120,255,150,.25)";
  g.beginPath();
  g.arc(cx, top + press.h / 2, 16, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#6fe08a";
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, top + press.h / 2, 7, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  for (const side of [0, 1]) {
    const x = side ? press.x + press.w + 6 : press.x - 6;
    for (let index = 0; index < 3; index += 1) {
      const t = (clock * 0.6 + index / 3 + side * 0.17) % 1;
      g.fillStyle = "rgba(240,244,246," + (0.35 * (1 - t)).toFixed(3) + ")";
      g.beginPath();
      g.arc(x + (side ? 1 : -1) * t * 10, press.y + press.h / 2 - t * 40, 5 + t * 8, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// Гермоворота ядра (P3, «Цех прессов»): огромная створка в стене ядра (map.hermetic) с замком для перфокарты.
// Победа (game.hermeticAt): три лампы замка по очереди загораются зелёным, створки расходятся вверх и вниз,
// из щели бьёт оранжевый свет «Горна»
export const HERMETIC = { lamps: 0.45, start: 1.7, open: 3 };
export function drawHermetic(g, door, openedAt, time) {
  const { x, y, w, h } = door;
  const age = openedAt == null ? -1 : time - openedAt;
  const open = age < HERMETIC.start ? 0 : Math.min(1, (age - HERMETIC.start) / HERMETIC.open);
  const eased = open * open * (3 - 2 * open);
  const gap = eased * h * 0.42;
  // Проём: за створками — раскалённое ядро
  if (gap > 0) {
    const glow = g.createLinearGradient(x, 0, x + w, 0);
    glow.addColorStop(0, "rgba(255,150,60,.95)");
    glow.addColorStop(1, "rgba(255,90,20,.9)");
    g.fillStyle = glow;
    g.fillRect(x, y + h / 2 - gap, w, gap * 2);
    const spill = g.createRadialGradient(x, y + h / 2, 10, x, y + h / 2, 60 + gap * 2.2);
    spill.addColorStop(0, "rgba(255,170,80," + (0.55 * eased).toFixed(3) + ")");
    spill.addColorStop(1, "rgba(255,120,40,0)");
    g.fillStyle = spill;
    g.beginPath();
    g.arc(x, y + h / 2, 60 + gap * 2.2, Math.PI / 2, Math.PI * 1.5);
    g.fill();
  }
  // Створки уходят в стену — рисуем только то, что внутри проёма
  g.save();
  g.beginPath();
  g.rect(x - 4, y, w + 8, h);
  g.clip();
  for (const side of [-1, 1]) {
    const top = side < 0 ? y - gap : y + h / 2 + gap;
    toonBox(g, x, top, w, h / 2, 4, "#6a7079", 3);
    hazardStripes(g, x + 6, side < 0 ? top + h / 2 - 16 : top + 6, w - 12, 10, 10);
    g.strokeStyle = "rgba(0,0,0,.35)";
    g.lineWidth = 2;
    for (let index = 1; index < 4; index += 1) {
      g.beginPath();
      g.moveTo(x + 8, top + h / 8 * index);
      g.lineTo(x + w - 8, top + h / 8 * index);
      g.stroke();
    }
    g.fillStyle = "rgba(255,255,255,.12)";
    g.fillRect(x + 8, top + 8, w - 16, 5);
  }
  g.restore();
  // Рама проёма
  g.strokeStyle = "#2c2f34";
  g.lineWidth = 8;
  g.strokeRect(x - 2, y - 2, w + 4, h + 4);
  // Замок для перфокарты на стене слева: щель и три лампы
  const lockX = x - 26;
  const lockY = y + h / 2 - 70;
  toonBox(g, lockX - 14, lockY, 28, 140, 4, "#4a4d52", 2.5);
  g.fillStyle = "#1c1e22";
  g.fillRect(lockX - 8, lockY + 10, 16, 4);
  for (let index = 0; index < 3; index += 1) {
    const lit = age >= HERMETIC.lamps * (index + 1) - 0.15;
    const ly = lockY + 40 + index * 32;
    if (lit) {
      g.fillStyle = "rgba(120,255,150,.3)";
      g.beginPath();
      g.arc(lockX, ly, 13, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = lit ? "#6fe08a" : "#e0453a";
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(lockX, ly, 7, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}

// Ворота: толстая стальная створка с «зеброй» по краю и красной лампой.
export function drawGate(g, obstacle) {
  const { x, y, w, h } = obstacle;
  g.fillStyle = "rgba(0,0,0,.32)";
  g.fillRect(x + 5, y + 8, w, h);
  toonBox(g, x, y, w, h, 3, "#5d636b");
  const horizontal = w >= h;
  const band = 8;
  if (horizontal) {
    hazardStripes(g, x + 3, y + 3, w - 6, band, 9);
    hazardStripes(g, x + 3, y + h - band - 3, w - 6, band, 9);
  } else {
    hazardStripes(g, x + 3, y + 3, band, h - 6, 9);
    hazardStripes(g, x + w - band - 3, y + 3, band, h - 6, 9);
  }
  // Шов посередине и лампа
  g.strokeStyle = "rgba(0,0,0,.45)";
  g.lineWidth = 2;
  g.beginPath();
  if (horizontal) {
    g.moveTo(x + w / 2, y + 2);
    g.lineTo(x + w / 2, y + h - 2);
  } else {
    g.moveTo(x + 2, y + h / 2);
    g.lineTo(x + w - 2, y + h / 2);
  }
  g.stroke();
  g.fillStyle = "#ff4a3a";
  g.beginPath();
  g.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  g.fill();
}

// Ключ-перфокарта вместо знамени (кража на заводе): карточка с дырочками, светится.
export function drawKeyCard(g, x, y, scale = 1, glow = 0) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.rotate(-0.15);
  g.fillStyle = "rgba(255,220,120," + (0.25 + 0.2 * Math.sin(glow * 4)) + ")";
  g.beginPath();
  g.arc(0, 0, 22, 0, Math.PI * 2);
  g.fill();
  toonBox(g, -14, -10, 28, 20, 3, "#f2e3b8", 2.5);
  g.fillStyle = "#c8452e";
  g.fillRect(-14, -10, 7, 20);
  g.fillStyle = "#3a3330";
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      if ((row * 5 + col * 3) % 4 === 0) continue;
      g.fillRect(-4 + col * 4.5, -6 + row * 5, 2.2, 3);
    }
  }
  g.restore();
}

// Заводоуправление (здание, которое защищаем): кирпич, часы на фасаде, антенна на крыше.
export function drawOffice(g, actor) {
  const w = actor.width;
  const h = actor.height;
  const x = actor.x - w / 2;
  const y = actor.y - h / 2;
  g.fillStyle = "rgba(0,0,0,.35)";
  g.fillRect(x + 8, y + 12, w, h);
  toonBox(g, x, y, w, h, 4, "#9a5a44");
  g.fillStyle = "#b5a58a";
  g.fillRect(x + 7, y + 7, w - 14, h - 14);
  g.strokeStyle = "rgba(0,0,0,.18)";
  g.lineWidth = 1.5;
  g.beginPath();
  for (let oy = y + 16; oy < y + h - 8; oy += 10) {
    g.moveTo(x + 8, oy);
    g.lineTo(x + w - 8, oy);
  }
  g.stroke();
  // Окна кабинетов. Пока Кронверк качает планы (K1, game.holdProgress), свет загорается по этажам: сначала нижний ряд
  // слева направо, потом верхний; только что зажжённое окно вспыхивает белым
  const columns = [];
  for (let ox = x + 16; ox < x + w - 22; ox += 26) columns.push(ox);
  const count = columns.length * 2;
  const lit = (game.holdProgress || 0) * count;
  [y + h - 26, y + 14].forEach((wy, row) => columns.forEach((ox, column) => {
    const index = row * columns.length + column;
    const level = Math.max(0, Math.min(1, lit - index));
    const fill = level >= 1 ? "#ffd77a" : level > 0.85 ? "#fff6d8" : level > 0 ? "#8a7a52" : "#3c4650";
    toonBox(g, ox, wy, 14, 10, 2, fill, 2);
  }));
  // Часы и антенна
  g.fillStyle = "#f4efe2";
  g.beginPath();
  g.arc(x + w / 2, y + h / 2, 12, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 2.5;
  g.stroke();
  g.beginPath();
  g.moveTo(x + w / 2, y + h / 2);
  g.lineTo(x + w / 2, y + h / 2 - 8);
  g.moveTo(x + w / 2, y + h / 2);
  g.lineTo(x + w / 2 + 6, y + h / 2 + 2);
  g.stroke();
  g.strokeStyle = "#4b4f55";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x + w - 18, y + 12);
  g.lineTo(x + w - 6, y - 14);
  g.stroke();
  g.fillStyle = "#ff4a3a";
  g.beginPath();
  g.arc(x + w - 6, y - 14, 3.5, 0, Math.PI * 2);
  g.fill();
}

// «Горн» — ядро завода: стальное кольцо с заклёпками, раскалённое ядро и шесть заслонок-лепестков (диафрагма).
// Закрыты (actor.domed) — лепестки сходятся к центру; открыты — уходят к ободу и видно ядро.
// Сверху — башня с четырьмя соплами, смотрит на цель. Фаза 3 — ядро добела, по кольцу трещины.
export function drawGorn(g, actor, time) {
  const r = actor.radius;
  const state = actor.bossState || {};
  const phase = state.phase || 1;
  const flashing = actor.hitFlash > 0;
  // Плавное движение заслонок (у каждого клиента своё)
  const last = actor.shutterAt ?? time;
  const target = actor.domed ? 0 : 1;
  const step = Math.min(0.1, Math.max(0, time - last)) * 2.2;
  actor.shutterK = actor.shutterK === undefined ? target : actor.shutterK < target
    ? Math.min(target, actor.shutterK + step) : Math.max(target, actor.shutterK - step);
  actor.shutterAt = time;
  const open = actor.shutterK;
  const pulse = 0.5 + Math.sin(time * (phase === 3 ? 9 : 5)) * 0.5;
  const x = actor.x;
  const y = actor.y;
  const polygon = (radius, sides, turn = 0) => {
    g.beginPath();
    for (let index = 0; index < sides; index += 1) {
      const angle = turn + index * Math.PI * 2 / sides;
      if (index) g.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
      else g.moveTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    g.closePath();
  };
  // Тень и жар на полу
  g.save();
  const heat = g.createRadialGradient(x, y, r * 0.8, x, y, r * 2.1);
  heat.addColorStop(0, "rgba(255,120,40," + (0.18 + open * 0.2 + (phase === 3 ? 0.15 : 0)) + ")");
  heat.addColorStop(1, "rgba(255,120,40,0)");
  g.fillStyle = heat;
  g.beginPath();
  g.arc(x, y, r * 2.1, 0, Math.PI * 2);
  g.fill();
  g.translate(8, 12);
  polygon(r * 1.16, 12, Math.PI / 12);
  g.fillStyle = "rgba(0,0,0,.34)";
  g.fill();
  g.restore();
  // Стальное основание с заклёпками и «зеброй»
  polygon(r * 1.16, 12, Math.PI / 12);
  g.fillStyle = flashing ? "#ffffff" : "#5d6168";
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  g.save();
  g.lineWidth = 7;
  g.setLineDash([14, 12]);
  g.strokeStyle = "rgba(240,196,40,.9)";
  g.beginPath();
  g.arc(x, y, r * 1.02, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  for (let index = 0; index < 12; index += 1) {
    const angle = index * Math.PI / 6;
    g.fillStyle = "#9aa0a8";
    g.beginPath();
    g.arc(x + Math.cos(angle) * r * 0.9, y + Math.sin(angle) * r * 0.9, 3.2, 0, Math.PI * 2);
    g.fill();
  }
  // Ядро
  const core = g.createRadialGradient(x, y, 2, x, y, r * 0.78);
  core.addColorStop(0, phase === 3 ? "#ffffff" : "#fff1b0");
  core.addColorStop(0.45, phase === 3 ? "#ffd36b" : "#ffa640");
  core.addColorStop(1, phase === 3 ? "#ff3b1f" : "#c4401a");
  g.fillStyle = flashing ? "#ffffff" : core;
  g.beginPath();
  g.arc(x, y, r * 0.78, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  // Заслонки: шесть лепестков от внутреннего края inner до обода
  const inner = r * (0.05 + open * 0.62);
  for (let index = 0; index < 6; index += 1) {
    const from = index * Math.PI / 3 + 0.03 + open * 0.25;
    const to = from + Math.PI / 3 - 0.06;
    g.beginPath();
    g.arc(x, y, r * 0.8, from, to);
    g.arc(x, y, inner, to, from, true);
    g.closePath();
    g.fillStyle = flashing ? "#ffffff" : index % 2 ? "#7b8089" : "#6c7179";
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
  // Щель между лепестками светится, пока закрыто (жар просачивается)
  if (open < 0.2) {
    g.fillStyle = "rgba(255,170,60," + (0.5 + pulse * 0.4) + ")";
    g.beginPath();
    g.arc(x, y, r * 0.08, 0, Math.PI * 2);
    g.fill();
  }
  // Трещины в третьей фазе
  if (phase === 3) {
    g.save();
    g.strokeStyle = "rgba(255," + Math.round(140 + pulse * 80) + ",60,.95)";
    g.lineWidth = 3;
    g.lineCap = "round";
    for (let index = 0; index < 5; index += 1) {
      const angle = index * 1.37 + 0.4;
      g.beginPath();
      g.moveTo(x + Math.cos(angle) * r * 0.84, y + Math.sin(angle) * r * 0.84);
      g.lineTo(x + Math.cos(angle + 0.12) * r * 1.0, y + Math.sin(angle + 0.12) * r * 1.0);
      g.lineTo(x + Math.cos(angle + 0.04) * r * 1.12, y + Math.sin(angle + 0.04) * r * 1.12);
      g.stroke();
    }
    g.restore();
  }
  // Заряд кольца шлака: красно-оранжевый обод мигает
  if (state.mode === "ringCharge" || state.mode === "ring") {
    g.save();
    g.globalAlpha = 0.35 + Math.sin(time * 30) * 0.25;
    g.strokeStyle = "#ff6a1f";
    g.lineWidth = 12;
    g.beginPath();
    g.arc(x, y, r * 1.25, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }
  // Башня с четырьмя соплами
  g.save();
  g.translate(x, y);
  g.rotate(Math.atan2(actor.aimY, actor.aimX));
  const recoil = (actor.recoil || 0) * 6;
  for (const offset of [-17, -6, 5, 16]) {
    toonBox(g, 14 - recoil, offset - 3.5, r * 0.62, 7, 2, flashing ? "#ffffff" : "#3c4047", 2.5);
  }
  toonBox(g, r * 0.62 - recoil, -21, 9, 42, 3, "#2a2d33", 2.5);
  g.beginPath();
  g.arc(0, 0, r * 0.3, 0, Math.PI * 2);
  g.fillStyle = flashing ? "#ffffff" : "#4b4f57";
  g.fill();
  g.lineWidth = 3.5;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  g.beginPath();
  g.arc(0, 0, r * 0.13, 0, Math.PI * 2);
  g.fillStyle = phase === 3 ? "#ff5a2a" : open > 0.5 ? "#ffb347" : "#2a2d33";
  g.fill();
  g.restore();
}

// Капля шлака из кольца «Горна»: раскалённая, с тёмной коркой и огненным следом.
export function drawSlagBlob(g, bullet, time) {
  const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
  g.save();
  g.lineCap = "round";
  g.strokeStyle = "rgba(255,120,40,.45)";
  g.lineWidth = bullet.radius * 1.5;
  g.beginPath();
  g.moveTo(bullet.x - bullet.vx / speed * bullet.radius * 2.6, bullet.y - bullet.vy / speed * bullet.radius * 2.6);
  g.lineTo(bullet.x, bullet.y);
  g.stroke();
  // Жар вокруг капли — два полупрозрачных круга вместо shadowBlur (тот — отдельный проход видеокарты на каждую каплю)
  g.fillStyle = "#ff7a2e";
  for (const [grow, alpha] of [[10, 0.16], [5, 0.28]]) {
    g.globalAlpha = alpha;
    g.beginPath();
    g.arc(bullet.x, bullet.y, bullet.radius + grow, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.beginPath();
  g.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
  g.fillStyle = "#5a2a18";
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  g.beginPath();
  g.arc(bullet.x - 2, bullet.y - 2, bullet.radius * 0.62, 0, Math.PI * 2);
  g.fillStyle = Math.sin(time * 20 + bullet.x * 0.05) > 0 ? "#ffb347" : "#ff7a2e";
  g.fill();
  g.restore();
}

// --- Финал «Завода»: стена с измельчителем (туннель) ---
// Стена закрывает всё выше line; по её нижнему краю — ряд барабанов с зубьями. angle — поворот барабанов
// (соседние крутятся навстречу), spin — крутятся ли (искры летят только от крутящихся).
// Плиты, зебра и барабан рисуются один раз в маленькие холсты, потом только копируются: путей с обводкой
// каждый кадр было много, и у стены игра тормозила.
const GRINDER_STEP = 74;
const GRINDER_PLATE = 120;
let grinderParts = null;
function grinderCanvas(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w * 2;
  canvas.height = h * 2;
  const g = canvas.getContext("2d");
  g.scale(2, 2);
  draw(g);
  return canvas;
}
function buildGrinderParts(g) {
  const plate = grinderCanvas(240, GRINDER_PLATE, (p) => {
    p.fillStyle = "#3d4149";
    p.fillRect(0, 0, 240, GRINDER_PLATE);
    p.fillStyle = "rgba(0,0,0,.45)";
    p.fillRect(0, 0, 240, 3);
    p.fillStyle = "#666b75";
    for (let x = 26; x < 240; x += 60) p.fillRect(x, 60, 7, 7);
  });
  const stripes = grinderCanvas(36, 26, (p) => hazardStripes(p, 0, 0, 36, 26));
  const drum = grinderCanvas(90, 90, (p) => {
    p.translate(45, 45);
    p.beginPath();
    for (let tooth = 0; tooth < 10; tooth += 1) {
      const a = (tooth / 10) * Math.PI * 2;
      p.lineTo(Math.cos(a) * 40, Math.sin(a) * 40);
      p.lineTo(Math.cos(a + 0.31) * 31, Math.sin(a + 0.31) * 31);
    }
    p.closePath();
    p.fillStyle = "#8b9099";
    p.fill();
    p.lineWidth = 3;
    p.strokeStyle = TOON_OUTLINE;
    p.stroke();
    p.beginPath();
    p.arc(0, 0, 12, 0, Math.PI * 2);
    p.fillStyle = "#2b2e34";
    p.fill();
    p.stroke();
  });
  return {
    plate: g.createPattern(plate, "repeat"),
    stripes: g.createPattern(stripes, "repeat-x"),
    drum
  };
}

export function drawGrinderWall(g, line, view, angle, spin) {
  const top = view.y - 40;
  if (line < top) return;
  if (!grinderParts) grinderParts = buildGrinderParts(g);
  const left = view.x - 40;
  const right = view.x + view.width + 40;
  g.save();
  g.fillStyle = "rgba(0,0,0,.4)";
  g.fillRect(left, line, right - left, 40);
  // Плиты едут вместе со стеной; узор холстов — вдвое крупнее, поэтому масштаб 0.5
  const scaleDown = new DOMMatrix().translateSelf(0, line - 30).scaleSelf(0.5, 0.5);
  grinderParts.plate.setTransform(scaleDown);
  g.fillStyle = grinderParts.plate;
  g.fillRect(left, top, right - left, line - 30 - top);
  grinderParts.stripes.setTransform(new DOMMatrix().translateSelf(0, line - 58).scaleSelf(0.5, 0.5));
  g.fillStyle = grinderParts.stripes;
  g.fillRect(left, line - 58, right - left, 26);
  // Барабаны измельчителя
  for (let x = Math.floor(left / GRINDER_STEP) * GRINDER_STEP; x < right + GRINDER_STEP; x += GRINDER_STEP) {
    const turn = (Math.floor(x / GRINDER_STEP) % 2 ? -1 : 1) * angle;
    g.save();
    g.translate(x + GRINDER_STEP / 2, line - 12);
    g.rotate(turn);
    g.drawImage(grinderParts.drum, -45, -45, 90, 90);
    g.restore();
  }
  // Искры из-под крутящихся барабанов
  if (spin > 0) {
    for (let index = 0; index < 14; index += 1) {
      const seed = Math.sin(index * 91.7 + Math.floor(angle * 3) * 13.1) * 43758.5453;
      const k = seed - Math.floor(seed);
      g.fillStyle = k > 0.5 ? "#ffd15f" : "#ff8a3d";
      g.fillRect(left + k * (right - left), line + 20 + ((k * 7) % 1) * 26, 4, 4);
    }
  }
  g.restore();
}

// --- Финал «Завода»: провал пола под отрядом ---
// Плиты под каждым танком отряда уходят вниз: растущая тёмная яма с рваным краем и падающие обломки.
export function drawFloorDrop(g, drop) {
  const t = drop.t;
  const grow = Math.min(1, t / 0.35);
  g.save();
  for (const [x, y] of drop.holes) {
    const r = 82 * grow;
    if (r <= 1) continue;
    g.beginPath();
    for (let index = 0; index < 16; index += 1) {
      const a = (index / 16) * Math.PI * 2;
      const jag = r * (0.86 + 0.14 * Math.abs(Math.sin(index * 2.7 + x)));
      g.lineTo(x + Math.cos(a) * jag, y + Math.sin(a) * jag);
    }
    g.closePath();
    const pit = g.createRadialGradient(x, y, 0, x, y, r);
    pit.addColorStop(0, "#000000");
    pit.addColorStop(0.75, "#07080b");
    pit.addColorStop(1, "#24272d");
    g.fillStyle = pit;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
    // Обломки плит: крутятся, мельчают и тают
    const fall = Math.min(1, t / 1.2);
    for (let index = 0; index < 7; index += 1) {
      const a = index * 0.9 + x * 0.01;
      const d = r * (0.25 + (index % 3) * 0.2) * (1 - fall * 0.5);
      const size = 26 * (1 - fall);
      if (size <= 1) continue;
      g.save();
      g.globalAlpha = 1 - fall;
      g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      g.rotate(a + t * 4);
      g.fillStyle = "#7d828c";
      g.fillRect(-size / 2, -size / 2, size, size);
      g.restore();
    }
  }
  g.restore();
}

// Насколько танк упал в провал (0 — стоит, 1 — исчез); null — не над ямой
export function floorFall(drop, x, y) {
  if (!drop) return null;
  if (!drop.holes.some(([hx, hy]) => Math.hypot(hx - x, hy - y) < 70)) return null;
  return Math.max(0, Math.min(1, (drop.t - 0.25) / 1.2));
}

// --- Финал «Завода»: лава по краям туннеля ---
// Рисуем только видимую часть полосы: тёмная корка, пульсирующие светлые пятна, у края туннеля — каменный бортик.
// obstacle.inner — x края, обращённого к туннелю.
function lavaHash(n) {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}
export function drawLava(g, obstacle, view, time) {
  const x0 = Math.max(obstacle.x, view.x - 20);
  const x1 = Math.min(obstacle.x + obstacle.w, view.x + view.width + 20);
  const y0 = Math.max(obstacle.y, view.y - 20);
  const y1 = Math.min(obstacle.y + obstacle.h, view.y + view.height + 20);
  if (x1 <= x0 || y1 <= y0) return;
  g.save();
  g.beginPath();
  g.rect(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
  g.clip();
  g.fillStyle = "#a82a0c";
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  // Пятна: сетка 90 ед., у каждой клетки своё пятно, медленно дышит и ползёт вниз
  const cell = 90;
  const drift = (time * 14) % cell;
  for (let cx = Math.floor(x0 / cell) - 1; cx * cell < x1 + cell; cx += 1) {
    for (let cy = Math.floor((y0 - drift) / cell) - 1; cy * cell + drift < y1 + cell; cy += 1) {
      const seed = lavaHash(cx * 7919 + cy * 104729);
      const x = cx * cell + seed * cell;
      const y = cy * cell + drift + lavaHash(seed * 999) * cell;
      const pulse = 0.65 + 0.35 * Math.sin(time * 2 + seed * 20);
      const r = (16 + seed * 24) * pulse;
      g.fillStyle = seed > 0.55 ? "#ff7a1f" : "#e0501a";
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      if (seed > 0.7) {
        g.fillStyle = "#ffd15f";
        g.beginPath();
        g.arc(x, y, r * 0.4, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.restore();
  // Бортик у края туннеля и жар над ним
  const inner = obstacle.inner ?? obstacle.x + obstacle.w;
  const outward = inner === obstacle.x ? 1 : -1; // в какую сторону от бортика лава
  const heat = g.createLinearGradient(inner, 0, inner - outward * 60, 0);
  heat.addColorStop(0, "rgba(255,120,40,.35)");
  heat.addColorStop(1, "rgba(255,120,40,0)");
  g.fillStyle = heat;
  g.fillRect(Math.min(inner, inner - outward * 60), y0, 60, y1 - y0);
  g.fillStyle = "#3a3330";
  g.fillRect(inner - (outward > 0 ? 0 : 14), y0, 14, y1 - y0);
  g.fillStyle = TOON_OUTLINE;
  g.fillRect(inner - (outward > 0 ? -12 : 2), y0, 3, y1 - y0);
}

// --- Финал «Завода»: консоль ядра «Горна» ---
// Пульт на ножках: экран с красным «глазом» «Горна», мигающие кнопки; трещины на экране — по урону.
export function drawConsole(g, actor, time) {
  const w = actor.width;
  const h = actor.height;
  const x = actor.x - w / 2;
  const y = actor.y - h / 2;
  const damage = 1 - actor.health / actor.maxHealth;
  g.save();
  g.fillStyle = "rgba(0,0,0,.35)";
  g.fillRect(x + 6, y + 10, w, h);
  toonBox(g, x, y, w, h, 8, actor.hitFlash > 0 ? "#ffffff" : "#4a4f59", 4);
  // Экран
  const sx = x + 12;
  const sy = y + 10;
  const sw = w - 24;
  const sh = h * 0.55;
  toonBox(g, sx, sy, sw, sh, 5, "#120608", 3);
  const pulse = 0.6 + 0.4 * Math.sin(time * 5);
  const eye = g.createRadialGradient(actor.x, sy + sh / 2, 2, actor.x, sy + sh / 2, sh * 0.6);
  eye.addColorStop(0, "rgba(255,230,200," + pulse + ")");
  eye.addColorStop(0.35, "rgba(255,70,50," + pulse + ")");
  eye.addColorStop(1, "rgba(255,70,50,0)");
  g.fillStyle = eye;
  g.fillRect(sx, sy, sw, sh);
  // Трещины по урону
  if (damage > 0.3) {
    g.strokeStyle = "rgba(230,240,255,.8)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(sx + sw * 0.2, sy + 4);
    g.lineTo(sx + sw * 0.4, sy + sh * 0.5);
    g.lineTo(sx + sw * 0.3, sy + sh - 3);
    if (damage > 0.65) {
      g.moveTo(sx + sw * 0.4, sy + sh * 0.5);
      g.lineTo(sx + sw * 0.8, sy + sh * 0.35);
    }
    g.stroke();
  }
  // Кнопки
  const colors = ["#ff5a4f", "#ffd15f", "#6ee59f", "#59baff"];
  for (let index = 0; index < 4; index += 1) {
    const on = Math.floor(time * 3 + index * 1.7) % 3 !== 0;
    g.beginPath();
    g.arc(x + 20 + index * ((w - 40) / 3), y + h - 14, 5, 0, Math.PI * 2);
    g.fillStyle = on ? colors[index] : "#2b2e34";
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
  g.restore();
}

// --- Финал «Завода»: лазеры «Горна» сверху по меткам ---
// Метка: красный пунктирный круг, заполняется к удару; удар — яркий столб света и кольцо.
export function drawGornLasers(g, lasers, time, warnTime = 1.1) {
  g.save();
  for (const laser of lasers) {
    const { x, y, r } = laser;
    if (laser.warn > 0) {
      const progress = 1 - laser.warn / warnTime;
      g.globalAlpha = 0.85;
      g.strokeStyle = "#ff3b30";
      g.lineWidth = 3;
      g.setLineDash([10, 8]);
      g.lineDashOffset = -time * 40;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 0.25 + progress * 0.25;
      g.fillStyle = "#ff3b30";
      g.beginPath();
      g.arc(x, y, r * progress, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 0.9;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - 14, y);
      g.lineTo(x + 14, y);
      g.moveTo(x, y - 14);
      g.lineTo(x, y + 14);
      g.stroke();
    } else {
      const fade = Math.max(0, laser.life / 0.35);
      const beam = g.createRadialGradient(x, y, 0, x, y, r * 1.2);
      beam.addColorStop(0, "rgba(255,255,255," + fade + ")");
      beam.addColorStop(0.4, "rgba(255,90,70," + fade * 0.9 + ")");
      beam.addColorStop(1, "rgba(255,90,70,0)");
      g.globalAlpha = 1;
      g.fillStyle = beam;
      g.beginPath();
      g.arc(x, y, r * 1.2, 0, Math.PI * 2);
      g.fill();
      // Столб света «сверху»: узкая полоса вверх от точки удара
      g.globalAlpha = fade * 0.8;
      g.fillStyle = "#ffd7cf";
      g.fillRect(x - 10, y - 900, 20, 900);
    }
  }
  g.restore();
}

// --- Финал «Завода»: поршни (вид сбоку) ---
// Шток из потолка и тяжёлая головка с «зеброй»; перед ударом мигает красная лампа, под поршнем на полу — метка.
// state(piston, index) → { extend, warn, active } (js/pistons.js), headBottom(piston, extend) — низ головки.
export function drawPistons(g, pistons, view, state, headBottom, head) {
  pistons.forEach((piston, index) => {
    if (piston.x > view.x + view.width + 40 || piston.x + piston.w < view.x - 40) return;
    const { extend, warn, active } = state(piston, index);
    const bottom = headBottom(piston, extend);
    const cx = piston.x + piston.w / 2;
    g.save();
    // Метка на полу, пока поршень бьёт
    if (active) {
      g.globalAlpha = 0.35;
      g.fillStyle = "#ff3b30";
      g.fillRect(piston.x, piston.bottom - 8, piston.w, 8);
      g.globalAlpha = 1;
    }
    // Шток
    toonBox(g, cx - 13, piston.top - 4, 26, bottom - head - piston.top + 8, 4, "#8b9099", 3);
    // Головка
    toonBox(g, piston.x, bottom - head, piston.w, head, 6, "#4b4f57", 4);
    hazardStripes(g, piston.x + 6, bottom - 18, piston.w - 12, 12, 12);
    // Лампа
    g.beginPath();
    g.arc(cx, bottom - head + 16, 8, 0, Math.PI * 2);
    g.fillStyle = warn ? "#ff3b30" : "#5a1d1a";
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
    g.restore();
  });
}

// --- Финал «Завода»: стены комнаты сдвигаются (после второй консоли) ---
// k — 0…1; стены едут от краёв комнаты к середине и оставляют четверть ширины.
export function drawClosingWalls(g, room, k) {
  const width = room.x2 - room.x1;
  const slab = width * 0.375 * k;
  if (slab <= 1) return;
  const height = room.y2 - room.y1;
  g.save();
  for (const [x, edge] of [[room.x1, room.x1 + slab], [room.x2 - slab, room.x2 - slab]]) {
    toonBox(g, x, room.y1, slab, height, 0, "#3d4149", 4);
    hazardStripes(g, edge - (x === room.x1 ? 24 : 0), room.y1, 24, height, 18);
  }
  g.restore();
}

// Псевдослучайное 0…1 по числу (искры сварки — одинаковые в каждом кадре одной доли секунды)
function hashNoise(n) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function labelText(g, text, x, y, size, color) {
  g.save();
  g.font = "900 " + size + "px system-ui, sans-serif";
  g.textAlign = "center";
  g.lineJoin = "round";
  g.lineWidth = 4;
  g.strokeStyle = TOON_OUTLINE;
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.restore();
}

// --- Финал «Завода»: цех сборки вдали, за стеклом (только картинка) ---
// map.backdrop: [{ x1, x2, y1, y2, lines, seed }] — стекло в задней стене (координаты мира), lines — на какой высоте
// мира видны две линии сборки (дальняя, ближняя). За ним — большой цех: по двум
// линиям едут корпуса вражеских танков (как у врагов в бою), манипуляторы ставят на них башни, сварка искрит.
// Цех далеко: всё вдвое мельче (FAR_SCALE), сдвигается медленнее камеры (FAR_PARALLAX) и рисуется в маленький
// холст, который растягивается со сглаживанием, — выходит чуть размыто. Поверх — синеватое стекло с бликами и рама.
// Всё — по часам, у всех одинаково.
const FAR_SCALE = 0.6;
const FAR_PARALLAX = 0.3;
const FAR_RES = 0.42;
const FAR_SPACING = 230;
const FAR_STATION = 620;
const FAR_ENEMY = { color: "#e65362", light: "#ffa3ab", dark: "#b33443" }; // как у врагов (PALETTE[1])
let farCanvas = null;

function farTint(color, light) {
  const value = parseInt(color.slice(1), 16);
  const mix = (channel) => Math.round(channel * light + 70 * (1 - light));
  return "rgb(" + mix(value >> 16) + "," + mix((value >> 8) & 255) + "," + mix(value & 255) + ")";
}

// Вражеский танк сбоку — те же очертания, что в бою (render.js, drawSideTank): гусеница с катками, корпус, башня
function farHull(g, x, y, dir, light) {
  g.save();
  g.translate(x, y - 20);
  g.scale(dir, 1);
  toonBox(g, -25, 5, 50, 15, 7, farTint("#2e3342", light), 3);
  for (const wheel of [-16, -5.5, 5, 15.5]) {
    g.beginPath();
    g.arc(wheel, 12.5, 4.6, 0, Math.PI * 2);
    g.fillStyle = farTint("#5d667c", light);
    g.fill();
  }
  g.beginPath();
  g.moveTo(-22, 6);
  g.lineTo(-19, -7);
  g.lineTo(15, -7);
  g.lineTo(23, 0);
  g.lineTo(22, 6);
  g.closePath();
  g.fillStyle = farTint(FAR_ENEMY.color, light);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  g.fillStyle = farTint(FAR_ENEMY.light, light);
  g.fillRect(-17, -5, 29, 4);
  g.fillStyle = farTint(FAR_ENEMY.dark, light);
  g.fillRect(-20, 2, 40, 3);
  g.restore();
}

// Башня со стволом (её держит клешня или она уже стоит на корпусе): центр — x, y
function farTurret(g, x, y, dir, light) {
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  toonBox(g, 4, -3, 28, 6, 2.5, farTint(FAR_ENEMY.color, light), 2.5);
  g.beginPath();
  g.arc(0, 0, 11, 0, Math.PI * 2);
  g.fillStyle = farTint(FAR_ENEMY.color, light);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  g.beginPath();
  g.arc(-3 * dir, -3, 4, 0, Math.PI * 2);
  g.fillStyle = farTint(FAR_ENEMY.light, light);
  g.fill();
  g.restore();
}

// Манипулятор: станина на полу за линией, плечо, локоть, клешня. k = 1 — клешня опущена к корпусу на линии,
// k = 0 — поднята к стопке башен позади станции
function farArm(g, station, lineY, k, light, holding, dir) {
  const base = { x: station - 70 * dir, y: lineY + 34 };
  const tip = { x: station + (1 - k) * -150 * dir, y: lineY - 50 - (1 - k) * 90 };
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const reach = Math.min(Math.hypot(dx, dy), 238);
  const angle = Math.atan2(dy, dx);
  const bend = Math.acos(Math.min(1, reach / 240)) * dir;
  const elbow = { x: base.x + Math.cos(angle - bend) * 120, y: base.y + Math.sin(angle - bend) * 120 };
  toonBox(g, base.x - 26, base.y - 6, 52, 30, 6, farTint("#4b4f57", light), 2.5);
  g.lineCap = "round";
  for (const [from, to, width] of [[base, elbow, 16], [elbow, tip, 12]]) {
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = width + 5;
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(to.x, to.y);
    g.stroke();
    g.strokeStyle = farTint("#d0a830", light);
    g.lineWidth = width;
    g.stroke();
  }
  for (const joint of [base, elbow]) {
    g.beginPath();
    g.arc(joint.x, joint.y, 9, 0, Math.PI * 2);
    g.fillStyle = farTint("#33373f", light);
    g.fill();
  }
  // Клешня
  toonBox(g, tip.x - 14, tip.y - 4, 28, 9, 3, farTint("#8b9099", light), 2);
  if (holding) farTurret(g, tip.x, tip.y + 16, dir, light);
}

function farLine(g, lineY, index, from, to, seed, time) {
  const light = index ? 0.62 : 0.85; // дальняя линия темнее
  const dir = index % 2 ? -1 : 1;
  const speed = 46 + index * 10;
  const phase = index * 170 + (seed * 53) % FAR_STATION;
  // Опоры и лента
  g.fillStyle = farTint("#33373f", light);
  for (let x = Math.floor(from / 260) * 260 + (seed * 37) % 260; x < to + 260; x += 260) g.fillRect(x - 6, lineY + 16, 12, 140);
  toonBox(g, from - 40, lineY, to - from + 80, 16, 5, farTint("#3c4048", light), 2.5);
  const roll = ((time * speed * dir) % 36 + 36) % 36;
  g.fillStyle = farTint("#80868f", light);
  for (let x = Math.floor(from / 36) * 36 - 36 + roll; x < to + 36; x += 36) g.fillRect(x, lineY + 4, 10, 3);
  const shift = time * speed * dir;
  const stationOf = (x) => Math.round((x - phase) / FAR_STATION) * FAR_STATION + phase;
  // Станции: стол со стопкой башен и манипулятор
  const first = Math.floor((from - 400 - phase) / FAR_STATION) * FAR_STATION + phase;
  for (let station = first; station < to + 400; station += FAR_STATION) {
    toonBox(g, station - 150 * dir - 30, lineY - 64, 60, 80, 4, farTint("#4b4f57", light), 2.5);
    for (let n = 0; n < 3; n += 1) farTurret(g, station - 150 * dir, lineY - 76 - n * 20, dir, light * 0.9);
  }
  // Корпуса едут по кругу; проехал станцию — уже с башней (у стыка участков её скрывает колонна)
  for (let x0 = Math.floor((from - 80 - shift) / FAR_SPACING) * FAR_SPACING; x0 + shift < to + 80; x0 += FAR_SPACING) {
    const x = x0 + shift;
    farHull(g, x, lineY, dir, light);
    if ((x - stationOf(x)) * dir > 4) farTurret(g, x, lineY - 29, dir, light);
  }
  for (let station = first; station < to + 400; station += FAR_STATION) {
    // Ближний к станции корпус: подъезжает — рука несёт башню вниз; проехал — рука пустая уходит за новой
    const rel = ((station - shift) % FAR_SPACING + FAR_SPACING) % FAR_SPACING;
    const near = Math.min(rel, FAR_SPACING - rel);
    const k = Math.max(0, 1 - near / 90);
    const holding = dir > 0 ? rel <= FAR_SPACING / 2 : rel >= FAR_SPACING / 2;
    farArm(g, station, lineY, k, light, holding, dir);
    if (k > 0.85) {
      g.fillStyle = "rgba(255,206,110,.9)";
      for (let spark = 0; spark < 5; spark += 1) {
        const noise = hashNoise(Math.floor(time * 12) * 17 + spark + station);
        g.fillRect(station - 16 + noise * 32, lineY - 30 - noise * 14, 4, 4);
      }
    }
    // Колонна на стыке участков
    toonBox(g, station + FAR_STATION / 2 - 28, lineY - 200, 56, 360, 4, farTint("#2b2f37", light), 2.5);
  }
}

export function drawFarProduction(g, windows, view, time) {
  for (const win of windows) {
    const x1 = Math.max(win.x1, view.x - 20);
    const x2 = Math.min(win.x2, view.x + view.width + 20);
    const y1 = Math.max(win.y1, view.y - 20);
    const y2 = Math.min(win.y2, view.y + view.height + 20);
    if (x2 <= x1 || y2 <= y1) continue;
    const width = Math.ceil((x2 - x1) * FAR_RES);
    const height = Math.ceil((y2 - y1) * FAR_RES);
    if (!farCanvas) farCanvas = document.createElement("canvas");
    if (farCanvas.width < width || farCanvas.height < height) {
      farCanvas.width = Math.max(farCanvas.width, width);
      farCanvas.height = Math.max(farCanvas.height, height);
    }
    const f = farCanvas.getContext("2d");
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.clearRect(0, 0, width, height);
    // Дальний цех в своих координатах: точка (fx, fy) видна в мире на (fx·S + view.x·(1−P), win.y1 + fy·S)
    const scale = FAR_SCALE * FAR_RES;
    const shiftX = view.x * (1 - FAR_PARALLAX);
    f.setTransform(scale, 0, 0, scale, (shiftX - x1) * FAR_RES, (win.y1 - y1) * FAR_RES);
    const from = (x1 - shiftX) / FAR_SCALE;
    const to = (x2 - shiftX) / FAR_SCALE;
    const tall = (win.y2 - win.y1) / FAR_SCALE;
    const top = (y1 - win.y1) / FAR_SCALE;
    const bottom = (y2 - win.y1) / FAR_SCALE;
    // Задняя стена дальнего цеха: тёмная, к полу светлее от ламп
    const wall = f.createLinearGradient(0, 0, 0, tall);
    wall.addColorStop(0, "#151a24");
    wall.addColorStop(0.55, "#232a36");
    wall.addColorStop(1, "#2e2a2a");
    f.fillStyle = wall;
    f.fillRect(from - 10, top - 10, to - from + 20, bottom - top + 20);
    // Колонны с раскосами и лампы с конусами света
    f.strokeStyle = "rgba(150,160,180,.22)";
    f.lineWidth = 8;
    for (let x = Math.floor(from / 700) * 700 + (win.seed || 0) * 90 % 700; x < to + 700; x += 700) {
      f.beginPath();
      f.moveTo(x, 0);
      f.lineTo(x, tall);
      f.moveTo(x + 50, 0);
      f.lineTo(x + 50, tall);
      for (let y = 0; y < tall; y += 140) {
        f.moveTo(x, y);
        f.lineTo(x + 50, y + 140);
      }
      f.stroke();
      const cone = f.createLinearGradient(0, 60, 0, tall * 0.9);
      cone.addColorStop(0, "rgba(255,214,150,.22)");
      cone.addColorStop(1, "rgba(255,214,150,0)");
      f.fillStyle = cone;
      f.beginPath();
      f.moveTo(x + 330, 60);
      f.lineTo(x + 370, 60);
      f.lineTo(x + 560, tall * 0.9);
      f.lineTo(x + 140, tall * 0.9);
      f.closePath();
      f.fill();
      f.fillStyle = "#ffe3a8";
      f.fillRect(x + 326, 52, 48, 10);
    }
    // Две линии сборки: дальняя (выше, темнее) и ближняя
    const lines = (win.lines || [win.y1 + (win.y2 - win.y1) * 0.45, win.y1 + (win.y2 - win.y1) * 0.7]).map((y) => (y - win.y1) / FAR_SCALE);
    for (let index = lines.length - 1; index >= 0; index -= 1) farLine(f, lines[index], index, from, to, win.seed || 0, time);
    // Дымка: дальний цех — в синеватом воздухе
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.fillStyle = "rgba(70,95,130,.28)";
    f.fillRect(0, 0, width, height);
    // Растягиваем маленький холст — мягко, чуть размыто
    g.save();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(farCanvas, 0, 0, width, height, x1, y1, x2 - x1, y2 - y1);
    // Стекло: синеватый отлив и косые блики (движутся вместе со стеной)
    g.fillStyle = "rgba(120,180,230,.10)";
    g.fillRect(x1, y1, x2 - x1, y2 - y1);
    g.beginPath();
    g.rect(x1, y1, x2 - x1, y2 - y1);
    g.clip();
    g.fillStyle = "rgba(220,240,255,.07)";
    for (let x = Math.floor(x1 / 520) * 520; x < x2 + 400; x += 520) {
      g.beginPath();
      g.moveTo(x, win.y1);
      g.lineTo(x + 90, win.y1);
      g.lineTo(x - 260, win.y2);
      g.lineTo(x - 350, win.y2);
      g.closePath();
      g.fill();
    }
    g.restore();
    // Рама: импосты через 400 пикс. и перекладина
    g.save();
    g.fillStyle = "#2a2e36";
    for (let x = Math.ceil(win.x1 / 400) * 400; x < win.x2; x += 400) {
      if (x < x1 - 20 || x > x2 + 20) continue;
      g.fillRect(x - 7, y1, 14, y2 - y1);
    }
    const middle = win.y1 + (win.y2 - win.y1) * 0.42;
    if (middle > y1 && middle < y2) g.fillRect(x1, middle - 5, x2 - x1, 10);
    g.fillStyle = "#3a3f49";
    if (win.y1 >= y1) g.fillRect(x1, win.y1 - 8, x2 - x1, 16);
    g.restore();
  }
}

// --- Подвесные ленты с крюками (js/hooks.js) ---
// Балка с подвесами к потолку, короба на концах, тележки с тросом и крюком. Танк на крюке — трос до крыши и скоба.
// hints — крюки, за которые свой танк может зацепиться прямо сейчас: подсвечены, над ними «⚓».
export function drawRails(g, rails, view, time, actors, hints) {
  const riders = new Map();
  for (const actor of actors) if (actor.alive && actor.rail) riders.set(actor.rail.i + ":" + actor.rail.n, actor);
  rails.forEach((rail, index) => {
    if (rail.x2 + 120 < view.x || rail.x1 - 120 > view.x + view.width) return;
    if (rail.y - 60 > view.y + view.height || rail.y + rail.hang + 40 < view.y) return;
    const from = Math.max(rail.x1 - 60, view.x - 60);
    const to = Math.min(rail.x2 + 60, view.x + view.width + 60);
    g.save();
    // Подвесы к потолку
    g.fillStyle = "#4b4f57";
    for (let x = Math.ceil((rail.x1 - 60) / 360) * 360; x < rail.x2 + 60; x += 360) {
      if (x < from - 20 || x > to + 20) continue;
      g.fillRect(x - 4, 0, 8, rail.y - 14);
    }
    // Балка
    toonBox(g, from, rail.y - 16, to - from, 14, 3, "#7b818c", 3);
    g.fillStyle = "#5a5f69";
    for (let x = Math.ceil(from / 60) * 60; x < to; x += 60) g.fillRect(x - 2, rail.y - 12, 4, 6);
    // Крюки
    const hint = new Set(hints.filter((hook) => hook.i === index).map((hook) => hook.n));
    for (const hook of railHooks(rail, time)) {
      const rider = riders.get(index + ":" + hook.n);
      const x = rider ? rider.x : hook.x;
      if (x < view.x - 80 || x > view.x + view.width + 80) continue;
      // Тележка на балке
      toonBox(g, x - 18, rail.y - 26, 36, 14, 4, "#d0a830", 2);
      g.fillStyle = "#2b2e34";
      g.beginPath();
      g.arc(x - 9, rail.y - 16, 4, 0, Math.PI * 2);
      g.arc(x + 9, rail.y - 16, 4, 0, Math.PI * 2);
      g.fill();
      // Трос
      const bottom = rider ? rider.y - rider.radius - 4 : hangY(rail) - 34;
      g.strokeStyle = "#2b2e34";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, rail.y - 12);
      g.lineTo(x, bottom);
      g.stroke();
      if (rider) {
        // Скоба на крыше танка
        toonBox(g, x - 16, bottom - 6, 32, 9, 3, "#d0a830", 2);
      } else {
        // Крюк
        if (hint.has(hook.n)) {
          g.fillStyle = "rgba(125,255,207,.28)";
          g.beginPath();
          g.arc(x, bottom + 6, 26 + Math.sin(time * 10) * 3, 0, Math.PI * 2);
          g.fill();
        }
        g.strokeStyle = hint.has(hook.n) ? "#7dffcf" : "#c9ced6";
        g.lineWidth = 5;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(x, bottom);
        g.lineTo(x, bottom + 10);
        g.arc(x - 8, bottom + 10, 8, 0, Math.PI, false);
        g.stroke();
        if (hint.has(hook.n)) labelText(g, "⚓", x, bottom - 18, 20, "#7dffcf");
      }
    }
    // Короба на концах — крюки выезжают из них и уезжают в них
    for (const x of [rail.x1 - 95, rail.x2]) {
      if (x + 95 < from || x > to) continue;
      toonBox(g, x, rail.y - 52, 95, 78, 8, "#3d4149", 3);
      hazardStripes(g, x + 6, rail.y + 14, 83, 8, 8);
    }
    g.restore();
  });
}
