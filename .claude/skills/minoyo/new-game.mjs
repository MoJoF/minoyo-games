// Новая игра из заготовки: копирует template/ в games/<папка> и вписывает её в списки сайта.
//
//   node .claude/skills/minoyo/new-game.mjs my-game "Моя игра"
//
// Всё или ничего: сначала изменения готовятся в памяти, потом записываются; сорвалась запись — всё возвращается как было.
// Картридж на главной (index.html) не трогает: его добавляют по слову автора.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const [id, name] = process.argv.slice(2);
if (!/^[a-z][a-z0-9-]*$/.test(id ?? '') || !name || /['`\\<>$"]/.test(name)) { console.error('Нужно: new-game.mjs <папка латиницей> "<Название без кавычек>"'); process.exit(1); }
const template = fileURLToPath(new URL('template', import.meta.url));
process.chdir(fileURLToPath(new URL('../../..', import.meta.url)));
const dir = `games/${id}`;
if (existsSync(dir)) { console.error(`Папка ${dir} уже есть`); process.exit(1); }
const mark = id.replace(/-/g, '').toUpperCase();

if (new RegExp(`\\b${mark}:`).test(readFileSync('card/png.js', 'utf8'))) { console.error(`Метка карты ${mark} уже занята`); process.exit(1); }

const planned = new Map();   // файл → что в нём будет
/** Заменить ровно там, где ждём; не нашли — сказать, а не молчать. */
function edit(file, find, put) {
  const text = planned.get(file) ?? readFileSync(file, 'utf8');
  if (!find.test(text)) throw new Error(`${file}: не нашёл место ${find}. Ничего не изменено`);
  planned.set(file, text.replace(find, put));
}

const files = readdirSync(template, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').slice(template.replaceAll('\\', '/').length + 1));
for (const file of files) planned.set(`${dir}/${file}`, readFileSync(`${template}/${file}`, 'utf8').replaceAll('__ID__', id).replaceAll('__NAME__', name).replaceAll('__MARK__', mark));
planned.set(`${dir}/ROADMAP.md`, `# ${name}\n\n## Договор\n\nКакие файлы у какой части.\n\n## Сделано\n\n- Заготовка: меню, управление, сохранения, карта памяти.\n`);

const cached = [`/${dir}/`, ...files.filter((f) => !/(^|\/)tests\/|package\.json$/.test(f)).map((f) => `/${dir}/${f}`).sort()];
edit('sw.js', /\n\];/, `\n\n  // ${name}\n${cached.map((p) => `  '${p}',`).join('\n')}\n];`);
edit('sw.js', /const GAMES = \[/, `const GAMES = ['/games/${id}/', `);
edit('sw.js', /const VERSION = 'minoyo-v(\d+)'/, (all, n) => `const VERSION = 'minoyo-v${Number(n) + 1}'`);
edit('card/png.js', /export const GAMES = \{ /, `export const GAMES = { ${mark}: '${name}', `);
edit('.github/map.mjs', /const NAMES = \{ /, `const NAMES = { '${id}': '${name}', `);
edit('_redirects', /(?=\/games\/almost\/ROADMAP\.md )/, `/${dir}/ROADMAP.md /not-found 302\n`);   // заметки на сайте не показываем

const before = new Map([...planned.keys()].filter((f) => !f.startsWith(`${dir}/`)).map((f) => [f, readFileSync(f)]));
try {
  for (const [file, text] of planned) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); }
} catch (error) {
  rmSync(dir, { recursive: true, force: true });
  for (const [file, bytes] of before) if (!readFileSync(file).equals(bytes)) writeFileSync(file, bytes);
  console.error(`Не записалось, всё возвращено как было: ${error.message}`);
  process.exit(1);
}
console.log(`Готово: ${dir}/\nПроверь: node .github/check-site.mjs && node --test ${dir}/tests/*.test.js`);
