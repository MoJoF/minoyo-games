// Просьбы, где надо не только найти и принести: наковальня, пугливые цветы, маски, змей. Запуск из папки onoyo: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, STEP, isPlayer } from '../js/sim.js';
import { newStory, saveOf, readSave, tale, shown, leadOf, HEAT } from '../js/story.js';
import { PLACES, placeRoom } from '../js/places.js';
import { createHost, snapshot } from '../js/coop.js';
import { idle, put, act, fly, flood } from './walk.js';

/** Яоми в месте place; q — задания, врагов нет. */
function there(place, q = {}, more = {}, o) {
  const T = JSON.parse(saveOf(newStory(3))); Object.assign(T, { place, party: ['yaomi'], q: { ash: -1, ...q }, heard: { mate: 1 }, f: { part1: 1 }, ...more }); const w = newStory(5, readSave(JSON.stringify(T)), o);
  w.ents = w.ents.filter(isPlayer); w.live = {}; w.later = []; w.scene = null; w.phase = 'fight'; for (const c in PLACES[place].camps || {}) w.tale.camps[c] = 2; return w;
}
const go = (w, sec, c = {}) => { const ev = []; for (let t = 0; t < sec; t += STEP) { step(w, [{ ...idle, ...(typeof c === 'function' ? c(t) : c) }]); ev.push(...w.events); w.events.length = 0; } return ev; };
const mark = (w, id) => PLACES[w.tale.place].marks.find((m) => m.id === id);

test('цветок закрывается от бега и открывается, если постоять; шагом его не спугнуть', () => {
  for (const [place, id] of [['plain', 'poppy'], ['swamp', 'lotus'], ['hollow', 'iris']]) {
    const w = there(place), m = mark(w, id); w.tale.f.tip_bud = 1; put(w, m.x + 5, m.z); go(w, 0.7, { mx: -1, run: true }); assert.ok(shown(w, m).shut, `${id} закрылся`);
    put(w, m.x + 1.4, m.z); go(w, 0.1); assert.ok(leadOf(w).hint, id); go(w, STEP, { use: true }); assert.ok(!w.tale.got[id], 'закрытый не сорвать');
    go(w, 2.6); assert.ok(!shown(w, m).shut, 'открылся'); put(w, m.x + 3, m.z); go(w, 0.4, { mx: -1 }); assert.ok(!shown(w, m).shut, 'шаг не слышен'); act(w, id); assert.ok(w.tale.got[id]);
  }
});

test('маска перелетает, если при ней двигаться, пока она глядит; все места проходимы и далеко друг от друга', () => {
  const R = placeRoom('theatre', 1), ok = flood(R, 29, 26);
  for (const id of ['mask0', 'mask1', 'mask2']) {
    const w = there('theatre', { masks: 0 }), m = mark(w, id), at = () => w.tale.f['at_' + id] || 0; assert.equal(m.spots.length, 3); assert.deepEqual(m.spots[0], [m.x, m.z]);
    m.spots.forEach(([x, z], i) => { assert.ok(ok(x, z, 1.2), `${id} ${i}: не дойти`); const n = m.spots[(i + 1) % 3]; assert.ok(Math.hypot(n[0] - x, n[1] - z) > 6, `${id} ${i}: рядом`); for (const q of PLACES.theatre.marks) if (q !== m) assert.ok(Math.hypot(q.x - x, q.z - z) > 3.4, `${id} ${i}: у ${q.id}`); });
    put(w, m.x, m.z + 4); go(w, 8); assert.equal(at(), 0, 'стоящую не боится');
    let n = 0; while (shown(w, m).gaze < 1 && n++ < 400) go(w, STEP); go(w, 1.2, (t) => ({ mx: Math.floor(t * 4) % 2 ? 1 : -1 })); assert.equal(at(), 1, `${id}: перелетела`); const q = shown(w, m); assert.deepEqual([q.x, q.z], m.spots[1]);
    act(w, id); assert.ok(w.tale.got[id]); assert.equal(w.tale.items.mask, 1);
  }
});

test('к маске можно подойти за один-два её взгляда', () => {
  for (const [id, dz] of [['mask0', -8], ['mask1', 8], ['mask2', -8]]) {
    const w = there('theatre', { masks: 0 }), m = mark(w, id); put(w, m.x, m.z + dz); let t = 0;
    for (; t < 15 && !leadOf(w).hint; t += STEP) go(w, STEP, shown(w, m).gaze > 0 ? {} : { mz: -Math.sign(dz) }); assert.ok(t < 9, `${id}: ${t.toFixed(1)} с`); assert.ok(!w.tale.f['at_' + id]);
  }
});

test('наковальня: рано и поздно не считается, сотый удар возвращает к началу, тишина — заканчивает', () => {
  const w = there('village', { steel: 2 }); act(w, 'anvil'); const until = (t) => { while (w.beat.t < t) go(w, STEP); }, hit = () => go(w, STEP, { use: true }); assert.equal(w.beat.n, 0);
  until(0.5); hit(); assert.equal(w.beat.n, 0, 'рано'); until(HEAT + 0.3); hit(); assert.equal(w.beat.n, 0, 'поздно'); for (const n of [1, 2, 3]) { until(HEAT); hit(); assert.equal(w.beat.n, n); }
  until(HEAT); hit(); assert.equal(w.beat.n, 0, 'сотый ударили'); assert.equal(tale(w).q('steel'), 2); for (let n = 0; n < 3; n++) { until(HEAT); hit(); } go(w, 4); assert.equal(w.scene, 'tetsu4');
  const v = there('village', { steel: 2 }); act(v, 'anvil'); put(v, 0, 5); go(v, 0.1); assert.equal(v.beat, null, 'отошла — счёт сбит');
});

test('змей поднимается только на бегу', () => {
  const w = there('village', { kite: 2 }, { lit: { village: 1 } }); put(w, -14, 2.6); go(w, 2, { mx: 1 }); assert.equal(w.kite, 0, 'шагом не взлетит'); put(w, -14, 2.6); go(w, 1.5, { mx: 1, run: true }); const up = w.kite; assert.ok(up > 0.3 && up < 0.7, `${up}`); go(w, 1.4); assert.equal(w.kite, 0);
  fly(w); assert.equal(tale(w).q('kite'), -1); assert.ok(leadOf(w).boons.kite);
});

test('гостья по сети видит счёт ударов и может бить сама', () => {
  const w = there('village', { steel: 2 }, {}, { mates: [null, 'reya'] }), host = createHost(), m = mark(w, 'anvil'), b = w.ents.find((e) => e.player === 1); put(w, 0, 6); b.x = b.px = m.x; b.z = b.pz = m.z + 1.5;
  let s = 0; const send = (c) => { host.receive(1, { s: s++, c: [[c.mx || 0, 0, null, c.use ? 256 : 0, 0]] }); host.step(w, [0, idle]); }; for (let i = 0; i < 20; i++) send({}); assert.ok(b.hint, 'подсказка у гостьи'); send({ use: true }); for (let i = 0; i < 3; i++) send({});
  assert.ok(w.beat); assert.ok(JSON.parse(snapshot(w)).beat, 'счёт есть в снимке'); while (w.beat.t < HEAT - 0.02) send({}); send({ use: true }); send({}); assert.equal(w.beat.n, 1);
});
