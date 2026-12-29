import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JUMP, body, landing, stepBody } from '../js/body.js';
import { newRun, step } from '../js/game.js';
import { ROW, W, row } from '../js/level.js';
import { assign, padState } from '../js/input.js';
import { fresh, readSave } from '../js/saves.js';
import { waterSpeed } from '../js/water.js';

const DT = 1 / 120, still = { x: 0, jump: false };
const solo = { own: [0], shared: false, water: true }, duo = { own: [0, 1], shared: true, water: true };

test('одно зерно даёт одну башню', () => assert.deepEqual(row(5, 40), row(5, 40)));
test('полки не выходят за стены, до соседней главной хватает прыжка', () => {
  for (let seed = 1; seed <= 300; seed++) {
    for (let i = 2; i < 300; i++) {
      const a = row(seed, i - 1).plates[0], b = row(seed, i).plates[0];
      for (const p of row(seed, i).plates) assert.ok(p.x >= 0 && p.x + p.w <= W, `за стеной: ${seed} ${i}`);
      assert.ok(Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w) <= 62, `далеко: ${seed} ${i}`);
    }
  }
});
test('прыжка хватает на ряд вверх, а короткое нажатие прыгает ниже', () => {
  const top = (hold) => { let p = { ...body(100, 0), on: 'a' }, max = 0; const floor = [{ id: 'a', x: 0, w: W, y: 0, kind: 'solid' }];
    for (let t = 0; t < 120; t++) { p = stepBody(p, { x: 0, jump: t < hold }, floor, DT).p; max = Math.max(max, p.y); } return max; };
  assert.ok(top(120) > ROW + 15 && top(120) < 2 * ROW);
  assert.ok(top(3) < top(120) * 0.6);
  assert.ok(JUMP > 0);
});
test('приземление: сверху стоит, снизу проходит', () => {
  const s = [{ x: 0, w: 50, y: 10 }];
  assert.equal(landing(20, 12, 8, s), s[0]);
  assert.equal(landing(20, 8, 12, s), null);
  assert.equal(landing(80, 12, 8, s), null);
});
test('вода ждёт в начале и догоняет отставших', () => { assert.equal(waterSpeed(-70, 0, 1), 0); assert.ok(waterSpeed(0, 2000, 60) > waterSpeed(1900, 2000, 60)); });
test('одинокий утонувший заканчивает забег', () => {
  const run = newRun(3, 1); run.water = 50;
  const events = step(run, [still], DT, solo);
  assert.ok(run.over && events.some((e) => e.type === 'over'));
});
test('вдвоём утонувший становится пузырём, напарник его освобождает', () => {
  const run = newRun(3, 2); run.players[1].y = -90; run.water = -40; run.time = 0;
  step(run, [still, still], DT, duo);
  assert.ok(run.players[1].bubble && !run.over);
  let freed = false;
  for (let t = 0; t < 600 && !freed; t++) freed = step(run, [still, still], DT, duo).some((e) => e.type === 'rescue');
  assert.ok(freed && !run.players[1].bubble);
});
test('с головы напарника прыжок выше', () => {
  const run = newRun(3, 2); Object.assign(run.players[0], { x: 160, y: 22 }); Object.assign(run.players[1], { x: 160, y: 0 });
  step(run, [still, still], DT, duo); step(run, [still, still], DT, duo);
  assert.equal(run.players[0].on, 'head');
  assert.ok(step(run, [{ x: 0, jump: true }, still], DT, duo).some((e) => e.type === 'boost'));
});
test('управление: вдвоём один геймпад достаётся второму игроку', () => {
  const none = { x: 0, jump: false }, pad = { x: 1, jump: true };
  assert.deepEqual(assign([none, none], [pad], [none, none], true), [none, pad]);
  assert.deepEqual(assign([none, none], [pad], [none, none], false), [pad]);
  assert.deepEqual(padState([-1], []), { x: -1, jump: false });
});
test('сохранение: чужое отбрасывается, значения в пределах', () => {
  assert.deepEqual(readSave(JSON.stringify(fresh())), fresh());
  for (const bad of ['', '{', 'null', '{"v":2}']) assert.equal(readSave(bad), null);
  assert.equal(readSave({ v: 1, best: -5, set: { sound: 99 } }).set.sound, 10);
});
