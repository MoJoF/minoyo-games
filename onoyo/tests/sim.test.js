// node --test onoyo/tests/ — проверка логики боя без браузера
import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, step, isPlayer, FOE, STEP, ULTS } from '../js/sim.js';
import { HEROES, HERO_IDS } from '../js/heroes.js';
import { botInput } from '../js/bot.js';
import { HALF } from '../js/level.js';

const idle = { mx: 0, mz: 0, aim: null, run: false, block: false, atk: false, dodge: false, skill: false, ult: false };
const hero = (w) => w.ents.find(isPlayer), foe = (w) => w.ents.find((e) => !isPlayer(e));
/** Мир с одним мечником прямо перед героиней. */
function duel(kind = 'yaomi') {
  const w = newWorld(3, [kind]);
  while (!foe(w)) step(w, [idle]);
  const h = hero(w), f = foe(w);
  h.x = 0; h.z = 4; h.f = 0; f.x = 0; f.z = 5.6; f.f = Math.PI; f.st = 'idle'; f.wait = 99; f.t = 0;
  w.events.length = 0;
  return { w, h, f };
}
const run = (w, sec, inp = idle) => { const ev = []; for (let t = 0; t < sec; t += STEP) { step(w, [inp]); ev.push(...w.events); w.events.length = 0; } return ev; };
const tap = (w, what) => step(w, [{ ...idle, [what]: true }]);

test('удар ранит один раз и только перед собой', () => {
  const { w, h, f } = duel(), hp = f.hp;
  tap(w, 'atk'); assert.equal(run(w, 0.4).filter((e) => e.type === 'hit').length, 1);
  assert.ok(f.hp < hp);
  const b = duel(); b.f.z = 2.4; b.h.f = 0;
  step(b.w, [{ ...idle, atk: true, aim: 0 }]); assert.equal(run(b.w, 0.4).filter((e) => e.type === 'hit').length, 0);
});
test('серия из трёх ударов', () => {
  const { w, h, f } = duel(); f.hp = f.maxHp = 1e6; const seen = new Set();
  for (let i = 0; i < 90; i++) { step(w, [{ ...idle, atk: true }]); if (h.st === 'attack') seen.add(h.combo); }
  assert.deepEqual([...seen], [0, 1, 2]);
});
function foeStrikes(f) { f.st = 'wind'; f.t = 0; f.chain = 0; }
test('без защиты удар мечника ранит, вовремя поставленный блок парирует', () => {
  const a = duel(); foeStrikes(a.f); run(a.w, FOE.wind + 0.3); assert.ok(a.h.hp < 100);
  const b = duel(); foeStrikes(b.f); run(b.w, FOE.wind - 0.05);
  const ev = run(b.w, 0.3, { ...idle, block: true, aim: 0 });
  assert.ok(ev.some((e) => e.type === 'parry')); assert.equal(b.h.hp, 100); assert.equal(b.f.st, 'stagger');
});
test('ранний блок пропускает малую часть урона, уворот — ничего', () => {
  const a = duel(); foeStrikes(a.f); const ev = run(a.w, FOE.wind + 0.3, { ...idle, block: true, aim: 0 });
  assert.ok(ev.some((e) => e.type === 'block')); assert.equal(a.h.hp, 97);
  const b = duel(); foeStrikes(b.f); run(b.w, FOE.wind - 0.03); tap(b.w, 'dodge'); run(b.w, 0.3); assert.equal(b.h.hp, 100);
});
test('иайдо проходит сквозь врага и перезаряжается; ульта требует полной шкалы', () => {
  const { w, h, f } = duel(); f.hp = f.maxHp = 500; tap(w, 'skill'); run(w, 0.7);
  assert.ok(f.hp < 500); assert.ok(h.z > 6.5); assert.ok(h.cd > 0 && h.cd < HEROES.yaomi.skillCd);
  const hp = f.hp; tap(w, 'skill'); run(w, 0.7); assert.equal(f.hp, hp);
  tap(w, 'ult'); assert.notEqual(h.st, 'ult'); h.ult = 100; tap(w, 'ult'); assert.equal(h.st, 'ult'); assert.equal(h.ult, 0);
});
test('Луна: болт летит через двор, взрыв ранит рядом стоящих', () => {
  const { w, h, f } = duel('luna'); f.hp = f.maxHp = 500; f.z = 12; f.st = 'hurt'; f.t = -9;
  tap(w, 'atk'); let ev = run(w, 0.5); assert.equal(ev.filter((e) => e.type === 'hit').length, 1);
  tap(w, 'skill'); ev = run(w, 0.7); assert.ok(ev.some((e) => e.type === 'boom')); assert.ok(h.z < 3.5, 'отскок');
});
test('Аврора: копьё достаёт дальше катаны, прыжок накрывает площадь', () => {
  for (const [kind, n] of [['yaomi', 0], ['aurora', 1]]) {
    const { w, h, f } = duel(kind); f.z = h.z + 3.5; f.st = 'hurt'; f.t = -9; h.f = 0;
    HEROES[kind].combo[0].lunge = 0; step(w, [{ ...idle, atk: true, aim: 0 }]);
    assert.equal(run(w, 0.4).filter((e) => e.type === 'hit').length, n, kind);
  }
  const { w, h, f } = duel('aurora'); f.hp = f.maxHp = 900; f.z = 9.5; f.st = 'hurt'; f.t = -9;
  tap(w, 'skill'); const ev = run(w, 0.8); assert.ok(ev.some((e) => e.type === 'slam')); assert.ok(f.hp < 900 && h.z > 7);
});
test('Рэя: крюк притягивает и открывает врага, добивание сильнее', () => {
  const { w, h, f } = duel('reya'); f.hp = f.maxHp = 900; f.z = 11; f.st = 'hurt'; f.t = -9;
  tap(w, 'skill'); run(w, 0.62); assert.equal(f.st, 'stagger'); assert.ok(f.z - h.z < 2.6);
  const hp = f.hp; run(w, 0.3); tap(w, 'atk'); const ev = run(w, 0.25);
  assert.ok(ev.some((e) => e.type === 'execute')); assert.ok(hp - f.hp >= 26, `добивание ${hp - f.hp}`);
});
test('ульта останавливает время, в нужный миг ранит всех врагов во дворе и саму героиню не выдаёт', () => {
  for (const kind of HERO_IDS) {
    const { w, h, f } = duel(kind), U = ULTS[kind]; f.hp = f.maxHp = 900; f.x = -12; f.z = -12; f.st = 'wind'; f.t = 0.1; w.shots.push({ id: 999, owner: h.id, kind: 'bolt', x: 0, z: 6, px: 0, pz: 6, f: 0, vx: 0, vz: 1, dmg: 1, push: 0, life: 9, hit: [] });
    h.ult = 100; tap(w, 'ult'); const hp = h.hp, z = w.shots[0].z, ft = f.t;
    let ev = run(w, U.hit - 0.1); assert.equal(ev.filter((e) => e.type === 'hit').length, 0, kind); assert.equal(f.t, ft, kind + ': враг замер'); assert.equal(w.shots[0].z, z, kind + ': снаряд замер');
    ev = run(w, 0.2); assert.equal(ev.filter((e) => e.type === 'finale').length, 1, kind); assert.equal(ev.filter((e) => e.type === 'hit').length, 1, kind); assert.ok(f.hp <= 900 - U.dmg * 0.8, kind); assert.equal(f.st, 'stagger', kind);
    run(w, 1.2); assert.equal(h.st, 'idle', kind); assert.equal(h.hp, hp, kind); assert.ok(h.ult < 100, kind);
  }
});
test('каждая героиня рано или поздно возвращается к свободному управлению', () => {
  for (const kind of HERO_IDS) for (const what of ['atk', 'skill', 'ult', 'dodge']) {
    const w = newWorld(5, [kind]); w.waveT = 99; hero(w).ult = 100; tap(w, what); assert.notEqual(hero(w).st, 'idle', kind + what);
    run(w, what === 'ult' ? 5 : 2.5); assert.equal(hero(w).st, 'idle', kind + what); assert.ok(Math.abs(hero(w).z) <= HALF);
  }
});
test('бот играет за каждую и вчетвером: мир цел и повторяется при том же зерне', () => {
  const play = (heroes, sec) => {
    const w = newWorld(11, heroes);
    for (let i = 0; i < 60 * sec && !w.over; i++) {
      step(w, w.ents.filter(isPlayer).map((h) => botInput(w, h))); w.events.length = 0;
      for (const e of w.ents) { assert.ok([e.x, e.z, e.f, e.vx, e.vz, e.hp].every(Number.isFinite), JSON.stringify(e)); assert.ok(Math.abs(e.x) <= HALF && Math.abs(e.z) <= HALF); }
    }
    return w;
  };
  const waves = {};
  for (const k of HERO_IDS) { waves[k] = play([k], 180).wave; assert.ok(waves[k] >= 3, `${k}: волна ${waves[k]}`); }
  const a = play(HERO_IDS, 90), b = play(HERO_IDS, 90); waves['вчетвером за 90 с'] = a.wave;
  assert.ok(a.wave >= 4); assert.equal(JSON.stringify([a.ents, a.shots, a.zones]), JSON.stringify([b.ents, b.shots, b.zones]));
  console.log('волны бота:', JSON.stringify(waves));
});
