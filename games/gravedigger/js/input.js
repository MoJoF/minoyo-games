// Команды для шага боя копятся отдельно от навигации по меню.
const WAY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const MENU = { ...WAY, KeyM:'map', KeyE: 'use', Space: 'use', Enter: 'use', NumpadEnter: 'use', Escape: 'menu', KeyP: 'menu', Backspace: 'back' };
const KEYS = { KeyJ: 'attack', KeyK: 'heavy', KeyL: 'guard', Space: 'roll', KeyQ: 'heal', KeyE: 'use' };
const PAD = { 0: 'use', 1: 'roll', 2: 'heal', 4: 'guard', 5: 'attack', 7: 'heavy' };
const PAD_MENU = { 0: 'use', 1: 'back', 3:'map', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
export const STICK = 46;

/** Марка подсказок по идентификатору. @param {string} id Имя. @returns {string} ps или xbox. */
export function brandOf(id = '') {
  return !/045e|xbox|xinput/i.test(id) && /054c|dualsense|dualshock|playstation|wireless controller|\bps[345]\b/i.test(id) ? 'ps' : 'xbox';
}

/**
 * Отсекает дрейф и ограничивает диагональ.
 * @param {number} x Горизонталь. @param {number} y Вертикаль.
 * @param {number} zone Радиус мёртвой зоны от 0 до 0,9.
 * @returns {number[]} Направление длиной не больше единицы.
 */
export function dead(x, y, zone = 0.2) {
  const len = Math.hypot(x, y);
  if (len <= zone) return [0, 0];
  const scale = Math.min(1, (len - zone) / (0.95 - zone)) / len;
  return [x * scale, y * scale];
}

/** Состояние одного контроллера. @returns {object} Пустые оси и нажатия. */
function device() {
  return { mx: 0, my: 0, pending: new Set(), held: [], tilt: '' };
}

/** Преобразует наклон в шаг меню. @param {number} x Ось X. @param {number} y Ось Y. @returns {string} Направление либо пустая строка. */
function direction(x, y) {
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.6) return '';
  return Math.abs(y) >= Math.abs(x) ? (y < 0 ? 'up' : 'down') : (x < 0 ? 'left' : 'right');
}

/**
 * Ввод для одной страницы игры. Номер места не зависит от активности контроллера.
 * @param {HTMLCanvasElement} canvas Поле для мыши и пальцев.
 * @returns {object} Адаптер ввода. После выбора состава вызвать resetSlots.
 */
export function createInput(canvas) {
  const coarse = matchMedia('(pointer: coarse)');
  const keyboard = device(), held = new Set(), touches = new Map();
  const slots = [], queue = [];
  let offset = null, mouseGuard = false;
  const inp = {
    dev: coarse.matches ? 'touch' : 'keys', brand: 'xbox', pads: 0, stick: null,
    onFirst: null, busy: () => false,
    /** Забирает только события меню. @returns {object[]} Очередь по порядку. */
    take() { return queue.splice(0); },
    /** Сбрасывает незавершённые действия. @returns {void} Удержанная кнопка пада не нажмётся повторно. */
    clear() {
      queue.length = 0;
      held.clear();
      touches.clear();
      mouseGuard = false;
      inp.stick = null;
      keyboard.pending.clear();
      for (const slot of slots) slot.pending.clear();
    },
    /** Освобождает места отключённых перед новой партией. @returns {void} */
    resetSlots() {
      inp.clear();
      const active = slots.filter(s => s.connected);
      slots.splice(0, slots.length, ...active);
      offset = null;
    },
    poll, commands,
  };

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || inp.busy(e)) return;
    if (e.target?.matches?.('input, textarea, [contenteditable]') && e.code !== 'Escape') return;
    if (!MENU[e.code] && !KEYS[e.code]) return;
    e.preventDefault();
    if (e.repeat) return;
    inp.dev = 'keys';
    inp.onFirst?.();
    held.add(e.code);
    if (MENU[e.code]) queue.push({ k: MENU[e.code] });
    if (KEYS[e.code]) keyboard.pending.add(KEYS[e.code]);
  });
  addEventListener('keyup', e => held.delete(e.code));
  addEventListener('blur', inp.clear);

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('mousedown', e => {
    // Совместимые события мыши после касания подавляются через pointerdown.
    inp.dev = 'keys';
    inp.onFirst?.();
    if (e.button === 0) keyboard.pending.add(e.shiftKey ? 'heavy' : 'attack');
    if (e.button === 2) {
      mouseGuard = true;
      keyboard.pending.add('guard');
    }
  });
  addEventListener('mouseup', e => { if (e.button === 2) mouseGuard = false; });
  document.addEventListener('pointerdown', e => {
    const button = e.target.closest?.('[data-action]');
    if (!button && (e.target !== canvas || e.pointerType === 'mouse')) return;
    e.preventDefault();
    inp.dev = 'touch';
    inp.onFirst?.();
    if (button) {
      const action = button.dataset.action;
      touches.set(e.pointerId, action);
      keyboard.pending.add(action);
    } else if (!inp.stick) {
      inp.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY };
    }
    if (e.target.hasPointerCapture?.(e.pointerId) === false) e.target.setPointerCapture(e.pointerId);
  });
  document.addEventListener('pointermove', e => {
    if (inp.stick?.id !== e.pointerId) return;
    inp.stick.cx = e.clientX;
    inp.stick.cy = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    document.addEventListener(type, e => {
      if (inp.stick?.id === e.pointerId) inp.stick = null;
      touches.delete(e.pointerId);
    });
  }

  /** Читает все стандартные геймпады один раз за кадр. @returns {void} */
  function poll() {
    let pads = [];
    try {
      pads = Array.from(navigator.getGamepads?.() ?? []).filter(p => p?.connected && p.mapping === 'standard');
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
    }
    inp.pads = pads.length;
    // Сначала оставляем все действующие привязки. Потом занимаем освободившиеся места.
    for (const slot of slots) {
      slot.connected = pads.some(p => p.index === slot.index && p.id === slot.id);
      if (!slot.connected && slot.held.length) Object.assign(slot, device());
    }
    for (const pad of pads) {
      let slot = slots.find(s => s.connected && s.index === pad.index);
      if (!slot) {
        slot = slots.find(s => !s.connected && s.id === pad.id) ?? slots.find(s => !s.connected);
        if (!slot) {
          slot = device();
          slots.push(slot);
        }
        Object.assign(slot, { index: pad.index, id: pad.id, connected: true });
      }
      const down = pad.buttons.map(b => b.pressed || b.value > 0.5);
      const [x, y] = dead(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
      const tilt = direction(x, y);
      if (tilt && tilt !== slot.tilt) queue.push({ k: tilt });
      if (x || y || down.some(Boolean)) {
        inp.dev = 'pad';
        inp.brand = brandOf(pad.id);
      }
      down.forEach((pressed, i) => {
        if (!pressed || slot.held[i]) return;
        if (PAD[i]) slot.pending.add(PAD[i]);
        if (PAD_MENU[i]) queue.push({ k: PAD_MENU[i] });
      });
      slot.held = down;
      slot.tilt = tilt;
      [slot.mx, slot.my] = x || y ? [x, y] : dead(+!!down[15] - +!!down[14], +!!down[13] - +!!down[12]);
    }
    if (!pads.length && inp.dev === 'pad') inp.dev = coarse.matches ? 'touch' : 'keys';
  }

  /**
   * Забирает единичные нажатия только на первом шаге симуляции после опроса.
   * @param {number} count Число мест 1…4. При нехватке геймпадов первое место занимает клавиатура.
   * @returns {object[]} Команды в неизменном порядке мест до resetSlots.
   */
  function commands(count) {
    offset ??= count > 1 && inp.pads < count ? 1 : 0;
    const s = inp.stick;
    const way = new Set(Array.from(held, code => WAY[code]));
    [keyboard.mx, keyboard.my] = s
      ? dead((s.cx - s.x) / STICK, (s.cy - s.y) / STICK)
      : dead(+way.has('right') - +way.has('left'), +way.has('down') - +way.has('up'));
    const result = Array.from({ length: count }, (_, i) => {
      const pad = slots[i - offset], keys = i === 0;
      const axis = keys && (keyboard.mx || keyboard.my) ? keyboard : pad;
      const cmd = { mx: axis?.mx ?? 0, my: axis?.my ?? 0 };
      for (const k of Object.values(PAD)) cmd[k] = !!(pad?.pending.has(k) || keys && keyboard.pending.has(k));
      cmd.guard ||= !!pad?.held[4] || keys && (held.has('KeyL') || mouseGuard || [...touches.values()].includes('guard'));
      return cmd;
    });
    keyboard.pending.clear();
    for (const slot of slots) slot.pending.clear();
    return result;
  }
  return inp;
}
