// Именованные области: рамки, середина для растягивания, точка опоры. Расчёты и вид поверх холста.
import { drawFrame, frameOf, handleAt, pullHandle } from './handles.js';
import { STILL } from './shapes.js';

const COLORS = { line: '#29361f', light: '#fff6da', center: '#f9ae4f', chosen: '#e2725b' };

const boxOfSlice = ({ x, y, width, height }) => ({ x, y, width, height });
const inside = ({ x, y, width, height }, [px, py]) => px >= x && py >= y && px < x + width && py < y + height;

/**
 * За что взялись в точке: за ручку выбранной области, за саму область или ни за что.
 * @param {object[]} slices области документа
 * @param {number | null} chosen номер выбранной
 * @param {number[]} point место в пикселях рисунка, с дробной частью
 * @param {number} unit сколько пикселей рисунка в одном CSS-пикселе
 * @returns {{slice: object, handle: number[] | null} | null}
 */
export function grabSlice(slices, chosen, point, unit) {
  const now = slices.find((slice) => slice.id === chosen), handle = now && handleAt(frameOf(boxOfSlice(now), STILL), point, unit, false);
  if (handle) return { slice: now, handle };
  // Из вложенных берём самую маленькую: большую можно взять за свободное место.
  const under = slices.filter((slice) => inside(slice, point)).sort((a, b) => a.width * a.height - b.width * b.height), slice = under.find((one) => one.id === chosen) ?? under[0];
  return slice ? { slice, handle: null } : null;
}

/**
 * Новая рамка области, которую ведут из from в to.
 * @param {{slice: object, handle: number[] | null}} grab ответ grabSlice
 */
export function pullSlice({ slice, handle }, from, to) {
  const box = boxOfSlice(slice);
  if (!handle) return { ...box, x: box.x + Math.round(to[0] - from[0]), y: box.y + Math.round(to[1] - from[1]) };
  const { dx, dy, width, height } = pullHandle(box, STILL, handle, to, false);
  return { x: box.x + dx, y: box.y + dy, width, height };
}

/** Середина рамки из полей: сколько не тянется слева, сверху, справа и снизу. */
export const centerFrom = ({ width, height }, [left, top, right, bottom]) => [left, top, width - left - right, height - top - bottom];
/** Обратно: поля из середины. */
export const marginsFrom = ({ width, height }, [x, y, wide, high]) => [x, y, width - x - wide, height - y - high];

/** Рисует области, пока выбран их инструмент. Подходит для Renderer.overlays. */
export const createSliceView = (session) => (c, project, dpr) => {
  if (session.get('tool') !== 'slice') return;
  const { zoom } = project.view, line = Math.max(1, Math.round(dpr)), { draft } = project;
  const rect = (color, x, y, width, height) => {
    c.strokeStyle = color;
    c.strokeRect(Math.round(x * zoom) + line / 2, Math.round(y * zoom) + line / 2, Math.round(width * zoom) - line, Math.round(height * zoom) - line);
  };
  c.lineWidth = line;
  c.font = `${12 * dpr}px system-ui, sans-serif`;
  const shown = project.info.slices.map((slice) => (draft?.id === slice.id ? { ...slice, ...draft } : slice));
  for (const { id, name, x, y, width, height, center, pivot } of draft && !draft.id ? [...shown, draft] : shown) {
    const chosen = id === project.slice;
    rect(chosen ? COLORS.chosen : COLORS.line, x, y, width, height);
    if (center && draft?.id !== id) {
      const middle = [x + center[0], y + center[1], center[2], center[3]];
      rect(COLORS.line, ...middle);
      c.setLineDash([4 * dpr, 4 * dpr]);
      rect(COLORS.center, ...middle);
      c.setLineDash([]);
    }
    if (name) {
      const wide = c.measureText(name).width + 8 * dpr;
      c.fillStyle = chosen ? COLORS.chosen : COLORS.line;
      c.fillRect(x * zoom, y * zoom - 17 * dpr, wide, 17 * dpr);
      c.fillStyle = COLORS.light;
      c.fillText(name, x * zoom + 4 * dpr, y * zoom - 5 * dpr);
    }
    if (chosen) drawFrame(c, frameOf({ x, y, width, height }, STILL), zoom, dpr, false);
    if (pivot) {
      const [px, py] = [(x + pivot[0] + 0.5) * zoom, (y + pivot[1] + 0.5) * zoom], arm = 7 * dpr;
      for (const [color, wide] of [[COLORS.line, 4 * dpr], [COLORS.center, 2 * dpr]]) {
        c.fillStyle = color;
        c.fillRect(px - arm, py - wide / 2, arm * 2, wide);
        c.fillRect(px - wide / 2, py - arm, wide, arm * 2);
      }
    }
  }
};
