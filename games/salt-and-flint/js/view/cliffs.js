// Стены обрывов: где они стоят, чем закрашены и что лежит у их подножия.
import { cellNoise } from '../sim/random.js';
import { LIFT } from './relief.js';

/** Грани клетки, которые видит зритель: east смотрит на соседа x + 1 (справа, в тени), south на соседа y + 1 (слева, на свету). */
export const FACE = { east: 0, south: 1 };
/** Углы клетки на общем ребре: свои (от левого конца на экране к правому) и соседа напротив них. */
const EDGES = [{ dx: 1, dy: 0, own: [3, 1], next: [2, 0] }, { dx: 0, dy: 1, own: [2, 3], next: [0, 1] }];

/**
 * Стена под ребром клетки.
 * @param {Float32Array} corners - Углы из cornerHeights.
 * @param {number} n - Сторона карты.
 * @param {number} x - Клетка x.
 * @param {number} y - Клетка y.
 * @param {number} face - FACE.
 * @returns {number[] | null} Высоты в ступенях на левом и правом конце: [верх, верх, низ, низ]; null, если стены нет.
 */
export function wallOf(corners, n, x, y, face) {
  const { dx, dy, own, next } = EDGES[face]; if (x < 0 || y < 0 || x + dx >= n || y + dy >= n) return null;
  const a = (y * n + x) * 4, b = ((y + dy) * n + x + dx) * 4, top0 = corners[a + own[0]], top1 = corners[a + own[1]], low0 = corners[b + next[0]], low1 = corners[b + next[1]];
  return top0 > low0 || top1 > low1 ? [top0, top1, low0, low1] : null;
}

/** Цвет пикселя в порядке байтов ImageData. */
export const pack = (r, g, b) => (255 << 24 | b << 16 | g << 8 | r) >>> 0;
const LIP = [pack(215, 204, 174), pack(242, 220, 170)];
const darker = (c, part) => pack((c & 255) * part * 0.92, (c >> 8 & 255) * part * 0.95, (c >> 16 & 255) * part);

/**
 * Рисует стену по столбцам от уже нарисованной верхней клетки.
 * @param {{ buf: Uint32Array, mark: Int32Array, w: number, h: number }} out - Холст куска в пикселях; mark отмечает воду.
 * @param {Uint32Array} rock - Пиксели cliff.png, 128×256.
 * @param {number[]} wall - Высоты из wallOf.
 * @param {number} face - FACE.
 * @param {number} left - Где на холсте левый край ромба верхней клетки.
 * @param {number} top - Где на холсте верх этого ромба без высоты.
 * @param {number} along - Номер клетки вдоль стены: от него идёт рисунок камня.
 * @param {boolean} sand - Песчаник вместо известняка.
 */
export function paintWall(out, rock, [top0, top1, low0, low1], face, left, top, along, sand) {
  const { buf, mark, w, h } = out, east = face === FACE.east, strip = (sand ? 2 : 0) + (east ? 1 : 0), from = east ? 32 : 0;
  for (let c = 0; c < 32; c++) {
    const i = from + c, t = (c + 0.5) / 32, x = left + i, flat = top + 17 + ((east ? 63 - i : i) >> 1);
    const y0 = Math.round(flat - (top0 + (top1 - top0) * t) * LIFT), y1 = Math.round(flat - (low0 + (low1 - low0) * t) * LIFT), tall = y1 - y0;
    if (tall <= 0 || x < 0 || x >= w) continue;
    const u = (along * 32 + c) & 127, rough = cellNoise((along * 32 + c) >> 1, face, 41), overhang = !sand && tall > 4 && rough > 0.55 ? 1 + Math.floor(rough * 17) % 3 : 0;
    const grass = y0 > 0 ? buf[(y0 - 2) * w + x] : 0;
    if (y0 > 0 && !buf[(y0 - 1) * w + x]) buf[(y0 - 1) * w + x] = LIP[sand ? 1 : 0];   // округление высоты не оставляет щели над стеной
    for (let y = y0; y < y1 && y < h; y++) {
      const k = y * w + x; let color = rock[(strip * 64 + Math.min(63, y - y0)) * 128 + u];
      if (y - y0 < overhang && grass) color = y - y0 === overhang - 1 ? darker(grass, 0.75) : grass;
      else if (y - y0 === overhang && tall > 4) color = overhang || rough > 0.3 ? darker(color, 0.62) : LIP[sand ? 1 : 0];
      else if (tall > 5 && y1 - y <= 3) color = darker(color, y1 - y <= 2 ? 0.55 : 0.75);
      buf[k] = color; mark[k] = 0;
    }
    if (tall > 3 && !overhang && rough > 0.2 && y0 > 0) { buf[(y0 - 1) * w + x] = LIP[sand ? 1 : 0]; mark[(y0 - 1) * w + x] = 0; }
  }
}
