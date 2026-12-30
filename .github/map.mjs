// Карта проекта: кто кого подключает и какие игры заденет правка. Строится заново при каждом запуске, хранить её не надо.
//
//   node .github/map.mjs                     что заденут правки, которых ещё нет в main
//   node .github/map.mjs card/window.js      кто пользуется файлом (можно несколько)
//   node .github/map.mjs createCardWindow    где функция и кто её подключает
//
// Видит import, export … from, Worker, new URL('…', import.meta.url), теги script и link, @import в стилях.
// Не видит: путь, собранный из кусков (такие места называет сама), картинки и звуки, связь игры с её сервером по сети,
// модули внутри сервера на Rust (знает только, какие серверы собраны с server/shared). Это подсказка, что проверить,
// а не сама проверка: ошибки находят компилятор и тесты.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const git = (...a) => execFileSync('git', ['-c', 'core.quotePath=false', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1e8 }).split('\n').filter(Boolean);

const files = git('ls-files', '-co', '--exclude-standard').filter((f) => /\.(m?js|cjs|css|html)$/.test(f) && !f.startsWith('.') && existsSync(f));
const known = new Set(files);
// Пути, которые собираются из кусков: здесь связь записана руками.
const BY_HAND = { 'server/supermarket/tests/parity/trace.mjs': (f) => f.startsWith('games/supermarket/client/src/game/') };

/** Комментарии — пробелами: номера строк не сдвигаются, а import('…') из пояснений к типам связью не считается. */
const bare = (t) => t.replace(/\/\*[\s\S]*?\*\/|^[ \t]*\/\/.*$/gm, (c) => c.replace(/[^\n]/g, ' '));
const from = (file, path) => { const p = path.replace(/[?#].*$/, ''), at = normalize(p.startsWith('/') ? p.slice(1) : join(dirname(file), p)).replaceAll('\\', '/'); return known.has(at) ? at : null; };
const lineAt = (t, i) => t.slice(0, i).split('\n').length;

const links = [], exported = [], blind = [];   // { file, to, line, names }, { file, name, line }, 'файл:строка'
for (const file of files) {
  const text = readFileSync(file, 'utf8'), add = (path, i, names = []) => { const to = from(file, path); if (to && to !== file) links.push({ file, to, line: lineAt(text, i), names }); };
  if (file.endsWith('.html')) { for (const m of text.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' ')).matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/g)) add(m[1], m.index); }
  if (file.endsWith('.css')) { for (const m of bare(text).matchAll(/@import\s+(?:url\()?["']?([^"')\s]+)/g)) add(m[1], m.index); continue; }
  const code = bare(text);
  for (const m of code.matchAll(/\b(import|export)\b\s*([\w$*{][^'"`;()=]*?)\s*\bfrom\s*["']([^"']+)["']/g)) {
    const names = [...(m[2].match(/\{([^}]*)\}/)?.[1] ?? '').split(',')].map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    if (m[2].includes('*')) names.push('*'); if (/^[\w$]/.test(m[2])) names.push('default');
    add(m[3], m.index, names); if (m[1] === 'export') { const to = from(file, m[3]); for (const s of (m[2].match(/\{([^}]*)\}/)?.[1] ?? '').split(',')) { const [was, now] = s.trim().split(/\s+as\s+/); if (was) exported.push({ file, name: now ?? was, line: lineAt(code, m.index), of: to, was }); } }
  }
  for (const m of code.matchAll(/\bimport\s*["']([^"']+)["']/g)) add(m[1], m.index);
  for (const m of code.matchAll(/(?:\bimport|\bnew URL|\bnew Worker|\bimportScripts)\(\s*["']([^"']+)["']/g)) add(m[1], m.index, ['*']);
  for (const m of code.matchAll(/\bimport\(\s*(?!["'\s])/g)) if (!BY_HAND[file]) blind.push(`${file}:${lineAt(code, m.index)}`);
  if (BY_HAND[file]) for (const to of files.filter(BY_HAND[file])) links.push({ file, to, line: 0, names: ['*'] });
  for (const m of code.matchAll(/\bexport\s+(?:default\s+)?(?:async\s+)?(?:const|let|var|class|function\s*\*?)\s*([\w$]+)/g)) exported.push({ file, name: m[1], line: lineAt(code, m.index) });
  for (const m of code.matchAll(/\bexport\s*\{([^}]*)\}(?!\s*from)/g)) for (const s of m[1].split(',')) { const n = s.trim().split(/\s+as\s+/).pop(); if (n) exported.push({ file, name: n, line: lineAt(code, m.index) }); }
}
// export const A = 1, B = 2: вторую и дальше узнаём по тем, кто их подключает
const has = new Set(exported.map((e) => `${e.file} ${e.name}`));
for (const l of links) for (const name of l.names) if (name !== '*' && name !== 'default' && !has.has(`${l.to} ${name}`)) {
  const text = bare(readFileSync(l.to, 'utf8')), i = text.search(new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}\\s*=`)); if (i < 0) continue;
  has.add(`${l.to} ${name}`); exported.push({ file: l.to, name, line: lineAt(text, i) });
}
const users = new Map(); for (const l of links) { if (!users.has(l.to)) users.set(l.to, []); users.get(l.to).push(l); }

/** Все, до кого дойдёт правка этих файлов, вместе с ними самими. */
function reach(start) { const seen = new Set(start); for (const f of seen) for (const l of users.get(f) ?? []) seen.add(l.file); return seen; }
const NAMES = { 'beyond-the-void': 'Beyond the Void', 'salt-and-flint': 'Salt & Flint', almost: 'Almost', arkanoid: 'Арканоид', capture: 'The Capture', monopoly: 'Монополия', 'one-hour': 'Буквально на час', onoyo: 'Onoyo', supermarket: 'Supermarket', ually: 'Ually', yopix: 'YoPix' };
const gameOf = (f) => { const [a, b] = f.split('/'); return a === 'server' || a === 'games' ? b : a; };
/** Папка игры или общей части: игры лежат в games/, YoPix и карта памяти и комнаты по сети — в корне. */
const dirOf = (d) => (['card', 'net', 'yopix'].includes(d) ? d : `games/${d}`);
const all = git('ls-files', '-co', '--exclude-standard');

/** Игры и проверки, которых касаются файлы. Проверки — всей игры целиком: они читают файлы и по-своему, карта этого не видит. */
function verdict(changed) {
  const hit = reach(changed), games = Object.keys(NAMES).filter((g) => [...hit].some((f) => gameOf(f) === g));
  console.log(`\nИгры: ${games.map((g) => NAMES[g]).join(', ') || 'никакие'}`);
  const run = ['node .github/check-site.mjs'], quiet = [];
  for (const d of ['card', 'net', ...Object.keys(NAMES)]) if ([...hit].some((f) => f.startsWith(dirOf(d) + '/'))) all.some((f) => f.startsWith(`${dirOf(d)}/tests/`) && f.endsWith('.test.js')) ? run.push(`node --test ${dirOf(d)}/tests/*.test.js`) : d !== 'supermarket' && quiet.push(NAMES[d]);
  if ([...hit].some((f) => f.startsWith('games/supermarket/client/src/game/'))) run.push('cd server/supermarket && node tests/parity/trace.mjs && git diff --exit-code -- tests/parity/trace.jsonl && cargo test --release --locked');
  else if ([...hit].some((f) => f.startsWith('games/supermarket/'))) quiet.push(NAMES.supermarket);
  const servers = new Set(changed.filter((f) => /^server\/[^/]+\//.test(f)).map((f) => f.split('/')[1]));
  if (servers.has('shared')) for (const f of all.filter((f) => /^server\/[^/]+\/Cargo\.toml$/.test(f))) if (readFileSync(f, 'utf8').includes('"../shared"')) servers.add(f.split('/')[1]);
  if ([...servers].some((s) => s === 'tests') || changed.some((f) => /^server\/[^/]+\.(sh|yml)$/.test(f))) run.push('sh server/tests/update.test.sh', 'sh server/tests/backup.test.sh');
  for (const s of servers) if (existsSync(`server/${s}/Cargo.toml`) && !run.some((r) => r.includes(`server/${s} `))) run.push(`cd server/${s} && cargo test --locked${s === 'shared' ? ' --all-features' : ''}`);
  console.log(`Проверить:\n${run.map((r) => '  ' + r).join('\n')}`);
  if (quiet.length) console.log(`Своих проверок нет, смотреть в браузере: ${quiet.join(', ')}`);
}

function aboutFile(file) {
  const direct = users.get(file) ?? [], far = reach([file]).size - 1 - new Set(direct.map((l) => l.file)).size;
  console.log(`${file}\nПодключают напрямую: ${direct.length ? '' : 'никто'}`);
  for (const l of direct) console.log(`  ${l.file}${l.line ? ':' + l.line : ''}${l.names.length ? '  ' + l.names.join(', ') : ''}`);
  if (far > 0) console.log(`Через них: ещё ${far}`);
}

function aboutName(name) {
  const spots = exported.filter((e) => e.name === name); if (!spots.length) return false;
  for (const e of spots) {
    console.log(`${name}  ${e.file}:${e.line}${e.of ? `  (из ${e.of})` : ''}`);
    for (const l of users.get(e.file) ?? []) if (l.names.includes(name) || l.names.includes('*')) console.log(`  ${l.file}${l.line ? ':' + l.line : ''}${l.names.includes(name) ? '' : '  (подключён весь файл)'}`);
  }
  return spots.map((e) => e.file);
}

const asked = process.argv.slice(2).map((a) => a.replace(/^\.\//, '')); let touched = [];
if (!asked.length) {
  let base = 'HEAD'; for (const b of ['origin/main', 'main']) try { [base] = git('merge-base', 'HEAD', b); break; } catch { /* такой ветки нет */ }
  touched = [...new Set([...git('diff', '--name-only', base), ...git('ls-files', '-o', '--exclude-standard')])];
  if (!touched.length) { console.log('Правок относительно main нет.'); process.exit(0); }
  console.log(`Изменено файлов: ${touched.length}`); for (const f of touched.slice(0, 30)) console.log(`  ${f}`); if (touched.length > 30) console.log(`  … и ещё ${touched.length - 30}`);
} else for (const a of asked) {
  if (known.has(a)) { aboutFile(a); touched.push(a); continue; }
  if (all.includes(a)) { console.log(`${a}: такие файлы карта не читает, ищите по имени через git grep`); touched.push(a); continue; }
  const at = aboutName(a); if (!at) { console.error(`Нет ни такого файла, ни функции, которую отдают наружу: ${a}`); process.exitCode = 1; } else touched.push(...at);
}
if (touched.length) verdict(touched);
if (blind.length) console.log(`\nПуть собран из кусков, связь не видна: ${blind.join(', ')}`);
