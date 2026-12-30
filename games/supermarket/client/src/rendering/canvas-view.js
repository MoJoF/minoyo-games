// Холст игрового мира во всё окно: размер кадра зависит от окна, масштаб — через CSS.

import { GAME_CONFIG, VIEW } from '../core/config.js';
import { computeCanvasScale } from './canvas-scale.js';

const HUD_MARGIN = 6;
/** Кнопка «⏏» главной страницы, CSS px: ширина и отступ от края (index.html, #eject). */
const EJECT_SIZE = 34;
const EJECT_LEFT = 6;

/** Правый край кнопки «⏏», CSS px; 0 — игра открыта сама по себе, кнопки нет. */
function ejectRight() {
  if (window.self === window.top) return 0;
  try {
    const eject = window.parent.document.getElementById('eject');
    // У телефонов с вырезом кнопка сдвинута дальше от края.
    if (eject) return (parseFloat(window.parent.getComputedStyle(eject).left) || EJECT_LEFT) + EJECT_SIZE;
  } catch {
    // Чужая страница: место кнопки неизвестно.
  }
  return EJECT_LEFT + EJECT_SIZE;
}

export class CanvasView {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;

    // alpha:false включает LCD-сглаживание текста (цветная окантовка), поэтому оставляем прозрачный холст.
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is not available');
    this.ctx = ctx;
    this.base = GAME_CONFIG;
    this.#disableSmoothing();

    window.addEventListener('resize', () => this.resize());
    this.#watchPixelRatio();
    this.resize();
  }

  /** Наименьший кадр мира: разделённому экрану нужен больше обычного. */
  setBase(base = GAME_CONFIG) {
    if (this.base === base) return;
    this.base = base;
    this.resize();
  }

  /** Каким будет кадр с такой основой. Большой кадр разделённого экрана не ограничен обычным пределом. */
  measure(base) {
    const limits = base === GAME_CONFIG ? [] : [base.width * 2.2, base.height * 1.5];
    return computeCanvasScale(window.innerWidth, window.innerHeight, base.width, base.height, window.devicePixelRatio || 1, ...limits);
  }

  resize() {
    const { scale, width, height, left, top, cssWidth, cssHeight } = this.measure(this.base);
    VIEW.width = width;
    VIEW.height = height;
    const eject = ejectRight();
    const worldPerCss = (window.devicePixelRatio || 1) / scale;
    VIEW.hudLeft = eject ? Math.max(HUD_MARGIN, Math.ceil((eject + 6 - left) * worldPerCss)) : HUD_MARGIN;
    // Шапки окон меню начинаются правее кнопки «⏏» (styles/menus.css).
    document.documentElement.style.setProperty('--eject', `${eject ? Math.max(0, eject + 6 - left) : 0}px`);
    // Присваивание размера стирает холст, поэтому только при настоящей смене.
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.canvas.style.left = `${left}px`;
    this.canvas.style.top = `${top}px`;
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;
    // Смена размеров может сбросить состояние контекста.
    this.#disableSmoothing();
  }

  /** Перенос окна на монитор с другим масштабом меняет devicePixelRatio, а resize бывает не всегда. */
  #watchPixelRatio() {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    query.addEventListener('change', () => {
      this.resize();
      this.#watchPixelRatio();
    }, { once: true });
  }

  #disableSmoothing() {
    this.ctx.imageSmoothingEnabled = false;
  }
}
