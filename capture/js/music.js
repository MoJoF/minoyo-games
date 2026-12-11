// --- ФОНОВАЯ МУЗЫКА: синтез Web Audio, без файлов ---
// Пока играет только новогодняя тема — в мирах с `theme.festive` (DLC «Рождество»), когда идёт бой.
// Колокольчики (мелодия), бас «ум-па», аккорды на слабые доли и бубенцы саней на каждую восьмую.
// Часть A — припев «Jingle Bells» (Дж. Пирпонт, 1857, общественное достояние), часть B — своя.
// Ноты ставятся в очередь на 0.4 с вперёд из кадра игры (`updateMusic`), поэтому темп не зависит от FPS.
import { game } from "./state.js";
import { audioOut } from "./sound.js";

const BPM = 140;
const BEAT = 60 / BPM;
const LOOKAHEAD = 0.4;
const VOLUME = 0.55;

const NOTE_INDEX = { C: 0, "C#": 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, Ab: 8, A: 9, Bb: 10, B: 11 };

function frequency(name) {
  const [, note, octave] = name.match(/^([A-G][#b]?)(\d)$/);
  const midi = (Number(octave) + 1) * 12 + NOTE_INDEX[note];
  return 440 * 2 ** ((midi - 69) / 12);
}

// Мелодия: «нота:доли», «-:доли» — пауза.
const MELODY_A = `
  E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:0.5 | E5:4 |
  F5:1 F5:1 F5:1.5 F5:0.5 | F5:1 E5:1 E5:1 E5:0.5 E5:0.5 | E5:1 D5:1 D5:1 E5:1 | D5:2 G5:2 |
  E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:0.5 | E5:4 |
  F5:1 F5:1 F5:1.5 F5:0.5 | F5:1 E5:1 E5:1 E5:0.5 E5:0.5 | G5:1 G5:1 F5:1 D5:1 | C5:3 -:1`;
const MELODY_B = `
  A5:1 C6:1 E6:1 C6:1 | A5:1 C6:1 F6:1 C6:1 | G5:1 C6:1 E6:1 G6:1 | B5:1 D6:1 G6:1 F6:1 |
  E6:1 C6:1 A5:1 C6:1 | F6:1 E6:1 D6:1 C6:1 | B5:1 D6:1 G6:1 F6:1 | E6:2 G5:1 -:1`;

// Аккорды по тактам: [бас, аккорд].
const CHORDS = {
  C: ["C3", ["E4", "G4", "C5"]], F: ["F2", ["F4", "A4", "C5"]], G: ["G2", ["G4", "B4", "D5"]],
  D: ["D3", ["D4", "F#4", "C5"]], Am: ["A2", ["E4", "A4", "C5"]]
};
const HARMONY = "C C C C F C D G C C C C F C G C Am F C G Am F G C".split(" ");

function parseMelody(text) {
  const notes = [];
  let beat = 0;
  for (const token of text.replace(/\|/g, " ").trim().split(/\s+/)) {
    const [name, length] = token.split(":");
    if (name !== "-") notes.push({ beat, freq: frequency(name), length: Number(length) });
    beat += Number(length);
  }
  return { notes, beats: beat };
}

// Все события одного круга, отсортированы по долям.
const SONG = (() => {
  const events = [];
  const partA = parseMelody(MELODY_A);
  const partB = parseMelody(MELODY_B);
  for (const note of partA.notes) events.push({ beat: note.beat, type: "bell", freq: note.freq, length: note.length });
  for (const note of partB.notes) events.push({ beat: partA.beats + note.beat, type: "bell", freq: note.freq, length: note.length, soft: true });
  HARMONY.forEach((chord, bar) => {
    const [bass, triad] = CHORDS[chord];
    const fifth = frequency(bass) * 1.5;
    const start = bar * 4;
    events.push({ beat: start, type: "bass", freq: frequency(bass) });
    events.push({ beat: start + 2, type: "bass", freq: fifth });
    events.push({ beat: start + 1, type: "chord", freqs: triad.map(frequency) });
    events.push({ beat: start + 3, type: "chord", freqs: triad.map(frequency) });
    for (let eighth = 0; eighth < 8; eighth += 1) events.push({ beat: start + eighth / 2, type: "jingle", accent: eighth % 2 === 1 });
  });
  events.sort((a, b) => a.beat - b.beat);
  return { events, beats: HARMONY.length * 4 };
})();

const state = { playing: false, out: null, gain: null, loopStart: 0, index: 0 };

function voice(out, type, freq, time, volume, decay) {
  const { context } = out;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);
  osc.connect(gain);
  gain.connect(state.gain);
  osc.start(time);
  osc.stop(time + decay + 0.05);
}

function play(event, time) {
  const out = state.out;
  if (event.type === "bell") {
    // Колокольчик: основной тон + негармонический обертон, быстро гаснущий
    const decay = Math.min(1.4, 0.35 + event.length * BEAT * 0.9);
    const volume = event.soft ? 0.11 : 0.15;
    voice(out, "sine", event.freq, time, volume, decay);
    voice(out, "sine", event.freq * 2, time, volume * 0.35, decay * 0.6);
    voice(out, "sine", event.freq * 2.76, time, volume * 0.18, 0.25);
  } else if (event.type === "bass") {
    voice(out, "triangle", event.freq, time, 0.2, 0.42);
  } else if (event.type === "chord") {
    for (const freq of event.freqs) voice(out, "triangle", freq, time, 0.035, 0.22);
  } else if (event.type === "jingle") {
    // Бубенцы: короткий шум через высокий фильтр
    const { context, noiseBuffer } = out;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = context.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 6500;
    const gain = context.createGain();
    const volume = event.accent ? 0.07 : 0.04;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + (event.accent ? 0.12 : 0.07));
    source.connect(filter);
    filter.connect(gain);
    gain.connect(state.gain);
    source.start(time, Math.random() * 0.5);
    source.stop(time + 0.15);
  }
}

function start(out) {
  const { context, master } = out;
  state.out = out;
  state.gain = context.createGain();
  state.gain.gain.setValueAtTime(0.0001, context.currentTime);
  state.gain.gain.setTargetAtTime(VOLUME, context.currentTime, 0.4);
  state.gain.connect(master);
  state.loopStart = context.currentTime + 0.1;
  state.index = 0;
  state.playing = true;
}

function stop() {
  if (!state.playing) return;
  state.playing = false;
  const { context } = state.out;
  const gain = state.gain;
  gain.gain.setTargetAtTime(0.0001, context.currentTime, 0.25);
  setTimeout(() => gain.disconnect(), 1500);
  state.gain = null;
}

// Каждый кадр: включить, выключить или дописать ноты в очередь.
export function updateMusic() {
  const want = Boolean(game.map && game.map.theme && game.map.theme.festive) && game.phase === "running";
  if (!want) {
    stop();
    return;
  }
  const out = audioOut();
  if (!out || out.context.state !== "running") return;
  if (!state.playing) start(out);
  const now = out.context.currentTime;
  const loopLength = SONG.beats * BEAT;
  // Вкладка спала дольше круга — начинаем с ближайшей доли, без пачки старых нот
  if (now - state.loopStart > loopLength * 2) {
    state.loopStart = now + 0.05;
    state.index = 0;
  }
  for (;;) {
    const event = SONG.events[state.index];
    const time = state.loopStart + event.beat * BEAT;
    if (time > now + LOOKAHEAD) break;
    if (time >= now - 0.05) play(event, Math.max(time, now));
    state.index += 1;
    if (state.index >= SONG.events.length) {
      state.index = 0;
      state.loopStart += loopLength;
    }
  }
}
