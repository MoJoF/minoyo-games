// Правила: никто не нападает, выход, двери, вещи, силы.
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, createWorld, DT, HEROES, join, leave, mapOf, promptOf, SPEED, step, target, walk } from '../js/sim.js';
import { blocked, sees } from '../js/map.js';
import { heading } from '../js/math.js';
import { LEVELS } from '../js/levels/index.js';

const still = (p) => ({ mx: 0, mz: 0, a: p.a, pi: 0, run: 0, low: 0, li: 0 });
/** Мир на n игроков. */
function world(n = 1, seed = 31) { const w = createWorld(0, seed, ['aurora', 'richard', 'rachel'].slice(0, n).map((hero, i) => ({ id: i + 1, hero }))), m = mapOf(0, seed); return { w, m }; }
const run = (w, m, sec, how = {}) => { const ev = []; for (let t = 0; t < sec; t += DT) { for (const p of w.pl) walk(w, m, p, { ...still(p), ...(how[p.id] || {}) }); step(w, m); ev.push(...w.ev); w.ev = []; } return ev; };
const put = (o, [x, z]) => { o.x = x; o.z = z; };

test('никто не нападает: ни на одном уровне нет существ, шум и ожидание ничем не грозят', () => {
  LEVELS.forEach((L, lv) => { const w = createWorld(lv, 31, HEROES.map((hero, i) => ({ id: i + 1, hero }))), m = mapOf(lv, 31), put = w.pl.map((p) => p.tp), ev = []; assert.equal('en' in w, false); for (let t = 0; t < 60; t += DT) { for (const p of w.pl) walk(w, m, p, { ...still(p), mz: 1, run: 1, a: t * p.id }); if (Math.floor(t / DT) % 200 === 0) act(w, m, 1, 'call'); step(w, m); ev.push(...w.ev); w.ev = []; } assert.deepEqual([...new Set(ev.map((e) => e.type))].filter((t) => t !== 'sound'), ['call'], `${L.id}: кроме зова — только далёкие звуки места`); assert.deepEqual(w.pl.map((p) => p.tp), put, 'никого не переносит'); assert.equal(w.done, 0); });
});
test('щиток, рубильник, выход: по порядку и только вместе', () => {
  const { w, m } = world(2), [p, q] = w.pl, s = m.spots, panel = { kind: 'panel', id: 0 }, exit = { kind: 'exit', id: 0 }; put(p, s.panel.out); put(q, s.panel.out);
  act(w, m, 1, 'use', panel); assert.ok(w.ev.some((e) => e.type === 'nope')); w.it[0].by = w.it[1].by = 1; act(w, m, 1, 'use', panel); assert.equal(w.task.in, 2); act(w, m, 1, 'use', panel); assert.equal(w.task.power, 0); w.it[2].by = 2; act(w, m, 2, 'use', panel); act(w, m, 1, 'use', panel); assert.equal(w.task.power, 1); assert.equal(w.open, 1);
  put(p, s.exit.out); act(w, m, 1, 'use', exit); assert.equal(w.done, 0, 'второй ещё далеко'); p.a = s.exit.a + Math.PI; assert.equal(promptOf(w, m, p), 'exitWait'); put(q, s.exit.out); assert.equal(promptOf(w, m, p), 'exit'); act(w, m, 1, 'use', exit); assert.ok(w.done > 0);
});
test('дверь: закрытая не пускает и не даёт видеть', () => {
  const { w, m } = world(), p = w.pl[0], i = 0, d = m.doors[i], off = d.side ? [0.7, 0] : [0, 0.7]; put(p, [d.x - off[0], d.z - off[1]]); p.a = heading(off[0], off[1]);
  assert.ok(!sees(m, w.dr, p.x, p.z, d.x + off[0], d.z + off[1])); run(w, m, 1, { 1: { mz: 1 } }); assert.ok((p.x - d.x) * off[0] + (p.z - d.z) * off[1] < 0); assert.equal(target(w, m, p).kind, 'door'); assert.equal(promptOf(w, m, p), 'open');
  act(w, m, 1, 'use', { kind: 'door', id: i }); run(w, m, 1); assert.ok(sees(m, w.dr, p.x, p.z, d.x + off[0], d.z + off[1])); run(w, m, 0.8, { 1: { mz: 1 } }); assert.ok((p.x - d.x) * off[0] + (p.z - d.z) * off[1] > 0, 'прошёл'); put(p, [d.x, d.z]); act(w, m, 1, 'use', { kind: 'door', id: i }); assert.equal(w.dr[i].o, 1, 'не закрыть, пока в ней стоят');
});
test('вещь достаётся одному, издалека её не взять; ушедший оставляет вещи', () => { const { w, m } = world(2); const i = w.it[0]; act(w, m, 1, 'use', { kind: 'item', id: 0 }); assert.equal(i.by, 0); put(w.pl[0], [i.x, i.z]); put(w.pl[1], [i.x, i.z]); act(w, m, 1, 'use', { kind: 'item', id: 0 }); act(w, m, 2, 'use', { kind: 'item', id: 0 }); assert.equal(i.by, 1); leave(w, 1); assert.equal(i.by, 0); assert.equal(w.pl.length, 1); const n = join(w, 3, 'rachel'); assert.ok(!blocked(m, w.dr, n.x, n.z)); assert.ok(Math.hypot(n.x - w.pl[0].x, n.z - w.pl[0].z) < 3); });
test('силы кончаются и возвращаются', () => { const { w, m } = world(); const p = w.pl[0]; let far = 0; for (let t = 0; t < 8; t += DT) { walk(w, m, p, { ...still(p), mz: 1, run: 1, a: t * 2 }); far = Math.max(far, p.mv); } assert.equal(p.tired, 1); assert.ok(far > SPEED.run * 0.9 && far <= SPEED.run + 0.01); run(w, m, 9); assert.equal(p.st, 1); });
test('мир — обычные данные: после пересылки игра идёт так же', () => { const { w, m } = world(2, 62); run(w, m, 5, { 1: { mz: 1 } }); const c = JSON.parse(JSON.stringify(w)); run(w, m, 5); run(c, m, 5); assert.ok(Math.hypot(c.pl[0].x - w.pl[0].x, c.pl[0].z - w.pl[0].z) < 0.3); assert.deepEqual(c.dr, w.dr); assert.ok(JSON.stringify(w).length < 6000, `снимок ${JSON.stringify(w).length} знаков`); });
