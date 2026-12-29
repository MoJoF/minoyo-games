// Инструменты. Каждый описывает, какие точки собирать и какие команды ядра из них получаются. Рисует только ядро.
import { boxOf, toSquare, toStraight } from './shapes.js';
import { cellUnder, placing } from './tiles.js';

/**
 * @typedef {object} Tool
 * @property {string} key клавиша
 * @property {'draw' | 'select' | 'pick' | 'move' | 'slice' | 'pan'} does рисует, выделяет, берёт цвет, двигает пиксели, правит области, двигает холст
 * @property {'path' | 'drag' | 'clicks'} [collect] path: все пройденные пиксели; drag: начало и конец; clicks: точки по одной
 * @property {(context: ToolContext, points: number[][]) => object[]} [commands] команды рисования для этих точек
 * @property {(context: ToolContext, points: number[][]) => object} [area] что выделить
 * @property {(start: number[], point: number[]) => number[]} [straighten] куда сдвинуть конец, если зажат Shift
 * @property {string[]} [options] какие настройки показать: ключи из session.js
 * @property {boolean} [map] работает только на слое-карте
 * @property {boolean} [spot] важна одна точка под указателем. Без шва она может быть и на копии рисунка
 *
 * @typedef {object} ToolContext
 * @property {number} layer номер слоя
 * @property {number} frame номер кадра
 * @property {string} color цвет: основной или запасной, если рисуют правой кнопкой
 * @property {object} options настройки инструментов из session.js
 * @property {string[] | null} ramp выбранный ряд цветов; null, если его нет
 * @property {string[]} palette цвета палитры
 * @property {boolean} second рисуют правой кнопкой
 * @property {import('./tiles.js').Grid | null} grid сетка карты; null на обычном слое
 * @property {import('./tiles.js').Cell[][]} pattern выбранный узор из тайлов
 */

const brush = ({ size, brush: shape }) => ({ size, brush: shape });
const ERASE = { color: '#00000000', ink: 'replace' };
const sample = ({ tolerance, contiguous, allLayers }) => ({ tolerance, contiguous, all_layers: allLayers });
const target = ({ layer, frame }) => ({ layer, frame });
const SYMMETRY = ['mirrorX', 'mirrorY', 'turns'], PATTERN = ['dither', 'ditherLevel', 'ditherBack'];
/** Правая кнопка ведёт по ряду в обратную сторону. */
const ordered = (colors, back) => (back ? colors.toReversed() : colors);

/** @type {Record<string, Tool>} */
export const TOOLS = {
  pencil: {
    key: 'B', does: 'draw', collect: 'path', options: ['size', 'brush', 'pixelPerfect', ...SYMMETRY, ...PATTERN],
    commands: (c, points) => [{ type: 'draw_path', ...target(c), points, color: c.color, ...brush(c.options), pixel_perfect: c.options.pixelPerfect }],
  },
  eraser: {
    key: 'E', does: 'draw', collect: 'path', options: ['size', 'brush', ...SYMMETRY],
    commands: (c, points) => [{ type: 'draw_path', ...target(c), points, ...ERASE, ...brush(c.options) }],
  },
  shade: {
    key: 'J', does: 'draw', collect: 'path', options: ['size', 'brush', ...SYMMETRY],
    commands: (c, points) => {
      const colors = ordered(c.ramp ?? c.palette, c.second);
      return [{ type: 'shade', colors }, { type: 'draw_path', ...target(c), points, color: colors[0] ?? c.color, ...brush(c.options) }];
    },
  },
  stamp: {
    key: 'K', does: 'draw', collect: 'path', options: ['spacing', 'stampColor', ...SYMMETRY],
    commands: (c, points) => [{ type: 'draw_brush', ...target(c), points, ...c.options.stamp, spacing: c.options.spacing, color: c.options.stampColor ? c.color : null }],
  },
  pipette: { key: 'I', does: 'pick', spot: true },
  bucket: {
    key: 'G', does: 'draw', collect: 'drag', spot: true, options: ['tolerance', 'contiguous', 'allLayers', ...PATTERN],
    commands: (c, points) => [{ type: 'fill_area', ...target(c), x: points.at(-1)[0], y: points.at(-1)[1], color: c.color, ...sample(c.options) }],
  },
  gradient: {
    key: 'T', does: 'draw', collect: 'drag', straighten: toStraight, options: ['radial', 'smooth', 'dither'],
    commands: (c, [from, to]) => [{
      type: 'draw_gradient', ...target(c), from, to, colors: ordered(c.ramp ?? [c.options.front, c.options.back], c.second),
      radial: c.options.radial, smooth: c.options.smooth, dither: c.options.dither,
    }],
  },
  line: {
    key: 'L', does: 'draw', collect: 'drag', straighten: toStraight, options: ['size', 'brush', ...SYMMETRY, ...PATTERN],
    commands: (c, points) => [{ type: 'draw_path', ...target(c), points, color: c.color, ...brush(c.options) }],
  },
  rectangle: {
    key: 'U', does: 'draw', collect: 'drag', straighten: toSquare, options: ['filled', ...SYMMETRY, ...PATTERN],
    commands: (c, [a, b]) => [{ type: 'draw_rectangle', ...target(c), ...boxOf(a, b), filled: c.options.filled, color: c.color }],
  },
  ellipse: {
    key: 'O', does: 'draw', collect: 'drag', straighten: toSquare, options: ['filled', ...SYMMETRY, ...PATTERN],
    commands: (c, [a, b]) => [{ type: 'draw_ellipse', ...target(c), ...boxOf(a, b), filled: c.options.filled, color: c.color }],
  },
  polygon: {
    key: 'P', does: 'draw', collect: 'clicks', options: ['filled', ...SYMMETRY, ...PATTERN],
    commands: (c, points) => [{ type: 'draw_polygon', ...target(c), points, filled: c.options.filled, color: c.color }],
  },
  text: {
    key: 'Y', does: 'draw', collect: 'drag', options: ['text', 'textScale'],
    commands: (c, points) => [{ type: 'draw_text', ...target(c), x: points.at(-1)[0], y: points.at(-1)[1], text: c.options.text, scale: c.options.textScale, color: c.color }],
  },
  tiles: {
    key: 'N', does: 'draw', collect: 'path', map: true, options: ['tileMode', 'turnTiles'],
    commands: (c, points) => [{ type: 'place_tiles', ...target(c), ...placing(c.options.tileMode, c.second ? [[0]] : c.pattern, points.map((point) => cellUnder(c.grid, point))) }],
  },
  select: {
    key: 'M', does: 'select', collect: 'drag', straighten: toSquare, options: ['selectMode', 'selectRound'],
    area: (c, [a, b]) => ({ shape: c.options.selectRound ? 'ellipse' : 'rectangle', ...boxOf(a, b) }),
  },
  lasso: {
    key: 'Q', does: 'select', collect: 'path', options: ['selectMode', 'byPoints'], area: (c, points) => ({ shape: 'polygon', points }),
  },
  wand: {
    key: 'W', does: 'select', collect: 'drag', spot: true, options: ['selectMode', 'tolerance', 'contiguous', 'allLayers'],
    area: (c, points) => ({ shape: 'color', ...target(c), x: points.at(-1)[0], y: points.at(-1)[1], ...sample(c.options) }),
  },
  move: { key: 'V', does: 'move', options: ['transform'] },
  slice: { key: 'S', does: 'slice', options: ['slices'] },
  hand: { key: 'H', does: 'pan' },
};

/** Что инструмент собирает с нынешними настройками: лассо умеет и по точкам. */
export const collects = (tool, options) => (tool === TOOLS.lasso && options.byPoints ? 'clicks' : tool.collect);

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

/** Есть ли у рисунка сейчас ряд цветов: все они должны быть в палитре. */
export function rampOf(ramp, palette) {
  return ramp.length > 1 && ramp.every((color) => palette.includes(color)) ? ramp : null;
}

/** Рисование без шва как команда ядра. Пустой список, если оно выключено. */
export const tileCommands = ({ tileX, tileY }) => (tileX || tileY ? [{ type: 'tile', x: tileX, y: tileY }] : []);

/**
 * Команды, которые действуют до конца пакета: зеркала, повороты, края без шва, узор.
 * @param {object} options настройки из session.js
 * @param {{width: number, height: number}} canvas размер холста: оси проходят через его середину
 * @param {string[]} [uses] настройки, которые понимает инструмент
 */
export function modeCommands(options, { width, height }, uses = []) {
  const { mirrorX, mirrorY, turns, dither, ditherLevel, ditherBack, back } = options, list = tileCommands(options);
  if (uses.includes('turns') && (mirrorX || mirrorY || turns > 1)) list.push({ type: 'mirror', x: mirrorX ? width - 1 : null, y: mirrorY ? height - 1 : null, turns });
  if (uses.includes('ditherLevel') && dither !== 'none') list.push({ type: 'dither', pattern: dither, level: ditherLevel, second: ditherBack ? back : null });
  return list;
}

/** Пиксель рисунка под клеткой, которая без шва может оказаться на соседней копии. */
export function wrapCell([x, y], { width, height }, { tileX, tileY }) {
  const wrap = (at, size, on) => (on ? ((at % size) + size) % size : at);
  return [wrap(x, width, tileX), wrap(y, height, tileY)];
}
