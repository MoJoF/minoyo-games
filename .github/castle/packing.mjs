// node .github/castle/packing.mjs [atlas.png] · Сравнение в памяти, исходные картинки не меняются.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { crc32, deflateSync, gzipSync, inflateSync } from 'node:zlib';
import { transformSync } from 'esbuild';
import { chunk } from '../../card/png.js';

const W = 128, H = 96;
const regions = [
  [0, 0, 64, 64], [64, 0, 32, 32], [96, 0, 32, 32],
  [64, 32, 32, 32], [96, 32, 32, 16], [96, 48, 32, 16],
  ...Array.from({ length: 4 }, (_, i) => [32 * i, 64, 32, 16]),
  ...Array.from({ length: 16 }, (_, i) => [8 * i, 80, 8, 16]),
];
const signature = Buffer.from('89504e470d0a1a0a', 'hex');
const gzip = data => gzipSync(data, { level: 9 }).length;

/** Предиктор Paeth. @param {number} a Слева. @param {number} b Сверху.
 * @param {number} c По диагонали. @returns {number} Байт прогноза. */
function paeth(a, b, c) {
  const x = Math.abs(b - c), y = Math.abs(a - c), z = Math.abs(a + b - 2 * c);
  return x <= y && x <= z ? a : y <= z ? b : c;
}

/** Читает непереплетённый 8-битный PNG YoPix, индексный или RGBA.
 * @param {Buffer} png Файл. @returns {object} Размеры и построчные пиксели RGBA. */
function decode(png) {
  assert(signature.equals(png.subarray(0, 8)), 'Ожидался PNG');
  const meta = {}, parts = [];
  for (let start = 8; start < png.length;) {
    const end = start + 8 + png.readUInt32BE(start);
    const type = png.toString('ascii', start + 4, start + 8);
    const bytes = png.subarray(start + 8, end);
    assert.equal(crc32(png.subarray(start + 4, end)), png.readUInt32BE(end), type);
    if (type === 'IDAT') parts.push(bytes);
    else meta[type] = bytes;
    start = end + 4;
  }
  const { IHDR, PLTE, tRNS } = meta;
  const w = IHDR.readUInt32BE(), h = IHDR.readUInt32BE(4), stride = IHDR[9] === 3 ? 1 : 4;
  assert(IHDR[8] === 8 && [3, 6].includes(IHDR[9]) && IHDR[12] === 0, 'Нужен PNG YoPix, 8 бит');
  assert(w && h && w <= W && h <= H, 'Слишком большой атлас');
  const row = w * stride, size = (row + 1) * h;
  const raw = inflateSync(Buffer.concat(parts), { maxOutputLength: size });
  assert.equal(raw.length, size);
  const pixels = Buffer.alloc(row * h);
  for (let y = 0, i = 0, j = 0; y < h; y++) {
    const filter = raw[j++];
    assert(filter <= 4);
    for (let x = 0; x < row; x++, i++) {
      const a = x < stride ? 0 : pixels[i - stride], b = pixels[i - row] ?? 0;
      const c = x < stride ? 0 : pixels[i - row - stride] ?? 0;
      pixels[i] = raw[j++] + [0, a, b, (a + b) >> 1, paeth(a, b, c)][filter];
    }
  }
  if (stride === 4) return { w, h, rgba: pixels };
  const rgba = Buffer.alloc(w * h * 4);
  pixels.forEach((k, i) => {
    assert(k * 3 + 2 < PLTE.length);
    PLTE.copy(rgba, i * 4, k * 3, k * 3 + 3);
    rgba[i * 4 + 3] = tRNS?.[k] ?? 255;
  });
  return { w, h, rgba };
}

/** Выделяет только использованные цвета. @param {Buffer} rgba Пиксели без потерь.
 * @returns {object} Индексы и плоский массив RGBA. */
function index(rgba) {
  const colors = new Map(), ids = Buffer.alloc(rgba.length / 4);
  for (let i = 0; i < ids.length; i++) {
    const color = rgba.readUInt32BE(i * 4);
    if (!colors.has(color)) colors.set(color, colors.size);
    ids[i] = colors.get(color);
  }
  assert(colors.size <= 32, 'Для честного сравнения 5 бит нужно не более 32 цветов с прозрачностью');
  const palette = Buffer.alloc(colors.size * 4);
  for (const [color, n] of colors) palette.writeUInt32BE(color, 4 * n);
  return { palette, ids };
}

/** Кодирует область индексным PNG с собственной палитрой и нулевым фильтром.
 * @param {Buffer} rgba Атлас. @param {number[]} rect Прямоугольник. @returns {Buffer} PNG. */
function encode(rgba, [x, y, w, h]) {
  const crop = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) {
    const from = ((y + r) * W + x) * 4;
    rgba.copy(crop, r * w * 4, from, from + w * 4);
  }
  const { palette, ids } = index(crop);
  const raw = Buffer.alloc((w + 1) * h);
  for (let r = 0; r < h; r++) ids.copy(raw, r * (w + 1) + 1, r * w, (r + 1) * w);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w);
  header.writeUInt32BE(h, 4);
  header.set([8, 3], 8);
  return Buffer.concat([signature, chunk('IHDR', header),
    chunk('PLTE', palette.filter((_, i) => i % 4 !== 3)), chunk('tRNS', palette.filter((_, i) => i % 4 === 3)),
    chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Укладывает индексы младшими битами вперёд. @param {Buffer} ids Индексы 0–31. @returns {Buffer} Поток. */
function bitpack(ids) {
  const bits = Buffer.alloc(Math.ceil(ids.length * 5 / 8));
  ids.forEach((id, i) => {
    const at = (5 * i) >> 3, value = id << ((5 * i) & 7);
    bits[at] |= value;
    if (value > 255) bits[at + 1] |= value >> 8;
  });
  return bits;
}

/** Старшие три бита байта хранят длину серии минус один. @param {Buffer} ids Индексы 0–31.
 * @returns {Buffer} Серии по 1–8 пикселей. */
function rle(ids) {
  const runs = [];
  for (let i = 0; i < ids.length;) {
    const start = i++;
    while (i - start < 8 && ids[i] === ids[start]) i++;
    runs.push(ids[start] | ((i - start - 1) << 5));
  }
  return Buffer.from(runs);
}

/** Для каждой из четырёх клеток берёт самый частый цвет внутри и вне ромба.
 * @param {Buffer} ids Все индексы. @returns {Buffer} Восемь цветов и точные отличия от фона. */
function diamonds(ids) {
  const groups = Array.from({ length: 8 }, () => new Uint16Array(32));
  const group = i => {
    const x = i % W, y = Math.floor(i / W) - 64;
    return (x >> 5) * 2 + Number(Math.abs(x % 32 - 15.5) + 2 * Math.abs(y - 7.5) < 16);
  };
  for (let i = W * 64; i < W * 80; i++) groups[group(i)][ids[i]]++;
  const base = Buffer.from(groups.map(g => g.indexOf(Math.max(...g))));
  const diff = Buffer.from(ids);
  for (let i = W * 64; i < W * 80; i++) diff[i] ^= base[group(i)];
  return Buffer.concat([base, diff]);
}

// Каждый вариант загружает ресурсы и восстанавливает атлас на пустом 2D-контексте 128×96.
// Минифицируем исполняемый код, затем проверяем его через API с буфером RGBA вместо экрана.
const pngLoader = 'c.drawImage(await createImageBitmap(await (await fetch("atlas.png")).blob()),0,0)';
const splitLoader = `await Promise.all(${JSON.stringify(regions.map(([x,y]) => [x,y]))}.map(async([x,y],i)=>
  c.drawImage(await createImageBitmap(await (await fetch(i+".png")).blob()),x,y)))`;

/** Создаёт декодер для выбранного формата. @param {number} n Число байтов RGBA-палитры.
 * @param {string} expression Выражение индекса для пикселя i. @param {string} [setup] Инициализация.
 * @returns {string} Исходник загрузчика. */
function binaryLoader(n, expression, setup = '') {
  return `let p=new Uint8Array(await(await fetch("atlas.bin")).arrayBuffer()),a=p.subarray(${n}),
    m=c.createImageData(128,96),o=new Uint32Array(m.data.buffer),colors=new Uint32Array(p.buffer,0,${n/4});
    ${setup}
    for(let i=0;i<12288;i++)o[i]=colors[${expression}];
    c.putImageData(m,0,0)`;
}

/** Прогоняет минифицированный декодер на реальных байтах и проверяет каждый пиксель.
 * @param {string} title Название. @param {object} files Файлы. @param {string} body Код загрузчика.
 * @param {Buffer} rgba Эталон. @returns {Promise<object>} Байты до и после Gzip 9. */
async function measure(title, files, body, rgba) {
  const code = transformSync(`globalThis.load=async c=>{${body}}`, { minify: true }).code;
  const buffer = Buffer.alloc(rgba.length);
  const api = {
    Uint32Array, Uint8Array, createImageBitmap: decode,
    fetch: path => {
      const data = files[path];
      assert(data, path);
      return { blob: () => data, arrayBuffer: () => Uint8Array.from(data).buffer };
    },
  };
  runInNewContext(code, api);
  await api.load({
    drawImage({ w, h, rgba: data }, x, y) {
      for (let r = 0; r < h; r++) data.copy(buffer, ((y + r) * W + x) * 4, r * w * 4, (r + 1) * w * 4);
    },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: image => buffer.set(image.data),
  });
  assert(buffer.equals(rgba), 'Пиксели изменились: ' + title);
  const data = Object.values(files), compressed = data.reduce((size, file) => size + gzip(file), 0);
  return { формат: title, данные: data.reduce((n, f) => n + f.length, 0), JS: Buffer.byteLength(code),
    'Gzip данных': compressed, 'Gzip JS': gzip(code), всего: compressed + gzip(code) };
}

const source = process.argv.slice(2).find(s => s !== '--write') ?? new URL('../../games/castle/tools/art/atlas.png', import.meta.url);
const png = readFileSync(source);
const { w, h, rgba } = decode(png);
assert.deepEqual([w, h], [W, H], 'Нужен атлас Castle 128×96');
const { palette, ids } = index(rgba);
const indexed = encode(rgba, [0, 0, W, H]);
const split = Object.fromEntries(regions.map((rect, i) => [i + '.png', encode(rgba, rect)]));
const binary = (title, data, expr, setup) => measure(title, { 'atlas.bin': Buffer.concat([palette, data]) },
  binaryLoader(palette.length, expr, setup), rgba);
console.log(`Атлас ${W}×${H}, цветов с прозрачностью: ${palette.length / 4}. Размеры в байтах, каждый файл сжат отдельно.`);
console.table(await Promise.all([
  measure('PNG YoPix', { 'atlas.png': png }, pngLoader, rgba),
  measure('PNG индексный', { 'atlas.png': indexed }, pngLoader, rgba),
  measure(`${regions.length} PNG`, split, splitLoader, rgba),
  binary('8 бит', ids, 'a[i]'),
  binary('5 бит', bitpack(ids), '((a[i*5>>3]|a[(i*5>>3)+1]<<8)>>(i*5&7))&31'),
  binary('RLE 3+5', rle(ids), '(i===end&&(run=a[j++],end+=1+(run>>5)),run&31)', 'let end=0,j=0,run;'),
  binary('Ромбы и отличия', diamonds(ids), `a[i+8]^(i<8192||i>=10240?0:a[(i>>5&3)*2+
    (Math.abs(i%32-15.5)+2*Math.abs((i>>7)-71.5)<16)])`),
]));
if (process.argv.includes('--write')) writeFileSync(new URL('../../games/castle/tools/art/indexed.png', import.meta.url), indexed);
