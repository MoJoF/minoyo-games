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
const LIP = [pack(106, 128, 168), pack(171, 122, 144)], DOT = 2, rise = (high) => DOT * Math.round(high * LIFT / DOT);   // высоты и толщины кратны микро-пикселю
const darker = (c, part) => pack((c & 255) * part * 0.92, (c >> 8 & 255) * part * 0.95, (c >> 16 & 255) * part);

/**
 * Рисует стену по столбцам в микро-пиксель шириной от уже нарисованной верхней клетки.
 * @param {{ buf: Uint32Array, mark: Int32Array, w: number, h: number }} out - Холст куска в пикселях; mark отмечает воду.
 * @param {Uint32Array} rock - Пиксели увеличенного cliff.png, 128×256.
 * @param {number[]} wall - Высоты из wallOf.
 * @param {number} face - FACE.
 * @param {number} left - Где на холсте левый край ромба верхней клетки.
 * @param {number} top - Где на холсте верх этого ромба без высоты.
 * @param {number} along - Номер клетки вдоль стены: от него идёт рисунок камня.
 * @param {boolean} sand - Камень пустоши вместо бетона.
 */
export function paintWall(out, rock, [top0, top1, low0, low1], face, left, top, along, sand) {
  const { buf, mark, w, h } = out, east = face === FACE.east, strip = (sand ? 2 : 0) + (east ? 1 : 0), from = east ? 32 : 0;
  const lip = LIP[sand ? 1 : 0], put = (x, y, color) => { for (let j = y; j < y + DOT && j < h; j++) if (j >= 0) for (let i = x; i < x + DOT; i++) { buf[j * w + i] = color; mark[j * w + i] = 0; } };
  for (let c = 0; c < 32; c += DOT) {
    const i = from + c, t = (c + 1) / 32, x = left + i, flat = top + 18 + DOT * (Math.min(i, 62 - i) >> 2), y0 = flat - rise(top0 + (top1 - top0) * t), y1 = flat - rise(low0 + (low1 - low0) * t), tall = y1 - y0;
    if (tall <= 0 || x < 0 || x >= w) continue;
    const u = (along * 32 + c) & 127, rough = cellNoise((along * 32 + c) >> 1, face, 41), overhang = !sand && tall > 6 && rough > 0.72 ? DOT : 0, ground = y0 > DOT ? buf[(y0 - DOT) * w + x] : 0;
    for (let y = y0; y < y1; y += DOT) {
      let color = rock[(strip * 64 + Math.min(62, y - y0)) * 128 + u];
      if (y - y0 < overhang && ground) color = darker(ground, 0.75);
      else if (y - y0 === overhang && tall > 4 && rough > 0.3) color = darker(color, 0.62);
      else if (tall > 6 && y1 - y <= DOT) color = darker(color, 0.55);
      put(x, y, color);
    }
    if (tall > 2 && !overhang && y0 >= DOT) put(x, y0 - DOT, lip);
  }
}
