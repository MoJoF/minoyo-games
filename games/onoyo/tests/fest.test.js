// «Все смотрят вверх»: тележка, обозы и Гомбэй, домик с данго, сто фонарей, барабан, стол Дзэнкити, салют и пять просьб Тёплого луга.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEP, dist, isPlayer, step } from '../js/sim.js';
import { newStory, tale, leadOf, saveOf, readSave, mainOf } from '../js/story.js';
import { PLACES, placeRoom } from '../js/places.js';
import { roomOf } from '../js/level.js';
import { QUESTS } from '../js/tale.js';
import { TEXT } from '../js/text.js';
import { FEST, KIN, festTalk, grown, isFest } from '../js/fest.js';
import { BEAT, FULL, NOTES, PEGS, ROWS, aimAt, busy } from '../js/festplay.js';
import { BALLS, PACE, TOPS, beatAt, guestOf, orderOf, potOf } from '../js/dango.js';
import { GARLANDS, SUMMER, lampAt } from '../js/festdraw.js';
import { FAR, FORMS, TINTS, burstsOf, programOf, shellOf, watchAt } from '../js/sky.js';
import { createHost, createGuest, pack, snapshot, unpack } from '../js/coop.js';
import { idle, run, read, settle, put, beat, act, flood, go } from './walk.js';

/** Серебряная равнина с горящим фонарём: Нацу уже ищет помощников. */
function start(more = {}, mates) {
  const w = newStory(5); read(w); const T = JSON.parse(saveOf(w)); Object.assign(T, { place: 'plain', spot: null, lit: { estate: 1, village: 1, plain: 1, hollow: 1, swamp: 1, springs: 1 }, party: ['yaomi'], camps: {} }); T.q = { ash: -1, lamp: -1, bolts: -1, bells: 0 }; T.heard = { tetsu0: 1, goro0: 1, mitsu0: 1, zenkichi0: 1, den0: 1, yume0: 1, kiku0: 1, umizo0: 1 }; Object.assign(T.f, more); const v = newStory(5, readSave(JSON.stringify(T)), mates ? { mates } : undefined); run(v, 0.3); if (v.phase === 'story') read(v); return v;
}
const move = (w, place) => { const T = JSON.parse(saveOf(w)); T.place = place; T.spot = null; const v = newStory(9, readSave(JSON.stringify(T))); for (let i = 0; i < 3; i++) settle(v, 1); return v; };
const props = (w) => roomOf(w.room).props;
const cart = (w) => { act(w, 'festCart', [1]); settle(w, 3); };

/** Играть за прилавком без ошибок. bad — нарочно путать цвета и соусы. */
function cook(w, bad = 0) {
  let t = 0, slips = bad; for (; w.dango && t < 400; t += STEP) {
    const G = w.dango, h = leadOf(w), c = G.cook[h.player] || {}, q = guestOf(G), inp = { ...idle }, tick = Math.round(t / STEP) % 6 === 0;
    if (c.job === 'roll') inp.next = c.t > 0.3 && beatAt(c.t) * PACE < 0.02; else if (c.job === 'boil') inp.next = tick; else if (c.job === 'goat') inp.next = tick; else if (tick && q && c.job === 'pick') { const O = orderOf(q.who).balls; inp.pick = O === 'any' ? 1 : BALLS.findIndex((b) => b[0] === O[c.got.length]) + 1; if (slips > 0) { slips--; inp.pick = inp.pick % 3 + 1; } } else if (tick && q && c.job === 'top') inp.pick = TOPS.indexOf(orderOf(q.who).top) + 1;
    step(w, [inp]); w.events.length = 0; if (w.phase === 'story') read(w); assert.ok(h.hint == null, 'за прилавком подсказок нет');
  }
  assert.ok(t < 400, 'смена кончается'); if (w.phase === 'story') read(w); settle(w, 0.6); return t;
}
/** Танец: hit(n) — бить ли по n-й доле вовремя. */
function drum(w, hit = () => true) { let n = 0, t = 0; for (; w.drum && t < 60; t += STEP) { const D = w.drum, now = n < NOTES.length && D.t + STEP >= NOTES[n]; step(w, [{ ...idle, next: now && hit(n) }]); if (now) n++; w.events.length = 0; } assert.ok(t < 60, 'танец кончается'); settle(w, 0.6); }

test('весь праздник от тележки до салюта: каждое дело двигает задание, метка всегда права', () => {
  let w = start(), S = tale(w); assert.equal(S.q('list'), 0, 'Нацу ждёт у фонаря равнины'); act(w, 'nacu'); assert.equal(S.q('list'), 1); cart(w); assert.equal(w.tale.place, 'meadow'); S = tale(w); assert.ok(S.heard('festIn')); assert.equal(S.q('list'), 2); assert.equal(w.room.lit, false, 'на лугу пока темно');
  for (const id of ['fsPodium', 'fsPole', 'fsHouse']) act(w, id); assert.equal(S.q('list'), 3); act(w, 'nacu'); run(w, 0.3); assert.equal(S.q('list'), -1); assert.equal(S.q('hauls'), 0); assert.ok(S.lit('meadow'), 'фонарь луга загорается без масла'); assert.equal(mainOf(S), 'hauls', 'на лугу свой путь');
  // три обоза: в знакомых местах, в любом порядке
  for (const [place, id, n] of [['plain', 'haul1', 1], ['hollow', 'haul2', 2], ['swamp', 'haul3', 3]]) { w = move(w, place); S = tale(w); const c = PLACES[place].camps[id]; put(w, c.x + 5, c.z + 5); run(w, 0.4); assert.ok(w.ents.some((e) => e.camp === id), `${id}: разбойники на месте`); beat(w, id); settle(w, 1.5); assert.equal(S.count('hauls'), n); assert.ok(S.heard('haulBack' + n)); }
  assert.equal(S.q('hauls'), 1); w = move(w, 'meadow'); S = tale(w); act(w, 'nacu'); go(w, 'den'); settle(w, 1); assert.ok(S.heard('denIn')); for (const id of ['gonta', 'teppei', 'shizo', 'denLamps', 'denPoster']) act(w, id);
  put(w, -4, -4); run(w, 0.6); if (w.phase === 'story') read(w); assert.ok(S.heard('gomIn')); const boss = w.ents.find((e) => e.kind === 'gombei'); assert.ok(boss, 'Гомбэй выходит'); beat(w, 'gombei'); run(w, 2.5); read(w, [1]); settle(w, 1); assert.equal(S.f.gang, 'in'); assert.equal(S.q('hauls'), -1); assert.equal(S.q('dango'), 0); assert.ok(S.lit('den'));
  go(w, 'meadow'); settle(w, 1); assert.ok(S.heard('backWith_in'));
  // домик: первая смена учит, потом коза, потом все сразу
  const before = props(w).length, coins = w.tale.items.mon || 0; act(w, 'toyo'); run(w, 0.2); assert.ok(w.dango, 'первая смена'); cook(w); assert.equal(S.q('dango'), 1); assert.ok(props(w).some((p) => p[0] === 'dangohouse'), 'ставни подняты'); assert.ok(props(w).length > before);
  act(w, 'counter'); cook(w); assert.equal(S.q('dango'), 2); act(w, 'toyo'); cook(w); assert.equal(S.q('dango'), -1); assert.ok(S.heard('dangoOld'), 'старик приходит последним'); assert.ok((w.tale.items.mon || 0) > coins + 20, 'за данго платят'); assert.ok(props(w).some((p) => p[0] === 'feststall'), 'выросли лавки');
  // светлячки: шагом собрать, шагом отнести
  assert.equal(S.q('lamps'), 0); act(w, 'nacu', [1]); assert.equal(S.q('lamps'), 1); run(w, 0.1); assert.ok(w.flies.length >= 5 * FULL / 3);
  for (let i = 0; i < ROWS.length; i++) { for (let n = 0; n < FULL; n++) { const o = w.flies.find((q) => q.st === 'fly'); if (!o) { run(w, 21); n--; continue; } put(w, o.x + 0.4, o.z); run(w, 0.05); } assert.equal(w.carry[leadOf(w).player], FULL); put(w, ROWS[i][0] + 1, ROWS[i][1] + 1); run(w, 0.1); assert.equal(S.f['row' + i], FULL); assert.equal(S.count('lamps') || i + 1, i + 1); }
  settle(w, 0.4); assert.equal(S.q('lamps'), 2); act(w, 'nacu', [1]); if (w.phase === 'story') read(w); assert.equal(S.q('lamps'), -1); assert.equal(S.f.sign, 'fox'); run(w, 0.2); assert.ok(props(w).some((p) => p[0] === 'festgate' && p[3] === 'fox')); assert.equal(props(w).filter((p) => p[0] === 'festlamps' && p[4]).length, 5);
  // барабан: башня вырастает, танец надо доиграть
  act(w, 'goro'); act(w, 'ram'); act(w, 'nacu', [2]); assert.equal(S.q('drum'), 1); assert.equal(S.f.ram, 'tower'); run(w, 0.2); assert.ok(props(w).some((p) => p[0] === 'yagura')); act(w, 'bigDrum', [1]); run(w, 0.2); assert.ok(w.drum); drum(w, (n) => n > 8); assert.equal(S.q('drum'), 1, 'все сбились'); assert.ok(S.heard('drumLost')); act(w, 'bigDrum', [1]); run(w, 0.1); drum(w); assert.equal(S.q('drum'), -1); assert.equal(S.f.drumBest, NOTES.length);
  // «Сал…, большой»
  assert.equal(S.q('sal'), 0); act(w, 'nacu'); w = move(w, 'springs'); S = tale(w); act(w, 'zenkichi'); assert.equal(S.q('sal'), 1); act(w, 'salBlue'); w = move(w, 'swamp'); act(w, 'salGreen'); w = move(w, 'village'); S = tale(w); act(w, 'tetsu'); assert.equal(S.count('sal'), 3); assert.equal(S.q('sal'), 2); w = move(w, 'meadow'); S = tale(w); act(w, 'zenkichi'); assert.equal(S.q('sal'), 3);
  act(w, 'zenTable', [1, 2, 3, 4, 1, 5]); assert.equal(S.q('sal'), -1); assert.equal(S.q('lookup'), 0); const shells = S.f.shells.split('/').map(shellOf); assert.equal(shells.length, 3); assert.notEqual(S.f.shells, '');
  // вечер, гости и салют
  act(w, 'nacu'); assert.equal(S.q('lookup'), 1); run(w, 0.3); const guests = w.folk.filter((o) => KIN.some((k) => k.id === o.who)); assert.ok(guests.length >= 9, `гостей ${guests.length}`); for (const o of guests.slice(0, 3)) act(w, o.who); assert.equal(S.q('lookup'), 2); act(w, 'nacu', [3]); assert.equal(S.f.beside, 'gang'); assert.equal(S.q('lookup'), 3);
  act(w, 'fuse', [1]); run(w, 0.2); assert.ok(w.show, 'показ начался'); let t = 0; while (w.show && t < 120) { run(w, 0.5); t += 0.5; } assert.ok(t > 25 && t < 90, `показ идёт ${t} с`); settle(w, 1); if (w.phase === 'story') read(w); assert.equal(S.q('lookup'), -1); assert.ok(S.heard('after_gang')); assert.ok(S.heard('listBack')); assert.ok(S.f.festDone); assert.ok(w.tale.boons.includes('summer'));
  act(w, 'nacu'); cart(w); assert.equal(w.tale.place, 'plain'); run(w, 0.3); assert.ok(!w.tale.f.fest, 'гости расходятся'); act(w, 'festCart', [1]); settle(w, 3); assert.equal(w.tale.place, 'meadow');
});

/** Луг, где уже всё построено: q — задания, f — что ещё решено. */
function meadow(q = {}, f = {}, more = {}, mates) {
  const T = JSON.parse(saveOf(start())); Object.assign(T, { place: 'meadow', spot: null, lit: { ...T.lit, meadow: 1, den: 1 }, ...more }); T.q = { ash: -1, lamp: -1, bolts: 0, list: -1, hauls: -1, dango: -1, lamps: -1, drum: -1, sal: -1, lookup: 0, ...q }; Object.assign(T.heard, { festIn: 1, denIn: 1, backWith_in: 1, backWith_out: 1, springsIn: 1 }); Object.assign(T.f, { dangoOpen: 1, gang: 'in', lampTone: 'red', sign: 'moon', ram: 'gate', ...Object.fromEntries(ROWS.map((_, i) => ['row' + i, FULL])), ...f });
  const w = newStory(11, readSave(JSON.stringify(T)), mates ? { mates } : undefined); for (let i = 0; i < 2; i++) settle(w, 1); return w;
}
/** Вести сачок к рыбке: медленно и ровно. */
function fish(w) { let t = 0; for (; w.scoop && t < 90; t += STEP) { const G = w.scoop, f = G.fish.find((q) => q.gold), dx = f.x - G.x, dz = f.z - G.z, d = Math.hypot(dx, dz) || 1, v = Math.min(0.5, d * 3); step(w, [{ ...idle, mx: dx / d * v, mz: dz / d * v, next: d < 0.1 && G.rest <= 0 }]); w.events.length = 0; } settle(w, 0.6); }
function toss(w, peg) { let t = 0; for (; w.toss && t < 90; t += STEP) { const G = w.toss; step(w, [{ ...idle, next: !G.fly && G.rest <= 0 && Math.abs(aimAt(G.t + STEP) - PEGS[peg]) < 0.03 }]); w.events.length = 0; } settle(w, 0.6); }

test('просьбы луга: пять масок, три желания, золотая рыбка, честные кольца и обрывки', () => {
  let w = meadow(), S = tale(w); act(w, 'maskStall'); assert.equal(S.q('fmasks'), 0); for (const id of ['fmFox', 'fmOni', 'goat']) act(w, id); go(w, 'den'); act(w, 'fmCat'); go(w, 'meadow'); w = move(w, 'springs'); S = tale(w); act(w, 'fmZen'); assert.equal(S.q('fmasks'), 1); w = move(w, 'meadow'); S = tale(w); act(w, 'maskStall', [4]); assert.equal(S.q('fmasks'), -1); assert.ok(w.tale.boons.includes('hooks')); assert.equal(S.f.wear, 'goat', 'маска остаётся на лице'); act(w, 'maskStall', [6]); assert.equal(S.f.wear, '');
  act(w, 'bamboo'); assert.equal(S.q('wishes'), 0); act(w, 'genta', [1]); go(w, 'den'); act(w, 'pillow'); go(w, 'meadow'); act(w, 'toyo'); act(w, 'ei'); assert.ok(!S.f.wish0, 'про козу не смешно'); act(w, 'genta', [2]); assert.deepEqual(['wish0', 'wish1', 'wish2'].filter((k) => !S.f[k]), []); assert.equal(S.q('wishes'), -1); act(w, 'bamboo');
  act(w, 'sota'); assert.equal(S.q('koi'), 0); act(w, 'fishTub', [1]); run(w, 0.1); assert.ok(w.scoop); for (let i = 0; i < 60 * 30 && w.scoop; i++) { step(w, [{ ...idle, mx: i % 50 < 25 ? 1 : -1, run: true }]); w.events.length = 0; } settle(w, 0.5); assert.ok(S.heard('koiLost'), 'рывками сачок рвётся'); assert.equal(S.q('koi'), 0); for (let i = 0; i < 5 && S.q('koi') === 0; i++) { act(w, 'fishTub', [1]); run(w, 0.1); fish(w); } assert.equal(S.q('koi'), -1, 'медленно — поймала');
  act(w, 'gombei', [1]); assert.equal(S.q('rings'), 0); if (!w.toss) act(w, 'ringStall', [1]); run(w, 0.1); assert.ok(w.toss); toss(w, 1); assert.equal(S.q('rings'), 1, 'кольцо съехало'); for (const id of ['rgRing', 'rgPeg', 'rgPrize']) act(w, id); assert.equal(S.q('rings'), 2); act(w, 'gombei', [1]); assert.equal(S.q('rings'), 2); act(w, 'gombei', [2]); assert.equal(S.q('rings'), -1); const mon = S.purse(); act(w, 'ringStall', [1]); run(w, 0.1); toss(w, 0); assert.ok(S.purse() > mon, 'за боковые колышки платят');
  for (const id of ['scrap0', 'scrap1', 'scrap2']) act(w, id); go(w, 'den'); act(w, 'scrap3'); assert.equal(S.q('scraps'), 1); go(w, 'meadow'); act(w, 'nacu'); assert.equal(S.q('scraps'), -1); assert.ok(S.f.goatForm); const table = festTalk(`shell:0:g:${S.f.shells || 'heart.gold.1/ring.blue.1/star.mix.1'}`)[0]; assert.ok(table.ask.length === 5); let id = 'shell:0:g:heart.gold.1/ring.blue.1/star.mix.1', forms = new Set(); for (let i = 0; i < 9; i++) { forms.add(shellOf(id.split(':')[3].split('/')[0]).form); id = festTalk(id)[0].ask[0][1]; } assert.ok(forms.has('goat'), 'коза на столе — только с обрывками');
  let plain = 'shell:0::heart.gold.1/ring.blue.1/star.mix.1'; for (let i = 0; i < 9; i++) { assert.notEqual(shellOf(plain.split(':')[3].split('/')[0]).form, 'goat'); plain = festTalk(plain)[0].ask[0][1]; }
});

test('прогнала шайку — праздник всё равно будет, и их ещё можно позвать', () => {
  const w = meadow({}, { gang: 'out' }), S = tale(w); assert.ok(!w.folk.some((o) => o.who === 'gombei' && o.x > -20)); act(w, 'ringStall'); assert.equal(S.q('rings'), undefined); act(w, 'gombei', [1]); assert.equal(S.f.gang, 'in'); run(w, 0.4); assert.ok(w.folk.some((o) => o.who === 'gombei' && o.x > -20), 'встал за лавку');
});

test('на каждой ступени луга до всего можно дойти, и никто не стоит в стене', () => {
  const stages = [{ q: { list: 2, hauls: undefined, dango: undefined, lamps: undefined, drum: undefined, sal: undefined, lookup: undefined }, f: { dangoOpen: 0, lampTone: '', sign: '', ram: '', row0: 0, row1: 0, row2: 0, row3: 0, row4: 0 } }, { q: { dango: 1, lamps: undefined, drum: undefined, sal: undefined, lookup: undefined }, f: { lampTone: '', sign: '', ram: '' } }, { q: { lamps: 1, drum: undefined, sal: undefined, lookup: undefined }, f: { sign: '', ram: '', row0: 0 } }, { q: { drum: 0, sal: undefined, lookup: undefined }, f: { ram: '' } }, { q: { sal: 3, lookup: undefined } }, { q: { lookup: 1 }, f: { fest: 1 } }, { q: { lookup: 3 }, f: { fest: 1, beside: 'gang' } }, { q: { lookup: 3 }, f: { fest: 1, beside: 'toyo' } }, { q: { lookup: -1 }, f: { fest: 1, festDone: 1 } }, { q: { lookup: -1, fmasks: 0, wishes: 0, rings: 1 }, f: { festDone: 1, gang: 'out' } }], codes = new Set();
  for (const { q, f } of stages) { const w = meadow(q, f), S = tale(w), R = roomOf(w.room); codes.add(grown(S)); const ok = flood(R, 0, 26.4); for (const o of w.folk) assert.ok(ok(o.x, o.z, 1.7), `${grown(S)}: до ${o.who} (${o.x}, ${o.z}) не дойти`); for (const m of PLACES.meadow.marks) if (!m.when || m.when(S)) assert.ok(ok(m.x, m.z, m.r > 0 ? m.r : 2.4), `${grown(S)}: до ${m.id} не дойти`); const [lx, lz] = PLACES.meadow.lantern; assert.ok(ok(lx, lz, 2.4)); for (const [x, z] of ROWS) assert.ok(ok(x, z, 2.2)); }
  assert.ok(codes.size >= 6, [...codes].join(' ')); const R = placeRoom('den', 1), ok = flood(R, 22, 8); for (const o of [...PLACES.den.folk, ...PLACES.den.marks]) assert.ok(ok(o.x, o.z, o.r || 1.7), `лагерь: ${o.id}`);
});

test('ни один разговор луга не потерян: каждый кто-нибудь да скажет', () => {
  const file = (f) => readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), text = file('text'), ids = [...text.slice(text.indexOf('«ВСЕ СМОТРЯТ ВВЕРХ»')).matchAll(/^    (\w+): \[/gm)].map((m) => m[1]).filter((id) => TEXT.talks[id]), said = new Set([...(file('fest') + file('festplay') + file('dango') + file('chores')).matchAll(/'(\w+)'/g)].map((m) => m[1])); assert.ok(ids.length > 150, `${ids.length} разговоров`);
  for (const t of Object.values(TEXT.talks)) for (const l of t) for (const [, to] of l.ask || []) said.add(to); for (const o of KIN) said.add('gu_' + o.id); for (const k of ['nacu', 'toyo', 'gang', 'team', 'alone']) said.add('with_' + k).add('after_' + k); for (const k of ['gate', 'tower', 'house']) said.add('ram_' + k); for (const n of [1, 2, 3]) said.add('shiftEnd' + n).add('haulBack' + n); for (const k of ['in', 'out']) said.add('backWith_' + k);
  assert.deepEqual(ids.filter((id) => !said.has(id) && !/^rest_/.test(id)), [], 'этого никто не говорит'); for (const o of KIN) assert.ok(TEXT.talks['gu_' + o.id], o.id); for (const id of [...FEST.main, ...FEST.side]) { assert.ok(QUESTS[id], id); } assert.equal(FEST.main.length + FEST.side.length, 12);
});

test('домик: заказы исполнимы, разварилось — баран, проспала козу — минус палочка, ошибки не страшны', () => {
  for (const k of Object.keys(TEXT.fest.guests)) { const O = orderOf(k); assert.ok(O.balls === 'any' || /^[pwg]{3}$/.test(O.balls), k); assert.ok(TOPS.includes(O.top)); const g = TEXT.fest.guests[k]; assert.ok(g.ask && g.name && g.bye && g.chat, k); }
  const w = meadow(), S = tale(w); act(w, 'counter', [1]); run(w, 0.1); assert.equal(w.dango.shift, 'free'); cook(w, 5); assert.ok(S.f.stallBest > 0); const served = S.f.stallServed;
  act(w, 'counter', [1]); let up = 0, stolen = 0, t = 0; for (; w.dango && t < 60; t += STEP) { const G = w.dango, c = G.cook[0] || {}; step(w, [{ ...idle, next: c.job === 'roll' && beatAt(c.t) * PACE < 0.02 && c.t > 0.3 }]); up = Math.max(up, G.ram); stolen ||= G.goat?.hits === 9; w.events.length = 0; } assert.ok(up > 0, 'баран доел'); assert.ok(stolen, 'коза ушла не с пустыми копытами'); run(w, STEP, { skip: true }); settle(w, 0.5); assert.ok(!w.dango); assert.equal(S.f.stallServed, served, 'ушла раньше — просто ушла'); assert.ok(S.heard('dangoLeft'));
});

test('светлячки не любят бега, фонарь можно зажечь только у своего столбика', () => {
  const w = meadow({ lamps: 1, drum: undefined, sal: undefined, lookup: undefined }, { sign: '', ram: '', ...Object.fromEntries(ROWS.map((_, i) => ['row' + i, 0])) }), S = tale(w), h = leadOf(w); run(w, 0.1); const o = w.flies[0]; put(w, o.x + 5, o.z); h.f = -Math.PI / 2; run(w, 0.9, { run: true, mx: -1 }); assert.equal(o.st, 'hid', 'от бега прячутся'); assert.ok(!w.carry[0]);
  const b = w.flies.find((q) => q.st === 'fly'); put(w, b.x, b.z); run(w, 0.05); assert.equal(w.carry[0], 1); put(w, 0, 8); run(w, 2.4, { run: true, mz: 1 }); assert.equal(w.carry[0], 0, 'на бегу рой улетает'); assert.equal(S.count('lamps'), 0);
  for (let i = 0; i < 5; i++) { const L = GARLANDS[i]; assert.deepEqual(L[0], ROWS[i]); for (let n = 0; n < 20; n++) assert.ok(lampAt(i, n)[1] > 2.3, 'под фонарём можно пройти'); } assert.equal(5 * 20, 100);
});

test('салют: всё видно в кадре, далеко показывают только знакомых, из трёх зарядов собирается что угодно', () => {
  for (const form of FORMS) for (const tint of TINTS) for (const n of [1, 2, 3]) assert.ok(burstsOf({ ...shellOf(`${form}.${tint}.${n}`), t: 0, x: 0, h: 20, z: -44 }).length >= n);
  const w = meadow({ lookup: 3 }, { fest: 1 }, { lit: { estate: 1, village: 1, plain: 1, harbor: 1, pass: 1, meadow: 1, den: 1 } }); act(w, 'fuse', [1]); run(w, 0.2); assert.ok(w.show); for (const i of w.show.far) assert.ok(tale(w).heard(FAR[i].id + '0') || tale(w).heard(FAR[i].id), FAR[i].id); assert.ok(w.show.far.length >= 1); const P = programOf(w.show); for (let t = 0; t < P.end; t += 0.5) { const c = watchAt(w.show, t, { x: 0, z: -18 }, 1.7); assert.ok(c.eye.every(Number.isFinite) && c.at.every(Number.isFinite), `${t}`); }
  run(w, 1.4); run(w, STEP, { skip: true }); run(w, 0.5); assert.ok(!w.show, 'можно досмотреть потом'); settle(w, 1); assert.equal(tale(w).q('lookup'), -1);
});

test('вдвоём по сети: гостья помогает за прилавком и бьёт в барабан, у неё та же смена', () => {
  const w = meadow({}, {}, {}, [null, 'reya']), S = tale(w); act(w, 'counter', [1]); run(w, 0.1); assert.ok(w.dango); const LAG = 4, gw = Object.assign(JSON.parse(snapshot(w)), { ghost: true, crumbs: [], live: {}, later: [], events: [] }), host = createHost(), guest = createGuest(1), up = [], down = [], jobs = [new Set(), new Set()], heard = new Set(); let n = 0;
  const hand = (v, who, i) => { const G = v.dango; if (!G) return idle; const c = G.cook[who] || {}, q = guestOf(G), tick = i % 9 === 0, inp = { ...idle }; if (c.job) jobs[who].add(c.job); if (c.job === 'roll') inp.next = beatAt(c.t) * PACE < 0.03 && c.t > 0.3; else if (c.job === 'boil' || c.job === 'goat') inp.next = tick; else if (tick && q && c.job === 'pick') { const O = orderOf(q.who).balls; inp.pick = O === 'any' ? 1 : BALLS.findIndex((b) => b[0] === O[c.got.length]) + 1; } else if (tick && q && c.job === 'top') inp.pick = TOPS.indexOf(orderOf(q.who).top) + 1; return inp; };
  for (let i = 0; i < 60 * 150 && (w.dango || n < 60); i++) {
    if (!w.dango) n++; while (up.length && up[0][0] <= i) host.receive(1, JSON.parse(up.shift()[1])); while (down.length && down[0][0] <= i) guest.apply(gw, JSON.parse(down.shift()[1])).forEach((e) => heard.add(e.type));
    const my = [0, unpack(pack(hand(w, 0, i)))]; host.step(w, my); const m = host.snap(w, my); if (m) down.push([i + LAG, JSON.stringify(m)]); guest.step(gw, unpack(pack(hand(gw, 1, i))), (d) => up.push([i + LAG, JSON.stringify(d)])).forEach((e) => heard.add(e.type)); if (w.dango && gw.dango && i > 60) assert.ok(Math.abs(w.dango.coins - gw.dango.coins) < 12);
  }
  assert.ok(!w.dango && !gw.dango, 'смена кончилась у обеих'); assert.ok(jobs[1].size >= 2, `гостья делала: ${[...jobs[1]]}`); assert.ok(S.f.stallServed >= 5); for (const t of ['knead', 'serve', 'plop']) assert.ok(heard.has(t), `гостья слышит ${t}`);
});
