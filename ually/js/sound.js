// Звук: музыка, голоса, шаги и тишина. Файлов нет, всё собирается из генераторов.
// Музыка и голоса — только в наушниках, без них слышно место: холодильник, часы, капли. Чем больше в месте сделано, тем полнее мелодия.
const hz = (n) => 440 * 2 ** ((n - 69) / 12);   // номер ноты → частота; 60 — до первой октавы
/**
 * Треки. У каждого места свои три, играют по очереди; названия — в texts.js, раздел songs.
 * len — секунд на такт, form — порядок частей, parts — части, в каждой такты по порядку:
 *   chords — аккорды, bass — нижняя нота, lead — мелодия ([доля такта, нота]), high — дальний голос.
 * pad — громкость тянущихся аккордов, cut — насколько они глухие; roll — перебор: какие ноты аккорда по очереди (−1 — бас, null — пауза).
 * voice и comp — чем играют мелодию и перебор: pluck — мягкий щипок, felt — пианино под войлоком, box — музыкальная шкатулка, reed — тихий орган.
 * Слои: аккорды и перебор звучат сразу, lead — после первого дела, бас крепнет после второго, high — после третьего.
 */
export const SONGS = {
  // комната
  six: {   // ре мажор, долгие аккорды и редкая мелодия
    len: 8.4, pad: 1, cut: 760, voice: 'pluck', form: [0, 1, 0], parts: [
      { chords: [[50, 57, 61, 64, 66], [47, 54, 57, 62, 64], [43, 55, 59, 62, 66], [45, 52, 57, 59, 64]], bass: [38, 35, 31, 33], high: [81, 78, 83, 76], lead: [[[0.04, 78], [0.3, 76], [0.55, 73]], [[0.1, 74], [0.5, 69]], [[0.04, 71], [0.28, 74], [0.52, 78], [0.78, 76]], [[0.12, 73], [0.56, 71]]] },
      { chords: [[52, 59, 62, 66, 67], [54, 57, 61, 64, 69], [43, 55, 59, 62, 69], [45, 52, 57, 62, 64]], bass: [40, 42, 31, 33], high: [79, 81, 78, 74], lead: [[[0.06, 71], [0.4, 74]], [[0.06, 73], [0.5, 69]], [[0.04, 74], [0.3, 76], [0.6, 78]], [[0.1, 76], [0.6, 74]]] }],
  },
  kettle: {   // фа мажор, медленный вальс на глухом пианино
    len: 2.7, pad: 0.3, cut: 520, voice: 'felt', comp: 'felt', roll: [-1, null, 2, 3, 1, 3], form: [0, 1, 0, 1, 0], parts: [
      { chords: [[53, 57, 60, 64], [52, 57, 60, 67], [53, 57, 62, 64], [53, 58, 62, 65], [55, 58, 62, 65], [55, 58, 60, 65], [53, 57, 60, 64], [52, 55, 60, 64]], bass: [41, 45, 38, 34, 43, 36, 41, 40], high: [84, 79, 81, 77, 82, 79, 81, 76], lead: [[[0, 72], [0.67, 69]], [[0, 76]], [[0, 74], [0.33, 72], [0.67, 69]], [[0, 70], [0.67, 74]], [[0, 74], [0.67, 70]], [[0, 67], [0.33, 69], [0.67, 72]], [[0, 69]], [[0.33, 67], [0.67, 64]]] },
      { chords: [[53, 58, 62, 69], [55, 60, 64, 67], [52, 57, 60, 67], [53, 57, 62, 65], [55, 58, 62, 69], [55, 58, 60, 64], [53, 58, 60, 65], [53, 57, 60, 65]], bass: [34, 36, 45, 38, 43, 36, 41, 41], high: [81, 79, 76, 77, 81, 79, 77, 77], lead: [[[0, 77], [0.67, 74]], [[0, 76], [0.67, 72]], [[0, 72], [0.33, 76], [0.67, 72]], [[0, 74]], [[0, 70], [0.33, 74], [0.67, 77]], [[0, 76], [0.67, 67]], [[0, 70]], [[0, 69]]] }],
  },
  ficus: {   // ля-бемоль мажор, шкатулка с длинным эхом
    len: 6.6, pad: 0.75, cut: 480, voice: 'box', comp: 'box', roll: [4, null, null, 2, null, 3, null, null], form: [0, 1, 0, 1], parts: [
      { chords: [[44, 51, 55, 60, 62], [43, 51, 58, 63, 67], [41, 53, 56, 60, 67], [49, 53, 56, 60, 63]], bass: [32, 31, 29, 37], high: [75, 79, 80, 77], lead: [[[0.02, 84], [0.2, 79], [0.42, 80]], [[0.1, 82], [0.55, 75]], [[0.02, 80], [0.18, 84], [0.36, 87], [0.7, 84]], [[0.12, 77], [0.5, 79]]] },
      { chords: [[46, 53, 56, 61, 63], [44, 51, 58, 60, 65], [49, 56, 60, 63, 68], [51, 55, 58, 61, 65]], bass: [34, 32, 37, 39], high: [77, 75, 80, 73], lead: [[[0.02, 85], [0.35, 82]], [[0.02, 84], [0.24, 80], [0.6, 75]], [[0.1, 77], [0.3, 80], [0.55, 84]], [[0.05, 82], [0.5, 79]]] }],
  },
  // подъезд
  echo: {   // ми минор, перебор с эхом
    len: 4.8, pad: 1, cut: 620, voice: 'pluck', comp: 'pluck', roll: [1, 3, 2, 4, 3, 2, 4, 1], form: [0, 0, 1, 0, 1], parts: [
      { chords: [[52, 59, 62, 66, 67], [48, 55, 59, 64, 67], [45, 57, 60, 64, 71], [47, 54, 57, 62, 66]], bass: [40, 36, 33, 35], high: [83, 79, 76, 78], lead: [[[0, 79], [0.5, 78]], [[0.25, 76]], [[0, 72], [0.5, 74], [0.75, 76]], [[0.25, 78], [0.75, 74]]] },
      { chords: [[45, 57, 60, 64, 71], [54, 57, 62, 66, 69], [43, 55, 59, 62, 66], [47, 54, 57, 64, 69]], bass: [33, 42, 31, 35], high: [84, 81, 83, 81], lead: [[[0, 76], [0.5, 72]], [[0.25, 74], [0.75, 78]], [[0, 79], [0.5, 83]], [[0.25, 81], [0.5, 78]]] }],
  },
  frog: {   // соль мажор, лёгкий шаг вприпрыжку
    len: 2.5, pad: 0.25, cut: 560, voice: 'box', comp: 'pluck', roll: [-1, null, 2, 0, null, 3], form: [0, 1, 0, 1, 0], parts: [
      { chords: [[55, 59, 62, 64], [52, 59, 62, 67], [55, 60, 64, 67], [57, 60, 62, 66], [55, 59, 62, 67], [54, 59, 62, 69], [55, 60, 64, 71], [57, 60, 64, 67]], bass: [43, 40, 36, 38, 43, 35, 36, 38], high: [83, 79, 84, 81, 86, 81, 83, 81], lead: [[[0, 74], [0.5, 71]], [[0.17, 67], [0.5, 71]], [[0, 72], [0.33, 76], [0.67, 79]], [[0, 78], [0.5, 74]], [[0, 74], [0.5, 79]], [[0.17, 78], [0.5, 74]], [[0, 76], [0.33, 74], [0.67, 72]], [[0, 69]]] },
      { chords: [[55, 57, 60, 64], [54, 57, 60, 62], [54, 57, 59, 62], [55, 59, 62, 64], [55, 57, 60, 67], [54, 57, 60, 66], [55, 59, 62, 69], [55, 59, 62, 67]], bass: [33, 38, 35, 40, 33, 38, 43, 43], high: [81, 78, 78, 79, 84, 81, 83, 83], lead: [[[0, 72], [0.5, 76]], [[0, 74], [0.67, 69]], [[0.17, 71], [0.5, 74]], [[0, 67]], [[0, 72], [0.33, 71], [0.67, 72]], [[0, 78], [0.5, 76]], [[0, 74], [0.5, 71]], [[0, 67]]] }],
  },
  bulb: {   // до-диез минор, тихий орган, мелодия внизу
    len: 6, pad: 0.35, cut: 420, voice: 'felt', comp: 'reed', roll: [0, null, 3, null, 2, null], form: [0, 1, 0], parts: [
      { chords: [[49, 56, 59, 63, 64], [47, 54, 59, 63, 68], [45, 52, 56, 61, 64], [42, 54, 57, 61, 68]], bass: [37, 35, 33, 30], high: [80, 78, 76, 81], lead: [[[0.1, 68], [0.45, 66], [0.7, 64]], [[0.1, 66], [0.6, 63]], [[0.1, 64], [0.35, 68], [0.7, 71]], [[0.1, 69], [0.55, 68]]] },
      { chords: [[52, 59, 63, 66, 71], [44, 51, 56, 59, 66], [45, 57, 61, 64, 68], [44, 51, 56, 61, 66]], bass: [40, 32, 33, 32], high: [83, 78, 80, 78], lead: [[[0.05, 71], [0.4, 75]], [[0.05, 73], [0.55, 71]], [[0.05, 69], [0.3, 71], [0.6, 73]], [[0.1, 68], [0.6, 66]]] }],
  },
  // кафе
  usual: {   // си-бемоль мажор, неспешное пианино, как в пустом зале до открытия
    len: 3.6, pad: 0.3, cut: 560, voice: 'felt', comp: 'pluck', roll: [-1, 1, 2, 3, null, 2, 3, null], form: [0, 0, 1, 0], parts: [
      { chords: [[53, 57, 60, 62], [53, 58, 62, 65], [51, 55, 58, 62], [51, 55, 58, 60], [50, 53, 57, 60], [53, 57, 59, 64], [51, 55, 58, 62], [51, 55, 57, 62]], bass: [34, 31, 36, 41, 38, 43, 36, 41], high: [81, 82, 79, 84, 81, 83, 82, 79], lead: [[[0, 74], [0.375, 77], [0.5, 74]], [[0, 70], [0.5, 69]], [[0, 67], [0.25, 70], [0.5, 74]], [[0, 72]], [[0, 77], [0.375, 76], [0.5, 72]], [[0, 71], [0.5, 74]], [[0, 75], [0.25, 74], [0.5, 70]], [[0.125, 69], [0.5, 67]]] },
      { chords: [[55, 58, 62, 65], [54, 58, 60, 65], [53, 57, 60, 65], [52, 55, 58, 64], [51, 55, 58, 62], [51, 55, 57, 62], [53, 57, 60, 62], [51, 55, 58, 60]], bass: [39, 39, 38, 37, 36, 41, 34, 41], high: [82, 82, 81, 79, 79, 81, 81, 84], lead: [[[0, 79], [0.5, 77]], [[0, 78], [0.5, 75]], [[0, 77], [0.5, 72]], [[0, 76], [0.25, 73], [0.5, 70]], [[0, 75], [0.5, 79]], [[0, 74], [0.5, 69]], [[0, 70]], [[0.5, 72]]] }],
  },
  cinnamon: {   // ля мажор, шкатулка над тёплыми аккордами
    len: 5.4, pad: 0.7, cut: 600, voice: 'box', comp: 'felt', roll: [0, 2, null, 3, 1, null, 4, null], form: [0, 1, 0, 1], parts: [
      { chords: [[52, 57, 59, 61, 68], [52, 57, 61, 64, 68], [54, 57, 61, 64, 66], [54, 57, 59, 62, 66]], bass: [33, 30, 38, 40], high: [83, 81, 85, 83], lead: [[[0, 76], [0.25, 80], [0.5, 73]], [[0, 78], [0.5, 76]], [[0, 73], [0.25, 76], [0.5, 81]], [[0, 78], [0.5, 71]]] },
      { chords: [[52, 56, 59, 61, 66], [50, 57, 61, 64, 66], [50, 54, 57, 61, 66], [52, 57, 59, 62, 64]], bass: [37, 38, 35, 40], high: [80, 81, 86, 83], lead: [[[0, 80], [0.375, 78], [0.5, 76]], [[0, 78], [0.5, 69]], [[0, 74], [0.25, 76], [0.5, 78]], [[0, 76], [0.5, 71]]] }],
  },
  neon: {   // до минор, поёт тихий орган, под ним мерцает шкатулка
    len: 4.2, pad: 0.45, cut: 520, voice: 'reed', comp: 'box', roll: [0, 2, null, 3, 1, null, 2, null], form: [0, 1, 0], parts: [
      { chords: [[51, 55, 60, 63], [50, 53, 58, 62], [51, 55, 58, 62], [50, 55, 58, 63], [51, 55, 60, 63], [50, 53, 58, 62], [51, 56, 60, 67], [51, 56, 58, 60]], bass: [32, 31, 36, 39, 32, 31, 29, 34], high: [79, 82, 79, 82, 84, 82, 80, 82], lead: [[[0, 75], [0.5, 74]], [[0, 70]], [[0, 67], [0.5, 70]], [[0, 74]], [[0, 72], [0.5, 75]], [[0, 74], [0.5, 70]], [[0, 68], [0.5, 72]], [[0, 70]]] },
      { chords: [[51, 55, 58, 62], [51, 55, 60, 63], [51, 55, 60, 67], [50, 55, 58, 62], [51, 56, 60, 67], [50, 53, 58, 65], [51, 55, 60, 63], [51, 56, 58, 60]], bass: [36, 34, 32, 39, 29, 31, 32, 34], high: [84, 82, 84, 82, 84, 82, 79, 82], lead: [[[0, 79], [0.5, 75]], [[0, 74]], [[0, 72], [0.5, 75]], [[0, 79]], [[0, 80], [0.5, 79]], [[0, 77], [0.5, 74]], [[0, 75]], [[0, 77], [0.5, 74]]] }],
  },
};
/** Какие треки играют в каком месте. */
export const TRACKS = { room: ['six', 'kettle', 'ficus'], stairs: ['echo', 'frog', 'bulb'], cafe: ['usual', 'cinnamon', 'neon'] };
const bars = (S) => S.form.reduce((n, p) => n + S.parts[p].chords.length, 0);
/** Такт с номером i: из какой он части и какой там по счёту. */
export function barOf(S, i) { for (const p of S.form) { const n = S.parts[p].chords.length; if (i < n) return [S.parts[p], i]; i -= n; } return [S.parts[S.form[0]], 0]; }
export const lengthOf = (S) => bars(S) * S.len;
const PITCH = { mom: 208, lady: 184, tim: 320, timmom: 224, old: 104, rita: 248, post: 132 };   // высота голосов

export function createSound(set) {
  let C = null, out, music, tone, wet, world, hush, noise, wow; let list = [], spot = null, bus = null, next = 0, alive = 0, on = false; const spots = {}; let ambience = '', tickAt = 0, timer = 0;
  const now = () => C.currentTime, to = (p, v, t = 0.4) => p.setTargetAtTime(v, now(), t / 3), gain = (v, dest) => { const g = C.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; };
  function filter(type, f, q, dest) { const b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dest); return b; }
  /** Эхо комнаты: затухающий глухой шум. */
  function hall(sec) { const n = Math.floor(sec * C.sampleRate), b = C.createBuffer(2, n, C.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += ((Math.random() * 2 - 1) - y) * (0.34 - 0.26 * t); d[i] = y * (1 - t) ** 2.6 * Math.min(1, i / 900); } } return b; }
  /** ctx можно дать свой: так звук проверяется без колонок. */
  function start(ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (C) { if (C.state === 'suspended') C.resume().catch(() => {}); return; } if (!ctx && !AC) return; C = ctx || new AC();
    const limit = C.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 8; limit.connect(C.destination); out = gain(0.9, limit);
    music = gain(0, out); tone = filter('lowpass', 1500, 0.3, music); wet = C.createConvolver(); wet.buffer = hall(4.2); wet.connect(gain(2.2, tone));
    world = gain(set.sfx, out); hush = gain(0, world); const s = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = s.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = s;
    wow = gain(5); const o = C.createOscillator(); o.frequency.value = 0.27; o.connect(wow); o.start();   // звук чуть плывёт
    if (!ctx) timer = setInterval(tick, 200); mood(); if (!ctx && C.state === 'suspended') C.resume().catch(() => {});
  }
  /** У каждого трека своя шина: когда включается другой, прежний уходит, а не тянется поверх. */
  function fresh() { const old = bus; if (old) for (const g of [old.dry, old.send]) { to(g.gain, 0, 0.5); setTimeout(() => g.disconnect(), 4000); } bus = { dry: gain(1, tone), send: gain(1, wet) }; }
  /** Одна нота: a — нарастание, hold — сколько звучит, r — затухание. */
  function note(f, at, { type = 'sine', vol = 0.1, a = 0.02, hold = 0, r = 1, cut = 0, dest = null, send = 0.5, pan = 0, bend = 0 }) {
    const o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (bend) o.frequency.exponentialRampToValueAtTime(f * bend, at + a + hold + r); wow.connect(o.detune);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + a); g.gain.setValueAtTime(vol, at + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, at + a + hold + r); let last = g; o.connect(cut ? filter('lowpass', cut, 0.4, g) : g);
    if (pan && C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = pan; g.connect(p); last = p; } last.connect(dest || bus.dry); if (send) last.connect(gain(send, bus.send)); o.start(at); o.stop(at + a + hold + r + 0.1);
  }
  function hiss(at, dur, { vol = 0.2, type = 'bandpass', f = 1000, to: f2 = 0, q = 1, a = 0.01, dest = world }) {
    const s = C.createBufferSource(), g = C.createGain(), b = filter(type, f, q, g); s.buffer = noise; s.loop = true; if (f2) b.frequency.exponentialRampToValueAtTime(f2, at + dur); b.frequency.setValueAtTime(f, at); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(b); g.connect(dest); s.start(at, Math.random() * 1.5); s.stop(at + dur + 0.05);
  }
  /** Инструменты: at — когда, n — нота, v — сила. */
  const PLAY = {
    pluck(at, n, v, pan) { note(hz(n), at, { type: 'triangle', vol: v, a: 0.03, r: 1.9, cut: 1250, pan, send: 0.85 }); },
    /** Пианино под войлоком: мягкий молоточек, верх гаснет раньше низа. */
    felt(at, n, v, pan) { note(hz(n), at, { type: 'triangle', vol: v * 0.95, a: 0.012, r: 2.4, cut: 900, pan, send: 0.55 }); note(hz(n + 12), at, { vol: v * 0.2, a: 0.01, r: 0.9, pan, send: 0.3 }); note(hz(n) * 3.01, at, { vol: v * 0.05, a: 0.006, r: 0.3, pan, send: 0.2 }); },
    box(at, n, v, pan) { note(hz(n), at, { vol: v * 0.8, a: 0.004, r: 2.2, pan, send: 1 }); note(hz(n) * 2.76, at, { vol: v * 0.09, a: 0.003, r: 0.35, pan, send: 0.6 }); },
    reed(at, n, v, pan) { for (const [k, q] of [[1, 0.8], [2, 0.3], [3, 0.12]]) note(hz(n) * k, at, { vol: v * q, a: 0.35, hold: 0.7, r: 1.4, pan, send: 0.7 }); },
  };
  function playBar(S, i, at) {
    const [P, k] = barOf(S, i), L = S.len, chord = P.chords[k], hold = Math.max(L, 2.5);
    chord.forEach((n, j) => { for (const side of [-1, 1]) note(hz(n) * (1 + side * 0.003), at, { type: 'sawtooth', vol: S.pad * (j ? 0.05 / (1 + j * 0.1) : 0.022), a: hold * 0.32, hold: L * 0.42, r: hold * 0.55, cut: S.cut, pan: side * (0.7 + j * 0.07), send: 0.9 }); });
    for (const [up, v] of [[0, 0.05], [12, 0.06]]) note(hz(P.bass[k] + up), at, { vol: alive > 1 ? v * 1.8 : v, a: Math.min(0.5, L * 0.08), hold: L * 0.45, r: L * 0.55, send: 0.1 });   // нижняя нота и она же октавой выше: на телефоне слышно только верхнюю
    (S.roll || []).forEach((r, j) => { if (r === null) return; const n = r < 0 ? P.bass[k] + 12 : chord[r % chord.length] + (S.comp === 'reed' || S.comp === 'felt' ? 0 : 12); PLAY[S.comp](at + j * L / S.roll.length, n, (S.comp === 'box' ? 0.035 : 0.05) * (j ? 1 : 1.25), j & 1 ? 0.7 : -0.7); });
    if (alive > 0) for (const [u, n] of P.lead[k]) { const t = at + u * L; PLAY[S.voice](t, n, 0.085, 0.12); if (S.voice === 'pluck') note(hz(n - 12), t, { vol: 0.05, a: 0.07, r: 2, pan: -0.1, send: 0.6 }); }
    if (alive > 2) note(hz(P.high[k]), at + L * 0.12, { vol: 0.024, a: L * 0.3, r: L * 0.6, pan: 0.5, send: 1 });
  }
  function drip(at) { const f = 900 + Math.random() * 700; note(f, at, { vol: 0.05, a: 0.003, r: 0.12, bend: 1.6, dest: hush, send: 0 }); note(f * 0.8, at + 0.21, { vol: 0.014, a: 0.003, r: 0.2, bend: 1.5, dest: hush, send: 0 }); }
  function tick() {
    if (!C || C.state !== 'running') return; const t = now();
    if (spot && on) {
      if (!bus || next < t) { next = t + 0.15; fresh(); if (!spot.bar) told?.(list[spot.i]); }
      while (next < t + 1.2) { const S = SONGS[list[spot.i]]; playBar(S, spot.bar++, next); next += S.len; if (spot.bar >= bars(S)) { spot.bar = 0; spot.i = (spot.i + 1) % list.length; next += 3.5; soon = next; } }   // трек доиграл — пауза и следующий
      if (soon && t >= soon) { soon = 0; told?.(list[spot.i]); }
    }
    const A = AIR[ambience]; if (A && tickAt < t) { tickAt = t + A.every(); A.sound(t + 0.02); }
  }
  /** Как звучит само место, пока наушники не надеты: hum — ровный гул, [частота, громкость]; sound — что слышно время от времени. */
  const AIR = {
    room: { hum: [[50, 0.05], [100, 0.028], [150, 0.007]], every: () => 1, sound: (t) => hiss(t, 0.025, { vol: 0.09, f: 3100, q: 5, dest: hush }) },   // холодильник и часы
    stairs: { hum: [[62, 0.035], [93, 0.016]], every: () => 1.6 + Math.random() * 4, sound: drip },
    cafe: { hum: [[50, 0.03], [120, 0.022], [240, 0.006]], every: () => 5 + Math.random() * 6, sound: (t) => { hiss(t, 1.5, { vol: 0.05, f: 3600, to: 2400, q: 0.7, a: 0.35, dest: hush }); for (let i = 0; i < 5; i++) note(150 + Math.random() * 70, t + 1.6 + i * 0.12, { vol: 0.03, a: 0.004, r: 0.09, bend: 1.4, dest: hush, send: 0 }); } },   // кофемашина
  };
  let hum = [], told = null, soon = 0;
  function mood() {
    if (!C) return; to(music.gain, on ? set.music : 0, on ? 1.2 : 0.25); to(hush.gain, on ? 0.05 : 0.9, 0.5); to(world.gain, set.sfx, 0.2);
    if (hum.name === ambience) return; for (const o of hum) o.stop(now() + 0.3); hum = []; hum.name = ambience; if (!ambience) return;
    for (const [f, v] of AIR[ambience].hum) { const o = C.createOscillator(); o.frequency.value = f; o.connect(gain(v, hush)); o.start(); hum.push(o); }
  }
  const FX = {
    step(t, n = 0) { note(n & 1 ? 118 : 104, t, { vol: 0.13, a: 0.004, r: 0.07, bend: 0.6, dest: world, send: 0 }); hiss(t, 0.05, { vol: 0.035, f: 700, q: 0.7 }); },
    blinds(t) { for (let i = 0; i < 11; i++) hiss(t + i * 0.045, 0.04, { vol: 0.12, f: 1500 + i * 130, q: 2 }); hiss(t + 0.5, 0.09, { vol: 0.2, f: 900, q: 1 }); },
    water(t) { hiss(t, 1.5, { vol: 0.1, f: 1300, to: 2100, q: 1.4, a: 0.2 }); for (let i = 0; i < 16; i++) note(500 + Math.random() * 900, t + 0.1 + i * 0.08, { vol: 0.02, a: 0.004, r: 0.07, bend: 1.5, dest: world, send: 0 }); },
    take(t) { hiss(t, 0.07, { vol: 0.12, f: 1700, q: 1 }); note(300, t + 0.02, { vol: 0.09, a: 0.004, r: 0.09, bend: 0.8, dest: world, send: 0 }); },
    key(t) { [2300, 3100, 2700, 3600].forEach((f, i) => note(f, t + i * 0.07, { vol: 0.03, a: 0.002, r: 0.22, dest: world, send: 0 })); hiss(t, 0.05, { vol: 0.1, f: 2600, q: 3 }); },
    rustle(t) { hiss(t, 0.3, { vol: 0.11, f: 2400, to: 1300, q: 0.8, a: 0.05 }); hiss(t + 0.24, 0.12, { vol: 0.08, f: 1500, q: 1 }); },
    lamp(t) { note(520, t, { vol: 0.16, a: 0.002, r: 0.08, bend: 0.7, dest: world, send: 0 }); hiss(t, 0.05, { vol: 0.16, f: 2200, q: 2 }); note(100, t + 0.25, { type: 'sawtooth', vol: 0.03, a: 0.02, hold: 0.3, r: 0.5, cut: 700, dest: world, send: 0 }); },
    door(t) { note(190, t, { vol: 0.14, a: 0.003, r: 0.08, bend: 0.7, dest: world, send: 0 }); hiss(t, 0.5, { vol: 0.05, f: 420, to: 700, q: 2, a: 0.2 }); note(82, t + 0.62, { vol: 0.32, a: 0.004, r: 0.22, bend: 0.6, dest: world, send: 0 }); hiss(t + 0.62, 0.1, { vol: 0.12, f: 380, q: 0.8 }); },
    lock(t) { for (const d of [0, 0.11]) { note(360, t + d, { vol: 0.16, a: 0.002, r: 0.05, bend: 0.6, dest: world, send: 0 }); hiss(t + d, 0.04, { vol: 0.16, f: 2000, q: 2 }); } },
    beep(t, n = 0) { note(620 + n * 38, t, { type: 'triangle', vol: 0.07, a: 0.004, hold: 0.06, r: 0.05, dest: world, send: 0 }); },
    nope(t) { for (const d of [0, 0.16]) note(170, t + d, { type: 'triangle', vol: 0.12, a: 0.006, hold: 0.06, r: 0.06, dest: world, send: 0 }); },
    phones(t) { note(150, t, { vol: 0.2, a: 0.004, r: 0.12, bend: 0.6, dest: world, send: 0 }); hiss(t, 0.18, { vol: 0.08, f: 800, to: 300, q: 0.7 }); },
    plug(t) { note(240, t, { vol: 0.18, a: 0.002, r: 0.06, bend: 0.6, dest: world, send: 0 }); hiss(t, 0.05, { vol: 0.18, f: 2600, q: 2 }); for (const d of [0.22, 0.34, 0.6]) { hiss(t + d, 0.04, { vol: 0.07, f: 3400, q: 3 }); note(100, t + d, { type: 'sawtooth', vol: 0.03, a: 0.01, hold: d === 0.6 ? 0.7 : 0.04, r: d === 0.6 ? 0.6 : 0.04, cut: 800, dest: world, send: 0 }); } },   // вывеска мигнула и загорелась
    chair(t) { hiss(t, 0.12, { vol: 0.07, f: 900, to: 600, q: 1.5, a: 0.04 }); for (const [d, f] of [[0.16, 230], [0.24, 190]]) { note(f, t + d, { type: 'triangle', vol: 0.2, a: 0.002, r: 0.08, bend: 0.7, dest: world, send: 0 }); hiss(t + d, 0.03, { vol: 0.1, f: 1300, q: 1.5 }); } },
    cup(t) { for (const [d, f, v] of [[0, 1900, 0.06], [0, 3070, 0.025], [0.07, 2050, 0.03]]) note(f, t + d, { vol: v, a: 0.002, r: 0.3, dest: world, send: 0 }); hiss(t, 0.03, { vol: 0.07, f: 2400, q: 2 }); },
    drink(t) { for (let i = 0; i < 3; i++) { hiss(t + i * 0.42, 0.2, { vol: 0.05, f: 1100, to: 1900, q: 2, a: 0.08 }); note(170, t + i * 0.42 + 0.24, { vol: 0.09, a: 0.01, r: 0.1, bend: 1.5, dest: world, send: 0 }); } FX.cup(t + 1.35); },
    steps(t) { for (let i = 0; i < 6; i++) FX.step(t + i * 0.17, i); },
    song(t) { [76, 81, 85].forEach((n, i) => { note(hz(n), t + i * 0.13, { vol: 0.06, a: 0.004, r: 0.7, dest: world, send: 0 }); note(hz(n) * 2.76, t + i * 0.13, { vol: 0.01, a: 0.003, r: 0.2, dest: world, send: 0 }); }); },   // открылась песня
    ui(t) { hiss(t, 0.03, { vol: 0.06, f: 2100, q: 3 }); },
    draw(t) { for (let i = 0; i < 16; i++) hiss(t + i * 0.14 + Math.random() * 0.05, 0.1, { vol: 0.02 + Math.random() * 0.02, f: 2300 + Math.random() * 1500, q: 1.2, a: 0.03 }); },
  };
  /** Голос за стеной: слогов столько, сколько букв, а слов не разобрать. */
  function murmur(who, text, pan = 0) {
    if (!C || C.state !== 'running' || !on) return; const base = PITCH[who]; if (!base) return; const n = Math.max(2, Math.round(text.length / 3.1)), step = 0.15, t0 = now() + 0.05, o = C.createOscillator(), g = gain(0), end = filter('lowpass', 1300, 0.5, g); let last = g;
    if (C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); last = p; } const vol = gain(set.sfx, out); last.connect(vol); last.connect(gain(0.35 * set.sfx, wet)); o.type = 'sawtooth';
    const F = [filter('bandpass', 600, 5, end), filter('bandpass', 1300, 7, end)]; for (const f of F) o.connect(f); const ask = text.trim().endsWith('?');
    for (let i = 0; i < n; i++) { const t = t0 + i * step, u = i / n, v = [[700, 1150], [450, 1700], [340, 850], [520, 1450]][Math.floor(Math.random() * 4)]; o.frequency.setTargetAtTime(base * (1.12 - 0.2 * u + (ask && u > 0.7 ? 0.35 : 0) + (Math.random() - 0.5) * 0.16), t, 0.03); F.forEach((f, j) => f.frequency.setTargetAtTime(v[j], t, 0.025)); const gap = Math.random() < 0.16; g.gain.setTargetAtTime(gap ? 0.02 : 0.3 + Math.random() * 0.14, t, 0.02); g.gain.setTargetAtTime(0.05, t + step * 0.62, 0.025); }
    g.gain.setTargetAtTime(0, t0 + n * step, 0.05); o.start(t0); o.stop(t0 + n * step + 0.4); quiet = () => { try { g.gain.cancelScheduledValues(now()); g.gain.setTargetAtTime(0, now(), 0.03); } catch { /* уже стих */ } };
  }
  let quiet = () => {};
  /** Для записи в файл, шаг первый: один такт всеми голосами, без эха. Четыре дорожки: две чистых и две, которые потом уйдут в эхо. */
  function tapeBar(ctx, S, i) {
    C = ctx; alive = 3; wow = gain(5); const o = C.createOscillator(), join = C.createChannelMerger(4); o.frequency.value = 0.27; o.connect(wow); o.start(); join.connect(C.destination);
    const track = (at) => { const g = gain(1), cut = C.createChannelSplitter(2); g.channelCount = 2; g.channelCountMode = 'explicit'; g.connect(cut); cut.connect(join, 0, at); cut.connect(join, 1, at + 1); return g; }; bus = { dry: track(0), send: track(2) }; playBar(S, i, 0);
  }
  /** Шаг второй: склеенные ленты проходят через то же эхо и ту же обработку, что и в игре. */
  function tapeMix(ctx, [a, b, c, d]) {
    on = true; start(ctx); music.gain.cancelScheduledValues(0); music.gain.setValueAtTime(1, 0);
    for (const [pair, dest] of [[[a, b], tone], [[c, d], wet]]) { const B = C.createBuffer(2, a.length, C.sampleRate), s = C.createBufferSource(); pair.forEach((l, i) => B.getChannelData(i).set(l)); s.buffer = B; s.connect(dest); s.start(); }
  }
  return {
    tapeBar, tapeMix, start, murmur, tick, get ready() { return C?.state === 'running'; }, hushVoice: () => quiet(),
    play(name, n) { if (C && C.state === 'running') FX[name](now() + 0.01, n); },
    /** Где мы: имя места или '' — тишина. */
    place(name) { list = TRACKS[name] || []; spot = list.length ? (spots[name] ||= { i: 0, bar: 0 }) : null; ambience = name; next = 0; soon = 0; mood(); },
    /** Какой трек сейчас; turn — включить соседний; onTrack — сказать, когда начался новый. */
    get track() { return spot && list[spot.i]; }, turn(d) { if (!spot) return; spot.i = (spot.i + d + list.length) % list.length; spot.bar = 0; next = 0; soon = 0; }, onTrack(f) { told = f; },
    phones(v) { on = v; if (v) { next = 0; soon = 0; } else quiet(); mood(); },   // музыка продолжается с того же такта, а не с начала
    alive(n) { alive = n; }, volume: () => mood(),
    sleep(v) { if (!C) return; if (v) C.suspend?.().catch(() => {}); else C.resume?.().catch(() => {}); },
  };
}

/** Звук в файл WAV: ленты каналов → байты. Громкость подтягивается до полной, последняя секунда плавно уходит в тишину. */
export function wav(channels, rate) {
  const n = channels[0].length, ways = channels.length, peak = channels.reduce((m, c) => c.reduce((a, v) => Math.max(a, Math.abs(v)), m), 1e-4), k = 0.89 / peak * 32767, b = new ArrayBuffer(44 + n * ways * 2), d = new DataView(b), word = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); d.setUint32(4, 36 + n * ways * 2, true); word(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, ways, true); d.setUint32(24, rate, true); d.setUint32(28, rate * ways * 2, true); d.setUint16(32, ways * 2, true); d.setUint16(34, 16, true); word(36, 'data'); d.setUint32(40, n * ways * 2, true);
  for (let i = 0, at = 44; i < n; i++) { const fade = Math.min(1, (n - i) / rate); for (const c of channels) { d.setInt16(at, c[i] * k * fade, true); at += 2; } } return b;
}
const offline = (ways, sec) => { const A = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; for (const rate of [22050, 44100]) { try { return new A(ways, Math.ceil(sec * rate), rate); } catch { /* такую частоту браузер не умеет */ } } throw new Error('OfflineAudioContext'); };
/**
 * Собрать песню файлом. Выше 5 кГц в ней почти ничего нет, поэтому хватает 22 кГц: файл вдвое легче.
 * Все ноты сразу браузер считает почти минуту, поэтому пишем по такту: повторы берём готовыми, три такта считаются одновременно.
 */
export async function record(id) {
  const S = SONGS[id], n = bars(S), ring = Math.max(3.2, S.len * 0.35), done = new Map(), todo = []; for (let i = 0; i < n; i++) { const [P, k] = barOf(S, i), key = `${S.parts.indexOf(P)}.${k}`; if (!done.has(key)) { done.set(key, null); todo.push([key, i]); } }
  const work = async () => { for (let t; (t = todo.shift());) { const ctx = offline(4, S.len + ring); createSound({ music: 1, sfx: 0 }).tapeBar(ctx, S, t[1]); done.set(t[0], await ctx.startRendering()); } }; await Promise.all([work(), work(), work()]);
  const rate = done.values().next().value.sampleRate, long = Math.ceil((lengthOf(S) + 7) * rate), tape = [0, 1, 2, 3].map(() => new Float32Array(long));
  for (let i = 0; i < n; i++) { const [P, k] = barOf(S, i), B = done.get(`${S.parts.indexOf(P)}.${k}`), from = Math.round((0.1 + i * S.len) * rate); tape.forEach((line, w) => { const l = B.getChannelData(w), m = Math.min(l.length, long - from); for (let j = 0; j < m; j++) line[from + j] += l[j]; }); }
  const ctx = offline(2, long / rate); createSound({ music: 1, sfx: 0 }).tapeMix(ctx, tape); const B = await ctx.startRendering(); return new Blob([wav([B.getChannelData(0), B.getChannelData(1)], B.sampleRate)], { type: 'audio/wav' });
}
