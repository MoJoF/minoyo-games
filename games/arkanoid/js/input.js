// --- УПРАВЛЕНИЕ: клавиатура, мышь, тач (Pointer Events) ---
//
// Мышь: платформа следует за курсором. Пока мяч на платформе — клик запускает его
//   по прицелу, а если зажать кнопку и повести мышь, прицел смотрит на курсор.
//   Колесо и Q / E тоже поворачивают прицел.
// Тач: платформа ездит за пальцем относительно (палец не закрывает мяч), можно
//   водить пальцем где угодно на экране, в том числе под полем. Пока мяч на
//   платформе — касание поля выше платформы направляет прицел туда, отпускание
//   запускает мяч. Короткий тап — тоже запуск.
import { AIM } from './config.js';
import { canvas, field, state, paddle, keys } from './state.js';
import { placeAttached, setAim } from './balls.js';
import { primaryAction, togglePause, toggleSound, toggleMusic } from './game.js';
import { wakeAudio, handleEscape, isOverlayOpen } from './ui.js';
import { setTouchMode } from './layout.js';

const TAP_SLOP = 10;         // CSS-пикселей: сдвиг меньше — это тап, а не перетаскивание
const MOUSE_AIM_SLOP = 6;    // мышь с зажатой кнопкой — прицел после такого сдвига
const WHEEL_STEP = 0.06;

// Платформа двигается только в игре: на паузе и в меню её не сдвинуть.
const canMovePaddle = () => (state.gameState === 'SERVE' || state.gameState === 'PLAYING') && paddle.stun === 0;
const canAim = () => (state.gameState === 'SERVE' || state.gameState === 'PLAYING') && state.balls.some(b => b.attached);

function toField(e) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return { x: 0, y: 0 };
  return {
    x: (e.clientX - rect.left) * field.w / rect.width,
    y: (e.clientY - rect.top) * field.h / rect.height
  };
}

function syncAttached() {
  state.balls.forEach(ball => { if (ball.attached) placeAttached(ball); });
}

function movePaddleTo(x) {
  if (!canMovePaddle()) return;
  paddle.x = Math.max(0, Math.min(field.w - paddle.width, x - paddle.width / 2));
  syncAttached();
}

function movePaddleBy(dx) {
  if (!canMovePaddle()) return;
  paddle.x = Math.max(0, Math.min(field.w - paddle.width, paddle.x + dx));
  syncAttached();
}

// Прицел смотрит из центра прилипших мячей на точку p. Точки ниже мяча не годятся.
function aimAt(p) {
  const attached = state.balls.filter(b => b.attached);
  if (!attached.length) return;
  const ox = attached.reduce((s, b) => s + b.x, 0) / attached.length;
  const oy = attached[0].y;
  const dy = oy - p.y;
  if (dy < 12) return;
  setAim(Math.atan2(p.x - ox, dy));
}

// --- Клавиатура ---

const AIM_KEYS = { KeyQ: 'aimLeft', KeyE: 'aimRight' };
const MOVE_KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

function bindKeyboard() {
  window.addEventListener('keydown', (e) => {
    // Пока игрок печатает название уровня или код — клавиши не управляют игрой
    if (e.code !== 'Escape' && e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    wakeAudio();
    if (MOVE_KEYS[e.code]) keys[MOVE_KEYS[e.code]] = true;
    if (AIM_KEYS[e.code]) keys[AIM_KEYS[e.code]] = true;

    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      // Пробел: подача / отрыв прилипших мячей / пропуск баннера, иначе — пауза
      if (!primaryAction() && (state.gameState === 'PLAYING' || state.gameState === 'PAUSED')) {
        togglePause();
      }
    }

    if (e.code === 'KeyP') togglePause();
    if (e.code === 'KeyM') toggleSound();
    if (e.code === 'KeyN') toggleMusic();
    if (e.code === 'Escape') handleEscape();
  });

  window.addEventListener('keyup', (e) => {
    if (MOVE_KEYS[e.code]) keys[MOVE_KEYS[e.code]] = false;
    if (AIM_KEYS[e.code]) keys[AIM_KEYS[e.code]] = false;
  });

  // Окно потеряло фокус — отпускаем все клавиши, чтобы платформа не уехала сама
  window.addEventListener('blur', () => {
    Object.keys(keys).forEach(k => { keys[k] = false; });
  });
}

// --- Мышь, тач, перо ---

let drag = null; // { id, touch, mode: 'paddle' | 'aim' | 'aim-pending', sx, sy, lastX, moved }

// Касание пустого места страницы (не кнопки и не меню) тоже управляет платформой
function isFreeTouchTarget(target) {
  if (target === canvas) return true;
  if (!(target instanceof Element)) return false;
  return !target.closest('button, a, .overlay, .header-bar');
}

function onPointerDown(e) {
  const touch = e.pointerType !== 'mouse';
  if (!touch && (e.target !== canvas || e.button !== 0)) return;
  if (touch && !isFreeTouchTarget(e.target)) return;
  if (isOverlayOpen()) return;
  if (drag) return; // второй палец не перехватывает управление

  setTouchMode(touch);
  e.preventDefault();
  wakeAudio();
  if (e.target === canvas && canvas.setPointerCapture) {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* не критично */ }
  }

  const p = toField(e);
  let mode = 'paddle';
  if (canAim()) {
    if (!touch) mode = 'aim-pending';
    else if (p.y >= 0 && p.y < paddle.y - AIM.touchZone) mode = 'aim';
  }
  drag = { id: e.pointerId, touch, mode, sx: e.clientX, sy: e.clientY, lastX: p.x, moved: false };

  if (mode === 'aim') aimAt(p);
  else if (mode === 'paddle' && !touch) movePaddleTo(p.x);
}

function onPointerMove(e) {
  const p = toField(e);
  if (!drag) {
    // Обычное движение мыши над полем — платформа за курсором
    if (e.pointerType === 'mouse' && e.target === canvas) {
      setTouchMode(false);
      movePaddleTo(p.x);
    }
    return;
  }
  if (e.pointerId !== drag.id) return;
  if (drag.touch) e.preventDefault();

  const dist = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
  if (dist > TAP_SLOP) drag.moved = true;
  if (drag.mode === 'aim-pending' && dist > MOUSE_AIM_SLOP) drag.mode = 'aim';

  if (drag.mode === 'aim') {
    if (canAim()) aimAt(p);
  } else if (drag.mode === 'paddle') {
    if (drag.touch) movePaddleBy(p.x - drag.lastX);
    else movePaddleTo(p.x);
  }
  drag.lastX = p.x;
}

function onPointerUp(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  drag = null;

  // Касание на паузе — продолжить игру
  if (state.gameState === 'PAUSED' && (state.runActive || state.online.inGame) && !isOverlayOpen()) {
    if (!d.moved) togglePause();
    return;
  }
  // Перетаскивание платформы пальцем не запускает мяч: можно спокойно встать и прицелиться
  if (d.touch && d.mode === 'paddle' && d.moved) return;
  primaryAction();
}

function onPointerCancel(e) {
  if (drag && e.pointerId === drag.id) drag = null;
}

function onWheel(e) {
  if (!canAim()) return;
  e.preventDefault();
  setAim(state.aim + Math.sign(e.deltaY || e.deltaX) * WHEEL_STEP);
}

function bindPointer() {
  document.addEventListener('pointerdown', onPointerDown, { passive: false });
  document.addEventListener('pointermove', onPointerMove, { passive: false });
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  // Без этого долгий тап на iOS вызывает меню и лупу
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function bindInput() {
  bindKeyboard();
  bindPointer();
}
