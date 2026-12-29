// Архивы ZIP своими силами. Пишем без сжатия (картинки и так сжаты), читаем и сжатые: вдруг архив пересобрали руками.

const LOCAL = 0x04034b50, CENTRAL = 0x02014b50, END = 0x06054b50;
const UTF8 = 0x0800, MAX = 0xffffffff, MAX_FILES = 0xffff, END_SIZE = 22, MAX_COMMENT = 0xffff;

/** Архив нельзя прочитать или записать. code: 'alien' — это не ZIP, 'broken' — повреждён, 'tooBig' — не помещается в формат. */
export class ZipError extends Error {
  constructor(code, detail = '') { super(`${code} ${detail}`.trim()); this.name = 'ZipError'; this.code = code; }
}

const TABLE = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });

/** Контрольная сумма CRC-32. @param {Uint8Array} bytes */
export function crc32(bytes) {
  let c = MAX;
  for (let i = 0; i < bytes.length; i += 1) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ MAX) >>> 0;
}

/** Записывает числа подряд: [размер в байтах, значение]. */
function record(fields, tail = new Uint8Array()) {
  const size = fields.reduce((sum, [bytes]) => sum + bytes, 0), out = new Uint8Array(size + tail.length), view = new DataView(out.buffer);
  let at = 0;
  for (const [bytes, value] of fields) { if (bytes === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += bytes; }
  out.set(tail, size);
  return out;
}

/**
 * Собирает архив. Содержимое не копируется в память: части Blob берутся по ссылке.
 * @param {{name: string, data: Blob}[]} files
 * @param {Date} [date]
 * @returns {Promise<Blob>}
 */
export async function writeZip(files, date = new Date()) {
  if (files.length > MAX_FILES) throw new ZipError('tooBig');
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(), clock = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const parts = [], central = []; let offset = 0;
  for (const { name, data } of files) {
    const title = new TextEncoder().encode(name), crc = crc32(new Uint8Array(await data.arrayBuffer()));
    const common = [[2, 20], [2, UTF8], [2, 0], [2, clock], [2, day], [4, crc], [4, data.size], [4, data.size], [2, title.length], [2, 0]];
    const head = record([[4, LOCAL], ...common], title);
    central.push(record([[4, CENTRAL], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]], title));
    parts.push(head, data); offset += head.length + data.size;
    if (offset > MAX) throw new ZipError('tooBig');
  }
  const size = central.reduce((sum, part) => sum + part.length, 0);
  return new Blob([...parts, ...central, record([[4, END], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]])], { type: 'application/zip' });
}

const view = async (blob, from, to) => new DataView(await blob.slice(from, to).arrayBuffer());

/** Распаковывает, но не больше обещанного размера: иначе крошечный архив мог бы занять всю память. */
async function inflate(blob, size) {
  const reader = blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), chunks = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    total += value.length; if (total > size) { await reader.cancel(); throw new ZipError('broken', 'размер'); }
    chunks.push(value);
  }
  return new Blob(chunks);
}

/**
 * Читает оглавление архива.
 * @param {Blob} file
 * @returns {Promise<Map<string, {size: number, read: () => Promise<Blob>}>>} read проверяет контрольную сумму
 * @throws {ZipError}
 */
export async function readZip(file) {
  const tailFrom = Math.max(0, file.size - END_SIZE - MAX_COMMENT), tail = await view(file, tailFrom, file.size);
  let end = tail.byteLength - END_SIZE;
  while (end >= 0 && tail.getUint32(end, true) !== END) end -= 1;
  if (end < 0) throw new ZipError(file.size > 4 && (await view(file, 0, 4)).getUint32(0, true) === LOCAL ? 'broken' : 'alien', 'нет оглавления');
  const count = tail.getUint16(end + 10, true), size = tail.getUint32(end + 12, true), start = tail.getUint32(end + 16, true);
  if (start === MAX || start + size > tailFrom + end) throw new ZipError('broken', 'оглавление');

  const list = await view(file, start, start + size), files = new Map(); let at = 0;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > size || list.getUint32(at, true) !== CENTRAL) throw new ZipError('broken', 'оглавление');
    const [method, crc, packed, full, nameSize, extra, comment, offset] = [list.getUint16(at + 10, true), list.getUint32(at + 16, true), list.getUint32(at + 20, true), list.getUint32(at + 24, true), list.getUint16(at + 28, true), list.getUint16(at + 30, true), list.getUint16(at + 32, true), list.getUint32(at + 42, true)];
    if (at + 46 + nameSize > size) throw new ZipError('broken', 'оглавление');
    const name = new TextDecoder().decode(new Uint8Array(list.buffer, at + 46, nameSize));
    at += 46 + nameSize + extra + comment;
    if (name.endsWith('/')) continue;
    files.set(name, { size: full, async read() {
      const head = await view(file, offset, offset + 30);
      if (head.byteLength < 30 || head.getUint32(0, true) !== LOCAL || (method !== 0 && method !== 8)) throw new ZipError('broken', name);
      const from = offset + 30 + head.getUint16(26, true) + head.getUint16(28, true), raw = file.slice(from, from + packed);
      let data;
      try { data = method === 8 ? await inflate(raw, full) : raw; } catch (error) { throw error instanceof ZipError ? error : new ZipError('broken', name); }
      if (data.size !== full || crc32(new Uint8Array(await data.arrayBuffer())) !== crc) throw new ZipError('broken', name);
      return data;
    } });
  }
  return files;
}
