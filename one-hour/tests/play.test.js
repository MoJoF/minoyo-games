// Правила, тексты, сохранение и файлы. Запуск: node --test one-hour/tests/
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { T } from '../texts.js';
import { glyphOf, width, wrap } from '../js/font.js';
import { padOf } from '../js/input.js';
import { PLACES, level } from '../js/levels.js';
import { flagsOf, fresh, readSave } from '../js/saves.js';
import { above, begin, crew, fits, helpers, lid, offer, pianoCircles, replace, sofaAt, spot, step, task, words } from '../js/sim.js';
import { SONGS } from '../js/sound.js';
import { ALL, crewOf, pram, stairs, yard } from './pilot.js';
import { nextCard } from '../js/credits.js';
import { chat, fill, mutter, reply, spoken } from '../js/say.js';
import { BEAT, PHRASE, npc } from '../js/deeds.js';

const ROOT = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, ROOT), 'utf8'), run = (s, sec, f = () => {}) => { for (let i = 0; i < sec * 60; i++) { f(s, i / 60); step(s, s.inp || {}, 1 / 60); } return s; };
const held = (place, at, slots, q = {}) => { const s = begin(place, crewOf(slots.length, 0), { at }); s.inp = {}; s.men.forEach((m, i) => { m.slot = slots[i]; [m.x, m.y] = spot(s.piano, slots[i]); s.inp[m.id] = { x: 0, y: 0, l: 0, n: 0, ...q }; }); return s; };
const STEPS = { x: 342, y: 110, a: Math.PI / 2 }, FLAT = { x: 250, y: 220, a: Math.PI };

for (const [n, b] of [[1, 2], [2, 0], [3, 0], [4, 0]]) for (const [name, go] of [['двор', yard], ['подъезд', stairs], ['третий этаж', pram]]) test(`${name}: ${n} чел. и ${b} бот. проходят от начала до конца`, () => { const r = go(n, b); assert.ok(r.s.end, `рояль в ${r.s.piano.x | 0}, ${r.s.piano.y | 0}`); assert.equal(r.seen.filter((k) => k === 'song').length, 3); });

for (const place of PLACES.slice(3)) for (const [n, b] of [[1, 3], [2, 0], [4, 0]]) test(`${place}: ${n} чел. и ${b} бот. проходят от начала до конца`, () => { const r = ALL[place](n, b, 7919), s = r.s; assert.ok(s.end, `рояль в ${s.piano.x | 0}, ${s.piano.y | 0}, ${s.piano.z | 0}; не вышло: ${r.ok.filter((o) => !o[1]).map((o) => o[0])}`); assert.equal(r.seen.filter((k) => k === 'song').length, level(place).songs.length); assert.deepEqual(r.ok.filter((o) => !o[1]), []); });

const one = (place, at, f = {}, n = 1) => { const s = begin(place, crewOf(n, 0), { at, f }); s.inp = {}; for (const m of s.men) s.inp[m.id] = { x: 0, y: 0, l: 0, n: 0 }; step(s, s.inp, 1 / 60); return s; }, press = (s, i = 0) => { s.inp[s.men[i].id].n++; step(s, s.inp, 1 / 60); }, put = (s, [x, y], i = 0) => Object.assign(s.men[i], { x, y, slot: -1, want: undefined });
const LAND = { x: 230, y: 56, a: 0 };
test('дед играет, пока рояль держат ровно: качнули — начинает фразу сначала, а не всё сначала', () => {
  const s = one('ded', LAND, {}, 2); s.men.forEach((m, i) => { m.slot = 2 + i; }); const go = (sec) => run(s, sec, () => { s.piano.tip = s.piano.tv = 0; }); for (let i = 0; i < 30 && !s.play?.i; i++) go(1); assert.ok(s.play.i > 0, 'дед так и не сел'); go(PHRASE * BEAT * 1.1); assert.equal(task(s), 'dedHold'); assert.ok(s.play.i > PHRASE && s.mute === 1, `сыграл ${s.play.i}`);
  s.piano.tip = 0.45; step(s, s.inp, 1 / 60); assert.equal(s.play.i, PHRASE); assert.equal(s.play.miss, 1); go(PHRASE * BEAT * 3 + 4); assert.ok(s.f.played && s.mute === 0, `доиграл до ${s.play.i}`); assert.equal(task(s), 'go5');
});
test('деду не подойти к клавишам — просит развернуть, а не садится в стену', () => { const s = one('ded', { x: 230, y: 40, a: Math.PI / 2 }); const heard = new Set(); run(s, 40, () => s.talk.forEach((t) => heard.add(t.key))); assert.ok(!s.f.played && !npc(s, 'ded').sit); assert.equal(task(s), 'dedKeys'); assert.ok(heard.has('dedTurn')); });
test('кота можно посадить на крышку: он ходит и кренит рояль, а при падении спрыгивает целым', () => {
  const s = one('flood'), cat = s.items.find((i) => i.kind === 'cat'), m = s.men[0]; assert.equal(task(s), 'cat'); cat.held = m.id; m.item = cat.id; put(s, [s.piano.x + 34, s.piano.y]); assert.equal(offer(s, m).k, 'lid'); press(s); assert.ok(s.f.cat && s.cat.on && cat.hid && m.item === -1); let most = 0; run(s, 12, () => { most = Math.max(most, Math.abs(s.piano.tip)); }); assert.ok(most > 0.01 && most < 0.4, `крен ${most}`);
  s.piano.over = 1; run(s, 0.3); assert.ok(!s.cat && !cat.hid); assert.ok(level('flood').floors.some((f) => cat.x > f.x0 && cat.x < f.x1 && cat.y > f.y0 && cat.y < f.y1));
});
test('на мокром падает тот, кто резко развернулся, а кот в руках не выскальзывает', () => { const go = (item) => { const s = one('flood'), m = s.men[0]; s.npc[0].r = 0; Object.assign(m, { x: 150, y: 60, item }); if (item >= 0) s.items[item].held = m.id; let fell = 0; for (const x of [1, -1]) { s.inp[1].x = x; run(s, 0.7, () => { fell ||= m.down > 0; }); } return fell; }; assert.equal(go(-1), true); assert.equal(go(0), false); });
test('вентиль: вода уходит, пол высыхает, с котом или без него', () => { const s = one('flood', { x: 60, y: 60, a: 0 }), L = level('flood'); assert.equal(task(s), 'valve'); put(s, L.valve.at); assert.equal(offer(s, s.men[0]).k, 'valve'); assert.equal(s.wet, 1); press(s); run(s, 12); assert.ok(s.f.valve && s.wet < 0.2); assert.equal(task(s), 'go6'); });
test('диван навстречу: садятся отдохнуть, встают с третьего тычка и идут прямо по роялю', () => {
  const s = one('sofa', { x: 28, y: 330, a: Math.PI / 2 }); run(s, 20); assert.equal(s.sofa.st, 'rest'); assert.equal(task(s), 'poke'); assert.ok(sofaAt(s.sofa).every((b) => pianoCircles(s.piano).every(([x, y]) => Math.hypot(x - b.x, y - b.y) > b.r)), 'сели поодаль от рояля');
  run(s, 30); assert.equal(s.sofa.st, 'rest', 'сами не встанут'); put(s, [58, 330]); s.piano.over = 2; assert.notEqual(offer(s, s.men[0])?.k, 'poke', 'упавший рояль важнее'); s.piano.over = 0; for (let i = 0; i < 3; i++) { assert.equal(offer(s, s.men[0]).k, 'poke', 'докричишься и из-за рояля'); press(s); run(s, 0.4); } assert.ok(s.sofa.go); assert.equal(task(s), 'sofaBye');
  const at = [s.piano.x, s.piano.y]; let on = 0, high = 0, pushed = 0; run(s, 30, () => { if (!s.sofa) return; on += sofaAt(s.sofa).some((b) => lid(s.piano, b.x, b.y) > 0.9); high = Math.max(high, above(s, s.sofa.x, s.sofa.y)); pushed = Math.max(pushed, Math.hypot(s.piano.x - at[0], s.piano.y - at[1])); }); assert.ok(on > 200 && high > 20, 'прошли по крышке'); assert.ok(pushed < 3, `рояль сдвинули на ${pushed}`); assert.ok(s.f.passed && !s.sofa); assert.equal(task(s), 'go7'); assert.ok(s.ev.length);
});
test('под чужими шагами рояль качается, а когда он накренился — ждут', () => {
  const go = (tip) => { const s = one('sofa', { x: 28, y: 330, a: Math.PI / 2 }); run(s, 20); s.sofa.st = 'go'; s.sofa.go = 1; let k = 0, seen = 0; while (!s.sofa.on && k++ < 1200) run(s, 1 / 60); run(s, 0.5); if (tip) { const { x, y } = s.sofa; run(s, 1.5, () => { s.piano.tip = 0.4; s.piano.tv = 0; }); assert.ok(Math.hypot(s.sofa.x - x, s.sofa.y - y) < 0.01, 'идут по накренившемуся'); return 0; } run(s, 3, () => { seen = Math.max(seen, Math.abs(s.piano.tip)); }); return seen; }; go(1); assert.ok(go(0) > 0.05, 'рояль не шелохнулся');
  const s = one('sofa', { x: 28, y: 330, a: Math.PI / 2 }); run(s, 20); Object.assign(s.sofa, { st: 'go', go: 1 }); s.piano.over = 2; s.piano.tip = Math.PI / 2; run(s, 12); assert.ok(s.sofa && !s.sofa.on, 'по лежачему не ходят');
});
test('на шестом нет ниши: где бы рояль ни стоял в проходе, рядом с диваном он не встанет', () => {
  for (const place of ['sofa', 'sofa2']) { const L = level(place); assert.ok(fits(place, { x: 28, y: 200, a: Math.PI / 2 }), 'рояль в проход входит'); let tried = 0;
    for (let y = 100; y <= 290; y += 5) for (let x = 10; x < 130; x += 2) for (const a of [Math.PI / 2, -Math.PI / 2, 1.2, 1.9, 0]) { if (!fits(place, { x, y, a })) continue; tried++; const least = Math.min(...pianoCircles({ x, y, a }).map(([q]) => q)) - 8; assert.ok(least < 35, `${place}: рояль спрятался в ${x}, ${y}`); } assert.ok(tried > 100); assert.ok(L.floors.every((f) => !(f.x0 > 40 && f.y0 >= 100 && f.y1 <= 300)), 'лишняя площадка сбоку'); }
});
test('в узком проходе никого не выносит за перила', () => { for (const place of ['sofa', 'sofa2']) { const L = level(place); for (const [n, b] of [[1, 3], [4, 0]]) { const old = globalThis.LOG; let off = 0, looks = 0; globalThis.LOG = (s) => { looks++; for (const m of s.men) if (!L.floors.some((f) => m.x > f.x0 - 1 && m.x < f.x1 + 1 && m.y > f.y0 - 1 && m.y < f.y1 + 1)) off++; }; try { ALL[place](n, b, 7919); } finally { globalThis.LOG = old; } assert.ok(looks > 500, 'автопилот не подсматривали'); assert.equal(off, 0, place); } } });
test('гости затягивают в танец, вырваться можно кнопкой, а музыку — выключить', () => {
  const s = one('party', { x: 150, y: 244, a: Math.PI }), m = s.men[0]; m.slot = 1; run(s, 1); put(s, [54, 150]); run(s, 6, () => { if (!m.dance) put(s, [54, 150]); }); assert.ok(s.ev.some((e) => e.k === 'whee')); s.npc.forEach((q) => { q.x = 54; q.y = 150; }); m.free = 0; m.dance = 0; put(s, [54, 150]); step(s, s.inp, 1 / 60); assert.ok(m.dance > 0); assert.equal(offer(s, m).k, 'loose'); for (let i = 0; i < 6 && m.dance > 0; i++) press(s); assert.ok(!(m.dance > 0) && m.free > 0);
  put(s, [30, 172]); assert.equal(offer(s, m).k, 'mute'); press(s); assert.ok(s.ring.off > 10 && s.f.danced); run(s, 3); assert.equal(s.mute, 1); assert.equal(task(s), 'dash'); run(s, 20); assert.equal(s.mute, 0); assert.ok(s.ring.off <= 0);
});
test('на тихом этаже шум будит мальчика, но ничего не начинается заново', () => {
  const s = one('hush', { x: 300, y: 52, a: Math.PI }); run(s, 2); assert.ok(s.noise < 0.1); const at = s.piano.x; s.noise = 1.05; run(s, 0.1); assert.ok(s.lull > 0 && s.noise < 0.6); assert.equal(task(s), 'lull'); assert.deepEqual(s.talk.filter((t) => t.key === 'hushWake').map((t) => t.i), [0, 1]); run(s, 9); assert.ok(!(s.lull > 0)); assert.ok(Math.abs(s.piano.x - at) < 6 && !s.end);
  const duck = s.items.find((i) => i.kind === 'duck'), m = s.men[0]; s.noise = 0; put(s, [duck.x + 3, duck.y]); s.inp[1].x = -1; run(s, 0.2); assert.ok(s.ev.some((e) => e.k === 'quack') && s.noise > 0.25); s.noise = 0; duck.t = 0; put(s, [duck.x + 3, duck.y]); Object.assign(s.inp[1], { x: -1, l: 1 }); run(s, 0.2); assert.ok(s.noise < 0.1 && m.tip, 'на цыпочках уточку не слышно');
  for (const set of Object.values(T.mutter)) assert.ok(set.hush.length > 3);
});
test('девятый: разуться, ковёр, чай всем, звонок — и рояль снова в руках', () => {
  const s = one('top', { x: 250, y: 236, a: 0 }, {}, 2), L = level('top'); run(s, 2); assert.equal(task(s), 'shoes'); for (const i of [0, 1]) { put(s, L.shoes.at, i); assert.equal(offer(s, s.men[i]).k, 'shoes'); press(s, i); put(s, [260, 180 + i * 20], i); } run(s, 1); assert.ok(s.f.shoes); assert.equal(task(s), 'rug'); Object.assign(s.piano, { x: 95, y: 57, vx: 0, vy: 0, w: 0 }); run(s, 2); assert.ok(s.f.placed); assert.equal(task(s), 'tea');
  put(s, spot(s.piano, 2)); assert.equal(offer(s, s.men[0]), null, 'рояль уже не берут'); for (const i of [0, 1]) { put(s, [80, 236], i); assert.equal(offer(s, s.men[i]).k, 'tea'); press(s, i); } run(s, 60); assert.ok(s.f.tea && s.f.turn, 'позвонили'); assert.equal(task(s), 'topOut'); put(s, spot(s.piano, 2)); assert.equal(offer(s, s.men[0]).k, 'grab');
});
test('один ушёл и чая не пьёт — звонок всё равно раздастся', () => { const s = one('top', { x: 95, y: 57, a: 0 }, { shoes: 1 }, 2); run(s, 3); put(s, [80, 236]); press(s); run(s, 70); assert.ok(s.f.turn); });
test('колыбельная: нажать на клавиши несколько раз, и мальчик спит', () => { const s = one('hush2'), p = s.piano, m = s.men[0]; for (let i = 0; i < 8; i++) { put(s, [p.x - Math.cos(p.a) * 40, p.y - Math.sin(p.a) * 40]); assert.equal(offer(s, m).k, 'play'); press(s); } run(s, 1); assert.ok(s.f.asleep); assert.notEqual(offer(s, m)?.k, 'play'); });
test('хозяйка идёт следом, под рояль не лезет и об него не бьётся', () => { const r = ALL.flood2(2, 0, 7919), s = r.s, h = npc(s, 'host'), L = level('flood2'); assert.ok(h && h.r === 0); const d = Math.hypot(h.x - s.piano.x, h.y - s.piano.y); assert.ok(d > 25 && d < 190, `на расстоянии ${d | 0}`); assert.ok(h.x > 0 && h.y > 0 && h.x < L.size[0] && h.y < L.size[1]); });
test('кот на обратной дороге спрыгивает, когда рояль упал, и сам возвращается', () => { const s = one('flood2'); assert.ok(s.cat.on); Object.assign(s.piano, { over: 1, tip: 1.2, tv: 2 }); run(s, 0.3); assert.ok(!s.cat.on); Object.assign(s.piano, { over: 0, tip: 0, tv: 0 }); run(s, 6); assert.ok(s.cat.on); });
test('борт закрывает игрок, и только когда рояль в кузове', () => { const s = one('yard2'), L = level('yard2'), m = s.men[0]; put(s, L.load.at); assert.notEqual(offer(s, m)?.k, 'shut'); Object.assign(s.piano, { x: 101, y: 245, a: 0, vx: 0, vy: 0, w: 0 }); run(s, 1); put(s, L.load.at); assert.equal(offer(s, m).k, 'shut'); assert.ok(!s.end); press(s); run(s, 25); assert.ok(s.f.shut && s.end); });
test('кто держит рояль, прижавшись к стене, стоит на ногах', () => { const s = one('yard2', { x: 100, y: 254, a: -Math.PI / 2 }), m = s.men[0]; s.piano.over = 2; let slot = SLOTS_AT_WALL(s); assert.ok(slot >= 0, 'есть место у борта'); m.slot = slot; [m.x, m.y] = spot(s.piano, slot); s.inp[1].l = 0; let fell = 0; run(s, 3, () => { fell ||= m.down > 0; }); assert.ok(!fell); });
/** Место у рояля, которое чуть-чуть заходит за стену. */
function SLOTS_AT_WALL(s) { const L = level(s.place); return [0, 1, 2, 3, 4, 5].find((i) => { const [x, y] = spot(s.piano, i); return L.walls.some((b) => !b.low && x > b.x0 - 3 && x < b.x1 + 3 && y > b.y0 - 3 && y < b.y1 + 3); }) ?? -1; }
test('рояль вверх ножками, а рядом спит гость: кнопка предлагает рояль', () => { const s = one('party2', { x: 75, y: 190, a: 4.53 }), q = s.items.find((i) => i.kind === 'guest'); s.piano.over = 2; Object.assign(q, { x: 74, y: 226 }); put(s, [61, 220]); assert.equal(offer(s, s.men[0]).k, 'grab'); s.piano.over = 0; assert.equal(offer(s, s.men[0]).k, 'take'); });
test('титры: по карточке на каждого, листаются по одной', () => { assert.ok(T.credits.length > 10); assert.ok(T.credits.every((c) => c.name && c.s && c.who && wrap(c.s, 170).length <= 5)); let t = 0, n = 0; while (n < T.credits.length) { const to = nextCard(t); assert.ok(to > t); t = to; n++; } });
test('у каждого дела, песни, говорящего и места есть слова', () => { for (const place of PLACES) { const L = level(place); assert.ok(T.places[place], place); for (const id of L.songs) assert.ok(T.songs[id] && SONGS[id], id); } for (const l of Object.values(T.talk).flat()) assert.ok(l.w === 'any' || T.who[l.w], l.w); });

test('лифт: кнопка, рывок дверей, тишина — и дальше только пешком; без кнопки тоже не застрять', () => {
  const at = { x: 138, y: 215, a: Math.PI * 1.5 }, s = begin('stairs', crewOf(1, 0), { at, f: { sled: 1, first: 1, near: 1, talked: 1 } }), seen = []; s.f.lift = 1; let last = 0; run(s, 4, () => { for (const e of s.ev) if (e.n > last) { last = e.n; seen.push(e.k); } }); assert.ok(seen.indexOf('jam') >= 0 && seen.indexOf('dead') > seen.indexOf('jam')); assert.equal(task(s), 'lift');
  const q = begin('stairs', crewOf(1, 0), { at: { ...at, y: 242 }, f: { sled: 1, first: 1, near: 1, talked: 1 } }); assert.equal(task(q), 'call'); run(q, 0.2); assert.equal(task(q), 'lift');
});
const landing = { x: 44, y: 246, a: Math.PI / 2 }, aside = { x: 250, y: 146, a: 0 }, meet = (at, sec) => run(begin('pram', crewOf(1, 0), { at, f: { met: 1 } }), sec);
test('мама с коляской ждёт, пока рояль на площадке, и уходит вниз, когда его убрали', () => { const s = meet(landing, 20); assert.ok(s.mom && s.mom.leg === 1 && s.piano.y > 200, 'ждёт у двери'); assert.equal(task(s), 'down'); Object.assign(s.piano, aside); run(s, 20); assert.equal(s.mom.leg, 3); assert.equal(task(s), 'toy'); JSON.parse(JSON.stringify(s)); });
test('без зайца она не уходит и загораживает лестницу, с зайцем — уходит', () => {
  const s = meet(aside, 60), toy = s.items.find((i) => i.kind === 'bunny'), m = s.men[0]; assert.ok(s.mom && !s.f.gone && !toy.hid && toy.x < 88); assert.ok(s.ev.some((e) => e.k === 'cry'));
  const push = held('pram', { x: 262, y: 242, a: 0 }, [0, 1, 2, 3], { x: -1 }); Object.assign(push.f, { met: 1 }); push.mom = { ...s.mom }; run(push, 8); assert.ok(push.piano.x > 235, `прошёл сквозь коляску: ${push.piano.x | 0}`);
  toy.held = m.id; m.item = toy.id; Object.assign(m, { x: 196, y: 214 }); s.inp = { [m.id]: { x: 0, y: 0, l: 0, n: 0 } }; run(s, 0.1); assert.equal(offer(s, m).k, 'give'); assert.equal(task(s), 'give'); s.inp[m.id].n = 1; run(s, 30); assert.ok(s.f.gone && !s.mom && toy.hid && m.item === -1); assert.equal(task(s), 'again');
});
test('коляска не проезжает сквозь рояль: стоит и просит отодвинуть', () => { const s = meet({ x: 230, y: 242, a: 0 }, 25); assert.ok(s.mom.wait > 3 && s.mom.leg === 2); assert.equal(task(s), 'aside'); assert.ok(Math.hypot(s.mom.x - s.piano.x, s.mom.y - s.piano.y) > 30); });
test('вернулись посреди прогулки — коляска снова у двери, а ушедшая не возвращается', () => { const f = flagsOf('pram', { met: 1, given: 1, leg: 3 }); assert.deepEqual(f, { met: 1 }); assert.ok(run(begin('pram', crewOf(1, 0), { at: aside, f }), 2).mom); assert.equal(run(begin('pram', crewOf(1, 0), { at: aside, f: { met: 1, gone: 1 } }), 3).mom, null); });
test('упавший на лестнице встаёт, даже если внизу лежит рояль и катиться некуда', () => { let pinned = 0; for (const [at, x, y] of [-12, -6, 0, 6, 12].flatMap((v) => [0, 0.4, -0.4].map((a) => [{ x: 201, y: 243, a }, 160, 242 + v]))) { const s = begin('pram', crewOf(1, 0), { at }), m = s.men[0]; Object.assign(s.piano, { over: 2, tip: Math.PI / 2 }); Object.assign(m, { x, y, down: 1.5 }); run(s, 8); assert.equal(m.down, 0, `лежит в ${m.x | 0}, ${m.y | 0}`); if (m.x < 188) pinned++; } assert.ok(pinned > 3, 'проверка должна прижимать к роялю'); });
test('на лестнице без рук рояль уезжает, кувыркается и сам на ступенях не остаётся', () => { const s = run(begin('stairs', crewOf(2, 0), { at: STEPS }), 14); assert.ok(s.flips > 0 && s.slides > 0 && s.piano.z < 6 && s.piano.over !== 1); });
test('двое удерживают рояль на лестнице, хотя он и ползёт', () => { const s = run(held('stairs', STEPS, [1, 2]), 5); assert.ok(!s.piano.over && s.piano.y < 135); });
test('все тянут вбок изо всех сил — рояль падает, и кого-то сбивает', () => { const s = run(held('yard', FLAT, [0, 1, 2, 3], { y: 1 }), 3); assert.ok(s.flips === 1 && s.piano.over === 2); assert.equal(task(s), 'flip'); });
test('вполсилы тот же рояль не падает', () => { assert.equal(run(held('yard', FLAT, [0, 1, 2, 3], { y: 0.3 }), 2).flips, 0); });
test('перевёрнутый поднимают вместе, и вдвоём быстрее, чем одному', () => { const time = (n) => { const s = held('yard', FLAT, [0, 2].slice(0, n), { l: 1 }); Object.assign(s.piano, { over: 2, tip: Math.PI / 2 }); let t = 0; while (s.piano.over && t < 20) { step(s, s.inp, 1 / 60); t += 1 / 60; } return t; }; assert.ok(time(2) < time(1) && time(1) < 5); });
test('крен выправляет тот, кто поднимает просевший борт', () => { const lean = (l) => { const s = held('yard', FLAT, [5], { l }); s.piano.tip = 0.45; s.piano.tv = 0.9; let top = 0; run(s, 1, () => { top = Math.max(top, s.piano.tip); }); return top; }; assert.ok(lean(1) < lean(0)); });
test('рояль не проходит сквозь стены, как его ни дёргай', () => { for (const place of PLACES) { let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, s = held(place, null, [0, 1, 2, 3]); run(s, 60, (_, t) => { if (Math.floor(t * 60) % 40 === 0) for (const q of Object.values(s.inp)) Object.assign(q, { x: rnd() * 2 - 1, y: rnd() * 2 - 1, l: rnd() > 0.7 ? 1 : 0, n: q.n + (rnd() > 0.8 ? 1 : 0) }); const p = s.piano; assert.ok([p.x, p.y, p.a, p.tip].every(Number.isFinite)); assert.ok(fits(place, { x: p.x, y: p.y, a: Math.atan2(Math.sin(p.a), Math.cos(p.a)) }), `${place}: ${p.x | 0}, ${p.y | 0}, ${p.a}`); }); } });
test('никто не появляется зажатым: каждый может отойти', () => { for (const place of PLACES) for (let i = 0; i < 4; i++) { const far = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => { const s = begin(place, crewOf(4, 0)), m = s.men[i], [a, b] = [m.x, m.y]; s.inp = { [m.id]: { x, y, l: 0, n: 0 } }; run(s, 0.5); return Math.hypot(m.x - a, m.y - b); })); assert.ok(far > 20, `${place}, ${i}`); } });
test('рояль сразу стоит на полу, а не в нём: и до первого шага, и после «поставить заново»', () => { for (const place of PLACES) for (const at of [null, STEPS].slice(0, place === 'stairs' ? 2 : 1)) { const s = begin(place, [], { at }), z = s.piano.z; step(s, {}, 1 / 60); assert.ok(Math.abs(s.piano.z - z) < 1.5, `${place}: ${z} → ${s.piano.z}`); s.piano.z = -9; replace(s); assert.ok(Math.abs(s.piano.z - begin(place, []).piano.z) < 0.01); } assert.equal(begin('yard', []).piano.z, 16); });
test('бригада меняется на ходу, «поставить заново» возвращает рояль', () => { const s = held('yard', FLAT, [0, 1]); crew(s, crewOf(4, 0)); assert.equal(s.men.length, 4); crew(s, crewOf(1, 2)); assert.deepEqual(s.men.map((m) => !!m.bot), [false, true, true]); s.piano.over = 2; replace(s); assert.ok(!s.piano.over && s.piano.x === level('yard').start.x && s.men.length === 3); });
test('ботов от одного до трёх, а в полной бригаде их нет', () => { assert.deepEqual([helpers(1), helpers(1, 0), helpers(1, 3), helpers(2), helpers(2, 2), helpers(3, 3), helpers(4, 3)], [2, 1, 3, 0, 2, 1, 0]); });

test('боты не идеальны: за минуту на лестнице кто-то да выпускает рояль, но место всё равно проходят', () => {
  let drops = 0, flips = 0; for (const seed of [11, 222, 3333]) for (const go of [yard, stairs, pram]) { const r = go(1, 2, seed); assert.ok(r.s.end, `зерно ${seed}`); drops += r.seen.filter((k) => k === 'drop').length; flips += r.s.flips; } assert.ok(drops > 3 && flips > 1, `${drops}, ${flips}`);
  const a = stairs(1, 1, 5).s, b = stairs(1, 1, 5).s; assert.deepEqual([a.t, a.flips, a.piano.x], [b.t, b.flips, b.piano.x]);
});
test('бот, отпустивший рояль, возвращается сам', () => { const s = held('yard', FLAT, [1]); crew(s, crewOf(1, 1)); let off = 0, back = 0, was = false; run(s, 90, (_, t) => { s.inp[1].x = Math.floor(t) % 4 < 2 ? 0.5 : -0.5; const on = s.men[1].slot >= 0; if (was && !on) off++; if (!was && on) back++; was = on; }); assert.ok(off > 0 && back >= off, `${off}, ${back}`); });

test('маты и вежливость: виновника называют, а без виновника имён нет', () => {
  assert.deepEqual(Object.keys(T.mutter.rude), Object.keys(T.mutter.soft)); const bad = /бля|хуй|хуё|пизд|еба|ёб|сука|хули|нахуй|жоп/i;
  for (const [k, list] of Object.entries(T.mutter.soft)) { for (const l of list) assert.ok(!bad.test(l), l); for (let i = 0; i < 40; i++) for (const b of [-1, 3]) for (const rude of [true, false]) assert.ok(!words({ k, i, b }, rude).includes('{')); }
  const all = Array.from({ length: 20 }, (_, i) => words({ k: 'over', i, b: 3 }, false)); assert.ok(all.includes('Как вам не стыдно, Геннадий?'));
});
const strings = (o) => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : []);
test('у каждой буквы есть рисунок', () => { const none = new Set(strings(T).map((l) => fill(l) + fill(l, '', true, true)).join('').replace(/\{[a-zа-я]+\}/gi, '').split('').filter((c) => c !== ' ' && !glyphOf(c))); assert.deepEqual([...none], []); });
test('реплика не повторяется, пока не прозвучали остальные', () => {
  for (const k of Object.keys(T.mutter.rude)) for (const [rude, set] of [[true, T.mutter.rude[k]], [false, T.mutter.soft[k]]]) for (const blame of [-1, 3]) for (const seed of [1, 50, 777]) {
    const s = begin(k === 'hush' ? 'hush' : 'top', crewOf(4), { seed }), m = s.men[0], n = set.length - (blame < 0 ? set.filter((l) => l.includes('{кто}')).length : 0), said = []; s.blame = blame; for (let i = 0; i < n; i++) { m.say = null; mutter(s, m, k); said.push(words(m.say, rude)); } assert.equal(new Set(said).size, n, `${k}: ${said.join(' / ')}`); }
  const s = begin('top', crewOf(1), { lines: { pull: [5, 5] } }); mutter(s, s.men[0], 'pull'); assert.ok(s.lines.pull.every((v) => v > 5));   // на новом этаже счёт продолжается
});
test('облачко висит, пока его не прочтут, и удар его сразу не сбивает', () => {
  const life = (hit) => { const s = one('yard'), m = s.men[0]; mutter(s, m, 'free'); const say = m.say; let t = 0; while (m.say === say && t < 20) { if (hit && t > 0.3) mutter(s, m, 'hit', true); run(s, 0.1); t += 0.1; } return [t, words(say, true).length]; };
  for (let i = 0; i < 5; i++) { const [t, n] = life(false); assert.ok(t > 3 + n * 0.06, `${n} букв за ${t} с`); } assert.ok(life(true)[0] >= 1.9, 'реплику перебили на полуслове');
});
test('маты разные: ни одно слово не лезет в каждую реплику', () => {
  const all = Object.values(T.mutter.rude).flat(), share = (w) => all.filter((l) => w.test(l)).length / all.length; assert.ok(share(/(?<![а-яё])бля(?![а-яё])/i) < 0.02, '«бля» опять на каждом шагу');
  const many = new Map(); for (const l of all) for (const w of new Set(l.toLowerCase().match(/[а-яё]{4,}/g))) many.set(w, (many.get(w) || 0) + 1); for (const [w, n] of many) assert.ok(n / all.length < 0.1, `«${w}» — в ${n} репликах из ${all.length}`);
  for (const [k, l] of Object.entries(T.mutter.rude)) if (l.length > 20) for (const w of [/бля/i, /(?<![а-яё])сук/i, /ёпт/i, /нахуй/i]) assert.ok(l.filter((q) => w.test(q)).length / l.length < 0.3, `${k}: ${w} слишком часто`);
});
test('на каждом этаже есть свои реплики, и только там', () => {
  for (const place of ['yard', 'stairs', 'pram', 'ded', 'flood', 'sofa', 'party', 'top', 'sofa2']) { const own = 'on' + place[0].toUpperCase() + place.slice(1), s = begin(place, crewOf(2), { seed: 3 }), got = new Set(); for (let i = 0; i < 60; i++) for (const m of s.men) { m.say = null; mutter(s, m, 'pull'); got.add(m.say.k); }
    assert.equal(got.has(own), own in T.mutter.rude, place); assert.ok(got.has('pull')); assert.ok([...got].every((k) => !k.startsWith('on') || k === own)); }
});
test('Марго говорит о себе в женском роде, и у неё есть свои реплики', () => {
  assert.equal(fill('Я в носках мокр{ый|ая}. {кто}, [он|она]!', 'Марго', false, true), 'Я в носках мокрый. Марго, она!'); assert.equal(fill('видел{|а} [он|она]', '', true), 'видела он');
  for (const place of ['yard', 'hush', 'sofa2']) { const s = begin(place, crewOf(4), { seed: 11 }), she = [0, 0], bare = /(?<![а-яё])(ебал|видел|раздавил|представил|понял|сам|позавидовал|рад|мокрый|святой|полезным) (я|этого|нахуй|еле|за)/i; assert.equal(T.heroes[1], 'Марго');
    for (const k of ['pull', 'stairs', 'tip', 'over', 'free', 'slip', 'back', 'me', 'hush', 'wet', 'baby', 'sofa']) for (let i = 0; i < 120; i++) for (const m of s.men) { m.say = null; mutter(s, m, k); const own = m.say.k.startsWith('she'); if (own) assert.equal(m.look, 1); if (m.look === 1) { she[own ? 1 : 0]++; assert.ok(!bare.test(words(m.say, true)), words(m.say, true)); assert.ok(!bare.test(words(m.say, false)), words(m.say, false)); } }
    assert.ok(she[1] > she[0] / 3, `${place} ${she}`); }
  for (const set of [T.mutter.rude, T.mutter.soft]) for (const [k, l] of Object.entries(set)) if (k.startsWith('she')) assert.ok(l.length > 3 && set[k[3].toLowerCase() + k.slice(4)], k);
});
const own = (l) => l.split(' // ').slice(1), find = (say, rude) => (rude ? T.mutter.rude[say.k] : T.mutter.soft[say.l || say.k]).find((l) => fill(l.split(' // ')[0], (rude ? T.heroes : T.polite)[say.b], !!say.she, say.b === 1) === words(say, rude));
test('на реплику отвечают: своим ответом, а если его нет — названный оправдывается, остальные поддакивают', () => {
  const s = begin('yard', crewOf(4), { seed: 5 }), seen = { me: 0, back: 0, own: 0, third: 0 }; s.blame = 2; s.t = 9;
  for (let i = 0; i < 300; i++) { for (const m of s.men) m.say = null; s.reply = null; const m = s.men[i % 2]; mutter(s, m, 'pull'); if (!s.reply) continue; const lines = [true, false].map((rude) => find(m.say, rude)), who = s.men.find((o) => o.id === s.reply.id); reply(s, 1); assert.ok(s.reply, 'ответ не сразу'); reply(s, 1); assert.ok(who.say && who !== m);
    lines.forEach((l, q) => { const rude = !q, named = l.includes('{кто}'), said = words(who.say, rude); if (own(l).length) { seen.own++; assert.equal(said, fill(own(l)[0], (rude ? T.heroes : T.polite)[m.look], !!who.say.she, m.look === 1)); } else { assert.equal(rude ? who.say.k.replace('sheMe', 'me').replace('sheBack', 'back') : (who.say.l || who.say.k).replace('sheMe', 'me').replace('sheBack', 'back'), named ? 'me' : 'back', l); seen[named ? 'me' : 'back']++; } if (named) assert.equal(who.look, 2); });
    if (!lines.some((l) => own(l).length > 1)) { assert.equal(s.reply, null, 'на ответ не отвечают'); continue; } reply(s, 2); assert.ok(m.say); lines.forEach((l, q) => assert.equal(words(m.say, !q), own(l)[1] ? fill(own(l)[1], '', !!m.say.she, false) : '')); seen.third++; }
  assert.ok(Object.values(seen).every((n) => n > 5), JSON.stringify(seen)); const q = begin('hush', crewOf(3), { seed: 5 }); for (let i = 0; i < 20; i++) { for (const m of q.men) m.say = null; mutter(q, q.men[0], 'pull'); assert.ok(!q.reply); } const one = begin('yard', crewOf(1), {}); one.men.length = 1; mutter(one, one.men[0], 'pull'); assert.ok(!one.reply);
});
test('на беду не поддакивают, а новая реплика отменяет запоздалый ответ', () => {
  const s = begin('yard', crewOf(4), { seed: 5 }); s.blame = 2; for (const k of ['tip', 'topple', 'over', 'hit', 'slide', 'fall']) for (let i = 0; i < 40; i++) { for (const m of s.men) m.say = null; const m = s.men[0]; mutter(s, m, k); if (s.reply) for (const [q, rude] of [[0, true], [1, false]]) { const l = find(m.say, rude); assert.equal(!s.reply.no[q], own(l).length > 0 || l.includes('{кто}'), l); } }
  s.men.forEach((m) => { m.say = null; }); s.reply = { id: s.men[1].id, k: 'back', l: 'back', no: [0, 0], re: { k: 'pull', i: 0, j: 0, b: -1, who: 0, n: 1 }, t: 0 }; s.blame = -1; mutter(s, s.men[2], 'fall', true); assert.ok(!s.reply || s.reply.re.k === 'fall');
});
test('говорят о том, что происходит сейчас', () => {
  const heard = (place, k, set = () => {}, keep = {}) => { const s = begin(place, crewOf(4), { seed: 9, ...keep }), got = new Set(); set(s); for (let i = 0; i < 60; i++) for (const m of s.men) { m.say = null; if (mutter(s, m, k)) got.add(m.say.k.replace(/^she(.)/, (_, c) => c.toLowerCase())); } return [...got].sort().join(); };
  assert.equal(heard('ded', 'stairs'), 'onDed,stairs'); assert.equal(heard('ded2', 'stairs'), 'down'); assert.equal(heard('yard2', 'pull'), 'onYard2,pull'); assert.equal(heard('top', 'stairs', (s) => { s.f.turn = 1; }), 'down');   // вверх — про подъём, вниз — про спуск
  for (const [place, f] of [['stairs', 'lift'], ['ded', 'met'], ['flood', 'valve'], ['sofa', 'met']]) assert.equal(heard(place, 'pull', (s) => { s.f[f] = 1; }), 'pull', place);   // лифт умер, кран закрыт, соседа встретили — ждать их уже поздно
  assert.equal(heard('pram', 'stairs', (s) => { s.f.met = 1; }), 'onMom'); assert.equal(heard('pram', 'stairs', (s) => { s.f.met = s.f.gone = 1; }), 'stairs');
  for (const k of ['pull', 'free', 'idle']) { assert.equal(heard('sofa', k, (s) => { s.f.met = 1; s.sofa = { x: 0, y: 0, a: 0, st: 'rest' }; }), 'sofa'); assert.equal(heard('ded', k, (s) => s.npc.push({ id: 'ded', x: 0, y: 0, a: 0, play: 1 })), 'ded'); }
  assert.equal(heard('hush', 'hit'), 'hushBang'); assert.equal(heard('hush', 'pull'), 'hush'); assert.equal(heard('hush2', 'pull'), 'pull'); assert.equal(heard('hush2', 'pull', (s) => { s.f.asleep = 1; }), 'hush');   // Славик не спит — шептать незачем
});
test('«застряли» — только если давно толкают в стену, «уехал» — только если едет', () => {
  const s = begin('yard', crewOf(1, 0), { at: { x: 200, y: 246, a: 0 }, seed: 4 }), m = s.men[0], said = []; m.slot = 2; [m.x, m.y] = spot(s.piano, 2); const go = (x, y, t, along = 0) => { for (let i = 0; i < t * 60; i++) { s.talk = []; m.quiet = 0; if (along) s.hug = 0.3; step(s, { [m.id]: { x, y, l: 0, n: 0 } }, 1 / 60); if (m.say && m.say !== go.was) { go.was = m.say; said.push(m.say.k); } } };
  go(1, 0, 6, 1); assert.deepEqual(said, ['pull'], 'рояль едет вдоль стены, а говорят, что застрял'); go(1, 0, 25); assert.ok(said.includes('stuck'), said.join());
  const q = one('yard'); q.piano.tip = 1.2; q.piano.tv = 2; const kinds = []; for (let i = 0; i < 240; i++) { step(q, {}, 1 / 60); for (const o of q.men) if (o.say) kinds.push(o.say.k); } assert.ok(kinds.includes('topple') && !kinds.includes('slide'), [...new Set(kinds)].join());
});
test('слова о том, что случилось сию секунду, не встают в очередь за чужим разговором', () => { const s = one('yard'); s.talk = [{ key: 'yardStart', i: 0, t: 0, who: 1 }]; chat(s, 'slid'); assert.equal(s.talk.length, 1); assert.ok(!s.f.said_slid); s.talk = []; chat(s, 'slid'); assert.equal(s.talk[0].key, 'slid'); });
test('маты есть в каждой реплике, когда они включены, и ни в одной, когда выключены', () => {
  const mat = /бля|ху[йяеёиюл]|пизд|пизж|[её]б[аеёиклнтуыя]|(?<![а-яё])[её]б(?![а-яё])|долбоёб|(?<![а-яё])ебо|сук|жоп|муд[аио]|говн|ср[ау][лкн]|засран|усрё|обос[ср]|ёпт|ссык|мать|мразь|раком|(?<![а-яё])(на|ни)?хер/i, talk = Object.values(T.talk).flat(); for (const l of Object.values(T.mutter.rude).flat()) assert.ok(mat.test(l), l);
  for (const l of [...talk.filter((q) => q.r), ...T.intro.reveal.filter((q) => q.r)]) { assert.ok(mat.test(l.r), l.r); assert.ok(!/бля|ху[йяеёию]|пизд|сук[аи]|жоп/i.test(l.s), l.s); assert.equal(spoken(l, true), l.r); assert.equal(spoken(l, false), l.s); } assert.ok(talk.filter((q) => q.r).length > 60); for (const l of talk) if (['host', 'gran', 'nan', 'mom'].includes(l.w)) assert.ok(!l.r, l.s);
});
test('игра помнит, что уже говорили, и после перезапуска начинает с нового', () => {
  const s = begin('top', crewOf(2), { seed: 9 }), said = new Set(); for (let i = 0; i < 40; i++) { s.men[0].say = null; mutter(s, s.men[0], 'pull'); said.add(words(s.men[0].say, true)); }
  const r = readSave(JSON.stringify({ ...fresh(), lines: { ...s.lines, чужое: [1, 2], stairs: [1], tip: ['a', 2], hit: [-1, 3] } })); assert.deepEqual(r.lines, { pull: s.lines.pull }); const q = begin('top', crewOf(2), { seed: 1234, lines: r.lines });
  for (let i = 0; i < 40; i++) { q.men[0].say = null; mutter(q, q.men[0], 'pull'); const w = words(q.men[0].say, true); assert.ok(!said.has(w), w); } assert.deepEqual(r.lines.pull, s.lines.pull); assert.deepEqual(readSave(JSON.stringify({ v: 1, place: '' })).lines, {});
});
test('реплики влезают в облачко телефона', () => { for (const l of Object.values(T.talk).flat()) for (const q of [l.s, l.r || '']) assert.ok(wrap(q, 128).length <= 4, q); for (const set of [T.mutter.rude, T.mutter.soft]) for (const l of Object.values(set).flat().flatMap((q) => q.split(' // '))) { for (const she of [false, true]) { const f = fill(l, 'Маргарита', she, she), w = wrap(f, 112); assert.ok(!/[{}[\]|]/.test(f), l); assert.ok(w.length <= 4 && w.every((q) => width(q) <= 112), l); } } });
test('в коде нет слов', () => { for (const f of readdirSync(new URL('js/', ROOT))) { if (f === 'font.js') continue; const code = read(`js/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}),])\/\/.*$/gm, '').replace("'{кто}'", '').replace("'{кто}'", ''); assert.ok(!/[а-яё]/i.test(code), `${f}: ${/.{0,30}[а-яё]+.{0,20}/i.exec(code)?.[0]}`); } });
test('песни разные, такты сходятся', () => { const seen = new Set(); for (const [id, S] of Object.entries(SONGS)) { assert.ok(T.songs[id]); const bars = S.lead.split('|').map((b) => b.trim().split(/\s+/)); assert.equal(bars.length, S.chords.split(' ').length); assert.ok(bars.every((b) => b.length === S.eight), id); assert.ok(!seen.has(S.lead)); seen.add(S.lead); } assert.equal(new Set(PLACES.flatMap((p) => level(p).songs)).size, 25); });
test('геймпад понятен и с раскладкой браузера, и без неё', () => {
  const pad = (id, mapping, down = [], axes = [0, 0]) => ({ id, mapping, connected: true, axes, buttons: Array.from({ length: 14 }, (_, i) => ({ pressed: down.includes(i), value: 0 })) });
  assert.ok(padOf(pad('Xbox', 'standard', [0])).on[0]); const ps = padOf(pad('Wireless Controller (054c)', '', [1, 0])); assert.ok(ps.on[0] && ps.on[2] && !ps.on[1]); const hat = (v) => padOf(pad('USB pad', '', [], [0, 0, 0, 0, 0, 0, 0, 0, 0, v])).on.slice(12, 16).map(Number).join('');
  assert.deepEqual([hat(-1), hat(-1 + 4 / 7), hat(-1 + 8 / 7), hat(-1 + 12 / 7), hat(3.28), hat(0)], ['1000', '0001', '0100', '0010', '0000', '0000']); assert.equal(padOf({ ...pad('мышь', ''), buttons: [] }), null); assert.equal(padOf(null), null);
});
test('сохранение читается, чужое и испорченное отбрасывается', () => {
  const s = { ...fresh(), place: 'stairs', at: STEPS, f: flagsOf('stairs', { sled: 1, sliding: 1, said_sled: 1 }), hits: 7, songs: ['left', 'нет'], set: { music: 5, sfx: 0.3, rude: false, bots: 3 } }, r = readSave(JSON.stringify(s)); assert.deepEqual(r.f, { sled: 1, said_sled: 1 }); assert.equal(readSave({ ...s, f: { pram: 1 } }).f.sled, 1); assert.deepEqual(r.at, STEPS); assert.deepEqual(r.songs, ['left']); assert.deepEqual([r.set.music, r.set.rude, r.set.bots, r.hits], [1, false, 3, 7]);
  for (const bad of ['', '{}', 'null', '[]', '{"v":2}', '{"v":1,"place":"moon"}']) assert.equal(readSave(bad), null); assert.equal(readSave({ ...s, at: { x: 5, y: 5, a: 0 } }).at, null); assert.ok(readSave(fresh()));
});
test('все файлы игры есть в sw.js', () => { const sw = read('../sw.js'), listed = [...sw.matchAll(/'\/one-hour\/([^']*)'/g)].map((m) => m[1]).filter(Boolean), want = ['index.html', 'texts.js', 'css/style.css', 'icons/icon.svg', 'icons/cover.webp', ...readdirSync(new URL('js/', ROOT)).map((f) => `js/${f}`)]; assert.deepEqual([...new Set(listed)].sort(), want.sort()); });
