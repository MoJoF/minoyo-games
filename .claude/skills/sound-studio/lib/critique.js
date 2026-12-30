// Разбор партитуры глазами: не спорит ли мелодия с аккордами, не топчется ли на месте, не толкаются ли голоса в одном регистре.
import { parseKey } from './theory.js';
import { compileSong, parseChords } from './score.js';
import { INSTRUMENTS } from './instruments.js';

/**
 * Разбирает каждый раздел.
 * @param {object} song - Песня.
 * @returns {{ part: string, track: string, notes: number, fit: number, span: number, leap: number, still: number }[]} Для дорожек, которые ведут одну ноту за раз:
 *   fit доля нот на сильных долях из аккорда, span диапазон в полутонах, leap наибольший скачок, still доля повторов одной ноты подряд.
 */
export function studyLines(song) {
  const c = compileSong(song), beat = 60 / c.bpm, out = [], seen = new Set();
  for (const [i, m] of c.marks.entries()) {
    if (seen.has(m.part)) continue; seen.add(m.part); const part = song.parts[m.part], to = c.marks[i + 1]?.t ?? c.seconds, harmony = parseChords(parseKey(part.key ?? song.key), part.chords, c.beats), wide = (harmony.at(-1).at + harmony.at(-1).dur) * beat;
    for (const [id, t] of Object.entries(song.tracks)) {
      if (t.kit || typeof (part[id]?.notes ?? part[id]) !== 'string' || String(part[id]).startsWith('=')) continue; const list = c.events.filter((e) => e.track === id && e.t >= m.t - 0.02 && e.t < to - 0.02); if (list.length < 2) continue;
      const strong = list.filter((e) => { const b = (e.t - m.t) / beat; return Math.abs(b - Math.round(b)) < 0.08 && Math.round(b) % 2 === 0; }), fits = strong.filter((e) => { const at = (((e.t - m.t + 0.02) % wide) / beat), o = harmony.find((h) => at >= h.at - 0.05 && at < h.at + h.dur - 0.05) ?? harmony.at(-1); return o.chord.tones.some((x) => (o.chord.root + x - e.midi) % 12 === 0); });
      const steps = list.slice(1).map((e, k) => Math.abs(e.midi - list[k].midi)), high = Math.max(...list.map((e) => e.midi)), low = Math.min(...list.map((e) => e.midi)); out.push({ part: m.part, track: id, notes: list.length, fit: strong.length ? fits.length / strong.length : 1, span: high - low, leap: Math.max(...steps), still: steps.filter((s) => s === 0).length / steps.length });
    }
  }
  return out;
}

/** Замечания к партитуре словами. */
export function critique(song) {
  const notes = studyLines(song).flatMap(({ part, track, fit, span, leap, still }) => [fit < 0.6 && `${part}, ${track}: на сильных долях только ${Math.round(fit * 100)}% нот из аккорда`, span > 24 && `${part}, ${track}: размах ${span} полутонов, трудно запомнить`, leap > 12 && `${part}, ${track}: скачок на ${leap} полутонов`, still > 0.5 && `${part}, ${track}: больше половины нот повторяют прошлую`].filter(Boolean));
  const c = compileSong(song), places = Object.entries(song.tracks).filter(([, t]) => !t.kit).map(([id, t]) => { const l = c.events.filter((e) => e.track === id); return { id, kind: INSTRUMENTS[t.play].kind, mid: l.reduce((a, e) => a + e.midi, 0) / (l.length || 1), vol: t.vol ?? 1, pan: t.pan ?? 0 }; });
  for (const a of places) for (const b of places) if (a.id < b.id && a.kind === b.kind && a.kind === 'lead' && Math.abs(a.mid - b.mid) < 4 && Math.abs(a.pan - b.pan) < 0.2) notes.push(`${a.id} и ${b.id}: две мелодии на одной высоте и в одном месте`);
  const main = c.marks.filter((m) => m.bar >= 0).map((m) => m.part), runs = main.join(' '); if (new Set(main).size < 3 && main.length > 4) notes.push(`форма из ${new Set(main).size} разделов: ${runs}`); return notes;
}
