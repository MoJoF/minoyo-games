// Касания и мышь на экране AR: нажатие, двойное, долгое, перетаскивание одним пальцем, щипок и поворот двумя.

const SLOP = 10, LONG = 500, DOUBLE = 320;

/**
 * @param {HTMLElement} surface
 * @param {object} on обработчики: tap(point), doubleTap(point), hold(point), dragStart(point), drag(point), pinch(scale, angle), end().
 *   point — { x, y } от −1 до 1, y вверх; scale и angle — изменение с прошлого события, angle в радианах по часовой стрелке
 * @returns {() => void} отключить
 */
export function watchGestures(surface, on) {
  const fingers = new Map(); let mode = 'none', start = null, timer = null, lastTap = null, spread = null;
  const point = ({ x, y }) => { const box = surface.getBoundingClientRect(); return { x: ((x - box.left) / box.width) * 2 - 1, y: 1 - ((y - box.top) / box.height) * 2 }; };
  const measure = () => { const [a, b] = fingers.values(); return { size: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }; };
  const stop = (next) => { clearTimeout(timer); if (mode === 'drag' || mode === 'pinch') on.end(); mode = next; };

  const down = (event) => {
    if (event.button !== 0 || fingers.size === 2) return;
    surface.setPointerCapture(event.pointerId); fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 2) { stop('pinch'); spread = measure(); return; }
    mode = 'press'; start = { x: event.clientX, y: event.clientY };
    timer = setTimeout(() => { mode = 'held'; on.hold(point(start)); }, LONG);
  };
  const move = (event) => {
    if (!fingers.has(event.pointerId)) return;
    const at = { x: event.clientX, y: event.clientY }; fingers.set(event.pointerId, at);
    if (mode === 'press' && Math.hypot(at.x - start.x, at.y - start.y) > SLOP) { clearTimeout(timer); mode = 'drag'; on.dragStart(point(start)); }
    if (mode === 'drag') on.drag(point(at));
    if (mode === 'pinch' && fingers.size === 2) {
      const now = measure(); let angle = now.angle - spread.angle;
      if (angle > Math.PI) angle -= 2 * Math.PI; if (angle < -Math.PI) angle += 2 * Math.PI;
      if (now.size > 1 && spread.size > 1) on.pinch(now.size / spread.size, angle); spread = now;
    }
  };
  const up = (event) => {
    if (!fingers.delete(event.pointerId)) return;
    if (mode === 'press' && event.type === 'pointerup') {
      const again = lastTap && event.timeStamp - lastTap.time < DOUBLE && Math.hypot(start.x - lastTap.x, start.y - lastTap.y) < SLOP * 3;
      lastTap = again ? null : { ...start, time: event.timeStamp };
      if (again) on.doubleTap(point(start)); else on.tap(point(start));
    }
    stop(fingers.size ? 'rest' : 'none');   // после щипка оставшийся палец ничего не тащит
  };
  const events = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up };
  for (const [name, run] of Object.entries(events)) surface.addEventListener(name, run);
  return () => { clearTimeout(timer); for (const [name, run] of Object.entries(events)) surface.removeEventListener(name, run); };
}
