// Мышь, перо и пальцы на холсте. Рисуют одним касанием, двигают и приближают двумя пальцами, колесом или средней кнопкой.
import { toHex } from './color.js';
import { currentFrame, handleAt, pullHandle } from './handles.js';
import { t } from './i18n.js';
import { paletteColors } from './palette-actions.js';
import { boxOf } from './shapes.js';
import { grabSlice, pullSlice } from './slices.js';
import { cellUnder, readCell } from './tiles.js';
import { TOOLS, collectPoint, collects, modeCommands, rampOf, tileCommands, wrapCell } from './tools.js';
import { cellAt, nextZoom, zoomAt } from './view.js';

/** Второй палец в первые миллисекунды значит, что рисовать не собирались: начатый мазок пропадает. */
const PINCH_GRACE = 250;

const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Подключает холст к инструментам.
 * @param {object} parts
 * @param {HTMLCanvasElement} parts.canvas холст
 * @param {EventBus} parts.bus шина
 * @param {Session} parts.session настройки работы
 * @param {Renderer} parts.renderer отрисовка
 * @param {() => Project | null} parts.current открытый проект
 * @param {(view: object) => void} parts.setView меняет вид проекта
 */
export function connectPointer({ canvas, bus, session, renderer, current, setView }) {
  const fingers = new Map();       // касания: номер → место на холсте
  let stroke = null;               // начатое действие инструмента
  let polygon = null;              // фигура или лассо, которые ставят по точкам
  let pan = null;                  // холст тянут: последнее место
  let pinch = null;                // два пальца: { middle, distance }
  let penSeen = false;             // есть перо: пальцем больше не рисуем, только двигаем
  let spaceDown = false;
  let ghost = false;               // под курсором видно, какие тайлы встанут

  const spot = (event) => {
    const box = canvas.getBoundingClientRect(), dpr = canvas.width / box.width;
    return [(event.clientX - box.left) * dpr, (event.clientY - box.top) * dpr];
  };

  const context = (project, second = false) => ({
    layer: project.layer, frame: project.frame, color: session.get(second ? 'back' : 'front'), options: session.options, second,
    ramp: rampOf(session.get('ramp'), project.info.palette), palette: paletteColors(project.info), grid: project.tiles.grid, pattern: project.tiles.pattern,
  });
  const drawing = (project, { tool, points, second }) => [...modeCommands(session.options, project.canvas, tool.options), ...tool.commands(context(project, second), points)];
  const seams = () => tileCommands(session.options);
  /** Место под указателем в пикселях рисунка, с дробной частью: ручкам целых пикселей мало. */
  const exact = ({ view }, event) => { const [x, y] = spot(event); return [(x - view.x) / view.zoom, (y - view.y) / view.zoom]; };

  // ---------- что делает каждый вид инструмента, пока его ведут и когда отпускают ----------
  const WORK = {
    draw: {
      show: (project, action) => renderer.preview(project.previewDraw(drawing(project, action))),
      finish: (project, { tool, points, second }) => {
        renderer.preview(null);
        project.draw(drawing(project, { tool, points, second }));
        if (tool.collect === 'path') project.lastPoint = points.at(-1);
      },
      cancel: () => renderer.preview(null),
    },
    select: {
      show: (project, { tool, points, mode }) => renderer.showSelection(project.selection.peek(tool.area(context(project), points), mode, seams())),
      finish: (project, { tool, points, mode }) => {
        renderer.showSelection(undefined);
        const clicked = tool.area(context(project), points);
        // Щелчок рамкой или лассо без движения снимает выделение: рамка в один пиксель почти никогда не нужна.
        if (points.length < 3 && String(points[0]) === String(points.at(-1)) && clicked.shape !== 'color' && mode === 'replace') project.selection.clear();
        else project.selection.select(clicked, mode, seams());
      },
      cancel: () => renderer.showSelection(undefined),
    },
    pick: {
      show: (project) => pick(project, stroke.points.at(-1), stroke.second),
      finish: () => {},
      cancel: () => {},
    },
    move: {
      show: (project) => {
        const [from, to] = [stroke.points[0], stroke.points.at(-1)], { dx, dy } = stroke.place;
        project.selection.adjust((place) => ({ ...place, dx: dx + to[0] - from[0], dy: dy + to[1] - from[1] }));
      },
      finish: () => {},
      cancel: (project) => project.selection.adjust(() => stroke.place),
    },
    pickTile: {
      show: (project) => {
        const { grid, map } = project.tiles;
        project.tiles.pattern = [[readCell(map, cellUnder(grid, stroke.points.at(-1)))]];
      },
      finish: () => { if (session.get('tileMode') === 'pick') session.set({ tileMode: 'brush' }); },
      cancel: () => {},
    },
    slice: {
      show: (project) => {
        const { grab, points, from, to } = stroke;
        project.draft = grab ? { id: grab.slice.id, ...pullSlice(grab, from, to) } : boxOf(points[0], points.at(-1));
        renderer.request();
      },
      finish: (project, { grab, points }) => {
        const { draft } = project;
        project.draft = null;
        if (!grab && String(points[0]) === String(points.at(-1))) project.slice = null;   // щелчок мимо снимает выбор
        else if (!grab) {
          const made = project.run([{ type: 'create_slice', name: t('app.slice', { n: project.info.slices.length + 1 }), ...draft }]);
          if (made) project.slice = made.created[0].id;
        } else {
          const { id, ...box } = draft;
          project.slice = id;
          if (Object.keys(box).some((key) => box[key] !== grab.slice[key])) project.run([{ type: 'set_slice', slice: id, ...box }]);
        }
        renderer.request();
        bus.emit('slice:chosen');
      },
      cancel: (project) => { project.draft = null; renderer.request(); },
    },
    handle: {
      show: () => {},                       // ручка тянется в extend: ей нужна точка, а не пиксель
      finish: () => {},
      cancel: (project) => project.selection.adjust(() => stroke.place),
    },
  };

  function pick(project, cell, second) {
    const color = project.colorAt(cell);
    if (color?.[3]) session.set({ [second ? 'back' : 'front']: toHex(color) });
  }

  /** Как выделять: Shift добавляет, Alt вычитает, иначе как выбрано в настройках. */
  const modeOf = (event) => (event.shiftKey ? 'add' : event.altKey ? 'subtract' : session.get('selectMode'));

  function begin(event, project) {
    const tool = TOOLS[session.get('tool')], cell = cellAt(project.view, ...spot(event)), second = event.button === 2, frame = currentFrame(session, project);
    const grabbed = frame && handleAt(frame, exact(project, event), devicePixelRatio / project.view.zoom);
    if (tool.map && !project.tiles.grid) { bus.emit('toast:show', { key: 'needMap', bad: true }); return; }
    if (tool.map && (event.altKey || session.get('tileMode') === 'pick')) stroke = { does: 'pickTile', tool };
    else if (tool.does === 'slice') {
      const from = exact(project, event);
      stroke = { does: 'slice', tool: { collect: 'drag' }, from, to: from, grab: grabSlice(project.info.slices, project.slice, from, devicePixelRatio / project.view.zoom) };
    } else if (tool.does === 'draw' && event.altKey) { stroke = { does: 'pick', tool: TOOLS.pipette }; }
    else if (grabbed) stroke = { does: 'handle', handle: grabbed, tool: { collect: 'drag' } };
    else if (tool.does === 'move' || (tool.does === 'select' && !event.shiftKey && !event.altKey && project.selection.contains(cell))) stroke = { does: 'move', tool: { collect: 'drag' } };
    else stroke = { does: tool.does, tool };
    if (!['pick', 'slice'].includes(stroke.does) && project.layer === null) { bus.emit('toast:show', { key: 'needLayer', bad: true }); stroke = null; return; }
    if (['move', 'handle'].includes(stroke.does)) {
      if (!project.selection.lift(event.altKey)) { stroke = null; return; }
      stroke.place = project.selection.floating.place;
    } else if (!['pick', 'pickTile'].includes(stroke.does)) project.selection.commit();
    Object.assign(stroke, { id: event.pointerId, second, mode: modeOf(event), since: event.timeStamp, points: [] });
    // Shift с карандашом: прямая от конца прошлого мазка.
    if (stroke.does === 'draw' && tool.collect === 'path' && event.shiftKey && project.lastPoint) stroke.points = [project.lastPoint];
    extend(event, project);
  }

  function extend(event, project) {
    if (stroke.does === 'handle') {
      project.selection.adjust(() => pullHandle(project.selection.frame.rect, stroke.place, stroke.handle, exact(project, event), event.shiftKey));
      return;
    }
    if (stroke.does === 'slice') stroke.to = exact(project, event);
    const { tool } = stroke, before = stroke.points, seen = event.getCoalescedEvents?.() ?? [];
    for (const step of seen.length ? seen : [event]) {
      const under = cellAt(project.view, ...spot(step)), cell = tool.spot ? wrapCell(under, project.canvas, session.options) : under, straight = event.shiftKey && tool.straighten && stroke.points.length;
      stroke.points = collectPoint(stroke.points, straight ? tool.straighten(stroke.points[0], cell) : cell, tool.collect);
    }
    if (tool.collect === 'drag' && stroke.points.length === 1) stroke.points = [stroke.points[0], stroke.points[0]];
    if (stroke.points !== before) WORK[stroke.does].show(project, stroke);
  }

  function cancel() {
    if (!stroke) return;
    WORK[stroke.does].cancel(current());
    stroke = null;
  }

  function finish(project) {
    const done = stroke;
    stroke = null;
    WORK[done.does].finish(project, done);
  }

  // ---------- фигура по точкам ----------
  function addVertex(event, project, tool) {
    const cell = cellAt(project.view, ...spot(event)), first = polygon?.points[0];
    if (project.layer === null) { bus.emit('toast:show', { key: 'needLayer', bad: true }); return; }
    if (first && String(first) === String(cell) && polygon.points.length > 2) { closePolygon(); return; }
    polygon ??= { tool, points: [], second: event.button === 2, mode: modeOf(event) };
    polygon.points = collectPoint(polygon.points, cell, 'clicks');
    showPolygon(project, cell);
  }

  const showPolygon = (project, cell) => WORK[polygon.tool.does].show(project, { ...polygon, points: collectPoint(polygon.points, cell, 'clicks') });

  function closePolygon() {
    const ready = polygon;
    polygon = null;
    WORK[ready.tool.does].finish(current(), ready);
  }

  function dropPolygon() {
    if (!polygon) return false;
    WORK[polygon.tool.does].cancel();
    polygon = null;
    return true;
  }

  /** Показывает тайлы, которые встанут от щелчка. */
  function showGhost(project, cell) {
    const tool = TOOLS[session.get('tool')], wanted = !!cell && !stroke && tool.map && project.tiles.grid && session.get('tileMode') !== 'pick' && !project.selection.floating;
    if (wanted) renderer.preview(project.previewDraw(drawing(project, { tool, points: [cell], second: false }))); else if (ghost && !stroke) renderer.preview(null);
    ghost = wanted;
  }

  function hover(point) {
    const project = current(), cell = point && project ? cellAt(project.view, ...point) : null;
    if (String(cell) === String(renderer.cell)) return;
    renderer.cell = cell;
    renderer.request();
    if (polygon && cell) showPolygon(project, cell);
    if (project) showGhost(project, cell);
    bus.emit('pointer:cell', { cell });
  }

  canvas.addEventListener('pointerdown', (event) => {
    const project = current();
    if (!project) return;
    event.preventDefault();
    bus.emit('pointer:pressed');
    document.activeElement?.blur?.();   // набирали число в поле: клавиши снова управляют холстом
    canvas.setPointerCapture(event.pointerId);
    const point = spot(event);
    if (event.pointerType === 'pen') penSeen = true;
    if (event.pointerType === 'touch') {
      fingers.set(event.pointerId, point);
      if (fingers.size === 2) {
        if (stroke && event.timeStamp - stroke.since > PINCH_GRACE) finish(project); else cancel();
        const [a, b] = [...fingers.values()];
        pan = null;
        pinch = { middle: middle(a, b), distance: distance(a, b) };
        return;
      }
      if (fingers.size > 2) return;
    }
    if (stroke) { cancel(); return; }
    const tool = TOOLS[session.get('tool')], drags = event.button === 1 || spaceDown || tool.does === 'pan' || (event.pointerType === 'touch' && penSeen);
    if (drags) pan = { id: event.pointerId, point };
    else if (event.button !== 0 && event.button !== 2) return;
    else if (collects(tool, session.options) === 'clicks') addVertex(event, project, tool);
    else begin(event, project);
  });

  canvas.addEventListener('pointermove', (event) => {
    const project = current(), point = spot(event);
    if (!project) return;
    if (event.pointerType !== 'touch') hover(point);
    if (fingers.has(event.pointerId)) fingers.set(event.pointerId, point);
    if (pinch && fingers.size >= 2) {
      const [a, b] = [...fingers.values()], now = { middle: middle(a, b), distance: distance(a, b) };
      const zoomed = zoomAt(project.view, project.view.zoom * (now.distance / (pinch.distance || 1)), ...pinch.middle);
      setView({ ...zoomed, x: zoomed.x + now.middle[0] - pinch.middle[0], y: zoomed.y + now.middle[1] - pinch.middle[1] });
      pinch = now;
    } else if (pan?.id === event.pointerId) {
      setView({ ...project.view, x: project.view.x + point[0] - pan.point[0], y: project.view.y + point[1] - pan.point[1] });
      pan.point = point;
    } else if (stroke?.id === event.pointerId) {
      extend(event, project);
    }
  });

  function lift(event) {
    fingers.delete(event.pointerId);
    if (fingers.size < 2) pinch = null;
    if (pan?.id === event.pointerId) pan = null;
    if (stroke?.id !== event.pointerId) return;
    const project = current();
    if (event.type === 'pointerup' && project) finish(project); else cancel();
  }
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', () => hover(null));
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('dblclick', () => { if (polygon?.points.length > 2) closePolygon(); });

  canvas.addEventListener('wheel', (event) => {
    const project = current();
    if (!project) return;
    event.preventDefault();
    if (event.shiftKey) {
      setView({ ...project.view, x: project.view.x - (event.deltaX || event.deltaY), y: project.view.y });
    } else if (event.deltaY) {
      setView(zoomAt(project.view, nextZoom(project.view.zoom, event.deltaY < 0 ? 1 : -1), ...spot(event)));
    }
    hover(spot(event));
  }, { passive: false });

  bus.on('project:opened', () => { stroke = null; polygon = null; ghost = false; });
  bus.on('project:changed', () => { ghost = false; });
  bus.on('session:changed', ({ keys }) => { if (keys.includes('tool') || keys.includes('byPoints')) { cancel(); dropPolygon(); if (current()) showGhost(current(), null); } });

  return {
    /** Пробел зажат: мышь двигает холст. */
    set space(down) {
      spaceDown = down;
      canvas.classList.toggle('grabbing', down);
    },
    /** Бросает начатое. Возвращает true, если было что бросать. */
    cancel() {
      const busy = !!stroke;
      cancel();
      return dropPolygon() || busy;
    },
    /** Заканчивает многоугольник. Возвращает true, если он был. */
    confirm() {
      if (!polygon) return false;
      closePolygon();
      return true;
    },
  };
}
