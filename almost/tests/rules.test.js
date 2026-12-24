// Правила: слух жильца, поимка, «потерялся», возврат другом, выход, двери, вещи.
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, BACK, createWorld, DT, FADE, join, leave, mapOf, promptOf, SPEED, step, target, walk } from '../js/sim.js';
import { blocked, cellOf, field, midOf, sees } from '../js/map.js';
import { heading } from '../js/math.js';
import { play } from './bot.js';

const still = (p) => ({ mx: 0, mz: 0, a: p.a, pi: 0, run: 0, low: 0, li: 0 });
/** Мир на n игроков; существа стоят далеко, пока тест сам их не поставит. */
function world(n = 1, seed = 31) { const w = createWorld(0, seed, ['aurora', 'richard', 'rachel'].slice(0, n).map((hero, i) => ({ id: i + 1, hero }))), m = mapOf(0, seed); return { w, m }; }
const run = (w, m, sec, how = {}) => { const ev = []; for (let t = 0; t < sec; t += DT) { for (const p of w.pl) walk(w, m, p, { ...still(p), ...(how[p.id] || {}) }); step(w, m); ev.push(...w.ev); w.ev = []; } return ev; };
/** Прямой свободный отрезок длиной d метров. */
function hallway(m, d) { for (let c = 0; c < m.wall.length; c += 7) { const [x, z] = midOf(m, c); if (m.wall[c] || blocked(m, null, x, z)) continue; for (const [dx, dz] of [[1, 0], [0, 1]]) { let ok = true; for (let k = 0; k <= d && ok; k += 0.4) ok = cellOf(m, x + dx * k, z + dz * k) >= 0 && !blocked(m, null, x + dx * k, z + dz * k, 0.4) && !m.doorAt[cellOf(m, x + dx * k, z + dz * k)]; if (ok) return [[x, z], [x + dx * d, z + dz * d]]; } } }
const put = (o, [x, z]) => { o.x = x; o.z = z; };

test('жилец не видит: рядом с тем, кто стоит тихо, он прислушается и уйдёт', () => {
  const { w, m } = world(), [a, b] = hallway(m, 8), e = w.en[0]; put(w.pl[0], a); put(e, b); e.gx = a[0]; e.gz = a[1];
  const ev = run(w, m, 25); assert.ok(ev.some((q) => q.type === 'near'), 'остановился рядом'); assert.ok(ev.some((q) => q.type === 'leaves'), 'и ушёл'); assert.ok(!ev.some((q) => q.type === 'caught'));
});
test('жилец идёт на бег и ловит того, кто шумит рядом', () => {
  const { w, m } = world(), [a, b] = hallway(m, 8), e = w.en[0], p = w.pl[0]; put(p, a); put(e, b); let caught = false;
  for (let t = 0; t < 20 && !caught; t += DT) { walk(w, m, p, { ...still(p), mz: 1, mx: 0, run: 1, a: Math.floor(t * 2) % 2 ? 0 : Math.PI }); step(w, m); caught = w.ev.some((q) => q.type === 'caught'); w.ev = []; } assert.ok(caught);
});
test('крадучись мимо жильца можно пройти, шагом — нет', () => {
  for (const low of [1, 0]) { const { w, m } = world(), [a, b] = hallway(m, 9), e = w.en[0], p = w.pl[0]; put(p, a); put(e, b); const ev = []; for (let t = 0; t < 4; t += DT) { walk(w, m, p, { ...still(p), mz: 1, low, a: heading(b[0] - a[0], b[1] - a[1]) + (Math.floor(t) % 2 ? Math.PI : 0) }); e.x = a[0] + (b[0] - a[0]) * 0.4; e.z = a[1] + (b[1] - a[1]) * 0.4; e.gx = e.x; e.gz = e.z; e.skipTill = 99; step(w, m); ev.push(...w.ev); w.ev = []; } assert.equal(ev.some((q) => q.type === 'heard'), !low); }
});
test('один игрок: поймали — уровень заново, но не раньше, чем стемнеет', () => {
  const { w, m } = world(), p = w.pl[0], e = w.en[0]; put(e, [p.x + 0.4, p.z]); p.loud = 0; let ev = run(w, m, 0.2); assert.ok(ev.some((q) => q.type === 'caught')); assert.equal(w.over, 0); assert.ok(FADE > 1, 'темнеет дольше секунды');
  assert.ok(Math.hypot(e.x - p.x, e.z - p.z) > 12, 'существо уходит далеко'); ev = run(w, m, FADE); assert.ok(w.over > 0); const n = createWorld(0, w.seed, [{ id: 1, hero: 'aurora' }], 1); assert.equal(n.seed, w.seed); assert.deepEqual(n.it.map((i) => i.x), createWorld(0, w.seed, [{ id: 1, hero: 'aurora' }]).it.map((i) => i.x), 'вещи на прежних местах');
});
test('втроём: пойманный теряет вещи, приходит в себя вдали, друг его находит', () => {
  const { w, m } = world(3), [p, q] = w.pl, e = w.en[0]; w.en.length = 1; w.it[0].by = p.id; const from = [p.x, p.z]; put(e, [p.x + 0.4, p.z]); p.loud = 0; run(w, m, 0.1); assert.ok(p.out > 0); assert.equal(w.it[0].by, 0); assert.ok(Math.hypot(w.it[0].x - from[0], w.it[0].z - from[1]) < 0.5, 'вещь осталась, где поймали');
  const tp = p.tp; run(w, m, BACK + 0.2); assert.equal(p.out, 0); assert.equal(p.lost, 1); assert.ok(p.tp > tp); assert.ok(Math.hypot(p.x - from[0], p.z - from[1]) > 8); assert.ok(!blocked(m, w.dr, p.x, p.z)); assert.equal(w.over, 0);
  put(w.it[1], [p.x, p.z]); act(w, m, p.id, 'use', { kind: 'item', id: 1 }); assert.equal(w.it[1].by, 0, 'потерянный вещей не берёт');
  put(q, [p.x, p.z]); const ev = run(w, m, 0.1); assert.equal(p.lost, 0); assert.ok(ev.some((x) => x.type === 'found' && x.who === q.id));
});
test('втроём: если утащило всех, уровень начинается заново', () => { const { w, m } = world(3); w.pl[0].lost = w.pl[1].lost = 1; w.pl[2].out = 0.5; run(w, m, FADE); assert.ok(w.over > 0); });
test('утаскивает подальше от существа, и сразу второй раз не поймать', () => { const { w, m } = world(2), p = w.pl[0]; p.loud = 0; put(w.en[0], [p.x + 0.3, p.z]); run(w, m, BACK + 0.1); put(w.en[0], [p.x + 0.3, p.z]); p.loud = w.t; const ev = run(w, m, 1); assert.ok(!ev.some((q) => q.type === 'caught' && q.by === p.id)); });
test('щиток, рубильник, выход: по порядку и только вместе', () => {
  const { w, m } = world(2), [p, q] = w.pl, s = m.spots, panel = { kind: 'panel', id: 0 }, exit = { kind: 'exit', id: 0 }; w.en = []; put(p, s.panel.out); put(q, s.panel.out);
  act(w, m, 1, 'use', panel); assert.ok(w.ev.some((e) => e.type === 'nope')); w.it[0].by = w.it[1].by = 1; act(w, m, 1, 'use', panel); assert.equal(w.task.in, 2); act(w, m, 1, 'use', panel); assert.equal(w.task.power, 0); w.it[2].by = 2; act(w, m, 2, 'use', panel); act(w, m, 1, 'use', panel); assert.equal(w.task.power, 1); assert.equal(w.open, 1);
  put(p, s.exit.out); act(w, m, 1, 'use', exit); assert.equal(w.done, 0, 'второй ещё далеко'); p.a = s.exit.a + Math.PI; assert.equal(promptOf(w, m, p), 'exitWait'); put(q, s.exit.out); assert.equal(promptOf(w, m, p), 'exit'); q.lost = 1; act(w, m, 1, 'use', exit); assert.equal(w.done, 0, 'потерянный не выходит'); q.lost = 0; act(w, m, 1, 'use', exit); assert.ok(w.done > 0);
});
test('дверь: закрытая не пускает и не даёт видеть, присев открываешь тихо', () => {
  const { w, m } = world(), p = w.pl[0], i = 0, d = m.doors[i], off = d.side ? [0.7, 0] : [0, 0.7]; w.en = []; put(p, [d.x - off[0], d.z - off[1]]); p.a = heading(off[0], off[1]);
  assert.ok(!sees(m, w.dr, p.x, p.z, d.x + off[0], d.z + off[1])); run(w, m, 1, { 1: { mz: 1 } }); assert.ok((p.x - d.x) * off[0] + (p.z - d.z) * off[1] < 0); assert.equal(target(w, m, p).kind, 'door'); assert.equal(promptOf(w, m, p), 'open');
  w.noise = []; p.low = 1; act(w, m, 1, 'use', { kind: 'door', id: i }); const soft = w.noise[0].r; run(w, m, 1); assert.ok(sees(m, w.dr, p.x, p.z, d.x + off[0], d.z + off[1])); run(w, m, 0.8, { 1: { mz: 1 } }); assert.ok((p.x - d.x) * off[0] + (p.z - d.z) * off[1] > 0, 'прошёл'); put(p, [d.x, d.z]); act(w, m, 1, 'use', { kind: 'door', id: i }); assert.equal(w.dr[i].o, 1, 'не закрыть, пока в ней стоят');
  put(p, [d.x + off[0], d.z + off[1]]); p.low = 0; w.noise = []; act(w, m, 1, 'use', { kind: 'door', id: i }); assert.ok(w.noise[0].r > soft * 2);
});
test('вещь достаётся одному, издалека её не взять; ушедший оставляет вещи', () => { const { w, m } = world(2); w.en = []; const i = w.it[0]; act(w, m, 1, 'use', { kind: 'item', id: 0 }); assert.equal(i.by, 0); put(w.pl[0], [i.x, i.z]); put(w.pl[1], [i.x, i.z]); act(w, m, 1, 'use', { kind: 'item', id: 0 }); act(w, m, 2, 'use', { kind: 'item', id: 0 }); assert.equal(i.by, 1); leave(w, 1); assert.equal(i.by, 0); assert.equal(w.pl.length, 1); const n = join(w, 3, 'rachel'); assert.ok(!blocked(m, w.dr, n.x, n.z)); assert.ok(Math.hypot(n.x - w.pl[0].x, n.z - w.pl[0].z) < 3); });
test('силы кончаются и возвращаются; бегом быстрее жильца', () => { const { w, m } = world(); w.en = []; const p = w.pl[0]; let far = 0; for (let t = 0; t < 8; t += DT) { walk(w, m, p, { ...still(p), mz: 1, run: 1, a: t * 2 }); far = Math.max(far, p.mv); } assert.equal(p.tired, 1); assert.ok(far > SPEED.run * 0.9 && far <= SPEED.run + 0.01); run(w, m, 9); assert.equal(p.st, 1); });
test('мир — обычные данные: после пересылки игра идёт так же', () => { const { w, m } = world(2, 62); run(w, m, 5, { 1: { mz: 1 } }); const c = JSON.parse(JSON.stringify(w)); run(w, m, 5); run(c, m, 5); assert.ok(Math.abs(c.en[0].x - w.en[0].x) < 0.3 && Math.abs(c.en[0].z - w.en[0].z) < 0.3); assert.ok(JSON.stringify(w).length < 6000, `снимок ${JSON.stringify(w).length} знаков`); });
test('шумный игрок попадается чаще осторожного', () => { let loud = 0, soft = 0; for (let s = 1; s <= 6; s++) { loud += play(0, s * 7, 1, { careful: false, limit: 10 }).got; soft += play(0, s * 7, 1, { limit: 10 }).got; } console.log('поймали: шумного', loud, 'осторожного', soft); assert.ok(loud >= soft); });
