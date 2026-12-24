// Ночные и дневные просьбы: стоят где можно, проходятся до конца, ночь уносит свои, а перед этим игра спрашивает
import test from 'node:test';
import assert from 'node:assert/strict';
import { newStory, leadOf, readSave, saveOf, tale } from '../js/story.js';
import { PLACES, placeRoom } from '../js/places.js';
import { QUESTS, talkAt } from '../js/tale.js';
import { TEXT } from '../js/text.js';
import { DUSK, GONE, turned } from '../js/dusk.js';
import { pinsOf } from '../js/road.js';
import { WHITE } from '../js/misoka.js';
import { alive, isPlayer, step } from '../js/sim.js';
import { aimsOf } from '../js/where.js';
import { act, beat, flood, idle, put, read, run, settle } from './walk.js';

const ALL = Object.values(DUSK), points = (D) => D.do.flatMap(([kind, a, b]) => (kind === 'find' || kind === 'order' || kind === 'still' ? b : kind === 'rush' ? a : kind === 'meet' ? a.map((m) => [m[1], m[2]]) : [[a, b]]));
/** Место в нужный час: ночью или днём, а всё, что здесь скажут по дороге, уже сказано. */
function at(D, light = !D.night, more = {}) {
  const T = JSON.parse(saveOf(newStory(3))), f = {}, lit = {}; if (light) { lit[D.place] = 1; if (['misoka', 'peak'].includes(D.place)) f.misoka = 'let'; if (['meadow', 'den'].includes(D.place)) f.festDone = 1; }
  Object.assign(T, { place: D.place, spot: null, lit: { ...T.lit, ...lit, ...(D.place === 'misoka' ? { misoka: 1 } : {}) }, q: { ash: -1, ...more.q }, f: { ...T.f, ...f, ...more.f }, items: { oil: 2, ...more.items }, tail: more.tail || '' }); for (const c in PLACES[D.place].camps) if (!DUSK[c]) T.camps[c] = 2;
  const w = newStory(5, readSave(JSON.stringify(T))); settle(w); w.later = w.later.filter((q) => !/^lit_/.test(q.id)); beat(w); settle(w); return w;
}
const NO = Object.assign([], { wait: true }), S = (w) => tale(w), clear = (w) => { for (const e of w.ents) if (!isPlayer(e)) e.sleep = true; };
/** Шагом до точки: вести того, кто идёт следом. */
function lead(w, x, z) {
  for (let n = 0; n < 60 * 60 && w.phase === 'fight'; n++) { const l = leadOf(w), d = Math.hypot(x - l.x, z - l.z), o = w.folk.find((q) => q.who === w.tale.tail); if (d > 1 && (!o || Math.hypot(o.x - l.x, o.z - l.z) < 5)) { l.x = l.px = l.x + (x - l.x) / d * 0.08; l.z = l.pz = l.z + (z - l.z) / d * 0.08; } step(w, [idle]); w.events.length = 0; clear(w); }
}
function finish(w, D, answer) {
  const T = w.tale, id = D.id, s0 = () => T.q[id];
  D.do.forEach(([kind, a, b, c], s) => {
    assert.equal(s0(), s, `${id}: шаг ${s}`); if (kind !== 'lead' || T.tail === id) assert.ok(aimsOf(w, id).length, `${id}: на шаге ${s} есть куда вести`);
    if (kind === 'find' || kind === 'order' || kind === 'meet') (kind === 'meet' ? a : b).forEach((_, i) => { act(w, `${id}_${s}${i}`); settle(w, 0.2); });
    if (kind === 'fight') { assert.ok(w.live[id], `${id}: враги вышли`); beat(w, id); settle(w); }
    if (kind === 'still') b.forEach(([x, z]) => { put(w, x, z); w.quiet = 1; for (let i = 0; i < 60 * (a + 2) && w.phase === 'fight'; i++) step(w, [idle]); assert.ok(T.f[Object.keys(T.f).findLast((k) => k.startsWith(id + '_' + s))], `${id}: постояла`); settle(w, 1); });
    if (kind === 'rush') { assert.ok(w.rush, `${id}: время пошло`); for (const [x, z] of a) { put(w, x, z); run(w, 0.1); } assert.ok(!w.rush); settle(w, 0.5); }
    if (kind === 'lead') { assert.equal(T.tail, id); lead(w, a, b); if (w.phase === 'story') read(w, [answer]); settle(w, 1); assert.equal(T.tail, ''); }
  });
  if (T.q[id] !== -1) { assert.equal(s0(), D.do.length, id); act(w, id, [answer]); }
  assert.equal(T.q[id], -1, `${id}: сделано`);
}
const ends = (D) => { const n = talkAt(D.id + '_end').find((l) => l?.ask)?.ask.length || 1; return Array.from({ length: n }, (_, i) => i + 1).filter((i) => !(D.miss || '').includes('abc'[i - 1])); };

test('в каждом месте есть и ночная, и дневная просьба', () => {
  const day = { village: 'roof', plain: 'hens', harbor: 'fish' };   // здесь дневные уже были
  for (const id in PLACES) { assert.ok(DUSK['n_' + id], `${id}: нет ночной`); assert.ok(DUSK['d_' + id] || QUESTS[day[id]], `${id}: нет дневной`); }
  for (const D of ALL) { const Q = TEXT.quests[D.id]; assert.ok(Q.name.length <= 26, Q.name); assert.ok(D.gone || TEXT.talks[D.id + '_after'] || ends(D).every((i) => TEXT.talks[`${D.id}_after${'abc'[i - 1]}`]), `${D.id}: нечего сказать потом`); for (const k in TEXT.talks) if (k.startsWith(D.id + '_')) for (const l of TEXT.talks[k]) assert.ok((l.text || l[1]).length <= 260, `${k}: длинно`); }
});

test('до каждого, кто просит, и до каждой точки можно дойти, и никто никому не мешает', () => {
  const FULL = 'm.d.s.t.z.l11111g.gfox.e';
  for (const place in PLACES) {
    const P = PLACES[place], [X, Z] = P.lantern, mine = ALL.filter((D) => D.place === place), others = [...P.folk.filter((o) => !/^[nd]_/.test(o.id)).map((o) => [o.x, o.z, o.id]), ...P.marks.filter((m) => !m.dusk && m.r !== -1).map((m) => [m.x, m.z, m.id])];
    for (const D of mine) for (const white of WHITE[place] && !D.night ? [false, true] : [false]) {
      const R = placeRoom(place, D.night ? 0 : 1, white, place === 'meadow' ? FULL : ''), go = flood(R, X, Z + 3);
      for (const [x, z] of [D.at, ...points(D)]) { assert.ok(!R.wet(x, z), `${D.id}: ${x},${z} в воде`); assert.ok(go(x, z, 0.8), `${D.id}: до ${x},${z} не дойти`); for (const [a, b, who] of others) assert.ok(Math.hypot(a - x, b - z) > 2.4, `${D.id}: ${x},${z} слишком близко к ${who}`); }
    }
  }
});

for (const D of ALL) test(`${TEXT.quests[D.id].name} (${D.id}): от просьбы до награды, при любом ответе`, () => {
  for (const answer of ends(D)) {
    const w = at(D), T = w.tale; put(w, D.at[0] + 6, D.at[1]); run(w, 0.2); assert.ok(D.night || T.poi[D.id], 'дневную просьбу видно на карте сразу'); assert.ok(pinsOf(w).some((p) => p[3] === D.id && p[2] === '?'));
    const had = T.boons.length, mon = T.items.mon || 0; act(w, D.id); assert.equal(T.q[D.id], 0); assert.equal(T.pin, D.id, 'за взятой просьбой сразу следят'); assert.ok(!pinsOf(w).some((p) => p[3] === D.id && p[2] === '?'));
    finish(w, D, answer); assert.ok((T.items.mon || 0) >= mon + D.mon); assert.equal(T.boons.length, had + (D.gift ? 1 : 0)); assert.equal(T.pin, ''); assert.equal(T.mem.filter((q) => q === D.id).length, 1);
    run(w, 0.5); const o = w.folk.find((q) => q.who === D.id); assert.equal(!!o, !D.gone); if (o) { act(w, D.id); assert.ok(T.heard[`${D.id}_after`] || T.heard[`${D.id}_after${'abc'[answer - 1]}`]); }
    assert.ok(readSave(saveOf(w)));
  }
});

test('ночные просьбы видны только ночью, дневные — только днём', () => {
  for (const D of ALL) { const w = at(D, D.night), here = w.folk.some((o) => o.who === D.id); assert.ok(!here, `${D.id}: не в свой час`); assert.equal(w.tale.q[D.id], D.night ? GONE : undefined, D.id); }
});

test('большой фонарь спрашивает, точно ли пора, и только если есть что потерять', () => {
  const D = DUSK.n_village, w = at(D), T = w.tale; act(w, D.id); assert.equal(T.q[D.id], 0);
  const lamp = PLACES.village.lantern, use = () => { clear(w); w.quiet = 1; put(w, lamp[0], lamp[1] + 1.8); run(w, 0.1); run(w, 1 / 60, { use: true }); };
  use(); assert.equal(w.phase, 'story'); assert.match(w.scene, /^dusk:lamp:light:n_village\+\.crane$/); const [l] = talkAt(w.scene); assert.ok(l.text.includes(`«${QUESTS[D.id].name}»`), l.text); assert.equal(l.ask.length, 2);
  read(w, NO); assert.ok(!T.lit.village, 'передумала'); assert.equal(T.items.oil, 2); assert.equal(T.q[D.id], 0); assert.ok(!Object.keys(T.heard).some((k) => k.startsWith('dusk')));
  use(); run(w, 0.4); step(w, [{ ...idle, pick: 2 }]); const said = w.events.filter((e) => e.type === 'note').map((e) => e.text); assert.ok(said.includes(TEXT.toast.nightGone(QUESTS[D.id].name)), said.join()); assert.ok(T.lit.village); assert.equal(T.items.oil, 1); assert.equal(T.q[D.id], GONE); assert.equal(T.pin === D.id, false);
  settle(w, 4); assert.ok(!w.folk.some((o) => o.who === D.id));
  // всё ночное сделано — вопроса нет
  const v = at(D, false, { q: { n_village: -1, crane: -1 } }); clear(v); v.quiet = 1; put(v, lamp[0], lamp[1] + 1.8); run(v, 0.1); run(v, 1 / 60, { use: true }); assert.ok(v.tale.lit.village);
  // не нашла — говорит, что кто-то ждёт, но не кто
  const u = at(D); act(u, 'lamp', NO); assert.ok(!u.tale.lit.village); const [q] = talkAt(`dusk:lamp:light:n_village`); assert.ok(q.text.includes(TEXT.dusk.more(1, false))); assert.ok(!q.text.includes(QUESTS[D.id].name));
});

test('«Журавлик» — ночной: днём его не взять, о нём предупреждают, а с мамой дома его можно закончить и при свете', () => {
  const D = DUSK.n_village, dark = (crane, items = {}, f = {}) => at(D, false, { q: { n_village: -1, ...(crane === undefined ? {} : { crane }) }, items, f });
  const w = dark(); act(w, 'lamp', NO); assert.ok(!w.tale.lit.village, 'ещё не взят — фонарь спрашивает'); act(w, 'mitsu'); assert.equal(w.tale.q.crane, 0); assert.equal(w.tale.items.crane, 1);
  const [l] = talkAt('dusk:lamp:light:crane+'); assert.ok(l.text.includes(`«${QUESTS.crane.name}»`)); act(w, 'lamp', [2]); assert.ok(w.tale.lit.village); assert.equal(w.tale.q.crane, GONE); settle(w, 4); assert.ok(w.folk.some((o) => o.who === 'rin'), 'О-Рин пришла на свет сама'); assert.equal(w.tale.items.crane, 1); act(w, 'rin'); assert.ok(w.tale.heard.mitsuLit); assert.equal(w.tale.items.crane, 0, 'журавлика отдали'); act(w, 'rin'); assert.ok(w.tale.heard.rin2); act(w, 'mitsu'); assert.equal(w.tale.q.fox, 0, 'у Мицу есть и другое дело');
  const v = dark(1, {}, { rinHome: 1 }); act(v, 'lamp'); assert.ok(v.tale.lit.village, 'мама дома — терять нечего'); settle(v, 4); assert.equal(v.tale.q.crane, 1); act(v, 'mitsu'); assert.equal(v.tale.q.crane, -1);
  const day = at(D, true); assert.equal(day.tale.q.crane, GONE); act(day, 'mitsu'); assert.ok(day.tale.heard.mitsuLit); assert.equal(day.tale.q.crane, GONE); assert.ok(!day.tale.f.craneLate, 'журавлика не было — о нём ни слова'); act(day, 'mitsu'); assert.equal(day.tale.q.fox, 0);
  const old = at(D, true, { q: { crane: 0 }, items: { crane: 1 } }); assert.equal(old.tale.q.crane, 0, 'в старом сохранении начатое не пропадает');
});

test('фонарь горит: появляется дневная просьба, и она на карте', () => {
  const D = DUSK.d_swamp, w = at(DUSK.n_swamp); assert.ok(!w.folk.some((o) => o.who === D.id)); const lamp = PLACES.swamp.lantern; clear(w); w.quiet = 1; put(w, lamp[0], lamp[1] + 1.8); run(w, 0.1); run(w, 1 / 60, { use: true }); run(w, 0.4); step(w, [{ ...idle, pick: 2 }]);
  assert.ok(w.events.some((e) => e.type === 'note' && e.text === TEXT.toast.dayAsk)); settle(w, 4); assert.ok(w.folk.some((o) => o.who === D.id)); assert.ok(pinsOf(w).some((p) => p[3] === D.id));
});

test('салют и уход Старого Года спрашивают так же', () => {
  const w = at(DUSK.n_meadow, false, { q: { lookup: 3 } }), S1 = S(w), fuse = PLACES.meadow.marks.find((m) => m.id === 'fuse').talk; assert.match(fuse(S1), /^dusk:salute:fuseAsk:n_meadow\.n_den$/); S1.T.q.n_meadow = S1.T.q.n_den = -1; assert.equal(fuse(S1), 'fuseAsk');
  const v = at(DUSK.n_peak, false, { q: { oldyear: 0 } }), S2 = S(v), toshi = PLACES.peak.folk.find((o) => o.id === 'toshi').talk; const id = toshi(S2); assert.match(id, /^dusk:year:toshiPeak:n_misoka\.n_peak$/); assert.equal(talkAt(id)[0].ask[1][1], 'toshiPeak'); S2.T.q.n_misoka = S2.T.q.n_peak = -1; assert.equal(toshi(S2), 'toshiPeak');
  for (const how of ['lamp', 'salute', 'year']) { const [l] = talkAt(`dusk:${how}:light:n_misoka+.n_peak+.n_den`); assert.ok(l.who && l.text.length <= 260, `${how}: ${l.text.length}`); }
});

test('порядок, время, тишина и топот: ошиблась — можно ещё раз', () => {
  let D = DUSK.d_swamp, w = at(D), T = w.tale; act(w, D.id); act(w, 'd_swamp_00'); act(w, 'd_swamp_02'); assert.ok(!T.f.d_swamp_00, 'не та лягушка: всё сначала'); finish(w, D, 1);
  D = DUSK.n_temple; w = at(D); T = w.tale; act(w, D.id); assert.ok(w.rush); put(w, ...D.do[0][1][0]); run(w, 0.1); assert.ok(T.f.n_temple_00); put(w, 0, 25); const said = run(w, w.rush.t + 0.5).filter((e) => e.type === 'note').map((e) => e.text); assert.ok(said.includes(TEXT.toast.rushLate)); assert.ok(!w.rush && !T.f.n_temple_00); assert.deepEqual(aimsOf(w, D.id), [[D.at[0], D.at[1]]], 'метка ведёт назад, к тому, кто просил'); act(w, D.id); finish(w, D, 1);
  D = DUSK.n_plain; w = at(D); T = w.tale; act(w, D.id); const [x, z] = D.do[0][2][0]; put(w, x, z); w.quiet = 1; run(w, 3); assert.ok(w.sit.t > 2.5); run(w, 0.3, { mx: 0.5 }); assert.ok(!w.sit || w.sit.t < 0.3, 'шевельнулась'); finish(w, D, 1);
  D = DUSK.n_swamp; w = at(D); T = w.tale; act(w, D.id); const m = PLACES.swamp.marks.find((q) => q.id === 'n_swamp_00'); clear(w); w.quiet = 1; put(w, m.x - 5, m.z); run(w, 0.5, { mx: 1, run: true }); assert.ok(w.hush[m.id] > 0); assert.ok(!T.f[m.id]); run(w, 3); act(w, m.id); assert.ok(T.f[m.id]);
});

test('загадки: неверный ответ не закрывает просьбу', () => {
  for (const D of ALL.filter((q) => q.miss)) { const w = at(D), T = w.tale; act(w, D.id); D.do[0][2].forEach((_, i) => { act(w, `${D.id}_0${i}`); settle(w, 0.2); }); for (const bad of D.miss) { act(w, D.id, ['abc'.indexOf(bad) + 1]); assert.equal(T.q[D.id], 1, `${D.id}: ${bad}`); } act(w, D.id, [3]); assert.equal(T.q[D.id], -1); }
});

test('кого ведут: отставшего можно позвать снова, а двоих сразу не повести', () => {
  const D = DUSK.n_hollow, w = at(D), T = w.tale; act(w, D.id); assert.equal(T.tail, D.id); run(w, 1); assert.ok(w.folk.some((o) => o.who === D.id)); S(w).tail(''); run(w, 0.5); assert.deepEqual(aimsOf(w, D.id), [[D.at[0], D.at[1]]]); const o = w.folk.find((q) => q.who === D.id); assert.deepEqual([o.x, o.z], [D.at[0], D.at[1]], 'ждёт там, откуда его повели'); act(w, D.id); assert.equal(T.tail, D.id); finish(w, D, 1);
  const v = at(D, false, { tail: 'miyu', q: { ribbon: 1 } }); act(v, D.id); assert.equal(v.tale.q[D.id], undefined); assert.equal(v.tale.tail, 'miyu');
});

test('начатую ночную просьбу свет обрывает целиком: ни врагов, ни спутника, ни часов', () => {
  let w = at(DUSK.n_hollow); act(w, 'n_hollow'); S(w).light(); run(w, 0.2); assert.equal(w.tale.tail, ''); assert.equal(w.tale.q.n_hollow, GONE);
  w = at(DUSK.n_temple); act(w, 'n_temple'); S(w).light(); assert.ok(!w.rush);
  w = at(DUSK.n_castle, false, { q: { n_castle: 0 } }); w.tale.q.n_castle = 1; S(w).camp('n_castle'); assert.ok(w.live.n_castle); S(w).light(); run(w, 0.2); assert.ok(!w.live.n_castle); assert.ok(!w.ents.some((e) => !isPlayer(e) && alive(e) && e.camp === 'n_castle')); assert.notEqual(w.tale.camps.n_castle, 1);
});

test('новое задание сразу становится тем, за которым следят', () => {
  const w = newStory(5), T = w.tale; read(w); assert.equal(T.q.ash, 0); assert.equal(T.pin, 'ash'); const S1 = S(w); S1.end('ash'); S1.begin('lamp'); S1.begin('gate'); S1.begin('diary'); assert.equal(T.pin, 'lamp', 'взяла три разом — следим за главным');
  w.time += 1; S1.begin('steel'); assert.equal(T.pin, 'steel'); S1.to('lamp', 1); assert.equal(T.pin, 'steel', 'новый шаг старого задания ничего не меняет'); w.time += 1; S1.begin('duel'); S1.end('duel'); assert.equal(T.pin, 'steel', 'взяла и тут же сделала — следим за прежним');
});

test('старое сохранение: где свет уже горит, ночных просьб нет, а дневные ждут', () => {
  const T = JSON.parse(saveOf(newStory(3))); Object.assign(T, { place: 'village', q: { ash: -1 }, lit: { village: 1, plain: 1 } }); const w = newStory(5, readSave(JSON.stringify(T))); run(w, 0.3); if (w.phase === 'story') read(w); run(w, 0.2);
  assert.equal(w.tale.q.n_village, GONE); assert.equal(w.tale.q.n_plain, GONE); assert.equal(w.tale.q.n_swamp, undefined); assert.ok(turned(S(w), 'village'));
});
