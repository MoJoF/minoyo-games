// Плоские фигуры: герои, жилец и вещи. Сами рисунки — в папке art, здесь порядок слоёв, размеры и выбор кадра.
// У людей и жильца по 18 слоёв: три стороны (спереди, сзади, сбоку) по шесть кадров (стоит, четыре шага, присел или прислушался).
import { draw } from './art/index.js';
import { sheet } from './art/sheet.js';
export const SPRITE_W = 288, SPRITE_H = 640, FRAMES = 6;
const BODIES = ['tenant', 'aurora', 'richard', 'rachel'], THINGS = ['fuse', 'chair', 'sign'], EACH = FRAMES * 3;
export const SPRITES = BODIES.length * EACH + THINGS.length;
export const thing = (name) => BODIES.length * EACH + THINGS.indexOf(name), body = (name) => BODIES.indexOf(name) * EACH;
/** Размер на земле в метрах: ширина и высота всего слоя. */
export const SIZES = { aurora: [0.9, 2], richard: [0.9, 2], rachel: [0.9, 2], tenant: [1.17, 2.6], fuse: [0.24, 0.533], chair: [0.72, 1.6], sign: [0.42, 0.933] };
/** Рисует слой номер i на холсте g; k — во сколько раз крупнее. */
export function paintSprite(g, i, k = 1) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SPRITE_W * k, SPRITE_H * k); g.setTransform(k, 0, 0, k, 0, 0); const b = Math.floor(i / EACH); if (b < BODIES.length) draw(g, BODIES[b], Math.floor(i % EACH / FRAMES), i % FRAMES); else draw(g, THINGS[i - BODIES.length * EACH], 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
}
/** Слой i со всеми уменьшенными копиями: [{ w, h, data }]. Цвет уже умножен на прозрачность, поэтому края без каймы. */
export function sprite(i, k = 1) {
  let c = sheet(SPRITE_W * k, SPRITE_H * k); paintSprite(c.getContext('2d', { willReadFrequently: true }), i, k); const L = [];
  for (let w = c.width, h = c.height; ; w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) { if (w !== c.width || h !== c.height) { const s = sheet(w, h), q = s.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, w, h); c = s; } const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data; for (let p = 0; p < d.length; p += 4) { const a = d[p + 3]; if (a < 255) { d[p] = d[p] * a / 255; d[p + 1] = d[p + 1] * a / 255; d[p + 2] = d[p + 2] * a / 255; } } L.push({ w, h, data: new Uint8Array(d.buffer) }); if (w === 1 && h === 1) return L; }
}
/** Какой слой показать: кто, куда смотрит, откуда на него глядят. phase — сколько метров прошёл; low — присел или прислушался. */
export function pose(kind, a, toCam, phase, moving, low) {
  let r = (toCam - a) % (Math.PI * 2); if (r > Math.PI) r -= Math.PI * 2; if (r < -Math.PI) r += Math.PI * 2; const q = Math.abs(r), view = q < 0.85 ? 0 : q > 2.3 ? 1 : 2, frame = low ? 5 : moving ? 1 + (Math.floor(phase * 2.4) & 3) : 0;
  return { layer: body(kind) + view * FRAMES + frame, flip: view === 2 && r < 0 };
}
