// Сборка Almost для itch.io: npm install, потом node build.mjs.
// Получается dist/ (index.html и один файл со всем кодом) и almost-itch.zip — его и загружают на itch.io.
//
// Что отличается от версии на сайте:
//  • нет сетевой игры: вместо net.js — пустышка, flags.js говорит COOP = false, слова про сеть выброшены;
//  • весь JavaScript (и фоновые потоки, и заставка, и карта памяти) — в almost.js;
//  • слова зашифрованы, код сжат и запутан. Это защита от любопытного взгляда, а не от упорного взломщика:
//    ключ лежит в самой игре, иначе она не смогла бы прочесть свои же слова.
import { build, transform } from 'esbuild';
import * as acorn from 'acorn';
import obfuscator from 'javascript-obfuscator';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url)), GAME = join(HERE, '..'), ROOT = join(GAME, '..'), DIST = join(HERE, 'dist');
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const dataUrl = (p, type) => `data:${type};base64,${readFileSync(p).toString('base64')}`;
/** Замена, которая обязана сработать: если код игры поменялся, сборка скажет об этом, а не соберёт не то. */
function swap(src, from, to, file) {
  if (!src.includes(from)) throw new Error(`${file}: не найдено «${from}» — поправьте build.mjs`);
  return src.replace(from, to);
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
function encrypt(src, drop = []) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module' }), edits = [];
  const walk = (node, parent, key) => {
    if (!node || typeof node.type !== 'string') return;
    // слова сетевой игры в сборку не идут
    if (node.type === 'Property' && drop.includes(node.key.name) && node.value.type === 'ObjectExpression' && parent.isRoot) { edits.push([node.start, node.end, `${node.key.name}: {}`]); return; }
    if (node.type === 'ImportDeclaration') return;
    if (node.type === 'Literal' && typeof node.value === 'string') {
      if (!(parent.type === 'Property' && key === 'key') && node.value) edits.push([node.start, node.end, hide(node.value)]);
      return;
    }
    if (node.type === 'TemplateLiteral') {
      const parts = [];
      node.quasis.forEach((q, i) => {
        if (q.value.cooked) parts.push(hide(q.value.cooked));
        const e = node.expressions[i];
        if (e) parts.push(`(${inner(e)})`);
      });
      edits.push([node.start, node.end, `(''+${parts.join('+') || "''"})`]);
      return;
    }
    if (node.type === 'VariableDeclarator' && /^(RU|EN)$/.test(node.id.name)) node.init.isRoot = true;
    for (const [k, v] of Object.entries(node)) {
      if (Array.isArray(v)) v.forEach((c) => walk(c, node, k));
      else if (v && typeof v === 'object' && k !== 'isRoot') walk(v, node, k);
    }
  };
  // подстановка внутри строки сама может содержать строки
  const inner = (e) => {
    const code = src.slice(e.start, e.end), before = edits.length;
    walk(e, {}, '');
    return apply(code, edits.splice(before), e.start);
  };
  const apply = (code, list, base = 0) => list.sort((a, b) => b[0] - a[0]).reduce((s, [a, b, text]) => s.slice(0, a - base) + text + s.slice(b - base), code);
  walk(ast, {}, '');
  return `import { t as __t } from 'almost:cipher';\n${apply(src, edits)}`;
}

const cipher = () => `
const K = ${JSON.stringify(KEY)}, D = ${JSON.stringify(table)}, C = [];
export function t(i) {
  if (C[i] === undefined) {
    const b = atob(D[i]), u = new Uint8Array(b.length);
    for (let k = 0; k < b.length; k++) u[k] = b.charCodeAt(k) ^ K[(i + k) % K.length] ^ ((i * 31 + k * 7) & 255);
    C[i] = new TextDecoder().decode(u);
  }
  return C[i];
}`;

// ---------------------------------------------------------------- подмены файлов
const NET = `export const createNet = () => ({ room: '', open: false, you: 0, host: 0, isHost: false, players: [], back: () => null, enter() {}, leave() {}, say() {} });`;
const ENTRY = `
// адрес этого же файла: фоновые потоки запускаются из него
globalThis.__SELF = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
if (typeof window === 'undefined') {
  if (String(globalThis.name).startsWith('painter')) require('./js/painter.js'); else require('./js/smith.js');
} else {
  require('../splash/splash.js');
  require('./js/main.js');
  window.MinoyoSplash.play();
}`;

const patch = {
  name: 'almost',
  setup(b) {
    b.onResolve({ filter: /^almost:/ }, (a) => ({ path: a.path, namespace: 'almost' }));
    b.onLoad({ filter: /./, namespace: 'almost' }, () => ({ contents: cipher(), loader: 'js' }));
    b.onLoad({ filter: /\.js$/, namespace: 'file' }, (a) => {
      const file = relative(ROOT, a.path).replace(/\\/g, '/');
      let src = read(a.path);
      if (file === 'almost/js/net.js') src = NET;
      else if (file === 'almost/js/flags.js') src = swap(src, 'COOP = true', 'COOP = false', file);
      else if (file === 'almost/js/artist.js') src = swap(src, "new URL('./painter.js', import.meta.url), { type: 'module', ", 'globalThis.__SELF, { ', file);
      else if (file === 'almost/js/audio.js') src = swap(src, "new URL('./smith.js', import.meta.url), { type: 'module', ", 'globalThis.__SELF, { ', file);
      else if (file === 'almost/js/main.js') src = swap(src, "'icons/cover.webp'", `'${dataUrl(join(GAME, 'icons/cover.webp'), 'image/webp')}'`, file);
      return { contents: src, loader: 'js' };
    });
  },
};
// Слова шифруются отдельным проходом заранее: таблица должна быть полной, когда соберётся сам шифр.
const hidden = new Map([
  [join(GAME, 'texts.js'), encrypt(read(join(GAME, 'texts.js')), ['net', 'errors'])],
  [join(ROOT, 'card/text.js'), encrypt(read(join(ROOT, 'card/text.js')))],
  [join(ROOT, 'card/png.js'), encrypt(read(join(ROOT, 'card/png.js')))],
]);
const words = {
  name: 'words',
  setup(b) {
    b.onLoad({ filter: /(texts|text|png)\.js$/, namespace: 'file' }, (a) => (hidden.has(a.path) ? { contents: hidden.get(a.path), loader: 'js', resolveDir: dirname(a.path) } : undefined));
  },
};

// ---------------------------------------------------------------- сборка
console.log('1/4 собираю код в один файл…');
const bundled = await build({
  stdin: { contents: ENTRY, resolveDir: GAME, sourcefile: 'entry.js' },
  plugins: [words, patch],
  bundle: true, format: 'iife', minify: true, target: 'es2020', charset: 'utf8', legalComments: 'none', write: false, logLevel: 'error',
});
// комментарии по-русски внутри шейдеров минификатор не видит: это строки
let code = bundled.outputFiles[0].text.replace(/\/\/[^\n`"'\\]*[а-яё][^\n`\\]*(?=\n|\\n)/gi, '');

console.log('2/4 запутываю…');
code = obfuscator.obfuscate(code, {
  compact: true, target: 'browser', identifierNamesGenerator: 'mangled-shuffled', renameGlobals: false,
  // строки выносятся в общий перемешанный список; долю держим невысокой, чтобы не терять кадры
  stringArray: true, stringArrayEncoding: ['base64'], stringArrayThreshold: 0.6, stringArrayShuffle: true, stringArrayRotate: true,
  controlFlowFlattening: false, deadCodeInjection: false, selfDefending: false, splitStrings: false, sourceMap: false,
}).getObfuscatedCode();

console.log('3/4 страница и стили…');
const css = (await transform(read(join(ROOT, 'card/card.css')) + read(join(GAME, 'css/style.css')), { loader: 'css', minify: true })).code.trim();
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#14110a">
<link rel="icon" href="${dataUrl(join(GAME, 'icons/icon.svg'), 'image/svg+xml')}">
<title>Almost</title>
<style>${css}</style>
</head>
<body>
<canvas id="game" tabindex="0"></canvas>
<div id="hud" hidden></div>
<div id="tale" hidden></div>
<main id="menu" hidden></main>
<p id="fail" hidden></p>
<output id="fps" hidden></output>
<script src="almost.js"></script>
</body>
</html>
`;
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
writeFileSync(join(DIST, 'index.html'), html);
writeFileSync(join(DIST, 'almost.js'), code);

console.log('4/4 архив…');
/** Обычный zip: itch.io ждёт index.html в корне архива. */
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
const archive = zip(['index.html', 'almost.js'].map((n) => [n, readFileSync(join(DIST, n))]));
writeFileSync(join(DIST, 'almost-itch.zip'), archive);
const kb = (n) => `${Math.round(n / 1024)} КБ`;
console.log(`Готово: dist/almost.js ${kb(Buffer.byteLength(code))}, слов зашифровано ${table.length}, dist/almost-itch.zip ${kb(archive.length)}`);
