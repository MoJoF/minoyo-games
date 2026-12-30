// Рисунки китайских, японских и корейских знаков для js/cjk.js: только тех, что встречаются в texts.js. Запускать, когда в тексте появился новый знак.
// Знаки берутся из открытого шрифта Fusion Pixel Font (TakWolf, лицензия OFL 1.1: licenses/fusion-pixel-font.txt).
//   1. Скачать со страницы https://github.com/TakWolf/fusion-pixel-font/releases архив fusion-pixel-font-10px-proportional-bdf и распаковать.
//   2. node games/ually/tools/glyphs.mjs путь/к/распакованной/папке
import { readFileSync, writeFileSync } from 'node:fs';
import { NAMES, TEXTS } from '../texts.js';
import { GLYPHS } from '../js/font.js';

const from = process.argv[2], SIZE = 9, FILES = { zh: 'zh_hans', ja: 'ja', ko: 'ko' }, ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
if (!from) { console.error('Нужна папка с файлами .bdf'); process.exit(1); }
const own = new Set('“”‘’…·'), strings = (o) => (typeof o === 'string' ? o : typeof o === 'function' ? strings(o('', '')) : o && typeof o === 'object' ? Object.values(o).map(strings).join('') : '');
/** Файл .bdf: у каждого знака ширина с высотой, сдвиг и строки точек шестнадцатеричными числами. */
function read(path) {
  const all = new Map(); let g = null, rows = false;
  for (const l of readFileSync(path, 'utf8').split('\n')) { const [k, ...v] = l.trim().split(' '); if (k === 'STARTCHAR') { g = { rows: [] }; rows = false; } else if (k === 'ENCODING') g.c = String.fromCodePoint(Math.max(0, +v[0])); else if (k === 'BBX') g.box = v.map(Number); else if (k === 'BITMAP') rows = true; else if (k === 'ENDCHAR') { all.set(g.c, g); rows = false; } else if (rows) g.rows.push(k); }
  return all;
}
/** Знак клеткой 9 на 9: восемь строк над базовой линией и одна под ней. */
function pack(g) {
  const [w, h, x, y] = g.box, bits = Array(84).fill(0); g.rows.forEach((r, j) => { const row = 7 - (y + h - 1 - j), line = parseInt(r, 16).toString(2).padStart(r.length * 4, '0'); for (let i = 0; i < w; i++) if (line[i] === '1') { if (row < 0 || row >= SIZE || x + i >= SIZE) throw new Error(`${g.c}: не влез в клетку`); bits[row * SIZE + x + i] = 1; } });
  return Array.from({ length: 14 }, (_, i) => ABC[parseInt(bits.slice(i * 6, i * 6 + 6).join(''), 2)]).join('');
}
const fonts = Object.fromEntries(Object.entries(FILES).map(([l, f]) => [l, read(`${from}/fusion-pixel-10px-proportional-${f}.bdf`)])), out = [];
function add(lang, font, text) {
  const chars = [...new Set(text)].filter((c) => c > '\u007f' && (own.has(c) || !GLYPHS.has(c))).sort(), lost = chars.filter((c) => !font.has(c)); if (lost.length) throw new Error(`${lang}: в шрифте нет ${lost.join(' ')}`);
  out.push(`  ${lang}: ['${chars.join('')}',\n    '${chars.map((c) => pack(font.get(c))).join('')}'],`); console.log(lang, chars.length);
}
for (const l of ['zh', 'ja', 'ko']) add(l, fonts[l], strings(TEXTS[l]));
for (const l of ['zh', 'ja', 'ko']) add(`${l}Name`, fonts[l], NAMES[l]);
writeFileSync(new URL('../js/cjk.js', import.meta.url), `// Рисунки китайских, японских и корейских знаков, которые есть в texts.js. Файл собирает tools/glyphs.mjs, руками его не правят.
// Glyphs from Fusion Pixel Font 10px, Copyright (c) 2022, TakWolf (https://takwolf.com), SIL Open Font License 1.1: see licenses/fusion-pixel-font.txt
// У каждого языка две строки: сами знаки и их точки. Знак — клетка 9 на 9, это 14 букв по шесть точек.
export const CJK = {\n${out.join('\n')}\n};\n`);
