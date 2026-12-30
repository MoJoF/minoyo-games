// Новая игра из заготовки: копирует template/ в games/<папка> и вписывает её в списки сайта.
//
//   node .claude/skills/minoyo/new-game.mjs my-game "Моя игра"
//
// Картридж на главной (index.html) не трогает: его добавляют по слову автора.
import { cpSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [id, name] = process.argv.slice(2);
if (!/^[a-z][a-z0-9-]*$/.test(id ?? '') || !name || /['`\\<>$"]/.test(name)) { console.error('Нужно: new-game.mjs <папка латиницей> "<Название без кавычек>"'); process.exit(1); }
const template = fileURLToPath(new URL('template', import.meta.url));
process.chdir(fileURLToPath(new URL('../../..', import.meta.url)));
const dir = `games/${id}`;
if (existsSync(dir)) { console.error(`Папка ${dir} уже есть`); process.exit(1); }
const mark = id.replace(/-/g, '').toUpperCase();

/** Заменить ровно там, где ждём; не нашли — сказать, а не молчать. */
function edit(file, find, put) {
  const text = readFileSync(file, 'utf8');
  if (!find.test(text)) throw new Error(`${file}: не нашёл место ${find}, впиши игру руками`);
  writeFileSync(file, text.replace(find, put));
}
if (new RegExp(`\\b${mark}:`).test(readFileSync('card/png.js', 'utf8'))) { console.error(`Метка карты ${mark} уже занята`); process.exit(1); }

cpSync(template, dir, { recursive: true });
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const files = walk(dir);
for (const f of files) writeFileSync(f, readFileSync(f, 'utf8').replaceAll('__ID__', id).replaceAll('__NAME__', name).replaceAll('__MARK__', mark));
writeFileSync(join(dir, 'ROADMAP.md'), `# ${name}\n\n## Договор\n\nКакие файлы у какой части.\n\n## Сделано\n\n- Заготовка: меню, управление, сохранения, карта памяти.\n`);

const cached = [`/${dir}/`, ...files.filter((f) => !/(^|\/)tests\/|package\.json$/.test(f)).map((f) => `/${f.replaceAll('\\', '/')}`).sort()];
edit('sw.js', /\n\];/, `\n\n  // ${name}\n${cached.map((p) => `  '${p}',`).join('\n')}\n];`);
edit('sw.js', /const GAMES = \[/, `const GAMES = ['/games/${id}/', `);
edit('sw.js', /const VERSION = 'minoyo-v(\d+)'/, (all, n) => `const VERSION = 'minoyo-v${Number(n) + 1}'`);
edit('card/png.js', /export const GAMES = \{ /, `export const GAMES = { ${mark}: '${name}', `);
edit('.github/check-site.mjs', /\(almost\|one-hour\|/, `(${id}|almost|one-hour|`);
edit('.github/map.mjs', /const NAMES = \{ /, `const NAMES = { '${id}': '${name}', `);
console.log(`Готово: ${dir}/\nПроверь: node .github/check-site.mjs && node --test ${dir}/tests/*.test.js`);
