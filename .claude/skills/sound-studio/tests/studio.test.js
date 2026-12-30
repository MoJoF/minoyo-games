import assert from 'node:assert/strict';
import test from 'node:test';
import { loudness, measure } from '../lib/analyze.js';
import { arpeggiate, ORDERS } from '../lib/arp.js';
import { compose, printSong } from '../lib/compose.js';
import { critique } from '../lib/critique.js';
import { DRUMS, drumSound, KIT_LEVEL, KITS } from '../lib/drums.js';
import { renderSound } from '../lib/dsp.js';
import { INSTRUMENTS, TIMBRES } from '../lib/instruments.js';
import { toWav } from '../lib/render.js';
import { euclid, FILLS, GROOVES, steps, swing, tidy } from '../lib/rhythm.js';
import { checkSong, compileSong, HEAVY, parseChords, parseNotes } from '../lib/score.js';
import { soundOf, SOUNDS, vary } from '../lib/sounds.js';
import { STYLES } from '../lib/styles.js';
import { bassNote, chordOf, degree, hz, midiOf, nameOf, parseKey, PROGRESSIONS, stepOf, voicing } from '../lib/theory.js';

const names = (list) => list.map(nameOf).join(' ');
const tiny = (over = {}) => ({ title: 'Т', bpm: 120, key: 'A minor', form: 'a a', loop: 'a', tracks: { lead: { play: 'chipLead', oct: 4 }, drums: { kit: 'chip' } }, parts: { a: { chords: 'i | VI', lead: '1:4 | 3:2 -:2', drums: 'floor' } }, ...over });

test('ноты и частоты: ля это 440 Гц, имя и номер переводятся туда и обратно', () => {
  assert.equal(hz(69), 440); assert.equal(midiOf('A4'), 69); assert.equal(midiOf('Bb3'), midiOf('A#3')); assert.equal(midiOf('H4'), null); for (let m = 0; m < 128; m++) assert.equal(midiOf(nameOf(m)), m);
});
test('ступени: восьмая это октава, нулевая это последняя ступень снизу, stepOf обратна degree', () => {
  const key = parseKey('F# minor'); assert.equal(degree(key, 8, 4), degree(key, 1, 5)); assert.equal(nameOf(degree(key, 0, 4)), 'E4'); for (let s = -6; s < 20; s++) assert.equal(stepOf(key, degree(key, s, 4), 4), s); assert.equal(parseKey('F# странный'), null);
});
test('аккорды: буквы, ступени, обращения и побочная доминанта', () => {
  const a = parseKey('A minor'); assert.deepEqual([chordOf(a, 'VI').root, chordOf(a, 'VI').tones], [5, [0, 4, 7]]); assert.equal(chordOf(a, 'V7/iv').root, 9); assert.equal(chordOf(a, 'i/3').bass, 0); assert.equal(chordOf(a, 'C/G').bass, 7); assert.equal(chordOf(a, 'F#m7b5').tones.length, 4); assert.equal(chordOf(a, 'X9'), null);
  for (const p of Object.values(PROGRESSIONS)) assert.doesNotThrow(() => parseChords(parseKey(`C ${p.mode}`), p.bars, 4));
});
test('голосоведение: аккорды перетекают, лишний голос не теряет терцию', () => {
  const a = parseKey('A minor'); let prev = voicing(chordOf(a, 'i')); for (const c of ['VI', 'III', 'VII', 'i']) { const next = voicing(chordOf(a, c), { prev }); assert.ok(next.reduce((s, v, i) => s + Math.abs(v - prev[i]), 0) <= 9, `${c}: ${names(prev)} → ${names(next)}`); prev = next; }
  const nine = voicing(chordOf(a, 'i9'), { size: 4 }); assert.ok(nine.some((m) => m % 12 === 0)); assert.equal(nine.length, 4); assert.equal(nameOf(bassNote(chordOf(a, 'VI'), 33)), 'F2');
});
test('арпеджио: порядки не выходят за аккорд, маска и октавы работают', () => {
  for (const order of [...Object.keys(ORDERS), 'random', '0 2 . 1']) { const l = arpeggiate([60, 64, 67], 4, { order, octaves: 2, seed: 5 }); assert.ok(l.length && l.every((n) => [0, 4, 7].includes(n.midi % 12) && n.at < 4), order); }
  assert.deepEqual(arpeggiate([60, 64, 67], 1, { order: 'updown', octaves: 1 }).map((n) => n.midi), [60, 64, 67, 64]); assert.equal(arpeggiate([60], 2, { mask: 'x...' }).length, 2); assert.equal(arpeggiate([60, 64], 1, { order: '0 1 2 3' }).at(-1).midi, 76);
});
test('ритм: евклид, свинг, дробь и длины всех рисунков', () => {
  assert.equal(euclid(3, 8), 'x..x..x.'); assert.equal(swing(0.5, 0), 0.5); assert.ok(Math.abs(swing(0.5, 1) - 2 / 3) < 1e-9); assert.equal(swing(1, 1), 1); assert.deepEqual(steps('x--.', 4).map((s) => s.dur), [3]); assert.equal(steps('r...').length, 2);
  for (const [name, g] of Object.entries({ ...GROOVES, ...FILLS })) for (const [d, row] of Object.entries(g)) { assert.ok(DRUMS.includes(d), `${name}: ${d}`); assert.ok([8, 12, 16].includes(tidy(row).length), `${name}, ${d}: ${row.length}`); }
});
test('мелодия: длины, лиги, созвучия, акценты и понятные ошибки', () => {
  const k = parseKey('C major'), { notes, bars } = parseNotes(k, "1:1! 3+5:1 -:2 | ~:1 b7:1/2 8:0.5? 1':2", 4); assert.equal(bars, 2); assert.deepEqual(notes.map((n) => n.midi), [60, 64, 67, 70, 72, 72]); assert.equal(notes[0].vel, 1);
  assert.equal(parseNotes(k, '1:4 | ~:4', 4).notes[0].dur, 8); assert.throws(() => parseNotes(k, '1:3', 4), /долей 3, а нужно 4/); assert.throws(() => parseNotes(k, 'Q:4', 4), /не понимаю ноту/); assert.throws(() => parseChords(k, 'I:3 V:2', 4), /долей 5/);
});
test('сборка: время, круг и повтор раздела', () => {
  const c = compileSong(tiny()); assert.equal(c.seconds, 8); assert.equal(c.loopFrom, 0); assert.deepEqual(c.marks.map((m) => m.t), [0, 4]); assert.ok(c.events.every((e, i, l) => !i || l[i - 1].t <= e.t)); assert.equal(c.events.filter((e) => e.track === 'lead').length, 4);
  const s = tiny(); s.parts.b = { chords: 'i', lead: '=a' }; s.parts.c = { chords: 'i', lead: '=b' }; s.form = 'a b c'; assert.ok(compileSong(s).events.some((e) => e.track === 'lead' && e.t >= 6)); s.parts.b.lead = '=c'; assert.match(checkSong(s).errors.join(), /повторять нечего/);
});
test('проверка песни называет место ошибки и не падает', () => {
  for (const [bad, what] of [[{ tracks: { lead: { play: 'нет' }, drums: { kit: 'chip' } } }, /инструмент/], [{ form: 'a c' }, /нет раздела/], [{ key: 'Ы' }, /тональность/], [{ parts: { a: { chords: 'i | VI', bass: 'x' } } }, /нет дорожки/], [{ parts: { a: { chords: 'i | VI', lead: '1:3' } } }, /долей 3/], [{ loop: 'z' }, /не звучит/]]) assert.match(checkSong(tiny(bad)).errors.join(), what);
  assert.deepEqual(checkSong(tiny()).errors, []); assert.ok(Array.isArray(critique(tiny())));
});
test('композитор: любой стиль и зерно дают годную песню, одно зерно даёт одну песню', () => {
  for (const style of Object.keys(STYLES)) for (let seed = 1; seed <= 12; seed++) { const s = compose({ style, seed }), r = checkSong(s); assert.deepEqual(r.errors, [], `${style} ${seed}`); assert.ok(r.facts.loop > 60, `${style} ${seed}: круг ${r.facts.loop}`); assert.ok(r.facts.voices <= HEAVY, `${style} ${seed}: ${r.facts.voices}`); }
  assert.deepEqual(compose({ style: 'lofi', seed: 4 }), compose({ style: 'lofi', seed: 4 })); assert.notDeepEqual(compose({ style: 'lofi', seed: 4 }).parts.a.lead, compose({ style: 'lofi', seed: 5 }).parts.a.lead); assert.throws(() => compose({ style: 'полька' }), /не знаю стиль/);
});
test('напечатанная песня читается обратно той же самой', async () => { const s = compose({ style: 'orient', seed: 2 }), m = await import(`data:text/javascript,${encodeURIComponent(printSong('x', s))}`); assert.deepEqual(m.x, s); });
test('инструменты: у всех есть нужные поля, волны и громкость', () => {
  for (const [name, p] of Object.entries(INSTRUMENTS)) { assert.equal(p.amp.length, 4, name); assert.ok(p.gain > 0 && p.gain < 1 && p.range[0] < p.range[1], name); if (p.env) assert.equal(p.fenv.length, 3, name); for (const o of p.osc) assert.ok(['sine', 'triangle', 'sawtooth', 'square'].includes(o.wave) || Object.hasOwn(TIMBRES, o.wave), `${name}: ${o.wave}`); }
  assert.deepEqual(Object.keys(KIT_LEVEL).sort(), Object.keys(KITS).sort());
});
test('звуки и ударные: в пределах единицы, без щелчка в конце, кольцо замкнуто', () => {
  const all = [...Object.values(SOUNDS).flatMap((l) => Object.values(l)).map((r) => [r, renderSound(r, 22050)]), ...DRUMS.map((d) => [{}, drumSound('retro', d, 22050)])];
  for (const [r, d] of all) { let peak = 0; for (const v of d) peak = Math.max(peak, Math.abs(v)); assert.ok(peak > 0.05 && peak <= 1.001); if (!r.loop) assert.ok(Math.abs(d.at(-1)) < 0.02); else assert.ok(Math.abs(d[0] - d.at(-1)) < 0.35); }
  assert.deepEqual(renderSound(vary(soundOf('gun.blaster'), 3)), renderSound(vary(soundOf('gun.blaster'), 3))); assert.throws(() => soundOf('gun.нет'), /нет звука/);
});
test('замер громкости: синус 1 кГц в полную силу в двух каналах это 0 LUFS', () => {
  const s = Float32Array.from({ length: 48000 * 3 }, (_, i) => Math.sin((2 * Math.PI * 997 * i) / 48000)); assert.ok(Math.abs(loudness([s, s], 48000)) < 0.2); const m = measure([s, s], 48000); assert.ok(m.width < 0.001 && m.bands[3] > 0.95); const w = toWav([s, s], 48000); assert.equal(w.length, 44 + s.length * 4); assert.equal(String.fromCharCode(...w.subarray(0, 4)), 'RIFF');
});
