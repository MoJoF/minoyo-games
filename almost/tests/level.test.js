// Уровни: из любого зерна получается место, которое можно пройти.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../js/levels/index.js';
import { blocked, cellOf, field, sees } from '../js/map.js';
import { play } from './bot.js';

LEVELS.forEach((L, lv) => {
  test(`${L.id}: 300 зёрен, до всего можно дойти`, () => {
    for (let seed = 1; seed <= 300; seed++) {
      const m = L.build(seed), s = m.spots, F = field(m, null, ...s.start), at = (p) => F[cellOf(m, ...p)] / 10, why = `зерно ${seed}`;
      assert.ok(s.panel && s.exit, `${why}: щиток и выход на месте`); assert.equal(s.items.length, 3, why); assert.ok(s.deep.length >= 3, why);
      for (const p of [s.panel.out, s.exit.out, ...s.items, ...s.deep, ...s.mids]) { assert.ok(at(p) < 6000, `${why}: не дойти до ${p}`); assert.ok(!blocked(m, null, ...p), `${why}: ${p} в стене`); }
      assert.ok(at(s.exit.out) > 15, `${why}: выход слишком близко`); for (const p of s.items) assert.ok(at(p) > 5, `${why}: вещь у самого начала`);
      for (const q of [s.panel, s.exit]) assert.ok(sees(m, null, ...q.out, q.x + Math.sin(q.a) * 0.1, q.z - Math.cos(q.a) * 0.1), `${why}: не видно со своего места`);
      const open = m.wall.reduce((n, v, c) => n + (!v && F[c] === 65535 ? 1 : 0), 0); assert.ok(open < 40, `${why}: замуровано клеток: ${open}`);
    }
  });
  test(`${L.id}: одно зерно — одно и то же место`, () => { assert.deepEqual(L.build(77), L.build(77)); assert.notDeepEqual(L.build(77).wall, L.build(78).wall); });
});
