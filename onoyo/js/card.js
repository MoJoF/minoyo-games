// Сохранение картинкой: карта памяти microSD с обложкой игры. Само сохранение лежит внутри файла PNG отдельным куском,
// на вид его не заметить. Просмотрщики такой кусок пропускают, а мессенджеры при сжатии фото выбрасывают — тогда игра так и скажет.
import { TEXT } from './text.js';

const HEAD = [137, 80, 78, 71, 13, 10, 26, 10], TYPE = 'onYo';   // строчные буквы в имени куска значат: «не обязателен, свой, при правке файла оставить»
export const CARD = [600, 818], HEAVY = 3e7;                     // размер картинки; файлы тяжелее даже не читаем
const word = (u, i) => ((u[i] << 24) | (u[i + 1] << 16) | (u[i + 2] << 8) | u[i + 3]) >>> 0, name = (u, i) => String.fromCharCode(...u.subarray(i, i + 4));

const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
export function crc(u) { let c = 0xffffffff; for (const b of u) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
/** Кусок PNG: длина, имя, начинка, сумма. */
export function chunk(type, data) {
  const out = new Uint8Array(data.length + 12), v = new DataView(out.buffer); v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); out.set(data, 8); v.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length))); return out;
}
const isPng = (u) => HEAD.every((b, i) => u[i] === b);
/** Куски картинки по порядку: имя, где начинается, где начинка и где следующий. Обрезанный файл просто кончается раньше. */
function* chunks(u) { for (let at = 8; at + 12 <= u.length;) { const n = word(u, at), next = at + 12 + n; if (next > u.length) return; yield { type: name(u, at + 4), at, from: at + 8, to: at + 8 + n, next }; at = next; } }

/** Спрятать код сохранения в картинку PNG. */
export function seal(png, code) {
  if (!isPng(png)) throw new Error('not a png'); const end = [...chunks(png)].find((c) => c.type === 'IEND'); if (!end) throw new Error('broken png');
  const inner = chunk(TYPE, new TextEncoder().encode(code)), out = new Uint8Array(png.length + inner.length); out.set(png.subarray(0, end.at)); out.set(inner, end.at); out.set(png.subarray(end.at), end.at + inner.length); return out;
}
/**
 * Достать код из файла: { code } или { why }. why — почему не вышло:
 * 'photo' — картинку пересжали, 'empty' — это PNG, но записи в нём нет, 'broken' — файл не докачался, 'alien' — вообще не картинка.
 */
export function unseal(u) {
  if (isPng(u)) {
    let whole = false; for (const c of chunks(u)) { if (c.type === TYPE) return word(u, c.to) === crc(u.subarray(c.at + 4, c.to)) ? { code: new TextDecoder().decode(u.subarray(c.from, c.to)) } : { why: 'broken' }; if (c.type === 'IEND') whole = true; }
    return { why: whole ? 'empty' : 'broken' };
  }
  const jpeg = u[0] === 255 && u[1] === 216, riff = u.length > 12 && name(u, 0) === 'RIFF' && name(u, 8) === 'WEBP', heic = u.length > 12 && name(u, 4) === 'ftyp' && /heic|heix|mif1|avif/.test(name(u, 8)), gif = u.length > 4 && name(u, 0) === 'GIF8';
  if (jpeg || riff || heic || gif) return { why: 'photo' };
  // файл с кодом внутри — тоже сохранение: вдруг код переслали текстом
  const head = u.length < 1e6 ? new TextDecoder().decode(u) : ''; return /ONOYO[01]\./.test(head) ? { code: head } : { why: 'alien' };
}

/** Контур microSD: справа уступ и выемка, как у настоящей. */
function shape(c, W, H) {
  const r = 26, step = 62; c.beginPath(); c.moveTo(r, 4); c.lineTo(W - step - 22, 4); c.quadraticCurveTo(W - step, 4, W - step, 26); c.lineTo(W - step, 232); c.lineTo(W - 12, 286); c.quadraticCurveTo(W - 4, 294, W - 4, 306); c.lineTo(W - 4, 352); c.lineTo(W - 30, 368); c.lineTo(W - 30, 410); c.lineTo(W - 4, 426);
  c.lineTo(W - 4, H - r); c.quadraticCurveTo(W - 4, H - 4, W - r, H - 4); c.lineTo(r, H - 4); c.quadraticCurveTo(4, H - 4, 4, H - r); c.lineTo(4, r); c.quadraticCurveTo(4, 4, r, 4); c.closePath();
}
let art = null;
/** Обложка грузится один раз; без неё карта всё равно рисуется. */
const cover = () => (art ??= new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { art = null; ok(null); }; i.src = 'icons/cover.webp'; }));

/** Нарисовать карту: lines — что написать на этикетке, первая строка крупнее. Отдаёт PNG. */
export async function drawCard(lines) {
  const [W, H] = CARD, cv = document.createElement('canvas'), c = cv.getContext('2d'), pic = await cover(); cv.width = W; cv.height = H;
  shape(c, W, H); const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#23212b'); g.addColorStop(0.5, '#15131b'); g.addColorStop(1, '#0c0b10'); c.fillStyle = g; c.fill();
  c.save(); c.clip(); c.strokeStyle = 'rgba(255,255,255,0.13)'; c.lineWidth = 7; c.stroke(); c.restore();
  const F = (n, b = '') => `${b} ${n}px ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace`, fit = (s, n, b, w) => { do c.font = F(n, b); while (c.measureText(s).width > w && --n > 12); return s; };
  c.textBaseline = 'alphabetic'; c.fillStyle = '#e8dece'; c.fillText(fit(TEXT.card.kind, 30, 'bold', 330), 34, 54); c.fillStyle = '#8d8792'; c.fillText(fit(TEXT.card.size, 19, '', 330), 34, 82);
  // этикетка: обложка и подпись
  const x = 30, y = 104, w = 480, h = 540; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#0a0911'; c.fillRect(x, y, w, h); if (pic) c.drawImage(pic, x, y, w, h); c.restore();
  c.fillStyle = '#c2203a'; c.fillRect(x, y + h, w, 6); c.fillStyle = '#efe6d4'; c.fillRect(x, y + h + 6, w, 132);
  c.fillStyle = '#1a1210'; c.fillText(fit(lines[0], 32, 'bold', w - 36), x + 18, y + h + 50); c.fillStyle = '#5a4038'; lines.slice(1).forEach((s, i) => c.fillText(fit(s, 22, '', w - 36), x + 18, y + h + 84 + i * 32));
  const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png')); return new Uint8Array(await blob.arrayBuffer());
}
/** Готовый файл карты памяти: картинка с сохранением внутри. */
export async function makeCard(code, lines, fileName) { return new File([seal(await drawCard(lines), code)], fileName, { type: 'image/png' }); }
