// Мышь, перо и пальцы на холсте. Рисуют одним касанием, двигают и приближают двумя пальцами, колесом или средней кнопкой.
import { TOOLS, collectPoint } from './tools.js';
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
  let stroke = null;               // начатый мазок
  let pan = null;                  // холст тянут: последнее место
  let pinch = null;                // два пальца: { middle, distance }
  let penSeen = false;             // есть перо: пальцем больше не рисуем, только двигаем
  let spaceDown = false;

  const spot = (event) => {
    const box = canvas.getBoundingClientRect(), dpr = canvas.width / box.width;
    return [(event.clientX - box.left) * dpr, (event.clientY - box.top) * dpr];
  };

  const context = (project) => ({
    layer: project.layer,
    frame: project.frame,
    color: session.get(stroke.second ? 'back' : 'front'),
  });

  const commands = (project) => stroke.tool.commands(context(project), stroke.points);

  function begin(event, project) {
    if (project.layer === null) { bus.emit('toast:show', { key: 'needLayer', bad: true }); return; }
    stroke = { id: event.pointerId, tool: TOOLS[session.get('tool')], second: event.button === 2, points: [], since: event.timeStamp };
    extend(event, project);
  }

  function extend(event, project) {
    const before = stroke.points, seen = event.getCoalescedEvents?.() ?? [];
    for (const step of seen.length ? seen : [event]) stroke.points = collectPoint(stroke.points, cellAt(project.view, ...spot(step)), stroke.tool.collect);
    if (stroke.points !== before) renderer.preview(project.preview(commands(project)));
  }

  function cancel() {
    if (!stroke) return;
    stroke = null;
    renderer.preview(null);
  }

  function finish(project) {
    const ready = commands(project);
    stroke = null;
    renderer.preview(null);
    project.run(ready);
  }

  function hover(point) {
    const project = current(), cell = point && project ? cellAt(project.view, ...point) : null;
    if (String(cell) === String(renderer.cell)) return;
    renderer.cell = cell;
    renderer.request();
    bus.emit('pointer:cell', { cell });
  }

  canvas.addEventListener('pointerdown', (event) => {
    const project = current();
    if (!project) return;
    event.preventDefault();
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
    const drags = event.button === 1 || spaceDown || (event.pointerType === 'touch' && penSeen);
    if (drags) pan = { id: event.pointerId, point }; else if (event.button === 0 || event.button === 2) begin(event, project);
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

  return {
    /** Пробел зажат: мышь двигает холст. */
    set space(down) {
      spaceDown = down;
      canvas.classList.toggle('grabbing', down);
    },
    /** Бросает начатый мазок. Возвращает true, если было что бросать. */
    cancel() {
      const busy = !!stroke;
      cancel();
      return busy;
    },
  };
}
