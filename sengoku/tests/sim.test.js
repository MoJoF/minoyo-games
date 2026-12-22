// node --test sengoku/tests/ — проверка логики боя без браузера
import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, step, isPlayer, IAI, FOE, STEP } from '../js/sim.js';
import { HALF } from '../js/level.js';

const idle = { mx: 0, mz: 0, aim: null, run: false, block: false, atk: false, dodge: false, skill: false, ult: false };
const hero = (w) => w.ents.find(isPlayer), foe = (w) => w.ents.find((e) => !isPlayer(e));
/** Мир с одним мечником прямо перед героиней. */
function duel() {
  const w = newWorld(3);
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
  assert.ok(f.hp < 500); assert.ok(h.z > 6.5); assert.ok(h.cd > 0 && h.cd < IAI.cd);
  const hp = f.hp; tap(w, 'skill'); run(w, 0.7); assert.equal(f.hp, hp);
  tap(w, 'ult'); assert.notEqual(h.st, 'ult'); h.ult = 100; tap(w, 'ult'); assert.equal(h.st, 'ult'); assert.equal(h.ult, 0);
});
test('бот играет 3 минуты: мир цел и повторяется при том же зерне', () => {
  const play = (n) => {
    const w = newWorld(11, n);
    for (let i = 0; i < 60 * 180; i++) {
      const inp = w.ents.filter(isPlayer).map((h) => {
        const f = w.ents.filter((e) => !isPlayer(e) && e.hp > 0).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0];
        if (!f) return idle;
        const dx = f.x - h.x, dz = f.z - h.z, d = Math.hypot(dx, dz);
        return { ...idle, mx: d > 1.6 ? dx / d : 0, mz: d > 1.6 ? dz / d : 0, aim: Math.atan2(dx, dz), run: true, atk: d < 2.3 && i % 9 === 0, dodge: f.st === 'wind' && f.t > 0.5 && i % 4 === 0, skill: d < 4 && i % 50 === 0, ult: true };
      });
      step(w, inp); w.events.length = 0;
      for (const e of w.ents) { assert.ok([e.x, e.z, e.f, e.vx, e.vz, e.hp].every(Number.isFinite), JSON.stringify(e)); assert.ok(Math.abs(e.x) <= HALF && Math.abs(e.z) <= HALF); }
    }
    return w;
  };
  const a = play(1), b = play(1), c = play(2);
  assert.ok(a.wave >= 3, `волна ${a.wave}`); assert.deepEqual([a.wave, a.kills, JSON.stringify(a.ents)], [b.wave, b.kills, JSON.stringify(b.ents)]);
  assert.ok(c.wave >= 3); console.log('волны бота:', a.wave, c.wave);
});
