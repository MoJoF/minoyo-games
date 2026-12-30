// Умная камера: углы мест, обход преград, взгляд вперёд, бой и ходьба, пока камера поворачивает
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, SIDES, ahead, battle, createDodge, heading, lookOf } from '../js/camera.js';
import { PLACES } from '../js/places.js';
import { newWorld, step } from '../js/sim.js';

test('углы есть только у настоящих мест, уголки лежат внутри, и рывков между ними нет', () => {
  for (const id in LOOKS) {
    const P = PLACES[id]; assert.ok(P, id); for (const [x, z, r] of LOOKS[id].spots || []) assert.ok(Math.abs(x) <= P.half[0] && Math.abs(z) <= P.half[1] && r > 3, `${id}: ${x}, ${z}`);
    for (let x = -P.half[0]; x < P.half[0]; x += 2) for (let z = -P.half[1]; z < P.half[1]; z += 0.25) { const a = lookOf(id, x, z), b = lookOf(id, x, z + 0.25); assert.ok(Math.abs(a.yaw - b.yaw) < 0.12, `${id}: рывок у ${x}, ${z}`); assert.ok(Math.abs(a.yaw) <= 1.3 && a.more >= -6 && a.more <= 8); }
  }
  assert.deepEqual(lookOf('нет такого', 0, 0), { yaw: 0, more: 0 });
});
test('у каждого места под открытым небом свой угол: новое место без него не останется', () => {
  for (const id in PLACES) if (id !== 'rooms') assert.ok(LOOKS[id], `${id}: добавь угол в LOOKS`);   // rooms — дом: крыша снимается сама
});
test('дом закрыл героиню — камера обходит его, а без толку не дёргается', () => {
  const D = createDodge(), turn = (shut, n = 3) => { for (let i = 0; i < SIDES.length * n; i++) D.look(shut); return D.side; };
  assert.equal(turn(() => 0), 0); assert.equal(turn((s) => (s < 0.2 ? 2 : 0)), 0.3, 'к ближайшему свободному углу'); assert.equal(turn((s) => (s < 0.2 ? 2 : 0)), 0.3); assert.equal(turn(() => 0), 0, 'дорога чистая — обратно'); assert.equal(turn(() => 3), 0, 'закрыто отовсюду — стоим');
  let n = 0, was = D.side; for (let i = 0; i < 700; i++) { D.look((s) => (Math.floor(i / 7) % 2 ? (s === 0 ? 1 : 0) : 0)); if (D.side !== was) { n++; was = D.side; } } assert.ok(n <= 1, `мелькнувший столб: повернулась ${n} раз`);
});
test('в пути видно, что впереди, а вниз по экрану — дальше', () => {
  assert.deepEqual(ahead(0, 0, 0), [0, 0]); const up = ahead(0, -7, 0), down = ahead(0, 7, 0); assert.ok(up[1] < -1 && down[1] > 3); assert.ok(Math.abs(ahead(7, 0, Math.PI / 2)[0]) > 3, 'считается от камеры');
});
test('в бою камера отходит, чтобы были видны те, кто рядом, а дальних не ловит', () => {
  assert.deepEqual(battle([], { x: 0, z: 0 }), { x: 0, z: 0, more: 0 }); assert.equal(battle([{ x: 30, z: 0 }], { x: 0, z: 0 }).more, 0); const b = battle([{ x: 10, z: 0 }, { x: 10, z: 4 }], { x: 0, z: 0 }); assert.ok(b.x > 1 && b.more > 2 && b.more <= 5);
});
test('держишь направление — камера повернулась, а героиня идёт прямо', () => {
  const S = {}; assert.equal(heading(S, 0, 1, 0), 0); assert.equal(heading(S, 0, 1, 0.5), 0); assert.equal(heading(S, 1, 0, 0.5), 0.5, 'повели иначе — уже от новой камеры'); heading(S, 0, 0, 0.5); assert.equal(heading(S, 1, 0, 0.2), 0.2, 'отпустили и нажали снова');
  heading(S, 0, 0, 0); heading(S, 0, 1, 0); assert.ok(Math.abs(heading(S, 0, 1, 1.5) - 0.8) < 1e-9, 'слишком далеко — догоняет');
});
test('без мыши: стоя на месте, героиня бьёт и того, кто за спиной, а блок сам поворачивается к замаху', () => {
  const w = newWorld(3, ['yaomi']), none = { mx: 0, mz: 0, aim: null }, h = w.ents.find((e) => e.player === 0); let foe = null; for (let i = 0; i < 1200 && !foe; i++) { step(w, [{ ...none, next: true }]); foe = w.ents.find((e) => e.player === undefined && e.hp > 0); } assert.ok(foe);
  w.ents = [h, foe]; const put = () => { Object.assign(h, { x: 0, z: 0, px: 0, pz: 0, vx: 0, vz: 0, f: 0, st: 'idle', t: 0, buf: null }); Object.assign(foe, { x: 0, z: -2, px: 0, pz: -2, vx: 0, vz: 0, st: 'idle', t: 0, wait: 9 }); }, turned = () => Math.abs(Math.cos(h.f) + 1) < 0.2;
  for (const z of [-1.5, -2, -2.5]) { put(); foe.z = foe.pz = z; step(w, [{ ...none, atk: true }]); assert.equal(h.st, 'attack'); assert.ok(turned(), `удар назад, ${-z} м`); } put(); step(w, [{ ...none, mz: 1, atk: true }]); assert.ok(!turned(), 'ведёт вперёд — туда и бьёт');
  put(); foe.st = 'wind'; for (let i = 0; i < 14; i++) { foe.st = 'wind'; foe.t = 0; step(w, [{ ...none, block: true }]); } assert.ok(turned(), `блок повернулся: ${h.f}`);
});
