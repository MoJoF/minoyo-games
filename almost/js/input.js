// Ввод: клавиатура с мышью, касания и геймпад сводятся к одному набору команд.
// Обзор мышью захватывает курсор, пока идёт игра; ESC его возвращает и открывает меню. Можно и без мыши: поворот на Q и E или стрелками.
import { clamp } from './math.js';

const KEYS = { KeyF: 'use', Space: 'use', KeyR: 'light', KeyC: 'low', KeyV: 'call', Escape: 'pause', KeyP: 'pause', Digit1: 'one', Numpad1: 'one', Digit2: 'two', Numpad2: 'two' };
const NAV = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const PAD = { 0: 'use', 1: 'low', 2: 'light', 3: 'call', 9: 'pause', 12: 'up', 13: 'down', 14: 'up', 15: 'down' }, PADNAV = { 12: 'up', 13: 'down', 14: 'left', 15: 'right', 0: 'ok', 1: 'back', 9: 'back' };
export const STICK = 58;   // радиус стика на экране, в пикселях

/** Чей геймпад — по имени, которое сообщает браузер. 054c — номер Sony. */
export const brandOf = (id = '') => (/045e|xbox|xinput/i.test(id) || !/054c|dualsense|dualshock|playstation|wireless controller|\bps[345]\b/i.test(id) ? 'xbox' : 'ps');
/** Мёртвая зона стика и плавный разгон. */
export function dead(x, y, zone = 0.16) { const l = Math.hypot(x, y); if (l < zone) return [0, 0]; const k = Math.min(1, (l - zone) / (0.96 - zone)) / l; return [x * k, y * k]; }
/** Палец на стике: куда идти и бежать ли. Бег — когда палец увели за край. */
export function lean(dx, dy) { const l = Math.hypot(dx, dy), k = l < 9 ? 0 : Math.min(1, l / (STICK * 0.8)) / l; return { x: dx * k, y: -dy * k, run: l > STICK * 1.25 }; }

export function createInput(canvas) {
  const keys = new Set(), pressed = new Set(), fingers = new Map(); let lookX = 0, lookY = 0, prev = [], ax = '', wheel = 0, ours = false, asked = 0;   // ours — мышь отпускаем мы сами, а не игрок
  const inp = {
    dev: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard', brand: 'xbox', playing: false, sens: 1, invert: false,
    mx: 0, mz: 0, run: false, stick: null,
    onNav: null, onFirst: null, onLost: null, onDev: null,   // ход по меню; первое нажатие (для звука); мышь отпустили; сменили устройство
    press(k) { pressed.add(k); }, take(k) { const r = pressed.has(k); pressed.delete(k); return r; }, clear() { pressed.clear(); keys.clear(); fingers.clear(); inp.stick = null; lookX = lookY = 0; },
    get locked() { return document.pointerLockElement === canvas; },
    /** Захватить мышь. Браузер может отказать: сразу после ESC он ждёт около секунды. */
    async lock() { if (inp.dev !== 'keyboard' || inp.locked || !canvas.requestPointerLock) return true; asked = performance.now(); try { const r = canvas.requestPointerLock({ unadjustedMovement: true }); await r; } catch (e) { try { await canvas.requestPointerLock(); } catch { return false; } } return true; },
    unlock() { if (inp.locked) { ours = true; document.exitPointerLock(); } },
    /** Насколько повернуть голову с прошлого раза, в радианах. */
    look() { const r = [lookX, lookY]; lookX = lookY = 0; return r; },
  };
  const use = (d) => { if (inp.dev !== d) { inp.dev = d; if (inp.onDev) inp.onDev(d); } }, first = () => { if (inp.onFirst) inp.onFirst(); };
  const typing = (e) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);
  addEventListener('keydown', (e) => {
    first(); if (e.ctrlKey || e.metaKey || e.altKey) return; if (typing(e) && e.code !== 'Escape') { if (e.target.type !== 'range' || !['ArrowUp', 'ArrowDown'].includes(e.code)) return; }
    if (inp.playing) { if (KEYS[e.code] || NAV[e.code] || e.code === 'Tab') e.preventDefault(); if (e.repeat) return; use('keyboard'); keys.add(e.code); if (KEYS[e.code]) pressed.add(KEYS[e.code]); return; }
    if (e.code === 'Escape') { if (!e.repeat) inp.onNav?.('back'); return; } if (NAV[e.code]) { e.preventDefault(); use('keyboard'); inp.onNav?.(NAV[e.code]); }
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (!e.shiftKey) { keys.delete('ShiftLeft'); keys.delete('ShiftRight'); } });
  addEventListener('blur', () => { keys.clear(); fingers.clear(); inp.stick = null; });
  addEventListener('pointerdown', first); addEventListener('pointerup', first);
  document.addEventListener('pointerlockchange', () => { if (inp.locked) { ours = false; if (!inp.playing) inp.unlock(); return; } if (ours || performance.now() - asked < 500) { ours = false; return; } if (inp.onLost) inp.onLost(); });
  addEventListener('mousemove', (e) => { if (!inp.locked || !inp.playing || Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return; use('keyboard'); lookX += e.movementX * 0.0022 * inp.sens; lookY -= e.movementY * 0.0022 * inp.sens * (inp.invert ? -1 : 1); });
  addEventListener('mousedown', (e) => { if (inp.playing && inp.locked) { if (e.button === 0) pressed.add('use'); if (e.button === 2) pressed.add('light'); } });
  addEventListener('wheel', (e) => { if (inp.playing && Math.abs(e.deltaY) > 3) pressed.add(e.deltaY < 0 ? 'up' : 'down'); }, { passive: true });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // касания: левая часть экрана — стик под пальцем, правая — обзор
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { if (inp.playing) inp.lock(); return; } e.preventDefault(); use('touch'); if (!inp.playing) return; try { canvas.setPointerCapture(e.pointerId); } catch { /* палец уже подняли */ }
    const left = e.clientX < innerWidth * 0.45 && !inp.stick; if (left) inp.stick = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; fingers.set(e.pointerId, { role: left ? 'stick' : 'look', x: e.clientX, y: e.clientY });
  });
  canvas.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f) return;
    if (f.role === 'stick' && inp.stick) { inp.stick.dx = e.clientX - inp.stick.x; inp.stick.dy = e.clientY - inp.stick.y; }
    else if (f.role === 'look') { const k = 0.0052 * inp.sens; lookX += (e.clientX - f.x) * k; lookY -= (e.clientY - f.y) * k * (inp.invert ? -1 : 1); f.x = e.clientX; f.y = e.clientY; }
  });
  const up = (e) => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.role === 'stick') inp.stick = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('lostpointercapture', up);
  addEventListener('touchstart', () => use('touch'), { passive: true });

  /** Раз в кадр: оси, бег, поворот с клавиш и геймпада. */
  inp.poll = (dt) => {
    const on = (...k) => (k.some((c) => keys.has(c)) ? 1 : 0); let x = on('KeyD') - on('KeyA'), z = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), run = !!on('ShiftLeft', 'ShiftRight');
    const spin = on('ArrowRight', 'KeyE') - on('ArrowLeft', 'KeyQ'); wheel = spin ? Math.min(1, wheel + dt * 5) : 0; lookX += spin * (0.9 + wheel * 1.7) * dt * inp.sens;
    if (inp.stick) { const s = lean(inp.stick.dx, inp.stick.dy); x = s.x; z = s.y; run = s.run; }
    const g = [...(navigator.getGamepads?.() || [])].filter((p) => p && p.connected && p.mapping === 'standard').sort((a, b) => b.timestamp - a.timestamp)[0];
    if (g) {
      const [lx, ly] = dead(g.axes[0], g.axes[1]), [rx, ry] = dead(g.axes[2], g.axes[3], 0.12), now = g.buttons.map((b) => b.pressed || b.value > 0.5); if (lx || ly || rx || ry || now.some(Boolean)) { inp.brand = brandOf(g.id); use('pad'); }
      if (now.some((d, i) => d && !prev[i])) first();
      if (inp.playing) { if (lx || ly) { x = lx; z = -ly; } if (inp.dev === 'pad') run ||= now[6] || now[4] || now[10]; const c = (v) => v * Math.abs(v) ** 0.6; lookX += c(rx) * 2.9 * dt * inp.sens; lookY -= c(ry) * 2.1 * dt * inp.sens * (inp.invert ? -1 : 1); now.forEach((d, i) => { if (d && !prev[i] && PAD[i]) pressed.add(PAD[i]); }); if (now[7] && !prev[7]) pressed.add('use'); }
      else { now.forEach((d, i) => { if (d && !prev[i] && PADNAV[i]) inp.onNav?.(PADNAV[i]); }); const a = Math.abs(g.axes[1]) > 0.6 ? (g.axes[1] < 0 ? 'up' : 'down') : Math.abs(g.axes[0]) > 0.6 ? (g.axes[0] < 0 ? 'left' : 'right') : ''; if (a && a !== ax) inp.onNav?.(a); ax = a; }
      prev = now;
    } else if (inp.dev === 'pad') use('keyboard');
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } inp.mx = clamp(x, -1, 1); inp.mz = clamp(z, -1, 1); inp.run = !!run;
  };
  return inp;
}
/** Подставляет имена кнопок вместо {use}, {run} и других. T — слова из texts.js. */
export function named(s, dev, brand, T) { const K = dev === 'pad' ? T.pads[brand] : dev === 'touch' ? T.touch : T.keys; return String(s).replace(/\{([a-z]+)\}/g, (all, k) => K[k] ?? all); }
/** Подсказка под прицелом. На телефоне это сама кнопка, поэтому имя клавиши убираем. */
export function promptText(s, dev, brand, T) { if (dev !== 'touch') return named(s, dev, brand, T); const t = s.replace(/^\{use\} — /, ''); return t[0].toUpperCase() + t.slice(1); }
