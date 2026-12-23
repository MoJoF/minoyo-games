// Звук без браузера: записи не хрипят, струны в тоне, такты музыки целые, под ногами всегда известная земля
import test from 'node:test';
import assert from 'node:assert/strict';
import { RATE, CLANG, swing, flesh, deathblow, fallen, footstep, SURFACES, STEPS, DRUMS, drum, pluck, hall } from '../js/synth.js';
import { MODES, PIECES, barOf, themeOf, voiceAt, hz } from '../js/music.js';
import { supplies, nearest } from '../js/forge.js';
import { setup, play, step, sounds, used, musicTick, nowPlaying, nowBar } from '../js/audio.js';
import { underfoot } from '../js/ground.js';
import { PLACES, placeRoom, warmAt } from '../js/places.js';
import { roomOf } from '../js/level.js';

const sound = (o, name) => { let top = 0; for (const v of o) { if (!Number.isFinite(v)) assert.fail(`${name}: сломанный звук`); top = Math.max(top, Math.abs(v)); } assert.ok(o.length && top <= 1.0001 && top > 0.02, `${name}: громкость ${top.toFixed(2)}`); };
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
/** Звуковая карта понарошку: всё принимает и ничего не играет. now() — который час. */
const node = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'getChannelData' ? () => new Float32Array(9) : node()), set: () => true, apply: () => node() });
const card = (now) => new Proxy({}, { get: (_, k) => (k === 'state' ? 'running' : k === 'currentTime' ? now() : k === 'sampleRate' ? RATE : node()) });
const SAD = ['in', 'hira', 'iwato'], WARM = ['yo', 'yona'];

test('удары, клинки и барабаны звучат без хрипа', () => {
  for (const k in CLANG) sound(CLANG[k](1), k); for (const h of [0, 0.5, 1]) { sound(swing(1, h), 'взмах'); sound(flesh(1, h), 'попадание'); }
  sound(deathblow(), 'добивание'); sound(fallen(1), 'падение'); for (const k in DRUMS) sound(drum(k), k); const [l] = [hall(0.4)].flat(); assert.ok(l && l.length);
});

test('у каждой земли свой шаг, бег отличается от шага, шаги не повторяются', () => {
  for (const s of SURFACES) { const all = Array.from({ length: STEPS }, (_, i) => footstep(s, false, i)); all.forEach((o, i) => sound(o, `${s} ${i}`)); sound(footstep(s, true, 0), s + ' бегом'); assert.ok(!same(all[0], all[1]), s); assert.ok(!same(all[0], footstep(s, true, 0)), s); }
});

test('струны настроены', () => {
  for (const kind of ['koto', 'shami', 'biwa']) for (const f of [147, 220, 392]) {
    const o = pluck(kind, f); sound(o, kind); const from = Math.floor(RATE * 0.12), n = 4096; let best = 0, lag = 0;   // высота — по совпадению звука с самим собой через период
    for (let L = Math.floor(RATE / f * 0.9); L <= RATE / f * 1.1; L++) { let s = 0, e = 1e-9; for (let i = 0; i < n; i++) { s += o[from + i] * o[from + i + L]; e += o[from + i + L] ** 2; } s /= Math.sqrt(e); if (s > best) { best = s; lag = L; } }
    assert.ok(Math.abs(RATE / lag / f - 1) < 0.015, `${kind} ${f} Гц звучит как ${(RATE / lag).toFixed(1)}`);
  }
});

test('музыка: такты не выходят за границы, ноты слышны, в бою своя тема', () => {
  for (const id in PIECES) { let notes = 0; for (let n = 0; n < 32; n++) for (const e of barOf(id, n)) { notes++; assert.ok(e.s >= 0 && e.s < 16 && e.vol > 0, `${id}, такт ${n}`); if (e.midi !== undefined) { const f = hz(e.midi); assert.ok(f > 50 && f < 2500, `${id}, такт ${n}: ${f}`); } } assert.ok(notes > 40, id); }
  for (const p in PLACES) for (const lit of [false, true]) { const calm = themeOf(null, p, lit)[0], fight = themeOf('battle', p, lit)[0], boss = themeOf('boss', p, lit)[0]; assert.ok(PIECES[calm] && !PIECES[calm].fight, p); assert.ok(PIECES[fight].fight && PIECES[boss].fight && fight !== boss, p); }
});

test('у места одна песня в двух видах: в темноте печальная, у фонаря светлая', () => {
  for (const m of WARM) for (const a of MODES[m]) for (const b of MODES[m]) assert.ok(![1, 6, 11].includes((a - b + 12) % 12), `лад ${m}: ${a} и ${b} режут слух`);
  // строки, которые поют: без гула и барабанов, хотя бы из четырёх нот, иначе совпадают случайно
  const sung = (id) => PIECES[id].form.flatMap(({ mode, ...parts }) => Object.entries(parts).flatMap(([k, list]) => (['pad', 'drum'].includes(PIECES[id].parts[k][0]) ? [] : list))).map((b) => b.replaceAll('-', '.')).filter((b) => b.replaceAll('.', '').length > 3);
  for (const p in PLACES) {
    const [dark, a] = themeOf('', p, false), [light, b] = themeOf('', p, true), D = PIECES[dark], L = PIECES[light]; assert.notEqual(dark, light, `${p}: музыка не меняется`); assert.equal(a, b, p);
    assert.ok(SAD.includes(D.mode) || D.form.some((f) => SAD.includes(f.mode)), `${p}: в темноте слишком весело`); assert.ok(WARM.includes(L.mode) && !L.form.some((f) => f.mode), `${p}: у фонаря невесело`);
    if (dark === 'mist') continue;   // на болоте в темноте песни нет, один туман: слышно её, когда он разойдётся
    const known = new Set(sung(light)); assert.ok(sung(dark).some((x) => known.has(x)), `${p}: ${dark} и ${light} — разные песни`);
  }
});

test('у каждого места своя музыка: ни песен, ни строк на двоих', () => {
  const song = new Map(), line = new Map(), all = [...Object.keys(PLACES), ''], where = (p) => p || 'заставка';
  for (const p of all) for (const lit of [false, true]) {
    const [id, key] = themeOf('', p, lit), P = PIECES[id]; assert.equal(key, 0, `${where(p)}: чужая песня, только выше или ниже`); assert.ok(!song.has(id) || song.get(id) === p, `${id} звучит и там, и там: ${where(song.get(id))}, ${where(p)}`); song.set(id, p);
    // строка узнаётся по рисунку: когда вступает каждая нота и на сколько ступеней она выше первой. Меньше пяти нот — ещё не напев
    for (const { mode, ...parts } of P.form) for (const [k, list] of Object.entries(parts)) if (!['pad', 'drum'].includes(P.parts[k][0])) for (const b of list) {
      const n = [...b].flatMap((c, i) => (c === '.' || c === '-' ? [] : [[i, parseInt(c, 36)]])); if (n.length < 5) continue; const face = n.map(([i, d]) => `${i - n[0][0]}:${d - n[0][1]}`).join(' ');
      assert.ok(!line.has(face) || line.get(face) === p, `${where(p)} и ${where(line.get(face))}: одна строка на двоих, ${b}`); line.set(face, p);
    }
  }
  assert.equal(song.size, 2 * Object.keys(PLACES).length + 1);
});

test('музыка теплеет вместе с местом: фонарь, вечер на острове, рассвет', () => {
  const T = (f = {}, lit = {}) => ({ f, lit }), warm = (o) => Object.keys(PLACES).filter((id) => warmAt(o, id)), of = (...areas) => Object.keys(PLACES).filter((id) => areas.includes(PLACES[id].area));
  assert.deepEqual(warm(T()), []); for (const id in PLACES) assert.deepEqual(warm(T({}, { [id]: 1 })), id === 'misoka' ? [] : [id]);   // в Мисоке фонарь горит с самого начала
  assert.deepEqual(warm(T({ misoka: 'let' })), ['misoka']); assert.deepEqual(warm(T({ noon: 'keep' })), []); for (const noon of ['set', 'bye']) assert.deepEqual(warm(T({ noon })), of('noon'));
  for (const final of ['keeper', 'four']) assert.deepEqual(warm(T({ final })), of(undefined, 'fest')); assert.deepEqual(warm(T({ final: 'night' }, { rooms: 1, village: 1 })), ['village']);
});

test('зажгли фонарь — песня сразу вступает с флейты; пришли туда, где он уже горит, — играет с начала', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); let now = 0; setup(card(() => now)); const go = (sec, ...a) => { for (let i = 0; i < sec * 10; i++) { now += 0.1; musicTick(...a); } return nowPlaying(); };
  for (const p of ['village', 'quay', 'slope', 'theatre']) {
    const [dark] = themeOf('', p, false), [light] = themeOf('', p, true); assert.equal(go(8, '', p, false), dark); musicTick('', p, true); assert.equal(nowPlaying(), light); assert.equal(nowBar(), voiceAt(light), p);
    let n = 0; while (!barOf(light, n).some((e) => e.kind === 'flute')) n++; assert.equal(voiceAt(light), n, `${light}: флейта вступает не там`);
  }
  const warm = themeOf('', 'springs', true)[0]; assert.equal(go(4, '', 'plain', false), themeOf('', 'plain', false)[0]); musicTick('', 'springs', true); assert.equal(nowPlaying(), warm); assert.equal(nowBar(), 0);
  go(9, '', 'springs', true); const at = nowBar(); assert.equal(go(5, 'battle', 'springs', true), 'blade'); go(2, '', 'springs', true); assert.equal(nowPlaying(), 'blade', 'после боя барабаны доигрывают'); go(1, '', 'springs', true); assert.equal(nowPlaying(), warm); assert.ok(nowBar() >= at - at % 4 && nowBar() <= at + 1);
});

test('под ногами всегда известная земля, и в разных местах она разная', () => {
  const known = new Set(SURFACES), met = new Set();
  for (const id in PLACES) { const R = placeRoom(id, 0), [hx, hz2] = PLACES[id].half; for (let x = -hx; x <= hx; x += 1.5) for (let z = -hz2; z <= hz2; z += 1.5) { const s = underfoot(R, x, z); assert.ok(known.has(s), `${id} ${x} ${z}: ${s}`); met.add(s); } }
  for (const s of ['water', 'grass', 'stone', 'wood', 'snow', 'dirt']) assert.ok(met.has(s), `нигде нет: ${s}`); for (const theme of ['yard', 'grove', 'castle']) assert.ok(known.has(underfoot(roomOf({ s: 1, theme }), 0, 0)), theme);
});

test('всё, что звучит, готовится заранее: иначе в бою пропадали бы кадры', () => {
  const list = new Set(supplies().map(String));
  for (const p of ['', ...Object.keys(PLACES)]) for (const lit of [false, true]) for (const mood of ['', 'battle', 'boss']) { const [id, key] = themeOf(mood, p, lit); for (let n = 0; n < 32; n++) for (const e of barOf(id, n, key)) if (['koto', 'shami', 'biwa'].includes(e.kind)) assert.ok(list.has(`string,0,${e.kind},${nearest(e.midi)}`), `${id}, ${p}: нет ноты ${e.midi}`); }
  let t = 0; setup(card(() => t));
  for (let i = 0; i < 24; i++) for (const type of sounds) for (const who of [undefined, 'yaomi', 'aurora', 'reya']) { t += 1; play({ type, n: i % 6, heavy: i % 2, soft: i % 5 === 4, guard: i % 7 === 6, boss: i % 3 === 0, hero: i % 4 === 0, broke: i % 2, final: 'night', kind: 'fire' }, who); }
  for (let i = 0; i < 24; i++) for (const s of SURFACES) for (const run of [false, true]) step(s, { x: 0, z: 0, run });
  assert.ok(used().length > 100, `сыграно кусков: ${used().length}`); for (const k of used()) assert.ok(list.has(k), `не готовится заранее: ${k}`);
});
