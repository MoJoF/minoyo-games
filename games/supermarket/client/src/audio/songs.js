// Песни магазина (первая — 2026-12-07, ещё семь — просьба пользователя 2026-12-24). Только ноты: играет их lofi-music.js.
// У каждой своя мелодия, гармония, темп, ударные и ведущий инструмент. Все сочинены для игры, известных песен нет.
//
// Запись: аккорд — «бас: голоса»; мелодия — такт из восьмых: нота, «-» тянется, «.» пауза.
// Ударные — такт из шестнадцатых: «x» сильно, «o» тише, «.» нет. Две строки, A и B, по четыре такта.

const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** «F#4» → MIDI. */
export function noteToMidi(note) {
  const [, letter, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(note);
  return 12 * (Number(octave) + 1) + LETTERS[letter] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0);
}

const chords = (...bars) => bars.map((bar) => {
  const [bass, voices] = bar.split(': ');
  return { bass: noteToMidi(bass), chord: voices.split(' ').map(noteToMidi) };
});

/** Такты мелодии → ноты: { bar, step (восьмая), midi, length (восьмых) }. */
function melody(...bars) {
  const notes = [];
  bars.forEach((bar, number) => bar.split(' ').forEach((sign, step) => {
    if (sign === '-') notes[notes.length - 1].length += 1;
    else if (sign !== '.') notes.push({ bar: number, step, midi: noteToMidi(sign), length: 1 });
  }));
  return notes;
}

/**
 * @typedef {object} Song
 * @property {string} name
 * @property {number} bpm
 * @property {number} swing  доля восьмой, на которую сдвигается вторая шестнадцатая пары (0.5 — ровно)
 * @property {number} beats  долей в такте
 * @property {'celesta' | 'vibes' | 'flute' | 'pluck'} lead  чем играется мелодия
 * @property {{ bass: number, chord: number[] }[][]} chords  строки A и B
 * @property {ReturnType<typeof melody>[] | null} melody  строки A и B; null — мелодия каждый раз своя (первая песня)
 * @property {{ kick: string, snare: string, hat: string, hatType: 'bell' | 'hat' }} drums
 */

/** @type {readonly Song[]} */
export const SONGS = Object.freeze([
  {
    name: 'Зимняя витрина',
    bpm: 80, swing: 0.6, beats: 4, lead: 'celesta',
    chords: [
      chords('C2: E3 G3 B3 D4', 'A2: G3 B3 C4 E4', 'D2: F3 A3 C4 E4', 'G2: F3 B3 E4 A4'),
      chords('F2: A3 C4 E4 G4', 'E2: G3 B3 D4 E4', 'A2: G3 C#4 E4 G4', 'G2: F3 A3 C4 F4'),
    ],
    melody: null,
    drums: { kick: 'x......o........', snare: '....x.......x...', hat: 'o.o.x.o.o.o.x.o.', hatType: 'bell' },
  },
  {
    name: 'Утренний хлеб',
    bpm: 76, swing: 0.6, beats: 4, lead: 'vibes',
    chords: [
      chords('F2: A3 C4 E4 G4', 'D2: F3 A3 C4 E4', 'G2: F3 A3 Bb3 D4', 'C2: E3 Bb3 D4 A4'),
      chords('Bb1: A3 C4 D4 F4', 'A1: G3 A3 C4 E4', 'G2: F3 A3 Bb3 D4', 'C2: F3 Bb3 D4 G4'),
    ],
    melody: [
      melody('C5 . A4 C5 E5 - D5 C5', 'A4 - . F4 A4 C5 - .', 'D5 - C5 Bb4 D5 - F5 -', 'E5 - D5 - A4 - . .'),
      melody('F5 - E5 D5 C5 - D5 -', 'C5 - . A4 C5 E5 - .', 'D5 C5 Bb4 - G4 - Bb4 D5', 'C5 - - - . . . .'),
    ],
    drums: { kick: 'x......o..x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.oo', hatType: 'hat' },
  },
  {
    name: 'Дождь за окном',
    bpm: 68, swing: 0.64, beats: 4, lead: 'flute',
    chords: [
      chords('A1: G3 B3 C4 E4', 'F2: A3 C4 E4', 'C2: G3 B3 E4', 'G2: B3 D4 E4'),
      chords('D2: F3 A3 C4 E4', 'E2: G3 B3 D4', 'F2: A3 C4 E4 G4', 'E2: G#3 B3 D4'),
    ],
    melody: [
      melody('E5 - - D5 C5 - B4 -', 'A4 - - - . . C5 D5', 'E5 - G5 - E5 - D5 -', 'B4 - - - . . . .'),
      melody('F5 - E5 - D5 - A4 -', 'G4 - B4 - D5 - - .', 'C5 - D5 - E5 - G5 -', 'G#4 - B4 - E5 - . .'),
    ],
    drums: { kick: 'x.........x.....', snare: '....x.......x..o', hat: 'o.o.o.o.o.o.o.o.', hatType: 'hat' },
  },
  {
    name: 'Вечерний квартал',
    bpm: 84, swing: 0.62, beats: 4, lead: 'pluck',
    chords: [
      chords('Ab2: G3 C4 Eb4', 'G2: F3 Bb3 D4', 'C2: Eb3 G3 Bb3 D4', 'Bb1: Ab3 C4 F4'),
      chords('F2: Ab3 C4 Eb4 G4', 'Bb1: Ab3 D4 G4', 'Eb2: G3 Bb3 D4 F4', 'C2: E3 G3 Bb3'),
    ],
    melody: [
      melody('. Eb5 C5 Eb5 G5 - Eb5 -', 'D5 - . Bb4 D5 F5 - .', 'Eb5 - D5 - Bb4 - G4 -', 'C5 - - . F4 - Bb4 -'),
      melody('C5 - . Ab4 C5 Eb5 - .', 'D5 - Bb4 - G4 - Bb4 -', 'G5 - F5 - D5 - Bb4 -', 'C5 - E5 - G5 - - .'),
    ],
    drums: { kick: 'x..o......xo....', snare: '....x.......x...', hat: 'x.oox.o.x.oox.o.', hatType: 'hat' },
  },
  {
    name: 'Вальс тележек',
    bpm: 100, swing: 0.5, beats: 3, lead: 'celesta',
    chords: [
      chords('D2: F#3 A3 C#4', 'B1: A3 B3 D4 F#4', 'G2: B3 D4 F#4', 'A1: G3 D4 E4'),
      chords('E2: G3 B3 D4 F#4', 'A1: G3 C#4 E4', 'F#2: A3 C#4 E4', 'B1: A3 D#4 F#4'),
    ],
    melody: [
      melody('A5 - F#5 - E5 -', 'D5 - - - F#5 -', 'B5 - A5 - F#5 -', 'E5 - - - . .'),
      melody('G5 - F#5 - E5 -', 'E5 - C#5 - A4 -', 'C#5 - E5 - A5 -', 'F#5 - D#5 - B4 -'),
    ],
    drums: { kick: 'x...........', snare: '....o...o...', hat: 'o...x...x.o.', hatType: 'bell' },
  },
  {
    name: 'Поздняя смена',
    bpm: 72, swing: 0.58, beats: 4, lead: 'vibes',
    chords: [
      chords('C2: E3 G3 B3 D4', 'B1: A3 D4 F#4', 'E2: G3 B3 D4 F#4', 'E2: G3 B3 D4'),
      chords('A1: G3 B3 C4 E4', 'D2: F#3 B3 C4 E4', 'G2: F#3 B3 D4', 'B1: A3 D#4 F#4'),
    ],
    melody: [
      melody('. . B4 D5 E5 - D5 -', 'F#5 - - - D5 - B4 -', 'G5 - F#5 - E5 - B4 -', 'D5 - - - . . . .'),
      melody('C5 - E5 - B5 - A5 -', 'F#5 - E5 - . . A4 -', 'B4 - D5 - F#5 - - .', 'D#5 - F#5 - A5 - - .'),
    ],
    drums: { kick: 'x.....o.........', snare: '........x.......', hat: 'o.o.o.o.x.o.o.oo', hatType: 'hat' },
  },
  {
    name: 'Солнечная касса',
    bpm: 94, swing: 0.54, beats: 4, lead: 'flute',
    chords: [
      chords('G2: B3 D4 F#4 A4', 'E2: G3 B3 D4 F#4', 'A1: G3 B3 C4 E4', 'D2: F#3 C4 E4'),
      chords('C2: E3 G3 B3', 'C2: Eb3 G3 A3', 'B1: A3 D4 F#4', 'D2: G3 C4 E4'),
    ],
    melody: [
      melody('D5 - B4 D5 - E5 D5 -', 'B4 - G4 B4 - D5 - .', 'C5 - E5 C5 - B4 A4 -', 'D5 - - F#5 E5 - - .'),
      melody('E5 - G5 E5 - D5 B4 -', 'C5 - Eb5 C5 - A4 G4 -', 'F#5 - D5 B4 - A4 B4 -', 'C5 - A4 - D5 - - .'),
    ],
    drums: { kick: 'x.....x.x.....x.', snare: '...o..o...o.o...', hat: 'xoooxoooxoooxooo', hatType: 'hat' },
  },
  {
    name: 'Снег на парковке',
    bpm: 64, swing: 0.6, beats: 4, lead: 'celesta',
    chords: [
      chords('G2: F3 A3 Bb3 D4', 'Eb2: G3 Bb3 D4', 'Bb1: F3 C4 D4', 'F2: A3 C4 D4'),
      chords('C2: Eb3 G3 Bb3 D4', 'F2: Eb3 A3 D4', 'Bb1: F3 Bb3 D4', 'D2: F#3 A3 C4'),
    ],
    melody: [
      melody('D5 - - Bb4 A4 - Bb4 -', 'G4 - - - . . Bb4 C5', 'D5 - F5 - C5 - Bb4 -', 'A4 - - - . . . .'),
      melody('G5 - Eb5 - D5 - C5 -', 'A4 - C5 - D5 - - .', 'F5 - D5 - Bb4 - A4 -', 'F#4 - A4 - C5 - . .'),
    ],
    drums: { kick: 'x.........o.....', snare: '............o...', hat: 'o...o...o...x...', hatType: 'bell' },
  },
]);
