/** Управляет центром вида в мировых пикселях, без ограничения по размерам конкретной карты.
 * @param {HTMLCanvasElement} canvas Поле без рамки. @returns {object} Камера для обновления перед отрисовкой. */
export function createCamera(canvas) {
  const doc = canvas.ownerDocument, win = doc.defaultView;
  const held = new Set(), points = new Map(), events = new AbortController();
  const touch = canvas.style.touchAction;
  canvas.style.touchAction = 'none';
  const blocked = () => canvas.hidden || doc.querySelector('dialog[open]');
  const clear = () => { held.clear(); points.clear(); };
  const camera = {
    x: 0, y: 0, zoom: 2,
    /** Возвращает исходный вид. @returns {void} */
    reset() { clear(); camera.x = camera.y = 0; camera.zoom = 2; },
    /** Масштабирует от центра. @param {number} z Масштаб от 0,5 до 4. @returns {void} */
    setZoom(z) { if (Number.isFinite(z)) camera.zoom = Math.max(0.5, Math.min(4, z)); },
    /** @param {number} u Горизонталь мира. @param {number} v Вертикаль мира.
     * @returns {number[]} Координаты в CSS-пикселях от угла холста до округления. */
    screen(u, v) {
      return [canvas.clientWidth / 2 + (u - camera.x) * camera.zoom,
        canvas.clientHeight / 2 + (v - camera.y) * camera.zoom];
    },
    /** Применяет удержанные клавиши, правый стик и триггеры. @param {number} dt Секунды кадра. @returns {void} */
    update(dt) {
      if (blocked() || events.signal.aborted) return clear();
      const pad = win.navigator.getGamepads?.().find(p => p?.connected && p.mapping === 'standard');
      const stick = i => Math.abs(pad?.axes[i]) > 0.2 ? pad.axes[i] : 0;
      const key = (letter, arrow) => Number(held.has('Key' + letter) || held.has('Arrow' + arrow));
      const dx = key('D', 'Right') - key('A', 'Left') + stick(2);
      const dy = key('S', 'Down') - key('W', 'Up') + stick(3);
      const distance = 400 * dt / camera.zoom / Math.max(1, Math.hypot(dx, dy));
      camera.x += dx * distance;
      camera.y += dy * distance;
      if (pad) camera.setZoom(camera.zoom * 4 ** (dt * (pad.buttons[7]?.value - pad.buttons[6]?.value)));
    },
    /** Снимает обработчики и восстанавливает поведение касаний. @returns {void} */
    destroy() { events.abort(); clear(); canvas.style.touchAction = touch; },
  };

  /** Переносит точку мира под новое положение центра жеста.
   * @param {number[]} before [x, y, расстояние] до жеста в окне.
   * @param {number[]} after То же после жеста. @returns {void} */
  function gesture(before, after) {
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const old = camera.zoom;
    camera.setZoom(old * after[2] / before[2]);
    camera.x += (before[0] - cx) / old - (after[0] - cx) / camera.zoom;
    camera.y += (before[1] - cy) / old - (after[1] - cy) / camera.zoom;
  }
  /** @returns {number[]} Центр жеста и расстояние между пальцами. Для одного указателя масштаб постоянный. */
  function center() {
    const [a, b = a] = points.values();
    return [(a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2,
      Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))];
  }
  const on = (target, type, fn) => target.addEventListener(type, fn, { signal: events.signal, capture: true, passive: false });
  on(win, 'blur', clear);
  on(win, 'keydown', e => {
    if (blocked() || e.ctrlKey || e.metaKey || e.altKey || !/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    held.add(e.code);
  });
  on(win, 'keyup', e => held.delete(e.code));
  on(canvas, 'wheel', e => {
    if (blocked()) return;
    e.preventDefault();
    gesture([e.clientX, e.clientY, 1], [e.clientX, e.clientY, 1.25 ** -Math.sign(e.deltaY)]);
  });
  on(canvas, 'pointerdown', e => {
    if (blocked() || e.button !== 0 || points.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    points.set(e.pointerId, e);
  });
  on(canvas, 'pointermove', e => {
    if (blocked()) return clear();
    if (!points.has(e.pointerId)) return;
    const before = center();
    points.set(e.pointerId, e);
    gesture(before, center());
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    on(canvas, type, e => points.delete(e.pointerId));
  }
  return camera;
}
