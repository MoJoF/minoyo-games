// Места проходятся: до каждого предмета можно дойти, дела приводят к выходу, слова и сохранение в порядке.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { LANG, NAMES, TEXT, TEXTS, pick } from '../texts.js';
import { CLOCK, CODE, ORDER, PLACES, opened } from '../js/story.js';
import { createWorld } from '../js/world.js';
import { begun, fresh, readSave, together } from '../js/saves.js';
import { GLYPHS, glyphOf, speak, width, wrap } from '../js/font.js';
import { figure } from '../js/juna.js';
import { pixels } from '../js/iso.js';
import { TEXT as CARD } from '../../card/text.js';
import * as people from '../js/people.js';
import * as forest from '../js/places/forest.js';
import { SONGS, TRACKS, barOf, lengthOf, wav } from '../js/sound.js';

/** Проверяет слова на каждом языке, со шрифтом и высотой строки этого языка. */
function every(check) { for (const [l, T] of Object.entries(TEXTS)) { speak(l); try { check(T, l); } finally { speak(LANG); } } }
/** Подсказки к загадкам: они должны звучать в разговорах на каждом языке. */
const CLUES = {
  ru: { ship: /пластинк.*не утонет ли он/, clock: /без двадцати восемь/, code: /пять, два, восемь/, tea: /^old .*окошк.*чай/, coffee: /^post .*улиц.*кофе/ },
  en: { ship: /record.*going to sink/, clock: /twenty to eight/, code: /five, two, eight/, tea: /^old .*window.*tea/, coffee: /^post .*outside.*coffee/ },
  de: { ship: /platte.*nicht untergeht/, clock: /zwanzig vor acht/, code: /fünf, zwei, acht/, tea: /^old .*fenster.*tee/, coffee: /^post .*draußen.*kaffee/ },
  es: { ship: /disco.*no se iba a hundir/, clock: /ocho menos veinte/, code: /cinco, dos, ocho/, tea: /^old .*ventana.*té/, coffee: /^post .*calle.*café/ },
  fr: { ship: /disque.*couler/, clock: /huit heures moins vingt/, code: /cinq, deux, huit/, tea: /^old .*fenêtre.*thé/, coffee: /^post .*dehors.*café/ },
  zh: { ship: /唱片.*沉下去/, clock: /七点四十/, code: /五，二，八/, tea: /^old .*窗边.*茶/, coffee: /^post .*外面.*咖啡/ },
  ja: { ship: /レコード.*沈まないの/, clock: /八時二十分前/, code: /五、二、八/, tea: /^old .*窓.*ティー/, coffee: /^post .*外.*コーヒー/ },
  ko: { ship: /레코드판.*가라앉지/, clock: /일곱 시 사십 분/, code: /오, 이, 팔/, tea: /^old .*창가.*홍차/, coffee: /^post .*밖.*커피/ },
};
const speech = (lines) => lines.map((l) => l[1]).join(' ').toLowerCase();

/** Все точки пола, куда можно дойти от начала. */
function reach(P, st) {
  const w = createWorld(P, st, P.start), gate = P.gate?.(st, { once() {} }), seen = new Set([P.start.join()]), q = [P.start], out = [P.start];
  while (q.length) { const [x, y, z] = q.pop(); for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { w.z = z; if (!w.free(x + a, y + b) || gate?.(x + a, y + b, z)) continue; const p = [x + a, y + b, w.floor(x + a, y + b)], k = p.join(); if (!seen.has(k)) { seen.add(k); q.push(p); out.push(p); } } }
  return out;
}
const close = (pts, s) => pts.some(([x, y, z]) => Math.abs(z - s.near[2]) < 12 && Math.hypot(x - s.near[0], y - s.near[1]) < Math.min(s.r, 14));
const HOME = { seen: 1, lamp: 1, kettle: 1, cups: 1, heardShip: 1, record: 1, dead: 1, off: 1 };
/** Игра без экрана: разговоры сразу заканчиваются. */
function bench(id) {
  const P = PLACES[id], st = {}, g = { phones: false, at: id, said: [], change(f, _, then) { f(st); then?.(); }, say(l, then) { g.said.push(...l); then?.(); }, play() {}, tune(id) { g.tuned = id; }, hint(id) { (g.hints ||= []).push(id); }, once(_, l) { g.said.push(...l); }, go(to) { g.at = to; }, listen(v) { g.say(P.voices(st).find((o) => o.id === v).lines); }, keypad(code, ok) { g.code = code; ok(); }, dial(o) { g.asked = o; o.good(); }, roll(kind, then) { g.rode = kind; then?.(); }, lead(path, then) { g.led = path; then?.(); }, replies: [], ask(q, answers) { g.said.push(q); answers[g.replies.shift() || 0].act(); } };
  const spots = () => P.spots(st, g), act = (name) => { const s = spots().find((o) => o.id === name); assert.ok(s, `${id}: нет «${name}»`); assert.ok(close(reach(P, st), s), `${id}: не дойти до «${name}»`); s.act(); };
  const hear = () => { for (;;) { const v = (g.phones || P.sound?.(st).clear) && P.voices(st).find((o) => o.when); if (!v) return; g.say(v.lines); v.after(st, g); } };
  return { P, st, g, spots, act, hear };
}

const STATES = { room: [{ awake: 1 }, { awake: 1, phones: 1, heard: 1, can: 1 }, { awake: 1, phones: 1, heard: 1, can: 1, blinds: 1, watered: 1, key: 1 }], stairs: [{ lamp: 1 }, { lamp: 1, umbrella: 'hand', heardOld: 1 }, { lamp: 1, umbrella: 'hung', open: 1, heardTim: 1 }], cafe: [{}, { heard: 1, cup: '' }, { heard: 1, sign: 1, guests: 1 }, { heard: 1, sign: 1, guests: 1, chairA: 1, chairB: 1, order: 1, cup: 'tea' }, { sign: 1, chairA: 1, chairB: 1, order: 1, tea: 1, coffee: 1 }, { sign: 1, chairA: 1, chairB: 1, order: 1, tea: 1, coffee: 1, whose: 1 }, { sign: 1, chairA: 1, chairB: 1, order: 1, tea: 1, coffee: 1, whose: 1, cocoa: 1, mom: 1 }], metro: [{ gate: 1 }, { gate: 1, heard: 1 }, { gate: 1, token: 1, passed: 1 }, { gate: 1, passed: 1, heardBusker: 1 }, { gate: 1, heardBusker: 1, clip: 1 }, { gate: 1, pinned: 1, clip: 1, heardClock: 1 }, { gate: 1, pinned: 1, clip: 1, clock: 1, train: 1 }, { gate: 1, pinned: 1, clip: 1, clock: 1, train: 1, ride: 1 }], park: [{}, { heardOld: 1 }, { heardOld: 1, calm: 1, saw: 1 }, { calm: 1, saw: 1, heardTim: 1 }, { calm: 1, saw: 1, heardTim: 1, net: 1 }, { calm: 1, saw: 1, net: 1, freed: 1, heardMom: 1 }, { calm: 1, saw: 1, net: 1, freed: 1, heardMom: 1, jar: 1 }, { calm: 1, saw: 1, net: 1, freed: 1, jar: 1, ducks: 1, mom: 1 }], forest: [{}, { heardParty: 1, way: 1 }, { turned: 1, way: 3 }, { turned: 1, way: 3, met: 1, stones: 1 }, { turned: 1, way: 3, stones: 1, heardFire: 1 }, { turned: 1, way: 3, stones: 1, heardFire: 1, answered: 1 }, { turned: 1, way: 3, stones: 1, heardFire: 1, answered: 1, drunk: 1, home: 1 }], home: [{}, { lamp: 1 }, { lamp: 1, heardLight: 1 }, { lamp: 1, kettle: 1, cups: 1, heardShip: 1 }, { lamp: 1, kettle: 1, cups: 1, heardShip: 1, rec: 'ship' }, { lamp: 1, kettle: 1, cups: 1, heardShip: 1, rec: 'sun' }, { lamp: 1, kettle: 1, cups: 1, heardShip: 1, record: 1 }, { ...HOME, bell: 1 }, { ...HOME, bell: 1, all: 1 }, { ...HOME, bell: 1, all: 1, gift: 1 }] };
for (const [id, sts] of Object.entries(STATES)) test(`до каждого предмета можно дойти, и у каждого есть подпись: ${id}`, () => {
  for (const st of sts) { const P = PLACES[id], pts = reach(P, st); for (const phones of [false, true]) for (const s of P.spots(st, { phones })) { assert.ok(close(pts, s), `${id}: ${s.id}`); assert.equal(typeof TEXT[id].do[s.id], 'string', `${id}: нет подписи ${s.id}`); } }
});
test('комната проходится, и раньше времени из неё не выйти', () => {
  const { st, g, act, hear } = bench('room'); act('up'); act('door'); assert.equal(g.at, 'room'); act('phones'); g.phones = true; hear(); assert.ok(st.heard); act('listen'); g.phones = false; act('door'); act('key'); act('door'); act('blinds'); act('door'); assert.equal(g.at, 'room'); act('can'); act('water'); g.phones = true; hear(); assert.ok(st.heard2); act('leave'); assert.equal(g.at, 'stairs');
});
test('подъезд проходится, в темноту не пускает', () => {
  const { P, st, g, act, hear } = bench('stairs'); assert.ok(!reach(P, st).some(([, , z]) => z < 30), 'в темноте вниз не пройти'); act('umbrella'); act('knock'); assert.ok(!st.lamp); g.phones = true; hear(); act('hit'); assert.ok(reach(P, st).some(([, , z]) => z === 0)); hear(); act('hang'); hear(); assert.ok(st.heardTim2); act('code'); assert.equal(g.code, CODE); act('leave'); assert.equal(g.at, 'cafe');
});
test('кафе проходится, чашки ставятся только туда, где их просили', () => {
  const { st, g, act, hear, spots } = bench('cafe'), seat = (x) => spots().filter((s) => s.id === 'put').find((s) => (s.near[0] < 100) === x), has = (id) => spots().some((s) => s.id === id);
  act('metro'); act('sign'); assert.ok(!st.sign); assert.equal(g.at, 'cafe'); g.phones = true; hear(); act('plug'); hear(); assert.ok(st.guests && !st.order); act('down'); act('down'); assert.ok(st.chairA && st.chairB); hear(); assert.ok(st.order);
  act('cocoa'); assert.equal(st.cup, 'cocoa'); seat(true).act(); seat(false).act(); assert.equal(st.cup, 'cocoa'); assert.ok(!st.tea && !st.coffee); act('coffee'); assert.equal(st.cup, 'coffee'); assert.ok(has('cocoa'), 'прежняя чашка вернулась на стойку');
  seat(true).act(); assert.ok(!st.tea); seat(false).act(); assert.ok(st.coffee); act('tea'); seat(true).act(); assert.ok(st.tea && !st.cup); assert.ok(!has('drink') && has('wait')); hear(); act('drink'); hear(); assert.ok(st.mom); act('mug'); act('leave'); assert.equal(g.at, 'metro');
});
test('метро проходится: жетон, прищепка, часы, поезд', () => {
  const { P, st, g, act, hear, spots } = bench('metro'), has = (id) => spots().some((s) => s.id === id), past = () => reach(P, st).some(([x]) => x > 90), aboard = () => reach(P, st).some(([x, y]) => x > 90 && y < 30);
  P.enter(st, g); assert.ok(st.seen); act('dish'); act('turn'); assert.ok(!st.gate && !past(), 'без жетона за турникет не пройти'); assert.equal(P.time(st), TEXT.metro.stopped); g.phones = true; hear(); assert.ok(st.heard && !st.passed); act('listen'); act('token'); assert.ok(P.held(st)); act('pay'); assert.ok(past() && !P.held(st)); hear(); assert.ok(st.heardBusker);
  act('clock'); assert.ok(!st.clock); act('clip'); assert.ok(P.held(st)); act('pin'); assert.ok(!P.held(st)); hear(); assert.ok(st.heardClock); assert.ok(TRACKS.metro.includes(g.tuned)); assert.ok(!aboard(), 'на рельсы не спуститься'); act('listen'); act('wind'); assert.equal(g.rode, 'in'); assert.ok(st.clock && st.train); assert.equal(P.time(st), ''); assert.ok(aboard(), 'в вагон можно войти');
  assert.ok(!has('leave')); hear(); assert.ok(st.ride); act('leave'); assert.equal(g.rode, 'out'); assert.equal(g.at, 'park');
});
test('парк проходится: фонтан, фонарик, утки', () => {
  const { P, st, g, act, hear, spots } = bench('park'), has = (id) => spots().some((s) => s.id === id); P.enter(st, g); assert.ok(st.seen); act('valve'); assert.ok(!st.calm, 'пока не просили, вентиль не трогаем'); act('water'); act('gate'); assert.equal(g.at, 'park'); assert.ok(P.rough(st) && P.spray(st).length); g.phones = true; const near = (at) => P.voices(st).find((v) => v.when && Math.hypot(v.at[0] - at[0], v.at[1] - at[1]) < v.r)?.id;
  assert.equal(near(P.start), undefined, 'у входа ещё тихо'); hear(); assert.ok(st.heardOld && !st.saw); act('listen'); act('close'); assert.ok(st.calm && !P.rough(st) && !P.spray(st).length); hear(); assert.ok(st.saw && st.heardTim && !st.heardMom); act('net'); assert.ok(P.held(st)); act('push'); assert.ok(st.freed && !P.held(st)); hear(); assert.ok(st.heardMom && !st.mom); act('jar'); assert.ok(P.held(st)); assert.ok(!has('leave')); act('feed'); assert.ok(st.ducks && !P.held(st)); hear(); assert.ok(st.mom); act('leave'); assert.equal(g.at, 'forest');
});
test('лес проходится: указатель, олень, стук по котелку', () => {
  const { P, st, g, act, hear, spots } = bench('forest'), has = (id) => spots().some((s) => s.id === id), camp = () => reach(P, st).some(([x, y]) => x > 100 && y < 90), said = (l) => g.said.includes(l[0]), me = { x: 110, y: 142 }; P.enter(st, g); assert.ok(st.seen);
  assert.ok(!camp(), 'пока не видно камней, в лагерь не пройти'); act('gap'); act('sign'); assert.ok(!P.beast(st, me)); g.phones = true; hear(); assert.ok(st.heardParty && !st.party2); act('turn'); assert.equal(st.way, 1); assert.ok(!st.turned); act('turn'); act('turn'); assert.ok(st.turned && st.way === 3); act('sign'); hear(); assert.ok(st.party2);
  assert.equal(P.beast(st, { ...me, on: true }).pose, 'side'); assert.equal(P.beast(st, me).pose, 'look'); act('deer'); assert.ok(!st.met && said(TEXT.forest.look.shy), 'в наушниках к оленю не подойти'); g.phones = false; act('meet'); assert.ok(st.stones && g.led.length > 3 && camp()); g.phones = true; hear(); assert.ok(st.heardFire && !st.answered);
  g.phones = false; act('knock'); assert.ok(!st.answered && said(TEXT.forest.look.deaf), 'без наушников ответа не слышно'); g.phones = true; assert.ok(!has('leave')); g.replies = [0, 1, 0]; act('knock'); const Q = TEXT.forest.quiz; assert.ok(st.answered && said(Q.well.yes) && said(Q.see.no) && said(Q.fear.yes) && !said(Q.well.no)); act('cocoa'); assert.ok(st.drunk); act('mug'); act('pot'); hear(); assert.ok(st.home); assert.ok(said(TEXT.forest.low)); act('leave'); assert.equal(g.at, 'home');
});
test('дом проходится: торшер, чайник, пластинка, наушники, гости', () => {
  const { P, st, g, act, hear, spots } = bench('home'), has = (id) => spots().some((s) => s.id === id), said = (l) => g.said.includes(l[0]), T = TEXT.home; P.enter(st, g); assert.ok(st.seen); assert.equal(P.time(st), TEXT.places.home.time); act('kettle'); assert.ok(!st.kettle, 'пока мама не попросила, чайник не включаем'); act('records'); act('door'); g.phones = true; hear(); assert.ok(st.heardDark && !st.heardLight);
  act('lamp'); hear(); assert.ok(st.heardLight); act('listen'); act('boil'); hear(); assert.ok(st.cups && st.heardShip && !st.record); act('listen'); act('cat'); assert.ok(P.held(st) && !has('cat')); act('sun'); assert.equal(st.rec, 'sun'); act('put'); assert.ok(!st.record && !st.rec && said(T.wrongSun)); g.phones = false; act('cat'); act('put'); assert.ok(!st.record && said(T.wrong)); g.phones = true;
  assert.ok(!P.sound(st).loud); act('ship'); act('put'); assert.ok(st.record && !P.held(st) && P.sound(st).loud && !P.sound(st).clear); hear(); assert.ok(st.dead && said(T.dead) && !st.bell); assert.deepEqual(g.hints, ['off']); assert.equal(spots().length, 0); assert.equal(P.power(st), 0);
  st.off = 1; g.phones = false; hear(); assert.ok(st.bell && said(T.morning) && said(T.bell)); assert.equal(P.time(st), '6:00'); act('mom'); assert.ok(!has('sit')); act('open'); hear(); assert.ok(st.all && st.gift && said(T.guests) && said(T.gift)); for (const id of ['post', 'timmom', 'tim', 'old', 'rita', 'door', 'photo']) act(id); act('sit'); assert.ok(st.sat && said(T.end)); assert.equal(g.at, 'end');
});
test('дом: вышли из игры на самом интересном — вернулись туда же', () => {
  const a = bench('home'); Object.assign(a.st, { ...HOME, off: 0 }); a.P.enter(a.st, a.g); assert.deepEqual(a.g.hints, ['off'], 'снова ждём, когда Юна снимет наушники'); const b = bench('home'); Object.assign(b.st, { ...HOME, bell: 1, all: 1, gift: 1, sat: 1 }); b.P.enter(b.st, b.g); assert.equal(b.g.at, 'end');
  const s = fresh(); s.place = 'home'; s.st.room = { awake: 1, phones: 1 }; s.st.home = { dead: 1 }; assert.equal(readSave(s).on, true, 'севшие наушники ещё на ней'); s.st.home.off = 1; s.on = true; assert.equal(readSave(s).on, false);
});
test('пластинку можно узнать из разговора, а обложки разные', () => { every((T, l) => assert.match(speech(T.home.ship), CLUES[l].ship)); const c = Object.values(PLACES.home.COVER).map((r) => r.join('')); assert.equal(new Set(c).size, 3); assert.deepEqual(Object.keys(PLACES.home.COVER).sort(), Object.keys(PLACES.home.RACK).sort()); });
test('на палатку, брёвна, пни, ёлки, камни и диван не залезть', () => {
  const inside = (t, x, y) => (t.kind === 'disc' ? Math.hypot(x - t.cx, y - t.cy) < t.r : x >= t.x0 && x < t.x1 && y >= t.y0 && y < t.y1), stiff = (P, st) => createWorld(P, st, P.start).solids.filter((t) => t.climb === false);
  for (const [id, sts, must] of [['forest', [{}, { turned: 1, way: 3, stones: 1 }, { turned: 1, way: 3, stones: 1, answered: 1, home: 1 }], [[172, 40]]], ['park', [{}, { calm: 1, freed: 1 }], []], ['home', [{}, { ...HOME, bell: 1, all: 1, gift: 1 }], [PLACES.home.SOFA.map((v, i) => v - i * 8)]]])
    for (const st of sts) { const no = stiff(PLACES[id], st); assert.ok(no.length, id); for (const [x, y] of must) assert.ok(no.some((t) => inside(t, x, y)), `${id}: ${x}, ${y}`); for (const [x, y, z] of reach(PLACES[id], st)) assert.ok(!no.some((t) => inside(t, x, y) && z > t.z0 - 1), `${id}: Юна стоит на ${x}, ${y}, ${z}`); }
  assert.ok(reach(PLACES.home, {}).every(([, , z]) => z < 1), 'дома ходят по полу');
});
test('олень доведёт, даже если выйти из игры, пока он идёт; сквозь него не пройти', () => { const { P, st, g } = bench('forest'); Object.assign(st, { seen: 1, turned: 1, met: 1 }); P.enter(st, g); assert.ok(st.stones); const at = P.beast(st, { x: 0, y: 0 }).at; assert.ok(P.gate(st)(at[0], at[1])); assert.ok(!P.gate(st)(at[0] + 20, at[1])); });
test('стрелка указателя в четырёх положениях разная, а олень рисуется в каждой позе', () => {
  const views = [0, 1, 2, 3].map((way) => createWorld(PLACES.forest, { way }, [20, 160, 0]).view('silent')); for (let a = 0; a < 4; a++) for (let b = 0; b < a; b++) { let n = 0; views[a].bits.forEach((v, i) => { if (v !== views[b].bits[i]) n++; }); assert.ok(n > 40, `${a} и ${b}: ${n}`); }
  for (const pose of ['side', 'look']) for (const step of [0, 1, 2]) { const p = pixels(PLACES.forest.drawBeast(pose, step)); assert.ok(p.length > 200, `${pose} ${step}: ${p.length}`); } assert.ok(views[0].mist.n > 5000);
});
test('в пруд не свалиться, а по мостику можно перейти на другой берег', () => { const pts = reach(PLACES.park, { calm: 1 }), dry = pts.filter(([x, y]) => x > 56 && x < 130 && (y < 66 || y > 86) && y > 30); assert.equal(dry.length, 0); assert.ok(pts.some(([x, y, z]) => x > 90 && x < 98 && y > 70 && y < 82 && z > 10)); assert.ok(pts.some(([x, y]) => x > 160 && y > 120)); });
test('в воде видно людей, которых нет на берегу, и только когда она спокойна', () => {
  const calm = createWorld(PLACES.park, { calm: 1 }, [20, 120, 0]), people = calm.S.all.filter((t) => t.wet); assert.equal(people.length, 4); assert.ok(!calm.S.things.some((t) => t.wet)); assert.ok(!calm.solids.some((t) => t.wet));
  for (const mode of ['silent', 'heard']) { const { pond } = calm.view(mode); assert.ok(pond.n > 6000, `${pond.n}`); for (const t of people) { const X = Math.round(t.x - t.y) - calm.S.ox, face = Math.round((t.x + t.y) / 2 + t.z + 12) + 10 - calm.S.oy; let ink = 0; for (let y = face - 14; y < face + 14; y++) for (let x = X - 8; x < X + 8; x++) if (pond.seen[y * pond.w + x] < 2) ink++; assert.ok(ink > 120, `${mode}: ${t.x}, ${ink}`); } }
  assert.ok(createWorld(PLACES.park, {}, [20, 120, 0]).view('silent').pond.rough);
});
test('поезд доедет, даже если выйти из игры, пока он едет', () => { const { P, st, g } = bench('metro'); Object.assign(st, { seen: 1, gate: 1, pinned: 1, clock: 1 }); P.enter(st, g); assert.equal(g.rode, 'in'); assert.ok(st.train); });
test('который час, понятно из разговора', () => { every((T, l) => assert.match(speech(T.metro.clock), CLUES[l].clock)); assert.equal(CLOCK.want, 7 * 60 + 40); assert.equal(TEXT.places.metro.time, '7:40'); const [h, m] = TEXT.metro.stopped.split(':').map(Number); assert.equal(CLOCK.from, h * 60 + m); assert.equal((CLOCK.want - CLOCK.from) % 5, 0); });
test('поезд едет целыми точками и останавливается ровно там, где стоит', () => {
  const w = createWorld(PLACES.metro, { gate: 1, pinned: 1, clock: 1 }, [94, 60, 0]), m = w.mover('silent'), was = w.view('silent'); w.st.train = 1; w.st.shut = 1; w.rebuild(); const S = w.S, now = w.view('silent'); let same = 0, all = 0;
  for (let i = 0; i < m.n; i++) { if (m.x[i] < 0 || m.x[i] > 212) continue; const at = (m.Y[i] - S.oy) * S.w + m.X[i] - S.ox; if (Math.abs(S.deep[at] - m.D[i]) > 0.01) continue; all++; if (now.bits[at] === m.bit[i]) same++; } assert.ok(all > 14000 && same / all > 0.97, `${same} из ${all}`); assert.equal(w.bare('silent').bits.length, was.bits.length); assert.equal(PLACES.metro.MOVER.far % 2, 0);
});
test('что кому нести, понятно из разговора', () => every((T, l) => { const said = T.cafe.order.map(([who, s]) => who + ' ' + s.toLowerCase()); assert.match(said[0], CLUES[l].tea); assert.match(said[1], CLUES[l].coffee); }));
test('после последнего готового места игра продолжится со следующего', () => { assert.deepEqual(ORDER, Object.keys(PLACES)); for (const id of ORDER) assert.ok(fresh().st[id] && TEXT.places[id] && TEXT[id], id); });
test('код от двери звучит в наушниках', () => { assert.equal(CODE, '528'); every((T, l) => assert.match(speech(T.stairs.old), CLUES[l].code)); });

const strings = (o, at = '') => (typeof o === 'string' ? [[at, o]] : typeof o === 'function' ? strings(o('Комната', '6:00'), at) : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => strings(v, `${at}.${k}`)) : []);
test('у каждой буквы есть рисунок, и в файле шрифта он ровный', () => { every((T, l) => { for (const [at, s] of strings({ ...T, card: 0, fail: 0, who: Object.values(T.who) })) for (const c of s.replace(/\{[a-z]+\}/g, '')) assert.ok(c === ' ' || c === '\n' || glyphOf(c), `${l}${at}: нет буквы ${c}`); for (const n of Object.values(NAMES)) for (const c of n) assert.ok(glyphOf(c), n); }); for (const [c, g] of GLYPHS) assert.equal(new Set(g.map((r) => r.length)).size, 1, c); });
test('реплики короткие: на телефоне не больше четырёх строк', () => { const long = []; every((T, l) => { for (const id of ORDER) for (const [at, s] of strings(T[id])) if (wrap(s, 200).length > 4) long.push(`${l}.${id}${at}: ${s}`); }); assert.deepEqual(long, []); });
test('на всех языках всё на месте: те же строки, и говорят их те же', () => {
  const shape = (o, key = '') => (typeof o === 'string' ? 'слово' : typeof o === 'function' ? 'функция' : Array.isArray(o) ? (key === 'made' ? 'строки' : key === 'who' ? o.join() : o.map((v, i) => (Array.isArray(o) && o.length === 2 && i === 0 && typeof v === 'string' && TEXT.who[v] ? v : shape(v)))) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v, k)])));
  const main = shape(TEXTS.ru); for (const [l, T] of Object.entries(TEXTS)) { const mine = shape(T); if (l !== 'ru') { assert.deepEqual(mine.card.window, shape(CARD), l); delete mine.card.window; } assert.deepEqual(mine, main, l); }
  for (const [l, T] of Object.entries(TEXTS)) if (l !== 'ru') for (const [at, s] of strings(T)) assert.doesNotMatch(s.replace('Комната', ''), /[а-яё]/i, `${l}${at}`);
});
test('язык берётся из меню, а если не выбирали — у браузера', () => {
  assert.deepEqual(Object.keys(NAMES), Object.keys(TEXTS)); for (const [asked, browser, want] of [['', ['de-AT', 'en'], 'de'], ['', ['uk-UA', 'ru-RU'], 'ru'], ['', ['zh-TW'], 'zh'], ['', ['zh-Hans-CN'], 'zh'], ['', ['pt-BR'], 'en'], ['', [], 'en'], ['ja', ['ru'], 'ja'], ['constructor', ['ko-KR'], 'ko'], [undefined, ['kok-IN', 'fr'], 'fr']]) assert.equal(pick(asked, browser), want, `${asked} ${browser}`);
});
test('китайские и японские строки не начинаются со знака и не рвут слов из латинских букв', () => {
  speak('zh'); assert.deepEqual(wrap('一二三。四五', 30), ['一二', '三。四', '五']); assert.deepEqual(wrap('一“二三”四', 25), ['一', '“二', '三”', '四']); assert.deepEqual(wrap('听 Six Bells 吧', 45), ['听 Six', 'Bells 吧']); speak('fr'); assert.deepEqual(wrap('Maman ?', 20), ['Maman ?']); speak('ko'); assert.deepEqual(wrap('엄마 여기', 30), ['엄마', '여기']); speak(LANG);
  every((T, l) => { for (const id of ORDER) for (const [, s] of strings(T[id])) { const rows = wrap(s, 200); assert.equal(rows.join('').replace(/\s/g, ''), s.replace(/\s/g, '')); for (const r of rows) assert.doesNotMatch(r, /^[、。，！？：」”?!:;»]/, `${l}: ${r}`); } });
});
test('говорят только те, у кого есть имя', () => { const lines = (o) => (Array.isArray(o) && Array.isArray(o[0]) ? o : o && typeof o === 'object' && !Array.isArray(o) ? Object.values(o).flatMap(lines) : []); every((T) => { for (const id of ORDER) for (const [who] of lines(T[id])) assert.ok(T.who[who], who); }); });
test('слова живут только в texts.js', () => { const walk = (d) => readdirSync(new URL(d, import.meta.url), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(d + f.name + '/') : [d + f.name])); for (const f of walk('../js/').filter((n) => !n.endsWith('font.js'))) { const code = readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, ''); assert.doesNotMatch(code, /[а-яё]/i, f); } });
test('сохранение: своё читается, чужое отбрасывается', () => {
  const s = fresh(); assert.ok(!begun(s)); s.place = 'stairs'; s.st.room = { awake: 1, phones: 1 }; s.st.stairs = { lamp: 1, umbrella: 'hand' }; s.st.cafe = { sign: 1, cup: 'tea' }; s.st.metro = { token: 1 }; s.st.park = { calm: 1 }; s.st.forest = { turned: 1, way: 3 }; s.st.home = { lamp: 1, rec: 'cat' }; s.done = true; s.on = true; s.at = [150, 30, 40]; s.set.music = 0.3; assert.deepEqual(readSave(JSON.stringify(s)), s); assert.ok(begun(s));
  for (const bad of ['', '{', 'null', '[]', '{"v":2,"place":"room"}', '{"v":1,"place":"moon"}']) assert.equal(readSave(bad), null); const odd = readSave({ v: 1, place: 'room', at: ['x', 1, 2], on: true, st: { room: { fly: 1 }, stairs: { umbrella: '<b>' }, cafe: { cup: 'soup' }, forest: { way: 7 }, home: { rec: 'dog' } }, done: 'yes', set: { music: 50 } }); assert.equal(odd.at, null); assert.equal(odd.on, false); assert.deepEqual(odd.st, { room: {}, stairs: {}, cafe: {}, metro: {}, park: {}, forest: {}, home: {} }); assert.equal(odd.set.music, 1); assert.equal(odd.done, false);
});
test('до прохождения Юна на заставке одна, даже если игру уже проходили', () => {
  const s = fresh(); assert.ok(!together(s)); s.done = true; assert.ok(!together(readSave(s)), 'начала сначала'); s.met = true; assert.ok(together(readSave(s)), 'сразу после титров'); s.st.room.awake = 1; assert.ok(!together(readSave(s)), 'новое прохождение');
});
test('подписи, вопросы и окошки влезают на самый узкий экран', () => {
  const wrong = [], fits = (at, s, room) => { if (width(s) > room) wrong.push(`${at}: «${s}» — ${width(s)} из ${room}`); };
  every((T, l) => { for (const t of T.menu.made) fits(l, t, 158); for (const id of ORDER) for (const [k, t] of Object.entries(T[id].do)) fits(`${l}.${id}.${k}`, t, 165); for (const n of Object.values(T.who)) fits(l, n, 160); for (const t of [T.menu.pause, T.menu.about, T.menu.lang, T.menu.again, T.tapes.title]) fits(l, t, 82); fits(l, T.menu.sure, 184); fits(l, T.stairs.code, 86); fits(l, T.metro.dial, 118); fits(l, T.metro.dialDone, 48); for (const [k, t] of Object.entries(T.menu)) if (typeof t === 'string') fits(`${l}.menu.${k}`, t, k === 'sure' ? 184 : 165); });
  assert.deepEqual(wrong, []);
});
test('Юна рисуется во всех видах', () => { for (const face of ['front', 'back', 'side']) for (const step of [0, 1, 2, 3, 4]) for (const phones of ['', 'on', 'neck']) { const p = pixels(figure({ face, step, phones })); assert.ok(p.length > 200 && p.length < 600, [face, step, phones].join()); } });
test('все файлы игры есть в sw.js, и лишних там нет', () => {
  const root = new URL('../', import.meta.url), walk = (d) => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(d + f.name + '/') : [d + f.name])), mine = ['index.html', 'texts.js', ...['css/', 'js/', 'icons/'].flatMap(walk)].map((f) => '/ually/' + f).sort();
  const listed = [...readFileSync(new URL('../sw.js', root), 'utf8').matchAll(/^\s+'(\/ually\/.+)',/gm)].map((m) => m[1]).sort(); assert.deepEqual(listed, mine);
});
test('Юна поворачивается туда, куда идёт', () => {
  const w = createWorld(PLACES.room, { awake: 1 }, [60, 95, 0]); for (const [mx, my, face, left] of [[1, 0, 'side', false], [-1, 0, 'side', true], [0.7, 0.7, 'front', false], [-0.7, 0.7, 'front', true], [0.7, -0.7, 'back', false], [-0.7, -0.7, 'back', true], [0, -1, 'back', true], [0, 1, 'front', true], [-1, 0.2, 'side', true]]) { w.walk(mx, my, 0.02); assert.deepEqual([w.face, w.left], [face, left], [mx, my].join()); }
});
test('у каждого места свои три трека: разные, с названием и целыми тактами', () => {
  const all = Object.values(TRACKS).flat(); assert.equal(new Set(all).size, all.length); assert.deepEqual([...all].sort(), Object.keys(SONGS).sort()); for (const id of Object.keys(PLACES)) assert.equal(TRACKS[id].length, 3);
  for (const id of all) { const S = SONGS[id]; assert.ok(TEXT.songs[id], id); assert.ok(lengthOf(S) > 60, `${id}: ${lengthOf(S)} с`); for (const P of S.parts) { for (const k of ['bass', 'high', 'lead']) assert.equal(P[k].length, P.chords.length, `${id}.${k}`); for (const l of P.lead) for (const [u, n] of l) assert.ok(u >= 0 && u < 1 && n > 60 && n < 90, id); for (const r of S.roll || []) assert.ok(r === null || r < P.chords[0].length, id); } assert.equal(barOf(S, 0)[1], 0); }
  const tunes = all.map((id) => SONGS[id].parts[0].lead.flat().map((l) => l[1]).slice(0, 6)).map((t) => t.slice(1).map((n, i) => n - t[i]).join()); assert.equal(new Set(tunes).size, tunes.length, 'мелодии не повторяются');
});
test('песни открываются по одной, по мере дел, и к концу мест открыты все', () => {
  const s = fresh(); assert.deepEqual(opened(s), []); let was = 0; const step = (id, o) => { Object.assign(s.st[id], o); const n = opened(s).length; assert.equal(n, was + 1, JSON.stringify(o)); was = n; };
  step('room', { blinds: 1 }); step('room', { watered: 1 }); step('room', { key: 1 }); step('stairs', { lamp: 1 }); step('stairs', { umbrella: 'hung' }); step('stairs', { open: 1 }); step('cafe', { sign: 1 }); step('cafe', { chairA: 1, chairB: 1 }); step('cafe', { tea: 1, coffee: 1 }); step('metro', { gate: 1 }); step('metro', { pinned: 1 }); step('metro', { clock: 1 }); step('park', { calm: 1 }); step('park', { freed: 1 }); step('park', { ducks: 1 }); step('forest', { turned: 1 }); step('forest', { stones: 1 }); step('forest', { answered: 1 }); step('home', { lamp: 1 }); step('home', { kettle: 1 }); step('home', { record: 1 }); assert.deepEqual(opened(s).sort(), Object.keys(SONGS).sort());
  assert.equal(opened({ ...fresh(), done: true }).length, Object.keys(SONGS).length, 'кто прошёл игру, слушает всё');
});
test('на Юну что-то выросло — она не застревает: дверь, стулья, гости', () => {
  for (const [id, a, b] of [['home', { ...HOME, bell: 1 }, { all: 1 }], ['cafe', { sign: 1, guests: 1 }, { chairA: 1 }], ['cafe', { sign: 1, guests: 1, chairA: 1 }, { chairB: 1 }], ['forest', { turned: 1, way: 3 }, { stones: 1 }]]) {
    const P = PLACES[id], w = createWorld(P, { ...a, ...b }, P.start); let was = 0; for (const [x, y, z] of reach(P, a)) { Object.assign(w, { x, y, z }); if (w.free(x, y)) continue; was++; assert.ok(w.unstick(), `${id}: ${x}, ${y}`); assert.ok(w.free(w.x, w.y) && Math.hypot(w.x - x, w.y - y) < 14, `${id}: ${x}, ${y} → ${w.x}, ${w.y}`); } if (id !== 'forest') assert.ok(was > 20, `${id}: ${was}`);
  }
  const w = createWorld(PLACES.home, { ...HOME, bell: 1, all: 1 }, [12, 79, 0]); w.unstick(); const x = w.x + w.y; w.walk(0, 1, 0.5); assert.ok(w.x + w.y > x + 5, 'из двери можно выйти');
  const f = createWorld(PLACES.forest, { turned: 1, way: 3, stones: 1, answered: 1, home: 1 }, [186, 62, forest.CAMP]), gate = PLACES.forest.gate(f.st); assert.ok(gate(f.x, f.y)); f.walk(0, 1, 0.3, gate); assert.ok(f.moving, 'олень подошёл вплотную, но отойти можно');
});
test('доски на полу видно и на солнце, и в полутьме', () => {
  for (const [id, sts] of [['home', [{}, { lamp: 1 }, HOME, { ...HOME, bell: 1, all: 1 }]], ['room', [{ awake: 1 }, { awake: 1, blinds: 1 }]]]) for (const st of sts) for (const mode of ['silent', 'heard']) { const { S, ink } = createWorld(PLACES[id], st, PLACES[id].start).view(mode); let all = 0, seen = 0; S.mark.forEach((m, i) => { if (!m || S.side[i] !== 0 || S.art[i]) return; all++; seen += ink[i]; }); assert.ok(all > 1000 && seen / all > 0.97, `${id}, ${mode}, ${JSON.stringify(st)}: ${seen} из ${all}`); }
});
test('со всех сторон Юна одинаково тёмная: при повороте цвет не прыгает', () => {
  for (const phones of ['', 'neck']) { const dark = (face) => { const p = pixels(figure({ face, phones })).filter(([, y]) => y > -12); return p.filter(([, , v]) => v !== 1).length / p.length; }, all = ['front', 'back', 'side'].map(dark); assert.ok(Math.max(...all) - Math.min(...all) < 0.12, `${phones}: ${all.map((v) => v.toFixed(2))}`); }
  // сарафан — сплошное тёмное пятно: рука поверх него не режет юбку на полоски
  for (const face of ['front', 'back', 'side']) for (const step of [0, 1, 2, 3, 4]) { const solid = figure({ face, step }).slice(14, 20).filter((r) => /#{5}/.test(r)).length; assert.ok(solid >= 3, `${face}, шаг ${step}: сплошных строк ${solid}`); }
});
test('титры: каждый нарисован, слова влезают на узкий экран', () => { every((T, l) => { for (const { who, name, text } of T.credits) { assert.ok(who.length && who.length < 3); assert.ok(width(name) <= 186, `${l}: ${name}, ${width(name)}`); assert.ok(wrap(text, 172).length <= 5, `${l}: ${text}`); } for (const s of [T.thanks[1], T.over, T.start, T.resume]) assert.ok(width(s) <= 190, s); }); for (const [id, r] of Object.entries(people)) assert.equal(new Set(r.map((l) => l.length)).size, 1, id); });
test('названия песен по-английски и влезают в меню на самом узком экране', () => {
  const room = 200 - 12 - 23, gap = 12, wrong = [], fits = (at, w) => { if (w + gap > room) wrong.push(`${at}: ${w + gap} из ${room}`); };
  every((T, l) => {
    const M = T.menu, Z = T.tapes, long = (L) => Math.max(...L.map((t) => width(t))); for (const t of Object.values(T.songs)) assert.match(t, /^[A-Za-z0-9 ',.!?&-]+$/);
    const songs = long(Object.values(T.songs)); fits(`${l} играет`, width(M.track) + songs); fits(`${l} значок, песня и «скачать»`, songs + long(['get', 'work', 'ready', 'saved', 'fail'].map((k) => Z[k])) + 9); fits(`${l} место`, width(Z.place) + long(Object.values(T.places).map((p) => p.name)));
    fits(`${l} громкость`, long([M.music, M.sfx]) + width('10 / 10')); fits(`${l} движение`, width(M.calm) + long([M.yes, M.no])); fits(`${l} язык`, width(M.lang) + long(Object.values(NAMES)));
  }); assert.deepEqual(wrong, []);
});
test('кнопки ответа влезают на узкий экран', () => every((T, l) => { const { yes, no } = T.forest.answer, w = Math.max(width(yes), width(no)) + 18; assert.ok(w <= 200 - 12, `${l}: ${w}`); }));
test('файл с песней — настоящий WAV', () => {
  const b = wav([Float32Array.from([0, 0.5, -0.25, 0]), Float32Array.from([0, 0, 0.1, 0])], 4), d = new DataView(b), word = (at) => String.fromCharCode(...new Uint8Array(b, at, 4)); assert.deepEqual([word(0), word(8), word(36)], ['RIFF', 'WAVE', 'data']); assert.equal(b.byteLength, 44 + 16); assert.equal(d.getUint32(4, true), b.byteLength - 8); assert.equal(d.getUint32(40, true), 16); assert.equal(d.getUint32(24, true), 4); assert.equal(d.getUint16(22, true), 2); assert.ok(d.getInt16(48, true) > 20000, 'громкость подтянута');
});
