// Карта памяти: сохранение внутри картинки PNG и понятный ответ, если его там нет
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync, inflateSync } from 'node:zlib';
import { chunk, crc, seal, unseal } from '../js/card.js';
import { fromCode, toCode } from '../js/saves.js';
import { newStory, saveOf } from '../js/story.js';
import { TEXT } from '../js/text.js';

const cat = (...a) => Uint8Array.from(a.flatMap((x) => [...x])), HEAD = [137, 80, 78, 71, 13, 10, 26, 10];
const png = cat(HEAD, chunk('IHDR', Uint8Array.from([0, 0, 0, 2, 0, 0, 0, 1, 8, 2, 0, 0, 0])), chunk('IDAT', deflateSync(Uint8Array.from([0, 255, 0, 0, 0, 255, 0]))), chunk('IEND', new Uint8Array(0)));
const code = await toCode(saveOf(newStory(5)));

test('сохранение прячется в картинку и достаётся целым', async () => {
  assert.equal(crc(new TextEncoder().encode('123456789')), 0xcbf43926); assert.equal(crc(png.subarray(png.length - 8, png.length - 4)), 0xae426082);   // известные суммы
  const card = seal(png, code), got = unseal(card); assert.equal(got.code, code); assert.deepEqual(await fromCode(got.code), JSON.parse(saveOf(newStory(5))));
  const end = png.length - 12; assert.deepEqual(card.subarray(0, end), png.subarray(0, end), 'сама картинка не тронута'); assert.deepEqual(card.subarray(card.length - 12), png.subarray(end), 'конец на месте');
  assert.equal(inflateSync(png.subarray(8 + 25 + 8, end - 4)).length, 7);
});
test('нет записи — говорим почему', () => {
  const card = seal(png, code), at = card.length - 60, spoilt = card.slice(); spoilt[at] ^= 1;
  const cases = { empty: [png], broken: [spoilt, card.subarray(0, card.length - 40), png.subarray(0, 30)], photo: [[255, 216, 255, 224, 0, 16], cat(Buffer.from('RIFF'), [1, 0, 0, 0], Buffer.from('WEBPVP8 ')), cat([0, 0, 0, 24], Buffer.from('ftypheic0000'))], alien: [[], Buffer.from('просто текст'), HEAD.slice(0, 5)] };
  for (const [why, list] of Object.entries(cases)) for (const u of list) { assert.deepEqual(unseal(Uint8Array.from(u)), { why }); assert.ok(TEXT.move[why].length > 20, `на «${why}» есть ответ`); }
  assert.throws(() => seal(Uint8Array.from([1, 2, 3]), code)); assert.equal(unseal(Uint8Array.from(Buffer.from('Вот код: ' + code))).code.includes(code), true, 'текстовый файл с кодом тоже годится');
});
