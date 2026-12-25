// Правила, тексты, сохранение и файлы. Запуск: node --test one-hour/tests/
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { T } from '../texts.js';
import { glyphOf, width, wrap } from '../js/font.js';
import { padOf } from '../js/input.js';
import { PLACES, level } from '../js/levels.js';
import { flagsOf, fresh, readSave } from '../js/saves.js';
import { begin, crew, fits, helpers, offer, replace, spot, step, task, words } from '../js/sim.js';
import { SONGS } from '../js/sound.js';
import { crewOf, pram, stairs, yard } from './pilot.js';

const ROOT = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, ROOT), 'utf8'), run = (s, sec, f = () => {}) => { for (let i = 0; i < sec * 60; i++) { f(s, i / 60); step(s, s.inp || {}, 1 / 60); } return s; };
const held = (place, at, slots, q = {}) => { const s = begin(place, crewOf(slots.length, 0), { at }); s.inp = {}; s.men.forEach((m, i) => { m.slot = slots[i]; [m.x, m.y] = spot(s.piano, slots[i]); s.inp[m.id] = { x: 0, y: 0, l: 0, n: 0, ...q }; }); return s; };
const STEPS = { x: 342, y: 110, a: Math.PI / 2 }, FLAT = { x: 250, y: 220, a: Math.PI };

for (const [n, b] of [[1, 2], [2, 0], [3, 0], [4, 0]]) for (const [name, go] of [['двор', yard], ['подъезд', stairs], ['третий этаж', pram]]) test(`${name}: ${n} чел. и ${b} бот. проходят от начала до конца`, () => { const r = go(n, b); assert.ok(r.s.end, `рояль в ${r.s.piano.x | 0}, ${r.s.piano.y | 0}`); assert.equal(r.seen.filter((k) => k === 'song').length, 3); });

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
test('у каждой буквы есть рисунок', () => { const none = new Set(strings(T).join('').replace(/\{[a-zа-я]+\}/gi, '').split('').filter((c) => c !== ' ' && !glyphOf(c))); assert.deepEqual([...none], []); });
test('реплики влезают в облачко телефона', () => { for (const l of Object.values(T.talk).flat()) assert.ok(wrap(l.s, 128).length <= 4, l.s); for (const set of [T.mutter.rude, T.mutter.soft]) for (const l of Object.values(set).flat()) { const w = wrap(l.replace('{кто}', 'Маргарита'), 112); assert.ok(w.length <= 4 && w.every((q) => width(q) <= 112), l); } });
test('в коде нет слов', () => { for (const f of readdirSync(new URL('js/', ROOT))) { if (f === 'font.js') continue; const code = read(`js/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}),])\/\/.*$/gm, '').replace("'{кто}'", '').replace("'{кто}'", ''); assert.ok(!/[а-яё]/i.test(code), `${f}: ${/.{0,30}[а-яё]+.{0,20}/i.exec(code)?.[0]}`); } });
test('песни разные, такты сходятся', () => { const seen = new Set(); for (const [id, S] of Object.entries(SONGS)) { assert.ok(T.songs[id]); const bars = S.lead.split('|').map((b) => b.trim().split(/\s+/)); assert.equal(bars.length, S.chords.split(' ').length); assert.ok(bars.every((b) => b.length === S.eight), id); assert.ok(!seen.has(S.lead)); seen.add(S.lead); } assert.equal(new Set(PLACES.flatMap((p) => level(p).songs)).size, 9); });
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
