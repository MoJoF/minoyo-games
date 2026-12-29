// Инструменты. Каждый описывает, какие точки собирать и какие команды ядра из них получаются. Рисует только ядро.

/**
 * @typedef {object} Tool
 * @property {'path' | 'drag'} collect path: все пройденные пиксели; drag: только начало и конец
 * @property {(context: ToolContext, points: number[][]) => object[]} commands команды для этих точек
 *
 * @typedef {object} ToolContext
 * @property {number} layer номер слоя
 * @property {number} frame номер кадра
 * @property {string} color цвет: основной или запасной, если рисуют правой кнопкой
 */

/** @type {Record<string, Tool>} */
export const TOOLS = {
  pencil: {
    collect: 'path',
    commands: ({ layer, frame, color }, points) => [{ type: 'draw_path', layer, frame, points, color }],
  },
};

/** Порядок на панели. */
export const TOOL_ORDER = Object.keys(TOOLS);

/**
 * Добавляет точку к мазку. Повтор последней точки не нужен, лишние точки только замедляют ядро.
 * @param {number[][]} points уже собранные точки
 * @param {number[]} point новая точка
 * @param {'path' | 'drag'} collect что собирает инструмент
 * @returns {number[][]} новый список; тот же самый, если ничего не изменилось
 */
export function collectPoint(points, point, collect) {
  const last = points.at(-1);
  if (last && last[0] === point[0] && last[1] === point[1]) return points;
  return collect === 'path' ? [...points, point] : [points[0] ?? point, point];
}
