// Геометрия для инструментов и выделения: чистые расчёты в пикселях рисунка.

/** Прямоугольник, в который входят обе точки вместе с краями. */
export function boxOf([ax, ay], [bx, by]) {
  return { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(ax - bx) + 1, height: Math.abs(ay - by) + 1 };
}

/** Делает стороны равными: конец рамки едет по диагонали от начала. */
export function toSquare([ax, ay], [bx, by]) {
  const side = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
  return [ax + side * (Math.sign(bx - ax) || 1), ay + side * (Math.sign(by - ay) || 1)];
}

/** Поворачивает отрезок к ближайшему ровному направлению: горизонталь, вертикаль, диагональ. */
export function toStraight([ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, long = Math.max(Math.abs(dx), Math.abs(dy)), short = Math.min(Math.abs(dx), Math.abs(dy));
  if (short * 2 >= long) return [ax + long * Math.sign(dx), ay + long * Math.sign(dy)];
  return Math.abs(dx) > Math.abs(dy) ? [bx, ay] : [ax, by];
}

/** Есть ли пиксель среди отрезков [x, y, длина]. */
export const inRuns = (runs, [x, y]) => runs.some(([from, row, length]) => row === y && x >= from && x < from + length);

/** Прямоугольник вокруг отрезков; null, если их нет. */
export function boundsOf(runs) {
  if (!runs?.length) return null;
  const left = Math.min(...runs.map((run) => run[0])), right = Math.max(...runs.map((run) => run[0] + run[2]));
  return { x: left, y: runs[0][1], width: right - left, height: runs.at(-1)[1] - runs[0][1] + 1 };
}

/**
 * Граница выделения.
 * @param {number[][]} runs отрезки [x, y, длина] по порядку строк
 * @returns {number[][]} линии [x1, y1, x2, y2] по краям пикселей
 */
export function outlineOf(runs) {
  const box = boundsOf(runs);
  if (!box) return [];
  const wide = box.width + 2, cells = new Uint8Array(wide * (box.height + 2)), lines = [];
  for (const [x, y, length] of runs) cells.fill(1, (y - box.y + 1) * wide + x - box.x + 1, (y - box.y + 1) * wide + x - box.x + 1 + length);
  // Граница идёт там, где соседние пиксели разные. Соседние кусочки сразу склеиваем в одну линию.
  const scan = (long, across, at, line) => {
    for (let a = 1; a < across; a++) {
      for (let i = 0, from = -1; i <= long; i++) {
        const edge = i < long && at(i, a) !== at(i, a - 1);
        if (edge && from < 0) from = i;
        if (!edge && from >= 0) { lines.push(line(from, i, a)); from = -1; }
      }
    }
  };
  const [ox, oy] = [box.x - 1, box.y - 1];
  scan(wide, box.height + 2, (x, y) => cells[y * wide + x], (from, to, y) => [ox + from, oy + y, ox + to, oy + y]);
  scan(box.height + 2, wide, (y, x) => cells[y * wide + x], (from, to, x) => [ox + x, oy + from, ox + x, oy + to]);
  return lines;
}

/** Что сделать с поднятыми пикселями: пока ничего. Поля те же, что у ядра. */
export const STILL = Object.freeze({ dx: 0, dy: 0, flip_x: false, flip_y: false, width: null, height: null, angle: 0, smooth: true });

/** Отражает то, что уже повёрнуто: ядро отражает раньше поворота, поэтому угол меняет знак. */
export function flipPlace(place, axis) {
  return { ...place, [axis]: !place[axis], angle: -place.angle };
}
