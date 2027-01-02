import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elapsed, newer } from '../tools/dev/clock.js';

test('переход через минуту и длительная игра', () => {
  assert.deepEqual([0, 100, 59900, 60000, 1800000].map(elapsed),
    ['00:00,0', '00:00,1', '00:59,9', '01:00,0', '30:00,0']);
});

test('после рестарта важна ревизия, позднее подтверждение и чужая комната не меняют время', () => {
  const now = { room: 'a', revision: 20, tick: 9 };
  assert.equal(newer('a', null, now), true);
  assert.equal(newer('a', now, now), false);
  assert.equal(newer('a', now, { room: 'a', revision: 21, tick: 0 }), true);
  assert.equal(newer('a', now, { room: 'a', revision: 19, tick: 22 }), false);
  assert.equal(newer('a', now, { room: 'b', revision: 30, tick: 19 }), false);
});
