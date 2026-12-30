// Истории героев: все главы на месте, до каждой можно дойти, ответы ведут, куда обещано.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEXT } from '../texts.js';
import { LEVELS } from '../js/levels/index.js';
import { createWorld, HEROES, mapOf } from '../js/sim.js';
import { blocked, cellOf, field, straight } from '../js/map.js';
import { CHAPTERS, hold, KIND, placeTale, reader, retell, waits } from '../js/tale.js';
import { SIZES, STILL } from '../js/sprites.js';
import { named } from '../js/input.js';
import { fresh, readSave } from '../js/saves.js';

const CUES = ['comes', 'waves', 'sits', 'stands', 'leaves', 'back', 'front', 'girl', 'alone'], VOICES = [...HEROES, ...Object.keys(TEXT.story.who), ''];
/** Все пути по главе: каждый раз другой набор ответов. */
function paths(T, id) { const out = []; const go = (picks) => { const R = reader(T, {}, id), L = []; let k = 0; for (let q = R.next(), n = 0; q; n++) { assert.ok(n < 400, id); if (q.ask) { if (k >= picks.length) { q.ask.forEach((_, i) => go([...picks, i])); return; } q = R.pick(picks[k++]); continue; } L.push(q); q = R.next(); } out.push({ picks: R.picks, L }); }; go([]); return out; }

test('у каждого героя своя глава на каждое место', () => {
  const names = new Set(); for (const h of HEROES) { const T = TEXT.tales[h]; assert.ok(T.name && T.about && T.diary && SIZES[KIND[h]] && STILL[KIND[h]]); assert.deepEqual(Object.keys(T).filter((k) => typeof T[k] === 'object').sort(), [...CHAPTERS].sort(), h); for (const id of CHAPTERS) { const q = T[id]; assert.ok(q.name && q.at && q.note.length > 80 && q.lines.length > 4, `${h} ${id}`); names.add(q.name); } } assert.ok(names.size >= 46, 'имена глав повторяются');
});
test('строки глав: говорят известные люди, знаки понятны, длина помещается на экран', () => {
  for (const h of HEROES) for (const id of CHAPTERS) for (const { L } of paths(TEXT.tales[h][id], id)) for (const q of L) { assert.ok(typeof q.text === 'string' && q.text.length > 0 && q.text.length < 720, `${h} ${id}: ${q.text}`); assert.doesNotMatch(q.text, /undefined|\[object| {2}/, `${h} ${id}`); if (q.who === undefined) { assert.equal(h, 'rachel'); continue; } assert.ok(VOICES.includes(q.who), `${h} ${id}: ${q.who}`); assert.ok(q.text.length < 260, `${h} ${id}: ${q.text.length}`); if (q.cue) assert.ok(h === 'aurora' && CUES.includes(q.cue), `${id}: ${q.cue}`); }
  for (const q of TEXT.tales.four.lines) assert.ok(VOICES.includes(q[0]) && q[1]); assert.ok(TEXT.tales.four.titles.includes(TEXT.title));
});
test('у каждого героя своя подача: выбор только у Ричарда, оборот листа только у Рэйчел', () => {
  for (const id of CHAPTERS) { const [a, r, c] = HEROES.map((h) => TEXT.tales[h][id]); assert.ok(paths(a, id).length === 1 && paths(c, id).length === 1); assert.ok(c.front.length && c.back.title && c.back.text.length && c.page !== undefined); assert.ok(!a.back && !r.back); assert.ok(a.lines.some((q) => q[0] === 'lev') || a.blank || a.live, id); }
  assert.ok(CHAPTERS.filter((id) => paths(TEXT.tales.richard[id], id).length > 1).length >= 14);
});
test('прежние ответы Ричарда вспоминаются в следующих главах', () => {
  const T = { lines: [['richard', 'a'], { when: 'yellow2', then: [['lev', 'да']], or: [['lev', 'нет']] }] }, end = (said) => { const R = reader(T, said, 'road'); R.next(); return R.next().text; }; assert.equal(end({ yellow: '12' }), 'нет'); assert.equal(end({ yellow: '2' }), 'да'); assert.equal(end({}), 'нет');
  const Y = TEXT.tales.richard.yellow, one = retell(Y, { yellow: '11' }, 'yellow').map((q) => q.text).join(), two = retell(Y, { yellow: '22' }, 'yellow').map((q) => q.text).join(); assert.notEqual(one, two); assert.ok(hold('x'.repeat(100)) > 6);
});
test('последняя глава ждёт предпоследнюю', () => { assert.ok(!waits('nobody', ['yellow'])); assert.ok(waits('nobody', ['district'])); assert.ok(waits('yellow', [])); });
test('подсказки истории знают кнопки', () => { for (const [dev, br] of [['keyboard', 'xbox'], ['pad', 'ps'], ['touch', 'xbox']]) for (const s of [...Object.values(TEXT.story.use), ...Object.values(TEXT.story.again), ...Object.values(TEXT.story.keys)]) assert.doesNotMatch(named(s, dev, br, TEXT), /[{}]/); });
test('прочитанное и ответы хранятся, чужое отбрасывается', () => {
  const s = fresh(); s.tales.aurora = ['yellow', 'dark']; s.said = { yellow: '12' }; s.four = true; assert.deepEqual(readSave(JSON.stringify(s)), s); const odd = readSave({ v: 1, open: 1, tales: { aurora: ['yellow', 'yellow', 'хлам', 'nope', 7], boss: ['yellow'] }, said: { yellow: '3', road: '2', x: '1' }, four: 1 }); assert.deepEqual(odd.tales, { aurora: ['yellow'], richard: [], rachel: [] }); assert.deepEqual(odd.said, { road: '2' }); assert.equal(odd.four, false);
});
const N = +(process.env.SEEDS || 2); for (const [lv, L] of LEVELS.entries()) test(`${L.id}: до каждой главы можно дойти, и она никому не мешает`, () => {
  for (let k = 1; k <= N; k++) { const seed = k * 7919 + 13, w = createWorld(lv, seed, [{ id: 1, hero: 'aurora' }]), m = mapOf(lv, seed), S = field(m, null, ...m.spots.start); for (const h of HEROES) {
    const t = placeTale(w, m, lv, h), name = `зерно ${seed}, ${h}`; assert.ok(t, name); assert.deepEqual(placeTale(w, m, lv, h), t, 'место главы должно зависеть только от зерна'); assert.ok(S[cellOf(m, t.x, t.z)] < 60000 && !blocked(m, null, t.x, t.z, 0.4), name); assert.ok(t.far > 8 && t.far < 70, `${name}: идти ${t.far}`);
    for (const d of m.doors) assert.ok(Math.hypot(d.x - t.x, d.z - t.z) > 1.5, name); for (const i of w.it) assert.ok(Math.hypot(i.x - t.x, i.z - t.z) > 1.5, name);
    if (h === 'aurora') { assert.ok(t.stage && Math.hypot(t.stage.x - t.x, t.stage.z - t.z) > 1.8, name); assert.ok(straight(m, null, t.x, t.z, t.stage.x, t.stage.z, 0.3), name); } if (h === 'rachel') { assert.ok(t.trail.length < 14, name); for (const q of t.trail) assert.ok(!blocked(m, null, q.x, q.z, 0.1), name); }
  } }
});
