// Ввод: клавиатура, мышь, касания и геймпады сводятся к одному желанию игрока и к шагам по меню.
import { clamp } from '../core/vector.js';
import { actionOf } from './bindings.js';
import { brandOf, readPad } from './gamepad.js';

const NAV = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Enter: 'use', NumpadEnter: 'use', Space: 'use', Escape: 'back', Backspace: 'back', KeyP: 'pause' };
const PAD_NAV = { 0: 'use', 1: 'back', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const RING = 52, FAR = 1.55;                  // радиус стика под пальцем; во сколько раз дальше увести палец, чтобы лететь быстрее
const MOUSE = 0.0022, FINGER = 0.0052, STICK = 2.1;   // радиан на точку мыши, на точку пальца и в секунду от стика
const AGAIN = [0.42, 0.13];                   // стик в меню: первая пауза и повтор, секунды

/**
 * Создаёт ввод.
 *
 * @param {HTMLCanvasElement} canvas - Холст: по нему смотрят и ведут стик.
 * @param {object} set - Настройки из сохранения: bind, sens, invert, lefty. Читаются на ходу.
 * @param {{emit: Function}} bus - Шина событий: input:device.
 */
export function createInput(canvas, set, bus) {
  const held = new Set(), touch = new Set(), fingers = new Map(); let queue = [], turn = [0, 0], prev = [], padAt = -1, tilt = '', wait = 0, playing = false, listen = null, stick = null, locked = false;
  const input = {
    kind: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', brand: 'xbox', wish: { x: 0, y: 0, lift: 0, fast: false },
    /** Стик под пальцем для отрисовки: { x, y, dx, dy, ring } в точках экрана или null. */
    get stick() { return stick && { x: stick.x, y: stick.y, dx: stick.dx, dy: stick.dy, ring: RING }; },
    /** Подключён ли геймпад. */
    get padded() { return padAt >= 0; },
    /** Мы в полёте или в меню: от этого зависит, что значат кнопки. */
    set playing(on) { playing = on; locked = false; held.clear(); touch.clear(); fingers.clear(); stick = null; turn = [0, 0]; queue = []; if (!on && document.pointerLockElement === canvas) document.exitPointerLock(); },
    /** Нажатия, накопленные с прошлого кадра: up, down, left, right, use, back, menu, pause, unplugged. */
    take() { const q = queue; queue = []; return q; },
    /** Поворот взгляда с прошлого кадра в радианах: вправо и вверх. */
    turned() { const t = turn; turn = [0, 0]; return [t[0] * set.sens / 5, t[1] * set.sens / 5 * (set.invert ? -1 : 1)]; },
    /** Кнопка на экране: держат или отпустили. */
    hold(action, on) { if (on) { touch.add(action); use('touch'); } else touch.delete(action); },
    /** Ждать одну кнопку для настройки: catcher(код) или catcher(null), если передумали. device — 'keys' или 'pad'. */
    listen(device, catcher) { listen = catcher ? { device, catcher } : null; },
    /** Поймать мышь. Браузер может отказать: тогда смотрим, ведя мышь с нажатой кнопкой. */
    grab() { if (input.kind === 'keys' && document.pointerLockElement !== canvas) Promise.resolve(canvas.requestPointerLock?.()).catch(() => { /* смотрим с нажатой кнопкой мыши */ }); },
  };
  function use(kind, brand = input.brand) { if (input.kind === kind && input.brand === brand) return; input.kind = kind; input.brand = brand; bus.emit('input:device', { kind, brand }); }
  const caught = (code) => { const l = listen; listen = null; l.catcher(code); };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (listen) { e.preventDefault(); if (e.code === 'Escape') caught(null); else if (listen.device === 'keys') caught(e.code); return; }
    if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName) && e.code !== 'Escape') return;
    if (playing) { const a = actionOf(set.bind, e.code); if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) queue.push('menu'); } else if (a) held.add(e.code); else return; e.preventDefault(); use('keys'); return; }
    const k = NAV[e.code]; if (!k) return; e.preventDefault(); use('keys'); if (!e.repeat || !/use|back/.test(k)) queue.push(k);
  });
  addEventListener('keyup', (e) => { held.delete(e.code); if (e.code === 'Space') e.preventDefault(); });
  addEventListener('blur', () => { held.clear(); touch.clear(); fingers.clear(); stick = null; });
  addEventListener('resize', () => { fingers.clear(); stick = null; });   // экран повернули: старое начало стика уже за краем
  document.addEventListener('pointerlockchange', () => { const now = document.pointerLockElement === canvas; if (playing && locked && !now && input.kind === 'keys') queue.push('menu'); locked = now; });   // пауза, только если мышь поймали в этом полёте: событие о прошлом приходит с опозданием

  canvas.addEventListener('pointerdown', (e) => {
    if (!playing) return; e.preventDefault(); const mouse = e.pointerType === 'mouse'; use(mouse ? 'keys' : 'touch'); if (mouse) input.grab();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* палец уже подняли */ }
    const side = (e.clientX < innerWidth / 2) !== set.lefty; if (!mouse && side && !stick) stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; else fingers.set(e.pointerId, [e.clientX, e.clientY]);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!playing) return; if (document.pointerLockElement === canvas) { turn[0] += e.movementX * MOUSE; turn[1] -= e.movementY * MOUSE; return; }
    if (stick?.id === e.pointerId) { stick.dx = e.clientX - stick.x; stick.dy = e.clientY - stick.y; return; }
    const was = fingers.get(e.pointerId); if (!was) return; const k = e.pointerType === 'mouse' ? MOUSE : FINGER; turn[0] += (e.clientX - was[0]) * k; turn[1] -= (e.clientY - was[1]) * k; fingers.set(e.pointerId, [e.clientX, e.clientY]);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, (e) => { fingers.delete(e.pointerId); if (stick?.id === e.pointerId) stick = null; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  /** Раз в кадр: собрать желание игрока. dt — секунды с прошлого кадра. */
  input.poll = (dt) => {
    const keys = new Set([...held].map((code) => actionOf(set.bind, code))), on = (a) => (keys.has(a) || touch.has(a) ? 1 : 0); let x = on('right') - on('left'), y = on('forward') - on('back'), lift = on('up') - on('down'), fast = !!on('fast');
    if (stick) { const l = Math.hypot(stick.dx, stick.dy); if (l > 7) { const k = Math.min(1, l / RING) / l; x = stick.dx * k; y = -stick.dy * k; fast ||= l > RING * FAR; } }
    let pads = []; try { pads = [...navigator.getGamepads()].filter((p) => p?.connected && p.mapping === 'standard'); } catch { /* браузер без геймпадов */ }
    if (padAt >= 0 && !pads.some((p) => p.index === padAt)) { padAt = -1; prev = []; tilt = ''; if (input.kind === 'pad') { use('keys'); if (playing) queue.push('unplugged'); } }   // геймпад пропал: смотрим сами, событие приходит не во всех браузерах
    const pad = pads.sort((a, b) => b.timestamp - a.timestamp)[0];
    if (pad) {
      if (pad.index !== padAt) { padAt = pad.index; prev = []; } const { move, look, down } = readPad(pad), fresh = down.map((d, i) => d && prev[i] === false);
      if (move[0] || move[1] || look[0] || look[1] || down.some(Boolean)) use('pad', brandOf(pad.id));
      if (listen) { const i = fresh.indexOf(true); if (i === 9) caught(null); else if (i >= 0 && listen.device === 'pad') caught(i); }
      else if (playing) { if (fresh[9]) queue.push('menu'); if (move[0] || move[1]) [x, y] = move; const b = set.bind.pad; lift = lift || (down[b.up] ? 1 : 0) - (down[b.down] ? 1 : 0); fast ||= !!down[b.fast]; turn[0] += look[0] * STICK * dt; turn[1] += look[1] * STICK * dt; }
      else {
        fresh.forEach((f, i) => { if (f && PAD_NAV[i]) queue.push(PAD_NAV[i]); });
        const way = Math.abs(move[1]) > 0.6 ? (move[1] > 0 ? 'up' : 'down') : Math.abs(move[0]) > 0.6 ? (move[0] > 0 ? 'right' : 'left') : ''; wait -= dt; if (way && (way !== tilt || wait <= 0)) { queue.push(way); wait = AGAIN[way === tilt ? 1 : 0]; } tilt = way;
      }
      prev = down;
    }
    input.wish = { x: clamp(x, -1, 1), y: clamp(y, -1, 1), lift: clamp(lift, -1, 1), fast };
  };
  return input;
}
