// --- РИСОВАНИЕ DLC «ЗАЩИТНИЦА ПУСТОШЕЙ» (логика — js/wastes.js) ---
// Бронепоезд «Пастуха» (паровоз и вагоны с пушками), «Бархан» с гусеницами, зеркала-ловушки, удары с неба
// (камни землетрясения — как в «Наковальне», солнечные зайчики зеркал). drawTurret — башня поверх вагона/паровоза
// (рисует render.js, как у обычной турели).
import { TOON_OUTLINE } from "./config.js";
import { HIT } from "./wastes.js";
import { drawRockfallAir, drawRockfallGround } from "./render-anvil.js";

function toonRect(g, x, y, w, h, r, fill, outline = 3) {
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

// Куда смотрит машина на рельсах: у хоста — railAngle, у гостя — по ходу (снимок шлёт только прицел башни)
function headingOf(actor) {
  if (actor.railAngle != null && !actor.samples) return actor.railAngle;
  const prev = actor.wastesPrev;
  if (prev) {
    const dx = actor.x - prev.x;
    const dy = actor.y - prev.y;
    if (Math.hypot(dx, dy) > 0.6) actor.wastesAngle = Math.atan2(dy, dx);
  }
  actor.wastesPrev = { x: actor.x, y: actor.y };
  return actor.wastesAngle ?? actor.railAngle ?? 0;
}

// Вагон: бронеплатформа на двух тележках, сверху — башня с пушкой (drawTurret)
export function drawTrainCar(g, actor, drawTurret) {
  const flashing = actor.hitFlash > 0;
  const angle = headingOf(actor);
  g.save();
  g.translate(actor.x, actor.y);
  g.rotate(angle);
  g.fillStyle = "rgba(0,0,0,.3)";
  g.fillRect(-48, -22, 104, 52);
  for (const bogie of [-32, 32]) toonRect(g, bogie - 14, -27, 28, 54, 5, "#3a3330", 2.5);
  toonRect(g, -52, -24, 104, 48, 7, flashing ? "#ffffff" : "#8a5a3a");
  g.fillStyle = flashing ? "#ffffff" : "#6e452c";
  for (const x of [-40, -14, 12, 38]) g.fillRect(x - 3, -20, 6, 40);
  g.strokeStyle = "#e3b24a";
  g.lineWidth = 3;
  g.strokeRect(-46, -18, 92, 36);
  g.restore();
  drawTurret(actor);
}

// Паровоз: длинный бронированный котёл, будка, труба с дымом и прожектор; на будке — пушка
export function drawTrainLoco(g, actor, time, drawTurret) {
  const flashing = actor.hitFlash > 0;
  const angle = headingOf(actor);
  g.save();
  g.translate(actor.x, actor.y);
  g.rotate(angle);
  g.fillStyle = "rgba(0,0,0,.32)";
  g.fillRect(-60, -24, 132, 58);
  for (const bogie of [-40, 0, 40]) toonRect(g, bogie - 13, -30, 26, 60, 5, "#2f2a28", 2.5);
  toonRect(g, -66, -27, 132, 54, 10, flashing ? "#ffffff" : "#5d4a6e");
  toonRect(g, -20, -22, 84, 44, 18, flashing ? "#ffffff" : "#7a6390");
  for (const x of [0, 22, 44]) {
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, -22);
    g.lineTo(x, 22);
    g.stroke();
  }
  toonRect(g, -62, -22, 36, 44, 5, flashing ? "#ffffff" : "#463757");
  toonCircle(g, 46, 0, 9, "#2a2230", 2.5);
  // Прожектор на носу
  g.fillStyle = "rgba(255,240,170," + (0.7 + Math.sin(time * 5) * 0.2) + ")";
  g.beginPath();
  g.arc(66, 0, 6, 0, Math.PI * 2);
  g.fill();
  // Метка «Пастуха»: три рога
  g.strokeStyle = "#e3b24a";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(14, -10);
  g.lineTo(24, 0);
  g.lineTo(14, 10);
  g.stroke();
  g.restore();
  // Дым из трубы
  for (let index = 0; index < 4; index += 1) {
    const k = ((time * 0.8 + index / 4) % 1);
    const back = 46 - k * 70;
    g.fillStyle = "rgba(60,55,60," + (0.45 * (1 - k)) + ")";
    g.beginPath();
    g.arc(actor.x + Math.cos(angle) * back, actor.y + Math.sin(angle) * back - k * 20, 8 + k * 16, 0, Math.PI * 2);
    g.fill();
  }
  drawTurret(actor);
}

// «Бархан»: огромный пескоход — корпус под песочной бронёй, рубка, две пушки на палубе, светящееся ядро
export function drawBarkhan(g, actor, time) {
  const flashing = actor.hitFlash > 0;
  const angle = Math.atan2(actor.aimY || 0, actor.aimX || 1);
  g.save();
  g.translate(actor.x, actor.y);
  g.rotate(angle);
  g.fillStyle = "rgba(0,0,0,.33)";
  g.fillRect(-118, -58, 250, 132);
  toonRect(g, -124, -62, 248, 124, 22, flashing ? "#ffffff" : "#b08a54", 4);
  // Броневые листы
  g.strokeStyle = "rgba(60,40,20,.45)";
  g.lineWidth = 3;
  for (const x of [-80, -36, 8, 52]) {
    g.beginPath();
    g.moveTo(x, -58);
    g.lineTo(x, 58);
    g.stroke();
  }
  // Нос — ковш, разгребающий песок
  g.fillStyle = flashing ? "#ffffff" : "#8a6a3c";
  g.beginPath();
  g.moveTo(118, -58);
  g.lineTo(150, -40);
  g.lineTo(150, 40);
  g.lineTo(118, 58);
  g.closePath();
  g.fill();
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 4;
  g.stroke();
  // Рубка и ядро
  toonRect(g, -100, -34, 64, 68, 10, flashing ? "#ffffff" : "#6e5636");
  const pulse = 0.6 + Math.sin(time * 4) * 0.25;
  g.fillStyle = "rgba(255,120,60," + pulse + ")";
  g.beginPath();
  g.arc(-10, 0, 22, 0, Math.PI * 2);
  g.fill();
  toonCircle(g, -10, 0, 13, "#ffd27a", 3);
  // Палубные пушки
  for (const [x, y] of [[50, -30], [50, 30]]) {
    toonCircle(g, x, y, 16, "#5b4a32", 3);
    toonRect(g, x, y - 5, 34, 10, 3, "#3b3024", 2.5);
  }
  g.restore();
  // Песок из-под ковша
  for (let index = 0; index < 5; index += 1) {
    const k = (time * 1.3 + index / 5) % 1;
    const side = index % 2 ? 1 : -1;
    const fx = 150 + k * 20;
    const fy = side * (40 + k * 50);
    g.fillStyle = "rgba(210,180,120," + (0.5 * (1 - k)) + ")";
    g.beginPath();
    g.arc(actor.x + Math.cos(angle) * fx - Math.sin(angle) * fy, actor.y + Math.sin(angle) * fx + Math.cos(angle) * fy, 10 + k * 18, 0, Math.PI * 2);
    g.fill();
  }
}

// Гусеница «Бархана»: длинная лента с катками, траки бегут
export function drawBarkhanTrack(g, actor, time) {
  const flashing = actor.hitFlash > 0;
  const angle = Math.atan2(actor.aimY || 0, actor.aimX || 1);
  g.save();
  g.translate(actor.x, actor.y);
  g.rotate(angle);
  toonRect(g, -118, -20, 236, 40, 18, flashing ? "#ffffff" : "#2f2b28", 4);
  g.fillStyle = flashing ? "#ffffff" : "#57504a";
  const shift = (time * 30) % 18;
  for (let x = -110 + shift; x < 110; x += 18) g.fillRect(x, -18, 7, 36);
  for (const x of [-84, -42, 0, 42, 84]) toonCircle(g, x, 0, 11, "#8a7f72", 2.5);
  // Чем меньше брони — тем больше огня
  const hurt = 1 - actor.health / actor.maxHealth;
  if (hurt > 0.4) {
    g.fillStyle = "rgba(255,140,40," + (0.3 + Math.sin(time * 12) * 0.15) + ")";
    g.beginPath();
    g.arc(-30, 0, 14 + hurt * 10, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// Зеркало-ловушка: вогнутая тарелка на опоре, по ней бегает блик; перед ударом разгорается
export function drawMirror(g, actor, time, hits) {
  const flashing = actor.hitFlash > 0;
  const { x, y } = actor;
  const aiming = hits.some((hit) => hit.kind === "sun" && !hit.hit && Math.hypot(hit.sx - x, hit.sy - y) < 4);
  g.fillStyle = "rgba(0,0,0,.3)";
  g.beginPath();
  g.ellipse(x + 8, y + 14, 40, 22, 0, 0, Math.PI * 2);
  g.fill();
  toonRect(g, x - 6, y - 4, 12, 28, 3, "#5c5146", 2.5);
  toonCircle(g, x, y - 6, 34, flashing ? "#ffffff" : "#b9c7cf", 3.5);
  toonCircle(g, x, y - 6, 24, flashing ? "#ffffff" : "#dfe9ee", 2);
  const glint = (time * 0.6 + x * 0.001) % 1;
  g.fillStyle = "rgba(255,255,255,.85)";
  g.beginPath();
  g.ellipse(x - 14 + glint * 28, y - 16 + glint * 12, 6, 3, -0.6, 0, Math.PI * 2);
  g.fill();
  if (aiming) {
    g.fillStyle = "rgba(255,240,150," + (0.35 + Math.sin(time * 20) * 0.2) + ")";
    g.beginPath();
    g.arc(x, y - 6, 44, 0, Math.PI * 2);
    g.fill();
  }
}

// Удары на земле: камни — как обвал «Наковальни»; солнечное пятно — жёлтый круг, сжимается, потом вспышка
export function drawWastesHitsGround(g, hits, now) {
  drawRockfallGround(g, hits.filter((hit) => hit.kind === "rock"), now);
  for (const hit of hits) {
    if (hit.kind !== "sun") continue;
    const age = now - hit.at;
    if (age < HIT.warn) {
      const k = age / HIT.warn;
      g.fillStyle = "rgba(255,230,120," + (0.12 + k * 0.3) + ")";
      g.beginPath();
      g.arc(hit.x, hit.y, HIT.radius, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(255,250,200,.9)";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(hit.x, hit.y, HIT.radius * (1 - k * 0.8), 0, Math.PI * 2);
      g.stroke();
    } else {
      const k = Math.min(1, (age - HIT.warn) / HIT.dust);
      g.fillStyle = "rgba(60,40,20," + (0.4 * (1 - k)) + ")";
      g.beginPath();
      g.arc(hit.x, hit.y, HIT.radius * 0.8, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// Над танками: падающий камень и пыль; луч зеркала — от тарелки к пятну, густеет к удару, вспышка
export function drawWastesHitsAir(g, hits, now) {
  drawRockfallAir(g, hits.filter((hit) => hit.kind === "rock"), now);
  for (const hit of hits) {
    if (hit.kind !== "sun") continue;
    const age = now - hit.at;
    if (age < HIT.warn + 0.25) {
      const k = Math.min(1, age / HIT.warn);
      g.strokeStyle = "rgba(255,245,190," + (0.15 + k * 0.6) + ")";
      g.lineWidth = 2 + k * 8;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(hit.sx, hit.sy - 6);
      g.lineTo(hit.x, hit.y);
      g.stroke();
    }
    const flash = age - HIT.warn;
    if (flash > 0 && flash < 0.35) {
      g.fillStyle = "rgba(255,255,230," + (0.8 * (1 - flash / 0.35)) + ")";
      g.beginPath();
      g.arc(hit.x, hit.y, HIT.radius * (1 + flash * 2), 0, Math.PI * 2);
      g.fill();
    }
  }
}
