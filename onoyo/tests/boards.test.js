// Доски объявлений, которые меняются вместе с историей, и заказы, которые на них появляются позже. Запуск из папки onoyo: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, isPlayer, alive } from '../js/sim.js';
import { newStory, saveOf, readSave, tale, leadOf, seen, talkOf } from '../js/story.js';
import { PLACES, placeRoom } from '../js/places.js';
import { QUESTS, TALKS, talkAt, wordOf } from '../js/tale.js';
import { TEXT } from '../js/text.js';
import { GUST, ROOM, known, sheetOf, sheets, unread } from '../js/boards.js';
import { dip } from '../js/chores.js';
import { COOP, GOALS, HUSH, NOTICE, ROD } from '../js/spots.js';
import { drawWords } from '../js/menu.js';
import { aimsOf } from '../js/where.js';
import { act, flood, go, idle, put, read, run } from './walk.js';

/** Яоми в месте place; врагов нет. */
function there(place, more = {}) {
  const T = JSON.parse(saveOf(newStory(3))); Object.assign(T, { place, party: ['yaomi'], q: { ash: -1, ...more.q }, heard: { mate: 1, ...more.heard }, f: { part1: 1, ...more.f }, lit: more.lit || {} }); for (const k in more) if (!['q', 'heard', 'f', 'lit'].includes(k)) T[k] = more[k]; const w = newStory(5, readSave(JSON.stringify(T)));
  w.ents = w.ents.filter(isPlayer); w.live = {}; w.later = []; w.scene = null; w.phase = 'fight'; return w;
}
const purse = (w) => w.tale.items.mon || 0, later = (w, sec = 1.2) => { run(w, sec); if (w.phase === 'story') read(w); }, B = TEXT.boards, all = Object.entries(B.list).flatMap(([p, { notes }]) => notes.map((s, i) => [p, i, s]));
/** Задание сделано: награда есть, а листок после него появляется на своей доске. */
const finished = (w, id, place) => { assert.equal(w.tale.q[id], -1, `${id} сделано`); assert.ok(purse(w) > 0 && w.tale.boons.length, `${id}: награда`); w.tale.place = place; w.read = {}; const i = B.list[place].notes.findIndex((s) => s[4]?.after === id); assert.ok(i >= 0 && sheets(w, place).includes(place + i), `${id}: листок «потом»`); };

test('условия у листков понятны игре, и до каждого листка можно дочитаться', () => {
  assert.ok(all.length >= 80 && B.wind.length >= 40, 'листков много');
  for (const [p, i, [name, text, who, quest, cond]] of all) {
    assert.ok(name && text && who && name.length <= 26, `${p}${i}`); if (quest) assert.ok(QUESTS[quest], quest); if (!cond) continue; if (cond.before) { assert.ok(cond.before === 'fire' && !cond.after && !quest && !all.some(([, , s]) => s[4]?.after === `note:${p}${i}`), `${p}${i}: пропадёт вместе с важным`); continue; } const a = cond.after; assert.ok(a === 'fire' || a === 'dawn' || QUESTS[a] || (/^note:/.test(a) && TALKS[a] && a.startsWith('note:' + p) && +a.match(/\d+$/)[0] < i), `${p}${i}: «${a}»`);
  }
  for (const [name, text, who, quest] of B.wind) assert.ok(name.length <= 26 && text && who && !quest, name); assert.equal(new Set([...all.map(([, , s]) => s[1]), ...B.wind.map((s) => s[1])]).size, all.length + B.wind.length, 'одинаковых листков нет');
  for (const place in NOTICE) {   // всё сделано, всё читаем: рано или поздно на доске побывает каждый листок
    const w = there(place, { lit: { [place]: 1 }, f: { part1: 1, final: 'four' } }), met = new Set(sheets(there(place), place)); for (const [p, , [, , , quest, c]] of all) if (p === place) { if (quest) w.tale.q[quest] = 0; if (QUESTS[c?.after]) w.tale.q[c.after] = -1; }
    for (let n = 0; n < 12; n++) { w.read = {}; const L = sheets(w, place); assert.ok(L.length <= ROOM && L.length >= 5, `${place}: ${L.length}`); for (const k of L) { met.add(k); w.tale.heard['note:' + k] = place; } }
    B.list[place].notes.forEach((s, i) => assert.ok(met.has(place + i) || w.tale.q[s[3]] === -1, `${place}${i} «${s[0]}» так и не показали`));
  }
});

test('ответ на листок появляется, когда вернёшься, а не при тебе', () => {
  const w = there('snow'), i = B.list.snow.notes.findIndex((s) => s[4]?.after === 'note:snow2'), at = (k) => sheets(w, 'snow').indexOf(k) + 1; assert.ok(i > 0); act(w, 'board', [at('snow2'), 1, sheets(w, 'snow').length + 1]);
  assert.ok(known(w.tale, 'snow2') && !sheets(w, 'snow').includes('snow' + i), 'пока стоишь, доска та же'); go(w, 'pass'); go(w, 'snow'); assert.ok(sheets(w, 'snow').includes('snow' + i)); assert.ok(unread(w, 'snow'));
  const back = newStory(5, readSave(saveOf(w))); assert.ok(sheets(back, 'snow').includes('snow' + i), 'и после загрузки');
});

test('ветер меняет по листку на каждой доске, и ни один листок не висит на двух досках', () => {
  const places = Object.keys(B.list), T = there('village').tale, blown = (n) => { T.mem = Array(n * GUST).fill('ash'); return places.map((p) => sheets({ tale: T }, p).at(-1)); }, seenOn = Object.fromEntries(places.map((p) => [p, new Set()])); let first = new Set();
  for (let n = 0; n < 6; n++) { const L = blown(n); for (const k of L) { assert.match(k, /^wind\d+$/); assert.ok(!first.has(k), `${k} уже был`); first.add(k); } } assert.equal(first.size, B.wind.length);
  for (let n = 0; n < B.wind.length; n++) blown(n).forEach((k, i) => seenOn[places[i]].add(k)); const flown = places.flatMap((p) => [...seenOn[p]]); assert.equal(new Set(flown).size, flown.length, 'листок побывал на двух досках'); assert.equal(flown.length, B.wind.length, 'долетели не все');
  const w = there('village'), k = sheets(w, 'village').at(-1); act(w, 'board', [sheets(w, 'village').length, 1, sheets(w, 'village').length + 1]); assert.ok(w.tale.heard['note:' + k], 'листок от ветра читается, и с него возвращаются к доске');
});

test('гостья сети видит ту же доску, а узкий экран вмещает все листки', () => {
  const w = there('town', { lit: { town: 1 }, heard: { 'note:town4': 1, 'note:town3': 1, 'note:town5': 1 } }), id = `sheets:town:${sheets(w, 'town').join('.')}`, l = talkAt(id)[0]; assert.equal(wordOf(id, 0).board, 'town'); assert.equal(l.ask.length, l.sheets.length + 1);
  for (const [W, H] of [[46, 60], [62, 34], [104, 40], [160, 60]]) { const out = [], g = { world: w, ask: 0, taps: [], seats: [], touch: W < 70 }; w.scene = id; w.line = 0; w.phase = 'story'; w.tale.heard = {}; drawWords({ ui: { text: (x, y, s) => out.push([x, y, s]) }, g, W, H, ux: 10, uy: 20, box() {} }); assert.equal(g.taps.length, l.ask.length, `${W}×${H}: листки`); for (const t of g.taps) assert.ok(t.x >= 0 && t.x + t.w <= W * 10 + 1 && t.y >= 0 && t.y + t.h <= H * 20 + 21, `${W}×${H}: ${t.key} за краем`); }
});

test('до новых заказов можно дойти, и метка ведёт куда надо', () => {
  for (const id of ['roof', 'hens', 'fish', 'quiet', 'wall', 'wet', 'stray']) GOALS[id].forEach(([place, x, z], n) => { const P = PLACES[place], [sx, sz] = P.start || [P.lantern[0], P.lantern[1] + 3.4]; assert.ok(flood(placeRoom(place, 1), sx, sz)(x, z, 2.2), `${id}, шаг ${n}: не дойти`); });
  const reach = flood(placeRoom('plain', 1), PLACES.plain.lantern[0], PLACES.plain.lantern[1] + 3.4); for (const [x, z] of COOP.at) assert.ok(reach(x, z, 1), `курица в ${x}, ${z}`);
});

test('«Лестница»: все передают её дальше, а она у того, кто её ищет', () => {
  const w = there('village', { lit: { village: 1 }, q: { lamp: -1 } }); assert.ok(sheets(w, 'village').some((k) => sheetOf(k)[3] === 'roof')); assert.ok(!sheets(there('village'), 'village').some((k) => sheetOf(k)[3] === 'roof'), 'без огня никто не пишет');
  act(w, 'roofer'); assert.equal(w.tale.q.roof, 1); act(w, 'roofer'); assert.equal(w.tale.q.roof, 1); for (const [i, who] of ['kenta', 'tetsu', 'nobu', 'kihei'].entries()) { assert.ok(aimsOf(w, 'roof').length, who); act(w, who); assert.equal(w.tale.q.roof, i + 2, who); }
  act(w, 'roofer'); finished(w, 'roof', 'village'); act(w, 'roofer'); assert.ok(w.tale.heard.roofer2); assert.notEqual(talkOf(w, w.folk.find((o) => o.who === 'tetsu')), 'roofTetsu', 'кузнец снова говорит о своём');
});

test('«Пять кур»: шагом не догнать, а загнанная садится', () => {
  const w = there('plain', { lit: { plain: 1 }, q: { hens: 0 } }), S = tale(w); run(w, 0.2); assert.equal(w.hens.length, 5); act(w, 'oren'); assert.ok(w.tale.heard.orenHens0);
  const o0 = w.hens[0]; put(w, o0.x + 4.5, o0.z); run(w, 0.5); assert.equal(w.hens.find((o) => o.i === o0.i).st, 'peck', 'тихо стоишь — не боится');
  for (let n = 0; n < 5; n++) {
    let o = w.hens[0]; const i = o.i, R = [o.x, o.z]; put(w, o.x + 2.4, o.z); let far = 0, sat = false; for (let t = 0; t < 40 && w.hens.some((q) => q.i === i); t += STEP) { o = w.hens.find((q) => q.i === i); const h = leadOf(w), d = Math.hypot(o.x - h.x, o.z - h.z) || 1; run(w, STEP, { mx: (o.x - h.x) / d, mz: (o.z - h.z) / d, run: true }); far = Math.max(far, Math.hypot(o.x - R[0], o.z - R[1])); sat ||= o.st === 'sit'; assert.ok(Math.hypot(o.x - COOP.yard[0], o.z - COOP.yard[1]) < COOP.yard[2] + 6, 'со двора не убежит'); }
    assert.ok(S.f['hen' + i], `курица ${i} поймана`); assert.ok(far > 1.5, 'побегала'); if (w.phase === 'story') read(w);
  }
  assert.equal(w.tale.q.hens, 1); assert.equal(PLACES.plain.marks.filter((m) => /^penhen/.test(m.id) && seen(w, m)).length, 5, 'все во дворе'); act(w, 'oren'); finished(w, 'hens', 'plain');
});

test('«Начальник Порта»: рано — пугаешь, поздно — сорвалась, вовремя — улов; потом можно рыбачить дальше', () => {
  const w = there('harbor', { lit: { harbor: 1 }, q: { fish: 0 } }), cast = () => { act(w, 'rod'); assert.ok(w.rod); }, pull = () => run(w, STEP, { use: true }); act(w, 'umizo'); assert.ok(w.tale.heard.umizoFish0); assert.equal(PLACES.harbor.marks.filter((m) => m.id === 'rod').length, 1);
  cast(); run(w, 0.8); pull(); assert.ok(w.rod && w.rod.t < 0.1 && !w.tale.f.fish, 'рано'); run(w, w.rod.at + 1.1); assert.ok(w.rod && w.rod.t < 0.5 && !w.tale.f.fish, 'поздно'); put(w, 4, 18); run(w, 0.1); assert.equal(w.rod, null, 'отошла — удочка на месте');
  for (let n = 1; n < 4; n++) { cast(); while (dip(w.rod) < 1) run(w, STEP); run(w, 0.3); pull(); assert.equal(w.tale.f.fish, n); later(w); } assert.ok(w.tale.heard.fish2); assert.equal(w.tale.q.fish, 1); act(w, 'umizo'); finished(w, 'fish', 'harbor');
  const got = new Set(); for (let n = 0; n < 40; n++) { cast(); while (dip(w.rod) < 1) run(w, STEP); pull(); const was = w.tale.f.catch; later(w); got.add(was); } assert.ok(got.size >= 8, `улов разный: ${got.size}`); for (const k of got) assert.ok(TEXT.talks['catch' + k]);
});

test('«Громче всех»: шевельнулась — проиграла, выстояла — Бьорн заговорил первым', () => {
  const w = there('snow', { q: { quiet: 0 } }); act(w, 'bjorn', [2]); assert.equal(w.still, null); act(w, 'bjorn', [1]); assert.ok(w.still); assert.ok(Math.hypot(leadOf(w).x - HUSH.x, leadOf(w).z - HUSH.z) < 0.1); assert.equal(w.folk.filter((o) => o.who === 'bjorn').length, 1); run(w, 4); run(w, 0.4, { mx: 1 }); assert.equal(w.still, null); assert.equal(w.tale.q.quiet, 0); assert.equal(w.tale.f.hushOn, 0);
  run(w, 0.4); leadOf(w).hp = 1; act(w, 'bjorn', [1]); assert.ok(w.tale.heard.bjornAgain); run(w, 9.5); assert.ok(w.folk.some((o) => o.who === 'wolf'), 'волк пришёл'); run(w, 9); later(w); assert.equal(leadOf(w).hp, leadOf(w).maxHp); finished(w, 'quiet', 'snow'); run(w, 0.2); w.tale.place = 'snow'; assert.ok(w.folk.some((o) => o.who === 'wolf'), 'и остался');
});

test('«Ответ стене»: правда и тайна', () => {
  for (const [pick, how] of [[1, 'tell'], [2, 'hush']]) { const w = there('town', { q: { wall: 0 } }), m = PLACES.town.marks.find((q) => q.id === 'wallGap'); assert.ok(!seen(w, m)); act(w, 'naoki'); act(w, 'naoki'); act(w, 'wallGap'); assert.equal(w.tale.q.wall, 2); act(w, 'wallGap'); act(w, 'naoki', [pick]); assert.equal(w.tale.f.wall, how); act(w, 'naoki'); assert.ok(w.tale.heard[how === 'tell' ? 'naokiTell' : 'naokiHush']); act(w, 'wallGap'); assert.ok(w.tale.heard.wallGap2); finished(w, 'wall', 'town'); }
});

test('«Мокрые сандалии»: след ведёт к следу', () => {
  for (const [pick, how, talk] of [[1, 'in', 'kinueWetIn'], [2, 'summer', 'kinueWetSummer']]) {
    const w = there('inn', { q: { wet: 0 } }), marks = PLACES.inn.marks.filter((m) => /^wet\d/.test(m.id)); assert.equal(marks.filter((m) => seen(w, m)).length, 1); for (let i = 0; i < 4; i++) act(w, 'wet' + i); assert.equal(w.tale.q.wet, 1); assert.equal(marks.filter((m) => seen(w, m)).length, 4, 'найденные не пропадают');
    run(w, 0.1); act(w, 'soak', [pick]); assert.equal(w.tale.f.wet, how); act(w, 'kinue'); assert.ok(w.tale.heard[talk]); run(w, 0.1); act(w, 'soak'); finished(w, 'wet', 'inn'); }
});

test('«Ничья тень»: идёт следом на соляные поля, и с ней не печёт; двоих сразу не вести', () => {
  const w = there('quay', { q: { stray: 0, noon: -1 } }); act(w, 'stray', [2]); assert.equal(w.tale.tail, ''); act(w, 'stray', [1]); assert.equal(w.tale.tail, 'stray'); assert.equal(w.folk.filter((o) => o.who === 'stray').length, 1); act(w, 'stray');
  go(w, 'salt'); run(w, 25); assert.ok(!(leadOf(w).heat > 0), 'в тени прохладно'); if (w.phase === 'story') read(w); put(w, -9, 6); const o = w.folk.find((f) => f.who === 'stray'); o.x = o.px = -7; o.z = o.pz = 8; run(w, 1.5); if (w.phase === 'story') read(w); later(w); assert.equal(w.tale.tail, ''); finished(w, 'stray', 'quay'); w.tale.place = 'salt'; run(w, 0.1); act(w, 'seigo'); assert.ok(w.tale.heard.seigo1);
  const v = there('plain', { tail: 'pup', q: { pup: 1 } }); act(v, 'miyu', [1]); assert.equal(v.tale.tail, 'pup', 'щенка не бросили'); assert.ok(v.tale.heard.tailBusy);
});

test('пока темно, на доске одни листки, а у горящего фонаря другие', () => {
  for (const place in NOTICE) {
    const w = there(place), dark = sheets(w, place), own = (k, on) => B.list[place].notes.flatMap((s, i) => (s[4]?.[k] === 'fire' ? [place + i] : [])).every((id) => on.includes(id)); assert.ok(dark.length <= ROOM && own('before', dark), `${place}: темно`);
    w.tale.lit[place] = 1; const light = sheets(w, place); assert.ok(own('after', light), `${place}: светло`); assert.ok(dark.some((k) => !light.includes(k) && sheetOf(k)[4]?.before) && light.filter((k) => !dark.includes(k)).length >= 2, `${place}: доска не изменилась`);
    for (const k of dark) if (sheetOf(k)[4]?.before) assert.ok(!light.includes(k), `${k} не сняли`);
  }
});
