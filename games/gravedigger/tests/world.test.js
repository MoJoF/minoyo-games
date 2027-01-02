import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame, step, syncParty } from '../js/game.js';
import { distance, nearest } from '../js/geometry.js';
import { CACHE, constrain } from '../js/world.js';

const tick = (s, c = {}) => step(s, { 0: c }, 1 / 60);
function repeat(s, c, n) {
  for (let i = 0; i < n; i++) s = tick(s, c);
  return s;
}
function at(s, to) {
  const { x, y } = s.exits.find(g => g.to === to);
  return { ...s, players: [{ ...s.players[0], x, y }, ...s.players.slice(1)] };
}
const through = (s, to) => tick(at(s, to), { use: true });

test('Поворот к алтарю, тяжёлый удар с Гулом, общая третья фляга', () => {
  const hallway = through(createGame([0, 1], { bell: true }), 6);
  const fork = repeat(hallway, { mx: 1 }, 245);
  const altar = repeat(fork, { my: -1 }, 95);
  assert.ok(distance(altar.players[0], CACHE) < 30);
  assert.ok(repeat(altar, { mx: 1 }, 45).players[0].x <= 1130);
  assert.equal(repeat(tick(altar, { attack: true }), {}, 50).cache, false);
  assert.equal(repeat(tick({ ...altar, bell: false }, { heavy: true }), {}, 50).cache, false);
  const before = repeat(tick(altar, { heavy: true }), {}, 25);
  assert.equal(before.cache, false);
  const after = tick(before);
  assert.equal(after.cache, true);
  assert.deepEqual(after.players.map(p => p.flasks), [3, 3]);
  assert.equal(syncParty(after, [0, 1, 2]).players[2].flasks, 3);
  assert.equal(createGame([0], after).players[0].flasks, 3);
  assert.equal(repeat(after, { heavy: true }, 120).players[0].flasks, 3);
});

test('Нет прохода без дара. Сначала спасаем павшего у двери', () => {
  const start = createGame([0, 1]);
  assert.equal(through(start, 7).room, 0);
  assert.equal(repeat(at(start, 5), { roll: true }, 36).room, 0);
  const unlocked = createGame([0], { veil: true });
  assert.equal(through(unlocked, 5).room, 0);
  assert.equal(repeat(at(unlocked, 5), { roll: true }, 16).room, 5);
  const door = at(start, 6);
  Object.assign(door.players[1], { x: 1040, y: 300, hp: 0 });
  const next = tick(door, { use: true });
  assert.equal(next.room, 0);
  assert.equal(next.players[0].action, 'revive');
});

test('Обратные проходы не возрождают поверженных до новой попытки', () => {
  const crypt = through(through(createGame([0]), 6), 1);
  assert.equal(through(crypt, 6).room, 1);
  const forward = through(tick({ ...crypt, enemies: [] }), 7);
  assert.equal(forward.veil, true);
  assert.equal(through(forward, 4).room, 7);
  assert.equal(repeat(at(forward, 4), { heavy: true }, 60).seal, false);
  assert.equal(through(forward, 1).enemies.length, 0);
  const afterDeath = createGame([0], forward);
  assert.equal(afterDeath.veil, true);
  assert.equal(through(through(afterDeath, 6), 1).enemies.length, 2);
  assert.equal(through(forward, 0).lift, true);
});

test('Площадки у лестниц, ширина моста и сужение костницы', () => {
  const stairs = through(createGame([0], { lift: true }), 7);
  const door = at(stairs, 0);
  assert.equal(repeat(door, { my: 1 }, 40).players[0].x, 155);
  assert.equal(repeat(door, { my: -1 }, 40).players[0].x, 155);
  assert.equal(constrain(4, { x: 300, y: 600 }).y, 475);
  assert.equal(constrain(1, { x: 200, y: 240 }).x, 460);
});

// Прохождение обычными командами. На лестнице отряд сначала выходит
// на пролёт, в галерее идёт вдоль ковра. Точный блок открывает окно атаки.
function walk(p, goal) {
  const length = Math.max(1, distance(p, goal));
  return { mx: (goal.x - p.x) / length, my: (goal.y - p.y) / length };
}
function bot(s, p, to) {
  if (!p.hp) return {};
  const enemy = nearest(p, s.enemies);
  if (s.room === 6 && p.x < 1180 && to === 1) return { mx: 1 };
  if (!enemy) {
    const gate = s.exits.find(e => e.to === to);
    if (distance(p, gate) < 75) return { [gate.need]: true };
    if (s.room === 6) return { mx: Math.sign(gate.x - p.x) };
    if (s.room === 7 && to === 0 && p.y > 455) return { my: -1 };
    if (s.room === 7 && to === 4) return p.x < 455 ? { mx: 1 } : { my: -1 };
    return walk(p, gate);
  }
  if (s.enemies.some(e => ['windup', 'throw'].includes(e.action) && e.t < .11
    && distance(p, e) <= (e.action === 'throw' ? 540 : e.range))) return { guard: true };
  if (enemy.boss && distance(p, enemy) < 126) {
    return { heavy: enemy.action === 'stagger' && enemy.t > .5 && p.stamina > 47 };
  }
  if ((enemy.action === 'stagger' || enemy.action === 'guard' || (enemy.action === 'recover' && enemy.t >= .40))
    && distance(p, enemy) < 140) return { heavy: true };
  if (distance(p, enemy) > 98) return walk(p, enemy);
  return { heal: p.hp < 50 && p.flasks > 0 && enemy.action === 'recover' && enemy.t > .42 };
}
for (const n of [1, 4]) {
  test('Весь район без телепортации, игроков ' + n, () => {
    let s = createGame(Array.from({ length: n }, (_, i) => i));
    for (const to of [6, 1, 7, 0, 5, 0, 7, 4, 2, 0, 2, 3, -1]) {
      for (let i = 0; i < 2700 && s.phase === 'play' && s.room !== to; i++) {
        const actions = Object.fromEntries(s.players.map(p => [p.id, bot(s, p, to)]));
        s = step(s, actions, 1 / 60);
      }
      if (to !== -1) assert.equal(s.room, to);
    }
    assert.equal(s.phase, 'won');
    assert.equal(s.visited, 255);
    assert.ok(s.lift && s.veil && s.bell && s.seal && s.shortcut);
  });
}
