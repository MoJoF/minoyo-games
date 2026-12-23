// --- РИСОВАНИЕ «НАКОВАЛЬНИ» (desert-6; логика — js/boss-desert.js) ---
// Сцена 1: открытые ворота форта. Сцена 2 (вид сбоку): шахта кузни — бойки молота, пружинные и раскалённые плиты,
// шлак снизу, люк наверху. Сцена 3 (сверху): крыша, бронеплиты, главный калибр и его луч. Формы — округлые (js/toon.js).
import { TOON_OUTLINE } from "./config.js";
import { BEAM, HAMMER, beamReach, hammerBeat, hammerLift, platesUp, slagTop } from "./boss-desert.js";
import { drawStrip, seeded, strip, toonCircle, toonRect, toonShape } from "./toon.js";

// --- Сцена 1: ворота ---
export function drawFortGate(g, fort, since) {
  const open = Math.min(1, Math.max(0, since / 1.2));
  const w = 74;
  const y = fort.y + fort.radius * 0.62;
  g.save();
  // Свет из ворот на землю
  g.globalAlpha = 0.5 * open;
  const light = g.createLinearGradient(0, y + 30, 0, y + 190);
  light.addColorStop(0, "rgba(255,190,90,.85)");
  light.addColorStop(1, "rgba(255,190,90,0)");
  g.fillStyle = light;
  g.beginPath();
  g.moveTo(fort.x - w * 0.5, y + 30);
  g.quadraticCurveTo(fort.x - w * 0.8, y + 120, fort.x - w * 1.3, y + 190);
  g.lineTo(fort.x + w * 1.3, y + 190);
  g.quadraticCurveTo(fort.x + w * 0.8, y + 120, fort.x + w * 0.5, y + 30);
  g.fill();
  g.globalAlpha = 1;
  toonRect(g, fort.x - w / 2 - 12, y - 14, w + 24, 56, 18, "#6b4d36", 4);
  toonRect(g, fort.x - w / 2, y - 4, w, 46, 14, "#2a1a14", 3);
  g.fillStyle = "rgba(255,150,60," + 0.75 * open + ")";
  g.beginPath();
  g.roundRect(fort.x - w / 2 + 5, y + 1, w - 10, 38, 11);
  g.fill();
  for (const side of [-1, 1]) {
    const door = w / 2 * (1 - open * 0.86);
    toonRect(g, side < 0 ? fort.x - w / 2 : fort.x + w / 2 - door, y - 4, door, 46, 10, "#8f99aa", 2.5);
  }
  g.restore();
}

// --- Сцена 2: шахта ---
const brick = () => strip("shaft-wall", 600, 480, 17, (g, random) => {
  g.fillStyle = "#4a3630";
  g.fillRect(0, 0, 600, 480);
  for (let row = 0; row < 10; row += 1) {
    for (let column = -1; column < 7; column += 1) {
      const x = column * 100 + (row % 2) * 50;
      const tone = 60 + random() * 14;
      g.fillStyle = "rgb(" + (tone + 26) + "," + (tone + 2) + "," + (tone - 6) + ")";
      g.beginPath();
      g.roundRect(x + 4, row * 48 + 4, 92, 40, 13);
      g.fill();
      g.fillStyle = "rgba(255,220,180,.07)";
      g.beginPath();
      g.roundRect(x + 10, row * 48 + 8, 76, 9, 5);
      g.fill();
    }
  }
});

function gear(g, x, y, r, angle, tone) {
  const teeth = Math.round(r / 9);
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = tone;
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    g.save();
    g.rotate(tooth * Math.PI * 2 / teeth);
    g.beginPath();
    g.roundRect(r * 0.82, -r * 0.13, r * 0.32, r * 0.26, r * 0.09);
    g.fill();
    g.restore();
  }
  g.beginPath();
  g.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(0,0,0,.28)";
  for (let hole = 0; hole < 5; hole += 1) {
    const a = hole * Math.PI * 2 / 5;
    g.beginPath();
    g.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.19, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawShaftBackdrop(g, map, view, fx, time) {
  const wall = brick();
  const shiftY = ((view.y * 0.75) % wall.height + wall.height) % wall.height;
  for (let y = view.y - shiftY + (view.y * 0) ; y < view.y + view.height + wall.height; y += wall.height) drawStrip(g, wall, { x: view.x - 30, width: view.width + 60 }, view.x * 0.75, y + wall.height);
  // Шестерни кузни поворачиваются рывком на каждый удар
  const { index, since } = hammerBeat(map, time);
  const turn = (index + Math.min(1, since / 0.5)) * 0.42;
  const base = view.y * 0.45;
  for (const [x, y, r, dir] of [[330, 260, 120, 1], [505, 395, 78, -1.54], [1180, 700, 150, 1], [985, 560, 74, -2.03], [300, 1180, 140, -1], [1200, 1500, 110, 1], [420, 1900, 120, 1]]) {
    const at = y + base;
    if (at < view.y - 200 || at > view.y + view.height + 200) continue;
    gear(g, x, at, r, turn * dir, "#5d4a45");
  }
  // Отсвет шлака снизу и дневной свет сверху
  const top = Math.min(slagTop(fx, time), map.height + 400);
  const glow = g.createLinearGradient(0, top - 760, 0, top);
  glow.addColorStop(0, "rgba(255,120,40,0)");
  glow.addColorStop(1, "rgba(255,130,40,.5)");
  g.fillStyle = glow;
  g.fillRect(view.x - 30, top - 760, view.width + 60, 760);
  const day = g.createLinearGradient(0, map.shaft.exit.y - 160, 0, map.shaft.exit.y + 420);
  day.addColorStop(0, "rgba(255,236,190,.75)");
  day.addColorStop(1, "rgba(255,236,190,0)");
  g.fillStyle = day;
  g.beginPath();
  g.moveTo(map.shaft.exit.x - 90, 0);
  g.lineTo(map.shaft.exit.x + 90, 0);
  g.quadraticCurveTo(map.shaft.exit.x + 130, map.shaft.exit.y + 200, map.shaft.exit.x + 330, map.shaft.exit.y + 420);
  g.lineTo(map.shaft.exit.x - 330, map.shaft.exit.y + 420);
  g.quadraticCurveTo(map.shaft.exit.x - 130, map.shaft.exit.y + 200, map.shaft.exit.x - 90, 0);
  g.fill();
  // Направляющие молота за каждым бойком
  for (const head of map.hammer.heads) {
    if (head.y < view.y - 80 || head.y - 420 > view.y + view.height) continue;
    toonRect(g, head.x - HAMMER.w / 2 - 16, head.y - 366, 14, 366, 7, "#59463f", 2.5);
    toonRect(g, head.x + HAMMER.w / 2 + 2, head.y - 366, 14, 366, 7, "#59463f", 2.5);
  }
}

// Стены шахты: пол этажа и боковые стены. Возвращает true, если нарисовал
export function drawShaftWall(g, obstacle) {
  const { x, y, w, h, kind } = obstacle;
  if (kind === "shaftFloor") {
    toonRect(g, x, y, w, h, 13, "#7d8697");
    g.fillStyle = "rgba(255,255,255,.22)";
    g.beginPath();
    g.roundRect(x + 8, y + 5, w - 16, 6, 3);
    g.fill();
    g.fillStyle = "#565f73";
    for (let rivet = x + 26; rivet < x + w - 14; rivet += 54) {
      g.beginPath();
      g.arc(rivet, y + h - 12, 4, 0, Math.PI * 2);
      g.fill();
    }
    return true;
  }
  if (kind === "shaftWall") {
    toonRect(g, x, y, w, h, 18, "#3a2c29", 4);
    g.fillStyle = "rgba(255,190,130,.1)";
    for (let row = y + 30; row < y + h; row += 84) {
      g.beginPath();
      g.roundRect(x + 12, row, w - 24, 52, 14);
      g.fill();
    }
    return true;
  }
  return false;
}

// Всё, что стоит на этажах: решётки, раскалённые и пружинные плиты, бойки, люк
export function drawShaft(g, map, view, time) {
  const { since, left } = hammerBeat(map, time);
  const inView = (y, reach = 60) => y > view.y - reach && y < view.y + view.height + reach;
  for (const grate of map.ledges) {
    if (!inView(grate.y)) continue;
    toonRect(g, grate.x, grate.y, grate.w, 15, 7, "#8c97ab", 2.5);
    g.fillStyle = "#39404f";
    for (let hole = grate.x + 13; hole < grate.x + grate.w - 14; hole += 21) {
      g.beginPath();
      g.roundRect(hole, grate.y + 5, 11, 5, 2.5);
      g.fill();
    }
  }
  for (const plate of map.hotPlates || []) {
    if (!inView(plate.y)) continue;
    // Наливается жаром к удару — это и есть предупреждение
    const heat = left < 1.3 ? 1 - left / 1.3 : since < 0.5 ? 1 - since * 2 : 0;
    toonRect(g, plate.x, plate.y - 7, plate.w, 14, 7, "rgb(" + Math.round(110 + 145 * heat) + "," + Math.round(74 + 60 * heat) + "," + Math.round(70 - 20 * heat) + ")", 2.5);
    if (heat > 0.05) {
      const glow = g.createLinearGradient(0, plate.y - 92, 0, plate.y);
      glow.addColorStop(0, "rgba(255,110,40,0)");
      glow.addColorStop(1, "rgba(255,130,40," + 0.6 * heat + ")");
      g.fillStyle = glow;
      g.beginPath();
      g.roundRect(plate.x + 3, plate.y - 92, plate.w - 6, 88, 26);
      g.fill();
    }
  }
  for (const spring of map.springs || []) {
    if (!inView(spring.y)) continue;
    // Витки сжимаются перед ударом и вылетают вместе с плитой
    const out = since < 0.45 ? Math.sin(since / 0.45 * Math.PI) * 34 : 0;
    const squeeze = left < 0.5 ? (1 - left / 0.5) * 5 : 0;
    const top = spring.y - 9 - out + squeeze;
    if (out > 2) {
      g.strokeStyle = "#c3cbd8";
      g.lineWidth = 5;
      g.lineCap = "round";
      for (const dx of [0.25, 0.75]) {
        g.beginPath();
        for (let step = 0; step <= 12; step += 1) {
          const px = spring.x + spring.w * dx + Math.sin(step * 1.6) * 11;
          const py = spring.y - (out - 2) * step / 12;
          if (step) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
        g.stroke();
      }
    }
    toonRect(g, spring.x, top, spring.w, 15, 7.5, "#4aa8d8", 3);
    g.fillStyle = "rgba(255,255,255,.55)";
    g.beginPath();
    g.roundRect(spring.x + 9, top + 3, spring.w - 18, 3.5, 2);
    g.fill();
    // Отсчёт до броска: три лампы и стрелки вверх
    for (let lamp = 0; lamp < 3; lamp += 1) toonCircle(g, spring.x + spring.w / 2 + (lamp - 1) * 26, spring.y + 25, 7, left < (lamp + 1) * 0.6 ? "#ffd15f" : "#2f4458", 2.5);
    const rise = (time * 1.1) % 1;
    g.strokeStyle = "rgba(143,227,255," + 0.75 * (1 - rise) + ")";
    g.lineWidth = 7;
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const shift of [0, 26]) {
      g.beginPath();
      g.moveTo(spring.x + spring.w / 2 - 17, top - 34 - rise * 46 - shift);
      g.lineTo(spring.x + spring.w / 2, top - 50 - rise * 46 - shift);
      g.lineTo(spring.x + spring.w / 2 + 17, top - 34 - rise * 46 - shift);
      g.stroke();
    }
  }
  const lift = hammerLift(map, time) * HAMMER.lift;
  for (const head of map.hammer.heads) {
    if (!inView(head.y - 160, 320)) continue;
    // Наковальня под бойком
    toonRect(g, head.x - HAMMER.w / 2 - 8, head.y - 5, HAMMER.w + 16, 14, 7, "#474f5f", 2.5);
    if (left < 0.95) {
      // Тень удара: сюда сейчас ударит
      g.fillStyle = "rgba(255,70,50," + (0.16 + 0.24 * (1 - left / 0.95)) + ")";
      g.beginPath();
      g.roundRect(head.x - HAMMER.w / 2, head.y - lift, HAMMER.w, lift, 14);
      g.fill();
    }
    const bottom = head.y - 4 - lift;
    toonRect(g, head.x - 23, head.y - 372, 46, bottom - HAMMER.h - head.y + 384, 10, "#8f99aa", 3);
    g.fillStyle = "rgba(255,255,255,.3)";
    g.beginPath();
    g.roundRect(head.x - 14, head.y - 366, 8, Math.max(8, bottom - HAMMER.h - head.y + 370), 4);
    g.fill();
    toonRect(g, head.x - HAMMER.w / 2, bottom - HAMMER.h, HAMMER.w, HAMMER.h, 26, "#5a6376", 4);
    toonRect(g, head.x - HAMMER.w / 2 + 14, bottom - HAMMER.h + 14, HAMMER.w - 28, 26, 13, "#737e93", 2.5);
    toonRect(g, head.x - HAMMER.w / 2 - 6, bottom - 25, HAMMER.w + 12, 25, 11, since < 0.7 ? "#ff9a4a" : "#3f4757", 3.5);
    for (const dx of [-62, 62]) toonCircle(g, head.x + dx, bottom - HAMMER.h + 27, 6, "#ffcf4a", 2.5);
  }
  // Люк на крышу
  const { exit } = map.shaft;
  if (inView(exit.y, 200)) {
    toonRect(g, exit.x - exit.w - 26, exit.y - 74, 30, 66, 12, "#ffcf4a", 3.5);
    toonRect(g, exit.x + exit.w - 4, exit.y - 74, 30, 66, 12, "#ffcf4a", 3.5);
  }
}

// Шлак — поверх всего, что в нём тонет
export function drawSlag(g, map, view, fx, time) {
  const top = slagTop(fx, time);
  if (top > view.y + view.height + 40) return;
  const wave = (x, lag) => Math.sin(x * 0.013 + time * 1.7 + lag) * 7 + Math.sin(x * 0.031 - time * 1.1 + lag) * 4;
  for (const [tone, drop, lag] of [["#ffd06a", 0, 0], ["#ff9a3c", 13, 1.4], ["#e8612a", 40, 3]]) {
    g.fillStyle = tone;
    g.beginPath();
    g.moveTo(view.x - 30, view.y + view.height + 40);
    for (let x = view.x - 30; x <= view.x + view.width + 40; x += 16) g.lineTo(x, top + drop + wave(x, lag));
    g.lineTo(view.x + view.width + 40, view.y + view.height + 40);
    g.closePath();
    g.fill();
  }
  const random = seeded(91);
  for (let bubble = 0; bubble < 16; bubble += 1) {
    const t = (time * (0.35 + random() * 0.4) + random()) % 1;
    const x = 90 + random() * (map.width - 180);
    g.globalAlpha = 1 - t;
    toonCircle(g, x, top + 34 - t * 58, 5 + random() * 11, "#ffd06a", 0);
    g.globalAlpha = 1;
  }
}

// --- Сцена 3: крыша ---
export function drawRoofGround(g, map, view, fx, time) {
  const { deck } = map.roof;
  // Внизу — каньон в дымке
  g.fillStyle = "#c98f5c";
  g.fillRect(view.x - 30, view.y - 30, view.width + 60, view.height + 60);
  const random = seeded(29);
  for (let index = 0; index < 46; index += 1) {
    g.fillStyle = index % 2 ? "rgba(150,92,56,.45)" : "rgba(232,184,128,.5)";
    g.beginPath();
    g.ellipse(random() * map.width, random() * map.height, 70 + random() * 150, 36 + random() * 70, random() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "rgba(60,34,20,.4)";
  g.beginPath();
  g.roundRect(deck.x + 22, deck.y + 34, deck.w, deck.h, 90);
  g.fill();
  toonRect(g, deck.x, deck.y, deck.w, deck.h, 90, "#8b7766", 6);
  toonRect(g, deck.x + 26, deck.y + 26, deck.w - 52, deck.h - 52, 70, "#a08b78", 3);
  // Листы палубы
  g.save();
  g.beginPath();
  g.roundRect(deck.x + 28, deck.y + 28, deck.w - 56, deck.h - 56, 68);
  g.clip();
  for (let y = deck.y + 28, row = 0; y < deck.y + deck.h; y += 130, row += 1) {
    for (let x = deck.x + 28 - (row % 2) * 95; x < deck.x + deck.w; x += 190) {
      if (x + 190 < view.x || x > view.x + view.width || y + 130 < view.y || y > view.y + view.height) continue;
      g.fillStyle = (Math.floor(x / 95) + row) % 3 ? "rgba(255,240,215,.07)" : "rgba(40,24,14,.07)";
      g.beginPath();
      g.roundRect(x + 5, y + 5, 180, 120, 18);
      g.fill();
      g.fillStyle = "rgba(50,34,24,.35)";
      for (const [dx, dy] of [[18, 18], [172, 18], [18, 112], [172, 112]]) {
        g.beginPath();
        g.arc(x + dx, y + dy, 4, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.restore();
  // Круг вокруг орудия
  const { gun } = map.roof;
  g.strokeStyle = "rgba(255,207,74,.75)";
  g.lineWidth = 12;
  g.setLineDash([44, 26]);
  g.beginPath();
  g.arc(gun.x, gun.y, 168, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  toonCircle(g, gun.x, gun.y, 122, "#75665a", 4);
  // Гнёзда всех плит; поднимается следующая — рамка мигает
  const up = new Set(platesUp(map, fx).map((plate) => plate.id));
  for (const plate of map.plates) {
    if (up.has(plate.id)) continue;
    toonRect(g, plate.x - 5, plate.y - 5, plate.w + 10, plate.h + 10, 16, "rgba(40,30,24,.55)", 2.5);
    g.fillStyle = "rgba(143,227,255,.2)";
    g.beginPath();
    g.roundRect(plate.x + 4, plate.y + 4, plate.w - 8, plate.h - 8, 12);
    g.fill();
  }
}

export function drawRoofWall(g, obstacle, time) {
  const { x, y, w, h, kind } = obstacle;
  if (kind === "roofWall") return true; // парапет — край палубы (drawRoofGround)
  if (kind === "bossPlate") {
    g.fillStyle = "rgba(0,0,0,.3)";
    g.beginPath();
    g.roundRect(x + 7, y + 12, w, h, 16);
    g.fill();
    toonRect(g, x, y - 16, w, h + 16, 17, "#58708f", 4);
    toonRect(g, x + 5, y - 11, w - 10, h - 12, 13, "#8fb0d4", 2.5);
    g.strokeStyle = "rgba(255,255,255,.6)";
    g.lineWidth = 4;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x + 18, y - 3);
    g.lineTo(x + w * 0.45, y - 3);
    g.stroke();
    for (const dx of [16, w - 16]) toonCircle(g, x + dx, y + h - 16, 5, Math.sin(time * 5) > 0 ? "#8fe3ff" : "#4aa8d8", 2);
    return true;
  }
  return false;
}

// Главный калибр: поворотный круг, длинный ствол, сзади казённик
export function drawMainGun(g, gun, time, mode) {
  const flashing = gun.hitFlash > 0;
  const open = mode === "open";
  const charge = mode === "aim" ? 0.5 : mode === "lock" || mode === "lockSweep" ? 1 : 0;
  const firing = mode === "fire" || mode === "sweep";
  g.save();
  g.translate(gun.x, gun.y);
  g.fillStyle = "rgba(0,0,0,.3)";
  g.beginPath();
  g.ellipse(10, 14, 92, 84, 0, 0, Math.PI * 2);
  g.fill();
  g.rotate(Math.atan2(gun.aimY, gun.aimX));
  const kick = (gun.recoil || 0) * 16;
  // Ствол
  toonRect(g, 34 - kick, -31, 128, 62, 20, flashing ? "#ffffff" : "#6b5a50", 4);
  toonRect(g, 56 - kick, -36, 24, 72, 11, flashing ? "#ffffff" : "#8c7566", 3.5);
  toonRect(g, 104 - kick, -35, 20, 70, 10, flashing ? "#ffffff" : "#8c7566", 3.5);
  toonRect(g, 148 - kick, -41, 30, 82, 14, flashing ? "#ffffff" : "#4d4038", 4);
  if (charge || firing) {
    const pulse = firing ? 1 : charge * (0.6 + 0.4 * Math.sin(time * 28));
    g.fillStyle = "rgba(255,120,60," + 0.5 * pulse + ")";
    g.beginPath();
    g.arc(176 - kick, 0, 46 * pulse + 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,240,190," + 0.9 * pulse + ")";
    g.beginPath();
    g.arc(174 - kick, 0, 24 * pulse + 4, 0, Math.PI * 2);
    g.fill();
  }
  // Башня
  toonCircle(g, 0, 0, 78, flashing ? "#ffffff" : "#8c6a4c", 5);
  toonCircle(g, 0, 0, 58, flashing ? "#ffffff" : "#a88360", 3);
  if (!flashing) {
    for (let bolt = 0; bolt < 8; bolt += 1) toonCircle(g, Math.cos(bolt * Math.PI / 4 + 0.39) * 68, Math.sin(bolt * Math.PI / 4 + 0.39) * 68, 4, "#4d4038", 0);
    toonRect(g, 6, -20, 40, 40, 14, "#c0453a", 3);
    g.fillStyle = charge || firing ? "#fff0b0" : "#ffcf4a";
    g.beginPath();
    g.roundRect(32, -12, 7, 24, 3.5);
    g.fill();
  }
  // Казённик: закрыт — броня, открыт — створки в стороны и раскалённое нутро
  if (open) {
    const pulse = 0.75 + Math.sin(time * 10) * 0.25;
    g.fillStyle = "rgba(255,140,50," + 0.45 * pulse + ")";
    g.beginPath();
    g.arc(-62, 0, 62, 0, Math.PI * 2);
    g.fill();
    toonRect(g, -92, -26, 58, 52, 18, "#ff9a3c", 4);
    toonRect(g, -82, -15, 40, 30, 13, "#fff0b0", 0);
    for (const side of [-1, 1]) toonRect(g, -98, side * 44 - 13, 58, 26, 12, "#58708f", 3.5);
  } else {
    toonRect(g, -98, -34, 60, 68, 20, flashing ? "#ffffff" : "#58708f", 4);
    if (!flashing) toonRect(g, -90, -5, 44, 10, 5, "#3f5470", 0);
  }
  g.restore();
}

// Луч: предупреждение и выстрел. Полоски обрываются на поднятых плитах — тень плиты и есть укрытие
export function drawGunBeam(g, gun, map, fx, time, mode) {
  const angle = Math.atan2(gun.aimY, gun.aimX);
  const plates = platesUp(map, fx);
  const firing = mode === "fire" || mode === "sweep";
  const strips = 15;
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  const cone = (from, half) => {
    // Край полосы: точка за точкой, у плиты — ступенька
    g.beginPath();
    const far = [];
    for (let index = 0; index <= strips; index += 1) {
      const off = (index / strips * 2 - 1) * half;
      const reach = beamReach(gun.x + nx * off, gun.y + ny * off, angle, plates);
      far.push([gun.x + nx * off + Math.cos(angle) * reach, gun.y + ny * off + Math.sin(angle) * reach]);
    }
    g.moveTo(gun.x + nx * -half + Math.cos(angle) * from, gun.y + ny * -half + Math.sin(angle) * from);
    for (const [x, y] of far) g.lineTo(x, y);
    g.lineTo(gun.x + nx * half + Math.cos(angle) * from, gun.y + ny * half + Math.sin(angle) * from);
    g.closePath();
  };
  g.save();
  if (mode === "lockSweep" && fx && fx.arc) {
    // Дуга, которую сейчас выметет луч
    g.fillStyle = "rgba(255,70,50," + (0.15 + 0.07 * Math.sin(time * 22)) + ")";
    g.beginPath();
    g.moveTo(gun.x, gun.y);
    const [from, to] = fx.arc;
    for (let step = 0; step <= 40; step += 1) {
      const a = from + (to - from) * step / 40;
      const reach = beamReach(gun.x, gun.y, a, plates);
      g.lineTo(gun.x + Math.cos(a) * reach, gun.y + Math.sin(a) * reach);
    }
    g.closePath();
    g.fill();
  }
  if (!firing) {
    const locked = mode !== "aim";
    g.fillStyle = "rgba(255,60,50," + (locked ? 0.3 + 0.14 * Math.sin(time * 26) : 0.17) + ")";
    cone(110, BEAM.half);
    g.fill();
    g.strokeStyle = "rgba(255,220,200," + (locked ? 0.85 : 0.5) + ")";
    g.lineWidth = 4;
    g.lineCap = "round";
    g.setLineDash([26, 20]);
    g.lineDashOffset = -time * 90;
    g.beginPath();
    const reach = beamReach(gun.x, gun.y, angle, plates);
    g.moveTo(gun.x + Math.cos(angle) * 150, gun.y + Math.sin(angle) * 150);
    g.lineTo(gun.x + Math.cos(angle) * reach, gun.y + Math.sin(angle) * reach);
    g.stroke();
    g.restore();
    return;
  }
  const flicker = 1 + Math.sin(time * 60) * 0.06;
  for (const [tone, share] of [["rgba(255,90,40,.55)", 1.12], ["#ff9a3c", 0.86], ["#ffe08a", 0.58], ["#fffbe6", 0.28]]) {
    g.fillStyle = tone;
    cone(150, BEAM.half * share * flicker);
    g.fill();
  }
  g.restore();
}

// Остов орудия: ствол лежит на палубе
export function drawDesertWreck(g, x, y) {
  g.save();
  g.translate(x, y);
  g.fillStyle = "rgba(16,10,6,.5)";
  g.beginPath();
  g.ellipse(6, 10, 128, 96, 0, 0, Math.PI * 2);
  g.fill();
  toonCircle(g, 0, 0, 76, "#3f342c", 5);
  toonCircle(g, 4, 2, 48, "#1d1814", 3);
  g.save();
  g.translate(66, 92);
  g.rotate(0.55);
  toonRect(g, -74, -30, 146, 60, 20, "#4a3e36", 4);
  toonRect(g, 58, -38, 28, 76, 13, "#332b26", 4);
  g.restore();
  toonShape(g, [[-104, -20], [-58, -44], [-40, -8], [-66, 30], [-100, 22]], "#3f5470", 4, 14);
  g.restore();
}
