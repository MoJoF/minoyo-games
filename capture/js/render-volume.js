// --- ПРОБА: ВИД СВЕРХУ С ОБЪЁМОМ (?view=volume, пока только «Опушка») ---
// Земля, правила и столкновения прежние: место на земле рисуется там же, где в обычном виде. Высокое вытянуто вверх
// по экрану: снизу видна передняя грань, верх сдвинут на высоту. Поэтому стены, деревья, танки и снаряды рисуются
// одним проходом по глубине — от дальних (меньше y) к ближним. Дерево или дом, за которым кто-то стоит, бледнеет.
// Без ?view=volume файл ничего не меняет. Подключение — render.js (drawWorld, drawActorBody) и input.js (прицел).
import { TOON_OUTLINE } from "./config.js";
import { game } from "./state.js";

const ASKED = typeof location !== "undefined" && new URLSearchParams(location.search).get("view") === "volume";
const MAPS = new Set(["forest-1"]);
export const volumeOn = () => ASKED && Boolean(game.map) && MAPS.has(game.map.id);

// Высоты (единицы мира)
const CRATE = 20;
const WALL = 28;
const ROCK = 20;
const BARREL = 22;
const BARRICADE = 26;
const EAVES = 30; // стены дома до крыши
const RIDGE = 20; // конёк над стенами
const CROWN = 27; // середина кроны над землёй
export const TRACKS = 8; // гусеницы
export const HULL = 6; // корпус над гусеницами
export const PLATE = 11; // плита турели
const TURRET = 7; // башня над корпусом
export const LIFT = 16; // высота ствола: на ней летят снаряды и целится мышь
export const EFFECTS_LIFT = 12;

const LIGHT = [0.5, 0.24]; // куда и насколько на единицу высоты ложится тень

// --- Краски и простые фигуры ---
const shades = new Map();
function shade(color, k) {
  if (color[0] !== "#" || color.length !== 7) return color;
  const step = Math.round(k * 20);
  const key = color + step;
  let result = shades.get(key);
  if (!result) {
    const value = parseInt(color.slice(1), 16);
    const part = (shift) => Math.min(255, Math.round(((value >> shift) & 255) * step / 20));
    shades.set(key, result = "rgb(" + part(16) + "," + part(8) + "," + part(0) + ")");
  }
  return result;
}

function outline(g, width = 3) {
  g.lineWidth = width;
  g.lineJoin = "round";
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
}

function box(g, x, y, w, h, r, fill, width = 3) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (width) outline(g, width);
}

function poly(g, points, fill, width = 3) {
  g.beginPath();
  points.forEach(([x, y], index) => (index ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (width) outline(g, width);
}

function lines(g, color, width, segments) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (const [x1, y1, x2, y2] of segments) {
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
  }
  g.stroke();
}

// --- Повёрнутые тела (танк, турель) ---
// Холст уже повёрнут на angle; «вверх по экрану» в повёрнутых координатах — вот сюда
const up = (angle, height) => [-Math.sin(angle) * height, -Math.cos(angle) * height];
export function rise(g, angle, height) {
  g.translate(...up(angle, height));
}

// Боковые грани тела: основание base, верх top (тех же вершин, по часовой стрелке) поднят на height. Верх меньше
// основания — грани наклонные, тогда видно и дальние. Свет слева сверху: чем больше грань смотрит вверх, тем светлее
function loft(g, base, top, angle, height, color, width = 2.5) {
  const [ux, uy] = up(angle, height);
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const faces = [];
  for (let index = 0; index < base.length; index += 1) {
    const [ax, ay] = base[index];
    const [bx, by] = base[(index + 1) % base.length];
    const [cx, cy] = [top[(index + 1) % base.length][0] + ux, top[(index + 1) % base.length][1] + uy];
    const [dx, dy] = [top[index][0] + ux, top[index][1] + uy];
    // Площадь на экране: не больше нуля — грань повёрнута от нас
    const area = (cx - ax) * (dy - by) - (cy - ay) * (dx - bx);
    if (area <= 2) continue;
    const length = Math.hypot(bx - ax, by - ay);
    const nx = (by - ay) / length;
    const ny = -(bx - ax) / length;
    const side = cos * nx - sin * ny;
    const toward = sin * nx + cos * ny;
    const slope = Math.min(1, Math.hypot((top[index][0] - ax + top[(index + 1) % base.length][0] - bx) / 2, (top[index][1] - ay + top[(index + 1) % base.length][1] - by) / 2) / height);
    faces.push({ toward, points: [[ax, ay], [bx, by], [cx, cy], [dx, dy]], light: 0.66 + 0.22 * slope - 0.14 * side - 0.08 * toward });
  }
  faces.sort((a, b) => a.toward - b.toward);
  for (const face of faces) poly(g, face.points, shade(color, face.light), width);
}
export const sides = (g, points, angle, height, color) => loft(g, points, points, angle, height, color);
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

// --- Танк ---
// Снизу вверх: гусеницы с катками, крылья над ними, корпус с наклонным лбом и мотором сзади, гранёная башня.
const TRACK = 11; // ширина гусеницы
function paintTrack(g, actor, y) {
  const angle = actor.hullAngle;
  const outer = y < 0 ? y : y + TRACK; // наружный край — там видны катки
  const plan = [[-21, y], [21, y], [24, y + 3], [24, y + TRACK - 3], [21, y + TRACK], [-21, y + TRACK], [-24, y + TRACK - 3], [-24, y + 3]];
  sides(g, plan, angle, TRACKS, "#454d62");
  const facing = Math.cos(angle) * (y < 0 ? -1 : 1);
  if (facing > 0.4) {
    const [ux, uy] = up(angle, TRACKS * 0.42);
    for (let wheel = 0; wheel < 5; wheel += 1) {
      g.beginPath();
      g.arc(-17 + wheel * 8.5 + ux, outer + uy, 2.6, 0, Math.PI * 2);
      g.fillStyle = "#8e98b0";
      g.fill();
    }
  }
  g.save();
  rise(g, angle, TRACKS);
  poly(g, plan, "#2e3342", 2.5);
  // Траки: бегут по ходу
  const treads = [];
  const phase = (((actor.trackPhase || 0) % 6) + 6) % 6;
  for (let x = -24 + phase; x < 23; x += 6) treads.push([x, y + 2.5, x, y + TRACK - 2.5]);
  lines(g, "#59627a", 2, treads);
  g.restore();
}

// Холст повёрнут по корпусу, начало — середина танка на земле
export function paintHull(g, actor, color, flashing) {
  const angle = actor.hullAngle;
  const { light, dark } = actor.palette;
  const heavy = actor.hullId === "heavy";
  const racer = actor.hullId === "ultralight";
  // Дальняя гусеница раньше ближней
  const near = Math.cos(angle) >= 0 ? 12 : -23;
  for (const y of [near === 12 ? -23 : 12, near]) paintTrack(g, actor, y);
  g.save();
  rise(g, angle, TRACKS);
  // Крылья: у тяжёлого длинные с болтами, у гонщика их нет
  const reach = heavy ? 21 : 15;
  if (!racer) {
    for (const y of [-22, 13]) {
      box(g, -reach, y, reach * 2, 9, 2.5, flashing ? color : dark, 2);
      if (heavy && !flashing) {
        g.fillStyle = light;
        for (const x of [-16, -5.5, 5.5, 16]) g.fillRect(x - 1, y + 3.5, 2, 2);
      }
    }
  }
  // Корпус длиной с гусеницы: лоб пологий, корма и борта круче
  const base = [[-24, -13], [20, -13], [24, -9], [24, 9], [20, 13], [-24, 13]];
  const deck = [[-21, -10.5], [9, -10.5], [12, -8], [12, 8], [9, 10.5], [-21, 10.5]];
  loft(g, base, deck, angle, HULL, color);
  rise(g, angle, HULL);
  poly(g, deck, color, 2.5);
  if (!flashing) {
    // Светлая кромка, решётка мотора сзади
    lines(g, light, 2, [[-19, -8.5, 8, -8.5]]);
    box(g, -19.5, -6.5, 7, 13, 1.5, dark, 1.5);
    lines(g, "rgba(10,14,22,.55)", 1.5, [[-17.5, -5, -17.5, 5], [-14.5, -5, -14.5, 5]]);
    if (racer) {
      lines(g, "#fff3c4", 5, [[-11, 0, 11, 0]]);
      box(g, -27, -14, 5, 28, 2, dark, 2);
    }
    // Фары — на лбу, посередине склона
    g.translate(...up(angle, -HULL * 0.5));
    for (const y of [-8, 8]) {
      g.beginPath();
      g.arc(17.5, y, 2.6, 0, Math.PI * 2);
      g.fillStyle = "#fff3c4";
      g.fill();
      outline(g, 1.5);
    }
  }
  g.restore();
}

const HEAD = [[-14, -8], [-8.5, -12.5], [5.5, -12], [14, -6.5], [14, 6.5], [5.5, 12], [-8.5, 12.5], [-14, 8]];
const HEAD_TOP = HEAD.map(([x, y]) => [x * 0.78 - 1, y * 0.78]);
// Башня: начало — её середина на крыше корпуса, холст не повёрнут. barrel рисует ствол (render.js, drawTankBarrel)
export function paintTurret(g, actor, color, flashing, barrel) {
  const angle = Math.atan2(actor.aimY, actor.aimX);
  const { light, dark } = actor.palette;
  const gun = () => {
    g.save();
    g.translate(0, -2);
    g.rotate(angle);
    barrel();
    g.restore();
  };
  // Тень башни на крыше
  g.fillStyle = "rgba(0,0,0,.25)";
  g.beginPath();
  g.ellipse(3, 2, 13, 11, angle, 0, Math.PI * 2);
  g.fill();
  const away = actor.aimY < 0; // ствол смотрит от нас — башня его загораживает
  if (away) gun();
  g.save();
  g.rotate(angle);
  loft(g, HEAD, HEAD_TOP, angle, TURRET, color);
  g.restore();
  if (!away) gun();
  g.save();
  g.rotate(angle);
  rise(g, angle, TURRET);
  poly(g, HEAD_TOP, flashing ? color : shade(color, 1.1), 2.5);
  if (!flashing) {
    // Люк и блик на крыше
    g.beginPath();
    g.arc(-4, 0, 5.2, 0, Math.PI * 2);
    g.fillStyle = light;
    g.fill();
    outline(g, 1.8);
    lines(g, dark, 1.8, [[-6.2, 0, -1.8, 0]]);
  }
  g.restore();
}

// Стоячий цилиндр: бок от (x, y) на высоту height; крышку рисует вызвавший
export function drum(g, x, y, r, height, color, width = 3) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI);
  g.lineTo(x - r, y - height);
  g.lineTo(x + r, y - height);
  g.closePath();
  g.fillStyle = shade(color, 0.62);
  g.fill();
  outline(g, width);
}

// --- Предметы ---
function drawCrate(g, { x, y, w, h, health, maxHealth }) {
  const ratio = health / (maxHealth || 3);
  const fill = ratio > 2 / 3 ? "#c8924f" : ratio > 1 / 3 ? "#a87a42" : "#86603a";
  const front = y + h - CRATE;
  box(g, x, front, w, CRATE, 2, shade(fill, 0.68));
  const count = Math.max(1, Math.round(w / 24));
  const step = w / count;
  const marks = [];
  for (let index = 0; index < count; index += 1) {
    const left = x + index * step;
    marks.push([left + 4, front + CRATE - 3, left + step - 4, front + 3]);
    if (index) marks.push([left, front, left, front + CRATE]);
  }
  lines(g, "rgba(50,28,10,.6)", 2, marks);
  box(g, x, y - CRATE, w, h, 3, fill);
  const planks = [];
  if (w >= h) for (let at = 8; at < h - 3; at += 8) planks.push([x + 3, y - CRATE + at, x + w - 3, y - CRATE + at]);
  else for (let at = 8; at < w - 3; at += 8) planks.push([x + at, y - CRATE + 3, x + at, y - CRATE + h - 3]);
  lines(g, "rgba(70,40,16,.45)", 1.5, planks);
  g.fillStyle = "rgba(255,236,200,.35)";
  g.fillRect(x + 2, y - CRATE + 2, w - 4, 3);
}

function drawWall(g, { x, y, w, h }) {
  const front = y + h - WALL;
  box(g, x, front, w, WALL, 2, "#5b646e");
  const joints = [[x + 2, front + WALL / 2, x + w - 2, front + WALL / 2]];
  for (let at = 22; at < w - 6; at += 22) {
    joints.push([x + at, front + 2, x + at, front + WALL / 2]);
    if (at + 11 < w - 4) joints.push([x + at + 11, front + WALL / 2, x + at + 11, front + WALL - 2]);
  }
  lines(g, "rgba(20,24,30,.4)", 1.5, joints);
  box(g, x, y - WALL, w, h, 3, "#98a3ae");
  g.fillStyle = "rgba(240,246,252,.4)";
  g.fillRect(x + 2, y - WALL + 2, w - 4, 4);
}

function drawRock(g, { x, y, w, h }) {
  const color = game.map.theme.rock || "#8d9298";
  const r = Math.min(w, h) * 0.38;
  box(g, x, y - ROCK * 0.6, w, h + ROCK * 0.6, r, shade(color, 0.6));
  // Верх меньше основания — камень сужается
  g.beginPath();
  g.roundRect(x + 7, y - ROCK, w - 14, h - 4, r * 0.9);
  g.fillStyle = color;
  g.fill();
  g.fillStyle = "rgba(255,255,255,.3)";
  g.beginPath();
  g.ellipse(x + w * 0.38, y - ROCK + h * 0.26, w * 0.24, h * 0.14, -0.3, 0, Math.PI * 2);
  g.fill();
  lines(g, "rgba(20,24,30,.35)", 2, [[x + w * 0.62, y + h - 8, x + w * 0.55, y + h - 24], [x + w * 0.3, y + h - 5, x + w * 0.34, y + h - 15]]);
}

function drawBarrel(g, obstacle) {
  const r = obstacle.w / 2;
  const cx = obstacle.x + r;
  const cy = obstacle.y + obstacle.h / 2;
  drum(g, cx, cy, r, BARREL, "#d8493a");
  g.strokeStyle = "rgba(60,14,10,.65)";
  g.lineWidth = 2;
  for (const at of [BARREL * 0.25, BARREL * 0.72]) {
    g.beginPath();
    g.arc(cx, cy - at, r - 1.5, 0.12, Math.PI - 0.12);
    g.stroke();
  }
  // Знак огня — спереди на боку
  const sign = cy + r - BARREL * 0.5;
  poly(g, [[cx, sign - 9], [cx + 7, sign + 3], [cx - 7, sign + 3]], "#ffd15f", 0);
  const top = cy - BARREL;
  g.beginPath();
  g.arc(cx, top, r, 0, Math.PI * 2);
  g.fillStyle = "#d8493a";
  g.fill();
  outline(g);
  g.strokeStyle = "#8a2a20";
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, top, r * 0.72, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#3a3f4b";
  g.beginPath();
  g.arc(cx + r * 0.36, top - r * 0.3, 3, 0, Math.PI * 2);
  g.fill();
  if (obstacle.health < 2) {
    g.fillStyle = "rgba(40,24,10,.5)";
    g.beginPath();
    g.arc(cx - r * 0.3, top + r * 0.25, r * 0.32, 0, Math.PI * 2);
    g.fill();
  }
  // Мерцающий блик — бочку видно издалека, как и в обычном виде
  g.fillStyle = "rgba(255,220,160," + (0.3 + 0.2 * Math.sin(game.elapsed * 4 + cx)).toFixed(2) + ")";
  g.beginPath();
  g.arc(cx - r * 0.35, top - r * 0.35, r * 0.24, 0, Math.PI * 2);
  g.fill();
}

function drawBarricade(g, { x, y, w, h }) {
  const long = w >= h;
  const front = y + h - BARRICADE;
  box(g, x, front, w, BARRICADE, 3, "#5f3d1e");
  // Спереди — торцы брёвен (завал вдоль экрана) или сами брёвна
  if (long) lines(g, "rgba(30,16,6,.6)", 2, [[x, front + 9, x + w, front + 9], [x, front + 18, x + w, front + 18]]);
  else for (const cx of [x + w * 0.27, x + w * 0.73]) for (const cy of [front + 7, front + 19]) {
    g.beginPath();
    g.arc(cx, cy, 5.5, 0, Math.PI * 2);
    g.fillStyle = "#d8b27a";
    g.fill();
    outline(g, 1.5);
  }
  const logs = Math.max(2, Math.round((long ? h : w) / 14));
  for (let index = 0; index < logs; index += 1) {
    const color = index % 2 ? "#8a5a2e" : "#9c6a38";
    if (long) box(g, x, y - BARRICADE + h * index / logs, w, h / logs, 6, color, 2);
    else box(g, x + w * index / logs, y - BARRICADE, w / logs, h, 6, color, 2);
  }
  const ropes = [0.15, 0.5, 0.85].map((t) => (long
    ? [x + w * t, y - BARRICADE, x + w * t, y - BARRICADE + h] : [x, y - BARRICADE + h * t, x + w, y - BARRICADE + h * t]));
  lines(g, "#d9c28a", 3, ropes);
}

// --- Дома и деревья — готовые картинки: рисуются один раз и бледнеют целиком, без просвечивающих слоёв ---
const sprites = new Map();
let spriteScale = 0;
function sprite(g, key, w, h, paint) {
  const scale = Math.max(0.5, Math.ceil(g.getTransform().a * 2) / 2);
  if (scale > spriteScale) {
    sprites.clear(); // экран стал чётче — перерисовать; мельче можно не перерисовывать
    spriteScale = scale;
  }
  let image = sprites.get(key);
  if (!image) {
    image = document.createElement("canvas");
    image.width = Math.ceil(w * spriteScale);
    image.height = Math.ceil(h * spriteScale);
    const context = image.getContext("2d");
    context.scale(spriteScale, spriteScale);
    paint(context);
    sprites.set(key, image);
  }
  return image;
}

const PAD = 8;
function drawHouse(g, { x, y, w, h, tone = 0 }) {
  const width = w + PAD * 2;
  const height = h + EAVES + RIDGE + PAD * 2;
  const image = sprite(g, "house" + w + "x" + h + ":" + tone, width, height, (s) => {
    s.translate(PAD, PAD + EAVES + RIDGE);
    paintHouse(s, w, h, tone);
  });
  g.drawImage(image, x - PAD, y - PAD - EAVES - RIDGE, width, height);
}

function paintHouse(g, w, h, tone) {
  const roof = tone < 0.34 ? "#b5523f" : tone < 0.67 ? "#5d7396" : "#7c6a4a";
  const eaves = -EAVES;
  const wide = w >= h;
  // Передняя стена; у дома, вытянутого вглубь, — с фронтоном
  const wall = wide ? [[0, h], [0, h - EAVES], [w, h - EAVES], [w, h]]
    : [[0, h], [0, h - EAVES], [w / 2, h - EAVES - RIDGE], [w, h - EAVES], [w, h]];
  poly(g, wall, "#d8c49a");
  g.fillStyle = "rgba(90,60,30,.35)";
  g.fillRect(1.5, h - 6, w - 3, 5);
  box(g, w / 2 - 7, h - 21, 14, 21, 1, "#7a4f2c", 2);
  for (const cx of [w * 0.2, w * 0.8]) {
    box(g, cx - 6, h - 20, 12, 10, 1, "#a9d8ff", 2);
    lines(g, TOON_OUTLINE, 1.5, [[cx, h - 20, cx, h - 10]]);
  }
  const over = 4; // свес крыши
  const tiles = [];
  if (wide) {
    const ridge = h / 2 + eaves - RIDGE;
    poly(g, [[-over, eaves], [w + over, eaves], [w + over, ridge], [-over, ridge]], shade(roof, 1.15));
    poly(g, [[-over, ridge], [w + over, ridge], [w + over, h + eaves + over], [-over, h + eaves + over]], shade(roof, 0.9));
    for (let at = ridge + 9; at < h + eaves; at += 9) tiles.push([-over + 2, at, w + over - 2, at]);
    lines(g, "rgba(0,0,0,.22)", 1.5, tiles);
    lines(g, "#f1e3c4", 3, [[-over + 2, ridge, w + over - 2, ridge]]);
  } else {
    const top = eaves - RIDGE;
    poly(g, [[-over, eaves + 3], [w / 2, top], [w / 2, h + top], [-over, h + eaves + 3]], shade(roof, 1.12));
    poly(g, [[w + over, eaves + 3], [w / 2, top], [w / 2, h + top], [w + over, h + eaves + 3]], shade(roof, 0.8));
    for (let at = 10; at < h - 2; at += 10) tiles.push([-over + 2, eaves + 3 + at, w / 2, top + at], [w / 2, top + at, w + over - 2, eaves + 3 + at]);
    lines(g, "rgba(0,0,0,.22)", 1.5, tiles);
    lines(g, "#f1e3c4", 3, [[w / 2, top + 2, w / 2, h + top - 2]]);
  }
  // Труба
  const chimney = wide ? h / 2 + eaves - RIDGE : eaves + h * 0.3;
  box(g, w * 0.74, chimney - 13, 12, 20, 1, "#6d7178", 2.5);
  box(g, w * 0.74 - 1, chimney - 15, 14, 6, 1, "#9a9fa7", 2);
}

function crownRadius(tree) {
  return tree.w * 0.8;
}
function drawTree(g, tree) {
  const size = Math.round(tree.w / 2) * 2;
  const kind = (tree.tone || 0) < 0.33 ? 0 : (tree.tone || 0) < 0.66 ? 1 : 2;
  const r = size * 0.8;
  const width = r * 2 + PAD * 2;
  const height = CROWN + r + size * 0.5 + PAD * 2;
  const image = sprite(g, "tree" + size + ":" + kind, width, height, (s) => {
    s.translate(width / 2, PAD + r + CROWN);
    paintTree(s, size, kind);
  });
  g.drawImage(image, tree.x + tree.w / 2 - width / 2, tree.y + tree.h / 2 - PAD - r - CROWN, width, height);
}

// Начало координат — середина ствола на земле
function paintTree(g, size, kind) {
  const base = ["#2f7d3f", "#3b8f45", "#2b6e45"][kind];
  const light = ["#58b05a", "#69c063", "#4f9e63"][kind];
  const r = size * 0.8;
  // Поросль у корней — ровно там, где дерево останавливает танк
  g.beginPath();
  g.ellipse(0, size * 0.12, size * 0.5, size * 0.36, 0, 0, Math.PI * 2);
  g.fillStyle = shade(base, 0.6);
  g.fill();
  outline(g, 2.5);
  box(g, -5, -CROWN, 10, CROWN + size * 0.26, 3, "#7a5432", 2.5);
  // Крона: тёмный низ и светлый верх
  const circles = [[0, 0, r], [-r * 0.12, -r * 0.14, r * 0.8]];
  circles.forEach(([x, y, radius], index) => {
    g.beginPath();
    g.arc(x, y - CROWN, radius, 0, Math.PI * 2);
    g.fillStyle = index ? base : shade(base, 0.7);
    g.fill();
    if (!index) outline(g);
  });
  g.fillStyle = light;
  g.beginPath();
  g.arc(-r * 0.28, -CROWN - r * 0.34, r * 0.46, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.22)";
  g.beginPath();
  g.arc(-r * 0.4, -CROWN - r * 0.48, r * 0.18, 0, Math.PI * 2);
  g.fill();
}

const KINDS = {
  crate: { height: CRATE, draw: drawCrate, breakable: true },
  wall: { height: WALL, draw: drawWall },
  rock: { height: ROCK, draw: drawRock },
  barrel: { height: BARREL, draw: drawBarrel, breakable: true, round: true },
  barricade: { height: BARRICADE, draw: drawBarricade, breakable: true },
  house: { height: EAVES, draw: drawHouse, breakable: true, fades: true },
  tree: { height: CROWN, draw: drawTree, breakable: true, fades: true }
};

// Огонь внутри дома горит на крыше
export function fireLift(fire) {
  const house = volumeOn() && game.obstacles.find((obstacle) => obstacle.kind === "house" &&
    fire.x > obstacle.x && fire.x < obstacle.x + obstacle.w && fire.y > obstacle.y && fire.y < obstacle.y + obstacle.h);
  return house ? EAVES : 0;
}

// --- Кто прячется за деревом или домом ---
const FADED = 0.38;
const fades = new WeakMap();
function fadeOf(obstacle, spots) {
  const bottom = obstacle.y + obstacle.h;
  const cx = obstacle.x + obstacle.w / 2;
  const tree = obstacle.kind === "tree";
  const cy = obstacle.y + obstacle.h / 2 - CROWN;
  const reach = tree ? crownRadius(obstacle) : 0;
  const covers = spots.some((spot) => spot.y < bottom && (tree
    ? Math.hypot(spot.x - cx, spot.y - 8 - cy) < reach + spot.r * 0.7
    : Math.abs(spot.x - cx) < obstacle.w / 2 + spot.r * 0.6 && spot.y > obstacle.y - EAVES - RIDGE - spot.r * 0.3));
  let state = fades.get(obstacle);
  if (!state) {
    if (!covers) return 1;
    fades.set(obstacle, state = { alpha: 1, at: game.elapsed });
  }
  const step = Math.max(0, Math.min(0.1, game.elapsed - state.at)) * 5;
  state.at = game.elapsed;
  state.alpha = covers ? Math.max(FADED, state.alpha - step) : Math.min(1, state.alpha + step);
  return state.alpha;
}

// --- Проходы по кадру (render.js, drawWorld) ---
let shown = [];
// Сначала — тени на земле, одним контуром: где тени сошлись, темнее не становится
export function drawVolumeShadows(g, view) {
  const margin = 70;
  shown = game.obstacles.filter((obstacle) => KINDS[obstacle.kind] && obstacle.x < view.right + margin && obstacle.y < view.bottom + margin + CROWN &&
    obstacle.x + obstacle.w > view.left - margin && obstacle.y + obstacle.h > view.top - margin);
  g.fillStyle = "rgba(0,0,0,.28)";
  g.beginPath();
  for (const { kind, x, y, w, h } of shown) {
    const { height, round } = KINDS[kind];
    const sx = height * LIGHT[0];
    const sy = height * LIGHT[1];
    if (kind === "tree" || round) {
      const r = kind === "tree" ? w * 0.8 : w / 2;
      const cx = x + w / 2 + sx;
      const cy = y + h / 2 + sy;
      g.moveTo(cx + r, cy);
      g.ellipse(cx, cy, r, r * 0.85, 0, 0, Math.PI * 2);
      continue;
    }
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w + sx, y + sy);
    g.lineTo(x + w + sx, y + h + sy);
    g.lineTo(x + sx, y + h + sy);
    g.lineTo(x, y + h);
    g.closePath();
  }
  g.fill();
  return shown.length;
}

// Потом — всё высокое от дальнего к ближнему. drawBreakable — тряска и трещины (render.js)
export function drawVolumeWorld(g, { obstacles, actors, bullets, drawBreakable, drawActor, drawBullet, hidden }) {
  // Спрятанный дымом враг дерево не «просвечивает» — иначе оно бы его выдало
  const spots = [
    ...actors.filter((actor) => actor.alive !== false && !hidden(actor)).map((actor) => ({ x: actor.x, y: actor.y, r: actor.radius || 20 })),
    ...game.sideItems.map(([, x, y]) => ({ x, y, r: 16 })),
    ...game.pickups.filter((pickup) => pickup.active).map((pickup) => ({ x: pickup.x, y: pickup.y, r: 15 }))
  ];
  const queue = [];
  if (obstacles) for (const obstacle of shown) queue.push({ y: obstacle.y + obstacle.h, obstacle });
  for (const actor of actors) queue.push({ y: actor.y, actor });
  for (const bullet of bullets) queue.push({ y: bullet.y, bullet });
  queue.sort((a, b) => a.y - b.y);
  for (const { obstacle, actor, bullet } of queue) {
    if (actor) drawActor(actor);
    else if (bullet) {
      g.fillStyle = "rgba(0,0,0,.22)";
      g.beginPath();
      g.ellipse(bullet.x + 3, bullet.y + 2, bullet.radius || 4, (bullet.radius || 4) * 0.6, 0, 0, Math.PI * 2);
      g.fill();
      g.save();
      g.translate(0, -LIFT);
      drawBullet(bullet);
      g.restore();
    } else {
      const { height, draw, breakable, fades: fading } = KINDS[obstacle.kind];
      const alpha = fading ? fadeOf(obstacle, spots) : 1;
      g.globalAlpha = alpha;
      if (breakable) drawBreakable(obstacle, (item) => draw(g, item), height, alpha);
      else draw(g, obstacle);
      g.globalAlpha = 1;
    }
  }
}
