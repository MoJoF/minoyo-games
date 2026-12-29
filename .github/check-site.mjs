// Проверка сайта без браузера: скрипты читаются, их импорты указывают на существующие файлы, список файлов для
// работы без интернета (sw.js) полон.
//
//   node .github/check-site.mjs

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const problems = [];
const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f));

// ---------- скрипты игр ----------

const scripts = tracked.filter((f) => /^(almost|aroyo|one-hour|supermarket|ually|card|splash)\/.*\.m?js$/.test(f));
for (const file of scripts) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    problems.push(`${file} не читается:\n${error.stderr}`);
  }
  const text = readFileSync(file, 'utf8');
  for (const [, path] of text.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s*['"](\.[^'"]+)['"]/gm)) {
    const target = normalize(join(dirname(file), path));
    if (!existsSync(target)) problems.push(`${file}: нет файла ${path}`);
  }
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
// AR Notepad (aroyo) живёт на своём поддомене со своим sw.js, здесь его файлов быть не должно.
// Almost пока спрятана с главной и в список не входит; вернётся на полку — убрать «^almost\/» из исключений
const OFFLINE = /^(almost|arkanoid|capture|card|icons|monopoly|one-hour|onoyo|splash|supermarket|ually)\//;
const ONLINE_ONLY = /^almost\/|^ually\/(itch|crazy-games|licenses)\/|^one-hour\/trailer\.mp4$|\.md$|\/(tests|tools)\/|\/package\.json$|\/\.git(keep|ignore)$|^capture\/images\/(arts|dialogs|persons)\/[^/]+$/;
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
console.log(`Скриптов: ${scripts.length}, файлов без интернета: ${cached.size}`);
