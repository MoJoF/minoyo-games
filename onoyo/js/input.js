// Ввод: клавиатура, касания и геймпад сводятся к одному набору команд. Мыши в игре нет, а камера ведёт себя сама: camera.js.
// На клавиатуре два набора клавиш (keys.js). Одному годятся оба, а за общим столом у каждого свой: inp.boards.
import { TEXT } from './text.js';
import { brandOf } from './hints.js';
import { actOf, keyOf, taken } from './keys.js';

const PRESS = ['atk', 'dodge', 'skill', 'ult', 'use', 'swap', 'heal'];   // что срабатывает от нажатия; ходьбу, бег и блок держат
const FAR = 0.85, NEAR = 0.55;   // как далеко отклонить стик, чтобы побежать: обычно и с автобегом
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
    buttons: [...BUTTONS.map((k) => ({ ...k, x: W - r - k.dx, y: H - b - k.dy })), { id: 'pause', x: W - r - 32, y: t + 30, r: 24 }, ...(story ? [{ id: 'book', x: W - r - 102, y: t + 30, r: 30 }] : []), ...(rice ? [{ id: 'heal', x: l + 60, y: H - b - 208, r: 29 }] : []), ...(swap ? [{ id: 'swap', x: W - r - 218, y: H - b - 210, r: 29 }] : [])].map((k) => ({ ...k, label: TEXT.touch[k.id] })),
  };
}

export function createInput(canvas) {
  const keys = new Set(), once = new Set(), ui = new Set(), boards = [0, 1].map(() => ({ once: new Set(), lx: 0, ly: 0, run: false, block: false }));
  // capture — ждём новую клавишу для действия: следующее нажатие уйдёт туда; tilt — правый стик вверх и вниз: листает длинные списки
  const inp = { keys, boards, capture: null, tilt: 0, swipe: 0, swipes: false, pad: false, lx: 0, ly: 0, run: false, block: false, onFirst: null, playing: false, touch: matchMedia('(pointer: coarse)').matches, stick: null, held: new Set(), tap: null, finger: null, pads: new Map(), brands: {}, split: false, near: false, glide: false, rice: false, story: false, mate: false, auto: false };   // auto — автобег: бежим всегда, а клавиша бега замедляет до шага; swipes — открыт длинный список: палец его прокручивает, swipe — на сколько точек; glide — ведём сачок: палец в любом месте — стик, короткое касание — «поднять»; near — рядом есть с чем поговорить: «удар» на телефоне делает это
  const fingers = new Map(); let hold = 0;
  let prev = [];
  const wake = () => { if (inp.onFirst) inp.onFirst(); };
  addEventListener('keydown', (e) => {
    if (['INPUT', 'BUTTON', 'TEXTAREA'].includes(e.target.tagName)) return;   // печатают код комнаты или сохранения
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (inp.capture) { e.preventDefault(); if (!e.repeat) inp.capture(e.code); return; }
    if (taken(e.code) || ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return; shifts(e);
    wake(); inp.pad = inp.touch = false; keys.add(e.code); ui.add(e.code);
    boards.forEach((b, n) => { const a = actOf(n, e.code); if (PRESS.includes(a)) b.once.add(a); });
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); shifts(e); });
  /** Держали оба SHIFT, а Windows сказала только про один: когда не зажат никакой, отпускаем оба. */
  function shifts(e) { if (e.shiftKey === false && !/^Shift/.test(e.code)) { keys.delete('ShiftLeft'); keys.delete('ShiftRight'); } }
  addEventListener('blur', () => { fingers.clear(); inp.finger = null; inp.held.clear(); inp.stick = null; keys.clear(); });
  /** Зажато ровно то, на чём лежат пальцы. */
  const hands = () => { inp.held.clear(); for (const f of fingers.values()) if (f.role === 'button') inp.held.add(f.id); };
  // Касания: слева — стик на одном месте, справа — кнопки
  /** Куда палец отклонил стик. Стик стоит на месте; только в мини-играх, где он под пальцем (drift), основание тянется следом. */
  const lean = (s, x, y) => {
    let dx = x - s.x, dy = y - s.y; const d = Math.hypot(dx, dy);
    if (d > 52) { if (s.drift) { s.x += dx * (1 - 52 / d); s.y += dy * (1 - 52 / d); } dx *= 52 / d; dy *= 52 / d; }
    s.dx = dx / 52; s.dy = dy / 52;
  };
  const endTouch = (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    fingers.delete(e.pointerId); inp.finger = null;
    if (f.role === 'stick') { inp.stick = null; if (f.tap && e.type === 'pointerup' && Math.hypot(e.clientX - f.tap[0], e.clientY - f.tap[1]) < 14 && performance.now() - f.tap[2] < 320) f.role = 'tap'; }
    if (f.role === 'button') hands();
    if (f.role === 'tap' && e.type === 'pointerup') { inp.tap = { x: e.clientX, y: e.clientY }; ui.add('Click'); }
    wake();   // звук на телефоне разрешён только после отпускания пальца
  };
  const startTouch = (e) => {
    e.preventDefault(); inp.touch = true; inp.pad = false;
    const x = e.clientX, y = e.clientY, f = { role: 'tap', x, y }; fingers.set(e.pointerId, f); inp.finger = { x, y };   // finger — где сейчас палец: кнопка под ним светится
    if (inp.glide && !inp.stick) { f.role = 'stick'; f.tap = [x, y, performance.now()]; inp.stick = { x, y, dx: 0, dy: 0, drift: true }; return; }
    if (!inp.playing) return;
    const L = touchLayout(canvas.clientWidth, canvas.clientHeight, { story: inp.story, swap: inp.mate, rice: inp.rice });
    const b = L.buttons.map((k) => [Math.hypot(k.x - x, k.y - y) - k.r, k]).sort((a, c) => a[0] - c[0])[0];
    if (b[0] < 9) {
      f.role = 'button'; f.id = b[1].id === 'atk' && inp.near ? 'use' : b[1].id; hands();   // рядом есть с кем поговорить — это уже не удар
      if (f.id === 'pause') ui.add('Escape'); else if (f.id === 'book') ui.add('Tab'); else if (f.id !== 'block') once.add(f.id);
      hold = performance.now() + 260;
    } else if (x < canvas.clientWidth * 0.46 && !inp.stick) { f.role = 'stick'; inp.stick = { x: L.stick.x, y: L.stick.y, dx: 0, dy: 0 }; lean(inp.stick, x, y); }   // можно попасть и мимо кольца: идём в сторону пальца от середины
    else f.role = 'none';
  };
  const moveTouch = (e) => {
    const f = fingers.get(e.pointerId); if (!f) return; inp.finger = { x: e.clientX, y: e.clientY };
    if ((f.role === 'tap' && inp.swipes && Math.abs(e.clientY - f.y) > 10) || f.role === 'swipe') { f.role = 'swipe'; inp.swipe += e.clientY - f.y; f.y = e.clientY; }   // повели — это прокрутка, а не нажатие
    if (f.role === 'stick' && inp.stick) lean(inp.stick, e.clientX, e.clientY);
  };
  addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);

  canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') moveTouch(e); });
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') startTouch(e); });   // перо считаем пальцем
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  /** Раз в кадр: оси и удержания. */
  inp.poll = () => {
    let x = 0, y = 0, shift = false; const far = inp.auto ? NEAR : FAR; inp.tilt = 0; inp.block = inp.held.has('block');
    boards.forEach((b, n) => {
      const on = (a) => (keys.has(keyOf(n, a)) ? 1 : 0); b.lx = on('right') - on('left'); b.ly = on('up') - on('down'); const l = Math.hypot(b.lx, b.ly); if (l > 1) { b.lx /= l; b.ly /= l; }
      b.run = !!on('run') !== inp.auto; b.block = !!on('block'); x += b.lx; y += b.ly; shift ||= !!on('run'); inp.block ||= b.block;
    }); inp.run = shift !== inp.auto;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (inp.stick) {
      const d = Math.hypot(inp.stick.dx, inp.stick.dy);
      if (d > 0.15) { x = inp.stick.dx; y = -inp.stick.dy; inp.run = d > far; }
    }
    if (inp.held.has('atk') && performance.now() > hold) { once.add('atk'); hold = performance.now() + 120; }   // удержание продолжает серию
    // каждый геймпад сам по себе — для игры вместе на одном экране
    const all = navigator.getGamepads ? [...navigator.getGamepads()].filter((g) => g && g.connected && g.mapping === 'standard') : [];
    for (const id of inp.pads.keys()) if (!all.some((g) => g.index === id)) { inp.pads.delete(id); delete inp.brands[id]; }
    for (const g of all) {
      if (!inp.brands[g.index]) inp.brands[g.index] = brandOf(g.id);
      const p = inp.pads.get(g.index) || { once: new Set(), ui: new Set(), prev: [], ax: 0, ay: 0 }; inp.pads.set(g.index, p);
      const m = Math.hypot(g.axes[0], g.axes[1]), s = m < 0.2 ? 0 : Math.min(1, (m - 0.2) / 0.75) / m, now = g.buttons.map((b) => b.pressed);
      p.lx = g.axes[0] * s; p.ly = -g.axes[1] * s; p.run = m > far; p.block = !!(now[4] || now[6]); p.tilt = Math.abs(g.axes[3] || 0) > 0.35 ? -g.axes[3] : 0;
      now.forEach((d, i) => { if (d && !p.prev[i]) { wake(); p.ui.add('Pad' + i); if (PADS[i]) p.once.add(PADS[i]); if (i === 5) p.once.add('atk'); } }); p.prev = now;
      const ax = Math.abs(g.axes[0]) > 0.6 ? Math.sign(g.axes[0]) : 0, ay = Math.abs(g.axes[1]) > 0.6 ? Math.sign(g.axes[1]) : 0;
      if (ax && ax !== p.ax) p.ui.add(ax < 0 ? 'Pad14' : 'Pad15'); if (ay && ay !== p.ay) p.ui.add(ay < 0 ? 'Pad12' : 'Pad13'); p.ax = ax; p.ay = ay;
    }
    const live = (g) => g && (g.buttons.some((b) => b.pressed) || Math.hypot(g.axes[0], g.axes[1]) > 0.5), cur = all.find((g) => g.index === inp.hot);
    const gp = inp.split ? null : (live(cur) ? cur : all.find(live) || cur || all[0]) || null; if (gp) inp.hot = gp.index;   // играют тем геймпадом, который трогали последним
    if (gp) {
      inp.brands.last = inp.brands[gp.index];
      const dead = (a, b) => { const m = Math.hypot(a, b); if (m < 0.2) return [0, 0]; const s = Math.min(1, (m - 0.2) / 0.75) / m; return [a * s, b * s]; };
      const [gx, gy] = dead(gp.axes[0], gp.axes[1]), [ry] = dead(Math.abs(gp.axes[3] || 0) > 0.35 ? gp.axes[3] : 0, 0), now = gp.buttons.map((b) => b.pressed);
      if (gx || gy || ry || now.some(Boolean)) { inp.pad = true; inp.touch = false; }
      if (inp.pad) {
        if (gx || gy) { x = gx; y = -gy; inp.run = Math.hypot(gx, gy) > far; }
        if (ry) inp.tilt = -ry;
        inp.block ||= now[4] || now[6];
      }
      now.forEach((d, i) => { if (d && !prev[i]) { wake(); ui.add('Pad' + i); if (PADS[i]) once.add(PADS[i]); if (i === 5) once.add('atk'); } });
      prev = now;
      const side = Math.abs(gp.axes[0]) > 0.6 ? Math.sign(gp.axes[0]) : 0; if (side && side !== inp.side) ui.add(side < 0 ? 'Pad14' : 'Pad15'); inp.side = side;
      const vert = Math.abs(gp.axes[1]) > 0.6 ? Math.sign(gp.axes[1]) : 0; if (vert && vert !== inp.vert) ui.add(vert < 0 ? 'Pad12' : 'Pad13'); inp.vert = vert;
    }
    if (!all.length) inp.pad = false;   // геймпад выдернули — подсказки снова от клавиш
    inp.lx = x; inp.ly = y; if (inp.split && (inp.stick || inp.held.size)) Object.assign(boards[0], { lx: x, ly: y, run: inp.run, block: inp.block });   // за общим столом касания — у первого набора
  };
  /** Нажатия одного геймпада. */
  const press = (set, near) => { const r = {}; for (const k of ['atk', 'dodge', 'skill', 'ult', 'use', 'swap', 'heal']) r[k] = set.has(k); if (near && r.dodge) { r.use = true; r.dodge = false; } set.clear(); return r; };   // рядом с жителем «уворот» на геймпаде — это разговор
  inp.takePad = (p, near = false) => press(p.once, near);
  /** Нажатия для логики: каждое срабатывает ровно один раз, даже если кадр короче шага. */
  inp.takeOnce = () => { for (const b of boards) { for (const a of b.once) once.add(a); b.once.clear(); } return press(once, inp.pad && inp.near); };
  /** То же для одной половины клавиатуры, когда за столом двое. */
  inp.takeBoard = (n) => { const b = boards[n].once; if (!n) { for (const a of once) b.add(a); once.clear(); } return press(b); };
  inp.takeUi = () => { const r = new Set(ui); ui.clear(); return r; };
  return inp;
}
