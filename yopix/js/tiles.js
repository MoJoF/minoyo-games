// Тайлы: клетки карты, узоры из тайлов и команды, которыми их ставят. Чистые расчёты.

/**
 * @typedef {number | {tile: number, flip_x?: boolean, flip_y?: boolean, turn?: boolean}} Cell
 * Клетка карты, как её пишет ядро: номер тайла (0: пусто) или номер с поворотом.
 *
 * @typedef {{x: number, y: number, width: number, height: number}} Grid
 * Сетка карты: где на холсте угол клетки (0, 0) и какого размера клетка.
 */

/** Чем заполняют карту: по пути, прямоугольником, соседние такие же клетки. pick берёт тайл с карты. */
export const TILE_MODES = ['brush', 'rectangle', 'flood', 'pick'];

/** Номер тайла в клетке. */
export const tileOf = (cell) => cell.tile ?? cell;

/** Сетка карты, прочитанной из ядра. size: размер тайла. */
export const gridOf = ({ x, y, column, row }, { width, height }) => ({ x: x - column * width, y: y - row * height, width, height });

/** В какой клетке пиксель холста. */
export const cellUnder = (grid, [x, y]) => [Math.floor((x - grid.x) / grid.width), Math.floor((y - grid.y) / grid.height)];

/** Место клеток на холсте. */
export const placeOf = (grid, [column, row], wide = 1, high = 1) => ({ x: grid.x + column * grid.width, y: grid.y + row * grid.height, width: grid.width * wide, height: grid.height * high });

/** Что стоит в клетке прочитанной карты; 0 за её краем. */
export const readCell = (map, [column, row]) => map.rows[row - map.row]?.[column - map.column] ?? 0;

/**
 * Поворачивает клетку. Ядро сначала меняет местами строки и столбцы (turn), потом отражает.
 * @param {Cell} cell
 * @param {'flipX' | 'flipY' | 'turnLeft' | 'turnRight'} how
 * @returns {Cell}
 */
export function turnCell(cell, how) {
  if (!tileOf(cell)) return 0;
  const { flip_x: x = false, flip_y: y = false, turn = false } = cell;
  const next = {
    flipX: { flip_x: !x, flip_y: y, turn }, flipY: { flip_x: x, flip_y: !y, turn },
    turnRight: { flip_x: !y, flip_y: x, turn: !turn }, turnLeft: { flip_x: y, flip_y: !x, turn: !turn },
  }[how];
  return next.flip_x || next.flip_y || next.turn ? { tile: tileOf(cell), ...next } : tileOf(cell);
}

/** Поворачивает узор целиком: и места клеток, и сами тайлы. */
export function turnRows(rows, how) {
  const [first] = rows, turned = {
    flipX: () => rows.map((row) => row.toReversed()), flipY: () => rows.toReversed(),
    turnRight: () => first.map((_, x) => rows.map((row) => row[x]).toReversed()), turnLeft: () => first.map((_, x) => rows.map((row) => row.at(-1 - x))),
  }[how]();
  return turned.map((row) => row.map((cell) => turnCell(cell, how)));
}

/** Клетки по прямой от a до b, вместе с концами. */
export function cellsBetween([ax, ay], [bx, by]) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  return Array.from({ length: steps + 1 }, (_, i) => (steps ? [Math.round(ax + ((bx - ax) * i) / steps), Math.round(ay + ((by - ay) * i) / steps)] : [ax, ay]));
}

/**
 * Клетки, которые накроет мазок. Узор повторяется от начала мазка, поэтому соседние касания продолжают друг друга.
 * @param {Cell[][]} pattern узор
 * @param {number[][]} path клетки, через которые прошёл мазок
 * @returns {{x: number, y: number, rows: (Cell | null)[][]}} поля команды place_tiles; null оставляет клетку прежней
 */
export function strokeRows(pattern, path) {
  const wide = pattern[0].length, high = pattern.length, [sx, sy] = path[0], turn = (n, size) => ((n % size) + size) % size;
  const xs = path.map((cell) => cell[0]), ys = path.map((cell) => cell[1]), x = Math.min(...xs), y = Math.min(...ys);
  const rows = Array.from({ length: Math.max(...ys) - y + high }, () => Array(Math.max(...xs) - x + wide).fill(null));
  for (const [cx, cy] of path) {
    for (let row = cy; row < cy + high; row++) for (let column = cx; column < cx + wide; column++) rows[row - y][column - x] = pattern[turn(row - sy, high)][turn(column - sx, wide)];
  }
  return { x, y, rows };
}

/**
 * Команда, которая ставит тайлы.
 * @param {'brush' | 'rectangle' | 'flood'} mode
 * @param {Cell[][]} pattern узор
 * @param {number[][]} cells клетки под указателем по порядку
 * @returns {object} поля place_tiles без слоя и кадра
 */
export function placing(mode, pattern, cells) {
  const [ax, ay] = cells[0], [bx, by] = cells.at(-1);
  if (mode === 'flood') return { x: bx, y: by, rows: pattern, flood: true };
  if (mode === 'rectangle') return { x: Math.min(ax, bx), y: Math.min(ay, by), rows: pattern, width: Math.abs(ax - bx) + 1, height: Math.abs(ay - by) + 1 };
  return strokeRows(pattern, cells.flatMap((cell, i) => (i ? cellsBetween(cells[i - 1], cell).slice(1) : [cell])));
}

/**
 * Узор, обведённый рамкой в наборе. В наборе сначала стоит пустая клетка, за ней тайлы по порядку.
 * @param {number[]} ids номера тайлов
 * @param {number} columns сколько клеток в строке показанного набора
 * @param {number} from место начала рамки
 * @param {number} to место её конца
 */
export function patternFrom(ids, columns, from, to) {
  const all = [0, ...ids], [ax, ay, bx, by] = [from % columns, Math.floor(from / columns), to % columns, Math.floor(to / columns)];
  const line = (a, b) => Array.from({ length: Math.abs(a - b) + 1 }, (_, i) => Math.min(a, b) + i);
  return line(ay, by).map((y) => line(ax, bx).map((x) => all[y * columns + x] ?? 0));
}
