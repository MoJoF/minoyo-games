// --- РИСОВАНИЕ «ЛЕСНОГО ДРЕДНОУТА» (forest-6; логика — js/boss-forest.js) ---
// Сверху: сам Дредноут с пилами на носу, качающиеся кроны, где он прячется, разбитые камни оврага, остов.
// Сбоку: лес, летящий навстречу, состав лесовозов, Дредноут во главе, пилы, огонь из труб, ветки, брёвна, дизели.
import { TOON_OUTLINE } from "./config.js";
import { BRANCH, branchX, rideDistance, sawX, ventPower } from "./boss-forest.js";
import { drawStrip, seeded, strip, toonCircle, toonFlame, toonRect, toonShape } from "./toon.js";

// --- Лес, летящий навстречу ---
// Ель: три пышных яруса с округлыми лапами, свет слева
function fir(g, x, bottom, height, tones) {
  const half = height * 0.27;
  g.fillStyle = "#3d2b1c";
  g.beginPath();
  g.roundRect(x - height * 0.035, bottom - height * 0.18, height * 0.07, height * 0.19, height * 0.02);
  g.fill();
  for (let tier = 2; tier >= 0; tier -= 1) {
    const top = bottom - height + tier * height * 0.22;
    const low = top + height * 0.42;
    const w = half * (0.6 + tier * 0.24);
    const tip = Math.max(3, height * 0.022);
    const lobes = 4;
    const step = w * 2 / lobes;
    const outline = () => {
      g.beginPath();
      g.moveTo(x - tip, top + tip);
      g.quadraticCurveTo(x, top - tip, x + tip, top + tip);
      g.quadraticCurveTo(x + w * 0.42, low - height * 0.16, x + w, low - step * 0.3);
      for (let lobe = 0; lobe < lobes; lobe += 1) {
        const from = x + w - lobe * step;
        g.quadraticCurveTo(from - step * 0.1, low + step * 0.34, from - step * 0.55, low + step * 0.16);
        g.quadraticCurveTo(from - step * 0.8, low + step * 0.3, from - step, low - (lobe === lobes - 1 ? step * 0.3 : -step * 0.06));
      }
      g.quadraticCurveTo(x - w * 0.42, low - height * 0.16, x - tip, top + tip);
      g.closePath();
    };
    g.fillStyle = tones[0];
    outline();
    g.fill();
    g.save();
    outline();
    g.clip();
    g.fillStyle = tones[1];
    g.beginPath();
    g.ellipse(x - w * 0.62, low - height * 0.1, w * 0.62, height * 0.3, 0.45, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(0,0,0,.13)";
    g.beginPath();
    g.ellipse(x, low + step * 0.2, w * 1.1, height * 0.045, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}
const hills = () => strip("ride-hills", 1400, 260, 31, (g, random) => {
  for (const [tone, base, wave] of [["#7fa98f", 150, 34], ["#5f8f78", 95, 26]]) {
    g.fillStyle = tone;
    g.beginPath();
    g.moveTo(0, 260);
    for (let x = 0; x <= 1400; x += 20) g.lineTo(x, 260 - base - Math.sin(x / 1400 * Math.PI * 4 + base) * wave - Math.sin(x / 1400 * Math.PI * 10) * 9);
    g.lineTo(1400, 260);
    g.closePath();
    g.fill();
  }
  for (let x = 6; x < 1400; x += 9 + random() * 16) fir(g, x, 200 + random() * 30, 34 + random() * 26, ["#4b7d68", "#568a73"]);
});
const farForest = () => strip("ride-far", 1200, 330, 47, (g, random) => {
  for (let x = 10; x < 1190; x += 22 + random() * 26) fir(g, x, 300, 150 + random() * 130, ["#2f6a4c", "#3a7a57"]);
  g.fillStyle = "#2c5f45";
  g.fillRect(0, 290, 1200, 40);
});
const nearForest = () => strip("ride-near", 1500, 560, 59, (g, random) => {
  for (let x = 40; x < 1460; x += 70 + random() * 90) fir(g, x, 540, 330 + random() * 190, ["#1f4a33", "#27583d"]);
  g.fillStyle = "#1d432f";
  g.fillRect(0, 520, 1500, 40);
});
const verge = () => strip("ride-verge", 900, 130, 73, (g, random) => {
  g.fillStyle = "#4d8a48";
  g.fillRect(0, 26, 900, 104);
  for (let x = 0; x < 900; x += 14) {
    g.fillStyle = random() < 0.5 ? "#5a9a52" : "#437c40";
    g.beginPath();
    g.ellipse(x + random() * 10, 28 + random() * 8, 16 + random() * 12, 12 + random() * 8, 0, 0, Math.PI * 2);
    g.fill();
  }
  for (let index = 0; index < 7; index += 1) {
    const x = 40 + random() * 820;
    g.fillStyle = "#8a6a45";
    g.fillRect(x - 13, 20, 26, 20);
    g.fillStyle = "#d9b27c";
    g.beginPath();
    g.ellipse(x, 20, 13, 5, 0, 0, Math.PI * 2);
    g.fill();
  }
});

export function drawRideBackdrop(g, map, view, fx, time) {
  const { groundY } = map.ride;
  const dist = rideDistance(fx, time);
  const sky = g.createLinearGradient(0, view.y, 0, groundY - 120);
  sky.addColorStop(0, "#8fc7e8");
  sky.addColorStop(0.65, "#d9eedd");
  sky.addColorStop(1, "#f4e6b8");
  g.fillStyle = sky;
  g.fillRect(view.x - 30, view.y - 30, view.width + 60, view.height + 60);
  // Солнце над лесом
  const sunX = view.x + view.width * 0.74;
  g.fillStyle = "rgba(255,240,190,.55)";
  g.beginPath();
  g.arc(sunX, groundY - 560, 74, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#fff3c4";
  g.beginPath();
  g.arc(sunX, groundY - 560, 46, 0, Math.PI * 2);
  g.fill();
  const wide = { x: view.x - 30, width: view.width + 60 };
  drawStrip(g, hills(), wide, dist * 0.04 + view.x * 0.04, groundY - 150, 1.2);
  drawStrip(g, farForest(), wide, dist * 0.16 + view.x * 0.16, groundY - 62);
  drawStrip(g, nearForest(), wide, dist * 0.42 + view.x * 0.42, groundY - 20);
  // Дорога под колёсами: колея и смазанные камешки
  g.fillStyle = "#6f5a3c";
  g.fillRect(view.x - 30, groundY - 24, view.width + 60, map.height - groundY + 60);
  drawStrip(g, verge(), wide, dist * 0.8 + view.x * 0.8, groundY - 4, 0.6);
  g.fillStyle = "#5d4a30";
  g.fillRect(view.x - 30, groundY + 14, view.width + 60, 14);
  g.fillStyle = "rgba(255,235,190,.22)";
  const step = 170;
  const shift = ((dist + view.x) % step + step) % step;
  for (let x = view.x - shift - 40; x < view.x + view.width + 60; x += step) {
    g.fillRect(x, groundY + 6, 64, 4);
    g.fillRect(x + 90, groundY + 40, 46, 5);
  }
}

// Колёса и рамы платформ, сцепки; Дредноут во главе
export function drawRideTrain(g, map, view, fx, time) {
  const { ride } = map;
  const dist = rideDistance(fx, time);
  const wagons = ride.wagons;
  wagons.forEach((wagon, index) => {
    if (wagon.x > view.x + view.width + 60 || wagon.x + wagon.w < view.x - 200) return;
    const bounce = Math.sin(time * 9 + index * 1.7) * (fx && fx.stop != null && time > fx.stop + 2.2 ? 0 : 1.5);
    const next = wagons[index + 1];
    if (next) {
      // Сцепка до следующей платформы
      g.strokeStyle = "#2b2f3a";
      g.lineWidth = 12;
      g.beginPath();
      g.moveTo(wagon.x + wagon.w, ride.deckY + 58);
      g.lineTo(next.x, ride.deckY + 58);
      g.stroke();
      g.strokeStyle = "#8d97a8";
      g.lineWidth = 5;
      g.stroke();
    }
    g.fillStyle = "rgba(0,0,0,.28)";
    g.fillRect(wagon.x + 10, ride.groundY + 6, wagon.w - 20, 16);
    toonRect(g, wagon.x + 14, ride.deckY + 44 + bounce, wagon.w - 28, 34, 6, "#4a3a2c");
    const wheels = Math.max(2, Math.round(wagon.w / 190));
    for (let wheel = 0; wheel < wheels; wheel += 1) {
      const x = wagon.x + 70 + (wagon.w - 140) * wheel / (wheels - 1);
      for (const dx of [-32, 32]) {
        toonCircle(g, x + dx, ride.groundY - 18, 30, "#2d323e");
        toonCircle(g, x + dx, ride.groundY - 18, 15, "#8a94a5", 2.5);
        const angle = dist / 30 + wheel;
        g.strokeStyle = TOON_OUTLINE;
        g.lineWidth = 3;
        for (const turn of [0, Math.PI / 2]) {
          g.beginPath();
          g.moveTo(x + dx - Math.cos(angle + turn) * 13, ride.groundY - 18 - Math.sin(angle + turn) * 13);
          g.lineTo(x + dx + Math.cos(angle + turn) * 13, ride.groundY - 18 + Math.sin(angle + turn) * 13);
          g.stroke();
        }
      }
    }
  });
  drawHaulerNose(g, ride, fx, time, dist);
}

// Кабина и пилы Дредноута за стеной cab: дальше отряду не пройти
function drawHaulerNose(g, ride, fx, time, dist) {
  const { x, w } = ride.cab;
  const top = ride.cab.y;
  const base = ride.deckY + 60;
  const running = !(fx && fx.stop != null && time > fx.stop + 2.2);
  const shake = running ? Math.sin(time * 31) * 1.2 : 0;
  g.save();
  g.translate(0, shake);
  // Трубы с дымом
  for (const dx of [70, 118]) {
    toonRect(g, x + dx, top - 86, 24, 96, 5, "#3a3f4d");
    toonRect(g, x + dx - 4, top - 94, 32, 14, 4, "#585f72");
    for (let puff = 0; puff < 4; puff += 1) {
      const t = (time * 0.9 + puff / 4 + dx * 0.01) % 1;
      g.fillStyle = "rgba(52,50,58," + (0.5 * (1 - t)) + ")";
      g.beginPath();
      g.arc(x + dx + 12 - t * 170, top - 100 - t * 90, 14 + t * 34, 0, Math.PI * 2);
      g.fill();
    }
  }
  toonShape(g, [[x, base], [x, top], [x + w * 0.52, top], [x + w * 0.72, top + 74], [x + w, top + 120], [x + w, base]], "#5b4a86", 3, 34);
  toonRect(g, x + 14, top + 16, w * 0.42, 60, 8, "#463a6b", 0);
  for (let index = 0; index < 6; index += 1) toonCircle(g, x + 24 + index * (w * 0.36 / 5), top + 88, 4, "#e8e2ff", 2);
  // Кабина: жёлтые щели-глаза, без экипажа
  toonShape(g, [[x + w * 0.5, top + 22], [x + w * 0.68, top + 78], [x + w * 0.5, top + 78]], "#22263a", 3, 12);
  const glow = 0.6 + Math.sin(time * 6) * 0.3;
  g.fillStyle = "rgba(255,93,74," + glow + ")";
  g.beginPath();
  g.roundRect(x + w * 0.51, top + 52, w * 0.12, 10, 5);
  g.fill();
  toonRect(g, x + 10, base - 74, w - 24, 20, 5, "#7a68ab");
  // Гусеница
  toonRect(g, x - 6, ride.groundY - 78, w + 14, 78, 34, "#2d323e");
  const links = ((dist % 26) + 26) % 26;
  g.fillStyle = "#565f73";
  for (let link = x + 20 - links; link < x + w - 10; link += 26) if (link > x + 6) g.fillRect(link, ride.groundY - 78, 12, 8);
  for (let wheel = 0; wheel < 5; wheel += 1) toonCircle(g, x + 34 + wheel * (w - 62) / 4, ride.groundY - 38, 24, "#7d879a");
  // Пилы на носу валят лес
  const spin = running ? time * 16 : 2;
  for (const [dx, dy, r] of [[w + 34, 160, 62], [w + 22, 48, 46]]) blade(g, x + dx, top + dy, r, spin + dx);
  g.restore();
}

// Круглая пила
function blade(g, x, y, r, angle) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.beginPath();
  const teeth = Math.max(10, Math.round(r / 3.6));
  for (let index = 0; index < teeth; index += 1) {
    const a = index * Math.PI * 2 / teeth;
    const next = Math.PI * 2 / teeth;
    if (!index) g.moveTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
    g.quadraticCurveTo(Math.cos(a + next * 0.12) * r * 1.02, Math.sin(a + next * 0.12) * r * 1.02, Math.cos(a + next * 0.34) * r * 0.99, Math.sin(a + next * 0.34) * r * 0.99);
    g.quadraticCurveTo(Math.cos(a + next * 0.6) * r * 0.8, Math.sin(a + next * 0.6) * r * 0.8, Math.cos(a + next) * r * 0.84, Math.sin(a + next) * r * 0.84);
  }
  g.closePath();
  g.fillStyle = "#cfd6e0";
  g.fill();
  g.lineWidth = 3;
  g.lineJoin = "round";
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  toonCircle(g, 0, 0, r * 0.42, "#8f99aa", 2.5);
  toonCircle(g, r * 0.2, 0, r * 0.09, "#e2572f", 2);
  toonCircle(g, 0, 0, r * 0.12, "#3a3f4d", 0);
  g.restore();
}

// Стены состава: палуба, штабель брёвен, заслон, кабина. Возвращает true, если нарисовал
export function drawRideWall(g, obstacle, time) {
  const { x, y, w, h, kind } = obstacle;
  if (kind === "rideDeck") {
    toonRect(g, x, y, w, h, 14, "#8a6a45");
    g.strokeStyle = "rgba(50,32,16,.55)";
    g.lineWidth = 2;
    g.beginPath();
    for (let plank = x + 34; plank < x + w - 8; plank += 34) {
      g.moveTo(plank, y + 4);
      g.lineTo(plank, y + h - 4);
    }
    g.stroke();
    g.fillStyle = "rgba(255,226,170,.4)";
    g.fillRect(x + 4, y + 3, w - 8, 5);
    toonRect(g, x - 2, y + h - 12, w + 4, 14, 7, "#5f6a7c");
    return true;
  }
  if (kind === "rideLogs") {
    // Штабель: торцы брёвен рядами
    const r = 21;
    const rows = Math.max(1, Math.round(h / (r * 1.9)));
    const columns = Math.max(1, Math.floor(w / (r * 2)));
    const random = seeded(x * 3 + w);
    g.fillStyle = "#4b331d";
    g.fillRect(x + 3, y + 5, w - 6, h - 5);
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const cx = x + (column + 0.5) * w / columns;
        const cy = y + (row + 0.5) * h / rows;
        toonCircle(g, cx, cy, Math.min(w / columns, h / rows) / 2 - 0.5, ["#c58a4e", "#b87c42", "#d09a5e"][Math.floor(random() * 3)], 2.5);
        g.strokeStyle = "rgba(90,52,20,.6)";
        g.lineWidth = 1.6;
        for (const ring of [0.62, 0.3]) {
          g.beginPath();
          g.arc(cx, cy, r * ring, 0, Math.PI * 2);
          g.stroke();
        }
      }
    }
    g.fillStyle = "#5f6a7c";
    for (const post of [x - 5, x + w - 3]) {
      g.fillRect(post, y - 12, 8, h + 12);
      g.strokeStyle = TOON_OUTLINE;
      g.lineWidth = 2.5;
      g.strokeRect(post, y - 12, 8, h + 12);
    }
    return true;
  }
  if (kind === "rideCab") return true; // рисует drawRideTrain
  if (kind === "gate") {
    toonRect(g, x, y, w, h, 13, "#6a7488");
    g.save();
    g.beginPath();
    g.roundRect(x + 3, y + 3, w - 6, h - 6, 10);
    g.clip();
    g.fillStyle = "#ffcf4a";
    for (let band = -2; band < h / 22 + 2; band += 1) {
      g.beginPath();
      g.moveTo(x, y + band * 44);
      g.lineTo(x + w, y + band * 44 - w);
      g.lineTo(x + w, y + band * 44 - w + 18);
      g.lineTo(x, y + band * 44 + 18);
      g.closePath();
      g.fill();
    }
    g.restore();
    toonCircle(g, x + w / 2, y + 26, 8, Math.floor(time * 3) % 2 ? "#ff5d4a" : "#7a2a24", 2.5);
    return true;
  }
  return false;
}

// Полки состава: стальные мостки с перилами (вместо голограмм «Тренажёра»)
export function drawRideLedge(g, x, y, w) {
  toonRect(g, x, y, w, 14, 7, "#7f8a9d", 2.5);
  g.fillStyle = "#ffcf4a";
  for (let mark = x + 8; mark < x + w - 14; mark += 28) g.fillRect(mark, y + 5, 14, 4);
  g.strokeStyle = "#4a5263";
  g.lineWidth = 5;
  for (const post of [x + 12, x + w - 12]) {
    g.beginPath();
    g.moveTo(post, y + 14);
    g.lineTo(post, y + 30);
    g.stroke();
  }
}

export function drawTraps(g, map, view, time) {
  for (const saw of map.saws || []) {
    if (saw.x2 < view.x - 80 || saw.x1 > view.x + view.width + 80) continue;
    // Прорезь, по которой ездит пила
    g.fillStyle = "#23262f";
    g.fillRect(saw.x1 - 10, saw.y + saw.slot - 3, saw.x2 - saw.x1 + 20, 8);
    const x = sawX(saw, time);
    blade(g, x, saw.y, saw.r, time * 22);
    g.fillStyle = "#ffd36b";
    for (let spark = 0; spark < 4; spark += 1) {
      const t = (time * 5 + spark / 4) % 1;
      g.fillRect(x + (spark - 1.5) * 12 * t - 2, saw.y + saw.slot - 26 * t, 4, 4);
    }
  }
  for (const vent of map.vents || []) {
    if (vent.x + vent.w < view.x - 40 || vent.x > view.x + view.width + 40) continue;
    toonRect(g, vent.x - 6, vent.y - 10, vent.w + 12, 14, 4, "#4a5263");
    const power = ventPower(vent, time);
    if (power <= 0) continue;
    const height = vent.h * power;
    const middle = vent.x + vent.w / 2;
    for (const [tone, share, lag] of [["rgba(255,110,50,.88)", 1, 0], ["#ffb347", 0.74, 0.12], ["#fff0b0", 0.42, 0.24]]) {
      toonFlame(g, middle, vent.y - 8, (vent.w + 22) * share, height * share, time + lag, tone);
    }
    if (power >= 1) {
      // Искры и отдельные язычки сверху
      for (let spark = 0; spark < 4; spark += 1) {
        const t = (time * 2.2 + spark / 4) % 1;
        g.fillStyle = "rgba(255,190,90," + (1 - t) + ")";
        g.beginPath();
        g.arc(middle + Math.sin(time * 7 + spark * 2) * 16, vent.y - height * (0.7 + t * 0.6), 5 * (1 - t) + 1.5, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

// Ветки над крышами: сначала стрелка у правого края на их высоте, потом пролетают
export function drawBranches(g, fx, view, time) {
  for (const sweep of (fx && fx.sweeps) || []) {
    const [at, top, bottom] = sweep;
    const middle = (top + bottom) / 2;
    const x = branchX(sweep, time);
    const right = view.x + view.width;
    if (x > right + 60) {
      // Полоса, где пройдёт ветка, и стрелка
      const flash = 0.5 + Math.sin(time * 16) * 0.3;
      g.fillStyle = "rgba(255,70,60," + (0.1 + 0.08 * flash) + ")";
      g.fillRect(view.x - 10, top, view.width + 20, bottom - top);
      g.save();
      g.globalAlpha = 0.55 + flash * 0.45;
      toonShape(g, [[right - 92, middle], [right - 44, middle - 34], [right - 44, middle + 34]], "#ff5d4a");
      g.fillStyle = "#fff3c4";
      g.font = "900 26px system-ui, sans-serif";
      g.textAlign = "center";
      g.fillText("!", right - 56, middle + 9);
      g.restore();
      continue;
    }
    if (x < view.x - 260 || time < at) continue;
    // Сук ели: ствол за кадром сверху, лапы вниз
    g.save();
    g.translate(x, 0);
    g.strokeStyle = "#5a3d24";
    g.lineCap = "round";
    g.lineWidth = 20;
    g.beginPath();
    g.moveTo(150, view.y - 40);
    g.quadraticCurveTo(80, top - 60, -34, middle);
    g.stroke();
    const random = seeded(at * 100 + 7);
    for (let index = 0; index < 18; index += 1) {
      const k = index / 17;
      const px = -44 + k * 104;
      const py = middle - 16 - k * 34 + (random() - 0.5) * 30;
      g.fillStyle = index % 3 ? "#2f6b3f" : "#478a4d";
      g.beginPath();
      g.ellipse(px, py, 34, 15, 0.5 + random() * 0.8, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

export function drawRollLog(g, actor) {
  g.save();
  g.translate(actor.x, actor.y);
  // У гостя угла нет — катится по пройденному пути
  g.rotate(-actor.x / actor.radius * -1);
  toonCircle(g, 0, 0, actor.radius, actor.hitFlash > 0 ? "#ffffff" : "#c58a4e", 3.5);
  g.strokeStyle = "#8a5a2e";
  g.lineWidth = 2.2;
  for (const ring of [0.68, 0.38]) {
    g.beginPath();
    g.arc(0, 0, actor.radius * ring, 0.3, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = "#6b4424";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(actor.radius * 0.2, 0);
  g.lineTo(actor.radius * 0.85, 0);
  g.stroke();
  g.restore();
}

// Дизель состава; heart — двигатель самого Дредноута, крупнее
export function drawDiesel(g, actor, time) {
  const { width: w, height: h } = actor;
  const flashing = actor.hitFlash > 0;
  const hurt = 1 - actor.health / actor.maxHealth;
  g.save();
  g.translate(actor.x + Math.sin(time * 38) * (1 + hurt * 2), actor.y);
  toonRect(g, -w / 2, -h / 2, w, h, 18, flashing ? "#ffffff" : "#c0453a");
  toonRect(g, -w / 2 + 8, -h / 2 + 8, w - 16, h * 0.34, 11, flashing ? "#ffffff" : "#8f2f29", 2.5);
  // Вентилятор
  g.save();
  g.translate(0, h * 0.16);
  toonCircle(g, 0, 0, h * 0.24, "#2d323e", 2.5);
  g.rotate(time * 14);
  g.fillStyle = "#aeb8c8";
  for (let fan = 0; fan < 4; fan += 1) {
    g.rotate(Math.PI / 2);
    g.fillRect(-3, 0, 6, h * 0.2);
  }
  g.restore();
  for (let lamp = 0; lamp < 3; lamp += 1) toonCircle(g, -w / 2 + 18 + lamp * 14, -h / 2 + 8 + h * 0.17, 4, lamp / 3 < hurt ? "#ff5d4a" : "#7dffb0", 2);
  toonRect(g, w / 2 - 26, -h / 2 - 22, 14, 24, 3, "#585f72", 2.5);
  for (let puff = 0; puff < 3; puff += 1) {
    const t = (time * 1.4 + puff / 3) % 1;
    g.fillStyle = "rgba(" + (hurt > 0.5 ? "40,36,40" : "120,118,124") + "," + (0.55 * (1 - t)) + ")";
    g.beginPath();
    g.arc(w / 2 - 19 - t * 46, -h / 2 - 28 - t * 46, 7 + t * 15, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// --- Сверху ---
// Дредноут: гусеницы, бронекорпус лесоруба, две пилы на носу, трубы, тройная пушка
export function drawDreadnought(g, actor, time, mode) {
  const flashing = actor.hitFlash > 0;
  const scale = actor.radius / 38;
  const body = flashing ? "#ffffff" : "#5b4a86";
  const dark = flashing ? "#ffffff" : "#3f3363";
  g.save();
  g.translate(actor.x, actor.y);
  g.scale(scale, scale);
  g.save();
  g.rotate(actor.hullAngle || 0);
  g.fillStyle = "rgba(0,0,0,.3)";
  g.fillRect(-40, -36, 88, 84);
  for (const side of [-1, 1]) {
    toonRect(g, -42, side * 34 - 11, 80, 22, 8, "#2d323e");
    g.fillStyle = "#565f73";
    const roll = ((actor.trackPhase || 0) * 2.2) % 13;
    for (let link = -38 + roll; link < 34; link += 13) g.fillRect(link, side * 34 - 11, 5, 22);
  }
  const spin = mode === "stunned" || mode === "dying" ? 0.4 : time * 18;
  toonRect(g, 26, -30, 20, 60, 5, "#6a7488");
  blade(g, 50, -19, 19, spin);
  blade(g, 50, 19, 19, -spin);
  toonShape(g, [[-38, -24], [18, -27], [34, -13], [34, 13], [18, 27], [-38, 24]], body);
  if (!flashing) {
    toonRect(g, -34, -19, 20, 38, 4, dark, 2.5);
    for (const y of [-13, 0, 13]) toonCircle(g, -24, y, 2.6, "#e8e2ff", 0);
    toonRect(g, 14, -9, 13, 18, 3, "#22263a", 2.5);
    const angry = mode === "aim" || mode === "charge";
    g.fillStyle = angry ? "#ff4a3a" : "#ffd36b";
    g.fillRect(21, -7, 4, 5);
    g.fillRect(21, 2, 4, 5);
    // Броня треснула — видно нутро
    if (mode === "stunned") {
      g.strokeStyle = "#ffb347";
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-12, -22);
      g.lineTo(-2, -8);
      g.lineTo(-10, 2);
      g.lineTo(4, 20);
      g.stroke();
      g.strokeStyle = "#fff3c4";
      g.lineWidth = 1.6;
      g.stroke();
    }
  }
  for (const y of [-16, 16]) toonCircle(g, -30, y, 6, "#22252e", 2.5);
  g.restore();
  g.save();
  g.rotate(Math.atan2(actor.aimY, actor.aimX));
  const recoil = (actor.recoil || 0) * 5;
  for (const y of [-11, -2.8, 5.4]) toonRect(g, 4 - recoil, y, 36, 6, 2.5, flashing ? "#ffffff" : "#7a68ab", 2.5);
  toonRect(g, 36 - recoil, -13, 9, 25, 3, TOON_OUTLINE, 0);
  g.restore();
  toonCircle(g, 0, 0, 15, body);
  if (!flashing) {
    toonCircle(g, -4, -5, 5, "#8f7cc4", 0);
    toonCircle(g, 0, 0, 4, dark, 0);
  }
  // Дым из труб
  for (let puff = 0; puff < 4; puff += 1) {
    const t = (time * (mode === "aim" ? 2 : 1) + puff / 4) % 1;
    const back = (actor.hullAngle || 0) + Math.PI;
    g.fillStyle = "rgba(40,38,46," + 0.4 * (1 - t) + ")";
    g.beginPath();
    g.arc(Math.cos(back) * (32 + t * 26), Math.sin(back) * (32 + t * 26) - t * 24, 6 + t * 13, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// Спрятался в чаще: кроны ходят ходуном, между ними горят фары
export function drawLurker(g, actor, time) {
  const { x, y } = actor;
  g.save();
  const glow = 0.55 + Math.sin(time * 7) * 0.3;
  const angle = actor.hullAngle || 0;
  for (const side of [-1, 1]) {
    const ex = x + Math.cos(angle) * 20 - Math.sin(angle) * side * 13;
    const ey = y + Math.sin(angle) * 20 + Math.cos(angle) * side * 13;
    g.fillStyle = "rgba(255,80,60," + 0.35 * glow + ")";
    g.beginPath();
    g.arc(ex, ey, 17, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,190,120," + glow + ")";
    g.beginPath();
    g.arc(ex, ey, 6, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
export function drawLurkerLeaves(g, actor, time) {
  const { x, y } = actor;
  for (let index = 0; index < 9; index += 1) {
    const angle = index * Math.PI * 2 / 9;
    const sway = Math.sin(time * 13 + index * 2.1) * 6;
    const px = x + Math.cos(angle) * 46 + sway;
    const py = y + Math.sin(angle) * 40 + Math.cos(time * 11 + index) * 4;
    toonCircle(g, px, py, 25 + (index % 3) * 4, ["#3f7a3c", "#4b8a43", "#36693a"][index % 3], 3);
    toonCircle(g, px - 6, py - 7, 8, "rgba(255,255,255,.14)", 0);
  }
  // Листья в воздухе
  for (let leaf = 0; leaf < 7; leaf += 1) {
    const t = (time * 0.8 + leaf / 7) % 1;
    const angle = leaf * 2.4;
    g.fillStyle = "rgba(150,200,90," + (1 - t) + ")";
    g.beginPath();
    g.ellipse(x + Math.cos(angle) * (40 + t * 60), y + Math.sin(angle) * (36 + t * 40) - 30 * t, 5, 3, time * 4 + leaf, 0, Math.PI * 2);
    g.fill();
  }
}

// Овраг: камни, об которые он разбился, — россыпь
export function drawLairGround(g, map, fx) {
  for (const rock of map.walls) {
    if (rock.rockId == null || !fx || !(fx.gone || []).includes(rock.rockId)) continue;
    const random = seeded(rock.rockId * 97 + 13);
    g.fillStyle = "rgba(0,0,0,.22)";
    g.beginPath();
    g.ellipse(rock.x + rock.w / 2 + 4, rock.y + rock.h / 2 + 6, rock.w * 0.62, rock.h * 0.5, 0, 0, Math.PI * 2);
    g.fill();
    for (let piece = 0; piece < 13; piece += 1) {
      const angle = random() * Math.PI * 2;
      const distance = rock.w * 0.6 * Math.sqrt(random());
      toonCircle(g, rock.x + rock.w / 2 + Math.cos(angle) * distance, rock.y + rock.h / 2 + Math.sin(angle) * distance * 0.8,
        5 + random() * 10, ["#8d9298", "#a6abb2", "#767b82"][piece % 3], 2.5);
    }
  }
}

// Остов Дредноута: обгоревший корпус, погнутые пилы
export function drawForestWreck(g, x, y, angle) {
  g.save();
  g.translate(x, y);
  g.fillStyle = "rgba(12,10,8,.5)";
  g.beginPath();
  g.ellipse(4, 6, 70, 58, 0.2, 0, Math.PI * 2);
  g.fill();
  g.rotate(angle);
  toonRect(g, -44, -44, 74, 20, 8, "#24272f");
  toonRect(g, -36, 26, 80, 20, 8, "#24272f");
  toonShape(g, [[-38, -24], [6, -29], [20, -8], [34, -13], [30, 15], [12, 25], [-2, 14], [-38, 24]], "#3a3446");
  toonShape(g, [[-18, -14], [4, -10], [8, 8], [-14, 12]], "#17151c");
  blade(g, 56, -30, 18, 0.7);
  toonCircle(g, 46, 26, 13, "#7d8696", 2.5);
  g.restore();
}

// Полки, лифты и платформа на цепях крана — для состава (map.ride)
export function drawRidePlatforms(g, map, view, time, { liftTop, liftLeft, isSlideLift }) {
  for (const ledge of map.ledges || []) {
    if (ledge.x + ledge.w < view.x - 40 || ledge.x > view.x + view.width + 40) continue;
    drawRideLedge(g, ledge.x, ledge.y, ledge.w);
  }
  for (const lift of map.lifts || []) {
    const x = liftLeft(lift, time);
    const top = liftTop(lift, time);
    if (x + lift.w < view.x - 60 || x > view.x + view.width + 60) continue;
    const beam = lift.beam ?? Math.min(lift.y1, lift.y2 ?? lift.y1) - 230;
    if (isSlideLift(lift)) {
      // Стрела крана: балка, тележка, цепи и связка брёвен
      toonRect(g, lift.x - 30, beam - 14, lift.x2 - lift.x + lift.w + 60, 18, 4, "#e0a530");
      toonRect(g, x + lift.w / 2 - 34, beam - 4, 68, 20, 5, "#585f72");
    } else toonRect(g, lift.x - 8, beam - 10, lift.w + 16, 14, 4, "#e0a530");
    g.strokeStyle = "#3a3f4d";
    g.lineWidth = 4;
    g.setLineDash([9, 5]);
    g.beginPath();
    for (const dx of [16, lift.w - 16]) {
      g.moveTo(isSlideLift(lift) ? x + lift.w / 2 + Math.sign(dx - lift.w / 2) * 20 : x + dx, beam + 8);
      g.lineTo(x + dx, top);
    }
    g.stroke();
    g.setLineDash([]);
    toonRect(g, x, top, lift.w, 20, 9, "#c58a4e");
    g.strokeStyle = "rgba(90,52,20,.55)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x + 14, top + 8);
    g.lineTo(x + lift.w - 20, top + 7);
    g.moveTo(x + 24, top + 14);
    g.lineTo(x + lift.w - 34, top + 14);
    g.stroke();
    toonCircle(g, x + 4, top + 10, 10, "#e5b981", 2.5);
  }
}
