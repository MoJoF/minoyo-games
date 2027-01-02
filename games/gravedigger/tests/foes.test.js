import assert from 'node:assert/strict';
import test from 'node:test';
import { fight } from '../js/battle.macro.js';
import { createGame } from '../js/game.js';

const frame = (s, c = {}) => fight(s, { 0: c }, 1 / 60);
function wait(s, n, command) {
  while (n--) s = frame(s, command);
  return s;
}

// Контрольная площадка. Дистанция задаётся между ногами противников.
function duel(type, gap = 95) {
  const s = createGame([0]);
  Object.assign(s.players[0], { x: 255, y: 440 });
  s.enemies = [{
    type, id: 0, boss: type === 'boss', x: 255 + gap, y: 440, hp: 100, maxHp: 100,
    sequence: 0, action: 'idle', angle: Math.PI, t: 0, duration: 0, hurt: 0,
    range: 0, arc: 0, kind: 'slam',
  }];
  return s;
}

test('Щитоносец сбивает с ног после блока. Тяжёлый удар ломает защиту до толчка', () => {
  const s = frame(duel('shield'));
  assert.equal(s.enemies[0].action, 'guard');
  const bash = wait(s, 34);
  assert.equal(bash.enemies[0].kind, 'bash');
  assert.equal(bash.enemies[0].action, 'windup');
  const hit = wait(bash, 33);
  assert.equal(hit.players[0].action, 'stagger');
  assert.equal(hit.players[0].duration, 0.48);
  assert.equal(hit.players[0].hp, 72);
  const heavy = wait(frame(s, { heavy: true }), 26);
  assert.equal(heavy.enemies[0].action, 'stagger');
  assert.equal(heavy.enemies[0].hp, 48);
  assert.equal(wait(heavy, 40).players[0].hp, 100);
});

test('Копейщик, ветеран и охотник начинают бой по-разному в одной комнате', () => {
  for (const [type, action] of [['spear', 'windup'], ['sentinel', 'guard'], ['reaper', 'rollPrep']]) {
    const s = duel(type);
    s.room = 4;
    assert.equal(frame(s).enemies[0].action, action);
  }
  const s = duel('sentinel');
  s.enemies[0].sequence = 2;
  assert.equal(frame(s).enemies[0].action, 'rollPrep');
});

test('Серп достаёт цель сбоку, копьё проходит мимо', () => {
  for (const type of ['reaper', 'spear']) {
    const s = duel(type);
    s.enemies[0].sequence = 1;
    const windup = frame(s);
    assert.equal(windup.enemies[0].action, 'windup');
    Object.assign(windup.players[0], { x: 350, y: 540 });
    assert.equal(wait(windup, 45).players[0].hp, type === 'reaper' ? 68 : 100);
  }
});

test('Метатель фиксирует точку при прицеливании. Проверка радиуса только при приземлении', () => {
  assert.equal(frame(duel('thrower', 511)).enemies[0].action, 'walk');
  const s = frame(duel('thrower', 510));
  const e = s.enemies[0];
  assert.equal(e.action, 'aim');
  assert.deepEqual([e.kind, e.aimX, e.aimY, e.range], ['lob', 255, 440, 84]);
  const flying = wait(s, 41);
  assert.equal(flying.enemies[0].action, 'throw');
  const last = wait(flying, 28);
  assert.equal(last.players[0].hp, 100);
  const hit = frame(last);
  assert.equal(hit.players[0].hp, 70);
  assert.equal(hit.enemies[0].action, 'strike');
  assert.deepEqual(frame(JSON.parse(JSON.stringify(last))), hit);
  const escape = wait(s, 70, { mx: 1 });
  assert.equal(escape.enemies[0].aimX, 255);
  assert.equal(escape.players[0].hp, 100);
  last.players[0].x = 339;
  assert.equal(frame(last).players[0].hp, 70);
  last.players[0].x++;
  assert.equal(frame(last).players[0].hp, 100);
});

test('Бросок можно отбить издалека или избежать перекатом. В упор у метателя нож', () => {
  const s = wait(duel('thrower', 350), 70);
  const parry = frame(s, { guard: true });
  assert.equal(parry.enemies[0].action, 'stagger');
  assert.equal(parry.players[0].hp, 100);
  assert.equal(frame(s, { roll: true }).players[0].hp, 100);
  const block = wait(duel('thrower', 350), 71, { guard: true });
  assert.equal(block.players[0].stamina, 70);
  assert.equal(block.players[0].hp, 100);
  const knife = frame(duel('thrower'));
  assert.equal(knife.enemies[0].kind, 'knife');
  assert.equal(knife.enemies[0].action, 'windup');
  assert.equal(wait(knife, 35).players[0].hp, 76);
});

test('Молот накрывает круг один раз. Уход из радиуса и своевременный блок спасают', () => {
  const s = frame(duel('bellman'));
  assert.equal(s.enemies[0].arc, 2 * Math.PI);
  assert.equal(s.enemies[0].duration, 1.12);
  const p = s.players[0];
  s.players.push({ ...p, id: 1, x: 532 }, { ...p, id: 2, x: 533 });
  const ready = wait(s, 67);
  assert.deepEqual(wait(ready, 11).players.map(a => a.hp), [46, 46, 100]);
  assert.deepEqual(frame(ready, { guard: true }).players.map(a => a.hp), [100, 100, 100]);
});

test('Свечник караулит свой пролёт, Ключник оставляет длинное окно после замаха', () => {
  const s = duel('votive', 450);
  s.enemies[0].passage = true;
  assert.equal(wait(s, 90).enemies[0].action, 'idle');
  s.players[0].x += 280;
  const flame = frame(s);
  assert.equal(flame.enemies[0].kind, 'flame');
  assert.equal(wait(flame, 55).players[0].hp, 70);
  assert.equal(wait(flame, 55, {my: -1}).players[0].hp, 100);
  const axe = wait(duel('warden'), 70);
  assert.equal(axe.players[0].hp, 51);
  assert.equal(axe.enemies[0].action, 'recover');
  assert.ok(axe.enemies[0].t > .8);
});

test('Плакальщица бьёт дважды. Парирование первого удара прерывает серию', () => {
  const s = wait(duel('mourner'), 39);
  const hit = frame(s);
  assert.equal(hit.enemies[0].kind, 'rip');
  assert.equal(hit.players[0].hp, 75);
  const reply = wait(hit, 47);
  assert.equal(reply.enemies[0].kind, 'return');
  assert.equal(reply.players[0].hp, 41);
  const parried = frame(s, {guard:true});
  assert.equal(wait(parried, 47).enemies[0].action, 'stagger');
  assert.equal(wait(parried, 77).enemies[0].kind, 'rip');
});
