// --- РИСОВАНИЕ НОЧНОГО ЛЕСА (новый финал «Рождества», сцена 5, js/boiler.js) ---
// Поляна в лесу за Звонцом ночью, вид сверху: лунный свет посреди поляны, вокруг темнота; посередине — Старшая
// ёлка (стена kind "elderTree": ствол не пропускает, ветви — под танками), на ней тёмные шарики гирлянд и звезда
// (lit 0…1 — сколько огней горит: в конце сцены ёлка вспыхивает). Поверх всего — ночная темнота к краям кадра.
// Свечи вокруг ёлки (game.puzzle[1…]: 0 — не горит, 0…1 — зажигается, 1 — горит) и шевелящиеся сугробы, откуда
// сейчас вылезет снеговик (метки game.lasers с steam: "drift"). Метель (game.blizzard): всё тонет в снежной мгле,
// видно только у фар танков, горящих свечей, котла и вспышек; поверх летят косые полосы снега.
import { TOON_OUTLINE } from "./config.js";

const TIERS = [
  { r: 1, points: 11, fill: "#173a2e" },
  { r: 0.78, points: 10, fill: "#1d4636" },
  { r: 0.56, points: 9, fill: "#235340" },
  { r: 0.34, points: 7, fill: "#2a604a" }
];
const BULB_COLORS = ["#ff5a4f", "#ffd15f", "#7dffb0", "#59baff", "#ff9fe0"];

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

// Пол: ночь на всю карту, лунное пятно на поляне
export function drawForestFloor(g, map, layout) {
  g.fillStyle = "rgba(8,14,40,.58)";
  g.fillRect(0, 0, map.width, map.height);
  const moon = layout.moon;
  const light = g.createRadialGradient(moon.x, moon.y, 0, moon.x, moon.y, moon.r);
  light.addColorStop(0, "rgba(200,220,255,.32)");
  light.addColorStop(0.6, "rgba(190,210,255,.16)");
  light.addColorStop(1, "rgba(190,210,255,0)");
  g.fillStyle = light;
  g.beginPath();
  g.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
  g.fill();
}

// Ярус ёлки сверху: звезда с острыми лапами и снегом на кончиках
function tier(g, x, y, radius, points, fill, turn) {
  g.beginPath();
  for (let index = 0; index <= points * 2; index += 1) {
    const angle = turn + index * Math.PI / points;
    const r = index % 2 === 0 ? radius : radius * 0.72;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (index === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  g.fillStyle = "rgba(235,243,252,.85)";
  for (let index = 0; index < points; index += 1) {
    const angle = turn + index * 2 * Math.PI / points;
    g.beginPath();
    g.arc(x + Math.cos(angle) * radius * 0.88, y + Math.sin(angle) * radius * 0.88, radius * 0.07, 0, Math.PI * 2);
    g.fill();
  }
}

// Старшая ёлка: wall — её ствол (центр — середина стены), ветви радиусом tree.r; lit — доля горящих огней
export function drawElderTree(g, wall, tree, lit, time) {
  const x = wall.x + wall.w / 2;
  const y = wall.y + wall.h / 2;
  const radius = tree.r;
  // Тень на снегу
  g.fillStyle = "rgba(5,10,30,.4)";
  g.beginPath();
  g.ellipse(x + 30, y + 40, radius * 1.05, radius * 0.95, 0, 0, Math.PI * 2);
  g.fill();
  TIERS.forEach((spec, index) => tier(g, x, y, radius * spec.r, spec.points, spec.fill, index * 0.37));
  // Гирлянды кольцами по ярусам: тёмное стекло; горящие — с ореолом. Загораются от краёв (от нижних веток) к звезде
  const rings = [0.86, 0.64, 0.44];
  const total = rings.reduce((sum, ring) => sum + Math.round(18 * ring), 0);
  let bulb = 0;
  for (const ring of rings) {
    const count = Math.round(18 * ring);
    for (let index = 0; index < count; index += 1) {
      const angle = index * 2 * Math.PI / count + ring * 3;
      const bx = x + Math.cos(angle) * radius * ring;
      const by = y + Math.sin(angle) * radius * ring;
      const on = (bulb + 0.5) / total < lit;
      const color = BULB_COLORS[bulb % BULB_COLORS.length];
      bulb += 1;
      if (on) {
        const glow = g.createRadialGradient(bx, by, 0, bx, by, 22);
        glow.addColorStop(0, color);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = 0.55 + 0.25 * Math.sin(time * 3 + bulb);
        g.fillStyle = glow;
        g.beginPath();
        g.arc(bx, by, 22, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      }
      toonCircle(g, bx, by, 6, on ? color : "#2b3140", 2);
    }
  }
  // Звезда на макушке: погасшая — серая, горит — золотая с лучами
  const starLit = lit >= 1;
  if (starLit) {
    const glow = g.createRadialGradient(x, y, 0, x, y, 120);
    glow.addColorStop(0, "rgba(255,230,140,.8)");
    glow.addColorStop(1, "rgba(255,230,140,0)");
    g.fillStyle = glow;
    g.beginPath();
    g.arc(x, y, 120, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  for (let index = 0; index <= 10; index += 1) {
    const angle = -Math.PI / 2 + index * Math.PI / 5;
    const r = index % 2 === 0 ? 26 : 11;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (index === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = starLit ? "#ffd15f" : "#6b6f7a";
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
}

// Ночь поверх всего: к краям кадра темнее (view — видимая часть мира)
export function drawForestNight(g, view) {
  const cx = view.x + view.width / 2;
  const cy = view.y + view.height / 2;
  const radius = Math.hypot(view.width, view.height) / 2;
  const dark = g.createRadialGradient(cx, cy, radius * 0.25, cx, cy, radius);
  dark.addColorStop(0, "rgba(4,8,24,0)");
  dark.addColorStop(1, "rgba(4,8,24,.72)");
  g.fillStyle = dark;
  g.fillRect(view.x, view.y, view.width, view.height);
}

// Свечи вокруг ёлки: подсвечник в снегу; горящая — пламя и тёплый круг света; зажигается — кольцо прогресса
export function drawCandles(g, spots, states, time) {
  spots.forEach((spot, index) => {
    const value = states ? states[index + 1] || 0 : 0;
    const { x, y } = spot;
    if (value >= 1) {
      const flicker = 1 + Math.sin(time * 9 + index) * 0.06 + Math.sin(time * 23 + index * 2) * 0.03;
      const glow = g.createRadialGradient(x, y - 24, 0, x, y - 24, 170 * flicker);
      glow.addColorStop(0, "rgba(255,214,120,.55)");
      glow.addColorStop(0.5, "rgba(255,190,90,.18)");
      glow.addColorStop(1, "rgba(255,190,90,0)");
      g.fillStyle = glow;
      g.beginPath();
      g.arc(x, y - 24, 170 * flicker, 0, Math.PI * 2);
      g.fill();
    }
    // Сугробик и подсвечник
    g.fillStyle = "rgba(235,243,252,.8)";
    g.beginPath();
    g.ellipse(x, y + 6, 30, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#c9a34a";
    g.beginPath();
    g.ellipse(x, y + 2, 15, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
    // Свеча: красная с белым кантом
    g.fillStyle = "#d8404a";
    g.fillRect(x - 6, y - 26, 12, 28);
    g.strokeRect(x - 6, y - 26, 12, 28);
    g.fillStyle = "rgba(255,255,255,.75)";
    g.fillRect(x - 4, y - 24, 3, 22);
    if (value >= 1) {
      // Пламя
      const sway = Math.sin(time * 7 + index) * 2;
      g.fillStyle = "#ffb938";
      g.beginPath();
      g.ellipse(x + sway * 0.5, y - 34, 6, 10, sway * 0.04, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#fff3c4";
      g.beginPath();
      g.ellipse(x + sway * 0.5, y - 32, 3, 5, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      g.strokeStyle = "#2b3140";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y - 26);
      g.lineTo(x, y - 32);
      g.stroke();
      if (value > 0) {
        // Зажигается: золотое кольцо заполняется
        g.strokeStyle = "#ffd15f";
        g.lineWidth = 5;
        g.beginPath();
        g.arc(x, y - 10, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * value);
        g.stroke();
      }
    }
  });
}

// Сугроб шевелится: снежный холм дрожит, из него летят комья; круг — где вылезет снеговик
export function drawDriftStirs(g, stirs, time, emerge) {
  for (const stir of stirs) {
    const progress = Math.max(0, Math.min(1, 1 - stir.warn / emerge));
    const shake = Math.sin(time * 40) * 3 * (0.4 + progress);
    g.save();
    g.globalAlpha = 0.85;
    g.strokeStyle = "#e6f4ff";
    g.lineWidth = 3;
    g.setLineDash([8, 7]);
    g.lineDashOffset = -time * 30;
    g.beginPath();
    g.arc(stir.x, stir.y, stir.r, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
    g.fillStyle = "#f2f7ff";
    g.beginPath();
    g.ellipse(stir.x + shake, stir.y, 34 + progress * 10, 20 + progress * 8, 0, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
    // Комья снега разлетаются
    for (let k = 0; k < 6; k += 1) {
      const t = (time * 1.6 + k / 6) % 1;
      const angle = k * 1.05 + time;
      g.fillStyle = "rgba(255,255,255," + (0.9 * (1 - t)).toFixed(2) + ")";
      g.beginPath();
      g.arc(stir.x + Math.cos(angle) * t * 50, stir.y - t * 40 + Math.sin(angle) * t * 20, 4 + progress * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

// --- Метель ---
const MIST_RES = 0.25;
let mistCanvas = null;

// Что светит в метель: [x, y, радиус]
function blizzardLights(game) {
  const lights = [];
  for (const actor of game.actors) {
    if (!actor.alive) continue;
    if (actor.team === 0 && actor.kind === "tank") {
      // Танк и пятно фар впереди корпуса
      const angle = actor.hullAngle || 0;
      lights.push([actor.x, actor.y, 120]);
      lights.push([actor.x + Math.cos(angle) * 120, actor.y + Math.sin(angle) * 120, 140]);
    } else if (actor.kind === "boiler") lights.push([actor.x, actor.y, 120]);
  }
  const candles = game.map.forest.candles;
  candles.forEach((spot, index) => {
    if (game.puzzle && game.puzzle[index + 1] >= 1) lights.push([spot.x, spot.y - 20, 200]);
  });
  for (const bullet of game.bullets) lights.push([bullet.x, bullet.y, 50]);
  for (const effect of game.effects) {
    if (effect.type === "blast" || effect.type === "flash" || effect.type === "flame") lights.push([effect.x, effect.y, 110]);
  }
  return lights;
}

// Снежная мгла с окнами света и косые полосы снега по ветру (view — видимая часть мира)
export function drawBlizzard(g, view, game, time) {
  const storm = game.blizzard;
  if (!storm || storm.power <= 0) return;
  const power = storm.power;
  const width = Math.ceil(view.width * MIST_RES) + 2;
  const height = Math.ceil(view.height * MIST_RES) + 2;
  if (!mistCanvas) mistCanvas = document.createElement("canvas");
  if (mistCanvas.width !== width || mistCanvas.height !== height) {
    mistCanvas.width = width;
    mistCanvas.height = height;
  }
  const d = mistCanvas.getContext("2d");
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.globalCompositeOperation = "source-over";
  d.clearRect(0, 0, width, height);
  d.fillStyle = "rgba(26,34,60," + (0.9 * power).toFixed(3) + ")";
  d.fillRect(0, 0, width, height);
  d.setTransform(MIST_RES, 0, 0, MIST_RES, -view.x * MIST_RES, -view.y * MIST_RES);
  d.globalCompositeOperation = "destination-out";
  for (const [x, y, r] of blizzardLights(game)) {
    if (x < view.x - r || x > view.x + view.width + r || y < view.y - r || y > view.y + view.height + r) continue;
    const light = d.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, "rgba(0,0,0,1)");
    light.addColorStop(0.5, "rgba(0,0,0,.8)");
    light.addColorStop(1, "rgba(0,0,0,0)");
    d.fillStyle = light;
    d.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.drawImage(mistCanvas, view.x, view.y, width / MIST_RES, height / MIST_RES);
  // Косые полосы снега: летят по ветру, переносятся через край кадра
  const count = Math.round(240 * power);
  const span = view.width + 200;
  const spanY = view.height + 200;
  g.save();
  g.lineCap = "round";
  for (let index = 0; index < count; index += 1) {
    const u = (index * 0.618034) % 1;
    const v = (index * 0.7548777) % 1;
    const speed = 700 + ((index * 0.381966) % 1) * 600;
    const length = 26 + ((index * 0.2915) % 1) * 40;
    const x = view.x - 100 + ((((u * span + storm.wx * speed * time) % span) + span) % span);
    const y = view.y - 100 + ((((v * spanY + storm.wy * speed * time + 0.35 * speed * time * 0.3) % spanY) + spanY) % spanY);
    g.strokeStyle = "rgba(235,242,255," + ((0.3 + ((index * 0.137) % 1) * 0.45) * power).toFixed(3) + ")";
    g.lineWidth = 1.5 + (index % 3);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - storm.wx * length, y - storm.wy * length - length * 0.25);
    g.stroke();
  }
  g.restore();
}
