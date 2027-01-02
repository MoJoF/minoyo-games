import { build, transform } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const game = 'games/castle/';
const src = game + 'tools/';
export const common = ['card/card.css', 'card/window.js', 'card/text.js', 'card/code.js',
  'card/draw.js', 'card/png.js', 'splash/splash.js', 'sw.js'];

/** Читает файл относительно корня. @param {string} path Путь. @returns {Buffer} Байты. */
export function read(path) { return readFileSync(resolve(root, path)); }

/** Считает файлы по уникальным путям поставки. @param {Map<string,Buffer>} files Ресурсы. @returns {object} Размеры в байтах. */
export function measure(files) {
  let raw = 0, gzip = 0;
  const parts = {};
  for (const [path, data] of files) {
    raw += data.length;
    parts[path] = gzipSync(data, { level: 9 }).length;
    gzip += parts[path];
  }
  return { raw, gzip, parts };
}

/** Собирает клиент в памяти. @param {boolean} dev Разрешить отладочный вход. @returns {Promise<object>} Ресурсы и их размеры. */
export async function compile(dev = false) {
  const entry = src + (dev ? 'dev.js' : 'release.js');
  const result = await build({
    absWorkingDir: root, entryPoints: [entry], bundle: true, write: false,
    format: 'esm', minify: !dev, charset: 'utf8', metafile: true,
    plugins: [{ name: 'platform', setup(builder) {
      builder.onResolve({ filter: /card\/window\.js$/ }, () => ({ path: '../../card/window.js', external: true }));
    }}],
  });
  const inputs = Object.keys(result.metafile.inputs);
  if (!dev && inputs.some(path => path.includes('/dev'))) throw Error('Отладка в релизе');
  const styles = [read(src + 'style.css')];
  if (dev) styles.push(read(src + 'dev/panel.css'));
  const css = await transform(Buffer.concat(styles), { loader: 'css', minify: !dev });
  let html = read(src + 'shell.htm').toString().replace('<style></style>', () => '<style>' + css.code + '</style>');
  if (dev) html = html.replace(/<script [^>]*data-auto><\/script>/, '');
  const files = new Map([
    [game + 'index.html', Buffer.from(html.replace(/\r?\n/g, ''))],
    [game + 'client.js', Buffer.from(result.outputFiles[0].contents)],
    [game + 'icons/icon.svg', read(game + 'icons/icon.svg')],
  ]);
  for (const name of ['meadow','buildings','people']) {
    const path = game + 'assets/' + name + '.webp';
    files.set(path, read(path));
  }
  const source = [...inputs, src + 'shell.htm', src + 'style.css', game + 'icons/icon.svg']
    .reduce((n, path) => n + read(path).length, 0);
  const own = measure(files);
  const shared = measure(new Map(common.map(path => [path, read(path)])));
  const report = { source, ...own, shared: shared.gzip, total: own.gzip + shared.gzip };
  return { files, report };
}

/** Проверяет состав поставки. @param {boolean} check Сравнить без записи. @returns {Promise<void>} Ошибка даёт ненулевой код CI. */
async function release(check) {
  const { files, report } = await compile();
  console.log(report);
  const sw = read('sw.js').toString();
  for (const path of readdirSync(resolve(root, game), { recursive: true, withFileTypes: true })) {
    if (!path.isFile()) continue;
    const name = resolve(path.parentPath, path.name).slice(resolve(root).length + 1).replaceAll('\\', '/');
    if (/^games\/castle\/(?:(tools|tests)\/|package\.json$|[^/]+\.md$)/.test(name)) continue;
    if (!files.has(name)) throw Error('Неучтённый ресурс ' + name);
  }
  for (const [path, data] of files) {
    if (!sw.includes(`'/${path}'`)) throw Error('Нет в кеше ' + path);
    if (path.endsWith('.webp')) continue;
    if (check && !path.endsWith('.svg') && read(path).toString().replaceAll('\r\n', '\n') !== data.toString()) throw Error('Пересоберите ' + path);
    if (!check && !path.endsWith('.svg')) writeFileSync(resolve(root, path), data);
  }
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await release(process.argv.includes('--check'));
