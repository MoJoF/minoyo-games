// Ввод: клавиатура, мышь, касания и геймпад сводятся к одному: куда идти (mx, my — по экрану) и нажатия use, phones, menu, full, back, up, down, left, right.
const KEYS = { KeyE: 'use', Space: 'use', Enter: 'use', NumpadEnter: 'use', KeyQ: 'phones', KeyH: 'phones', Escape: 'menu', KeyP: 'menu', KeyF: 'full', Backspace: 'back' };
const WAY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const PAD = { 0: 'use', 1: 'back', 2: 'phones', 3: 'phones', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
export const STICK = 46;   // на сколько пикселей увести палец, чтобы идти в полную силу
export const brandOf = (id = '') => (/045e|xbox|xinput/i.test(id) || !/054c|dualsense|dualshock|playstation|wireless controller|\bps[345]\b/i.test(id) ? 'xbox' : 'ps');
/** Мёртвая зона стика. */
export function dead(x, y, zone = 0.2) { const l = Math.hypot(x, y); if (l < zone) return [0, 0]; const k = Math.min(1, (l - zone) / (0.95 - zone)) / l; return [x * k, y * k]; }

export function createInput(canvas) {
  const held = new Set(); let queue = [], prev = [], tilt = '', stick = null;
  const inp = { dev: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', brand: 'xbox', mx: 0, my: 0, stick: null, onTap: null, onFirst: null, busy: () => false,
    /** Забрать нажатия, накопленные с прошлого кадра. */
    take() { const q = queue; queue = []; return q; }, press(k) { queue.push({ k }); }, clear() { held.clear(); queue = []; stick = null; inp.stick = null; } };
  const use = (d) => { inp.dev = d; }, first = () => inp.onFirst?.();
  addEventListener('keydown', (e) => {
    first(); if (e.ctrlKey || e.metaKey || e.altKey || inp.busy(e)) return; const k = KEYS[e.code], way = WAY[e.code], digit = /^(Digit|Numpad)(\d)$/.exec(e.code)?.[2]; if (!k && !way && !digit) return;
    e.preventDefault(); use('keys'); if (way) held.add(way); if (e.repeat && !way) return; queue.push({ k: k || way || 'digit', digit, again: e.repeat });
  });
  addEventListener('keyup', (e) => { if (WAY[e.code]) held.delete(WAY[e.code]); }); addEventListener('blur', () => { held.clear(); stick = null; inp.stick = null; });
  // Палец или мышь: onTap вернёт true, если попали по кнопке; иначе это ходьба — палец работает как стик, мышь ведёт Юну за собой.
  // Фокус забираем сами: preventDefault отменяет и его, а в чужой рамке (CrazyGames, itch.io) без фокуса не работают клавиши.
  canvas.addEventListener('pointerdown', (e) => {
    first(); if (e.button > 0) return; e.preventDefault(); window.focus?.(); canvas.focus?.({ preventScroll: true }); use(e.pointerType === 'mouse' ? 'keys' : 'touch'); if (inp.onTap?.(e.clientX, e.clientY) || stick) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* палец уже подняли */ } stick = { id: e.pointerId, mouse: e.pointerType === 'mouse', x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY }; inp.stick = stick;
  });
  canvas.addEventListener('pointermove', (e) => { if (stick?.id === e.pointerId) { stick.cx = e.clientX; stick.cy = e.clientY; } });
  const up = (e) => { if (stick?.id === e.pointerId) { stick = null; inp.stick = null; } }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, up);
  addEventListener('pointerup', first); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  /** Раз в кадр. me — где Юна на экране: за мышью она идёт от себя, а не от места нажатия. */
  inp.poll = (me) => {
    const on = (k) => (held.has(k) ? 1 : 0); let x = on('right') - on('left'), y = on('down') - on('up');
    if (stick) { const dx = stick.cx - (stick.mouse ? me[0] : stick.x), dy = stick.cy - (stick.mouse ? me[1] : stick.y), l = Math.hypot(dx, dy), k = l < (stick.mouse ? 14 : 8) ? 0 : Math.min(1, l / STICK) / l; x = dx * k; y = dy * k; }
    let pads = []; try { pads = [...navigator.getGamepads()].filter((p) => p && p.connected && p.mapping === 'standard'); } catch { /* браузер без геймпадов */ } const g = pads.sort((a, b) => b.timestamp - a.timestamp)[0];
    if (g) {
      const [lx, ly] = dead(g.axes[0], g.axes[1]), now = g.buttons.map((b) => b.pressed || b.value > 0.5); if (lx || ly || now.some(Boolean)) { inp.brand = brandOf(g.id); use('pad'); }
      now.forEach((d, i) => { if (d && !prev[i]) { first(); if (PAD[i]) queue.push({ k: PAD[i] }); } }); if (lx || ly) { x = lx; y = ly; } else if (now[12] || now[13] || now[14] || now[15]) { x = now[15] - now[14]; y = now[13] - now[12]; }
      const a = Math.abs(ly) > 0.6 ? (ly < 0 ? 'up' : 'down') : Math.abs(lx) > 0.6 ? (lx < 0 ? 'left' : 'right') : ''; if (a && a !== tilt) queue.push({ k: a, tilt: true }); tilt = a; prev = now;
    } else if (inp.dev === 'pad') use('keys');
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } inp.mx = x; inp.my = y;
  };
  return inp;
}
/** Имена кнопок вместо {use}, {phones}, {menu}. */
export const named = (s, inp, T) => { const K = inp.dev === 'pad' ? T.pads[inp.brand] : T.keys; return s.replace(/\{([a-z]+)\}/g, (all, k) => K[k] ?? all); };
