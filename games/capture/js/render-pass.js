// --- РИСОВАНИЕ ПЕРЕВАЛА (новый финал «Рождества», сцена 2, js/pass.js) ---
// Вид сбоку, ночь. Мир едет навстречу санкам отряда: всё «на земле» (шпалы, столбики, ёлки у пути) сдвигается на game.pass.dist,
// дальние слои — медленнее (параллакс): горы, огни Звонца и ёлка на площади, холмы с ельником, лес поближе. Дальние слои
// рисуются один раз в свои холсты-плитки и чуть размыты — «вдалеке». Ёлки — ярусами со снегом и гирляндами
// (paintFir); лампочки гирлянд рисуются каждый кадр поверх плиток и мигают (drawBulbs). Снег падает в два слоя: за танками и перед ними.
import { TOON_OUTLINE } from "./config.js";
import { game } from "./state.js";
import { AVAL_EDGE, CABLE_RISE, DEPOT_GATE, PASS_DECK, SLED_DECK, SLED_HALF, laneY, routeX } from "./pass.js";
import { playerColor } from "./couch.js";
import { TEXT } from "./texts.js";

const TILE = 1600;      // ширина плитки дальнего слоя, ед. мира
const TILE_RES = 0.5;   // разрешение плиток (точек на ед. мира)

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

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

// Плитка дальнего слоя: paint(g, random) рисует полосу TILE × height (ед. мира), blur — размытие в точках
function makeTile(height, blur, seed, paint, res = TILE_RES) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(TILE * res);
  canvas.height = Math.round(height * res);
  const g = canvas.getContext("2d");
  g.scale(res, res);
  paint(g, seeded(seed));
  if (!blur) return canvas;
  const soft = document.createElement("canvas");
  soft.width = canvas.width;
  soft.height = canvas.height;
  const s = soft.getContext("2d");
  s.filter = "blur(" + blur + "px)";
  // Края плитки размываем с продолжением с другой стороны — шов не виден
  for (const dx of [-canvas.width, 0, canvas.width]) s.drawImage(canvas, dx, 0);
  return soft;
}

// Плитка повторяется по x со сдвигом shift; низ плитки — на bottom (ед. мира)
function drawTiled(g, tile, view, shift, bottom, height) {
  const offset = ((shift % TILE) + TILE) % TILE;
  for (let x = view.x - offset; x < view.x + view.width; x += TILE) {
    g.drawImage(tile, x, bottom - height, TILE, height);
  }
}

// --- Новогодние ёлки ---
// Ёлка сбоку: ствол, ярусы с пушистым нижним краем (светлая левая сторона, тень справа), снег на каждом ярусе,
// гирлянда-провод с лампочками (их место — в bulbs: { x, y, color, phase }; рисует drawBulbs), звезда.
// look: { tone, light, shade, snow, wire, star } — цвета; garland — вешать ли гирлянду
const FIR_LOOK = { tone: "#1f5440", light: "#2f7257", shade: "#163c2f", snow: "rgba(238,245,253,.95)", wire: "rgba(40,30,20,.75)", star: "#ffd84f" };
const BULB_COLORS = ["#ff5a4f", "#ffd15f", "#7dffb0", "#69c5ff", "#ff9fe0"];

function paintFir(g, x, base, h, random, look, garland, bulbs) {
  const tiers = h > 70 ? 5 : h > 40 ? 4 : 3;
  const width = h * (0.34 + random() * 0.08);
  const trunk = h * 0.07;
  g.fillStyle = "#3b2a22";
  g.fillRect(x - trunk / 2, base - h * 0.14, trunk, h * 0.14);
  const step = (h * 0.84) / tiers;
  const shapes = [];
  for (let tier = 0; tier < tiers; tier += 1) {
    const top = base - h + tier * step * 0.95;
    const bottom = top + step * 1.55;
    const half = width * (0.3 + 0.7 * (tier + 1) / tiers);
    shapes.push({ top, bottom, half });
  }
  // Снизу вверх: верхний ярус ложится на нижний
  for (let tier = tiers - 1; tier >= 0; tier -= 1) {
    const { top, bottom, half } = shapes[tier];
    const lobes = Math.max(2, Math.round(half / (h * 0.09)));
    const dip = h * 0.035;
    const edge = (path) => {
      // Пушистый край: справа налево полукружиями
      for (let k = 0; k < lobes; k += 1) {
        const x1 = x + half - (2 * half * (k + 1)) / lobes;
        const mid = x + half - (2 * half * (k + 0.5)) / lobes;
        path.quadraticCurveTo(mid, bottom + dip, x1, bottom - (k === lobes - 1 ? 0 : dip * 0.3));
      }
    };
    g.beginPath();
    g.moveTo(x, top);
    g.quadraticCurveTo(x + half * 0.45, top + (bottom - top) * 0.55, x + half, bottom);
    edge(g);
    g.quadraticCurveTo(x - half * 0.45, top + (bottom - top) * 0.55, x, top);
    g.closePath();
    g.fillStyle = look.tone;
    g.fill();
    // Свет слева, тень справа
    g.fillStyle = look.light;
    g.beginPath();
    g.moveTo(x, top);
    g.quadraticCurveTo(x - half * 0.45, top + (bottom - top) * 0.55, x - half, bottom);
    g.lineTo(x - half * 0.35, bottom);
    g.closePath();
    g.fill();
    g.fillStyle = look.shade;
    g.beginPath();
    g.moveTo(x, top);
    g.quadraticCurveTo(x + half * 0.45, top + (bottom - top) * 0.55, x + half, bottom);
    g.lineTo(x + half * 0.3, bottom);
    g.closePath();
    g.fill();
    // Снег вдоль нижнего края яруса
    g.strokeStyle = look.snow;
    g.lineWidth = Math.max(1.5, h * 0.03);
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x + half * 0.92, bottom - dip * 0.4);
    for (let k = 0; k < lobes; k += 1) {
      const x1 = x + half - (2 * half * (k + 1)) / lobes;
      const mid = x + half - (2 * half * (k + 0.5)) / lobes;
      if (random() < 0.8) g.quadraticCurveTo(mid, bottom + dip * 0.6, x1 + (k === lobes - 1 ? half * 0.08 : 0), bottom - dip * 0.4);
      else g.moveTo(x1, bottom - dip * 0.4);
    }
    g.stroke();
    // Гирлянда: провис через ярус, лампочки по проводу
    if (garland && tier < tiers - 1 + (h > 50 ? 1 : 0)) {
      const y0 = top + (bottom - top) * 0.62;
      const left = x - half * 0.78;
      const right = x + half * 0.78;
      const sag = (bottom - top) * 0.22;
      const slope = (tier % 2 ? 1 : -1) * (bottom - top) * 0.12;
      g.strokeStyle = look.wire;
      g.lineWidth = Math.max(1, h * 0.012);
      g.beginPath();
      g.moveTo(left, y0 - slope);
      g.quadraticCurveTo(x, y0 + sag * 2, right, y0 + slope);
      g.stroke();
      const count = Math.max(3, Math.round(half / (h * 0.055)));
      for (let k = 0; k <= count; k += 1) {
        const t = k / count;
        const bx = (1 - t) * (1 - t) * left + 2 * (1 - t) * t * x + t * t * right;
        const by = (1 - t) * (1 - t) * (y0 - slope) + 2 * (1 - t) * t * (y0 + sag * 2) + t * t * (y0 + slope);
        bulbs.push({ x: bx, y: by + h * 0.012, r: Math.max(1.6, h * 0.022), color: BULB_COLORS[(k + tier) % BULB_COLORS.length], phase: random() * 6.28 });
      }
    }
  }
  // Шапка снега на макушке и звезда
  g.fillStyle = look.snow;
  g.beginPath();
  g.moveTo(x, base - h);
  g.lineTo(x + h * 0.07, base - h + h * 0.14);
  g.quadraticCurveTo(x, base - h + h * 0.18, x - h * 0.07, base - h + h * 0.14);
  g.closePath();
  g.fill();
  if (garland && look.star) {
    const r = Math.max(3, h * 0.07);
    g.fillStyle = look.star;
    g.beginPath();
    for (let k = 0; k < 10; k += 1) {
      const a = -Math.PI / 2 + k * Math.PI / 5;
      const rr = k % 2 ? r * 0.45 : r;
      g.lineTo(x + Math.cos(a) * rr, base - h - r * 0.3 + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
    bulbs.push({ x, y: base - h - r * 0.3, r: r * 0.9, color: look.star, phase: -1 });
  }
}

// Лампочки гирлянд: мигают волной, у горящих — ореол. Звезда (phase −1) горит всегда и мерцает.
// ox, oy — сдвиг (плитка), scale — во сколько раз меньше (дальние слои)
function drawBulbs(g, bulbs, time, ox = 0, oy = 0, view = null) {
  for (const bulb of bulbs) {
    const x = bulb.x + ox;
    if (view && (x < view.x - 20 || x > view.x + view.width + 20)) continue;
    const y = bulb.y + oy;
    const star = bulb.phase < 0;
    const wave = star ? 1 : Math.sin(time * 2.6 + bulb.phase + bulb.x * 0.01);
    if (wave < -0.35) {
      g.fillStyle = "rgba(60,50,60,.8)";
      g.beginPath();
      g.arc(x, y, bulb.r * 0.8, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    const glow = star ? 0.16 + Math.sin(time * 4 + bulb.x) * 0.06 : 0.22 + wave * 0.1;
    g.globalAlpha = glow;
    g.fillStyle = bulb.color;
    g.beginPath();
    g.arc(x, y, bulb.r * (star ? 1.7 : 2.6), 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    if (star) continue;
    g.beginPath();
    g.arc(x, y, bulb.r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.75)";
    g.beginPath();
    g.arc(x - bulb.r * 0.3, y - bulb.r * 0.3, bulb.r * 0.35, 0, Math.PI * 2);
    g.fill();
  }
}

// Лампочки плитки — там же, где плитка (drawTiled)
function drawTiledBulbs(g, bulbs, view, shift, bottom, height, time) {
  const offset = ((shift % TILE) + TILE) % TILE;
  for (let x = view.x - offset; x < view.x + view.width; x += TILE) drawBulbs(g, bulbs, time, x, bottom - height, view);
}

// --- Дальние слои ---
const MOUNTAINS_H = 460;
const HILLS_H = 170;
const FOREST_H = 230;
const TOWN_W = 900;
const TOWN_H = 300;
let tiles = null;

function buildTiles() {
  const hillBulbs = [];
  const forestBulbs = [];
  const mountains = makeTile(MOUNTAINS_H, 2.5, 71, (g, random) => {
    // Два ряда хребтов: дальний бледнее
    for (const [tone, cap, base, peak] of [["#2b3558", "#9fb0cf", 0, 1], ["#1f2846", "#c8d6ea", 90, 0.8]]) {
      const points = [];
      for (let x = 0; x <= TILE; x += 80 + random() * 60) points.push([x, MOUNTAINS_H - base - (120 + random() * 280) * peak]);
      points[points.length - 1][0] = TILE;
      points[points.length - 1][1] = points[0][1]; // плитка замыкается
      g.beginPath();
      g.moveTo(0, MOUNTAINS_H);
      for (const [x, y] of points) g.lineTo(x, y);
      g.lineTo(TILE, MOUNTAINS_H);
      g.closePath();
      g.fillStyle = tone;
      g.fill();
      // Снежные шапки на вершинах
      g.fillStyle = cap;
      for (let index = 1; index < points.length - 1; index += 1) {
        const [x, y] = points[index];
        const [px, py] = points[index - 1];
        const [nx, ny] = points[index + 1];
        if (y > py || y > ny) continue;
        const k = 0.28;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (nx - x) * k, y + (ny - y) * k);
        g.lineTo(x + (nx - x) * k * 0.5, y + (ny - y) * k + 10);
        g.lineTo(x + (px - x) * k * 0.4, y + (py - y) * k + 6);
        g.lineTo(x + (px - x) * k, y + (py - y) * k);
        g.closePath();
        g.fill();
      }
    }
  });
  const hills = makeTile(HILLS_H, 1.2, 93, (g, random) => {
    g.fillStyle = "#26324f";
    g.beginPath();
    g.moveTo(0, HILLS_H);
    for (let x = 0; x <= TILE; x += 40) g.lineTo(x, 70 + Math.sin(x / TILE * Math.PI * 4) * 22 + Math.sin(x / TILE * Math.PI * 10) * 8);
    g.lineTo(TILE, HILLS_H);
    g.closePath();
    g.fill();
    // Ельник по гребню: далёкие ёлки ярусами, на некоторых — огоньки
    const look = { tone: "#1d2c48", light: "#26395a", shade: "#17223a", snow: "rgba(200,216,240,.6)", wire: "rgba(0,0,0,0)", star: null };
    for (let x = 10; x < TILE - 10; x += 14 + random() * 22) {
      const top = 70 + Math.sin(x / TILE * Math.PI * 4) * 22 + Math.sin(x / TILE * Math.PI * 10) * 8;
      paintFir(g, x, top + 6, 30 + random() * 40, random, look, random() < 0.25, hillBulbs);
    }
  });
  // Лес поближе: два ряда ёлок, в переднем почти все в гирляндах, у самых высоких — звёзды
  const forest = makeTile(FOREST_H, 0.5, 57, (g, random) => {
    const back = { tone: "#1b3a3a", light: "#24504a", shade: "#142c2e", snow: "rgba(215,228,245,.8)", wire: "rgba(20,20,30,.6)", star: "#ffd84f" };
    for (let x = 0; x < TILE; x += 26 + random() * 30) paintFir(g, x, FOREST_H - 30, 70 + random() * 60, random, back, random() < 0.35, forestBulbs);
    // Снежный вал у подножия
    g.fillStyle = "#8fa2bd";
    g.beginPath();
    g.moveTo(0, FOREST_H);
    for (let x = 0; x <= TILE; x += 50) g.lineTo(x, FOREST_H - 30 + Math.sin(x * 0.02) * 5);
    g.lineTo(TILE, FOREST_H);
    g.closePath();
    g.fill();
    for (let x = 20; x < TILE - 20; x += 50 + random() * 70) paintFir(g, x, FOREST_H - 4, 90 + random() * 90, random, FIR_LOOK, random() < 0.8, forestBulbs);
  }, 1);
  const stars = makeTile(500, 0, 11, (g, random) => {
    for (let index = 0; index < 110; index += 1) {
      g.fillStyle = "rgba(255,255,255," + (0.3 + random() * 0.6).toFixed(2) + ")";
      g.beginPath();
      g.arc(random() * TILE, random() * 500, 1 + random() * 1.8, 0, Math.PI * 2);
      g.fill();
    }
  });
  tiles = { mountains, hills, forest, stars, hillBulbs, forestBulbs, town: buildTown() };
}

// Звонец вдали: дома с тёплыми окнами, колокольня, большая ёлка на площади (огоньки мигают поверх — drawTownLights)
const TREE_X = 470;
function buildTown() {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(TOWN_W * TILE_RES);
  canvas.height = Math.round(TOWN_H * TILE_RES);
  const g = canvas.getContext("2d");
  g.scale(TILE_RES, TILE_RES);
  const random = seeded(5);
  // Холм, на котором город
  g.fillStyle = "#24304c";
  g.beginPath();
  g.moveTo(0, TOWN_H);
  g.quadraticCurveTo(TOWN_W / 2, TOWN_H - 120, TOWN_W, TOWN_H);
  g.fill();
  for (let x = 60; x < TOWN_W - 60; x += 46 + random() * 20) {
    if (Math.abs(x - TREE_X) < 60) continue;
    const ground = TOWN_H - 120 * (1 - ((x - TOWN_W / 2) / (TOWN_W / 2)) ** 2) * 0.5 - 4;
    const w = 34 + random() * 18;
    const h = 26 + random() * 24;
    g.fillStyle = "#3a3f5c";
    g.fillRect(x, ground - h, w, h);
    g.fillStyle = "#dfe8f4";
    g.beginPath();
    g.moveTo(x - 5, ground - h);
    g.lineTo(x + w / 2, ground - h - 16);
    g.lineTo(x + w + 5, ground - h);
    g.closePath();
    g.fill();
    g.fillStyle = "#ffcf6b";
    for (let wx = x + 6; wx < x + w - 8; wx += 12) if (random() < 0.7) g.fillRect(wx, ground - h + 8, 6, 7);
  }
  // Колокольня
  g.fillStyle = "#43476a";
  g.fillRect(640, 120, 30, 130);
  g.fillStyle = "#ffd15f";
  g.beginPath();
  g.moveTo(632, 122);
  g.lineTo(655, 80);
  g.lineTo(678, 122);
  g.closePath();
  g.fill();
  // Большая ёлка
  g.fillStyle = "#1e5a3a";
  for (let tier = 0; tier < 4; tier += 1) {
    const top = 60 + tier * 38;
    const half = 28 + tier * 16;
    g.beginPath();
    g.moveTo(TREE_X, top);
    g.lineTo(TREE_X + half, top + 56);
    g.lineTo(TREE_X - half, top + 56);
    g.closePath();
    g.fill();
  }
  // Сильнее размыть — «вдалеке»
  const soft = document.createElement("canvas");
  soft.width = canvas.width;
  soft.height = canvas.height;
  const s = soft.getContext("2d");
  s.filter = "blur(1.4px)";
  s.drawImage(canvas, 0, 0);
  return soft;
}

const TOWN_SCALE = 0.6; // город далеко — мельче гор
function drawTown(g, left, bottom, time) {
  g.save();
  g.translate(left, bottom);
  g.scale(TOWN_SCALE, TOWN_SCALE);
  g.translate(-left, -bottom);
  const top = bottom - TOWN_H;
  // Тёплое зарево над городом
  const glow = g.createRadialGradient(left + TREE_X, top + 170, 10, left + TREE_X, top + 170, 330);
  glow.addColorStop(0, "rgba(255,190,110,.28)");
  glow.addColorStop(1, "rgba(255,190,110,0)");
  g.fillStyle = glow;
  g.fillRect(left + TREE_X - 330, top - 160, 660, 500);
  g.drawImage(tiles.town, left, top, TOWN_W, TOWN_H);
  // Огоньки на ёлке и звезда — мигают
  const bulbs = ["#ff5a4f", "#ffd15f", "#7dffb0", "#69c5ff"];
  for (let index = 0; index < 22; index += 1) {
    const tier = index % 4;
    const t = ((index * 0.618) % 1) * 2 - 1;
    const half = 28 + tier * 16;
    const x = left + TREE_X + t * half * 0.8;
    const y = top + 60 + tier * 38 + 40 + Math.abs(t) * 10;
    const on = Math.sin(time * 3 + index * 1.7) > -0.2;
    if (!on) continue;
    g.fillStyle = bulbs[index % 4];
    g.beginPath();
    g.arc(x, y, 2.6, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#ffe27a";
  g.beginPath();
  for (let k = 0; k < 10; k += 1) {
    const r = k % 2 ? 4 : 10;
    const a = -Math.PI / 2 + k * Math.PI / 5;
    g.lineTo(left + TREE_X + Math.cos(a) * r, top + 52 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.restore();
}

// --- Колея: рельс и шпалы, которые едут ---
function drawTrack(g, view, y, shift, gap, sleeper, rail) {
  const offset = ((shift % gap) + gap) % gap;
  g.fillStyle = sleeper;
  for (let x = view.x - offset - gap; x < view.x + view.width + gap; x += gap) g.fillRect(x, y + 3, gap * 0.45, 9);
  g.fillStyle = rail;
  g.fillRect(view.x - 10, y - 4, view.width + 20, 7);
  g.fillStyle = "rgba(255,255,255,.35)";
  g.fillRect(view.x - 10, y - 4, view.width + 20, 2);
}

// Придорожные столбики и ёлочки между колеями: «по земле» — едут с полной скоростью
// В туннеле и над пропастью придорожных ёлок и столбиков нет
function hiddenSpan(map, dist, x) {
  const route = map.pass.route;
  const at = x + dist;
  if (route.chasm && at > route.chasm.from - 60 && at < route.chasm.to + 60) return true;
  return (route.tunnels || []).some((tunnel) => at > tunnel.from && at < tunnel.to);
}

function drawRoadside(g, view, map, shift, time) {
  const STEP = 260;
  const first = Math.floor((view.x + shift) / STEP) - 1;
  const last = Math.ceil((view.x + view.width + shift) / STEP) + 1;
  for (let index = first; index <= last; index += 1) {
    const random = seeded(index * 977 + 13);
    const x = index * STEP - shift + random() * 120;
    const roll = random();
    if (hiddenSpan(map, shift, x)) continue;
    const base = map.pass.farY + 70 + random() * 50;
    if (roll < 0.6) {
      // Ёлочка в снегу, чаще — в гирлянде; иногда рядом вторая, поменьше
      const bulbs = [];
      const h = 56 + random() * 44;
      const festive = random() < 0.75;
      if (random() < 0.45) paintFir(g, x + 34 + random() * 16, base - 6, h * 0.62, random, FIR_LOOK, random() < 0.5, bulbs);
      g.fillStyle = "rgba(235,243,252,.8)";
      g.beginPath();
      g.ellipse(x, base, h * 0.42, 9, 0, Math.PI, 0);
      g.fill();
      paintFir(g, x, base, h, random, FIR_LOOK, festive, bulbs);
      drawBulbs(g, bulbs, time);
    } else if (roll < 0.8) {
      // Верстовой столбик
      g.fillStyle = "#e9eef5";
      g.fillRect(x - 4, base - 40, 8, 40);
      g.fillStyle = "#b8383f";
      g.fillRect(x - 4, base - 40, 8, 8);
      g.fillRect(x - 4, base - 24, 8, 8);
    } else {
      // Сугроб
      g.fillStyle = "rgba(225,236,248,.75)";
      g.beginPath();
      g.ellipse(x, base, 40 + random() * 30, 12, 0, Math.PI, 0);
      g.fill();
    }
  }
}

// Весь фон перевала: небо, звёзды, горы, Звонец, холмы, соседняя колея, поле, наша колея
export function drawPassBackdrop(g, map, view, pass, time) {
  if (!tiles) buildTiles();
  const { farY, floorY } = map.pass;
  const dist = pass ? pass.dist : 0;
  const top = view.y - 20;
  const bottom = view.y + view.height + 20;
  const sky = g.createLinearGradient(0, top, 0, farY);
  sky.addColorStop(0, "#0b1030");
  sky.addColorStop(0.7, "#1d2050");
  sky.addColorStop(1, "#3a2f5e");
  g.fillStyle = sky;
  g.fillRect(view.x - 20, top, view.width + 40, farY - top + 40);
  drawTiled(g, tiles.stars, view, dist * 0.005, farY - 120, 500);
  drawTiled(g, tiles.mountains, view, dist * 0.03, farY - 30, MOUNTAINS_H);
  // Звонец уплывает влево и пропадает
  const townLeft = view.x + 120 - dist * 0.025;
  if (townLeft + TOWN_W * TOWN_SCALE > view.x - 40) drawTown(g, townLeft, farY - 20, time);
  drawTiled(g, tiles.hills, view, dist * 0.12, farY + 6, HILLS_H);
  drawTiledBulbs(g, tiles.hillBulbs, view, dist * 0.12, farY + 6, HILLS_H, time);
  drawTiled(g, tiles.forest, view, dist * 0.3, farY + 4, FOREST_H);
  drawTiledBulbs(g, tiles.forestBulbs, view, dist * 0.3, farY + 4, FOREST_H, time);
  if (pass) drawTunnelBack(g, map, view, pass);
  // Соседняя колея на насыпи
  const bank = g.createLinearGradient(0, farY, 0, farY + 60);
  bank.addColorStop(0, "#c9d6e6");
  bank.addColorStop(1, "#8193ad");
  g.fillStyle = bank;
  g.fillRect(view.x - 20, farY - 2, view.width + 40, 62);
  drawTrack(g, view, farY, dist, 52, "#4a3b33", "#5e6b7e");
  // Поле между колеями: снег в ночи
  const field = g.createLinearGradient(0, farY + 60, 0, floorY);
  field.addColorStop(0, "#7487a3");
  field.addColorStop(1, "#a9b9cf");
  g.fillStyle = field;
  g.fillRect(view.x - 20, farY + 58, view.width + 40, floorY - farY - 56);
  drawRoadside(g, view, map, dist, time);
  // Наша колея и насыпь
  const near = g.createLinearGradient(0, floorY, 0, bottom);
  near.addColorStop(0, "#dfe8f3");
  near.addColorStop(0.25, "#9fb0c8");
  near.addColorStop(1, "#4b5a74");
  g.fillStyle = near;
  g.fillRect(view.x - 20, floorY, view.width + 40, Math.max(0, bottom - floorY));
  // Колеи отряда: по одной на танк, дальние — выше (ближняя — floorY)
  const lanes = pass ? pass.lanes || 1 : 1;
  for (let lane = lanes - 1; lane >= 1; lane -= 1) {
    const y = laneY(map, lane);
    g.fillStyle = "rgba(225,236,248,.55)";
    g.fillRect(view.x - 20, y - 2, view.width + 40, 16);
    drawTrack(g, view, y, dist, 56, "#5a4636", "#6f7c90");
  }
  drawTrack(g, view, floorY, dist, 64, "#5a4636", "#6f7c90");
  if (pass) {
    drawChasm(g, map, view, pass);
    drawDepotInside(g, map, view, pass, time);
  }
  drawSnow(g, view, time, dist, 0.5, 70);
}

// Падающий снег: depth 0…1 (дальше — мельче и медленнее), count — хлопьев на экран
export function drawSnow(g, view, time, dist, depth, count) {
  const random = seeded(Math.round(depth * 1000) + 7);
  g.fillStyle = "rgba(255,255,255," + (0.45 + depth * 0.4).toFixed(2) + ")";
  const w = view.width + 80;
  const h = view.height + 80;
  for (let index = 0; index < count; index += 1) {
    const fall = 40 + random() * 60 * depth;
    const drift = (dist * (0.2 + depth * 0.6) + time * 20) % w;
    const x = view.x - 40 + ((random() * w - drift) % w + w) % w;
    const y = view.y - 40 + (random() * h + time * fall) % h;
    const r = (1 + random() * 1.8) * (0.6 + depth);
    g.beginPath();
    g.arc(x + Math.sin(time * 1.3 + index) * 6, y, r, 0, Math.PI * 2);
    g.fill();
  }
}

// --- Санки отряда: у каждого танка свои, на носу нарисован снегирь; борт — цвета игрока ---
// Рисуются под танком: настил — у низа танка, полозья — на SLED_DECK ниже
export function drawSleds(g, time) {
  for (const actor of game.actors) {
    if (!actor.alive || actor.team !== 0 || actor.kind !== "tank") continue;
    const x = actor.renderX ?? actor.x;
    const deck = (actor.renderY ?? actor.y) + actor.radius;
    const ground = deck + SLED_DECK;
    const left = x - SLED_HALF;
    const right = x + SLED_HALF;
    // Полозья с загнутым носом
    g.lineWidth = 5;
    g.lineCap = "round";
    g.strokeStyle = "#c9a34a";
    g.beginPath();
    g.moveTo(left - 6, ground - 3);
    g.lineTo(right, ground - 3);
    g.quadraticCurveTo(right + 22, ground - 5, right + 18, deck - 2);
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
    // Стойки и настил: красный борт, полоса цвета игрока
    g.fillStyle = "#7a4a2a";
    for (const sx of [left + 8, x - 4, right - 16]) g.fillRect(sx, deck + 6, 7, ground - deck - 8);
    toonBox(g, left, deck - 2, right - left, 11, 4, "#b8383f", 2.5);
    g.fillStyle = actor.human ? playerColor(actor) : "#ffd15f";
    g.fillRect(left + 4, deck + 4, right - left - 8, 2.5);
    // Снегирь на носу: серая спинка, красная грудка
    toonCircle(g, right + 4, deck - 6, 7, "#e2504a", 2);
    toonCircle(g, right + 1, deck - 10, 5, "#5d6270", 2);
    // Фонарик и свет вперёд
    const lampX = right + 14;
    const lampY = deck + 2;
    const beam = g.createLinearGradient(lampX, 0, lampX + 260, 0);
    beam.addColorStop(0, "rgba(255,236,170,.28)");
    beam.addColorStop(1, "rgba(255,236,170,0)");
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(lampX, lampY - 4);
    g.lineTo(lampX + 260, lampY - 34);
    g.lineTo(lampX + 260, ground + 16);
    g.lineTo(lampX, lampY + 4);
    g.closePath();
    g.fill();
    toonCircle(g, lampX, lampY, 4.5, "#fff3c4", 1.5);
    // Сани чуть подпрыгивают на стыках — снежная пыль из-под полозьев
    const puff = (time * 3 + x * 0.01) % 1;
    g.fillStyle = "rgba(255,255,255," + (0.5 * (1 - puff)).toFixed(2) + ")";
    g.beginPath();
    g.arc(left - 8 - puff * 30, ground - 6 - puff * 10, 5 + puff * 6, 0, Math.PI * 2);
    g.fill();
  }
}

// --- Поезд «Бубенчика» по соседней колее и то, что на нашей ---
const WAGON_W = 128;
const WAGON_H = 56;

function drawWheels(g, cx, bottom, half, spin) {
  for (const dx of [-half, half]) {
    toonCircle(g, cx + dx, bottom - 8, 11, "#3a3f49", 2.5);
    g.strokeStyle = "#9aa4b2";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx + dx + Math.cos(spin) * 8, bottom - 8 + Math.sin(spin) * 8);
    g.lineTo(cx + dx - Math.cos(spin) * 8, bottom - 8 - Math.sin(spin) * 8);
    g.stroke();
  }
}

// Ближний танк отряда — куда смотрит пушка вагона
function aimAt(actor, targets) {
  let best = null;
  for (const other of targets) {
    if (!best || Math.hypot(other.x - actor.x, other.y - actor.y) < Math.hypot(best.x - actor.x, best.y - actor.y)) best = other;
  }
  return best ? Math.atan2(best.y - actor.y, best.x - actor.x) : Math.PI;
}

function wagonBody(g, actor, time, flash) {
  const w = WAGON_W;
  const h = WAGON_H;
  const bottom = 34;
  const top = bottom - h - 10;
  toonBox(g, -w / 2, top, w, h, 6, flash ? "#ffffff" : "#2f7a4a");
  g.fillStyle = "#ffd15f";
  g.fillRect(-w / 2 + 4, top + h * 0.55, w - 8, 4);
  // Гирлянда по крыше
  const bulbs = ["#ff5a4f", "#ffd15f", "#7dffb0", "#69c5ff"];
  for (let index = 0; index < 7; index += 1) {
    const on = Math.floor(time * 3 + index + actor.x * 0.01) % 3 !== 0;
    g.fillStyle = on ? bulbs[index % 4] : "#3a3f49";
    g.beginPath();
    g.arc(-w / 2 + 10 + index * (w - 20) / 6, top + 4 + Math.sin(index / 6 * Math.PI) * 5, 3.2, 0, Math.PI * 2);
    g.fill();
  }
  return { top, bottom };
}

export function drawPassFoe(g, actor, time, ctx) {
  const flash = actor.hitFlash > 0;
  const { targets, speed, armored } = ctx;
  g.save();
  g.translate(actor.x, actor.y);
  if (actor.kind === "passLoco") drawLoco(g, actor, time, flash, speed, armored, ctx.lights !== false);
  else if (actor.kind === "passWagon") {
    const { top, bottom } = wagonBody(g, actor, time, flash);
    drawWheels(g, 0, bottom, WAGON_W / 2 - 24, time * speed / 11);
    // Сцепка вперёд
    g.fillStyle = "#3a3f49";
    g.fillRect(WAGON_W / 2, bottom - 18, 24, 6);
    // Салютная установка: короб на поворотном круге, стволы смотрят на сани
    const angle = aimAt(actor, targets);
    toonCircle(g, 0, top - 2, 13, "#b8383f", 2.5);
    g.save();
    g.translate(0, top - 4);
    g.rotate(angle);
    toonBox(g, 0, -9, 30, 18, 4, "#ffd15f", 2.5);
    g.fillStyle = TOON_OUTLINE;
    for (const dy of [-4, 4]) {
      g.beginPath();
      g.arc(28, dy, 3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  } else if (actor.kind === "rollWagon") {
    // Сорвался: наклонён, без пушки, из сцепки летят искры, колёса крутятся назад
    g.rotate(-0.08 + Math.sin(time * 9 + actor.x * 0.05) * 0.04);
    const { bottom } = wagonBody(g, actor, time, flash);
    drawWheels(g, 0, bottom, WAGON_W / 2 - 24, -time * 14);
    g.fillStyle = "#ff9f43";
    for (let index = 0; index < 4; index += 1) {
      const t = (time * 5 + index * 0.25) % 1;
      g.globalAlpha = 1 - t;
      g.fillRect(-WAGON_W / 2 - 8 - t * 30, bottom - 16 - t * 20 + index * 3, 4, 4);
    }
    g.globalAlpha = 1;
  } else if (actor.kind === "giftMine") drawGiftMine(g, time, flash);
  else if (actor.kind === "fallenFir") drawFallenFir(g, flash);
  g.restore();
}

function drawLoco(g, actor, time, flash, speed, armored, lights) {
  const bottom = 44;
  // Будка машиниста сзади, котёл впереди, труба, колокол, отвал-снегочист
  toonBox(g, -78, bottom - 92, 54, 74, 6, flash ? "#ffffff" : "#8c2f36");
  toonBox(g, -84, bottom - 100, 66, 12, 4, "#f4f8ff", 2);
  toonBox(g, -68, bottom - 80, 30, 22, 3, lights ? "#ffcf6b" : "#2a2d38", 2);
  toonBox(g, -28, bottom - 70, 96, 50, 22, flash ? "#ffffff" : "#b8383f");
  g.fillStyle = "#ffd15f";
  for (const x of [-6, 22, 50]) g.fillRect(x, bottom - 70, 4, 50);
  // Труба и дым
  toonBox(g, 30, bottom - 104, 22, 36, 4, "#3a3f49");
  toonBox(g, 24, bottom - 110, 34, 10, 3, "#3a3f49");
  for (let index = 0; index < 5; index += 1) {
    const t = (time * 0.9 + index / 5) % 1;
    g.fillStyle = "rgba(220,228,240," + (0.55 * (1 - t)).toFixed(2) + ")";
    g.beginPath();
    g.arc(41 - t * (40 + speed * 0.4), bottom - 118 - t * 60, 8 + t * 18, 0, Math.PI * 2);
    g.fill();
  }
  // Колокол на крыше будки
  const swing = Math.sin(time * 7) * 0.4;
  g.save();
  g.translate(-50, bottom - 104);
  g.rotate(swing);
  g.beginPath();
  g.moveTo(-9, 14);
  g.quadraticCurveTo(0, -6, 9, 14);
  g.closePath();
  g.fillStyle = "#ffd15f";
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  g.restore();
  // Отвал
  g.beginPath();
  g.moveTo(68, bottom - 30);
  g.lineTo(96, bottom - 2);
  g.lineTo(60, bottom - 2);
  g.closePath();
  g.fillStyle = "#5e6b7e";
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  // Фара (в туннеле «Бубенчик» её гасит)
  if (!lights) {
    toonCircle(g, 70, bottom - 50, 8, "#3a3f49", 2.5);
    drawWheels(g, -10, bottom, 46, time * speed / 11);
    return;
  }
  const beam = g.createLinearGradient(70, 0, 420, 0);
  beam.addColorStop(0, "rgba(255,240,190,.35)");
  beam.addColorStop(1, "rgba(255,240,190,0)");
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(70, bottom - 52);
  g.lineTo(420, bottom - 110);
  g.lineTo(420, bottom + 20);
  g.closePath();
  g.fill();
  toonCircle(g, 70, bottom - 50, 8, "#fff3c4", 2.5);
  drawWheels(g, -10, bottom, 46, time * speed / 11);
  // Броня, пока целы вагоны: голубое мерцание по контуру
  if (armored) {
    g.strokeStyle = "rgba(140,220,255," + (0.35 + 0.2 * Math.sin(time * 5)).toFixed(2) + ")";
    g.lineWidth = 4;
    g.setLineDash([10, 8]);
    g.lineDashOffset = -time * 30;
    roundRect(g, -92, bottom - 120, 196, 126, 24);
    g.stroke();
    g.setLineDash([]);
  }
}

function drawGiftMine(g, time, flash) {
  toonBox(g, -16, -16, 32, 32, 4, flash ? "#ffffff" : "#b8383f");
  g.fillStyle = "#ffd15f";
  g.fillRect(-3, -16, 6, 32);
  g.fillRect(-16, -3, 32, 6);
  // Бант и мигающий огонёк-взрыватель
  toonCircle(g, -6, -20, 5, "#ffd15f", 2);
  toonCircle(g, 6, -20, 5, "#ffd15f", 2);
  if (Math.floor(time * 4) % 2 === 0) toonCircle(g, 12, -12, 3.5, "#ff3b3b", 0);
}

function drawFallenFir(g, flash) {
  // Ёлка лежит поперёк пути: ствол слева, макушка справа, снег сверху
  g.fillStyle = "#6b4a2e";
  g.fillRect(-58, -1, 24, 10);
  g.fillStyle = flash ? "#ffffff" : "#2c6e4a";
  for (let k = 0; k < 4; k += 1) {
    const x = -36 + k * 22;
    const half = 30 - k * 6;
    g.beginPath();
    g.moveTo(x, 4 - half);
    g.lineTo(x + 34, 4);
    g.lineTo(x, 4 + half);
    g.closePath();
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
  g.fillStyle = "rgba(240,246,252,.9)";
  for (let k = 0; k < 4; k += 1) {
    const x = -36 + k * 22;
    const half = 30 - k * 6;
    g.beginPath();
    g.moveTo(x, 4 - half);
    g.lineTo(x + 18, 4 - half * 0.45);
    g.lineTo(x + 4, 4 - half * 0.35);
    g.closePath();
    g.fill();
  }
}


// ===== R3: туннели, лавина, пропасть с мостом и тросом, депо =====
const ceilingY = (map) => map.pass.farY - 190; // свод туннеля
const visible = (view, x1, x2) => x2 > view.x - 60 && x1 < view.x + view.width + 60;

// Задняя стена туннеля — вместо неба и гор
function drawTunnelBack(g, map, view, pass) {
  for (const tunnel of map.pass.route.tunnels || []) {
    const x1 = routeX(pass, tunnel.from);
    const x2 = routeX(pass, tunnel.to);
    if (!visible(view, x1, x2)) continue;
    const top = ceilingY(map);
    g.fillStyle = "#2c2733";
    g.fillRect(x1, top, x2 - x1, map.pass.floorY - top);
    // Кладка: ряды камней
    g.strokeStyle = "rgba(0,0,0,.35)";
    g.lineWidth = 2;
    for (let y = top + 30; y < map.pass.farY; y += 34) {
      g.beginPath();
      g.moveTo(Math.max(x1, view.x - 20), y);
      g.lineTo(Math.min(x2, view.x + view.width + 20), y);
      g.stroke();
      const shift = (y / 34) % 2 ? 0 : 40;
      for (let x = Math.ceil((Math.max(x1, view.x - 20) - x1 - shift) / 80) * 80 + x1 + shift; x < Math.min(x2, view.x + view.width + 20); x += 80) {
        g.beginPath();
        g.moveTo(x, y - 34);
        g.lineTo(x, y);
        g.stroke();
      }
    }
    // Лампы на стене, разбитые: тусклые
    g.fillStyle = "rgba(255,180,90,.25)";
    for (let x = x1 + 300; x < x2 - 200; x += 600) {
      g.beginPath();
      g.arc(x, top + 70, 10, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// Пропасть: на месте моста — провал; цел мост — фермы под обеими колеями. Над пропастью — трос подъёмника на опорах
function drawChasm(g, map, view, pass) {
  const chasm = map.pass.route.chasm;
  if (!chasm) return;
  const x1 = routeX(pass, chasm.from);
  const x2 = routeX(pass, chasm.to);
  if (!visible(view, x1 - 200, x2 + 200)) return;
  const { farY, floorY } = map.pass;
  const bottom = view.y + view.height + 40;
  const abyss = g.createLinearGradient(0, farY, 0, bottom);
  abyss.addColorStop(0, "#26304a");
  abyss.addColorStop(1, "#05070f");
  g.fillStyle = abyss;
  g.fillRect(x1, farY - 2, x2 - x1, bottom - farY);
  // Скальные края со снежной кромкой
  for (const [edge, dir] of [[x1, 1], [x2, -1]]) {
    g.fillStyle = "#3b4258";
    g.beginPath();
    g.moveTo(edge, farY - 2);
    for (let y = farY; y < bottom; y += 40) g.lineTo(edge + dir * (12 + ((y * 7) % 23)), y);
    g.lineTo(edge, bottom);
    g.closePath();
    g.fill();
    g.fillStyle = "#eef3fa";
    g.fillRect(dir > 0 ? edge - 4 : edge - 8, floorY - 6, 12, 8);
  }
  const deckY = [farY, ...Array.from({ length: pass.lanes || 1 }, (_, lane) => laneY(map, lane))];
  if (!pass.broken) {
    // Мост: настил с рельсом и ферма крест-накрест
    for (const y of deckY) {
      g.fillStyle = "#5a4636";
      g.fillRect(x1 - 10, y + 2, x2 - x1 + 20, 12);
      g.fillStyle = "#6f7c90";
      g.fillRect(x1 - 10, y - 4, x2 - x1 + 20, 7);
      g.strokeStyle = "#4a3b33";
      g.lineWidth = 5;
      g.beginPath();
      for (let x = x1; x < x2; x += 100) {
        g.moveTo(x, y + 14);
        g.lineTo(x + 100, y + 110);
        g.moveTo(x + 100, y + 14);
        g.lineTo(x, y + 110);
      }
      g.moveTo(x1, y + 110);
      g.lineTo(x2, y + 110);
      g.stroke();
    }
  } else {
    // Обломки моста свисают с краёв
    g.strokeStyle = "#4a3b33";
    g.lineWidth = 8;
    for (const y of deckY) {
      g.beginPath();
      g.moveTo(x1, y + 6);
      g.lineTo(x1 + 60, y + 70);
      g.moveTo(x2, y + 6);
      g.lineTo(x2 - 50, y + 90);
      g.stroke();
    }
  }
  // Трос подъёмника на двух опорах, чуть провисает
  const cableY = floorY - PASS_DECK - CABLE_RISE;
  const p1 = x1 - 140;
  const p2 = x2 + 140;
  for (const x of [p1, p2]) {
    toonBox(g, x - 10, cableY - 30, 20, floorY - cableY + 30, 3, "#5e6b7e");
    toonCircle(g, x, cableY - 20, 12, "#ffd15f", 2.5);
  }
  g.strokeStyle = "#1b1f2e";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(p1, cableY - 20);
  g.quadraticCurveTo((p1 + p2) / 2, cableY + 30, p2, cableY - 20);
  g.stroke();
}

// Где трос над точкой x (на провисе)
function cableAt(map, pass, x) {
  const chasm = map.pass.route.chasm;
  const p1 = routeX(pass, chasm.from) - 140;
  const p2 = routeX(pass, chasm.to) + 140;
  const cableY = map.pass.floorY - PASS_DECK - CABLE_RISE - 20;
  const t = Math.max(0, Math.min(1, (x - p1) / (p2 - p1)));
  return cableY + 4 * t * (1 - t) * 25;
}

// Проём ворот депо изнутри — темнота, дальше красный отсвет (рисуется за поездом)
function drawDepotInside(g, map, view, pass, time) {
  if (pass.depot === null || pass.depot === undefined) return;
  const x0 = routeX(pass, pass.depot);
  if (!visible(view, x0, x0 + DEPOT_W)) return;
  const farY = map.pass.farY;
  g.fillStyle = "#120d10";
  g.fillRect(x0 + DEPOT_GATE.x, farY - 180, DEPOT_GATE.w, 190);
  const red = 0.15 + 0.15 * Math.max(0, Math.sin(time * 4));
  g.fillStyle = "rgba(255,40,30," + red.toFixed(2) + ")";
  g.fillRect(x0 + DEPOT_GATE.x, farY - 180, DEPOT_GATE.w, 190);
}

const DEPOT_W = 1300;

// Передний слой: свод туннеля, лавина, тросы гарпунов, фасад депо, темнота туннеля, подписи «Жми модуль!»
export function drawPassFront(g, map, view, pass, time) {
  if (!pass) return;
  drawHookRopes(g, map, pass, time);
  drawAvalanche(g, map, view, pass, time);
  drawDepotFront(g, map, view, pass, time);
  drawTunnelFront(g, map, view, pass);
  drawDarkness(g, map, view, pass);
  drawHookTags(g, pass, time);
}

// Гора над туннелем и каменные порталы на входе и выходе
function drawTunnelFront(g, map, view, pass) {
  const top = ceilingY(map);
  for (const tunnel of map.pass.route.tunnels || []) {
    const x1 = routeX(pass, tunnel.from);
    const x2 = routeX(pass, tunnel.to);
    if (!visible(view, x1 - 400, x2 + 400)) continue;
    // Склон горы: поднимается до свода и выше края экрана
    g.fillStyle = "#2a2e44";
    g.beginPath();
    g.moveTo(x1 - 380, top + 10);
    g.lineTo(x1 - 120, top - 200);
    g.lineTo(x1 + 200, view.y - 40);
    g.lineTo(x2 - 200, view.y - 40);
    g.lineTo(x2 + 120, top - 200);
    g.lineTo(x2 + 380, top + 10);
    g.closePath();
    g.fill();
    // Слои камня
    g.save();
    g.clip();
    g.strokeStyle = "rgba(120,130,170,.25)";
    g.lineWidth = 6;
    for (let y = top - 20; y > view.y - 60; y -= 46) {
      g.beginPath();
      for (let x = Math.max(x1 - 380, view.x - 40); x < Math.min(x2 + 380, view.x + view.width + 40); x += 60) {
        g.lineTo(x, y + Math.sin((x + y) * 0.013) * 10);
      }
      g.stroke();
    }
    g.restore();
    // Снег по склону
    g.fillStyle = "rgba(230,238,248,.85)";
    g.beginPath();
    g.moveTo(x1 - 380, top + 10);
    g.lineTo(x1 - 120, top - 200);
    g.lineTo(x1 - 100, top - 170);
    g.lineTo(x1 - 330, top + 12);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(x2 + 380, top + 10);
    g.lineTo(x2 + 120, top - 200);
    g.lineTo(x2 + 100, top - 170);
    g.lineTo(x2 + 330, top + 12);
    g.closePath();
    g.fill();
    // Порталы: каменная рамка
    for (const x of [x1, x2]) {
      toonBox(g, x - 26, top - 40, 52, map.pass.floorY - top + 50, 6, "#6b6478");
      toonBox(g, x - 40, top - 56, 80, 26, 6, "#7d7690");
    }
  }
}

// Темнота в туннеле: тёмный слой, в нём «дыры» света
let darkCanvas = null;
const DARK_RES = 0.25;
function drawDarkness(g, map, view, pass) {
  const spans = (map.pass.route.tunnels || []).map((tunnel) => [routeX(pass, tunnel.from), routeX(pass, tunnel.to)])
    .filter(([x1, x2]) => visible(view, x1, x2));
  if (!spans.length) return;
  const width = Math.ceil(view.width * DARK_RES) + 2;
  const height = Math.ceil(view.height * DARK_RES) + 2;
  if (!darkCanvas) darkCanvas = document.createElement("canvas");
  if (darkCanvas.width !== width || darkCanvas.height !== height) {
    darkCanvas.width = width;
    darkCanvas.height = height;
  }
  const d = darkCanvas.getContext("2d");
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.globalCompositeOperation = "source-over";
  d.clearRect(0, 0, width, height);
  d.setTransform(DARK_RES, 0, 0, DARK_RES, -view.x * DARK_RES, -view.y * DARK_RES);
  const top = ceilingY(map) - 30;
  const fade = 260;
  for (const [x1, x2] of spans) {
    const shade = d.createLinearGradient(x1, 0, x2, 0);
    const k = Math.min(0.45, fade / Math.max(1, x2 - x1));
    shade.addColorStop(0, "rgba(3,4,10,0)");
    shade.addColorStop(k, "rgba(3,4,10,.93)");
    shade.addColorStop(1 - k, "rgba(3,4,10,.93)");
    shade.addColorStop(1, "rgba(3,4,10,0)");
    d.fillStyle = shade;
    d.fillRect(x1, top, x2 - x1, view.y + view.height + 40 - top);
  }
  d.globalCompositeOperation = "destination-out";
  for (const [x, y, r] of passLights(map, pass)) {
    const light = d.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, "rgba(0,0,0,1)");
    light.addColorStop(0.55, "rgba(0,0,0,.75)");
    light.addColorStop(1, "rgba(0,0,0,0)");
    d.fillStyle = light;
    d.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.drawImage(darkCanvas, view.x, view.y, width / DARK_RES, height / DARK_RES);
}

// Что светит в туннеле: танки отряда и фонарики их санок, снаряды, взрывы; фары «Бубенчика», пока он их не погасил
function passLights(map, pass) {
  const lights = [];
  for (const actor of game.actors) {
    if (!actor.alive) continue;
    if (actor.team === 0 && actor.kind === "tank") {
      // Танк и фонарик его санок
      lights.push([actor.x, actor.y, 100]);
      const lampX = actor.x + SLED_HALF + 14;
      for (let k = 0; k < 3; k += 1) lights.push([lampX + k * 80, actor.y + actor.radius + k * 6, 60 + k * 18]);
    }
    if (actor.kind === "passLoco" && pass.lights) {
      lights.push([actor.x, actor.y, 140]);
      for (let k = 1; k <= 4; k += 1) lights.push([actor.x + 60 + k * 90, actor.y + 10, 70 + k * 20]);
    }
  }
  for (const bullet of game.bullets) lights.push([bullet.x, bullet.y, bullet.lob ? 80 : 55]);
  for (const effect of game.effects) {
    if (effect.type === "blast" || effect.type === "flash" || effect.type === "flame") lights.push([effect.x, effect.y, 110]);
    else if (effect.type === "ring") lights.push([effect.x, effect.y, Math.min(160, effect.size || 60)]);
  }
  return lights;
}

// Лавина сзади: белая стена с кипящим краем и снежной пылью
function drawAvalanche(g, map, view, pass, time) {
  if (pass.aval === null || pass.aval === undefined) return;
  const front = AVAL_EDGE - pass.aval;
  if (front < view.x - 40) return;
  const floorY = map.pass.floorY;
  const left = view.x - 40;
  const top = floorY - 380;
  g.save();
  const body = g.createLinearGradient(left, 0, front, 0);
  body.addColorStop(0, "#b9c8dc");
  body.addColorStop(1, "#f4f8ff");
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(left, floorY + 60);
  g.lineTo(left, top);
  // Кипящий край: пузыри по дуге
  for (let k = 0; k <= 12; k += 1) {
    const t = k / 12;
    const y = top + t * (floorY + 60 - top);
    const bulge = Math.sin(t * Math.PI) * 70 + Math.sin(time * 6 + k * 1.7) * 14;
    g.lineTo(front - 60 + bulge, y);
  }
  g.closePath();
  g.fill();
  // Комья и пыль впереди
  for (let k = 0; k < 18; k += 1) {
    const t = ((time * 0.9 + k * 0.37) % 1);
    const y = top + ((k * 53) % (floorY + 40 - top));
    const x = front + t * 120 - 40;
    g.fillStyle = "rgba(255,255,255," + (0.8 * (1 - t)).toFixed(2) + ")";
    g.beginPath();
    g.arc(x, y - t * 30, 8 + (k % 4) * 5, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// Гарпуны: от тележки на тросе к каждому зацепившемуся танку (санки висят под танком)
function drawHookRopes(g, map, pass, time) {
  if (!map.pass.route.chasm || (!pass.lift && !(pass.hooked && pass.hooked.size))) return;
  const rope = (x, y) => {
    const top = cableAt(map, pass, x);
    g.strokeStyle = "#1b1f2e";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, top + 8);
    g.lineTo(x, y);
    g.stroke();
    toonBox(g, x - 12, top - 4, 24, 14, 3, "#ffd15f", 2.5);
    toonCircle(g, x - 6, top - 6, 4, "#3a3f49", 2);
    toonCircle(g, x + 6, top - 6, 4, "#3a3f49", 2);
  };
  for (const actor of pass.hooked || []) if (actor.alive) rope(actor.x, actor.y - 18);
}

// Над своим танком у моста, пока не зацепился: «Жми модуль!»
function drawHookTags(g, pass, time) {
  if (!pass.hook) return;
  const scale = 1 + Math.sin(time * 8) * 0.08;
  for (const actor of game.actors) {
    if (!actor.alive || !actor.human || pass.hooked.has(actor)) continue;
    if (actor !== game.player && !actor.local) continue;
    g.save();
    g.translate(actor.x, actor.y - 90);
    g.scale(scale, scale);
    g.font = "900 22px system-ui, sans-serif";
    g.textAlign = "center";
    g.lineWidth = 6;
    g.strokeStyle = TOON_OUTLINE;
    g.strokeText(TEXT["xmas-6"]["pass.hookTag"], 0, 0);
    g.fillStyle = "#ffd15f";
    g.fillText(TEXT["xmas-6"]["pass.hookTag"], 0, 0);
    g.restore();
  }
}

// Депо «Кронверка»: длинное кирпичное здание у соседней колеи, ворота слева; закрываются створки (pass.gate)
function drawDepotFront(g, map, view, pass, time) {
  if (pass.depot === null || pass.depot === undefined) return;
  const x0 = routeX(pass, pass.depot);
  if (!visible(view, x0, x0 + DEPOT_W)) return;
  const farY = map.pass.farY;
  const top = farY - 340;
  const bottom = farY + 14;
  const gateTop = farY - 180;
  const gx = x0 + DEPOT_GATE.x;
  const gw = DEPOT_GATE.w;
  const wall = "#7a3e36";
  // Стена вокруг проёма
  toonBox(g, x0, top, DEPOT_GATE.x, bottom - top, 2, wall);
  toonBox(g, gx + gw, top, DEPOT_W - DEPOT_GATE.x - gw, bottom - top, 2, wall);
  toonBox(g, gx, top, gw, gateTop - top, 2, wall);
  // Крыша со снегом
  toonBox(g, x0 - 30, top - 34, DEPOT_W + 60, 40, 6, "#3a3f49");
  g.fillStyle = "#eef3fa";
  roundRect(g, x0 - 34, top - 44, DEPOT_W + 68, 16, 8);
  g.fill();
  // Окна: тревога — красным
  const alarm = 0.45 + 0.4 * Math.max(0, Math.sin(time * 4));
  for (let x = gx + gw + 80; x < x0 + DEPOT_W - 80; x += 150) {
    toonBox(g, x, top + 60, 70, 56, 4, "#1a1418", 2.5);
    g.fillStyle = "rgba(255,60,40," + alarm.toFixed(2) + ")";
    g.fillRect(x + 4, top + 64, 62, 48);
  }
  // Вывеска
  toonBox(g, gx + gw + 60, top + 150, 420, 50, 6, "#2a2d38", 3);
  g.save(); // выравнивание текста — только для вывески, иначе съезжают все подписи дальше (значок модуля и др.)
  g.font = "900 30px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#ffd15f";
  g.fillText(TEXT["xmas-6"]["pass.depotSign"], gx + gw + 270, top + 176);
  g.restore();
  // Рама ворот и створки
  const leaf = gw / 2 * (pass.gate || 0);
  if (leaf > 0) {
    toonBox(g, gx, gateTop, leaf, bottom - gateTop, 2, "#5e6b7e", 2.5);
    toonBox(g, gx + gw - leaf, gateTop, leaf, bottom - gateTop, 2, "#5e6b7e", 2.5);
    g.strokeStyle = "rgba(0,0,0,.35)";
    g.lineWidth = 3;
    for (let y = gateTop + 30; y < bottom; y += 30) {
      g.beginPath();
      g.moveTo(gx, y);
      g.lineTo(gx + leaf, y);
      g.moveTo(gx + gw - leaf, y);
      g.lineTo(gx + gw, y);
      g.stroke();
    }
  }
  toonBox(g, gx - 10, gateTop - 16, gw + 20, 18, 4, "#3a3f49");
  // Красная мигалка над воротами
  toonCircle(g, gx + gw / 2, gateTop - 34, 10, alarm > 0.6 ? "#ff3b3b" : "#7a1f1f", 2.5);
}
