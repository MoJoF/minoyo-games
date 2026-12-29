// Управление: клавиатура (две половины), до двух геймпадов и сенсорные кнопки.
// Всё сводится к {x, jump} на игрока и к нажатиям меню up, down, ok, back, menu.
const SETS = [{ KeyA: 'left', KeyD: 'right', KeyW: 'jump', Space: 'jump' }, { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump' }];
const MENU = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'up', ArrowRight: 'down', KeyW: 'up', KeyS: 'down', KeyA: 'up', KeyD: 'down', Escape: 'menu', KeyP: 'menu', Backspace: 'back', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok' };
const PAD_MENU = { 0: 'ok', 1: 'back', 9: 'menu', 12: 'up', 13: 'down', 14: 'up', 15: 'down' };

export const brandOf = (id = '') => (/054c|dualsense|dualshock|playstation|wireless controller|\bps[345]\b/i.test(id) && !/045e|xbox|xinput/i.test(id) ? 'ps' : 'xbox');

/**
 * Что делает один геймпад.
 *
 * @param {number[]} axes - Оси, первая — левый стик по горизонтали.
 * @param {boolean[]} buttons - Нажатые кнопки в стандартной раскладке.
 * @returns {{x:number, jump:boolean}} x от -1 до 1.
 */
export function padState(axes, buttons) {
  const stick = Math.abs(axes[0] ?? 0) > 0.3 ? Math.sign(axes[0]) : 0;
  return { x: (buttons[15] ? 1 : 0) - (buttons[14] ? 1 : 0) || stick, jump: !!(buttons[0] || buttons[1] || buttons[12]) };
}

/**
 * Раздаёт устройства игрокам: вдвоём левая половина клавиатуры и первый геймпад — первому игроку,
 * стрелки и второй геймпад — второму. Если геймпад один, он достаётся второму. В одиночку всё — первому.
 *
 * @param {Array<{x:number,jump:boolean}>} keys - Две половины клавиатуры.
 * @param {Array<{x:number,jump:boolean}>} pads - Подключённые геймпады.
 * @param {Array<{x:number,jump:boolean}>} touch - Две группы сенсорных кнопок.
 * @param {boolean} duo - Двое на одном устройстве.
 * @returns {Array<{x:number,jump:boolean}>} Ввод одного или двух игроков.
 */
export function assign(keys, pads, touch, duo) {
  const sum = (list) => ({ x: Math.max(-1, Math.min(1, list.reduce((n, s) => n + (s?.x ?? 0), 0))), jump: list.some((s) => s?.jump) });
  if (!duo) return [sum([...keys, ...pads, ...touch])];
  const [a, b] = pads.length > 1 ? pads : [null, pads[0]];
  return [sum([keys[0], a, touch[0]]), sum([keys[1], b, touch[1]])];
}

/** touch — блок с кнопками data-p (игрок) и data-k (left, right, jump). */
export function createInput(touchRoot) {
  const held = new Set(), fingers = new Map();
  let queue = [], prev = [], count = 0;
  const inp = {
    dev: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', brand: 'xbox', onFirst: null, onLost: null,
    take() { const q = queue; queue = []; return q; },
    clear() { held.clear(); fingers.clear(); queue = []; paint(); },
  };
  addEventListener('keydown', (e) => {
    inp.onFirst?.();
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input, textarea')) { if (e.code === 'Escape') queue.push('menu'); return; }
    const known = MENU[e.code] || SETS[0][e.code] || SETS[1][e.code];
    if (!known) return;
    e.preventDefault(); inp.dev = 'keys'; held.add(e.code);
    if (!e.repeat && MENU[e.code]) queue.push(MENU[e.code]);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => inp.clear());
  addEventListener('pointerdown', (e) => { inp.onFirst?.(); if (e.pointerType === 'touch') inp.dev = 'touch'; });
  addEventListener('pointerup', () => inp.onFirst?.());
  addEventListener('gamepadconnected', (e) => { inp.brand = brandOf(e.gamepad.id); });

  // Палец можно вести с кнопки на кнопку: смотрим, над какой он сейчас
  const under = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-k]');
  function paint() { for (const b of touchRoot.querySelectorAll('[data-k]')) b.classList.toggle('down', [...fingers.values()].includes(b)); }
  touchRoot.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId); fingers.set(e.pointerId, under(e)); paint(); });
  addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, under(e)); paint(); } });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (fingers.delete(e.pointerId)) paint(); });
  touchRoot.addEventListener('contextmenu', (e) => e.preventDefault());

  /** Раз в кадр. duo — двое на одном устройстве. Возвращает ввод игроков. */
  inp.poll = (duo) => {
    let pads = [];
    try { pads = [...navigator.getGamepads()].filter((p) => p && p.connected && p.mapping === 'standard'); } catch { /* браузер без геймпадов */ }
    if (pads.length < count && inp.dev === 'pad') inp.onLost?.();
    count = pads.length;
    const states = pads.map((pad, n) => {
      const down = pad.buttons.map((b) => b.pressed || b.value > 0.5);
      const tilt = pad.axes[1] < -0.6 ? 12 : pad.axes[1] > 0.6 ? 13 : 0;
      if (tilt) down[tilt] ||= 'tilt';
      const was = prev[n] ?? [];
      if (down.some(Boolean) || Math.abs(pad.axes[0]) > 0.3) { inp.dev = 'pad'; inp.brand = brandOf(pad.id); }
      down.forEach((d, i) => { if (d && !was[i]) { inp.onFirst?.(); if (PAD_MENU[i]) queue.push(PAD_MENU[i]); } });
      prev[n] = down;
      return padState(pad.axes, down.map((d) => d === true));
    });
    const keys = SETS.map((set) => {
      const on = (k) => Object.entries(set).some(([code, what]) => what === k && held.has(code));
      return { x: (on('right') ? 1 : 0) - (on('left') ? 1 : 0), jump: on('jump') };
    });
    const touch = [0, 1].map((p) => {
      const on = (k) => [...fingers.values()].some((b) => b && b.dataset.k === k && Number(b.dataset.p) === p);
      return { x: (on('right') ? 1 : 0) - (on('left') ? 1 : 0), jump: on('jump') };
    });
    return assign(keys, states, touch, duo);
  };
  return inp;
}
