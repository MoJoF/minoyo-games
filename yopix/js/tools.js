// Инструменты. Каждый описывает, какие точки собирать и какие команды ядра из них получаются. Рисует только ядро.
import { boxOf, toSquare, toStraight } from './shapes.js';

/**
 * @typedef {object} Tool
 * @property {string} key клавиша
 * @property {'draw' | 'select' | 'pick' | 'move' | 'pan'} does рисует, выделяет, берёт цвет, двигает пиксели, двигает холст
 * @property {'path' | 'drag' | 'clicks'} [collect] path: все пройденные пиксели; drag: начало и конец; clicks: точки по одной
 * @property {(context: ToolContext, points: number[][]) => object[]} [commands] команды рисования для этих точек
 * @property {(context: ToolContext, points: number[][]) => object} [area] что выделить
 * @property {(start: number[], point: number[]) => number[]} [straighten] куда сдвинуть конец, если зажат Shift
 * @property {string[]} [options] какие настройки показать: ключи из session.js
 *
 * @typedef {object} ToolContext
 * @property {number} layer номер слоя
 * @property {number} frame номер кадра
 * @property {string} color цвет: основной или запасной, если рисуют правой кнопкой
 * @property {object} options настройки инструментов из session.js
 */

const brush = ({ size, brush: shape }) => ({ size, brush: shape });
const ERASE = { color: '#00000000', ink: 'replace' };
const sample = ({ tolerance, contiguous, allLayers }) => ({ tolerance, contiguous, all_layers: allLayers });
const target = ({ layer, frame }) => ({ layer, frame });

/** @type {Record<string, Tool>} */
export const TOOLS = {
  pencil: {
    key: 'B', does: 'draw', collect: 'path', options: ['size', 'brush', 'pixelPerfect', 'mirrorX', 'mirrorY'],
    commands: (c, points) => [{ type: 'draw_path', ...target(c), points, color: c.color, ...brush(c.options), pixel_perfect: c.options.pixelPerfect }],
  },
  eraser: {
    key: 'E', does: 'draw', collect: 'path', options: ['size', 'brush', 'mirrorX', 'mirrorY'],
    commands: (c, points) => [{ type: 'draw_path', ...target(c), points, ...ERASE, ...brush(c.options) }],
  },
  pipette: { key: 'I', does: 'pick' },
  bucket: {
    key: 'G', does: 'draw', collect: 'drag', options: ['tolerance', 'contiguous', 'allLayers'],
    commands: (c, points) => [{ type: 'fill_area', ...target(c), x: points.at(-1)[0], y: points.at(-1)[1], color: c.color, ...sample(c.options) }],
  },
  line: {
    key: 'L', does: 'draw', collect: 'drag', straighten: toStraight, options: ['size', 'brush', 'mirrorX', 'mirrorY'],
    commands: (c, points) => [{ type: 'draw_path', ...target(c), points, color: c.color, ...brush(c.options) }],
  },
  rectangle: {
    key: 'U', does: 'draw', collect: 'drag', straighten: toSquare, options: ['filled', 'mirrorX', 'mirrorY'],
    commands: (c, [a, b]) => [{ type: 'draw_rectangle', ...target(c), ...boxOf(a, b), filled: c.options.filled, color: c.color }],
  },
  ellipse: {
    key: 'O', does: 'draw', collect: 'drag', straighten: toSquare, options: ['filled', 'mirrorX', 'mirrorY'],
    commands: (c, [a, b]) => [{ type: 'draw_ellipse', ...target(c), ...boxOf(a, b), filled: c.options.filled, color: c.color }],
  },
  polygon: {
    key: 'P', does: 'draw', collect: 'clicks', options: ['filled', 'mirrorX', 'mirrorY'],
    commands: (c, points) => [{ type: 'draw_polygon', ...target(c), points, filled: c.options.filled, color: c.color }],
  },
  select: { key: 'M', does: 'select', collect: 'drag', straighten: toSquare, options: ['selectMode'], area: (c, [a, b]) => ({ shape: 'rectangle', ...boxOf(a, b) }) },
  lasso: { key: 'Q', does: 'select', collect: 'path', options: ['selectMode'], area: (c, points) => ({ shape: 'polygon', points }) },
  wand: {
    key: 'W', does: 'select', collect: 'drag', options: ['selectMode', 'tolerance', 'contiguous', 'allLayers'],
    area: (c, points) => ({ shape: 'color', ...target(c), x: points.at(-1)[0], y: points.at(-1)[1], ...sample(c.options) }),
  },
  move: { key: 'V', does: 'move', options: ['transform'] },
  hand: { key: 'H', does: 'pan' },
};

/** Порядок на панели. */
export const TOOL_ORDER = Object.keys(TOOLS);

/**
 * Добавляет точку к мазку. Повтор последней точки не нужен, лишние точки только замедляют ядро.
 * @param {number[][]} points уже собранные точки
 * @param {number[]} point новая точка
 * @param {'path' | 'drag' | 'clicks'} collect что собирает инструмент
 * @returns {number[][]} новый список; тот же самый, если ничего не изменилось
 */
export function collectPoint(points, point, collect) {
  const last = points.at(-1);
  if (last && last[0] === point[0] && last[1] === point[1]) return points;
  return collect === 'drag' ? [points[0] ?? point, point] : [...points, point];
}

/** Зеркальное рисование как команда ядра: оси проходят через середину холста. Пустой список, если оно выключено. */
export function mirrorCommands({ mirrorX, mirrorY }, { width, height }) {
  return mirrorX || mirrorY ? [{ type: 'mirror', x: mirrorX ? width - 1 : null, y: mirrorY ? height - 1 : null }] : [];
}
