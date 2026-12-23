// «Лишняя чашка»: снег и следы, семь имён, бой со Старым Годом, все три развязки и просьбы Мисоки.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEP, set, step } from '../js/sim.js';
import { newStory, tale, leadOf, saveOf, readSave, mainOf } from '../js/story.js';
import { PLACES, placeRoom } from '../js/places.js';
import { underfoot } from '../js/ground.js';
import { QUESTS } from '../js/tale.js';
import { TEXT } from '../js/text.js';
import { GUESTS, LOST, MISOKA, TOLL, WHITE, beatOf } from '../js/misoka.js';
import { FIELD, MARKS, snowBot } from '../js/snowball.js';
import { TRACK, createTracks } from '../js/tracks.js';
import { createHost, createGuest, pack, snapshot, unpack } from '../js/coop.js';
import { idle, run, read, settle, put, beat, act, flood, go } from './walk.js';

/** Деревня с горящим фонарём: сани уже звенят. */
function start(more = {}) {
  const w = newStory(5); read(w); const T = JSON.parse(saveOf(w)); Object.assign(T, { place: 'village', spot: null, lit: { estate: 1, village: 1 }, party: ['yaomi'], camps: {} }); T.q = { ash: -1, lamp: -1, bolts: 0, name: -1 }; Object.assign(T.f, more); const v = newStory(5, readSave(JSON.stringify(T))); run(v, 0.3); return v;
}
const copy = (w, seed = 8) => { const v = newStory(seed, readSave(saveOf(w))); run(v, 0.2); if (v.phase === 'story') read(v); return v; };
const HOUSES = { densi: 3, kima: 2, tokuzo: 3, tise: 1, kama: 2, sawa: 3 };   // какой ответ — имя

/** До чашек: приехать и со всеми познакомиться. */
function arrive() {
  const w = start(), S = tale(w); assert.equal(S.q('sled'), 0, 'сани ждут у фонаря'); act(w, 'toshi'); assert.equal(S.q('sled'), 1); act(w, 'sleigh', [2]); assert.equal(w.tale.place, 'village', 'можно не спешить'); act(w, 'sleigh', [1]); settle(w, 3);
  assert.equal(w.tale.place, 'misoka'); assert.equal(S.q('sled'), 2); assert.ok(S.heard('misokaIn')); assert.ok(S.lit('misoka'), 'в Мисоке огни не гасли'); assert.equal(mainOf(S), 'sled', 'в Мисоке путь свой');
  act(w, 'toshi'); for (const id of ['densi', 'kima', 'tokuzo']) act(w, id); assert.equal(S.q('sled'), 3); act(w, 'toshi'); assert.equal(S.q('sled'), -1); assert.equal(S.q('cups'), 0); assert.equal(S.q('names7'), 0); return w;
}
/** Чашки, маска, погоня по лестнице. all — узнать все семь имён, home — проводить маску до двери. */
function climb(all, home) {
  const w = arrive(), S = tale(w); act(w, 'sudzu'); act(w, 'cupsTable');
  act(w, 'densi', [1]); assert.ok(!S.f.nm_shino, 'не то слово'); for (const id of ['densi', 'kima', 'tokuzo']) act(w, id, [HOUSES[id]]); assert.equal(S.count('cups'), 3); assert.equal(S.q('cups'), 1);
  if (all) for (const id of ['tise', 'kama', 'sawa']) { act(w, id); act(w, id, [HOUSES[id]]); } if (all) { act(w, 'toshi', [2]); assert.ok(S.f.nm_toku); assert.equal(S.q('names7'), -1); }
  go(w, 'stairs'); settle(w, 1); act(w, 'megen'); act(w, 'megen'); assert.equal(S.q('cups'), -1); assert.equal(S.q('mask12'), 0); put(w, 0, -PLACES.stairs.half[1] + 0.6); run(w, 0.3); assert.equal(w.scene, 'peakShut', 'на перевал ещё рано'); read(w);
  go(w, 'misoka'); go(w, 'slope'); settle(w, 1); act(w, 'clHooks'); act(w, 'clTrail'); assert.equal(S.q('mask12'), 1); go(w, 'misoka'); assert.equal(w.folk.filter((o) => o.who === 'maskman').length, 7); act(w, 'sudzu');
  const last = w.folk.filter((o) => o.who === 'maskman').at(-1); assert.ok(last.airy, 'двенадцатый не оставляет следов'); assert.equal(w.folk.filter((o) => o.airy).length, 1);
  const near = () => { put(w, last.x + 0.9, last.z + 0.9); run(w, 0.05); return leadOf(w).hint; }; for (let i = 0; i < 40 && Math.hypot(near()?.x - last.x, leadOf(w).hint?.z - last.z) > 0.3; i++) run(w, 0.5); run(w, STEP, { use: true }); assert.equal(w.scene, 'mkT'); read(w, [home ? 2 : 1]); assert.ok(S.f.nm_yohei); assert.equal(S.f.mask, home ? 'home' : 'off'); if (home) { assert.equal(S.q('mask12'), 2); act(w, 'yohei'); } assert.equal(S.q('mask12'), -1); assert.equal(S.q('bean'), 0);
  act(w, 'sawa'); assert.ok(S.heard(home ? 'sawaHome' : 'sawaOff')); act(w, 'toshi'); act(w, 'sudzu'); assert.equal(S.q('bean'), 1); assert.ok(!w.folk.some((o) => o.who === 'toshi'), 'Тоси уже ушёл');
  go(w, 'stairs'); assert.equal(w.scene || 'stairsRun', 'stairsRun'); settle(w, 0.4); run(w, 2.5); assert.ok(w.zones.some((q) => q.toll), 'колокол бьёт'); const hp = leadOf(w).hp; put(w, 0, -25); settle(w, 1.5); assert.ok(S.heard('megenRun')); assert.equal(S.q('bean'), 2); assert.ok(!w.zones.some((q) => q.toll), 'Мёгэн отпустила верёвку'); assert.ok(leadOf(w).hp <= hp);
  go(w, 'peak'); settle(w, 1); assert.ok(S.heard('peakIn')); assert.equal(S.q('bean'), -1); assert.equal(S.q('oldyear'), 0); return w;
}
/** Бой: позвать каждого, кого знаешь, и победить. */
function duel(w) {
  const S = tale(w); act(w, 'toshi'); assert.equal(S.q('oldyear'), 1); put(w, 0, -8); run(w, 0.4); if (w.phase === 'story') read(w); const e = w.ents.find((q) => q.kind === 'year'); assert.ok(e && w.arena, 'Старый Год встал'); const names = LOST.filter((k) => S.f['nm_' + k]), max = e.hp;
  for (const id of names) { const h = leadOf(w); h.x = h.px = e.x + 1.5; h.z = h.pz = e.z; h.hp = h.maxHp; set(e, 'stagger'); e.ft = 0; run(w, STEP * 2); assert.equal(h.hint?.k, 'call', `есть кого звать: ${id}`); const n = e.gone?.length || 0; run(w, STEP, { use: true }); assert.equal(e.gone.length, n + 1); set(e, 'idle'); }
  assert.ok(e.hp < max - e.maxHp * 0.12 * (names.length - 0.5), 'каждое имя отнимает силы'); set(e, 'stagger'); e.ft = 0; run(w, STEP * 2); assert.notEqual(leadOf(w).hint?.k, 'call', 'звать больше некого'); beat(w, 'year'); run(w, 1.6); assert.equal(w.scene, names.length === 7 ? 'yearOut' : 'yearOut'); return names.length;
}

test('«Лишняя чашка» проходится целиком, все три развязки', () => {
  for (const [end, all, home, answer] of [['let', false, false, 1], ['self', false, true, 2], ['open', true, true, 1], ['let', true, false, 3]]) {
    const w = climb(all, home), S = tale(w); assert.equal(duel(w), all ? 7 : 4); read(w, [answer]); settle(w, 3); assert.equal(S.f.misoka, end); assert.equal(S.q('oldyear'), -1); assert.equal(w.tale.place, 'misoka'); assert.ok(S.lit('peak')); assert.ok(S.heard('misokaAfter_' + end)); assert.ok(!w.arena);
    const gift = { let: 'luckyear', self: 'ownname', open: 'fullhouse' }[end]; assert.ok(leadOf(w).boons[gift], gift); assert.equal(w.folk.some((o) => o.who === 'toshi'), end !== 'let'); assert.equal(w.folk.some((o) => o.who === 'ryuhei'), end === 'open');
    const talks = new Set(); for (const o of [...w.folk]) if (!['maskman', 'tama', 'urchin'].includes(o.who) && !o.who.startsWith('rest_')) { act(w, o.who); talks.add(o.who); } assert.ok(talks.size >= 9); assert.ok(S.heard('densi_' + end)); assert.ok(S.heard('sudzu_' + end));
    go(w, 'stairs'); settle(w, 1); act(w, 'megen'); act(w, 'megen'); assert.ok(S.heard('megen_' + end)); if (end === 'open') { act(w, 'shino'); assert.ok(S.heard('shinoHome')); } go(w, 'peak'); settle(w, 1); act(w, 'seats'); go(w, 'stairs'); go(w, 'misoka'); if (end === 'open') act(w, 'shino');
    const v = copy(w); assert.equal(tale(v).f.misoka, end); act(v, 'sleigh', [1]); settle(v, 3); assert.equal(v.tale.place, 'village'); assert.notEqual(mainOf(tale(v)), 'oldyear'); act(v, 'sleigh', [1]); settle(v, 3); assert.equal(v.tale.place, 'misoka', 'сани возят и потом');
  }
});

test('сто восемь ударов: тридцать отбитых — колокол признал, три пропущенных — всё сначала', () => {
  const w = arrive(), S = tale(w), h = leadOf(w); go(w, 'stairs'); settle(w, 1); act(w, 'megen'); act(w, 'bellRope', [1]); assert.equal(S.q('bells108'), 0); if (!w.toll) act(w, 'megen', [1]); assert.ok(w.toll, 'счёт пошёл');
  const play = (hit, most) => { let t = 0; while (w.toll && w.phase === 'fight' && t < 260 && w.toll.n < most) { const q = w.zones.find((z) => z.toll && !z.hit.length), d = q ? Math.hypot(h.x - q.x, h.z - q.z) - q.r : 99; if (Math.hypot(h.x, h.z + 30) > 1.5) put(w, 0, -30); step(w, [{ ...idle, aim: Math.PI, block: hit && d < 1.4 && d > -0.6 }]); w.events.length = 0; t += STEP; } return t; };
  const lives = h.hp; play(false, 200); assert.ok(!w.toll, 'три промаха'); assert.equal(h.hp, lives, 'жизней игра не берёт'); settle(w, 1.5); assert.equal(S.q('bells108'), 0);
  act(w, 'bellRope', [1]); assert.ok(w.toll); play(true, TOLL.need); assert.ok(w.toll?.n >= TOLL.need, `отбито ${w.toll?.n ?? S.f.tollLast}`); play(false, 200); settle(w, 1.5); assert.equal(S.q('bells108'), -1); assert.ok(h.boons.calmbell); assert.ok(S.f.toll >= TOLL.need); assert.ok(beatOf(107) >= 0.62 && beatOf(0) > beatOf(50));
});

test('записки, бочка с должником и подарки', () => {
  const w = arrive(), S = tale(w); act(w, 'fortune'); assert.equal(S.q('fortune'), 0); assert.ok(S.f.bad); act(w, 'omiPine'); assert.equal(S.q('fortune'), -1); assert.ok(leadOf(w).boons.luck); act(w, 'omiPine'); assert.ok(S.f.fortune, 'одна записка за вечер');
  for (const id of Object.keys(MISOKA.deeds).filter((k) => /^gift\d/.test(k))) { act(w, id); assert.ok(S.f[id]); assert.throws(() => act(w, id), 'второй раз не открыть'); }
  for (const [i, how] of ['tell', 'hush', 'pay'].entries()) { const v = arrive(), T = tale(v); v.tale.items.mon = 40; act(v, 'zenpati'); assert.equal(T.q('barrel'), 0); act(v, 'zenpati'); act(v, 'debtBarrel'); assert.equal(T.q('barrel'), 1); act(v, 'debtBarrel'); act(v, 'zenpati', [i + 1]); assert.equal(T.f.barrel, how); assert.equal(T.q('barrel'), -1); act(v, 'zenpati'); if (how === 'hush') { go(v, 'slope'); settle(v, 1); act(v, 'monjiro'); } }
  const p = arrive(); p.tale.items.mon = 3; act(p, 'zenpati'); act(p, 'debtBarrel'); act(p, 'zenpati', [3, 1]); assert.notEqual(tale(p).f.barrel, 'pay', 'в долг не выкупить');
});

/** Усадьба после развязки в Мисоке: сани с рисом уже во дворе. */
function yard(end, q = {}, f = {}) {
  const T = JSON.parse(saveOf(start())); Object.assign(T, { place: 'estate', spot: null }); Object.assign(T.q, { sled: -1, cups: -1, mask12: -1, bean: -1, oldyear: -1 }, q); Object.assign(T.f, { misoka: end }, f); T.heard = { ...T.heard, wake: 1, gen0: 1, mate: 1, genLit: 1 }; const w = newStory(5, readSave(JSON.stringify(T))); run(w, 0.5); if (w.phase === 'story') read(w); return w;
}
const sitting = (w) => w.folk.filter((o) => o.job === 'sit').map((o) => o.who).sort();

test('«Общий стол»: приходят те, кого Яоми не бросила, а чашек всегда на одну больше', () => {
  for (const [end, dad] of [['let', false], ['self', true], ['open', false]]) {
    const w = yard(end, dad ? { gatekeeper: -1, crane: -1, goat: -1, steel: -1, duel: -1 } : {}, dad ? { rinHome: 1, tomoe: 'alive', ito: 'dead' } : {}), S = tale(w); assert.equal(S.q('table'), 0); assert.equal(w.folk.some((o) => o.who === 'toshi'), end !== 'let'); act(w, 'feastBox', [2]); assert.equal(S.q('table'), 0, 'можно не спешить'); act(w, end === 'let' ? 'feastBox' : 'toshi', [1]); assert.equal(S.q('table'), 1); run(w, 0.2);
    assert.deepEqual(sitting(w), ['gen', 'saburo', 'sudzu', ...(end === 'let' ? [] : ['toshi']), ...(dad ? ['den', 'jiro', 'mitsu', 'rin', 'tetsu', 'tomoe'] : [])].sort()); act(w, 'feastCup'); assert.equal(S.q('table'), 1, 'считать рано');
    for (const id of sitting(w)) { act(w, id); act(w, id); assert.ok(S.f['sat_' + id], id); } assert.equal(S.q('table'), 2); if (dad) act(w, 'gone_ito'); act(w, 'feastCup'); assert.equal(S.q('table'), -1); assert.equal(sitting(w).includes('old'), dad); if (dad) { act(w, 'old'); act(w, 'old'); assert.ok(S.heard('dadTable2')); } else act(w, 'feastCup');
    const v = copy(w); assert.ok(tale(v).f.feastOn, 'сохранение помнит гостей'); go(v, 'village'); go(v, 'estate'); settle(v, 1); assert.deepEqual(sitting(v), [], 'гости разошлись'); assert.ok(v.folk.some((o) => o.who === 'gen')); act(v, 'feastCup', [1]); run(v, 0.2); assert.ok(sitting(v).length >= 3, 'и пришли снова');
    if (!dad) { v.tale.q.gatekeeper = -1; act(v, 'feastCup'); run(v, 0.2); assert.ok(sitting(v).includes('old'), 'отца можно позвать и потом'); }
  }
});

test('снежки: три попадания, и в сугроб; жизнь не тратится, точный блок отбивает назад', () => {
  const w = arrive(), S = tale(w), h = leadOf(w), hp = h.hp, kids = () => w.ents.filter((e) => e.kind === 'snowkid'); act(w, 'urchin'); act(w, 'tama', [2]); assert.ok(!w.snow, 'можно не играть'); act(w, 'tama', [1]); assert.ok(w.snow); assert.equal(S.q('snowball'), 0); assert.equal(kids().length, 3); assert.ok(h.z > FIELD.z1 - 3 && h.z < FIELD.z1);
  run(w, 1.7); assert.ok(!w.folk.some((o) => o.who === 'urchin'), 'ребята уже на поле'); run(w, STEP, { skill: true }); run(w, STEP, { ult: true }); assert.ok(!['iai', 'ult'].includes(h.st), 'приёмов тут нет');
  // бросок летит и считает попадание; Яоми не выйти за край
  const k = kids()[0]; for (const o of kids()) { o.wait = 99; o.hop = 99; } const aim = () => { k.x = k.px = 24; k.z = k.pz = 23.6; k.vx = k.vz = 0; h.x = h.px = 24; h.z = h.pz = 20.4; h.grace = k.grace = 0; }; for (let n = 1; n <= MARKS; n++) { aim(); set(k, 'idle'); set(h, 'idle'); run(w, STEP, { atk: true, aim: 0 }); for (let i = 0; i < 40; i++) { k.wait = k.hop = 99; k.x = k.px = 24; k.z = k.pz = 23.6; run(w, STEP); } assert.equal(k.marks, n); } assert.ok(k.out); assert.equal(k.st, 'sat');
  const fly = (o) => { const q = kids()[1]; w.shots = [{ id: w.nextId++, owner: q.id, foe: true, kind: 'snow', x: h.x, z: h.z - 2, px: h.x, pz: h.z - 2, f: 0, vx: 0, vz: 12, dmg: 0, push: 3, life: 1.2, r: 0.3, hit: [] }]; return run(w, 0.3, o); };
  h.x = h.px = 24; h.z = h.pz = 29; h.f = Math.PI; h.grace = 0; set(h, 'idle'); fly({}); assert.equal(h.marks, 1); assert.equal(h.hp, hp, 'жизнь на месте');
  h.grace = 0; run(w, 0.5); h.x = h.px = 24; h.z = h.pz = 29; h.f = h.pf = Math.PI; h.shield = -9; const back = fly({ block: true, aim: Math.PI }); assert.equal(h.marks, 1); assert.ok(back.some((e) => e.type === 'snowback')); assert.ok(w.shots.some((s) => s.back && !s.foe));
  for (const o of kids()) { o.marks = MARKS; o.out = true; } run(w, 1); assert.ok(w.snow); settle(w, 1.5); assert.ok(!w.snow); assert.equal(kids().length, 0); assert.equal(S.q('snowball'), -1); assert.equal(h.marks, undefined); assert.ok(w.folk.some((o) => o.who === 'urchin')); const mon = w.tale.items.mon;
  // проиграть тоже можно, а потом выиграть ещё раз
  act(w, 'tama', [1]); h.out = true; set(h, 'sat'); run(w, 1); settle(w, 1.6); assert.ok(S.heard('snowLost')); assert.equal(h.st, 'idle'); act(w, 'tama', [1]); for (const o of kids()) o.out = true; run(w, 1); settle(w, 1.6); assert.ok(S.heard('snowMore')); assert.ok(w.tale.items.mon > mon);
  // ушли, не доиграв, — игры нет
  act(w, 'tama', [1]); assert.ok(w.snow); const v = copy(w); assert.ok(!v.snow && !tale(v).f.snowOn);
});

test('снежки доигрываются сами: бот бросает, ребята уворачиваются, кто-то всегда вылетает', () => {
  let won = 0; for (let n = 0; n < 6; n++) { const w = arrive(); w.rs = 100 + n * 77; act(w, 'tama', [1]); let t = 0; for (; w.snow && t < 120; t += STEP) { step(w, [{ ...idle, ...snowBot(w, leadOf(w)) }]); w.events.length = 0; for (const e of w.ents) assert.ok(e.x >= FIELD.x0 && e.x <= FIELD.x1 && e.z >= FIELD.z0 && e.z <= FIELD.z1); } assert.ok(t < 120, 'игра кончается'); assert.ok(t > 5, `слишком быстро: ${t}`); settle(w, 1); won += tale(w).heard('snowWon') ? 1 : 0; } assert.ok(won > 0);
});

test('снежки по сети: гостья играет вместе со всеми, и у неё тот же счёт', () => {
  const w = newStory(8, readSave(saveOf(arrive())), { mates: [null, 'reya'] }); w.later = []; run(w, 0.3); if (w.phase === 'story') read(w); act(w, 'tama', [1]); assert.ok(w.snow); const kids = (v) => v.ents.filter((e) => e.kind === 'snowkid'); assert.equal(kids(w).length, 4, 'на двоих — четверо');
  const LAG = 4, gw = Object.assign(JSON.parse(snapshot(w)), { ghost: true, crumbs: [], live: {}, later: [], events: [] }), host = createHost(), guest = createGuest(1), up = [], down = [], me = (v) => v.ents.find((e) => e.player === 1), heard = new Set(); let two = 0, far = 0, n = 0, ended = 0;
  for (let i = 0; i < 60 * 120 && ended < 60; i++) {
    while (up.length && up[0][0] <= i) host.receive(1, JSON.parse(up.shift()[1]));
    while (down.length && down[0][0] <= i) { const x = me(gw).x, z = me(gw).z; guest.apply(gw, JSON.parse(down.shift()[1])).forEach((e) => heard.add(e.type)); n++; if (Math.hypot(me(gw).x - x, me(gw).z - z) > 0.6) far++; }
    const my = [0, unpack(pack(w.snow ? { ...idle, ...snowBot(w, leadOf(w)) } : idle))]; host.step(w, my); const m = host.snap(w, my); if (m) down.push([i + LAG, JSON.stringify(m)]);
    guest.step(gw, gw.snow ? { ...idle, ...snowBot(gw, me(gw)) } : idle, (d) => up.push([i + LAG, JSON.stringify(d)])).forEach((e) => heard.add(e.type));
    two = Math.max(two, w.shots.filter((s) => s.kind === 'snow' && s.owner === me(w).id).length); if (!w.snow) ended++; else if (gw.snow) assert.equal(kids(gw).length, 4);
  }
  assert.ok(!w.snow && !gw.snow, 'кончилась у обеих'); assert.equal(two, 2, 'Рэя бросает по два'); assert.equal(kids(gw).length, 0); assert.equal(me(gw).marks, undefined); assert.equal(gw.scene, w.scene); assert.ok(['snowWon', 'snowLost'].includes(w.scene)); assert.ok(far / n < 0.05, `рывков ${far} из ${n}`); for (const t of ['splat', 'snowhit', 'snowout']) assert.ok(heard.has(t), t);
});

test('после развязки снег лежит и дома: ничего не перегорожено, до всех можно дойти', () => {
  for (const id of Object.keys(WHITE)) {
    const P = PLACES[id], R = placeRoom(id, 1, true), was = placeRoom(id, 1); assert.ok(R.P.cover > 0 && !was.P.cover); assert.equal(R.land, was.land, 'земля та же'); assert.ok(R.props.length > was.props.length); assert.equal(underfoot(R, ...P.lantern.map((v) => v + 3)), 'snow');
    const ok = flood(R, ...(P.start || [P.lantern[0], P.lantern[1] + 3.4])), [hx, hz] = P.half; for (const f of P.folk) assert.ok(ok(f.x, f.z, 1.6), `${id}: ${f.id}`); for (const m of P.marks) assert.ok(ok(m.x, m.z, m.r > 0 ? m.r : 2), `${id}: ${m.id}`); for (const e of P.exits) assert.ok(ok(e.side === 'e' ? hx - 1 : e.side === 'w' ? 1 - hx : e.at, e.side === 's' ? hz - 1 : e.side === 'n' ? 1 - hz : e.at, 1), `${id}: ${e.to}`);
  }
  const w = yard('let'); assert.ok(w.room.white); assert.ok(tale(w).heard('whiteHome')); const T = JSON.parse(saveOf(start())); assert.ok(!newStory(5, readSave(JSON.stringify(T))).room.white, 'до развязки снега нет');
});

test('ни один разговор Мисоки не потерян: каждый кто-нибудь да скажет', () => {
  const file = (f) => readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), text = file('text'), from = text.lastIndexOf('Дополнение «Лишняя чашка»'); assert.ok(from > 0);
  const ids = [...text.slice(from, text.indexOf('«ВСЕ СМОТРЯТ ВВЕРХ»', from)).matchAll(/^    (\w+): \[/gm)].map((m) => m[1]).filter((id) => TEXT.talks[id]), said = new Set([...(file('misoka') + file('places') + file('homes')).matchAll(/'(\w+)'/g)].map((m) => m[1])); assert.ok(ids.length > 180, `${ids.length} разговоров`);
  for (const t of Object.values(TEXT.talks)) for (const l of t) for (const [, to] of l.ask || []) said.add(to);
  for (const id of ['densi', 'kima', 'tokuzo', 'tise', 'kama', 'sawa']) for (const k of ['0', '1', '2', 'Cup']) said.add(id + k); for (const id of ['kyubei', 'shinta', 'toku', 'yohei', 'shino']) said.add(id + 'House'); for (let i = 0; i < 8; i++) for (const k of ['fate', 'mk', 'gift', 'urchin']) said.add(k + i); for (const id of ['snowWon', 'snowMore', 'snowLost']) said.add(id); for (const g of GUESTS) said.add('whiteHome').add('fs_' + g.id).add(`fs_${g.id}2`);
  assert.deepEqual(ids.filter((id) => !/_(let|self|open|tell|hush|pay)$/.test(id) && !said.has(id)), [], 'этого никто не говорит');
  for (const who of ['toshi', 'densi', 'kima', 'tokuzo', 'tise', 'kama', 'sawa', 'tomezo', 'momo', 'sudzu', 'megen', 'misokaAfter', 'seats']) for (const end of ['let', 'self', 'open']) assert.ok(TEXT.talks[`${who}_${end}`] || (who === 'toshi' && end === 'let'), `${who}_${end}`);
  for (const id of [...MISOKA.main, ...MISOKA.side]) assert.ok(QUESTS[id], id); assert.deepEqual(new Set(Object.keys(TEXT.lost)), new Set(LOST));
});

test('следы: нога продавливает снег, бег — глубже, метель заметает', () => {
  const T = createTracks(); T.reset('x', 40); assert.equal(T.at(3, 3), 0); T.foot(3, 3, 0, 1, false); const walk = T.at(3.15, 3); T.foot(10, 3, 0, 1, true); assert.ok(walk > 0.5 && T.at(10.15, 3) > walk); assert.equal(T.at(5, 5), 0);
  T.trail('sled', [0, 0, 0, 10]); assert.ok(T.at(0.5, 5) > 0.5 && T.at(-0.5, 5) > 0.5, 'две борозды'); let sent = 0; T.flush((map, box) => { assert.equal(map.length, TRACK * TRACK); assert.ok(box[0] >= 0 && box[2] > 0 && box[0] + box[2] <= TRACK); sent++; }); assert.ok(sent > 0); T.flush(() => assert.fail('второй раз слать нечего'));
  for (let t = 0; t < 400; t += 0.1) T.snow(0.1); assert.equal(T.at(10.15, 3), 0, 'замело'); T.reset('y', 30); assert.equal(T.place, 'y');
});

test('гостья по сети сама зовёт Старый Год по имени, и все видят, чья шуба упала', () => {
  const T = JSON.parse(saveOf(newStory(5))); Object.assign(T, { place: 'peak', spot: { place: 'peak', x: 0, z: -4 }, lit: { village: 1, misoka: 1 }, party: ['yaomi'] }); T.q = { sled: -1, cups: -1, mask12: -1, bean: -1, oldyear: 1 }; T.heard = { wake: 1, peakIn: 1, yearIn: 1, mate: 1 }; Object.assign(T.f, { nm_kyubei: 1, nm_yohei: 1 });
  const w = newStory(5, readSave(JSON.stringify(T)), { mates: [null, 'reya'] }), host = createHost(); w.later = []; w.scene = null; w.phase = 'fight'; tale(w).camp('year'); run(w, 0.5); if (w.phase === 'story') read(w); const e = w.ents.find((q) => q.kind === 'year'), b = w.ents.find((q) => q.player === 1); assert.ok(e && b);
  let s = 0; const send = (c = {}) => { e.x = e.px = 0; e.z = e.pz = -10; b.x = b.px = 1.5; b.z = b.pz = -10; b.hp = b.maxHp; host.receive(1, { s: s++, c: [[0, 0, null, c.use ? 256 : 0, 0]] }); host.step(w, [0, idle]); }; set(e, 'stagger'); for (let i = 0; i < 6; i++) { e.t = 0; send(); } assert.equal(b.hint?.k, 'call'); send({ use: true }); send();
  const seen = JSON.parse(snapshot(w)).ents.find((q) => q.kind === 'year'); assert.equal(seen.gone.length, 1); assert.equal(seen.fallen.length, 1); assert.ok(LOST.includes(seen.gone[0]));
});
