// Проверка сайта без браузера: скрипты читаются, их импорты указывают на существующие файлы, список файлов для
// работы без интернета (sw.js) полон.
//
//   node .github/check-site.mjs

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const problems = [];
const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f));

// ---------- скрипты игр ----------

const scripts = tracked.filter((f) => /^(almost|one-hour|supermarket|ually|card|splash)\/.*\.m?js$/.test(f));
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
// Игры, общие части и значки — целиком; кроме заметок, тестов и крупных картинок The Capture (они кэшируются по мере игры).
// Almost пока спрятана с главной и в список не входит; вернётся на полку — убрать «^almost\/» из исключений
const OFFLINE = /^(almost|arkanoid|capture|card|icons|monopoly|one-hour|onoyo|splash|supermarket|ually)\//;
const ONLINE_ONLY = /^almost\/|^ually\/(itch|licenses)\/|\.md$|\/(tests|tools)\/|\/package\.json$|\/\.git(keep|ignore)$|^capture\/images\/(arts|dialogs|persons)\/[^/]+$/;
for (const file of tracked) {
  if (OFFLINE.test(file) && !ONLINE_ONLY.test(file) && !cached.has(`/${file}`)) problems.push(`sw.js: ${file} не попал в PRECACHE`);
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Скриптов: ${scripts.length}, файлов без интернета: ${cached.size}`);
