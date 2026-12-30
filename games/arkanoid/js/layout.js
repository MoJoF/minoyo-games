// --- РАЗМЕТКА: холст под любой экран ---
// Ширина поля всегда 800 единиц (под неё сделаны уровни). Высота растёт на
// вытянутых экранах до 760: добавка идёт сверху, над уровнем (field.top), темп игры почти не меняется.
// Холст рисуется в разрешении экрана (devicePixelRatio), поэтому чёткий на ретине.
import { PADDLE } from './config.js';
import { canvas, field, view, state, paddle } from './state.js';
import { placeAttached } from './balls.js';
import { pauseIfPlaying } from './game.js';

const MAX_CSS_SCALE = 1.6;       // на больших мониторах не раздуваем поле бесконечно
const MAX_RENDER_SCALE = 2.5;    // предел пикселей холста на единицу поля
const HEIGHT_HYSTERESIS = 40;    // мелкие изменения окна в игре не меняют высоту поля

const wrapper = document.querySelector('.game-wrapper');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v) => parseFloat(v) || 0;

function boxExtra(el, axis) {
  const cs = getComputedStyle(el);
  return axis === 'x'
    ? num(cs.paddingLeft) + num(cs.paddingRight) + num(cs.borderLeftWidth) + num(cs.borderRightWidth)
    : num(cs.paddingTop) + num(cs.paddingBottom) + num(cs.borderTopWidth) + num(cs.borderBottomWidth);
}

// Сколько места по оси занимают шапка и подсказка (всё в потоке, кроме холста и окон).
// Не берём размер самой карточки: на телефоне она растянута на весь экран.
function chromeAlong(axis) {
  let total = boxExtra(wrapper, axis);
  for (const el of wrapper.children) {
    if (el === canvas) continue;
    const cs = getComputedStyle(el);
    if (cs.position === 'absolute' || cs.display === 'none') continue;
    total += axis === 'x'
      ? el.offsetWidth + num(cs.marginLeft) + num(cs.marginRight)
      : el.offsetHeight + num(cs.marginTop) + num(cs.marginBottom);
  }
  return total;
}

// Новая высота поля. Добавка идёт сверху, поэтому вся сцена (блоки, босс,
// мячи, капсулы, платформа) просто сдвигается по вертикали целиком.
function setFieldHeight(h) {
  if (h === field.h) return;
  const dy = h - field.h;
  const inGame = state.gameState === 'PLAYING' || state.gameState === 'SERVE';
  field.h = h;
  field.top = h - field.minH;
  paddle.y = h - PADDLE.bottomGap;

  const shift = (o) => { o.y += dy; };
  state.bricks.forEach(row => row.forEach(shift));
  if (state.boss) shift(state.boss);
  state.balls.forEach(ball => {
    if (ball.attached) placeAttached(ball);
    else shift(ball);
    ball.trail.forEach(shift);
  });
  [state.capsules, state.lasers, state.projectiles, state.particles, state.floaters].forEach(list => list.forEach(shift));
  if (inGame) pauseIfPlaying(); // поворот экрана посреди игры — пауза
}

export function fitLayout() {
  if (!wrapper) return;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const body = getComputedStyle(document.body);
  const freeW = vw - num(body.paddingLeft) - num(body.paddingRight);
  const freeH = vh - num(body.paddingTop) - num(body.paddingBottom);
  const row = getComputedStyle(wrapper).flexDirection === 'row';

  let s = 1;
  // Два прохода: шапка может перенестись на другую строку при новой ширине.
  for (let pass = 0; pass < 2; pass++) {
    const chromeW = row ? chromeAlong('x') : boxExtra(wrapper, 'x');
    const chromeH = row ? boxExtra(wrapper, 'y') : chromeAlong('y');
    const availW = Math.max(200, freeW - chromeW);
    const availH = Math.max(150, freeH - chromeH);

    let h = clamp(Math.round((field.w * availH / availW) / 10) * 10, field.minH, field.maxH);
    const playing = state.gameState === 'PLAYING';
    if (playing && Math.abs(h - field.h) < HEIGHT_HYSTERESIS) h = field.h;
    setFieldHeight(h);

    s = Math.min(availW / field.w, availH / field.h, MAX_CSS_SCALE);
    canvas.style.width = `${Math.floor(field.w * s)}px`;
    canvas.style.height = `${Math.floor(field.h * s)}px`;
  }

  const dpr = window.devicePixelRatio || 1;
  const k = clamp(s * dpr, 0.5, MAX_RENDER_SCALE);
  const bw = Math.round(field.w * k);
  const bh = Math.round(field.h * k);
  if (canvas.width !== bw) canvas.width = bw;
  if (canvas.height !== bh) canvas.height = bh;

  view.cssScale = s;
  view.renderScale = bw / field.w;
  // Надписи на поле: на маленьком экране крупнее, чтобы читались
  view.textScale = clamp(0.8 / s, 1, 1.9);
}

export function setTouchMode(touch) {
  if (view.touch === touch) return;
  view.touch = touch;
  document.body.classList.toggle('touch', touch);
}

export function bindLayout() {
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fitLayout();
    });
  };
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', schedule);
  // Шрифты и разметка шапки могут догрузиться позже
  window.addEventListener('load', schedule);

  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  view.touch = !coarse; // чтобы setTouchMode сработал
  setTouchMode(!!coarse);
  fitLayout();
}
