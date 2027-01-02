import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse, profile } from '../tools/profile.js';
import { codec } from '../../../card/code.js';
import { gameOf } from '../../../card/png.js';

test('минимум, максимум и исходная громкость переносятся через код Castle', async () => {
  const { toCode, fromCode } = codec('CASTLE');
  for (const value of [0, 8, 10]) {
    const data = profile(value);
    const code = await toCode(JSON.stringify(data));
    assert.equal(gameOf(code), 'CASTLE');
    assert.deepEqual(parse(await fromCode(code)), data);
  }
});

test('повреждённые и несовместимые профили отклоняются', () => {
  for (const text of ['{', 'null', '{}', '{"v":2,"sound":8}']) assert.equal(parse(text), null);
  for (const n of [null, -1, 11, 0.5, '8', false]) assert.equal(parse(JSON.stringify(profile(n))), null);
});

test('поля сетевой сессии не попадают в профиль', () => {
  assert.deepEqual(parse('{"v":1,"sound":8,"token":"foreign","debug":true}'), profile());
});
