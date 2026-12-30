import test from 'node:test';
import assert from 'node:assert/strict';
import { createEventBus } from '../js/core/event-bus.js';
import { advance, MOST, STEP } from '../js/core/clock.js';

test('шина: отписка работает, ошибка одного не мешает другим', () => {
  const seen = [], errors = [], bus = createEventBus((e, event) => errors.push([event, e.message]));
  const off = bus.on('trails:found', ({ id }) => seen.push(id)); bus.on('trails:found', () => { throw new Error('сломан'); }); bus.on('trails:found', () => seen.push('ещё'));
  bus.emit('trails:found', { id: 'luna' }); off(); off(); bus.emit('trails:found', { id: 'mars' }); bus.emit('никому');
  assert.deepEqual(seen, ['luna', 'ещё', 'ещё']); assert.deepEqual(errors, [['trails:found', 'сломан'], ['trails:found', 'сломан']]);
});
test('шина: можно отписаться и подписаться прямо во время события', () => {
  const bus = createEventBus(), seen = []; const off = bus.on('a:b', () => { off(); bus.on('a:b', () => seen.push(2)); seen.push(1); }); bus.emit('a:b'); bus.emit('a:b'); assert.deepEqual(seen, [1, 2]);
});
test('время: за секунду выходит 60 шагов при любой частоте экрана', () => {
  for (const hz of [30, 60, 90, 144]) { let rest = 0, steps = 0; for (let i = 0; i < hz; i++) { const a = advance(rest, 1 / hz); rest = a.rest; steps += a.steps; assert.ok(a.blend >= 0 && a.blend <= 1); } assert.ok(Math.abs(steps - 60) <= 1, `${hz}: ${steps}`); }
});
test('время: после долгой паузы не догоняем, странное время не ломает', () => {
  assert.deepEqual(advance(0, 60), { steps: MOST, rest: 0, blend: 0 }); assert.equal(advance(0, NaN).steps, 0); assert.equal(advance(0, -5).steps, 0); assert.equal(advance(STEP / 2, 0).steps, 0);
});
