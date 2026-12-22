// Достижения: каждое можно получить, счёт не теряется, старое сохранение засчитывается, чужие дела — нет
import test from 'node:test';
import assert from 'node:assert/strict';
import { FEATS, gained, openFeats, progress, watch } from '../js/feats.js';
import { newWorld, phase, step } from '../js/sim.js';
import { newStory } from '../js/story.js';
import { spawnFoe } from '../js/foes.js';
import { PLACES } from '../js/places.js';
import { QUESTS } from '../js/tale.js';
import { TEXT } from '../js/text.js';

const idle = { mx: 0, mz: 0, aim: null, run: false, block: false };
const none = () => openFeats(''), ev = (type, more = {}) => ({ type, by: 0, ...more });
/** Мир для наблюдения: одна героиня посреди пустого двора. */
const yard = (mode = 'waves', heroes = ['yaomi']) => { const w = newWorld(3, heroes, mode); w.ents = w.ents.filter((e) => e.player !== undefined); w.events = []; return w; };
const times = (F, w, n, e, S = {}, mine = [0]) => { const out = []; for (let i = 0; i < n; i++) out.push(...watch(F, S, w, [e], mine)); return out; };

test('у каждого достижения есть слова, и они влезают в окошко', () => {
  assert.deepEqual(Object.keys(TEXT.feats.list), Object.keys(FEATS)); for (const [id, [name, how]] of Object.entries(TEXT.feats.list)) { assert.ok(name.length <= 30, name); assert.ok(how.length <= 46, how); assert.ok(TEXT.feats.kinds[FEATS[id].kind]); if (FEATS[id].quest) assert.ok(QUESTS[FEATS[id].quest], id); }
});
test('бой: счётчики доходят до конца, чужие победы не считаются', () => {
  const F = none(), w = yard(); assert.deepEqual(watch(F, {}, w, [ev('parry')], [0]), ['ding']); assert.deepEqual(watch(F, {}, w, [ev('parry', { by: 1 }), ev('die', { by: 1 }), ev('die', { by: undefined }), ev('die', { hero: true })], [0]), []); assert.deepEqual(progress(F, 'choir'), [1, 100]); assert.equal(progress(F, 'street')[0], 0);
  assert.deepEqual(times(F, w, 99, ev('parry')), ['choir']); assert.deepEqual(times(F, w, 200, ev('evade')), ['draught']); assert.deepEqual(times(F, w, 1200, ev('die')), ['street', 'legend']); assert.deepEqual(progress(F, 'legend'), [1000, 1000]);
  assert.deepEqual(times(F, w, 12, ev('eat')), ['snacks']); assert.deepEqual(times(F, w, 9, ev('snowback')), ['snow']); assert.deepEqual(watch(F, {}, w, [ev('wave', { n: 9 }), ev('wave', { n: 10 })], [0]), ['tide']);
  const F2 = openFeats(JSON.stringify(F)); assert.deepEqual(F2, F); assert.equal(gained(F2), 8); assert.deepEqual(watch(F2, {}, w, [ev('parry')], [0]), [], 'второй раз не дают');
});
test('ульта: пятеро за один раз, а не за два', () => {
  const F = none(), w = yard(), S = {}, h = w.ents[0]; h.st = 'ult'; assert.deepEqual(times(F, w, 4, ev('die'), S), []); h.st = 'idle'; watch(F, S, w, [], [0]); h.st = 'ult'; assert.deepEqual(times(F, w, 4, ev('die'), S), []); assert.deepEqual(times(F, w, 1, ev('die'), S), ['bulk']);
});
test('босс: без царапины и на последней жизни', () => {
  for (const [hurt, last] of [[false, false], [true, false], [true, true]]) {
    const F = none(), w = yard(), S = {}, h = w.ents[0], b = spawnFoe(w, 'tomoe', 0, -5); b.hp = b.maxHp = 900; h.pips = true; h.maxHp = 5; h.hp = 5; for (let i = 0; i < 200; i++) { if (i === 90 && hurt) h.hp = last ? 1 : 4; assert.deepEqual(watch(F, S, w, [], [0]), []); } b.kneel = true; assert.deepEqual(watch(F, S, w, [], [0]), [...(hurt ? [] : ['clean']), ...(last ? ['edge'] : [])]);
  }
  const F = none(), w = yard(), S = {}; spawnFoe(w, 'tomoe', 0, -5).hp = 900; for (let i = 0; i < 200; i++) watch(F, S, w, [], [0]); w.ents = w.ents.filter((e) => e.player !== undefined); assert.deepEqual(watch(F, S, w, [], [0]), [], 'ушли из боя — не победа');
});
test('забег: победа и по разу каждой героиней', () => {
  const F = none(); let got = []; for (const k of ['yaomi', 'yaomi', 'luna', 'reya', 'aurora']) { const w = yard('run', [k]); w.won = true; got.push(...watch(F, {}, w, [ev('won', { by: undefined }), ev('over')], [0])); } assert.deepEqual(got, ['run', 'every']); assert.deepEqual(times(F, yard(), 1, ev('over')), ['fall']);
});
test('история: старое сохранение засчитывается сразу, развязки копятся между историями', () => {
  const F = none(), w = newStory(4), T = w.tale; for (const id in PLACES) T.lit[id] = 1; for (const id in QUESTS) { T.q[id] = -1; T.mem.push(id); } T.party = ['yaomi', 'luna', 'reya', 'aurora']; T.items.mon = 40; T.f.luck = 5; T.f.sparWell = 1; T.f.final = 'four'; for (let i = 0; i < 20; i++) T.heard['note:village' + i] = 'village';
  const got = watch(F, {}, w, [], [0]); for (const id of ['flame', 'lamps', 'kind', 'busy', 'party', 'dawn', 'purse', 'luck', 'reader', 'broom', ...Object.keys(FEATS).filter((k) => FEATS[k].quest)]) assert.ok(got.includes(id), id); assert.ok(!got.includes('ends')); assert.deepEqual(progress(F, 'ends'), [1, 3]);
  assert.deepEqual(watch(F, {}, newStory(5), [ev('shine', { final: 'keeper', by: -1 }), ev('shine', { by: -1 })], [0]), []); assert.deepEqual(watch(F, {}, newStory(6), [ev('shine', { final: 'night', by: -1 })], [0]), ['ends']);
});
test('гостья: чужая история не считается, а то, что было при ней, — да', () => {
  const F = none(), w = newStory(4); w.ghost = true; for (const id in QUESTS) w.tale.q[id] = -1; w.tale.mem = Object.keys(QUESTS); assert.deepEqual(watch(F, {}, w, [], [1]), []); assert.deepEqual(watch(F, {}, w, [ev('quest', { id: 'pup', what: 'done', by: -1 }), ev('quest', { id: 'cats', what: 'step', by: -1 }), ev('lit', { id: 'village', by: -1 })], [1]), ['pup', 'flame']);
});
test('минута покоя: настоящий мир, героиня просто стоит; с пропуском урока отличницей не стать', () => {
  const w = newStory(8), S = {}, F = none(); w.scene = null; phase(w, 'fight'); w.later = []; w.tale.f.done = 1; const got = []; for (let i = 0; i < 4200; i++) { w.phase = 'fight'; w.later = []; step(w, [idle]); got.push(...watch(F, S, w, w.events, [0])); w.events.length = 0; } assert.ok(got.includes('still'), got.join());
  const s = yard('school'); s.school ||= {}; s.school.skips = 1; assert.deepEqual(watch(none(), {}, s, [ev('schooled')], [0]), []); s.school.skips = 0; assert.deepEqual(watch(none(), {}, s, [ev('schooled')], [0]), ['pupil']);
});
test('испорченная запись не мешает', () => { for (const bad of ['', 'x', '[]', 'null', '{"got":5,"n":{"choir":"9","ends":[1]}}']) assert.deepEqual(openFeats(bad), { got: {}, n: {} }); });
