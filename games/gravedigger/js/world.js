// Координаты ног в мировых пикселях гравюры. Два перехода длиннее экрана.
export const CACHE = { x: 1086, y: 239 };
const CARPET = [
  [0, 500], [150, 490], [460, 392], [590, 394], [900, 518], [1110, 538],
  [1300, 520], [1610, 380], [1770, 380], [2020, 480], [2172, 490],
];
const STAIRS = [
  [194, 440, 535], [380, 389, 584], [406, 335, 615], [420, 149, 615],
  [450, 145, 575], [465, 330, 548], [682, 480, 677], [741, 495, 790],
  [795, 489, 707], [990, 330, 574], [1020, 194, 555], [1070, 195, 556],
  [1115, 313, 550], [1530, 260, 616], [1600, 255, 620],
];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** Находит промежуточную координату на границе пути.
 * @param {number[][]} rows Профиль, первая колонка возрастает.
 * @param {number} pos Координата вдоль пути в пределах профиля.
 * @param {number} col Номер столбца.
 * @returns {number} Положение края в пикселях. */
function edge(rows, pos, col) {
  const i = rows.findIndex(row => row[0] >= pos);
  if (i === 0) return rows[0][col];
  const a = rows[i - 1], b = rows[i];
  return a[col] + (b[col] - a[col]) * (pos - a[0]) / (b[0] - a[0]);
}

/** Проекция на пол сцены. На изгибах персонаж скользит вдоль стены,
 * при выходе из тупика не перепрыгивает через перила.
 * @param {number} room Номер сцены.
 * @param {object} actor Новое положение.
 * @param {object} [previous] Положение до движения. При появлении отсутствует.
 * @returns {{x:number,y:number}} Координаты ног. */
export function constrain(room, actor, previous) {
  let { x, y } = actor;
  if (room === 6) {
    x = clamp(x, 75, 2097);
    // У алтаря коридор поворачивает вверх. Его горловина шириной 85 пикселей.
    if (previous && previous.x >= 1045 && previous.x <= 1130 && previous.y < 463) x = clamp(x, 1045, 1130);
    const center = edge(CARPET, x, 1);
    const lo = x >= 1045 && x <= 1130 ? 225 : center - 60;
    return { x, y: clamp(y, lo, center + 60) };
  }
  if (room === 7) {
    y = clamp(y, 194, 1600);
    const wall = v => clamp(x, edge(STAIRS, v, 1), edge(STAIRS, v, 2));
    // На боковой площадке вертикальное движение упирается в стену.
    if (previous && Math.abs(wall(y) - x) > Math.abs(y - previous.y) + 0.01) {
      y = clamp(previous.y, 194, 1600);
    }
    return { x: wall(y), y };
  }
  x = clamp(x, 165, 1115);
  y = clamp(y, 240, 610);
  if (room === 0 && y > 400) {
    x = clamp(x, 165 + (y - 400) * 1.25, 1115 - (y - 400) * 1.2);
  } else if (room === 1) {
    x = clamp(x, 580 - y * 0.5, 700 + y * 0.5);
  } else if (room === 2) {
    const scale = Math.max(1, Math.hypot((x - 640) / 455, (y - 380) / 230));
    x = 640 + (x - 640) / scale;
    y = 380 + (y - 380) / scale;
  } else if (room === 4) {
    y = clamp(y, 310, 475);
  } else if (room === 5) {
    y = clamp(y, 525 - 0.36 * x, 725 - 0.36 * x);
  }
  return { x, y };
}

// Выходы заданы с обеих сторон. Подъём и короткий путь открывают изнутри.
const DOORS = [
  [[6, 1070, 300], [5, 675, 242, 'roll'], [7, 205, 300, 'lift'], [2, 690, 596, 'shortcut']],
  [[7, 640, 240], [6, 640, 600]],
  [[3, 315, 245], [4, 1060, 380], [0, 640, 240]],
  [],
  [[2, 1080, 390], [7, 196, 390]],
  [[0, 225, 547]],
  [[1, 2085, 487], [0, 83, 495]],
  [[4, 490, 200, 'heavy'], [0, 155, 430], [1, 440, 1590]],
];

/** Доступность выходов меняется после боя, получения дара и разрушения печати.
 * @param {object} s Состояние комнаты.
 * @returns {object[]} Условия переходов и подписи для экрана. */
export function exits(s) {
  // В проходных местах можно пробежать мимо дозора или отступить через дверь.
  const danger = s.room !== 6 && s.room !== 7 && s.enemies.some(e => e.hp > 0);
  return DOORS[s.room].map(([to, x, y, condition]) => {
    if (danger) return { x, y, to, need: 'fight', open: false };
    if (condition === 'roll') return { x, y, to, need: condition, open: s.veil };
    if (condition && !(condition === 'heavy' ? s.seal : s[condition])) {
      return { x, y, to, need: condition, open: false };
    }
    return { x, y, to, need: 'use', open: true };
  });
}

// Начало строя, шаг по горизонтали и по вертикали. Первый игрок не
// окажется у самой двери и не вернётся назад случайным нажатием.
const ENTRIES = [
  { start: [440, 420], 6: [930, 340, -100], 5: [660, 374, 100, 86], 7: [340, 340], 2: [690, 460] },
  { 6: [585, 494, 100, -75], 7: [585, 360, 100, 86] },
  { 4: [930, 414, -100], 0: [585, 380] },
  { 2: [285, 435] },
  { 7: [320, 430], 2: [940, 430, -100] },
  { 0: [345, 546] },
  { 0: [210, 489], 1: [1950, 461, -100] },
  { 1: [390, 1460], 0: [420, 434], 4: [465, 330, 82, 88] },
];

/** Возвращает точку в строю у нужной двери.
 * @param {number} room Входящая комната.
 * @param {number|string} from Предыдущая комната или start.
 * @param {number} i Место в строю 0…3.
 * @returns {{x:number,y:number}} Положение на полу. */
export function spawnPoint(room, from, i) {
  const [x, y, dx = 100, dy = -86] = ENTRIES[room][from];
  return constrain(room, { x: x + dx * (i % 2), y: y + dy * Math.floor(i / 2) });
}
