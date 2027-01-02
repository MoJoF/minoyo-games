import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, syncParty } from '../js/game.js';

const tick = (s, cmd = {}) => step(s, { 0: cmd }, 1 / 60);
function wait(s, frames) {
  while (frames--) s = tick(s);
  return s;
}
function through(s, to) {
  const gate = s.exits.find(e => e.to === to);
  return tick({ ...s, players: [{ ...s.players[0], x: gate.x, y: gate.y }, ...s.players.slice(1)] }, { use: true });
}
function boss(ids = [0]) {
  return through(through(createGame(ids, { shortcut: true }), 2), 3);
}
function ready() {
  const s = boss();
  Object.assign(s.enemies[0], { action: 'windup', t: 1 / 60, angle: Math.PI, range: 272, arc: 1.18, y: 445 });
  Object.assign(s.players[0], { x: 610, y: 445 });
  return s;
}

test('Короткий путь закрыт до зачистки двора. Новая попытка начинается в часовне', () => {
  const s = createGame([0]);
  assert.equal(through(s, 2).room, 0);
  const crypt = through(through(s, 6), 1);
  assert.equal(through(crypt, 7).room, 1);
  const dead = wait(crypt, 700);
  assert.equal(dead.phase, 'dead');
  assert.equal(tick(dead).deaths, 1);
  const stairs = through(tick({ ...crypt, enemies: [] }), 7);
  const open = through(through(stairs, 0), 5);
  assert.equal(open.room, 0);
  const tower = through(through(createGame([0], { lift: true, seal: true }), 7), 4);
  const yard = through(tick({ ...tower, enemies: [] }), 2);
  assert.equal(yard.enemies.length, 2);
  const cleared = tick({ ...yard, enemies: [] });
  assert.ok(cleared.shortcut);
  assert.equal(through(createGame([0], cleared), 2).enemies.length, 0);
});

test('Сектор даёт один удар, якорь застревает только на плите', () => {
  const s = ready(), original = structuredClone(s);
  assert.equal(tick(s).players[0].hp, 38);
  assert.equal(wait(s, 15).enemies[0].action, 'stagger');
  assert.equal(wait({ ...s, slabs: [] }, 15).enemies[0].action, 'recover');
  assert.deepEqual(s, original);
  assert.deepEqual(tick(s), tick(JSON.parse(JSON.stringify(s))));
});

test('Край окна парирования и ранний блок, перекат и нехватка выносливости', () => {
  for (const frames of [9, 10]) {
    let s = ready();
    s.enemies[0].t = frames / 60;
    for (let i = 0; i < frames; i++) s = tick(s, { guard: true });
    assert.equal(s.enemies[0].action, frames === 9 ? 'stagger' : 'strike');
    assert.equal(s.players[0].stamina, frames === 9 ? 100 : 44);
  }
  assert.equal(tick(ready(), { roll: true }).players[0].hp, 100);
  const tired = ready();
  tired.players[0].stamina = 0;
  assert.equal(tick(tired, { roll: true }).players[0].hp, 38);
});

test('Фляга не лечит до конца питья. Союзника поднимают действием рядом', () => {
  const s = createGame([0, 2]);
  s.players[0].hp = 30;
  s.players[1].hp = 0;
  const drinking = tick(s, { heal: true });
  assert.equal(drinking.players[0].hp, 30);
  const healed = wait(drinking, 51);
  assert.equal(healed.players[0].hp, 84);
  assert.equal(healed.players[0].flasks, 1);
  healed.players[1].x = healed.players[0].x + 96;
  healed.players[1].y = healed.players[0].y;
  assert.equal(wait(tick(healed, { use: true }), 67).players[1].hp, 0);
  healed.players[1].x -= 1;
  assert.equal(wait(tick(healed, { use: true }), 67).players[1].hp, 40);
});

test('Изменение состава сохраняет долю здоровья босса и удаляет ушедших', () => {
  const s = boss([0, 1, 2, 3]);
  s.enemies[0].hp /= 2;
  const next = syncParty(s, [1, 3]);
  assert.deepEqual(next.players.map(p => p.id), [1, 3]);
  assert.equal(next.enemies[0].hp, next.enemies[0].maxHp / 2);
  assert.ok(next.enemies[0].maxHp < s.enemies[0].maxHp);
});

test('Тяжёлый удар не сбивает замах. Последний удар засчитывает победу один раз', () => {
  const s = ready();
  s.players[0].x = 720;
  s.enemies[0].t = 0.7;
  const hit = wait(tick(s, { heavy: true }), 30);
  assert.equal(hit.enemies[0].hp, 508);
  assert.equal(hit.enemies[0].action, 'windup');
  s.enemies[0].hp = 20;
  const won = wait(tick(s, { attack: true }), 60);
  assert.equal(won.phase, 'won');
  assert.equal(won.wins, 1);
});

test('Повторный перекат без цели оставляет угол пригодным для сетевого снимка', () => {
  let s = createGame([0]);
  for (let i = 0; i < 6; i++) {
    s = wait(tick(s, { roll: true }), 100);
    assert.ok(Math.abs(s.players[0].angle) <= Math.PI);
  }
});
