// Общая карта памяти: код переноса и чужие карты (сама картинка проверяется в onoyo/tests/card.test.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { codec } from '../code.js';
import { GAMES, gameOf, unseal } from '../png.js';
import { TEXT } from '../text.js';

test('код возвращается тем же текстом и только в свою игру', async () => {
  const text = JSON.stringify({ stars: 'Звёзды', list: Array.from({ length: 500 }, (_, i) => i) });
  for (const game of Object.keys(GAMES)) {
    const code = await codec(game).toCode(text); assert.equal(gameOf(code), game); assert.equal(await codec(game).fromCode(`Держи:\n${code.replace(/(.{60})/g, '$1\n')}`), text);
    assert.equal(await codec(game).fromCode(code.slice(0, -30)), null, 'обрезанный'); for (const other of Object.keys(GAMES)) if (other !== game) assert.equal(await codec(other).fromCode(code), null, `${game} → ${other}`);
    assert.equal(unseal(new TextEncoder().encode(code)).code, code, 'код файлом');
  }
});
test('слишком большое не раздуваем', async () => { const { toCode, fromCode } = codec('ARKANOID', { heaviest: 1000 }); assert.equal(await fromCode(await toCode('я'.repeat(5000))), null); assert.equal(await codec('ARKANOID', { longest: 10 }).fromCode(await toCode('x'.repeat(50))), null); });
test('на каждую беду есть ответ', () => { for (const why of ['photo', 'empty', 'broken', 'alien']) assert.ok(TEXT[why].length > 20); assert.match(TEXT.other(GAMES.CAPTURE), /The Capture/); });
