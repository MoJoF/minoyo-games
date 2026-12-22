// Ввод: клавиатура, мышь, касания и геймпад сводятся к одному набору команд.
import { TEXT } from './text.js';
import { brandOf } from './hints.js';

const PRESS = { KeyJ: 'atk', Space: 'dodge', KeyF: 'skill', KeyQ: 'ult', Enter: 'use', KeyE: 'use', KeyC: 'swap', KeyH: 'heal' };
// стик и крестовина в меню: влево и вправо
const PADS = { 2: 'atk', 0: 'dodge', 1: 'skill', 3: 'ult', 7: 'swap', 12: 'heal' };   // X, A, B, Y, RT, крестовина вверх

/** Кнопки на экране: центр и радиус в пикселях страницы, отсчёт от правого нижнего угла. */
const BUTTONS = [
  { id: 'atk', dx: 72, dy: 84, r: 45 }, { id: 'dodge', dx: 168, dy: 62, r: 34 },
  { id: 'block', dx: 60, dy: 184, r: 34 }, { id: 'skill', dx: 152, dy: 148, r: 34 }, { id: 'ult', dx: 138, dy: 232, r: 34 },
];
/** story — мы в истории: справа вверху ещё карта; swap — рядом есть напарница; rice — есть что съесть. */
export function touchLayout(W, H, { story = false, swap = false, rice = story } = {}) {
  const css = getComputedStyle(document.documentElement), inset = (k) => parseFloat(css.getPropertyValue(k)) || 0;
  const t = inset('--st'), r = inset('--sr'), b = inset('--sb'), l = inset('--sl');
  return {
    top: t, left: l, right: r, stick: { x: l + 92, y: H - b - 104, r: 52 },
    buttons: [...BUTTONS.map((k) => ({ ...k, x: W - r - k.dx, y: H - b - k.dy })), { id: 'pause', x: W - r - 32, y: t + 30, r: 24 }, ...(story ? [{ id: 'book', x: W - r - 98, y: t + 30, r: 27 }] : []), ...(rice ? [{ id: 'heal', x: l + 60, y: H - b - 208, r: 29 }] : []), ...(swap ? [{ id: 'swap', x: W - r - 218, y: H - b - 210, r: 29 }] : [])].map((k) => ({ ...k, label: TEXT.touch[k.id] })),
  };
}

export function createInput(canvas) {
  const keys = new Set(), once = new Set(), ui = new Set(), mouse = { x: 0, y: 0, used: false, left: false, fresh: false, right: false, mid: false, swing: false };   // swing — правую держат и ведут: крутится камера; mid — держат колесо: камера тоже крутится
  const inp = { keys, mouse, turn: 0, tilt: 0, zoom: 0, drag: 0, lift: 0, swipe: 0, swipes: false, pad: false, lx: 0, ly: 0, run: false, block: false, onFirst: null, playing: false, touch: matchMedia('(pointer: coarse)').matches, stick: null, held: new Set(), tap: null, pads: new Map(), brands: {}, split: false, near: false, glide: false, war: false, rice: false, story: false, mate: false };   // swipes — открыт длинный список: палец его прокручивает, swipe — на сколько точек; glide — ведём сачок: палец в любом месте — стик, короткое касание — «поднять»; near — рядом есть с чем поговорить: E и «удар» делают это; war — враг близко: правая кнопка ещё и блок
  const fingers = new Map(); let hold = 0;
  let prev = [], down = 0, lastX = 0, lastY = 0, rest = null;
  const wake = () => { if (inp.onFirst) inp.onFirst(); };
  /** Камеру ведут рукой: вбок — поворот, вверх и вниз — наклон. Вели почти ровно вбок — наклон не трогаем. */
  const swing = (dx, dy, k = 1) => { inp.drag += dx * k; if (Math.abs(dy) > Math.abs(dx) * 0.5) inp.lift += dy * k; };

  /** Кнопки мыши: 1 — левая, 2 — правая, 4 — колесо. Берём их все разом: пока одна зажата, про другую браузер отдельного нажатия не шлёт. */
  const buttons = (now, e) => {
    const fresh = now & ~down; down = now; mouse.left = !!(now & 1); mouse.fresh = mouse.left && (mouse.fresh || !!(fresh & 1)); mouse.right = !!(now & 2); mouse.mid = !!(now & 4); if (!(now & 2)) mouse.swing = false;
    if (fresh & 1) { once.add('atk'); ui.add('Click'); }
    if (fresh & 6) { lastX = e.clientX; lastY = e.clientY; }
  };

  addEventListener('keydown', (e) => {
    if (['INPUT', 'BUTTON', 'TEXTAREA'].includes(e.target.tagName)) return;   // печатают код комнаты или сохранения
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    wake(); inp.pad = inp.touch = false; keys.add(e.code); ui.add(e.code);
    if (PRESS[e.code]) once.add(PRESS[e.code]);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { fingers.clear(); inp.held.clear(); inp.stick = null; keys.clear(); buttons(0); });
  /** Зажато ровно то, на чём лежат пальцы. */
  const hands = () => { inp.held.clear(); for (const f of fingers.values()) if (f.role === 'button') inp.held.add(f.id); };
  // Касания: слева — стик под пальцем, справа — кнопки, мимо кнопок — поворот камеры
  const endTouch = (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    fingers.delete(e.pointerId);
    if (f.role === 'stick') { inp.stick = null; if (f.tap && e.type === 'pointerup' && Math.hypot(e.clientX - f.tap[0], e.clientY - f.tap[1]) < 14 && performance.now() - f.tap[2] < 320) f.role = 'tap'; }
    if (f.role === 'button') hands();
    if (f.role === 'tap' && e.type === 'pointerup') { inp.tap = { x: e.clientX, y: e.clientY }; ui.add('Click'); }
    wake();   // звук на телефоне разрешён только после отпускания пальца
  };
  const startTouch = (e) => {
    e.preventDefault(); inp.touch = true; inp.pad = false;
    const x = e.clientX, y = e.clientY, f = { role: 'tap', x, y }; fingers.set(e.pointerId, f);
    if (inp.glide && !inp.stick) { f.role = 'stick'; f.tap = [x, y, performance.now()]; inp.stick = { x, y, dx: 0, dy: 0 }; return; }
    if (!inp.playing) return;
    const L = touchLayout(canvas.clientWidth, canvas.clientHeight, { story: inp.story, swap: inp.mate, rice: inp.rice });
    const b = L.buttons.map((k) => [Math.hypot(k.x - x, k.y - y) - k.r, k]).sort((a, c) => a[0] - c[0])[0];
    if (b[0] < 9) {
      f.role = 'button'; f.id = b[1].id === 'atk' && inp.near ? 'use' : b[1].id; hands();   // рядом есть с кем поговорить — это уже не удар
      if (f.id === 'pause') ui.add('Escape'); else if (f.id === 'book') ui.add('Tab'); else if (f.id !== 'block') once.add(f.id);
      hold = performance.now() + 260;
    } else if (x < canvas.clientWidth * 0.46 && !inp.stick) { f.role = 'stick'; inp.stick = { x, y, dx: 0, dy: 0 }; }
    else f.role = 'camera';
  };
  const moveTouch = (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    if ((f.role === 'tap' && inp.swipes && Math.abs(e.clientY - f.y) > 10) || f.role === 'swipe') { f.role = 'swipe'; inp.swipe += e.clientY - f.y; f.y = e.clientY; }   // повели — это прокрутка, а не нажатие
    if (f.role === 'camera') { swing(e.clientX - f.x, e.clientY - f.y, 1.4); f.x = e.clientX; f.y = e.clientY; }
    if (f.role === 'stick' && inp.stick) {
      const s = inp.stick; let dx = e.clientX - s.x, dy = e.clientY - s.y; const d = Math.hypot(dx, dy);
      if (d > 52) { s.x += dx * (1 - 52 / d); s.y += dy * (1 - 52 / d); dx *= 52 / d; dy *= 52 / d; }   // стик тянется за пальцем
      s.dx = dx / 52; s.dy = dy / 52;
    }
  };
  addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') { moveTouch(e); return; }
    inp.touch = false;
    if (inp.pad) { rest ||= [e.clientX, e.clientY]; if (Math.hypot(e.clientX - rest[0], e.clientY - rest[1]) > 12) inp.pad = false; }   // мышь задели, пока играют геймпадом, — это ещё не смена управления
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.used = true;
    buttons(e.buttons, e);
    if (down & 6) {   // камеру ведут зажатой правой кнопкой или колесом; дрогнула рука на блоке — ещё не поворот
      const dx = e.clientX - lastX, dy = e.clientY - lastY; if (!(down & 4) && !mouse.swing && Math.hypot(dx, dy) < 6) return;
      mouse.swing = !!(down & 2); swing(dx, dy); lastX = e.clientX; lastY = e.clientY;
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') { startTouch(e); return; }
    inp.touch = false; inp.tap = { x: e.clientX, y: e.clientY };
    wake(); canvas.focus(); mouse.x = e.clientX; mouse.y = e.clientY; mouse.used = true; inp.pad = false;
    if (e.button) { e.preventDefault(); canvas.setPointerCapture?.(e.pointerId); }   // камеру можно вести и за край окна
    buttons(e.buttons, e);
  });
  addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') buttons(e.buttons, e); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); inp.zoom += e.deltaMode ? Math.sign(e.deltaY) : Math.max(-1, Math.min(1, e.deltaY / 100)); }, { passive: false });

  /** Раз в кадр: оси и удержания. */
  inp.poll = () => {
    const k = (...c) => c.some((x) => keys.has(x));
    let x = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0), y = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    inp.turn = inp.tilt = 0;   // с клавиатуры камеру не крутят: для этого мышь — зажать правую кнопку и вести
    inp.run = k('ShiftLeft', 'ShiftRight'); inp.block = k('KeyK') || (mouse.right && inp.war) || inp.held.has('block');
    if (inp.stick) {
      const d = Math.hypot(inp.stick.dx, inp.stick.dy);
      if (d > 0.15) { x = inp.stick.dx; y = -inp.stick.dy; inp.run = d > 0.85; }
    }
    if (inp.held.has('atk') && performance.now() > hold) { once.add('atk'); hold = performance.now() + 120; }   // удержание продолжает серию
    // каждый геймпад сам по себе — для игры вместе на одном экране
    const all = navigator.getGamepads ? [...navigator.getGamepads()].filter((g) => g && g.connected && g.mapping === 'standard') : [];
    for (const id of inp.pads.keys()) if (!all.some((g) => g.index === id)) { inp.pads.delete(id); delete inp.brands[id]; }
    for (const g of all) {
      if (!inp.brands[g.index]) inp.brands[g.index] = brandOf(g.id);
      const p = inp.pads.get(g.index) || { once: new Set(), ui: new Set(), prev: [], ax: 0, ay: 0 }; inp.pads.set(g.index, p);
      const m = Math.hypot(g.axes[0], g.axes[1]), s = m < 0.2 ? 0 : Math.min(1, (m - 0.2) / 0.75) / m, now = g.buttons.map((b) => b.pressed);
      p.lx = g.axes[0] * s; p.ly = -g.axes[1] * s; p.run = m > 0.85; p.block = !!(now[4] || now[6]); p.turn = Math.abs(g.axes[2] || 0) > 0.25 ? g.axes[2] : 0; p.tilt = Math.abs(g.axes[3] || 0) > 0.35 ? -g.axes[3] : 0;
      now.forEach((d, i) => { if (d && !p.prev[i]) { wake(); p.ui.add('Pad' + i); if (PADS[i]) p.once.add(PADS[i]); if (i === 5) p.once.add('atk'); } }); p.prev = now;
      const ax = Math.abs(g.axes[0]) > 0.6 ? Math.sign(g.axes[0]) : 0, ay = Math.abs(g.axes[1]) > 0.6 ? Math.sign(g.axes[1]) : 0;
      if (ax && ax !== p.ax) p.ui.add(ax < 0 ? 'Pad14' : 'Pad15'); if (ay && ay !== p.ay) p.ui.add(ay < 0 ? 'Pad12' : 'Pad13'); p.ax = ax; p.ay = ay;
    }
    const gp = inp.split ? null : navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g && g.connected && g.mapping === 'standard') : null;
    if (gp) {
      inp.brands.last = inp.brands[gp.index];
      const dead = (a, b) => { const m = Math.hypot(a, b); if (m < 0.2) return [0, 0]; const s = Math.min(1, (m - 0.2) / 0.75) / m; return [a * s, b * s]; };
      const [gx, gy] = dead(gp.axes[0], gp.axes[1]), [rx] = dead(gp.axes[2] || 0, 0), [ry] = dead(Math.abs(gp.axes[3] || 0) > 0.35 ? gp.axes[3] : 0, 0), now = gp.buttons.map((b) => b.pressed);
      if (gx || gy || rx || ry || now.some(Boolean)) { inp.pad = true; inp.touch = false; rest = null; }
      if (inp.pad) {
        if (gx || gy) { x = gx; y = -gy; inp.run = Math.hypot(gx, gy) > 0.85; }
        if (rx) inp.turn = rx; if (ry) inp.tilt = -ry;
        inp.block ||= now[4] || now[6];
      }
      now.forEach((d, i) => { if (d && !prev[i]) { wake(); ui.add('Pad' + i); if (PADS[i]) once.add(PADS[i]); if (i === 5) once.add('atk'); } });
      prev = now;
      const side = Math.abs(gp.axes[0]) > 0.6 ? Math.sign(gp.axes[0]) : 0; if (side && side !== inp.side) ui.add(side < 0 ? 'Pad14' : 'Pad15'); inp.side = side;
      const vert = Math.abs(gp.axes[1]) > 0.6 ? Math.sign(gp.axes[1]) : 0; if (vert && vert !== inp.vert) ui.add(vert < 0 ? 'Pad12' : 'Pad13'); inp.vert = vert;
    }
    if (!all.length) inp.pad = false;   // геймпад выдернули — подсказки снова от клавиш
    inp.lx = x; inp.ly = y;
  };
  /** Нажатия одного геймпада. */
  const press = (set, near) => { const r = {}; for (const k of ['atk', 'dodge', 'skill', 'ult', 'use', 'swap', 'heal']) r[k] = set.has(k); if (near && r.dodge) { r.use = true; r.dodge = false; } set.clear(); return r; };   // рядом с жителем «уворот» на геймпаде — это разговор
  inp.takePad = (p, near = false) => press(p.once, near);
  /** Нажатия для логики: каждое срабатывает ровно один раз, даже если кадр короче шага. */
  inp.takeOnce = () => press(once, inp.pad && inp.near);
  inp.takeUi = () => { const r = new Set(ui); ui.clear(); return r; };
  return inp;
}
