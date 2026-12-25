// Места проходятся: до каждого предмета можно дойти, дела приводят к выходу, слова и сохранение в порядке.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TEXT } from '../texts.js';
import { CODE, ORDER, PLACES, opened } from '../js/story.js';
import { createWorld } from '../js/world.js';
import { begun, fresh, readSave } from '../js/saves.js';
import { GLYPHS, width, wrap } from '../js/font.js';
import { figure } from '../js/juna.js';
import { pixels } from '../js/iso.js';
import { SONGS, TRACKS, barOf, lengthOf, wav } from '../js/sound.js';

/** Все точки пола, куда можно дойти от начала. */
function reach(P, st) {
  const w = createWorld(P, st, P.start), gate = P.gate?.(st, { once() {} }), seen = new Set([P.start.join()]), q = [P.start], out = [P.start];
  while (q.length) { const [x, y, z] = q.pop(); for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { w.z = z; if (!w.free(x + a, y + b) || gate?.(x + a, y + b, z)) continue; const p = [x + a, y + b, w.floor(x + a, y + b)], k = p.join(); if (!seen.has(k)) { seen.add(k); q.push(p); out.push(p); } } }
  return out;
}
const close = (pts, s) => pts.some(([x, y, z]) => Math.abs(z - s.near[2]) < 12 && Math.hypot(x - s.near[0], y - s.near[1]) < Math.min(s.r, 14));
/** Игра без экрана: разговоры сразу заканчиваются. */
function bench(id) {
  const P = PLACES[id], st = {}, g = { phones: false, at: id, said: [], change(f, _, then) { f(st); then?.(); }, say(l, then) { g.said.push(...l); then?.(); }, play() {}, hint() {}, once(_, l) { g.said.push(...l); }, go(to) { g.at = to; }, listen(v) { g.say(P.voices(st).find((o) => o.id === v).lines); }, keypad(code, ok) { g.code = code; ok(); } };
  const spots = () => P.spots(st, g), act = (name) => { const s = spots().find((o) => o.id === name); assert.ok(s, `${id}: нет «${name}»`); assert.ok(close(reach(P, st), s), `${id}: не дойти до «${name}»`); s.act(); };
  const hear = () => { for (;;) { const v = g.phones && P.voices(st).find((o) => o.when); if (!v) return; g.say(v.lines); v.after(st); } };
  return { P, st, g, spots, act, hear };
}

test('до каждого предмета можно дойти, и у каждого есть подпись', () => {
  for (const [id, sts] of Object.entries({ room: [{ awake: 1 }, { awake: 1, phones: 1, heard: 1, can: 1 }, { awake: 1, phones: 1, heard: 1, can: 1, blinds: 1, watered: 1, key: 1 }], stairs: [{ lamp: 1 }, { lamp: 1, umbrella: 'hand', heardOld: 1 }, { lamp: 1, umbrella: 'hung', open: 1, heardTim: 1 }], cafe: [{}, { heard: 1, cup: '' }, { heard: 1, sign: 1, guests: 1 }, { heard: 1, sign: 1, guests: 1, chairA: 1, chairB: 1, order: 1, cup: 'tea' }, { sign: 1, chairA: 1, chairB: 1, order: 1, tea: 1, coffee: 1 }, { sign: 1, chairA: 1, chairB: 1, order: 1, tea: 1, coffee: 1, whose: 1 }, { sign: 1, chairA: 1, chairB: 1, order: 1, tea: 1, coffee: 1, whose: 1, cocoa: 1, mom: 1 }] }))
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
  seat(true).act(); assert.ok(!st.tea); seat(false).act(); assert.ok(st.coffee); act('tea'); seat(true).act(); assert.ok(st.tea && !st.cup); assert.ok(!has('drink') && has('wait')); hear(); act('drink'); hear(); assert.ok(st.mom); act('mug'); act('leave'); assert.equal(g.at, 'end');
});
test('что кому нести, понятно из разговора', () => { const said = TEXT.cafe.order.map(([who, s]) => who + ' ' + s.toLowerCase()); assert.match(said[0], /^old .*окошк.*чай/); assert.match(said[1], /^post .*улиц.*кофе/); });
test('после последнего готового места игра продолжится со следующего', () => { assert.deepEqual(ORDER, Object.keys(PLACES)); for (const id of ORDER) assert.ok(fresh().st[id] && TEXT.places[id] && TEXT[id], id); });
test('код от двери звучит в наушниках', () => { const said = TEXT.stairs.old.map((l) => l[1]).join(' ').toLowerCase(); assert.equal(CODE, '528'); assert.match(said, /пять, два, восемь/); });

const strings = (o, at = '') => (typeof o === 'string' ? [[at, o]] : typeof o === 'function' ? strings(o('Комната', '6:00'), at) : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => strings(v, `${at}.${k}`)) : []);
test('у каждой буквы есть рисунок, и в файле шрифта он ровный', () => { for (const [at, s] of strings(TEXT)) for (const c of s.replace(/\{[a-z]+\}/g, '')) assert.ok(c === ' ' || c === '\n' || GLYPHS.has(c), `${at}: нет буквы ${c}`); for (const [c, g] of GLYPHS) assert.equal(new Set(g.map((r) => r.length)).size, 1, c); });
test('реплики короткие: на телефоне не больше четырёх строк', () => { for (const id of ORDER) for (const [at, s] of strings(TEXT[id])) assert.ok(wrap(s, 200).length <= 4, `${at}: ${s}`); assert.ok(width('Юна') > 10); });
test('говорят только те, у кого есть имя', () => { const lines = (o) => (Array.isArray(o) && Array.isArray(o[0]) ? o : o && typeof o === 'object' && !Array.isArray(o) ? Object.values(o).flatMap(lines) : []); for (const id of ORDER) for (const [who] of lines(TEXT[id])) assert.ok(TEXT.who[who], who); });
test('слова живут только в texts.js', () => { const walk = (d) => readdirSync(new URL(d, import.meta.url), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(d + f.name + '/') : [d + f.name])); for (const f of walk('../js/').filter((n) => !n.endsWith('font.js'))) { const code = readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, ''); assert.doesNotMatch(code, /[а-яё]/i, f); } });
test('сохранение: своё читается, чужое отбрасывается', () => {
  const s = fresh(); assert.ok(!begun(s)); s.place = 'stairs'; s.st.room = { awake: 1, phones: 1 }; s.st.stairs = { lamp: 1, umbrella: 'hand' }; s.st.cafe = { sign: 1, cup: 'tea' }; s.on = true; s.at = [150, 30, 40]; s.set.music = 0.3; assert.deepEqual(readSave(JSON.stringify(s)), s); assert.ok(begun(s));
  for (const bad of ['', '{', 'null', '[]', '{"v":2,"place":"room"}', '{"v":1,"place":"moon"}']) assert.equal(readSave(bad), null); const odd = readSave({ v: 1, place: 'room', at: ['x', 1, 2], on: true, st: { room: { fly: 1 }, stairs: { umbrella: '<b>' }, cafe: { cup: 'soup' } }, set: { music: 50 } }); assert.equal(odd.at, null); assert.equal(odd.on, false); assert.deepEqual(odd.st, { room: {}, stairs: {}, cafe: {} }); assert.equal(odd.set.music, 1);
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
  step('room', { blinds: 1 }); step('room', { watered: 1 }); step('room', { key: 1 }); step('stairs', { lamp: 1 }); step('stairs', { umbrella: 'hung' }); step('stairs', { open: 1 }); step('cafe', { sign: 1 }); step('cafe', { chairA: 1, chairB: 1 }); step('cafe', { tea: 1, coffee: 1 }); assert.deepEqual(opened(s).sort(), Object.keys(SONGS).sort());
});
test('названия песен по-английски и влезают в меню на самом узком экране', () => {
  const room = 200 - 12 - 23, gap = 12, M = TEXT.menu, Z = TEXT.tapes, long = (L) => Math.max(...L.map((t) => width(t))); for (const t of Object.values(TEXT.songs)) assert.match(t, /^[A-Za-z0-9 ',.!?&-]+$/);
  const songs = long(Object.values(TEXT.songs)); assert.ok(width(M.track) + songs + gap <= room, 'играет'); assert.ok(songs + long(['get', 'work', 'ready', 'saved', 'fail'].map((k) => Z[k])) + gap <= room, 'скачать');
  assert.ok(width(Z.place) + long(Object.values(TEXT.places).map((p) => p.name)) + gap <= room, 'место'); assert.ok(long([M.music, M.sfx, M.calm]) + width('10 / 10') + gap <= room, 'громкость');
});
test('файл с песней — настоящий WAV', () => {
  const b = wav([Float32Array.from([0, 0.5, -0.25, 0]), Float32Array.from([0, 0, 0.1, 0])], 4), d = new DataView(b), word = (at) => String.fromCharCode(...new Uint8Array(b, at, 4)); assert.deepEqual([word(0), word(8), word(36)], ['RIFF', 'WAVE', 'data']); assert.equal(b.byteLength, 44 + 16); assert.equal(d.getUint32(4, true), b.byteLength - 8); assert.equal(d.getUint32(40, true), 16); assert.equal(d.getUint32(24, true), 4); assert.equal(d.getUint16(22, true), 2); assert.ok(d.getInt16(48, true) > 20000, 'громкость подтянута');
});
