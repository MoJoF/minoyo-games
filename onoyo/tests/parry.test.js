// Парирование: любой удар любого босса можно отбить, и приём срывается. Запуск из папки onoyo: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, step, STEP, isPlayer, set, zone } from '../js/sim.js';
import { spawnFoe, FOES, ACTS, BOOK } from '../js/foes.js';

const none = { mx: 0, mz: 0, aim: null, run: false, block: false };
/** Героиня против одного врага на пустой арене, враг в z метрах перед ней. */
function duel(hero, kind, z = 2) {
  const w = newWorld(1, [hero]); w.warn = 1e9; w.ents = w.ents.filter(isPlayer); w.zones = []; w.shots = []; const h = w.ents[0], f = spawnFoe(w, kind, 1, false, [0, 3 + z]);
  Object.assign(h, { x: 0, z: 3, f: 0, px: 0, pz: 3, pf: 0, hp: 9999, maxHp: 9999, st: 'idle', t: 0 }); Object.assign(f, { x: 0, z: 3 + z, px: 0, pz: 3 + z, f: Math.PI, pf: Math.PI, st: 'idle', t: 0, wait: 99, hp: 9000, maxHp: 9000 }); return { w, h, f };
}
const face = (h, f) => Math.atan2(f.x - h.x, f.z - h.z);
const begin = (d, act, rage) => Object.assign(d.f, { st: 'act', act, t: 0, tp: 0, rage, again: 0, hit: [] });
/** На каком шаге приём впервые ранит ту, что просто стоит; −1 — не ранит. */
function when(hero, boss, act, rage, z) {
  const d = duel(hero, boss, z); begin(d, act, rage); for (let n = 0; n < 60 * 5; n++) { step(d.w, [{ ...none, aim: face(d.h, d.f) }]); if (d.h.hp < 9999) return n; } return -1;
}

test('каждый приём каждого босса можно парировать, и он срывается', () => {
  for (const boss in BOOK) for (const act of [...BOOK[boss], 'roar']) for (const rage of act === 'roar' ? [1] : [0, 1]) {
    let tried = 0;
    for (const z of [1.8, 3, 4, 5.5, 7]) {
      const n = when('reya', boss, act, rage, z), at = `${boss} ${act}, ярость ${rage}, ${z} м`; if (n < 0) continue; tried++;
      const { w, h, f } = duel('reya', boss, z), d = { w, h, f }; begin(d, act, rage); let hit = null, k = 0;
      for (; k < n + 3 && !hit; k++) { step(w, [{ ...none, block: k > n - 5, aim: face(h, f) }]); hit = w.events.find((e) => e.type === 'parry'); w.events.length = 0; }
      assert.ok(hit, `${at}: не отбить`); assert.equal(h.hp, 9999, at); assert.ok(hit.balk, `${at}: приём не сорван`); assert.equal(f.st, 'recoil', at); assert.ok(!w.zones.some((q) => q.owner === f.id && !q.off), `${at}: круги остались`);
      const x = f.x, y = f.z; for (let i = 0; i < 36; i++) { step(w, [none]); assert.ok(f.st === 'recoil' || (act === 'thunder' && f.st === 'stagger'), `${at}: ${f.st}`); }   // своя же молния открывает Куроно надолго
 assert.ok(!f.up && !f.hid && Math.hypot(f.x - x, f.z - y) < 1.5, `${at}: улетел`);
    }
    assert.ok(tried, `${boss} ${act}: никого не ранит`);
  }
});

test('парирования подряд открывают босса надолго, залп считается за одно', () => {
  for (const boss in BOOK) {
    const { w, h, f } = duel('reya', boss, 3); let broke = 0, n = 0;
    while (!broke && n < 9) { n++; set(f, 'idle'); set(h, 'idle'); h.neat = true; zone(w, 'blast', 0, 3, { r: 2, at: 0.05, dmg: 20, owner: f.id }); zone(w, 'blast', 0, 3, { r: 2, at: 0.05, dmg: 20, owner: f.id }); for (let i = 0; i < 24; i++) { step(w, [{ ...none, block: true }]); broke ||= w.events.some((e) => e.type === 'parry' && e.broke); w.events.length = 0; } }
    assert.equal(n, FOES[boss].poise, boss); assert.equal(f.st, 'stagger', boss); assert.equal(h.hp, 9999);
  }
});

test('круги на земле: поздно нажатый блок отбивает, просто поднятый — нет', () => {
  const go = (from) => { const { w, h } = duel('yaomi', 'swordsman', 9); zone(w, 'blast', 0, 3, { r: 2, at: 0.6, dmg: 20 }); for (let t = 0; t < 0.9; t += STEP) step(w, [{ ...none, block: t > from }]); return 9999 - h.hp; };
  assert.equal(go(0.5), 0); assert.ok(go(0) > 0);
});

test('блок, нажатый раз за разом наугад, почти не парирует', () => {
  const go = (gap) => { let n = 0; for (let k = 0; k < 20; k++) { const { w } = duel('yaomi', 'swordsman', 9); zone(w, 'blast', 0, 3, { r: 2, at: 1 + k * 0.021, dmg: 20 }); for (let i = 0; i < 100; i++) { step(w, [{ ...none, block: i % gap < gap - 2 }]); n += w.events.some((e) => e.type === 'parry'); w.events.length = 0; } } return n / 20; };
  assert.ok(go(12) < 0.6, `${go(12)}`);
});

test('парировать можно и вдвоём: отбила одна — круги гаснут для обеих', () => {
  const { w, h, f } = duel('reya', 'oni', 6); const w2 = newWorld(1, ['reya', 'yaomi']), b = w2.ents.filter(isPlayer)[1]; Object.assign(b, { x: 3, z: 3, px: 3, pz: 3, hp: 9999, maxHp: 9999 }); w.ents.push(b);
  zone(w, 'ring', 0, 6, { v: 6, max: 9, r: 0, dmg: 20, owner: f.id }); let k = 0; for (; k < 60 && !w.zones.some((q) => 3 - q.r < 0.7); k++) step(w, [none, none]);
  for (let i = 0; i < 40; i++) step(w, [{ ...none, block: true }, none]); assert.equal(h.hp, 9999); assert.equal(b.hp, 9999);
});
