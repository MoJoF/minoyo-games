import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fresh, readSave } from '../js/saves.js';

test('сохранение читается обратно', () => { const s = { ...fresh(), begun: true, steps: 7, x: 0.25 }; assert.deepEqual(readSave(JSON.stringify(s)), s); });
test('чужое и испорченное отбрасывается', () => { for (const bad of ['', '{', 'null', '{"v":2}']) assert.equal(readSave(bad), null); });
test('значения остаются в пределах', () => { const s = readSave({ v: 1, x: 9, y: -1, steps: 'a', set: { sound: 99 } }); assert.deepEqual([s.x, s.y, s.steps, s.set.sound], [1, 0, 0, 10]); });
