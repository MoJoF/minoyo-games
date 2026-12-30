// Расчёт масштаба и размера кадра. Чистая функция, не зависит от DOM.
// Игра занимает всё окно: чем оно больше, тем больше магазина видно. Целый масштаб сохраняет
// равномерные пиксели (Pixel Art, ADR-005).
//
// Масштаб считается в ФИЗИЧЕСКИХ пикселях экрана (CSS-пиксели × devicePixelRatio).
// На ноутбуке с масштабированием Windows 125% окно 1534×690 CSS px — это 1918×862 физических px:
// в CSS-пикселях целый масштаб был бы 1 (мелкая картинка), в физических — 2.

/** Насколько больше базового кадра можно показать ради целого масштаба; дальше масштаб дробный. */
const MAX_ZOOM_OUT = 1.3;
/** Предел кадра, px мира: на очень вытянутых окнах (телефон стоймя) остаются поля. */
const MAX_WIDTH = 1400;
const MAX_HEIGHT = 540;

/**
 * @param {number} windowWidth  ширина окна, CSS px
 * @param {number} windowHeight  высота окна, CSS px
 * @param {number} baseWidth  наименьшая ширина кадра (640)
 * @param {number} baseHeight  наименьшая высота кадра (360)
 * @param {number} [pixelRatio=1]  window.devicePixelRatio
 * @param {number} [maxWidth]  предел кадра, px мира
 * @param {number} [maxHeight]
 * @returns {{ scale: number, width: number, height: number, left: number, top: number, cssWidth: number, cssHeight: number }}
 *   scale — физических пикселей экрана на один пиксель мира; width/height — размер кадра в пикселях мира;
 *   left/top/cssWidth/cssHeight — место холста в окне, CSS px.
 */
export function computeCanvasScale(windowWidth, windowHeight, baseWidth, baseHeight, pixelRatio = 1, maxWidth = MAX_WIDTH, maxHeight = MAX_HEIGHT) {
  const ratio = pixelRatio > 0 ? pixelRatio : 1;
  const screenW = Math.max(1, windowWidth * ratio);
  const screenH = Math.max(1, windowHeight * ratio);
  const fit = Math.min(screenW / baseWidth, screenH / baseHeight);
  const whole = Math.floor(fit);
  const scale = whole >= 1 && fit / whole <= MAX_ZOOM_OUT ? whole : fit;

  // Округление вверх: последний пиксель мира может чуть выйти за край окна, зато нет полосы.
  const frame = (screen, base, max) => Math.min(max, Math.max(base, Math.ceil(screen / scale - 0.001)));
  const width = frame(screenW, baseWidth, maxWidth);
  const height = frame(screenH, baseHeight, maxHeight);

  return {
    scale,
    width,
    height,
    // Целые физические пиксели, иначе холст размывается.
    left: Math.round((screenW - width * scale) / 2) / ratio,
    top: Math.round((screenH - height * scale) / 2) / ratio,
    cssWidth: (width * scale) / ratio,
    cssHeight: (height * scale) / ratio,
  };
}
