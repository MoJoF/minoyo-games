// Партитура: песня записана короткими строками, здесь она проверяется и превращается в список нот со временем.
//
// Песня:
//   { title, bpm, beats: 4, key: 'F# minor', swing: 0..1, swingGrid: 0.5 или 0.25, seed,
//     mix: { vol, room: { time, dark, vol }, echo: { beats, back, cut, vol } },
//     tracks: { имя: { play: 'neonPad' } или { kit: 'retro' }, и ещё vol, pan, room, echo, layer 0–3, duck, drive, crush, low, high, chorus, oct, human },
//     parts: { a: { chords: 'i | VI | III | VII', имя дорожки: что она играет }, … },
//     form: 'intro a a b', loop: 'a' }          loop: с какого раздела (первого с таким именем) песня идёт по кругу; без него играет один раз
//
// Что играет дорожка в разделе:
//   'E5:1.5 F#5:0.5 | 5:1 b3:1 -:2'             ноты: имя или ступень лада, после двоеточия длина в долях (без неё как у прошлой); - пауза, ~ тянуть дальше;
//                                               5' октавой выше, 5, ниже; 1+3+5 вместе; ! громче, ? тише; | граница такта. Тактов меньше, чем в разделе: идут по кругу
//   '=a'                                        то же, что эта дорожка играла в разделе a
//   { chord: 'x-------x---x---', size, center, open }   аккорды по шагам; без chord-строки ('hold') тянутся до смены гармонии
//   { arp: 'updown', step, octaves, gate, mask, size, center }   арпеджио, см. arp.js
//   { bass: 'R...R...8...5...', low: 33 }       бас: R и r основной тон, 3 5 7 звуки аккорда, 8 октава, a подход к следующему аккорду
//   { strum: 'x...x.x.', spread }               удары по струнам
//   { groove: 'retro', fill: 'snare', kick: 'x...' }   ударные: рисунок из GROOVES, сбивка в последнем такте, замена отдельных строк
//   У любого: vel: 0.8 или [0.4, 1] сила в начале и в конце раздела; up: сдвиг в полутонах.
import { arpeggiate, ORDERS, strum } from './arp.js';
import { DRUMS, KITS } from './drums.js';
import { INSTRUMENTS } from './instruments.js';
import { seeded } from './random.js';
import { FILLS, GROOVES, steps, swing, tidy } from './rhythm.js';
import { bassNote, chordOf, degree, midiOf, parseKey, voicing } from './theory.js';

/** Ошибка в записи песни: место и причина понятны без чтения кода. */
export class SongError extends Error {}
const fail = (where, what) => { throw new SongError(`${where}: ${what}`); };
const near = (a, b) => Math.abs(a - b) < 1e-6, bars = (text) => text.split('|').map((s) => s.trim()).filter(Boolean);

/**
 * Разбирает гармонию.
 * @param {object} key - Тональность.
 * @param {string} text - 'i | VI | III:3 VII:1': такты через черту, несколько аккордов в такте делят его поровну или по долям после двоеточия; % повторяет прошлый такт.
 * @param {number} beats - Долей в такте.
 * @param {string} [where] - Место для сообщения об ошибке.
 * @returns {{ at: number, dur: number, chord: object, name: string }[]} Аккорды с долей начала от начала раздела.
 */
export function parseChords(key, text, beats, where = 'аккорды') {
  const out = []; let last = null;
  bars(text).forEach((bar, i) => {
    const row = bar === '%' ? last : bar; if (!row) fail(where, 'первый такт не может быть повтором'); last = row; const list = row.split(/\s+/).map((s) => s.split(':')), given = list.some((l) => l[1]); let at = i * beats;
    for (const [name, long] of list) { const chord = chordOf(key, name), dur = given ? Number(long ?? 1) : beats / list.length; if (!chord) fail(where, `не знаю аккорд «${name}»`); if (!(dur > 0)) fail(where, `неверная длина у «${name}»`); out.push({ at, dur, chord, name }); at += dur; }
    if (!near(at, (i + 1) * beats)) fail(where, `в такте ${i + 1} долей ${at - i * beats}, а нужно ${beats}`);
  });
  return out;
}

/**
 * Разбирает мелодию.
 * @param {object} key - Тональность для ступеней.
 * @param {string} text - Запись нот, см. начало файла.
 * @param {number} beats - Долей в такте.
 * @param {number} [oct] - Октава первой ступени.
 * @param {string} [where] - Место для сообщения об ошибке.
 * @returns {{ bars: number, notes: { at: number, dur: number, midi: number, vel: number }[] }} Ноты с долей начала.
 */
export function parseNotes(key, text, beats, oct = 4, where = 'ноты') {
  const rows = bars(text), notes = []; let long = 1, held = [];
  rows.forEach((bar, i) => {
    let at = i * beats;
    for (const word of bar.split(/\s+/)) {
      const m = /^(.+?)(?::(\d*\.?\d+(?:\/\d+)?))?([!?])?$/.exec(word), [num, den] = (m[2] ?? '').split('/'); if (m[2]) long = den ? num / den : Number(num); if (!(long > 0)) fail(where, `неверная длина у «${word}»`);
      const name = m[1].replace(/[!?]$/, ''), mark = m[3] ?? /[!?]$/.exec(m[1])?.[0];
      if (name === '~') { for (const n of held) n.dur += long; } else if (name === '-') held = []; else {
        held = name.split('+').map((one) => { const midi = midiOf(one) ?? degreeNote(key, one, oct); if (midi === null) fail(where, `не понимаю ноту «${one}» в такте ${i + 1}`); return { at, dur: long, midi, vel: mark === '!' ? 1 : mark === '?' ? 0.45 : 0.75 }; }); notes.push(...held);
      }
      at += long;
    }
    if (Math.abs(at - (i + 1) * beats) > 1e-3) fail(where, `в такте ${i + 1} долей ${Math.round((at - i * beats) * 1000) / 1000}, а нужно ${beats}`);
  });
  return { bars: rows.length, notes };
}
function degreeNote(key, text, oct) { const m = /^(#|b)?(\d{1,2})([',]*)$/.exec(text); if (!m || m[2] === '0') return null; return degree(key, Number(m[2]), oct) + (m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0) + [...m[3]].reduce((a, c) => a + (c === "'" ? 12 : -12), 0); }

/** Аккорд, который звучит в эту долю. */
const chordAt = (list, at) => list.find((c) => at >= c.at - 1e-6 && at < c.at + c.dur - 1e-6) ?? list.at(-1);

/** Повторяет строку шагов по тактам: в строке может быть один такт или несколько через |. */
function barSteps(text, count, beats) { const rows = text.includes('|') ? bars(text) : [text]; return Array.from({ length: count }, (_, b) => steps(rows[b % rows.length], beats).map((s) => ({ ...s, at: s.at + b * beats }))).flat(); }

/** Бас по строке: каждый знак это шаг такта. */
function bassLine(text, count, beats, harmony, low) {
  const rows = (text.includes('|') ? bars(text) : [text]).map(tidy), out = [];
  for (let b = 0; b < count; b++) {
    const row = rows[b % rows.length], len = beats / row.length;
    for (let i = 0; i < row.length; i++) {
      const mark = row[i]; if (mark === '.' || mark === '-') continue; let j = i + 1; while (row[j] === '-') j++;
      const at = b * beats + i * len, c = chordAt(harmony, at), root = bassNote(c.chord, low), next = chordAt(harmony, c.at + c.dur < count * beats - 1e-6 ? c.at + c.dur : 0), to = bassNote(next.chord, low), tone = (k) => root + (c.chord.tones[k] ?? 0);
      const midi = { R: root, r: root, 3: tone(1), 5: root + ((c.chord.tones.find((t) => t >= 6 && t <= 8) ?? 7)), 7: tone(3) || root + 12, 8: root + 12, a: to + (to > root ? -1 : 1) }[mark]; if (midi === undefined) return null;
      out.push({ at, dur: (j - i) * len * 0.92, midi, vel: mark === 'R' || mark === '8' ? 0.85 : 0.6 });
    }
  }
  return out;
}

/** Ноты одной дорожки в одном разделе. state хранит прошлую раскладку аккорда, чтобы гармония текла через границы разделов. */
function playPart(track, what, { key, harmony, count, beats, where, state, seed }) {
  const total = count * beats, turn = (o) => { state.prev = voicing(o.chord, { center: what.center ?? 60, size: what.size ?? 4, open: what.open, prev: state.prev }); return state.prev; };
  if (typeof what === 'string') { const { bars: n, notes } = parseNotes(key, what, beats, track.oct ?? 4, where); return Array.from({ length: Math.ceil(count / n) }, (_, k) => notes.map((v) => ({ ...v, at: v.at + k * n * beats }))).flat().filter((v) => v.at < total - 1e-6).map((v) => ({ ...v, dur: Math.min(v.dur, total - v.at) })); }
  if (what.notes) return playPart(track, what.notes, { key, harmony, count, beats, where, state, seed });
  if (what.bass) { const out = bassLine(what.bass, count, beats, harmony, what.low ?? 33); return out ?? fail(where, `лишний знак в басу «${what.bass}»`); }
  if (what.arp) { if (!Object.hasOwn(ORDERS, what.arp) && what.arp !== 'random' && !/^[\d.\s]+$/.test(what.arp)) fail(where, `не знаю арпеджио «${what.arp}»`); return harmony.flatMap((o) => arpeggiate(turn(o), o.dur, { seed, ...what, order: what.arp, from: Math.round(o.at / (what.step ?? 0.25)) }).map((v) => ({ ...v, at: v.at + o.at }))); }
  if (what.chord === 'hold') return harmony.flatMap((o) => turn(o).map((midi) => ({ at: o.at, dur: o.dur * (what.gate ?? 1), midi, vel: 0.7 })));
  const row = what.chord ?? what.strum; if (!row) fail(where, 'непонятно, что играть');
  const shapes = new Map(harmony.map((o) => [o, turn(o)]));
  return barSteps(row, count, beats).flatMap((s) => { const o = chordAt(harmony, s.at), dur = Math.min(s.dur, o.at + o.dur - s.at) * (what.gate ?? 0.95); return what.strum ? strum(shapes.get(o), dur, what.spread).map((v) => ({ ...v, at: v.at + s.at, vel: v.vel * s.vel })) : shapes.get(o).map((midi) => ({ at: s.at, dur, midi, vel: s.vel })); });
}

/** Удары одной дорожки в одном разделе. */
function playDrums(what, count, beats, where) {
  const { groove = 'none', fill, vel, up, ...own } = typeof what === 'string' ? { groove: what } : what; if (!Object.hasOwn(GROOVES, groove)) fail(where, `не знаю рисунок «${groove}»`); if (fill && !Object.hasOwn(FILLS, fill)) fail(where, `не знаю сбивку «${fill}»`);
  const rows = { ...GROOVES[groove], ...own }, out = [];
  for (const name of new Set([...Object.keys(rows), ...Object.keys(fill ? FILLS[fill] : {})])) {
    if (!DRUMS.includes(name)) fail(where, `не знаю ударный «${name}»`);
    for (const s of barSteps(rows[name] ?? '.', count, beats)) if (!fill || s.at < (count - 1) * beats) out.push({ at: s.at, drum: name, vel: s.vel });
    if (fill) for (const s of steps(FILLS[fill][name] ?? '.', beats)) out.push({ at: (count - 1) * beats + s.at, drum: name, vel: s.vel });
  }
  return out;
}

/** Разделы песни по порядку. */
const formOf = (song) => (Array.isArray(song.form) ? song.form : String(song.form ?? '').trim().split(/\s+/).filter(Boolean));

/**
 * Собирает песню: из строк получается список нот с временем в секундах.
 * @param {object} song - Песня, см. начало файла.
 * @returns {{ title: string, bpm: number, seconds: number, loopFrom: number|null, marks: object[], tracks: object, mix: object, events: object[] }}
 *   events по времени: { t, dur, midi, vel, track, from } у нот и { t, drum, vel, track } у ударных. seconds это конец последнего такта, loopFrom откуда идёт повтор.
 */
export function compileSong(song) {
  const { beats = 4, bpm, tracks, parts, swing: shuffle = 0, swingGrid = 0.5, seed = 1 } = song, main = parseKey(song.key), form = formOf(song), events = [], marks = [], state = {}, rnd = seeded(`${seed}human`);
  if (!main) fail('key', `не знаю тональность «${song.key}»`); if (!(bpm >= 30 && bpm <= 260)) fail('bpm', 'темп от 30 до 260'); if (!form.length) fail('form', 'не сказано, в каком порядке играть разделы'); const sec = 60 / bpm; let bar = 0;
  for (const [i, name] of form.entries()) {
    const part = parts[name]; if (!part) fail('form', `нет раздела «${name}»`); const key = part.key ? parseKey(part.key) : main; if (!key) fail(name, `не знаю тональность «${part.key}»`);
    const own = parseChords(key, part.chords ?? '', beats, `${name}, аккорды`); if (!own.length) fail(name, 'нет аккордов'); const wide = Math.round((own.at(-1).at + own.at(-1).dur) / beats), count = part.bars ?? wide;
    const harmony = Array.from({ length: Math.ceil(count / wide) }, (_, k) => own.map((o) => ({ ...o, at: o.at + k * wide * beats }))).flat().filter((o) => o.at < count * beats - 1e-6); marks.push({ t: bar * beats * sec, part: name, bar });
    for (const [id, track] of Object.entries(tracks)) {
      let what = part[id]; if (what === undefined || what === null) { (state[id] ??= {}).last = null; continue; } for (let hops = 0; typeof what === 'string' && what[0] === '='; hops++) { what = parts[what.slice(1)]?.[id]; if (what === undefined || what === null || hops > 8) fail(`${name}, ${id}`, 'повторять нечего'); }
      const where = `${name}, ${id}`, memo = (state[id] ??= {}), notes = track.kit ? playDrums(what, count, beats, where) : playPart(track, what, { key, harmony, count, beats, where, state: memo, seed: `${seed}${id}${i}` });
      const [v0, v1] = Array.isArray(what.vel) ? what.vel : [what.vel ?? 1, what.vel ?? 1], loose = track.human ?? 0;
      for (const n of notes.sort((a, b) => a.at - b.at || (a.midi ?? 0) - (b.midi ?? 0))) {
        const k = n.at / (count * beats), at = bar * beats + swing(n.at, shuffle, swingGrid), late = loose ? (rnd() - 0.5) * 0.03 * loose : 0, vel = Math.min(1, n.vel * (v0 + (v1 - v0) * k) * (loose ? 1 - rnd() * 0.18 * loose : 1)), t = Math.max(0, at * sec + late);
        if (n.drum) events.push({ t, drum: n.drum, vel, track: id }); else { const midi = n.midi + (what.up ?? 0); events.push({ t, dur: n.dur * sec, midi, vel, track: id, from: memo.last && t - memo.last.end < 0.12 ? memo.last.midi : null }); memo.last = { midi, end: t + n.dur * sec }; }
      }
    }
    bar += count;
  }
  const loop = song.loop ? marks.find((m) => m.part === song.loop) : null; if (song.loop && !loop) fail('loop', `раздел «${song.loop}» не звучит в песне`);
  return { title: song.title ?? '', bpm, beats, bars: bar, seconds: bar * beats * sec, loopFrom: loop ? loop.t : null, marks, tracks, mix: song.mix ?? {}, events: events.sort((a, b) => a.t - b.t) };
}

/** Больше стольких генераторов разом песне лучше не занимать: запас для телефона, взятый на глаз. */
export const HEAVY = 150;

/** Сколько генераторов занимает нота инструмента: по этому числу видно, потянет ли телефон. */
export const costOf = (p) => p.osc.length * (p.uni?.n ?? 1) + (p.fm ? 1 : 0) + (p.lfo ? 1 : 0) + (p.noise ? 1 : 0);

/**
 * Проверяет песню, не играя её.
 * @param {object} song - Песня.
 * @returns {{ errors: string[], warnings: string[], facts: object|null }} errors не дают её сыграть, warnings портят звук. facts: длина, ноты, самое большое число генераторов разом.
 */
export function checkSong(song) {
  const errors = [], warnings = [];
  for (const [id, t] of Object.entries(song.tracks ?? {})) { if (t.kit ? !Object.hasOwn(KITS, t.kit) : !Object.hasOwn(INSTRUMENTS, t.play)) errors.push(`${id}: не знаю ${t.kit ? `набор «${t.kit}»` : `инструмент «${t.play}»`}`); if ((t.layer ?? 0) > 3) errors.push(`${id}: слой бывает от 0 до 3`); }
  for (const [name, part] of Object.entries(song.parts ?? {})) for (const id of Object.keys(part)) if (!['chords', 'bars', 'key'].includes(id) && !Object.hasOwn(song.tracks ?? {}, id)) errors.push(`${name}: нет дорожки «${id}»`);
  if (errors.length) return { errors, warnings, facts: null };
  let c; try { c = compileSong(song); } catch (error) { if (!(error instanceof SongError)) throw error; return { errors: [error.message], warnings, facts: null }; }
  for (const [id, t] of Object.entries(song.tracks)) { const own = c.events.filter((e) => e.track === id); if (!own.length) warnings.push(`${id}: дорожка ни разу не звучит`); if (t.kit || !own.length) continue; const [lo, hi] = INSTRUMENTS[t.play].range, out = own.filter((e) => e.midi < lo || e.midi > hi).length; if (out > own.length * 0.1) warnings.push(`${id}: ${out} из ${own.length} нот вне удобного диапазона инструмента`); }
  const edges = c.events.filter((e) => !e.drum).flatMap((e) => { const p = INSTRUMENTS[c.tracks[e.track].play], n = costOf(p); return [[e.t, n], [e.t + e.dur + p.amp[3], -n]]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]); let now = 0, most = 0; for (const [, n] of edges) { now += n; most = Math.max(most, now); }
  if (most > HEAVY) warnings.push(`разом звучит ${most} генераторов: телефону тяжело, убавьте голоса или хор`);
  if (c.loopFrom !== null && c.seconds - c.loopFrom < 40) warnings.push(`круг всего ${Math.round(c.seconds - c.loopFrom)} с: быстро надоест`);
  return { errors, warnings, facts: { seconds: c.seconds, loop: c.loopFrom === null ? 0 : c.seconds - c.loopFrom, notes: c.events.length, voices: most, bars: c.bars } };
}
