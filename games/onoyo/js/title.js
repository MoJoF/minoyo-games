// Название, разрубленное катаной: буквы целы → вспышка клинка по диагонали → половины расходятся.
import { clamp, smooth } from './math.js';

const ROWS = 13;                       // высота надписи в знаках
export const CUT = { at: 0.9, sweep: 0.13, part: 0.75 };   // когда удар, сколько летит клинок, сколько расходятся половины
// Ячейка читается четвертями: какие из них закрашены — такой и знак (верх-лево 1, верх-право 2, низ-лево 4, низ-право 8)
const QUADS = [' ', "'", "'", '"', '.', '[', '/', 'P', '.', '\\', ']', '?', '_', 'L', 'd', '#'];
const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
const FONT = '900 100px "Arial Black", Arial, sans-serif';

/** Рисует надпись с левого верхнего знака (x, y) шириной w; t — секунды от начала заставки. Возвращает высоту. */
export function drawTitle(ui, x, y, w, t) {
  const PX = 4, PY = 8, W = w * PX, H = (ROWS + 3) * PY, top = 1.5 * PY, h = ROWS * PY;   // 4×8 точек на знак — пропорции знака сохранены
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const cut = clamp((t - CUT.at) / CUT.sweep, 0, 1), open = t < CUT.at + 0.12 ? 0 : 1 - (1 - smooth((t - CUT.at - 0.12) / CUT.part)) ** 2;
  // линия разреза: слева снизу — направо вверх
  const a = [-PX * 2, top + h * 0.98], b = [W + PX * 2, top + h * 0.02], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
  const slip = open * W * 0.014, gap = open * PY * 0.95;

  cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, W, H); cx.fillStyle = '#fff'; cx.font = FONT; cx.textBaseline = 'alphabetic';
  const m = cx.measureText('ONOYO'), tw = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  for (const s of [-1, 1]) {   // −1 — верхняя половина съезжает вниз-влево, 1 — нижняя вверх-вправо
    cx.save();
    cx.translate(ux * slip * s - uy * gap * s, uy * slip * s + ux * gap * s);
    cx.beginPath(); cx.moveTo(a[0] - 200 * ux, a[1] - 200 * uy); cx.lineTo(b[0] + 200 * ux, b[1] + 200 * uy); cx.lineTo(b[0] + 200, s * 1000); cx.lineTo(a[0] - 200, s * 1000); cx.closePath(); cx.clip();
    cx.translate(W * 0.03, top); cx.scale(W * 0.94 / tw, h / th); cx.fillText('ONOYO', m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
    cx.restore();
  }
  const d = cx.getImageData(0, 0, W, H).data, on = (px, py) => d[(py * W + px) * 4 + 3];
  const heat = 0.42 + 0.58 * Math.exp(-Math.max(0, t - CUT.at - CUT.sweep) * 1.4);   // разрез остывает, но продолжает тлеть
  for (let j = 0; j < ROWS + 3; j++) for (let i = 0; i < w; i++) {
    let bits = 0;
    for (let q = 0; q < 4; q++) { let s = 0; for (let k = 0; k < 8; k++) s += on(i * PX + (q & 1) * 2 + (k & 1), j * PY + (q >> 1) * 4 + (k >> 1)); if (s > 1020) bits |= 1 << q; }
    const X = (i + 0.5) * PX, Y = (j + 0.5) * PY, along = (X - a[0]) * ux + (Y - a[1]) * uy, off = (Y - a[1]) * ux - (X - a[0]) * uy;
    const passed = along < cut * len && cut > 0, near = Math.abs(off);
    if (passed && near < PY * 0.5) {   // сам разрез: тонкая линия; высота знака подсказывает наклон
      const v = -off / PY, c = v > 0.17 ? '_' : v < -0.17 ? '"' : '=', glow = 0.8 + 0.2 * heat, lead = along > cut * len - W * 0.12 && cut < 1;
      ui.text(x + i, y + j, lead ? '#' : c, [255 * glow, (90 + 165 * heat) * glow, (100 + 155 * heat) * glow], 0.85);
    } else if (bits) {
      const edge = passed ? Math.exp(-near / PY * 1.1) * (0.35 + 0.65 * heat) : 0, dim = off > 0 ? 0.8 : 1;   // край среза светится
      ui.text(x + i, y + j, QUADS[bits], [255 * dim, (74 + 170 * edge) * dim, (88 + 150 * edge) * dim], 0.8);
    } else if (passed && heat > 0.6 && near < PY * 1.4 && (i * 7 + j * 13 + Math.floor(t * 30)) % 5 === 0) ui.text(x + i, y + j, '*', [255, 220, 170]);
  }
  return ROWS + 3;
}
