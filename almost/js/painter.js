// Рисование в фоне: страница просит слои, этот поток отдаёт готовые точки. Пока он рисует, меню и игра не замирают.
import { surface } from './textures.js';
import { MORE } from './skins.js';
import { calm, canvasPage, compose, figure, page, PAGES } from './sprites.js';
import { sheet } from './art/sheet.js';

/** Портрет для меню: от макушки до колен, крупно. */
export const CROP = { x: 34, y: 26, w: 220, h: 440, k: 1.7 };
function portrait(who) { const { x, y, w, h, k } = CROP, a = sheet(288 * k, 640 * k), b = sheet(w * k, h * k); compose(a.getContext('2d'), figure(calm(who), 0), canvasPage(who, 0, 1024), k); b.getContext('2d').drawImage(a, -x * k, -y * k); return b; }
/** Одно задание: ['wall', слой, размер], ['page', лист, размер] или ['face', герой]. */
export function work([kind, i, size]) { return kind === 'wall' ? { data: surface(i, size, MORE) } : kind === 'face' ? { pic: portrait(i) } : page(...PAGES[i], size); }
if (typeof document === 'undefined' && typeof self !== 'undefined' && self.postMessage) self.onmessage = (e) => {
  const { id, q } = e.data, r = work(q); if (r.pic) r.pic = r.pic.transferToImageBitmap(); self.postMessage({ id, r }, r.data ? [r.data.buffer] : r.pic ? [r.pic] : r.levels.map((l) => l.data.buffer));
};
