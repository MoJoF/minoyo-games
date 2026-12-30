// Сборка Ually для CrazyGames: npm install, потом node build.mjs.
// Получается dist/ (index.html, ually.js, font-license.txt — их и загружают) и dist/ually-crazygames.zip с тем же самым.
//   node build.mjs --check — то же в dist-check/, но с ручкой window.ually для проверок. На CrazyGames её не загружать.
//
// Что отличается от версии на сайте:
//  • подключён SDK CrazyGames (sdk.js): сохранение в их модуле Data, язык и устройство от них, выключенный на сайте звук, начало и конец игры;
//  • нет своей кнопки «на весь экран» (она у CrazyGames своя) и заставки студии (игрок должен сразу попадать в игру);
//  • весь JavaScript в ually.js, стили и значок в index.html, нет service worker;
//  • слова зашифрованы, код сжат и запутан. Это защита от любопытного взгляда, а не от упорного взломщика.
import { build, transform } from 'esbuild';
import * as acorn from 'acorn';
import { analyze } from 'eslint-scope';
import obfuscator from 'javascript-obfuscator';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const CHECK = process.argv.includes('--check');
const HERE = dirname(fileURLToPath(import.meta.url)), GAME = join(HERE, '..'), ROOT = join(GAME, '..', '..'), DIST = join(HERE, CHECK ? 'dist-check' : 'dist');
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const dataUrl = (p, type) => `data:${type};base64,${readFileSync(p).toString('base64')}`;
/** Замена, которая обязана сработать: если код игры поменялся, сборка скажет об этом, а не соберёт не то. */
function swap(src, from, to, file) {
  const next = src.replace(from, () => to);
  if (next === src) throw new Error(`${file}: не найдено «${from}» — поправьте build.mjs`);
  return next;
}

// ---------------------------------------------------------------- шифр слов
const KEY = [...randomBytes(24)], table = [], seen = new Map();
function hide(text) {
  let i = seen.get(text);
  if (i === undefined) {
    i = table.length; seen.set(text, i);
    table.push(Buffer.from(Buffer.from(text, 'utf8').map((b, k) => b ^ KEY[(i + k) % KEY.length] ^ ((i * 31 + k * 7) & 255))).toString('base64'));
  }
  return `__t(${i})`;
}

/** Обходит дерево и заменяет все строки (и куски строк с подстановками) обращениями к шифру. */
function encrypt(src) {
  const edits = [];
  const apply = (code, list, base = 0) => list.sort((a, b) => b[0] - a[0]).reduce((s, [a, b, text]) => s.slice(0, a - base) + text + s.slice(b - base), code);
  // подстановка внутри строки сама может содержать строки
  const inner = (e) => { const before = edits.length; walk(e, {}, ''); return apply(src.slice(e.start, e.end), edits.splice(before), e.start); };
  function walk(node, parent, key) {
    if (!node || typeof node.type !== 'string' || node.type === 'ImportDeclaration') return;
    if (node.type === 'Literal' && typeof node.value === 'string') {
      if (key === 'key' && !parent.computed) { if (/[^\x00-\x7f]/.test(node.value)) edits.push([node.start, node.end, `[${hide(node.value)}]`]); } else if (node.value) edits.push([node.start, node.end, hide(node.value)]);
      return;
    }
    if (node.type === 'TemplateLiteral') {
      const parts = [];
      node.quasis.forEach((q, i) => { if (q.value.cooked) parts.push(hide(q.value.cooked)); if (node.expressions[i]) parts.push(`(${inner(node.expressions[i])})`); });
      edits.push([node.start, node.end, `(''+${parts.join('+') || "''"})`]);
      return;
    }
    for (const [k, v] of Object.entries(node)) if (Array.isArray(v)) v.forEach((c) => walk(c, node, k)); else if (v && typeof v === 'object') walk(v, node, k);
  }
  walk(acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module' }), {}, '');
  return `import { t as __t } from 'ually:cipher';\n${apply(src, edits)}`;
}

const cipher = () => `
const K = ${JSON.stringify(KEY)}, D = ${JSON.stringify(table)}, C = [], U = new TextDecoder();
export function t(i) {
  if (C[i] === undefined) {
    const b = atob(D[i]), u = new Uint8Array(b.length);
    for (let k = 0; k < b.length; k++) u[k] = b.charCodeAt(k) ^ K[(i + k) % K.length] ^ ((i * 31 + k * 7) & 255);
    C[i] = U.decode(u);
  }
  return C[i];
}`;

// ---------------------------------------------------------------- подмены файлов
const ENTRY = `require('./crazy-games/sdk.js').boot(() => require('./js/main.js'));`;
/** Где в игре появляется SDK: [файл, что найти, на что заменить]. */
const HOOKS = [
  ['games/ually/js/saves.js', 'localStorage.getItem(KEY)', 'window.UallyCG.store.getItem(KEY)'],
  ['games/ually/js/saves.js', 'localStorage.setItem(KEY, ', 'window.UallyCG.store.setItem(KEY, '],
  ['games/ually/texts.js', 'globalThis.navigator?.languages || []', 'window.UallyCG.languages || globalThis.navigator?.languages || []'],
  ['games/ually/js/input.js', "dev: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'", "dev: window.UallyCG.device || (matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys')"],
  ['games/ually/js/fullscreen.js', /^export const canFull = .*$/m, 'export const canFull = () => false;'],
  ['games/ually/js/sound.js', 'limit.connect(C.destination);', 'if (ctx) limit.connect(C.destination); else { const site = C.createGain(); limit.connect(site); site.connect(C.destination); window.UallyCG.audio((off) => { site.gain.value = off ? 0 : 1; }); }'],
  ['games/ually/js/main.js', 'update(dt); if (mode !==', "update(dt); window.UallyCG.playing(mode === 'play' || mode === 'pad' || mode === 'dial'); if (mode !=="],
  ['games/ually/js/main.js', 'function finish() { ', 'function finish() { window.UallyCG.happy(); '],
];

// Слова (и азбука иероглифов в cjk.js) шифруются заранее: таблица должна быть полной, когда соберётся сам шифр.
const hidden = new Map(['games/ually/texts.js', 'games/ually/js/cjk.js', 'card/text.js', 'card/png.js'].map((f) => [f, encrypt(read(join(ROOT, f)))]));
const patch = {
  name: 'ually',
  setup(b) {
    b.onResolve({ filter: /^ually:/ }, (a) => ({ path: a.path, namespace: 'ually' }));
    b.onLoad({ filter: /./, namespace: 'ually' }, () => ({ contents: cipher(), loader: 'js' }));
    b.onLoad({ filter: /\.js$/, namespace: 'file' }, (a) => {
      const file = relative(ROOT, a.path).replace(/\\/g, '/');
      let src = hidden.get(file) ?? read(a.path);
      for (const [at, from, to] of HOOKS) if (at === file) src = swap(src, from, to, file);
      if (file === 'games/ually/js/main.js') {
        src = swap(src, "'icons/cover.webp'", `'${dataUrl(join(GAME, 'icons/cover.webp'), 'image/webp')}'`, file);
        if (!CHECK) src = swap(src, /^window\.ually = .*$/m, '', file);
      }
      return { contents: src, loader: 'js' };
    });
  },
};

// ---------------------------------------------------------------- сборка
console.log('1/4 собираю код в один файл…');
const bundled = await build({
  stdin: { contents: ENTRY, resolveDir: GAME, sourcefile: 'entry.js' },
  plugins: [patch], bundle: true, format: 'iife', minify: true, target: 'es2020', charset: 'utf8', legalComments: 'none', write: false, logLevel: 'error',
});
let code = bundled.outputFiles[0].text;

// Забытый import сборщик не замечает, а игра на нём падает. Всё, что браузер даёт сам, перечислено здесь.
const BROWSER = new Set(`window document navigator location localStorage sessionStorage performance console globalThis undefined arguments
  requestAnimationFrame setTimeout clearTimeout addEventListener removeEventListener matchMedia getComputedStyle innerWidth innerHeight devicePixelRatio atob btoa
  Object Array String Number Boolean Math JSON Map Set Date Promise Error Infinity NaN isNaN parseInt Intl RegExp
  Uint8Array Uint8ClampedArray Uint16Array Uint32Array Int8Array Int16Array Int32Array Float32Array Float64Array DataView ArrayBuffer
  Blob File URL Image ImageData Path2D TextDecoder TextEncoder createImageBitmap fetch
  AudioContext OfflineAudioContext CompressionStream DecompressionStream WeakMap parseFloat setInterval`.split(/\s+/));
const lost = new Set(analyze(acorn.parse(code, { ecmaVersion: 2020, sourceType: 'script', ranges: true }), { ecmaVersion: 2020 }).globalScope.through.map((r) => r.identifier.name).filter((n) => !BROWSER.has(n)));
if (lost.size) throw new Error(`в коде есть неизвестные имена: ${[...lost].join(', ')}`);

console.log('2/4 запутываю…');
code = obfuscator.obfuscate(code, {
  compact: true, target: 'browser', identifierNamesGenerator: 'mangled-shuffled', renameGlobals: false,
  // Имена и строки выносятся в общий перемешанный список, но без ещё одной кодировки: с ней кадр стоил вдвое дороже
  // (замер в парке: 13,8 мс против 6,8). Словам игры она и не нужна — у них свой шифр.
  stringArray: true, stringArrayEncoding: [], stringArrayThreshold: 0.6, stringArrayShuffle: true, stringArrayRotate: true,
  controlFlowFlattening: false, deadCodeInjection: false, selfDefending: false, splitStrings: false, sourceMap: false,
}).getObfuscatedCode();
const open = code.match(/[а-яё]{3,}|[\u3040-\u30ff\uac00-\ud7af]{3,}/gi);
if (open) console.log(`  внимание, в коде остались открытые слова: ${[...new Set(open)].slice(0, 12).join(', ')}`);

console.log('3/4 страница и стили…');
const css = (await transform(read(join(ROOT, 'card/card.css')) + read(join(GAME, 'css/style.css')), { loader: 'css', minify: true })).code.trim();
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#ddd2be">
<link rel="icon" href="${dataUrl(join(GAME, 'icons/icon.svg'), 'image/svg+xml')}">
<title>Ually</title>
<style>${css}</style>
</head>
<body>
<canvas id="game" tabindex="0" role="application" aria-label="Ually"></canvas>
<div id="safe" aria-hidden="true"></div>
<p id="live" aria-live="polite"></p>
<section id="card" hidden></section>
<p id="fail" hidden></p>
<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>
<script src="ually.js"></script>
</body>
</html>
`;
mkdirSync(DIST, { recursive: true });
const files = [['index.html', Buffer.from(html)], ['ually.js', Buffer.from(code)], ['font-license.txt', readFileSync(join(GAME, 'licenses/fusion-pixel-font.txt'))]];
for (const [name, data] of files) writeFileSync(join(DIST, name), data);

console.log('4/4 архив…');
/** Обычный zip: index.html лежит в корне архива. */
function zip(files) {
  const parts = [], list = [];
  let at = 0;
  for (const [name, data] of files) {
    const body = deflateRawSync(data, { level: 9 }), n = Buffer.from(name), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 8); head.writeUInt32LE(0x00210000, 10);
    head.writeUInt32LE(crc32(data) >>> 0, 14); head.writeUInt32LE(body.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); head.copy(entry, 6, 4, 30); entry.writeUInt32LE(at, 42);
    parts.push(head, n, body); list.push(entry, n); at += 30 + n.length + body.length;
  }
  const dir = Buffer.concat(list), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}
const archive = zip(files), name = CHECK ? 'check.zip' : 'ually-crazygames.zip', kb = (n) => `${Math.round(n / 1024)} КБ`;
writeFileSync(join(DIST, name), archive);
console.log(`Готово: ually.js ${kb(Buffer.byteLength(code))}, слов зашифровано ${table.length}, ${relative(HERE, join(DIST, name)).replace(/\\/g, '/')} ${kb(archive.length)}`);
