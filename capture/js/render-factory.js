// --- РИСОВАНИЕ ЗАВОДА (мир 5): бетон, цеха, трубы, конвейеры, прессы ---
// Подключается из render.js; рисует в тот контекст, который ему передали.
import { TOON_OUTLINE } from "./config.js";
import { BELT_DIRECTIONS, BELT_SPEED } from "./terrain.js";
import { pressPhase } from "./factory.js";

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
  }
}
