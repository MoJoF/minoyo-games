// Код переноса: сжатый текст сохранения буквами, которые не портит ни одна переписка. Общее для всех игр сайта.
const toText = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const toBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** Прогнать байты через сжатие или обратно; больше heaviest байт не раздуваем. */
async function pass(bytes, stream, heaviest) {
  const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), out = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > heaviest) { r.cancel().catch(() => {}); throw new Error('too big'); } out.push(value); }
  const all = new Uint8Array(n); let at = 0; for (const p of out) { all.set(p, at); at += p.length; } return all;
}
/**
 * Код игры game ('ONOYO', 'CAPTURE'…): начинается с её имени, 1 — сжатый, 0 — без сжатия, для браузеров, которые его не умеют.
 * longest и heaviest — длиннее и тяжелее настоящих сохранений не бывает: чужой мусор дальше не читаем.
 */
export function codec(game, { longest = 4e5, heaviest = 4e6 } = {}) {
  const MARK = game + '1.', PLAIN = game + '0.';
  return {
    async toCode(text) { const raw = new TextEncoder().encode(text); return typeof CompressionStream === 'undefined' ? PLAIN + toText(raw) : MARK + toText(await pass(raw, new CompressionStream('deflate'), Infinity)); },
    /** Текст сохранения или null, если код чужой, обрезан или испорчен. Пробелы и переносы строк не мешают. */
    async fromCode(code) {
      const s = String(code).replace(/\s+/g, ''), at = Math.max(s.indexOf(MARK), s.indexOf(PLAIN)); if (at < 0 || s.length > longest) return null;
      try { const body = toBytes(s.slice(at + MARK.length)), raw = s.startsWith(PLAIN, at) ? body : await pass(body, new DecompressionStream('deflate'), heaviest); return new TextDecoder('utf-8', { fatal: true }).decode(raw); } catch { return null; }
    },
  };
}
