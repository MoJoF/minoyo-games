import assert from 'node:assert/strict';
import test from 'node:test';
import { fight } from '../js/battle.macro.js';
import { createGame } from '../js/game.js';
import { distance } from '../js/geometry.js';

const frame = (s, c = {}) => fight(s, { 0: c }, 1 / 60);
function wait(s, n) {
  while (n--) s = frame(s);
  return s;
}

// Встреча в пределах взмаха без переходов, геометрии и отрисовки.
function duel(room = 4, id = 0) {
  const s = createGame([0]);
  Object.assign(s.players[0], { x: 510, y: 440 });
  s.room = room;
  s.enemies = [{
    id, boss: room === 3, x: 610, y: 440, hp: 100, maxHp: 100, sequence: 0,
    action: 'idle', angle: Math.PI, t: 0, duration: 0, hurt: 0, range: 0, arc: 0,
  }];
  return s;
}

test('Стойка ветерана отражает лёгкий меч, после 0,20 с только блокирует', () => {
  const guard = frame(duel());
  assert.equal(guard.enemies[0].action, 'guard');
  const fast = wait(frame(guard, { attack: true }), 8);
  assert.equal(fast.players[0].action, 'stagger');
  assert.equal(fast.enemies[0].hp, 100);
  for (const a of [...fast.players, ...fast.enemies]) assert.equal(a.parryFlash, 0.30);
  assert.equal(wait(fast, 17).players[0].parryFlash > 0, true);
  assert.equal(wait(fast, 18).players[0].parryFlash, 0);

  const slow = wait(frame(wait(guard, 3), { attack: true }), 8);
  assert.equal(slow.players[0].action, 'attack');
  assert.equal(slow.enemies[0].hp, 100);
  for (const a of [...slow.players, ...slow.enemies]) assert.equal(a.blockFlash, 0.16);
  assert.equal(wait(slow, 10).enemies[0].blockFlash, 0);
});

test('Тяжёлый удар, удар со спины и удар после блока достигают цели', () => {
  const guard = frame(duel());
  const heavy = wait(frame(guard, { heavy: true }), 26);
  assert.equal(heavy.enemies[0].hp, 48);
  assert.equal(heavy.enemies[0].action, 'stagger');
  assert.equal(heavy.players[0].blockFlash, 0);
  const late = wait(frame(wait(guard, 34), { attack: true }), 8);
  assert.equal(late.enemies[0].hp, 74);
  guard.players[0].x = 710;
  const flank = wait(frame(guard, { attack: true }), 8);
  assert.equal(flank.enemies[0].hp, 74);
  assert.equal(flank.enemies[0].parryFlash, 0);
});

test('Отражённый меч не задевает соседей независимо от порядка целей', () => {
  const s = frame(duel());
  const other = { ...s.enemies[0], id: 1, y: 475, action: 'recover' };
  for (const enemies of [[other, ...s.enemies], [...s.enemies, other]]) {
    const next = wait(frame({ ...s, enemies }, { attack: true }), 8);
    assert.deepEqual(next.enemies.map(e => e.hp), [100, 100]);
    assert.equal(next.enemies.find(e => e.id === 1).parryFlash, 0);
  }
});

test('Лесной копейщик готовит перекат, уходит вбок и делает паузу перед выпадом', () => {
  const prep = frame(duel(5));
  assert.equal(prep.enemies[0].action, 'rollPrep');
  assert.equal(wait(frame(prep, { attack: true }), 8).enemies[0].hp, 74);
  const roll = wait(prep, 17);
  assert.equal(roll.enemies[0].action, 'roll');
  assert.equal(roll.enemies[0].duration, 0.42);
  const evaded = wait(frame(roll, { attack: true }), 8);
  assert.ok(distance(evaded.players[0], evaded.enemies[0]) < 125);
  assert.equal(evaded.enemies[0].hp, 100);
  const recover = wait(roll, 26);
  assert.equal(recover.enemies[0].action, 'recover');
  assert.ok(distance(recover.enemies[0], prep.enemies[0]) > 100);
  assert.equal(wait(recover, 60).enemies[0].action, 'windup');
});

test('Простые копейщики и Могильщик атакуют сразу. Вспышки только при контакте', () => {
  for (const [room, id] of [[1, 0], [4, 1], [5, 1], [3, 0]]) {
    const s = frame(duel(room, id));
    const e = s.enemies[0];
    assert.equal(e.action, 'windup');
    e.t = 1 / 60;
    const parry = frame(s, { guard: true });
    assert.equal(parry.enemies[0].action, 'stagger');
    assert.equal(parry.players[0].parryFlash, 0.30);
    assert.equal(parry.enemies[0].parryFlash, 0.30);
    assert.equal(parry.players[0].hp, 100);
    const roll = frame(s, { roll: true });
    assert.equal(roll.enemies[0].parryFlash, 0);
    assert.equal(roll.players[0].blockFlash, 0);
    s.players[0].action = 'guard';
    const block = frame(s, { guard: true });
    assert.equal(block.players[0].blockFlash, 0.16);
    assert.equal(block.enemies[0].blockFlash, 0.16);
    assert.equal(block.enemies[0].parryFlash, 0);
    s.players[0].stamina = 0;
    const broken = frame(s, { guard: true });
    assert.equal(broken.enemies[0].blockFlash, 0);
    assert.ok(broken.players[0].hp < 100);
  }
});
