// Дополнения «Сотая свеча» и «Остров, где не садится солнце» и новые уголки основной земли: каждое проходится до конца, со всеми развязками
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, isPlayer, alive } from '../js/sim.js';
import { newStory, tale, leadOf, saveOf, readSave, taskOf, mainOf, rayOf } from '../js/story.js';
import { PLACES, EXTRA } from '../js/places.js';
import { QUESTS, ITEMS, STUBS, SAGAS, DO, TALKS } from '../js/tale.js';
import { BOONS } from '../js/boons.js';
import { TEXT } from '../js/text.js';
import { INN } from '../js/inn.js';
import { NOON } from '../js/noon.js';
import { WILDS } from '../js/wilds.js';
import { run, read, settle, put, beat, act, go, fly } from './walk.js';

const FIRST = ['ash', 'lamp', 'bolts', 'bells', 'gatekeeper'], SECOND = ['chains', 'name', 'wind', 'knots', 'curtain'];
/** Начать там, где основная история уже дошла до конца первой или второй части. */
function from(place, part, more = {}) {
  const w = newStory(5); read(w); const T = JSON.parse(saveOf(w)); Object.assign(T, { place, spot: null }); T.lit = Object.fromEntries(['estate', 'village', 'plain', 'swamp', 'garden', 'hollow', 'temple', ...(part > 1 ? ['harbor', 'pass', 'snow', 'theatre'] : [])].map((id) => [id, 1])); T.party = ['yaomi', 'luna', ...(part > 1 ? ['reya', 'aurora'] : [])];
  T.q = { ...Object.fromEntries([...FIRST, ...(part > 1 ? SECOND : [])].map((id) => [id, -1])), [part > 1 ? 'gates' : 'chains']: 0 }; Object.assign(T.f, { part1: 1, tomoe: 'alive', ...(part > 1 ? { part2: 1, ito: 'alive' } : {}), ...more }); T.items.oil = 0; T.camps = { tomoe: 2, ito: 2 };
  const v = newStory(5, readSave(JSON.stringify(T))); run(v, 0.3); return v;
}
const locals = (w) => w.folk.filter((o) => !/^(rest|n|d)_/.test(o.who));   // подруги у огня меняются местами, с ними отдельно; ночные и дневные просьбы — в dusk.test.js
const copy = (w, seed = 8) => newStory(seed, readSave(saveOf(w))), oil = (w) => tale(w).give('oil');
const lamp = (w) => { oil(w); act(w, 'lamp'); settle(w, 4); assert.ok(tale(w).lit(w.tale.place), `фонарь ${w.tale.place}`); };
/** Дары не выданы лишний раз, прошедшие задания оставили воспоминание, отданные вещи отданы. */
function tidy(w, X, places) {
  const S = tale(w), n = {}; for (const id of S.T.boons) { n[id] = (n[id] || 0) + 1; assert.ok(BOONS[id], `дар ${id}`); assert.ok(n[id] <= BOONS[id].max, `дар ${id} выдан лишний раз`); }
  for (const id of [...(X.main || []), ...(X.side || [])]) assert.equal(S.q(id), -1, `задание ${id}`); for (const id of places) assert.ok(S.lit(id), `фонарь ${id}`); for (const id of ['pipeS', 'bowl', 'poem']) assert.ok(!S.has(id), `${id} отдан`);
}

/** «Сотая свеча» до самого разговора с хозяином. boy — найти ли Тё, soft — как отвечать гостям. */
function candles(boy, soft) {
  const w = from('garden', 1), S = tale(w), pick = soft ? 2 : 1; assert.equal(S.q('invite'), 0, 'приглашение пришло само'); assert.equal(mainOf(S), 'chains', 'основной путь не перебит');
  put(w, -3, -PLACES.garden.half[1] + 0.6); run(w, 0.2); assert.equal(w.scene, 'innShut'); read(w); act(w, 'cho'); assert.equal(S.q('invite'), 1); go(w, 'inn'); settle(w, 1); assert.ok(S.heard('innIn')); assert.equal(S.q('invite'), 2); assert.equal(mainOf(S), 'invite', 'на дворе путь — свой');
  put(w, -PLACES.inn.half[0] + 0.6, 7); run(w, 0.2); assert.equal(w.scene, 'innFirst'); read(w); for (const f of ['soske', 'onayo', 'toda', 'kinue', 'register']) act(w, f);
  act(w, 'aoya'); assert.equal(S.q('invite'), -1); assert.equal(S.q('hundred'), 0); act(w, 'aoya'); lamp(w); act(w, 'stub1'); assert.equal(S.q('stubs'), 0); act(w, 'stub5'); if (boy) act(w, 'cho');
  // мельник: заслонки по считалке
  act(w, 'soske'); assert.equal(S.q('miller'), 1); go(w, 'mill'); settle(w, 1); act(w, 'riichi'); assert.equal(S.q('miller'), 2); act(w, 'riichi'); beat(w); act(w, 'sluice0'); act(w, 'sluice2'); assert.equal(S.f.sluice, 0, 'не по порядку — всё сначала'); assert.ok(!S.f.water);
  for (let i = 0; i < 4; i++) act(w, 'sluice' + i); settle(w, 2); assert.ok(S.f.water); assert.equal(S.q('miller'), 3); assert.ok(!w.folk.some((f) => f.who === 'riichi')); act(w, 'stub2'); if (boy) act(w, 'hideMill'); beat(w, 'dam'); lamp(w); go(w, 'inn');
  act(w, 'soske', [3]); assert.equal(S.q('miller'), 3, 'можно ответить потом'); act(w, 'soske', [pick]); assert.equal(S.q('miller'), -1); assert.equal(S.count('hundred'), 1);
  // невеста: свеча догорает, дом — лабиринт
  act(w, 'onayo'); go(w, 'bride'); settle(w, 1); assert.equal(S.q('bride'), 2); beat(w); act(w, 'veil0'); assert.ok(!S.f.hearth3, 'без свечи не зажечь'); act(w, 'dress'); assert.ok(!S.f.dress); act(w, 'candleStand'); assert.ok(w.ember > 15); run(w, 19); assert.ok(w.ember < 0, 'свеча догорела'); assert.ok(w.ents.some((e) => e.camp === 'alarm'), 'в темноте приходят служанки'); beat(w);
  for (const [i, h] of [3, 4, 5].entries()) { act(w, 'candleStand'); act(w, 'veil' + i); settle(w, 2); assert.ok(S.f['hearth' + h]); assert.ok(S.heard('veil' + i)); } assert.equal(S.q('bride'), 3); act(w, 'dressOpen'); assert.equal(S.q('bride'), 4); act(w, 'stub3'); if (boy) act(w, 'hideBride'); lamp(w); go(w, 'inn'); act(w, 'onayo', [pick]); assert.equal(S.q('bride'), -1);
  // палач: трое под ивой
  go(w, 'cross'); settle(w, 1); act(w, 'monk'); assert.ok(!S.f.wit_monk, 'пока не о чем спрашивать'); go(w, 'inn'); act(w, 'toda'); go(w, 'cross'); for (const f of ['sabu', 'monk', 'widow']) act(w, f); assert.equal(S.q('hangman'), 2); act(w, 'stub4'); assert.equal(S.q('stubs'), 1); if (boy) { act(w, 'hideCross'); assert.equal(S.q('hide'), 1); } beat(w, 'crows'); lamp(w); go(w, 'inn');
  act(w, 'toda', [1]); assert.equal(S.q('hangman'), 2, 'вор не подходит'); act(w, 'toda', [2, pick]); assert.equal(S.q('hangman'), -1); assert.equal(S.q('hundred'), 1);
  act(w, 'aoya'); act(w, 'kinue'); if (S.q('stubs') === 1) act(w, 'kinue'); assert.equal(S.q('stubs'), -1); if (S.q('hundred') === 1) act(w, 'kinue'); assert.equal(S.q('hundred'), 2); if (boy) { act(w, 'cho'); assert.equal(S.q('hide'), -1); assert.ok(S.f.choTrue); act(w, 'cho'); } act(w, 'kinue'); return w;
}
test('«Сотая свеча» проходится целиком, все три развязки', () => {
  for (const boy of [true, false]) {
    const w = candles(boy, boy), S = tale(w); assert.equal(taskOf(S, 'hundred'), QUESTS.hundred.steps[2]); act(w, 'aoya', [2]); assert.ok(!S.campOf('ao'), 'можно не спешить'); act(w, 'aoya', [1]); run(w, 0.3); if (w.phase !== 'story') { put(w, 2, -6); run(w, 0.3); } assert.equal(w.scene, 'aoIn'); read(w); assert.ok(w.arena && w.ents.some((e) => e.kind === 'ao'));
    const back = JSON.stringify(w.tale); assert.ok(back.length > 100);
    beat(w, 'ao'); run(w, 1.5); assert.equal(w.scene, 'aoOut'); const mid = w; const ends = boy ? ['tell', 'blow', 'stay'] : ['blow', 'stay'];
    // каждую развязку — на своей копии: до боя, потому что посреди разговора сохранения нет
    read(mid, [1]); assert.equal(S.f.inn, ends[0]); check(mid, ends[0], boy);
    for (const [i, end] of ends.slice(1).entries()) { const v = candles(boy, !boy); act(v, 'aoya', [1]); run(v, 0.3); if (v.phase !== 'story') { put(v, 2, -6); run(v, 0.3); } read(v); beat(v, 'ao'); run(v, 1.5); read(v, [i + 2]); assert.equal(tale(v).f.inn, end); check(v, end, boy); }
  }
  function check(w, end, boy) {
    const S = tale(w); assert.ok(!w.arena); run(w, 0.5); assert.equal(S.q('hundred'), -1); if (boy) tidy(w, INN, Object.keys(INN.places)); assert.ok(leadOf(w).boons.candle); for (const o of locals(w)) { act(w, o.who); act(w, o.who); }
    assert.equal(w.folk.some((o) => o.who === 'aoya'), end !== 'blow'); assert.equal(w.folk.some((o) => o.who === 'cho'), end !== 'blow'); const v = copy(w); assert.equal(tale(v).f.inn, end); go(v, 'mill'); act(v, 'soske'); go(v, 'inn'); go(v, 'bride'); act(v, 'onayo'); go(v, 'inn'); go(v, 'cross'); act(v, 'toda'); act(v, 'monk'); go(v, 'inn'); go(v, 'garden'); assert.ok(!v.folk.some((o) => o.who === 'cho')); assert.equal(mainOf(tale(v)), 'chains');
  }
});

/** Повернуть зеркала так, чтобы луч дошёл до башни. По дороге он упирается в пустоту и ходит по кругу — это не ломает ничего. */
function shine(w) {
  const S = tale(w), P = PLACES.salt, ends = new Set([rayOf(w.tale, P).end]), turn = (id, n) => { for (let i = 0; i < n; i++) { act(w, id); run(w, 1); if (w.phase === 'story') read(w); ends.add(rayOf(w.tale, P).end); } };
  turn('mir0', 1); turn('mir1', 1); turn('mir2', 1); assert.ok(ends.has(null), 'луч может ходить по кругу'); turn('mir2', 1); turn('mir3', 2); turn('mir4', 1); assert.ok(!S.f.lens); turn('mir4', 1); run(w, 1.5); if (w.phase === 'story') read(w); assert.ok(S.f.lens && S.heard('lensDone') && S.heard('mirrorFirst'), 'луч дошёл');
}
/** Остров до выбора у клинка. all — со всеми просьбами. */
function island(all, pot) {
  const w = from('harbor', 2), S = tale(w); assert.equal(S.q('noon'), 0, 'посланница пришла сама'); act(w, 'sigure'); assert.equal(S.q('noon'), 1); act(w, 'sigure', [2]); assert.equal(w.tale.place, 'harbor'); act(w, 'sigure', [1]); run(w, 2); assert.equal(w.tale.place, 'quay'); settle(w, 1); assert.equal(S.q('noon'), 2);
  put(w, -PLACES.quay.half[0] + 0.6, 2); run(w, 0.2); assert.equal(w.scene, 'quayFirst'); read(w); act(w, 'sigure', [1]); act(w, 'hagu'); assert.equal(S.q('sleepers'), 0); act(w, 'hagu'); act(w, 'sigure', [2]); act(w, 'jin'); act(w, 'jin'); act(w, 'fumio'); if (all) { act(w, 'yui'); act(w, 'yui'); } act(w, 'oilQuay'); beat(w, 'docks'); lamp(w);
  go(w, 'tea'); settle(w, 1); act(w, 'kohei'); act(w, 'kohei'); if (all) { act(w, 'seki'); if (S.q('teapot') === undefined) act(w, 'seki'); act(w, 'seki'); act(w, 'tome'); assert.equal(S.q('teapot'), 0); assert.ok(S.f.lu_seki); act(w, 'relicBowl'); } beat(w); lamp(w); go(w, 'quay'); if (all) { act(w, 'fumio'); assert.equal(S.q('teapot'), 1); act(w, 'fumio'); }
  go(w, 'salt'); settle(w, 1); act(w, 'maru'); act(w, 'maru'); assert.equal(S.q('sleepers'), 1); act(w, 'takuma'); go(w, 'quay'); act(w, 'hagu'); assert.equal(S.q('sleepers'), -1); assert.equal(S.q('mirrors'), 0); act(w, 'hagu'); put(w, 0, -PLACES.quay.half[1] + 0.6); run(w, 0.2); assert.equal(w.scene, 'lensShut'); read(w);
  go(w, 'salt'); act(w, 'takuma'); assert.equal(S.q('mirrors'), 1); act(w, 'takuma'); beat(w); shine(w); assert.equal(S.q('mirrors'), 2); act(w, 'takuma'); if (all) act(w, 'relicPoem'); lamp(w); go(w, 'quay'); act(w, 'hagu');
  go(w, 'palace'); settle(w, 1); assert.equal(S.q('mirrors'), -1); assert.equal(S.q('shadow'), 0); put(w, -23, -PLACES.palace.half[1] + 0.6); run(w, 0.2); assert.equal(w.scene, 'capeShut'); read(w); act(w, 'akari'); assert.equal(S.q('shadow'), 1); act(w, 'akari'); beat(w); for (const c of ['clPortrait', 'clDial', 'clHull']) act(w, c); assert.equal(S.q('shadow'), 2);
  if (all) { act(w, 'sono'); act(w, 'sono'); act(w, 'sono'); assert.ok(S.f.lu_sono); act(w, 'relicFlute'); assert.equal(S.q('relics'), 1); act(w, 'sono'); assert.equal(S.q('relics'), -1); assert.ok(S.f.relics); act(w, 'sono'); }
  act(w, 'akari', [1]); assert.equal(S.q('shadow'), 2, 'не капитан'); act(w, 'akari', [2]); assert.equal(S.q('shadow'), -1); assert.equal(S.q('lastlight'), 0); act(w, 'akari'); beat(w); lamp(w);
  if (all) { go(w, 'quay'); act(w, 'yui'); assert.equal(S.q('lullaby'), -1); act(w, 'yui'); go(w, 'tea'); act(w, 'seki', [4]); assert.equal(S.q('teapot'), 1); act(w, 'seki', [pot]); assert.equal(S.q('teapot'), -1); act(w, 'seki'); act(w, 'tome'); go(w, 'quay'); go(w, 'palace'); }
  go(w, 'cape'); settle(w, 1); assert.equal(S.q('lastlight'), 1); return w;
}
test('остров проходится целиком, все развязки', () => {
  const ends = [['bye', 1, 'kage', true], ['set', 2, 'hagu', true, 1], ['keep', 3, 'kage', true], ['keep', 1, 'kage', false], ['set', 2, 'hagu', false, 2]], ready = [island(true, 1), island(true, 2), island(true, 3), island(false), island(false)];
  for (const [i, [end, pick, foe, all, mercy]] of ends.entries()) {
    const w = ready[i], S = tale(w); act(w, 'dusk', [all ? 4 : 3]); assert.equal(S.f.way, undefined, 'можно подумать'); act(w, 'dusk', [pick]); assert.equal(S.f.way, end); assert.equal(S.q('lastlight'), 2); settle(w, 0.4); assert.ok(S.heard(foe === 'hagu' ? 'haguIn' : end === 'bye' ? 'kageInBye' : 'kageIn'), 'бой начинается сразу, со слов'); assert.ok(w.arena); assert.ok(w.ents.some((e) => e.kind === foe));
    beat(w, foe); run(w, 1.5); read(w, [mercy || 1]); run(w, 0.4); assert.equal(S.f.noon, end); assert.equal(S.q('lastlight'), -1); assert.ok(!w.arena); if (all) tidy(w, NOON, ['quay', 'tea', 'salt', 'palace']); assert.equal(S.has('zakat'), end !== 'keep'); assert.ok(leadOf(w).boons[end === 'keep' ? 'noonlight' : 'sunset']); if (foe === 'hagu') assert.equal(S.f.hagu, mercy === 1 ? 'alive' : 'dead');
    if (end === 'keep') act(w, 'dusk'); if (end === 'bye') act(w, 'akari'); lamp(w); const v = copy(w); go(v, 'palace'); for (const o of locals(v)) { act(v, o.who); act(v, o.who); } go(v, 'quay'); for (const o of locals(v)) if (o.who !== 'sigure') { act(v, o.who); act(v, o.who); } go(v, 'tea'); for (const o of locals(v)) act(v, o.who); go(v, 'quay'); go(v, 'salt'); for (const o of locals(v)) act(v, o.who); go(v, 'quay');
    act(v, 'sigure', [1]); run(v, 2); assert.equal(v.tale.place, 'harbor'); act(v, 'sigure', [2]); assert.equal(mainOf(tale(v)), 'gates');
  }
});
test('соль: на солнце жжёт, под навесом отпускает, большой фонарь прохладен', () => {
  const w = from('salt', 2, {}), l = leadOf(w); if (w.phase === 'story') read(w); settle(w, 1); w.ents = w.ents.filter(isPlayer); w.live = {}; const hp = leadOf(w).hp; put(w, 0, 24); const ev = run(w, 40); assert.ok(ev.some((e) => e.type === 'scorch') && leadOf(w).hp < hp, 'на солнце теряет жизнь'); assert.ok(alive(l));
  put(w, -9, 4); run(w, 20); assert.ok((leadOf(w).heat || 0) < 0.05, 'в тени остывает'); const now = leadOf(w).hp; run(w, 20); assert.equal(leadOf(w).hp, now); oil(w); act(w, 'lamp'); settle(w, 4); const lit = leadOf(w).hp; assert.ok(lit > now, 'у огня возвращаются силы'); put(w, 0, 24); run(w, 40); assert.equal(leadOf(w).hp, lit, 'при большом огне жары нет');
});

test('источники, поле мечей и змей Дайки проходятся целиком', () => {
  for (const other of [false, true]) {
    let w = from('village', 1), S = tale(w); act(w, 'kid'); assert.equal(S.q('kite'), 0); act(w, 'kid'); go(w, 'plain'); beat(w); act(w, 'scrapPlain'); go(w, 'swamp'); go(w, 'springs'); settle(w, 1);
    act(w, 'yume'); assert.equal(S.q('tub'), 0); act(w, 'yume'); beat(w, 'source'); assert.equal(S.q('tub'), 1); act(w, 'yume'); act(w, 'boulder'); assert.equal(S.q('tub'), 2); act(w, 'yume'); assert.equal(S.q('tub'), -1); act(w, 'yume');
    act(w, 'zenkichi'); act(w, 'zenkichi'); beat(w); for (const i of [0, 1, 2]) act(w, 'towel' + i); assert.equal(S.q('towels'), 1); act(w, 'zenkichi'); beat(w); act(w, 'macaque', [other ? 2 : 1]); assert.equal(S.f.towel, other ? 'take' : 'give'); act(w, 'macaque1'); act(w, 'zenkichi'); assert.equal(S.q('towels'), -1); act(w, 'zenkichi'); act(w, 'scrapSprings'); lamp(w);
    w = copy(w); S = tale(w); for (const to of ['swamp', 'plain', 'hollow', 'temple']) go(w, to); go(w, 'swords'); settle(w, 1); act(w, 'gensai'); act(w, 'gensai'); beat(w); act(w, 'hei'); assert.equal(S.q('whowon'), 0); act(w, 'hei'); act(w, 'bun'); assert.equal(S.q('whowon'), 1); act(w, 'hei', [4]); assert.equal(S.q('whowon'), 1); act(w, 'bun', [other ? 2 : 1]); assert.equal(S.q('whowon'), -1); run(w, 0.2); act(w, 'hei'); act(w, 'bun');
    for (const i of [0, 1, 2]) act(w, 'steel' + i); assert.equal(S.q('nameless'), 1); act(w, 'gensai'); act(w, 'steelKeep', [3]); assert.equal(S.q('nameless'), 1); act(w, 'steelKeep', [other ? 1 : 2]); assert.equal(S.q('nameless'), -1); assert.ok(leadOf(w).boons[other ? 'nameless' : 'calmsteel']); act(w, 'gensai'); act(w, 'scrapSwords'); assert.equal(S.q('kite'), 1); lamp(w);
    for (const to of ['temple', 'hollow', 'plain', 'village']) go(w, to); act(w, 'kid'); assert.equal(S.q('kite'), 2); fly(w); assert.equal(S.q('kite'), -1); act(w, 'kid'); assert.ok(leadOf(w).boons.kite); tidy(w, { side: [...Object.keys(WILDS.need), 'tub'] }, ['springs', 'swords']);
  }
  const w = from('temple', 1, { tomoe: undefined }); w.tale.camps.tomoe = 1; put(w, 17, -PLACES.temple.half[1] + 0.6); run(w, 0.2); if (w.scene !== 'swordsShut') assert.equal(w.scene, 'tomoeIn');
});

test('в дополнениях всё на месте: награды, предметы, огарки', () => {
  for (const k in SAGAS) for (const id of [...SAGAS[k].main, ...SAGAS[k].side]) { assert.ok(QUESTS[id], id); assert.equal(QUESTS[id].saga, k); } for (const k in SAGAS) assert.ok(TEXT.journal.sagas[k] && TEXT.journal.areas[k]);
  const code = EXTRA.map((X) => Object.values(X.deeds).join('\n')).join('\n'); for (const [, list] of code.matchAll(/S\.end\('\w+', \[([^\]]*)\]/g)) for (const [, id] of list.matchAll(/'(\w+)'/g)) assert.ok(BOONS[id], `дар ${id}`); for (const [, id] of code.matchAll(/S\.(?:give|take)\('(\w+)'/g)) assert.ok(ITEMS[id], `предмет ${id}`); for (const [, id] of code.matchAll(/S\.(?:begin|end|to)\('(\w+)'/g)) assert.ok(QUESTS[id], `задание ${id}`);
  assert.equal(STUBS.length, 5); for (const X of EXTRA) for (const id in X.deeds) assert.ok(DO[id] && TALKS[id], id); for (const X of EXTRA) for (const id in X.places) assert.ok(PLACES[id]); void STEP;
});
