// --- РИСОВАНИЕ «КАРМАННОГО» МИРА (финал «Завода», фаза 3б): свой набор пиксельной графики в 4 оттенка ---
// Не фильтр поверх обычной картинки: на карте с map.gb весь мир рисуется здесь — в маленький холст (1 пиксель =
// GB_PX единиц карты), своими спрайтами (танки сбоку и сверху, дроны, кактусы, консоль), тайлами (кирпич с травой,
// камень, балки), пиксельными эффектами (взрыв кружками, искры точками, цифры урона шрифтом 3×5). В конце холст
// сводится к 4 оттенкам и растягивается без сглаживания. Мир искажён (map.gb.decor): крыши вверх ногами, корни вверх,
// вода течёт вверх, здания вращаются, облака летят задом наперёд, вещи меняют форму, когда к ним подъезжаешь.
// Всё — по часам хоста (у всех одинаково). Мигание — не чаще 3 раз в секунду.
import { game } from "./state.js";
import { LEDGE_THICKNESS, ledgeShown, ledgeSolid, liftLeft, liftTop, sideAt } from "./side.js";

export const GB_PX = 4; // единиц карты в одном пикселе
// Оттенки: 0 — самый тёмный … 3 — самый светлый
export const GB_SHADES = ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"];
const SHADE_RGB = GB_SHADES.map((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)));

let buffer = null;
let g = null;
let camX = 0; // левый верх холста в пикселях карты (мировые / GB_PX)
let camY = 0;
let width = 0;
let height = 0;
let breakK = 0; // распад мира 0…1 (game.gbBreak)
let frame = 0; // номер кадра распада (меняется 3 раза в секунду)

function hash(a, b = 0, c = 0) {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

const px = (x) => Math.round(x / GB_PX) - camX;
const py = (y) => Math.round(y / GB_PX) - camY;

function rect(x, y, w, h, shade) {
  g.fillStyle = GB_SHADES[shade];
  g.fillRect(x, y, w, h);
}

// Прямоугольник с обводкой тёмным
function box(x, y, w, h, fill, outline = 0) {
  rect(x, y, w, h, outline);
  if (w > 2 && h > 2) rect(x + 1, y + 1, w - 2, h - 2, fill);
}

// Пиксельный круг (заливка или кольцо)
function disc(cx, cy, r, shade, ring = false, dither = false) {
  g.fillStyle = GB_SHADES[shade];
  const r2 = r * r;
  const inner = (r - 1.2) * (r - 1.2);
  for (let y = -Math.ceil(r); y <= Math.ceil(r); y += 1) {
    for (let x = -Math.ceil(r); x <= Math.ceil(r); x += 1) {
      const d = x * x + y * y;
      if (d > r2) continue;
      if (ring && d < inner) continue;
      if (dither && (x + y) % 2 !== 0) continue;
      g.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
    }
  }
}

// Линия по пикселям (Брезенхэм)
function line(x0, y0, x1, y1, shade, thick = 1) {
  g.fillStyle = GB_SHADES[shade];
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 400; guard += 1) {
    g.fillRect(x0, y0, thick, thick);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

// --- Спрайты: строки символов. «.» — пусто, o — обводка (0), d — тёмный (1), b — цвет корпуса, l — блик (3) ---
const SIDE_TANK = [
  ".....oooo.....",
  "....obbbbo....",
  "..oooooooooo..",
  ".obbbbbbbbbbo.",
  "obllbbbbbbbbbo",
  "obbbbbbbbbbbbo",
  "oooooooooooooo",
  "odbdbdbdbdbdbo",
  ".oooooooooooo."
];
const TOP_TANK = [
  "ooooooooooo",
  "odbdbdbdbdo",
  "ooooooooooo",
  "obbbbbbbbbo",
  "obbbooobbbo",
  "obbbolobbbo",
  "obbbooobbbo",
  "obbbbbbbbbo",
  "ooooooooooo",
  "odbdbdbdbdo",
  "ooooooooooo"
];
const DRONE = [
  ["ooo...ooo", ".o.....o."],
  ["...ooo...", "...ooo..."],
  ["..obbbo..", "..obbbo.."],
  ["..oblbo..", "..oblbo.."],
  ["...ooo...", "...ooo..."],
  ["....o....", "....o...."]
];
const CONSOLE = [
  "oooooooooooooooo",
  "olllllllllllllbo",
  "olooooooooooolbo",
  "olodddddddddolbo",
  "olodlllddddddolb",
  "olodddddddddolbo",
  "olooooooooooolbo",
  "olllllllllllllbo",
  "oooooooooooooooo",
  ".obdbdbdbdbdbdo.",
  "oooooooooooooooo"
];

// Спрайт по пикселям: mirror — зеркально, transpose — повернуть на 90° (танк сверху едет вертикально).
// При распаде мира часть пикселей пропадает, часть отлетает вверх.
function sprite(rows, x, y, body, { mirror = false, transpose = false, scale = 1 } = {}) {
  const h = transpose ? rows[0].length : rows.length;
  const w = transpose ? rows.length : rows[0].length;
  const shadeOf = { o: 0, d: 1, b: body, l: 3 };
  for (let row = 0; row < h; row += 1) {
    for (let col = 0; col < w; col += 1) {
      const sourceRow = transpose ? col : row;
      const sourceCol = transpose ? row : mirror ? w - 1 - col : col;
      const ch = rows[sourceRow][sourceCol];
      if (ch === "." || ch === undefined) continue;
      let dx = 0;
      let dy = 0;
      if (breakK > 0) {
        const roll = hash(x + col, y + row, frame);
        if (roll < breakK * 0.45) continue;
        if (roll > 1 - breakK * 0.3) {
          dy = -Math.round(hash(col, row, frame) * 6 * breakK) - 1;
          dx = Math.round((hash(row, col, frame) - 0.5) * 4 * breakK);
        }
      }
      g.fillStyle = GB_SHADES[shadeOf[ch] ?? body];
      g.fillRect(x + col * scale + dx, y + row * scale + dy, scale, scale);
    }
  }
  return { w: w * scale, h: h * scale };
}

// --- Шрифт 3×5: цифры урона, «P1», надпись раннера ---
const FONT = {
  0: "111101101101111", 1: "010110010010111", 2: "111001111100111", 3: "111001111001111", 4: "101101111001001",
  5: "111100111001111", 6: "111100111101111", 7: "111001010010010", 8: "111101111101111", 9: "111101111001111",
  "-": "000000111000000", "+": "000010111010000", "!": "010010010000010", ".": "000000000000010",
  T: "111010010010010", D: "110101101101110", I: "111010010010111", N: "101111111111101", O: "111101101101111",
  R: "110101110101101", X: "101101010101101", E: "111100110100111", P: "111101111100100", A: "010101111101101",
  G: "111100101101111", M: "101111111101101", S: "111100111001111", Y: "101101010010010", K: "101101110101101"
};
export function gbText(text, x, y, shade, scale = 1) {
  let cursor = x;
  for (const ch of String(text).toUpperCase()) {
    const glyph = FONT[ch];
    if (glyph) {
      for (let index = 0; index < 15; index += 1) {
        if (glyph[index] === "1") rect(cursor + (index % 3) * scale, y + Math.floor(index / 3) * scale, scale, scale, shade);
      }
    }
    cursor += 4 * scale;
  }
  return cursor - x;
}

// --- Фон: небо, холмы вдали, облака задом наперёд ---
function drawSky(map, time) {
  rect(0, 0, width, height, 3);
  // Холмы: параллакс 0.5, редкий узор сверху
  const floorPx = Math.round(map.gb.floorY / GB_PX);
  for (let x = 0; x < width; x += 1) {
    const worldX = (x + camX) * 0.5 + camX * 0.5;
    const top = floorPx - 40 - Math.round(14 * Math.sin(worldX * 0.02) + 8 * Math.sin(worldX * 0.053));
    const sy = top - camY;
    if (sy >= height) continue;
    rect(x, Math.max(0, sy), 1, height, 2);
    if ((x + camX) % 2 === 0 && sy - 1 >= 0) rect(x, sy - 1, 1, 1, 2);
  }
  // Облака: летят влево, но «тянутся» вправо — хвост впереди, как будто плёнку пустили назад
  for (let index = 0; index < 7; index += 1) {
    const span = 520;
    const base = index * 140 + hash(index) * 60;
    const x = (((base - time * (6 + index % 3 * 2) - camX * 0.3) % span) + span) % span - 60;
    const y = 12 + hash(index, 3) * 60 - camY * 0.2 + 20;
    if (y < -20 || y > height) continue;
    for (const [ox, oy, r] of [[0, 0, 6], [7, -3, 7], [15, 0, 5], [-6, 2, 4]]) disc(x + ox, y + oy, r, 1);
    for (const [ox, oy, r] of [[0, 0, 5], [7, -3, 6], [15, 0, 4], [-6, 2, 3]]) disc(x + ox, y + oy, r, 3);
    // «Хвост» — короткие штрихи справа (по направлению, обратному полёту)
    for (let streak = 0; streak < 3; streak += 1) rect(x + 22 + streak * 3, y - 2 + streak * 2, 2, 1, 1);
  }
}

// --- Искажённый мир (map.gb.decor) ---
function nearestHuman(x, y) {
  let best = Infinity;
  for (const actor of game.actors) {
    if (!actor.human || !actor.alive) continue;
    best = Math.min(best, Math.hypot(actor.x - x, actor.y - y));
  }
  return best;
}

function drawDecor(map, time) {
  const ground = py(map.gb.floorY);
  for (const item of map.gb.decor || []) {
    const x = px(item.x);
    if (x < -60 || x > width + 60) continue;
    if (item.kind === "house") {
      // Дом как дом, только крыша вверх ногами: остриё упирается в стены, скаты — в небо
      const w = 26;
      const h = 18;
      box(x - w / 2, ground - h, w, h, 3);
      box(x - 9, ground - h + 4, 6, 5, 1);
      box(x + 3, ground - 10, 6, 10, 2);
      for (let row = 0; row < 14; row += 1) {
        const half = Math.round(((row + 1) / 14) * (w / 2 + 4));
        rect(x - half, ground - h - 1 - row, half * 2, 1, row % 3 === 0 ? 0 : 1);
      }
      // Труба — тоже вверх ногами: дым идёт вниз
      box(x + 6, ground - h - 12, 4, 6, 2);
      const smoke = (time * 6) % 8;
      disc(x + 8, ground - h - 4 + smoke, 2, 2, false, true);
    } else if (item.kind === "tree") {
      // Корни вверх, крона у земли
      const top = ground - 34;
      rect(x - 2, top, 4, 34, 1);
      for (const [dx, len] of [[-1, 9], [1, 8], [-1, 5], [1, 5]]) {
        line(x, top + 6, x + dx * len, top - len + 4, 0);
        line(x + dx * Math.round(len * 0.6), top - Math.round(len * 0.4), x + dx * (len + 3), top - len - 3, 0);
      }
      disc(x, ground - 5, 11, 1);
      disc(x, ground - 6, 9, 2, false, true);
      for (let leaf = 0; leaf < 6; leaf += 1) rect(x - 8 + leaf * 3, ground - 2 - (leaf % 2) * 4, 2, 2, 0);
    } else if (item.kind === "pipe") {
      // Труба с краном над лужей: вода поднимается из лужи в кран
      const mouth = ground - 14;
      rect(x - 16, ground - 46, 3, 46, 0);
      rect(x - 16, ground - 46, 19, 4, 0);
      box(x - 2, ground - 46, 6, 32, 2);
      box(x - 4, mouth, 10, 3, 1);
      rect(x - 9, ground - 1, 20, 2, 1);
      for (let drop = 0; drop < 5; drop += 1) {
        const k = ((time * 1.4 + drop / 5) % 1);
        rect(x + 0 + (drop % 2), ground - 2 - Math.round(k * (ground - 2 - mouth - 3)), 1, 2, 0);
      }
    } else if (item.kind === "spin") {
      // Башня медленно вращается вокруг середины
      const h = item.h || 44;
      const cy = ground - h / 2 - 2;
      g.save();
      g.translate(x, cy);
      g.rotate(time * (item.speed || 0.35) + (item.phase || 0));
      rect(-8, -h / 2, 16, h, 0);
      rect(-7, -h / 2 + 1, 14, h - 2, 2);
      for (let wy = -h / 2 + 4; wy < h / 2 - 4; wy += 6) {
        rect(-5, wy, 3, 3, 1);
        rect(2, wy, 3, 3, 1);
      }
      g.restore();
    } else if (item.kind === "morph") {
      // Меняет форму, когда к нему подъезжают: куст → ящик → пирамида → звезда
      const d = nearestHuman(item.x, map.gb.floorY);
      const stage = d > 520 ? 0 : d > 340 ? 1 : d > 180 ? 2 : 3;
      if (stage === 0) {
        disc(x, ground - 6, 7, 0);
        disc(x, ground - 6, 6, 2, false, true);
      } else if (stage === 1) {
        box(x - 7, ground - 14, 14, 14, 2);
        rect(x - 5, ground - 12, 10, 1, 3);
      } else if (stage === 2) {
        for (let row = 0; row < 14; row += 1) rect(x - row / 2 - 1, ground - 14 + row, row + 2, 1, row === 13 ? 0 : row % 2 ? 1 : 2);
      } else {
        const r = 8 + Math.round(Math.sin(time * 4) * 1);
        for (let arm = 0; arm < 5; arm += 1) {
          const angle = -Math.PI / 2 + (arm / 5) * Math.PI * 2 + time;
          line(x, ground - 10, x + Math.cos(angle) * r, ground - 10 + Math.sin(angle) * r, 0, 2);
        }
        disc(x, ground - 10, 3, 3);
      }
    }
  }
}

// --- Стены, полки, лифты, барьеры ---
function drawWalls(map, view) {
  for (const wall of game.obstacles) {
    const x = px(wall.x);
    const y = py(wall.y);
    const w = Math.round(wall.w / GB_PX);
    const h = Math.round(wall.h / GB_PX);
    if (x > width || y > height || x + w < 0 || y + h < 0) continue;
    if (wall.kind === "gate") {
      // Ворота-решётка
      rect(x, y, w, h, 1);
      for (let bx = x + 1; bx < x + w; bx += 3) rect(bx, y, 1, h, 0);
      continue;
    }
    if (wall.kind === "console") continue; // консоль рисуется как танк (спрайтом)
    if (sideAt(Math.max(view.x, Math.min(view.x + view.width, wall.x + wall.w / 2)))) {
      // Кирпич с травой сверху
      const x0 = Math.max(x, -1);
      const x1 = Math.min(x + w, width + 1);
      const y0 = Math.max(y, -1);
      const y1 = Math.min(y + h, height + 1);
      rect(x0, y0, x1 - x0, y1 - y0, 2);
      for (let by = y0; by < y1; by += 1) {
        const row = by - y;
        if (row % 4 === 3) rect(x0, by, x1 - x0, 1, 1);
        else {
          const shift = Math.floor(row / 4) % 2 ? 4 : 0;
          for (let bx = x0; bx < x1; bx += 1) if ((bx - x + shift) % 8 === 0) rect(bx, by, 1, 1, 1);
        }
      }
      if (y >= -2) {
        rect(x0, y, x1 - x0, 2, 0);
        for (let bx = x0; bx < x1; bx += 3) rect(bx + ((bx + camX) % 2), y - 1, 1, 1, 0);
      }
    } else {
      // Камень (вид сверху)
      box(x, y, w, h, 1);
      for (let by = y + 4; by < y + h - 1; by += 6) rect(x + 1, by, w - 2, 1, 0);
    }
  }
  for (const ledge of map.ledges || []) {
    if (!ledgeShown(ledge) || !ledgeSolid(ledge)) continue;
    const x = px(ledge.x);
    const y = py(ledge.y);
    const w = Math.round(ledge.w / GB_PX);
    if (x > width || x + w < 0 || y < -5 || y > height) continue;
    box(x, y, w, Math.max(3, Math.round(LEDGE_THICKNESS / GB_PX)), 2);
    for (let bx = x + 2; bx < x + w - 1; bx += 4) rect(bx, y + 1, 1, 1, 0);
  }
  for (const lift of map.lifts || []) {
    const x = px(liftLeft(lift));
    const y = py(liftTop(lift));
    box(x, y, Math.round(lift.w / GB_PX), 4, 3);
  }
  // Барьеры: столбы «помех» — полосы бегут вверх
  for (const barrier of map.gb.barriers || []) {
    const x = px(barrier.x);
    if (x < -10 || x > width + 10) continue;
    const w = Math.round((barrier.w || 60) / GB_PX);
    const shift = Math.floor(game.elapsed * 3) % 4;
    for (let y = 0; y < height; y += 1) {
      for (let col = 0; col < w; col += 1) {
        if ((y + camY + col + shift) % 4 === 0) rect(x + col, y, 1, 1, 1);
        else if (hash(col, y + camY, Math.floor(game.elapsed * 3)) < 0.12) rect(x + col, y, 1, 1, 0);
      }
    }
  }
}

// Пол комнаты (вид сверху): светлая плитка с точками
function drawRoomFloor(map) {
  const room = map.gb.room;
  if (!room) return;
  const x0 = Math.max(0, px(room.x1));
  const x1 = Math.min(width, px(room.x2));
  const y0 = Math.max(0, py(room.y1));
  const y1 = Math.min(height, py(room.y2));
  if (x1 <= x0 || y1 <= y0) return;
  rect(x0, y0, x1 - x0, y1 - y0, 3);
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      if ((x + camX) % 8 === 0 && (y + camY) % 8 === 0) rect(x, y, 1, 1, 2);
    }
  }
}

// --- Головоломка: четыре секции пола, на каждой — четверть картинки консоли ---
let pictureCanvas = null;
function consolePicture(size) {
  if (pictureCanvas && pictureCanvas.width === size * 2) return pictureCanvas;
  pictureCanvas = document.createElement("canvas");
  pictureCanvas.width = size * 2;
  pictureCanvas.height = size * 2;
  const pg = pictureCanvas.getContext("2d");
  const fill = (x, y, w, h, shade) => {
    pg.fillStyle = GB_SHADES[shade];
    pg.fillRect(x, y, w, h);
  };
  const s = size * 2;
  fill(0, 0, s, s, 2);
  // Корпус консоли, экран с глазом «Горна», кнопки
  fill(6, 6, s - 12, s - 12, 0);
  fill(9, 9, s - 18, s - 18, 3);
  fill(14, 14, s - 28, Math.round(s * 0.55), 0);
  fill(17, 17, s - 34, Math.round(s * 0.55) - 6, 1);
  const eyeX = s / 2;
  const eyeY = 14 + Math.round(s * 0.275);
  for (let r = 14; r > 0; r -= 1) {
    pg.fillStyle = GB_SHADES[r > 10 ? 3 : r > 5 ? 2 : 0];
    pg.beginPath();
    pg.arc(eyeX, eyeY, r, 0, Math.PI * 2);
    pg.fill();
  }
  for (let index = 0; index < 5; index += 1) {
    fill(18 + index * Math.round((s - 40) / 5), Math.round(s * 0.76), Math.round((s - 40) / 6), 8, index % 2 ? 0 : 1);
  }
  // Стрелки-уголки: по ним видно, где у части верх
  for (const [x, y] of [[10, 10], [s - 16, 10], [10, s - 16], [s - 16, s - 16]]) fill(x, y, 6, 2, 0);
  return pictureCanvas;
}

const shownAngles = [0, 0, 0, 0];
function drawPuzzle(map, time) {
  const puzzle = map.gb.puzzle;
  if (!puzzle || !game.puzzle) return;
  const size = Math.round(puzzle.tile / GB_PX);
  const picture = consolePicture(size);
  puzzle.tiles.forEach((tile, index) => {
    const cx = px(tile.x);
    const cy = py(tile.y);
    // Секция: плавный поворот к нужному углу; при распаде — крутится сама
    const target = game.puzzle[index] * (Math.PI / 2);
    if (game.gbSpin) shownAngles[index] += 0.08 * (index % 2 ? -1 : 1) * (1 + index * 0.3);
    else {
      let delta = target - shownAngles[index];
      delta = ((delta + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      shownAngles[index] += delta * 0.2;
    }
    if (cx < -size || cx > width + size || cy < -size || cy > height + size) return;
    g.save();
    g.translate(cx, cy);
    g.rotate(shownAngles[index]);
    rect(-size / 2 - 1, -size / 2 - 1, size + 2, size + 2, 0);
    const sx = (tile.col || 0) * size;
    const sy = (tile.row || 0) * size;
    g.drawImage(picture, sx, sy, size, size, -size / 2, -size / 2, size, size);
    g.restore();
  });
  // Площадки-рычаги: кольцо со стрелкой «↻», у собранной секции — галочка
  puzzle.pads.forEach((pad, index) => {
    const x = px(pad.x);
    const y = py(pad.y);
    const r = Math.round(pad.r / GB_PX);
    disc(x, y, r, 0, true);
    disc(x, y, r - 2, 2, false, true);
    const done = game.puzzle[index] === 0;
    if (done) {
      line(x - 4, y, x - 1, y + 3, 0, 2);
      line(x - 1, y + 3, x + 5, y - 4, 0, 2);
    } else {
      for (let step = 0; step < 10; step += 1) {
        const angle = step * 0.55 + time * 2;
        rect(Math.round(x + Math.cos(angle) * (r - 4)), Math.round(y + Math.sin(angle) * (r - 4)), 2, 2, 0);
      }
    }
  });
}

// --- Платформа раннера (game.runner): тележка на колёсах ---
function drawRunnerCart(map) {
  const runner = game.runner;
  if (!runner) return;
  const x = px(runner.x);
  const y = py(map.gb.floorY - 16);
  const w = Math.round(runner.w / GB_PX);
  box(x, y, w, 4, 2);
  for (let bx = x + 2; bx < x + w - 2; bx += 6) rect(bx, y + 1, 3, 1, 3);
  const spin = Math.floor(game.elapsed * 10) % 2;
  for (let wx = x + 4; wx < x + w - 2; wx += 10) {
    disc(wx, y + 5, 2, 0);
    rect(wx - 1 + spin, y + 5, 1, 1, 3);
  }
}

// --- Вещи на земле: припасы (game.pickups) — ящик с крестом; вещи доп. заданий (game.sideItems) — картридж ---
const CARTRIDGE = [
  "oooooo.",
  "olllloo",
  "oldddlo",
  "oldddlo",
  "olllllo",
  "obobobo",
  "ooooooo"
];
function drawItems(time) {
  const bob = Math.floor(time * 2) % 2;
  for (const pickup of game.pickups) {
    if (!pickup.active) continue;
    const x = px(pickup.x);
    const y = py(pickup.y);
    if (x < -8 || x > width + 8 || y < -8 || y > height + 8) continue;
    box(x - 3, y - 3 - bob, 7, 7, 3);
    rect(x, y - 2 - bob, 1, 5, 0);
    rect(x - 2, y - bob, 5, 1, 0);
  }
  for (const [, ix, iy] of game.sideItems) {
    const x = px(ix);
    const y = py(iy);
    if (x < -8 || x > width + 8 || y < -8 || y > height + 8) continue;
    sprite(CARTRIDGE, x - 3, y - 3 - bob, 2);
  }
}

// Дроны-помощники игроков (награды доп. заданий): маленький квадрокоптер, светлый
function drawHelpDrones(time) {
  const spin = Math.floor(time * 6) % 2;
  for (const drone of game.helpDrones) {
    const x = px(drone.x);
    const y = py(drone.y);
    if (x < -6 || x > width + 6 || y < -6 || y > height + 6) continue;
    box(x - 1, y - 1, 3, 3, 3);
    rect(x - 3 + spin, y - 2, 2, 1, 0);
    rect(x + 2 - spin, y - 2, 2, 1, 0);
  }
}

// --- Танки, дроны, кактусы, консоль ---
function shadeFor(actor) {
  if (actor.team === 1) return 1;
  return actor.human ? 3 : 2;
}

function drawCactus(actor, x, y, big, jumper) {
  const scale = big ? 2 : 1;
  const w = 5 * scale;
  const h = 13 * scale;
  const left = x - Math.round(w / 2);
  const top = y + Math.round(actor.radius / GB_PX) - h - (jumper ? 4 : 0);
  const drop = breakK > 0 && hash(x, y, frame) < breakK * 0.4;
  if (drop) return;
  box(left, top, w, h, 2);
  // Руки
  box(left - 3 * scale, top + 4 * scale, 3 * scale, 2 * scale, 2);
  box(left - 3 * scale, top + 1 * scale, 2 * scale, 4 * scale, 2);
  box(left + w, top + 6 * scale, 3 * scale, 2 * scale, 2);
  box(left + w + 1 * scale, top + 3 * scale, 2 * scale, 4 * scale, 2);
  // Колючки и глаза (у прыгающего)
  for (let sy = top + 2; sy < top + h - 1; sy += 3) rect(left + 1 + (sy % 2) * (w - 3), sy, 1, 1, 0);
  if (jumper) {
    rect(left + 1, top + 3, 1, 1, 0);
    rect(left + w - 2, top + 3, 1, 1, 0);
    // Пружина
    for (let step = 0; step < 4; step += 1) rect(left + (step % 2 ? 1 : w - 3), top + h + step, 2, 1, 0);
  }
}

function drawActors(time) {
  const humans = game.actors.filter((actor) => actor.human);
  for (const actor of game.actors) {
    if (!actor.alive) continue;
    const ax = actor.renderX ?? actor.x;
    const ay = actor.renderY ?? actor.y;
    const x = px(ax);
    const y = py(ay);
    if (x < -30 || x > width + 30 || y < -30 || y > height + 30) continue;
    const body = shadeFor(actor);
    if (actor.kind === "drone") {
      const flap = Math.floor(time * 3) % 2;
      sprite(DRONE.map((pair) => pair[flap]), x - 4, y - 3, body);
    } else if (actor.kind === "cactus" || actor.kind === "cactusBig" || actor.kind === "cactusJump") {
      drawCactus(actor, x, y, actor.kind === "cactusBig", actor.kind === "cactusJump");
    } else if (actor.kind === "console") {
      const scale = Math.max(1, Math.round((actor.width || 120) / GB_PX / 16));
      sprite(CONSOLE, x - 8 * scale, y - 6 * scale, 2, { scale });
    } else if (actor.kind === "tank") {
      const flash = actor.hitFlash > 0 && Math.floor(time * 20) % 2 === 0;
      const shade = flash ? 3 : body;
      let turretX;
      let turretY;
      if (sideAt(ax)) {
        const mirror = (actor.aimX || 1) < 0;
        sprite(SIDE_TANK, x - 7, y - 5, shade, { mirror });
        turretX = x - 7 + (mirror ? 14 - 7 : 7) - 0.5;
        turretY = y - 4;
      } else {
        const vertical = Math.abs(Math.sin(actor.hullAngle || 0)) > 0.7;
        sprite(TOP_TANK, x - 5, y - 5, shade, { transpose: vertical });
        turretX = x;
        turretY = y;
      }
      const aimX = actor.aimX || 1;
      const aimY = actor.aimY || 0;
      if (!(breakK > 0.7 && hash(x, frame) < 0.5)) line(turretX, turretY, turretX + aimX * 8, turretY + aimY * 8, 0, 2);
      // Метка игрока и полоска брони
      const index = humans.indexOf(actor);
      if (index >= 0) gbText("P" + (index + 1), x - 3, y - 14, 0);
      if (actor.health < actor.maxHealth) {
        const w = 12;
        box(x - 7, y - 9, w + 2, 3, 0);
        rect(x - 6, y - 8, Math.max(1, Math.round((w * actor.health) / actor.maxHealth)), 1, 3);
      }
    } else {
      // Что-то ещё (постройки, боссы) — ящик по размеру
      const w = Math.max(6, Math.round((actor.width || actor.radius * 2) / GB_PX));
      const h = Math.max(6, Math.round((actor.height || actor.radius * 2) / GB_PX));
      box(x - w / 2, y - h / 2, w, h, body);
    }
  }
}

function drawBullets() {
  for (const bullet of game.bullets) {
    const x = px(bullet.x);
    const y = py(bullet.y);
    if (x < -2 || x > width + 2 || y < -2 || y > height + 2) continue;
    const size = (bullet.radius || 4) > 6 ? 3 : 2;
    rect(x - 1, y - 1, size, size, 0);
  }
}

// Лучи без снарядов: рельсотрон (прямой луч), шокер (молния), медик (пунктир к цели) — пиксельными линиями
function drawBeams(time) {
  for (const beam of game.beams) {
    const k = beam.maxLife ? beam.life / beam.maxLife : 1;
    if (beam.points) {
      for (let index = 1; index < beam.points.length; index += 1) {
        const a = beam.points[index - 1];
        const b = beam.points[index];
        line(px(a.x), py(a.y), px(b.x), py(b.y), 0, 1);
      }
    } else if (beam.heal) {
      // Пунктир бежит от ствола к цели
      const x0 = px(beam.startX);
      const y0 = py(beam.startY);
      const x1 = px(beam.endX);
      const y1 = py(beam.endY);
      const steps = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)));
      const shift = Math.floor(time * 20) % 4;
      for (let step = 0; step <= steps; step += 1) {
        if ((step + 4 - shift) % 4 > 1) continue;
        rect(Math.round(x0 + (x1 - x0) * step / steps), Math.round(y0 + (y1 - y0) * step / steps), 1, 1, 0);
      }
      disc(x1, y1, 2, 1, true);
    } else {
      line(px(beam.startX), py(beam.startY), px(beam.endX), py(beam.endY), 0, k > 0.5 ? 2 : 1);
    }
  }
  // Заряд рельсотрона: у ствола мигает точка
  for (const actor of game.actors) {
    if (!actor.alive || !(actor.chargeTimer > 0)) continue;
    const x = px(actor.x + (actor.aimX || 1) * 30);
    const y = py(actor.y - 9 + (actor.aimY || 0) * 30);
    disc(x, y, 1 + (Math.floor(time * 12) % 2), 0, true);
  }
}

function drawEffects() {
  for (const effect of game.effects) {
    const x = px(effect.x);
    const y = py(effect.y);
    if (x < -20 || x > width + 20 || y < -20 || y > height + 20) continue;
    const k = effect.maxLife ? effect.life / effect.maxLife : 0;
    if (effect.type === "blast") disc(x, y, Math.max(1, (effect.size / GB_PX) * (1 - k * 0.5)), k > 0.5 ? 3 : 2, false, k < 0.5);
    else if (effect.type === "ring") disc(x, y, Math.max(2, (effect.size / GB_PX) * (1 - k)), 0, true);
    else if (effect.type === "spark" || effect.type === "debris") rect(x, y, effect.type === "debris" ? 2 : 1, effect.type === "debris" ? 2 : 1, 0);
    else if (effect.type === "text") gbText(effect.text, x - 4, y - 3, 0);
    // Огнемёт: языки пламени — пиксельные клубы, тают в сетку
    else if (effect.type === "flame") disc(x, y, Math.max(2, Math.round((effect.size / GB_PX) * (0.9 + 0.8 * k))), k > 0.5 ? 1 : 0, false, k < 0.4);
  }
}

// Надпись раннера вверху
function drawTitle(time) {
  // Только пока отряд на платформе (потом вверху — полоска консоли)
  if (!game.runner || !game.hold) return;
  const text = "T-DINO-RXE";
  const scale = 2;
  const w = text.length * 4 * scale;
  const x = Math.round(width / 2 - w / 2);
  // Ниже окна реплик (оно сверху по центру)
  const y = Math.round(height * 0.3) + (Math.floor(time * 2) % 2);
  box(x - 4, y - 4, w + 6, 5 * scale + 8, 3);
  gbText(text, x, y, 0, scale);
}

// Распад мира: строки съезжают, по экрану — «снег» из пикселей
function drawBreak() {
  if (breakK <= 0) return;
  const rows = Math.round(breakK * 14);
  for (let index = 0; index < rows; index += 1) {
    const y = Math.floor(hash(index, frame, 7) * height);
    const h = 1 + Math.floor(hash(index, frame, 9) * 4);
    const shift = Math.round((hash(index, frame, 3) - 0.5) * 16 * breakK);
    g.drawImage(buffer, 0, y, width, h, shift, y, width, h);
  }
  const dots = Math.round(breakK * width * height * 0.04);
  for (let index = 0; index < dots; index += 1) {
    rect(Math.floor(hash(index, frame, 1) * width), Math.floor(hash(index, frame, 2) * height), 1, 1, index % 2 ? 0 : 3);
  }
}

// Свести к 4 оттенкам по яркости (повороты и полупрозрачность дают промежуточные цвета)
function quantize() {
  const image = g.getImageData(0, 0, width, height);
  const data = image.data;
  for (let at = 0; at < data.length; at += 4) {
    const lum = data[at] * 0.3 + data[at + 1] * 0.59 + data[at + 2] * 0.11;
    // Пороги — середины между яркостями оттенков (39, 78, 145, 159)
    const shade = lum < 58 ? 0 : lum < 111 ? 1 : lum < 152 ? 2 : 3;
    const rgb = SHADE_RGB[shade];
    data[at] = rgb[0];
    data[at + 1] = rgb[1];
    data[at + 2] = rgb[2];
    data[at + 3] = 255;
  }
  g.putImageData(image, 0, 0);
}

// Нарисовать мир для этой камеры в холст target. rect — куда на экране (в пикселях устройства): offsetX, offsetY —
// левый верх части экрана, scale — пикселей устройства на единицу карты.
export function drawGbWorld(target, camera, place, time) {
  const map = game.map;
  width = Math.ceil(camera.width / GB_PX) + 2;
  height = Math.ceil(camera.height / GB_PX) + 2;
  if (!buffer) {
    buffer = document.createElement("canvas");
    g = buffer.getContext("2d", { willReadFrequently: true });
  }
  if (buffer.width !== width || buffer.height !== height) {
    buffer.width = width;
    buffer.height = height;
  }
  g.imageSmoothingEnabled = false;
  camX = Math.floor(camera.x / GB_PX);
  camY = Math.floor(camera.y / GB_PX);
  breakK = Math.max(0, Math.min(1, game.gbBreak || 0));
  frame = Math.floor(time * 3);
  g.setTransform(1, 0, 0, 1, 0, 0);
  drawSky(map, time);
  drawRoomFloor(map);
  drawDecor(map, time);
  drawPuzzle(map, time);
  drawWalls(map, camera);
  drawRunnerCart(map);
  drawItems(time);
  drawActors(time);
  drawHelpDrones(time);
  drawBullets();
  drawBeams(time);
  drawEffects();
  drawTitle(time);
  drawBreak();
  quantize();
  // На экран: левый верх холста — точка карты (camX, camY) · GB_PX
  target.save();
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.imageSmoothingEnabled = false;
  const x = place.offsetX + (camX * GB_PX - camera.x) * place.scale;
  const y = place.offsetY + (camY * GB_PX - camera.y) * place.scale;
  target.drawImage(buffer, 0, 0, width, height, x, y, width * GB_PX * place.scale, height * GB_PX * place.scale);
  target.restore();
}
