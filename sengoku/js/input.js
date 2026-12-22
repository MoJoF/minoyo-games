// Ввод: клавиатура, мышь и геймпад сводятся к одному набору команд.
const PRESS = { KeyJ: 'atk', Space: 'dodge', KeyF: 'skill', KeyR: 'ult' };
const PADS = { 2: 'atk', 0: 'dodge', 1: 'skill', 3: 'ult' };   // X, A, B, Y

export function createInput(canvas) {
  const keys = new Set(), once = new Set(), ui = new Set(), mouse = { x: 0, y: 0, used: false, right: false };
  const inp = { keys, mouse, turn: 0, zoom: 0, drag: 0, pad: false, lx: 0, ly: 0, run: false, block: false, onFirst: null };
  let prev = [], dragging = false, lastX = 0;
  const wake = () => { if (inp.onFirst) inp.onFirst(); };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    wake(); inp.pad = false; keys.add(e.code); ui.add(e.code);
    if (PRESS[e.code]) once.add(PRESS[e.code]);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); mouse.right = false; dragging = false; });
  canvas.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.used = true; inp.pad = false;
    if (dragging) { inp.drag += e.clientX - lastX; lastX = e.clientX; }
  });
  canvas.addEventListener('pointerdown', (e) => {
    wake(); canvas.focus(); mouse.x = e.clientX; mouse.y = e.clientY; mouse.used = true; inp.pad = false;
    if (e.button === 0) { once.add('atk'); ui.add('Click'); }
    if (e.button === 1) { dragging = true; lastX = e.clientX; e.preventDefault(); }
    if (e.button === 2) mouse.right = true;
  });
  addEventListener('pointerup', (e) => { if (e.button === 2) mouse.right = false; if (e.button === 1) dragging = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); inp.zoom += Math.sign(e.deltaY); }, { passive: false });

  /** Раз в кадр: оси и удержания. */
  inp.poll = () => {
    const k = (...c) => c.some((x) => keys.has(x));
    let x = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0), y = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    inp.turn = (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0);
    inp.run = k('ShiftLeft', 'ShiftRight'); inp.block = k('KeyK') || mouse.right;
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.connected && g.mapping === 'standard') : null;
    if (gp) {
      const dead = (a, b) => { const m = Math.hypot(a, b); if (m < 0.2) return [0, 0]; const s = Math.min(1, (m - 0.2) / 0.75) / m; return [a * s, b * s]; };
      const [gx, gy] = dead(gp.axes[0], gp.axes[1]), [rx] = dead(gp.axes[2] || 0, 0), now = gp.buttons.map((b) => b.pressed);
      if (gx || gy || rx || now.some(Boolean)) inp.pad = true;
      if (inp.pad) {
        if (gx || gy) { x = gx; y = -gy; inp.run = Math.hypot(gx, gy) > 0.85; }
        if (rx) inp.turn = rx;
        inp.block ||= now[4] || now[6];
      }
      now.forEach((d, i) => { if (d && !prev[i]) { wake(); ui.add('Pad' + i); if (PADS[i]) once.add(PADS[i]); if (i === 5) once.add('atk'); } });
      prev = now;
    }
    inp.lx = x; inp.ly = y;
  };
  /** Нажатия для логики: каждое срабатывает ровно один раз, даже если кадр короче шага. */
  inp.takeOnce = () => { const r = { atk: once.has('atk'), dodge: once.has('dodge'), skill: once.has('skill'), ult: once.has('ult') }; once.clear(); return r; };
  inp.takeUi = () => { const r = new Set(ui); ui.clear(); return r; };
  return inp;
}
