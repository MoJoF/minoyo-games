// Картинка карты памяти microSD с обложкой игры. Общее для всех игр сайта.
import { seal } from './png.js';

export const CARD = [600, 818];   // размер картинки

/** Контур microSD: справа уступ и выемка, как у настоящей. */
function shape(c, W, H) {
  const r = 26, step = 62; c.beginPath(); c.moveTo(r, 4); c.lineTo(W - step - 22, 4); c.quadraticCurveTo(W - step, 4, W - step, 26); c.lineTo(W - step, 232); c.lineTo(W - 12, 286); c.quadraticCurveTo(W - 4, 294, W - 4, 306); c.lineTo(W - 4, 352); c.lineTo(W - 30, 368); c.lineTo(W - 30, 410); c.lineTo(W - 4, 426);
  c.lineTo(W - 4, H - r); c.quadraticCurveTo(W - 4, H - 4, W - r, H - 4); c.lineTo(r, H - 4); c.quadraticCurveTo(4, H - 4, 4, H - r); c.lineTo(4, r); c.quadraticCurveTo(4, 4, r, 4); c.closePath();
}
const arts = new Map();
/** Обложка грузится один раз; без неё карта всё равно рисуется. */
function cover(src) {
  if (!arts.has(src)) arts.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { arts.delete(src); ok(null); }; i.src = src; }));
  return arts.get(src);
}

/** Нарисовать карту: look — { cover, kind, size, stripe } (обложка, две строки сверху, цвет полоски), lines — подпись на этикетке, первая строка крупнее. Отдаёт PNG. */
export async function drawCard(look, lines) {
  const [W, H] = CARD, cv = document.createElement('canvas'), c = cv.getContext('2d'), pic = await cover(look.cover); cv.width = W; cv.height = H;
  shape(c, W, H); const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#23212b'); g.addColorStop(0.5, '#15131b'); g.addColorStop(1, '#0c0b10'); c.fillStyle = g; c.fill();
  c.save(); c.clip(); c.strokeStyle = 'rgba(255,255,255,0.13)'; c.lineWidth = 7; c.stroke(); c.restore();
  const F = (n, b = '') => `${b} ${n}px ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace`, fit = (s, n, b, w) => { do c.font = F(n, b); while (c.measureText(s).width > w && --n > 12); return s; };
  c.textBaseline = 'alphabetic'; c.fillStyle = '#e8dece'; c.fillText(fit(look.kind, 30, 'bold', 330), 34, 54); c.fillStyle = '#8d8792'; c.fillText(fit(look.size, 19, '', 330), 34, 82);
  // этикетка: обложка и подпись
  const x = 30, y = 104, w = 480, h = 540; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#0a0911'; c.fillRect(x, y, w, h); if (pic) c.drawImage(pic, x, y, w, h); c.restore();
  c.fillStyle = look.stripe; c.fillRect(x, y + h, w, 6); c.fillStyle = '#efe6d4'; c.fillRect(x, y + h + 6, w, 132);
  c.fillStyle = '#1a1210'; c.fillText(fit(lines[0], 32, 'bold', w - 36), x + 18, y + h + 50); c.fillStyle = '#5a4038'; lines.slice(1).forEach((s, i) => c.fillText(fit(s, 22, '', w - 36), x + 18, y + h + 84 + i * 32));
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png')); return new Uint8Array(await blob.arrayBuffer());
}
/** Готовый файл карты памяти: картинка с сохранением внутри. */
export async function makeCard(look, code, lines, fileName) { return new File([seal(await drawCard(look, lines), code)], fileName, { type: 'image/png' }); }
