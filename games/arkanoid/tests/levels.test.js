// Уровни Арканоида: все проходимы, код своего уровня переживает пересылку, генератор повторяем
import test from 'node:test';
import assert from 'node:assert/strict';
import { codeId, decodeLevel, encodeLevel, extractCode, validateGrid } from '../js/custom-level.js';
import { WORLDS } from '../js/levels/index.js';
import { mulberry32 } from '../js/generator.js';

const LEVEL = { name: 'Мой уровень', theme: 2, grid: ['11223311', 'S......S', '.L.Q..O.', '..O..H..'] };

test('в каждом мире 20 уровней, и все можно пройти', () => {
  assert.equal(WORLDS.length, 10);
  for (const world of WORLDS) { assert.equal(world.levels.length, 20, world.name); world.levels.forEach((level, i) => assert.deepEqual(validateGrid(level.grid), [], `${world.name}, уровень ${i + 1}`)); }
});
test('код уровня: туда и обратно, даже из сообщения и ссылки', () => {
  const code = encodeLevel(LEVEL), { name, theme, grid } = decodeLevel(`Попробуй: https://site/games/arkanoid/#${code} !`); assert.deepEqual({ name, theme, grid }, LEVEL);
  assert.equal(extractCode('без кода'), null); assert.equal(codeId(code), codeId(code)); assert.notEqual(codeId(code), codeId(code + 'x'));
});
test('код с опечаткой или обрезанный не принимается', () => {
  const code = encodeLevel(LEVEL); for (let i = 6; i < code.length; i++) assert.throws(() => decodeLevel(code.slice(0, i)), /Код/, `обрезан до ${i}`);
  for (let i = 4; i < code.length - 1; i++) assert.throws(() => decodeLevel(code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)), Error, `опечатка в знаке ${i}`);
  assert.throws(() => decodeLevel('привет'), /ARK-/);
});
test('непроходимый уровень объясняет, что не так', () => {
  const why = (...grid) => validateGrid(grid).join(' ');
  assert.match(why('SSSS'), /хотя бы один блок/); assert.match(why('1O..'), /парами/); assert.match(why('L1..'), /ключ/); assert.match(why('SSS.', 'S1S.', 'SSS.'), /замурованных/); assert.match(why('1H1.', '....').length ? why('1H1.') : '', /⇆/); assert.match(why('12'), /ширина/); assert.match(why('1?..'), /Неизвестный/);
});
test('случайные числа повторяются от одного зерна', () => { const a = mulberry32(5), b = mulberry32(5); for (let i = 0; i < 100; i++) { const n = a(); assert.ok(n === b() && n >= 0 && n < 1); } });
