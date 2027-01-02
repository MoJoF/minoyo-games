import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInput, dead, brandOf } from '../js/input.js';

/** Стандартный виртуальный геймпад. @param {number} index Номер. @param {number[]} held Кнопки. @returns {object} Снимок. */
function pad(index, held = []) {
  return { index, id: 'Xbox', connected: true, mapping: 'standard', axes: [0, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: held.includes(i) })) };
}

/** Изолированный браузер теста. @param {object[]} pads Сменные геймпады. @returns {object} Ввод и источник событий. */
function setup(pads) {
  const events = new EventTarget(), canvas = new EventTarget();
  globalThis.addEventListener = events.addEventListener.bind(events);
  globalThis.document = events;
  globalThis.matchMedia = () => ({ matches: false });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads } });
  const inp = createInput(canvas);
  inp.poll();
  inp.resetSlots();
  const key = (type, code) => events.dispatchEvent(Object.assign(new Event(type), { code }));
  return { inp, key };
}

test('бренд подсказок, дрейф и диагональ', () => {
  assert.equal(brandOf('Wireless Controller 054c'), 'ps');
  assert.equal(brandOf('Xbox Wireless Controller'), 'xbox');
  assert.deepEqual(dead(0.1, 0), [0, 0]);
  assert.ok(Math.hypot(...dead(1, 1)) <= 1);
});

test('четыре геймпада, независимые действия и переподключение на другой индекс', () => {
  const pads = [pad(0), pad(1), pad(2), pad(3)];
  const { inp } = setup(pads);
  pads.splice(0, 4, pad(0, [5]), pad(1, [7]), pad(2, [1]), pad(3, [4]));
  inp.poll();
  inp.poll();
  const actions = ['attack', 'heavy', 'roll', 'guard'];
  const first = inp.commands(4);
  first.forEach((c, i) => assert.deepEqual(actions.filter(k => c[k]), [actions[i]]));
  const next = inp.commands(4);
  assert.equal(next[0].attack, false);
  assert.equal(next[3].guard, true);
  pads[1] = null;
  inp.poll();
  assert.equal(inp.pads, 3);
  assert.equal(inp.commands(4)[3].guard, true);
  pads.push(pad(5, [2]));
  inp.poll();
  assert.equal(inp.commands(4)[1].heal, true);
});

test('клавиатура отдельно, одновременные клавиши и удержание', () => {
  const pads = [pad(0)];
  const { inp, key } = setup(pads);
  key('keydown', 'KeyD');
  key('keydown', 'ArrowRight');
  key('keyup', 'KeyD');
  key('keydown', 'KeyL');
  pads[0] = pad(0, [0, 14]);
  inp.poll();
  const [a, b] = inp.commands(2);
  assert.deepEqual([a.mx, b.mx, a.guard, b.use, b.guard], [1, -1, true, true, false]);
  assert.equal(inp.commands(2)[0].guard, true);
  inp.clear();
  assert.equal(inp.commands(2)[0].guard, false);
});

test('один игрок подключает геймпад уже во время игры', () => {
  const pads = [];
  const { inp } = setup(pads);
  inp.commands(1);
  pads.push(pad(0, [5, 9]));
  inp.poll();
  assert.deepEqual(inp.take(), [{ k: 'menu' }]);
  assert.equal(inp.commands(1)[0].attack, true);
});
