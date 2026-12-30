// Проверка сайта без браузера: скрипты читаются, их импорты указывают на существующие файлы, список файлов для
// работы без интернета (sw.js) полон.
//
//   node .github/check-site.mjs

import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const problems = [];
const tracked = execFileSync('git', ['-c', 'core.quotePath=false', 'ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f));

// ---------- скрипты ----------
// Все, какие есть в репозитории: новая игра попадает сюда сама. Кроме заготовки новой игры: её пути верны только на своём месте.

const own = tracked.filter((f) => !/^\.claude\/skills\/[^/]+\/template\//.test(f));
const scripts = own.filter((f) => /\.m?js$/.test(f));
/** Что проверить: { name — как назвать в ошибке, file — что читать }. */
const jobs = scripts.map((file) => ({ name: file, file }));

/** Пути к другим файлам: import … from, import '…', import('…'). Пути, собранные из кусков, не видны. */
const importsOf = (text) => [
  ...text.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s*['"](\.[^'"]+)['"]/gm),
  ...text.matchAll(/^\s*import\s*['"](\.[^'"]+)['"]/gm),
  ...text.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '').matchAll(/\bimport\(\s*['"](\.[^'"]+)['"]\s*\)/g),
].map((m) => m[1].replace(/[?#].*$/, ''));
function checkImports(name, folder, text) {
  for (const path of importsOf(text)) if (!existsSync(normalize(join(folder, path)))) problems.push(`${name}: нет файла ${path}`);
}
for (const file of scripts) checkImports(file, dirname(file), readFileSync(file, 'utf8'));

// Страницы: подключённые файлы на месте, код внутри <script> читается
const inline = mkdtempSync(join(tmpdir(), 'check-site-'));
for (const page of own.filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(page, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  for (const [, attributes, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const src = attributes.match(/\bsrc=["']([^"']+)["']/)?.[1].replace(/[?#].*$/, '');
    if (src) {
      if (!/^(https?:)?\/\//.test(src) && !existsSync(src.startsWith('/') ? src.slice(1) : normalize(join(dirname(page), src)))) problems.push(`${page}: нет файла ${src}`);
    } else if (code.trim() && !/\btype=["'](?!module|text\/javascript)/.test(attributes)) {
      const file = join(inline, `${jobs.length}.${/\btype=["']module/.test(attributes) ? 'mjs' : 'js'}`);
      writeFileSync(file, code);
      jobs.push({ name: `${page}, код на странице`, file });
      checkImports(page, dirname(page), code);
    }
  }
}

const check = promisify(execFile);
const queue = [...jobs];
await Promise.all(Array.from({ length: Math.max(2, Math.floor(availableParallelism() / 2)) }, async () => {
  for (let job; (job = queue.shift());) {
    try {
      await check(process.execPath, ['--check', job.file]);
    } catch (error) {
      problems.push(`${job.name} не читается:\n${error.stderr}`);
    }
  }
}));
rmSync(inline, { recursive: true });

// У каждой игры с тестами они должны запускаться и на GitHub
for (const file of own.filter((f) => /\/tests\/[^/]+\.test\.m?js$/.test(f))) {
  if (!/^(card|net|yopix|games\/[^/]+|\.github|\.claude\/skills\/minoyo)\/tests\//.test(file)) problems.push(`${file}: этот тест не запускается в .github/workflows/checks.yml`);
}

// ---------- sw.js ----------

const [, list] = readFileSync('sw.js', 'utf8').match(/const PRECACHE = \[([\s\S]*?)\n\];/);
const cached = new Set([...list.replace(/^\s*\/\/.*$/gm, '').matchAll(/'([^']+)'/g)].map((m) => m[1]));   // в строке бывает несколько файлов
for (const path of cached) {
  const file = path.slice(1) + (path.endsWith('/') ? 'index.html' : '');
  if (!existsSync(file)) problems.push(`sw.js: нет файла ${path}`);
}
// Игры, общие части и значки — целиком; кроме заметок, тестов, крупных картинок The Capture и трейлера
// (они кэшируются, когда их открыли: незачем каждому гостю сайта качать видео).
// Almost пока спрятана с главной и в список не входит; вернётся на полку — убрать almost из исключений. У coffee-story пока одни рисунки, самой игры нет
const OFFLINE = /^(games|card|net|icons|splash|yopix)\//;
const ONLINE_ONLY = /^games\/(almost|coffee-story)\/|^games\/ually\/(itch|crazy-games|licenses)\/|^games\/one-hour\/trailer\.mp4$|^yopix\/ref\.jpg$|\.md$|\/(tests|tools)\/|\/package\.json$|\/\.git(keep|ignore)$|^games\/capture\/images\/(arts|dialogs|persons)\/[^/]+$/;
for (const file of tracked) {
  if (OFFLINE.test(file) && !ONLINE_ONLY.test(file) && !cached.has(`/${file}`)) problems.push(`sw.js: ${file} не попал в PRECACHE`);
}

// ---------- размер файлов ----------
// Cloudflare Pages не публикует файлы больше 25 МиБ, и из-за одного такого не обновится весь сайт
for (const file of tracked) if (statSync(file).size > 25 * 1024 * 1024) problems.push(`${file} больше 25 МиБ: сайт с ним не опубликуется`);

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Скриптов: ${scripts.length} и ${jobs.length - scripts.length} на страницах, файлов без интернета: ${cached.size}`);
