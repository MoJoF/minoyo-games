// Намёк заблудившемуся: приходит вовремя, показывает на нужное и не пристаёт к тому, у кого дело движется.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../js/levels/index.js';
import { createWorld, mapOf } from '../js/sim.js';
import { AGAIN, createNudge, FIRST, goal, SHINE } from '../js/nudge.js';

const setup = (lv, seed = 5) => { const w = createWorld(lv, seed, [{ id: 1, hero: 'aurora' }]); return { w, m: mapOf(lv, seed), p: w.pl[0], L: LEVELS[lv], N: createNudge() }; };
const wait = (q, sec) => { let hit = null, t = 0; for (; t < sec; t += 0.1) { const r = q.N.update(0.1, q.w, q.m, q.p, q.L); if (r && !hit) hit = [t, r]; } return hit; };

test('в каждом месте намёк показывает на ближайшую цель', () => LEVELS.forEach((L, lv) => { const q = setup(lv), t = goal(q.w, q.m, q.p, L); assert.ok(t && Number.isFinite(t.x) && Number.isFinite(t.z), L.id); q.p.x = t.x + 30; const hit = wait(q, FIRST + 2); assert.ok(hit && hit[0] > FIRST - 1, L.id); }));
test('дальше — чаще, но огонёк гаснет сам', () => { const q = setup(0), t = goal(q.w, q.m, q.p, q.L); q.p.x = t.x + 40; q.p.z = t.z; assert.ok(wait(q, FIRST + 0.5)); assert.ok(q.N.at); wait(q, SHINE + 0.5); assert.equal(q.N.at, null); assert.ok(wait(q, AGAIN)); });
test('идёшь к цели или нашёл вещь — намёка нет', () => {
  const q = setup(0); q.w.it.slice(1).forEach((i) => { i.by = 1; }); const t = goal(q.w, q.m, q.p, q.L); q.p.z = t.z; for (let k = 0; k < 12; k++) { q.p.x = t.x + 100 - k * 7; assert.equal(wait(q, 60), null, 'приближается'); }
  const r = setup(0); r.p.x = 1e3; assert.equal(wait(r, FIRST - 5), null); r.w.it[0].by = 1; assert.equal(wait(r, FIRST - 5), null, 'взял вещь — счёт заново');
});
test('когда остаётся ждать или место пройдено — молчит', () => { const q = setup(0); q.w.done = 1; assert.equal(wait(q, FIRST * 2), null); });
