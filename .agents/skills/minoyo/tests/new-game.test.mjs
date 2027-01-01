// Генератор новой игры: делает всё целиком или не меняет ничего. Работает в копии репозитория.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../..', import.meta.url)), copies = [];
const LISTS = ['sw.js', 'card/png.js', '.github/map.mjs', '_redirects'];
after(() => { for (const dir of copies) rmSync(dir, { recursive: true, force: true }); });

function copy() {
  const at = mkdtempSync(join(tmpdir(), 'new-game-')); copies.push(at);
  for (const path of [...LISTS, 'card', 'splash', '.claude/skills/minoyo/new-game.mjs', '.claude/skills/minoyo/template']) { mkdirSync(dirname(join(at, path)), { recursive: true }); cpSync(join(root, path), join(at, path), { recursive: true }); }
  return { at, read: () => LISTS.map((f) => readFileSync(join(at, f), 'utf8')), make: (...a) => spawnSync(process.execPath, ['.claude/skills/minoyo/new-game.mjs', ...a], { cwd: at, encoding: 'utf8' }) };
}

test('новая игра вписана во все списки, её тесты проходят', () => {
  const { at, read, make } = copy(), [was] = read(), done = make('snow-day', 'Снежный день'); assert.equal(done.status, 0, done.stderr);
  const [sw, png, map, redirects] = read(), version = (t) => +t.match(/minoyo-v(\d+)/)[1];
  assert.equal(version(sw), version(was) + 1); for (const line of ["'/games/snow-day/',", "'/games/snow-day/js/main.js',", "GAMES = ['/games/snow-day/', "]) assert.ok(sw.includes(line), line);
  assert.ok(!sw.includes('snow-day/tests') && !sw.includes('snow-day/package.json')); assert.ok(png.includes("SNOWDAY: 'Снежный день'") && map.includes("'snow-day': 'Снежный день'") && redirects.includes('/games/snow-day/ROADMAP.md /not-found 302'));
  assert.ok(readFileSync(join(at, 'games/snow-day/index.html'), 'utf8').includes('Снежный день')); assert.ok(!/__(ID|NAME|MARK)__/.test(readFileSync(join(at, 'games/snow-day/js/main.js'), 'utf8')));
  const { NODE_TEST_CONTEXT, ...env } = process.env;   // иначе вложенный запуск тестов пропускается
  execFileSync(process.execPath, ['--test', 'games/snow-day/tests/saves.test.js'], { cwd: at, env });
  const before = read(); assert.equal(make('snow-day', 'Снежный день').status, 1, 'второй раз — отказ'); assert.deepEqual(read(), before);
});
test('плохое имя и занятая метка — отказ', () => {
  const { at, read, make } = copy(), before = read();
  for (const a of [[], ['Игра', 'Игра'], ['../x', 'Игра'], ['game'], ['game', "И'гра"], ['cap-ture', 'Захват']]) assert.equal(make(...a).status, 1, a.join(' '));
  assert.deepEqual(read(), before); assert.ok(!existsSync(join(at, 'games')));
});
test('в любом списке нет нужного места — не меняется ничего', () => {
  for (const file of LISTS) { const { at, read, make } = copy(); writeFileSync(join(at, file), 'пусто'); const before = read(); assert.notEqual(make('game', 'Игра').status, 0, file); assert.deepEqual(read(), before, file); assert.ok(!existsSync(join(at, 'games/game')), file); }
});
test('файл не записался — всё возвращается, и можно повторить', () => {
  for (const file of LISTS) {
    const { at, read, make } = copy(), before = read(); chmodSync(join(at, file), 0o444);
    const failed = make('game', 'Игра'); chmodSync(join(at, file), 0o644); assert.equal(failed.status, 1, file); assert.match(failed.stderr, /возвращено/);
    assert.deepEqual(read(), before, file); assert.ok(!existsSync(join(at, 'games/game')), file); assert.equal(make('game', 'Игра').status, 0, file);
  }
});
