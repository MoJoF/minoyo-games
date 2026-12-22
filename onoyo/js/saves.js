// Сохранения истории: три места на этом устройстве и перенос на другое — длинным кодом, который копируют и вставляют.
// Код — это сжатый текст сохранения (saveOf из story.js) буквами, которые не портит ни одна переписка.
import { readSave } from './story.js';

export const SLOTS = 3, MARK = 'ONOYO1.', PLAIN = 'ONOYO0.';   // PLAIN — без сжатия: для браузеров, которые его не умеют
const LONGEST = 4e5, HEAVIEST = 4e6;   // длиннее и тяжелее настоящих сохранений не бывает: чужой мусор дальше не читаем
/** Имя, под которым место i лежит в браузере. У первого оно то же, что и до появления мест. */
export const slotKey = (i) => 'story' + (i || '');

const toText = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const toBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** Прогнать байты через сжатие или обратно. */
async function pass(bytes, stream) {
  const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > HEAVIEST) { r.cancel().catch(() => {}); throw new Error('too big'); } out.push(value); }
  const all = new Uint8Array(n); let at = 0; for (const p of out) { all.set(p, at); at += p.length; } return all;
}
export async function toCode(text) { const raw = new TextEncoder().encode(text); return typeof CompressionStream === 'undefined' ? PLAIN + toText(raw) : MARK + toText(await pass(raw, new CompressionStream('deflate'))); }
/** Сохранение из кода или null, если код чужой, обрезан или испорчен. Пробелы и переносы строк не мешают. */
export async function fromCode(code) {
  const s = String(code).replace(/\s+/g, ''), at = Math.max(s.indexOf(MARK), s.indexOf(PLAIN)); if (at < 0 || s.length > LONGEST) return null;
  try { const body = toBytes(s.slice(at + MARK.length)), raw = s.startsWith(PLAIN, at) ? body : await pass(body, new DecompressionStream('deflate')); return readSave(new TextDecoder('utf-8', { fatal: true }).decode(raw)); } catch { return null; }
}
