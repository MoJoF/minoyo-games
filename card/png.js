// Сохранение внутри картинки PNG: оно лежит отдельным куском файла, на вид его не заметить. Просмотрщики такой кусок
// пропускают, а мессенджеры при сжатии фото выбрасывают — тогда игра так и скажет. Общее для всех игр сайта.
const HEAD = [137, 80, 78, 71, 13, 10, 26, 10], TYPE = 'onYo';   // строчные буквы в имени куска значат: «не обязателен, свой, при правке файла оставить»
export const HEAVY = 3e7;                                        // файлы тяжелее даже не читаем
/** Чьи бывают карты: этим словом начинается код сохранения. */
export const GAMES = { BEYONDTHEVOID: 'Beyond the Void', SALTANDFLINT: 'Salt & Flint', ONOYO: 'Onoyo', ARKANOID: 'Арканоид', CAPTURE: 'The Capture', MARKET: 'Supermarket Paradise', ALMOST: 'Almost', UALLY: 'Ually', ONEHOUR: 'Буквально на час' };
const ANY = new RegExp(`(${Object.keys(GAMES).join('|')})[01]\\.`);
/** Из какой игры код: 'ONOYO', 'CAPTURE'… или null. */
export const gameOf = (code) => ANY.exec(code)?.[1] ?? null;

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
  const head = u.length < 5e6 ? new TextDecoder().decode(u) : ''; return gameOf(head) ? { code: head } : { why: 'alien' };
}
