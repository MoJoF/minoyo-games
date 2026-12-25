// Ввод на четверых: две половины клавиатуры, четыре геймпада и касания. Каждое устройство отдельно: куда идти, край вверх, нажатия.
import { T } from '../texts.js';

const KEYS = { KeyW: ['wasd', 'up'], KeyS: ['wasd', 'down'], KeyA: ['wasd', 'left'], KeyD: ['wasd', 'right'], KeyE: ['wasd', 'use'], Space: ['wasd', 'use'], KeyQ: ['wasd', 'lift'], ShiftLeft: ['wasd', 'lift'], ArrowUp: ['arrows', 'up'], ArrowDown: ['arrows', 'down'], ArrowLeft: ['arrows', 'left'], ArrowRight: ['arrows', 'right'], Enter: ['arrows', 'use'], NumpadEnter: ['arrows', 'use'], Slash: ['arrows', 'use'], ShiftRight: ['arrows', 'lift'], Period: ['arrows', 'lift'], Escape: ['wasd', 'menu'], KeyP: ['wasd', 'menu'], Backspace: ['wasd', 'back'] };
const PAD = { 0: 'use', 1: 'back', 2: 'lift', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' }, WAYS = ['up', 'down', 'left', 'right'];
const STICK = 44;
export const brandOf = (id = '') => (/045e|xbox|xinput/i.test(id) || !/054c|dualsense|dualshock|playstation|wireless controller|\bps[345]\b/i.test(id) ? 'xbox' : 'ps');
export function dead(x, y, zone = 0.22) { const l = Math.hypot(x, y); if (l < zone) return [0, 0]; const k = Math.min(1, (l - zone) / (0.95 - zone)) / l; return [x * k, y * k]; }

/**
 * Геймпад в одном виде: левый стик и 17 кнопок по стандартной раскладке. Если браузер раскладку не узнал,
 * берём обычный порядок кнопок; у PlayStation он свой, а крестовина бывает девятой осью. null — это не геймпад.
 */
export function padOf(g) {
  if (!g?.connected || g.axes.length < 2 || g.buttons.length < 8) return null; const on = g.buttons.map((b) => b.pressed || b.value > 0.5); if (g.mapping === 'standard') return { x: g.axes[0], y: g.axes[1], on, sure: true };
  const out = on.slice(0, 12); if (brandOf(g.id) === 'ps') [out[0], out[1], out[2]] = [on[1], on[2], on[0]]; while (out.length < 16) out.push(false); const h = ((g.axes[9] ?? 9) + 1) * 3.5, k = Math.round(h); if (k >= 0 && k < 8 && Math.abs(h - k) < 0.1) { out[12] = k === 7 || k < 2; out[15] = k > 0 && k < 4; out[13] = k > 2 && k < 6; out[14] = k > 4; }
  return { x: g.axes[0], y: g.axes[1], on: out, sure: false };
}

export function createInput(canvas) {
  const make = (id) => ({ id, kind: id.startsWith('pad') ? 'pad' : id, brand: 'xbox', x: 0, y: 0, lift: false, n: 0, held: new Set(), live: true }), devs = new Map(['wasd', 'arrows', 'touch'].map((i) => [i, make(i)])); let queue = [], stick = null; const old = [], tilt = [], awake = []; let born = 0;
  const inp = { devs, last: matchMedia('(pointer: coarse)').matches ? 'touch' : 'wasd', stick: null, onTap: null, onFirst: null, onType: null, busy: () => false, fingers: new Map(),
    /** Нажатия с прошлого кадра: { k, dev }. */
    take() { const q = queue; queue = []; return q; }, press(k, dev = inp.last) { const d = devs.get(dev); if (k === 'use' && d) d.n++; queue.push({ k, dev }); }, clear() { for (const d of devs.values()) d.held.clear(); queue = []; stick = null; inp.stick = null; inp.fingers.clear(); } };
  const first = () => inp.onFirst?.();
  addEventListener('keydown', (e) => { first(); if (e.ctrlKey || e.metaKey || e.altKey || inp.busy(e)) return; if (inp.onType?.(e)) { e.preventDefault(); return; } const b = KEYS[e.code]; if (!b) return; e.preventDefault(); inp.last = b[0]; devs.get(b[0]).held.add(b[1]); if (!e.repeat || WAYS.includes(b[1])) { if (e.repeat) queue.push({ k: b[1], dev: b[0], again: true }); else inp.press(b[1], b[0]); } });
  addEventListener('keyup', (e) => { const b = KEYS[e.code]; if (b) devs.get(b[0]).held.delete(b[1]); }); addEventListener('blur', () => inp.clear());
  // onTap вернёт true — попали по кнопке меню, 'lift' — палец держит край рояля, иначе это стик
  canvas.addEventListener('pointerdown', (e) => {
    first(); if (e.button > 0) return; e.preventDefault(); if (e.pointerType !== 'mouse') inp.last = 'touch'; const hit = inp.onTap?.(e.clientX, e.clientY, e.pointerType); if (hit === 'lift') { inp.fingers.set(e.pointerId, 'lift'); try { canvas.setPointerCapture(e.pointerId); } catch { /* палец уже подняли */ } return; }
    if (hit || stick || e.pointerType === 'mouse') return; try { canvas.setPointerCapture(e.pointerId); } catch { /* палец уже подняли */ } stick = inp.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => { if (stick?.id === e.pointerId) { stick.cx = e.clientX; stick.cy = e.clientY; } });
  const up = (e) => { inp.fingers.delete(e.pointerId); if (stick?.id === e.pointerId) stick = inp.stick = null; }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, up); addEventListener('pointerup', first); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  /** Раз в кадр. */
  inp.poll = () => {
    for (const id of ['wasd', 'arrows']) { const d = devs.get(id), on = (k) => (d.held.has(k) ? 1 : 0); d.x = on('right') - on('left'); d.y = on('down') - on('up'); d.lift = !!on('lift'); }
    const f = devs.get('touch'); f.x = f.y = 0; f.lift = [...inp.fingers.values()].includes('lift'); if (stick) { const dx = stick.cx - stick.x, dy = stick.cy - stick.y, l = Math.hypot(dx, dy), k = l < 8 ? 0 : Math.min(1, l / STICK) / l; f.x = dx * k; f.y = dy * k; }
    born ||= performance.now(); let pads = []; try { pads = [...navigator.getGamepads()]; } catch { /* браузер без геймпадов */ }
    for (let i = 0; i < Math.max(pads.length, old.length); i++) {   // после переподключения номер бывает и пятым, и шестым
      const g = pads[i], id = `pad${i}`, P = padOf(g); if (P && (P.sure || P.on.some(Boolean))) awake[i] = true; if (!P) awake[i] = false;   // незнакомое устройство слушаем только после первой кнопки: у него может «залипать» ось
      if (!awake[i]) { if (devs.has(id)) { const d = devs.get(id); d.live = false; d.x = d.y = 0; d.lift = false; } old[i] = null; continue; } if (!devs.has(id)) devs.set(id, make(id)); const d = devs.get(id); d.live = true; d.brand = brandOf(g.id);
      const now = P.on; [d.x, d.y] = dead(P.x, P.y); if (now[12] || now[13] || now[14] || now[15]) { d.x = now[15] - now[14]; d.y = now[13] - now[12]; } d.lift = !!(now[2] || now[5] || now[7]); if (now.some(Boolean) || d.x || d.y) inp.last = id;
      const fresh = !old[i] && performance.now() - born > 1500;   // браузер показывает геймпад только с первым нажатием — оно уже считается. А кнопку, зажатую с прошлого экрана, не слушаем
      now.forEach((v, b) => { if (v && (old[i] ? !old[i][b] : fresh)) { first(); if (PAD[b]) inp.press(PAD[b], id); } }); old[i] = now; const [lx, ly] = [P.x, P.y], a = Math.abs(ly) > 0.6 ? (ly < 0 ? 'up' : 'down') : Math.abs(lx) > 0.6 ? (lx < 0 ? 'left' : 'right') : ''; if (a && a !== tilt[i]) queue.push({ k: a, dev: id }); tilt[i] = a;
    }
  };
  /** Встряхнуть геймпад: сила 0…1, сколько мс. Не умеет — ничего не будет. */
  inp.rumble = (dev, power, ms) => { if (!dev?.startsWith('pad')) return; try { navigator.getGamepads()[+dev.slice(3)]?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: power, weakMagnitude: power * 0.6 })?.catch?.(() => {}); } catch { /* браузер без вибрации */ } };
  /** Имена кнопок устройства. */
  inp.names = (dev = inp.last) => { const d = devs.get(dev); return dev === 'touch' ? T.touch : dev === 'arrows' ? T.arrows : dev.startsWith('pad') ? T.pads[d?.brand || 'xbox'] : T.keys; };
  inp.named = (s, dev) => { const K = inp.names(dev); return s.replace(/\{([a-z]+)\}/g, (all, k) => K[k] ?? all); };
  return inp;
}
/** Стик на экране → направление в мире: вправо на экране — это вправо, а не вдоль стены. */
export function aim(x, y) { const wx = y + x / 2, wy = y - x / 2, l = Math.hypot(wx, wy), h = Math.min(1, Math.hypot(x, y)); return l < 1e-6 ? [0, 0] : [(wx / l) * h, (wy / l) * h]; }
