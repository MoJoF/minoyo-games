// Звук: джаз, удары, шаги и голоса. Файлов нет, всё собирается из генераторов.
// Песни записаны коротко: аккорд на такт и мелодия по восьмым («.» — пауза, «-» — тянуть). Бас и щётки играют сами.
// Чем больше людей держит рояль, тем полнее звучит; чем сильнее его побили, тем хуже строит пианино.
const hz = (n) => 440 * 2 ** ((n - 69) / 12), STEP = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const noteOf = (s) => { const m = /^([a-g])([#b]?)(\d)$/.exec(s); return m ? 12 * (+m[3] + 1) + STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : null; };
const KIND = { maj7: [0, 4, 7, 11], 6: [0, 4, 7, 9], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], m6: [0, 3, 7, 9], dim: [0, 3, 6, 9], m: [0, 3, 7, 12], 9: [0, 4, 10, 14] };
const chordOf = (s) => { const m = /^([A-G])([#b]?)(.*)$/.exec(s), r = STEP[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); return { root: r, tones: KIND[m[3]] }; };
/** bpm — четвертей в минуту, swing — насколько ленивы слабые доли, eight — восьмых в такте, style: walk — шагающий бас, bossa, two — бас через раз. */
export const SONGS = {
  easy: { bpm: 126, swing: 0.62, eight: 8, style: 'walk', chords: 'F6 D7 Gm7 C7 F6 D7 Gm7 C7 Bb6 Bdim F6 D7 Gm7 C7 F6 C7', lead: 'c5 . a4 c5 . d5 c5 . | f#4 . a4 . c5 - a4 . | bb4 . d5 bb4 . g4 . a4 | bb4 - g4 . e4 . . . | c5 . a4 c5 . d5 f5 . | f#5 . e5 d5 . c5 a4 . | bb4 . a4 g4 . f4 . d4 | e4 - - . . . c5 c#5 | d5 . d5 . f5 . d5 . | d5 . b4 . g#4 . b4 . | c5 . a4 . f4 . a4 . | c5 - a4 . f#4 . . . | g4 . bb4 . d5 . f5 . | e5 . d5 . bb4 . g4 . | f4 - - . a4 . c5 . | f5 . . . e4 . g4 .' },
  boxes: { bpm: 112, swing: 0.64, eight: 8, style: 'two', chords: 'C6 A7 Dm7 G7 C6 A7 Dm7 G7 Fmaj7 Fm6 Em7 A7 Dm7 G7 C6 G7', lead: 'e4 . g4 . e4 g4 a4 . | g4 . e4 . c#4 . . . | f4 . a4 . f4 a4 b4 . | a4 . f4 . d4 . . . | e4 . g4 . e4 g4 c5 . | c#5 - - . a4 . g4 . | f4 . e4 . d4 . f4 . | b4 - - . . . . . | a4 . c5 . a4 c5 e5 . | d5 . c5 . ab4 . f4 . | g4 . b4 . g4 b4 d5 . | c#5 . a4 . e4 . g4 . | f4 . a4 . d5 . c5 . | b4 . g4 . a4 . b4 . | c5 - - . g4 . e4 . | c4 . . . . . . .' },
  petunias: { bpm: 138, swing: 0.5, eight: 6, style: 'waltz', chords: 'Gmaj7 Em7 Am7 D7 Gmaj7 Em7 Am7 D7 Cmaj7 Cm6 Bm7 E7 Am7 D7 G6 D7', lead: 'b4 - - d5 - . | g5 - - f#5 - . | e5 - - c5 - . | a4 - - - . . | b4 - - d5 - . | b5 - - a5 - . | g5 - - e5 - . | f#5 - - - . . | e5 - - g5 - . | eb5 - - c5 - . | d5 - - b4 - . | g#4 - - b4 - . | c5 - e5 - a5 - | f#5 - d5 - c5 - | b4 - - g4 - . | g4 - - - . .' },
  brick: { bpm: 118, swing: 0.5, eight: 8, style: 'bossa', chords: 'Am7 Am7 Dm7 Dm7 G7 G7 Cmaj7 Cmaj7 Fmaj7 Fmaj7 Bdim E7 Am7 Dm7 E7 Am6', lead: 'e5 - - . c5 . d5 . | e5 . c5 - - . . . | f5 - - . d5 . e5 . | f5 . d5 - - . . . | d5 - - . b4 . c5 . | d5 . f5 . e5 . d5 . | e5 - - . g4 . b4 . | b4 - - - - . . . | c5 - - . a4 . b4 . | c5 . e5 . d5 . c5 . | d5 - - . b4 . g#4 . | b4 . d5 . c5 . b4 . | c5 - . a4 . e4 a4 . | f4 . a4 . d5 - . . | b4 . g#4 . e4 . g#4 . | a4 - - - . . . .' },
  left: { bpm: 104, swing: 0.66, eight: 8, style: 'walk', chords: 'Em7 Em7 F7 Em7 Em7 Em7 F7 Em7 Am7 Am7 Em7 Em7 F7 B7 Em7 B7', lead: '. . e4 . g4 . a#4 b4 | . . . . b4 . g4 . | . . a4 c5 . eb5 . c5 | b4 - . . . . . . | . . e4 . g4 . a#4 b4 | . . d5 . b4 . g4 . | . . a4 . f4 . eb4 . | e4 - . . . . . . | . . a4 . c5 . d#5 e5 | . . . . e5 . c5 . | . . g4 . b4 . a#4 b4 | . . . . g4 . e4 . | f4 . a4 . c5 . eb5 . | d#5 . b4 . a4 . f#4 . | e4 - . g4 . e4 . . | . . . . b3 . d#4 .' },
  third: { bpm: 92, swing: 0.66, eight: 8, style: 'two', chords: 'Bbmaj7 G7 Cm7 F7 Bbmaj7 G7 Cm7 F7 Ebmaj7 Ebm6 Dm7 G7 Cm7 F7 Bb6 F7', lead: 'd5 - . bb4 . f4 . g4 | b4 - . . g4 . f4 . | eb4 . g4 . bb4 . c5 . | a4 - - . . . . . | d5 - . bb4 . f4 . a4 | b4 - . d5 . f5 . . | eb5 . d5 . c5 . g4 . | a4 - - . . . . . | g5 - . eb5 . d5 . bb4 | c5 - . eb5 . gb5 . . | f5 - . d5 . a4 . c5 | b4 - . . g4 . b4 . | c5 . eb5 . g5 . f5 . | eb5 . c5 . a4 . g4 . | bb4 - - - . . f4 . | f4 . . . . . . .' },
  going: { bpm: 144, swing: 0.6, eight: 8, style: 'walk', chords: 'Dm7 G7 Cmaj7 A7 Dm7 G7 Cmaj7 A7 Fmaj7 Fdim Em7 A7 Dm7 G7 C6 A7', lead: 'd4 . f4 . a4 . c5 . | b4 . . g4 . . f4 . | e4 . g4 . b4 . d5 . | c#5 . . a4 . . g4 . | f4 . a4 . c5 . e5 . | d5 . . b4 . . g4 . | g4 . b4 . e5 . d5 . | c#5 - - - . . . . | a5 . . g5 . . f5 . | g#5 . . f5 . . d5 . | g5 . . e5 . . b4 . | c#5 . e5 . g5 . . . | f5 . d5 . a4 . f4 . | g4 . b4 . d5 . f5 . | e5 . c5 . g4 . a4 . | c5 . . . c#5 . . .' },
};
export const lengthOf = (S) => S.chords.split(' ').length * 2 * S.eight * (30 / S.bpm);
const cooked = new Map();
function cook(S) { if (!cooked.has(S)) { const lead = S.lead.split('|').map((b) => b.trim().split(/\s+/)).flat(); cooked.set(S, { chords: S.chords.split(' ').map(chordOf), lead: lead.map((t, i) => { const n = noteOf(t); if (n === null) return null; let l = 1; while (lead[i + l] === '-') l++; return [n, l]; }) }); } return cooked.get(S); }
const VOICE = { host: 330, gran: 235, near: 128, 0: 105, 1: 262, 2: 165, 3: 118 };

export function createSound(set) {
  let C = null, main, music, world, wet, noise, song = null, pos = 0, at = 0, list = [], idx = 0, crew = 0, sour = 0, demo = null, told = null, over = null, hold = false, amb = 0, air = ''; const sends = {};
  const g = (v, to) => { const n = C.createGain(); n.gain.value = v; n.connect(to); return n; }, now = () => C.currentTime;
  function start(ctx) {
    if (C) { if (C.state === 'suspended') C.resume?.().catch(() => {}); return; } const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!ctx && !A) return; C = ctx || new A();
    const cap = C.createDynamicsCompressor(); cap.threshold.value = -14; cap.ratio.value = 4; cap.connect(C.destination); main = g(0.9, cap); music = g(set.music, main); world = g(set.sfx, main);
    const n = C.sampleRate, b = C.createBuffer(1, n, n), d = b.getChannelData(0); let q = 7; for (let i = 0; i < n; i++) { q = (q * 16807) % 2147483647; d[i] = q / 1073741824 - 1; } noise = b;
    const r = C.createBuffer(2, n * 1.3, n); for (let c = 0; c < 2; c++) { const l = r.getChannelData(c); for (let i = 0; i < l.length; i++) { q = (q * 16807) % 2147483647; l[i] = (q / 1073741824 - 1) * (1 - i / l.length) ** 3; } } const v = C.createConvolver(); v.buffer = r; wet = g(1, v); v.connect(g(0.16, main)); if (ctx) C.resume?.();
  }
  /** Нота: быстрая атака, ровный спад. */
  function tone(f, t, { type = 'sine', vol = 0.1, a = 0.004, r = 0.3, bend = 1, cut = 0, to = world, send = 0 } = {}) { const o = C.createOscillator(), e = C.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, t + a + r); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + r); if (cut) { const l = C.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; o.connect(l); l.connect(e); } else o.connect(e); e.connect(to); if (send) e.connect((sends[send] ||= g(send, wet))); o.start(t); o.stop(t + a + r + 0.03); }
  function hiss(t, r, { vol = 0.1, f = 1500, q = 1, type = 'bandpass', to = world, a = 0.003 } = {}) { const s = C.createBufferSource(), l = C.createBiquadFilter(), e = C.createGain(); s.buffer = noise; s.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + r); s.connect(l); l.connect(e); e.connect(to); s.start(t, Math.random() * 0.8); s.stop(t + a + r + 0.03); }
  /** Струна рояля: чем он расстроеннее, тем дальше друг от друга её половины. */
  function string(n, t, vol, r, to, off = sour) { const k = ((n * 37) % 11) / 11 - 0.5, c = off * 34; for (const [d, v] of [[c * k, 1], [-c * 0.8 * k - c * 0.25, 0.7]]) { tone(hz(n + d / 100), t, { type: 'triangle', vol: vol * v, a: 0.003, r, cut: 1900, to, send: 0.5 }); } tone(hz(n + 12 + (c * k) / 80), t, { vol: vol * 0.28, a: 0.002, r: r * 0.4, to }); }
  /** Одна восьмая песни. level: 0 — бас, 1 — щётки и аккорды, 2 — мелодия. */
  function eighth(S, i, t, level) {
    const K = cook(S), e = S.eight, total = K.chords.length * e, k = i % total, bar = Math.floor(k / e), b = k % e, ch = K.chords[bar], next = K.chords[(bar + 1) % K.chords.length], one = 30 / S.bpm, low = 36 + ((ch.root + 8) % 12) - 4, up = 36 + ((next.root + 8) % 12) - 4;
    const bass = (n, l = 1.6) => { tone(hz(n), t, { type: 'triangle', vol: 0.3, a: 0.008, r: one * l, cut: 520, to: music }); hiss(t, 0.02, { vol: 0.02, f: 900, to: music }); }, comp = (v, l) => { for (const x of ch.tones.slice(1)) string(52 + ((ch.root + x - 52 + 120) % 12), t, v, l, music, sour * 0.6); }, brush = (v, r = 0.05, f = 5200) => hiss(t, r, { vol: v, f, q: 0.6, to: music });
    if (S.style === 'walk' && b % 2 === 0) bass(b === 0 ? low : b === 2 ? low + ch.tones[1] : b === 4 ? low + ch.tones[2] : up + (bar & 1 ? 1 : -1)); if (S.style === 'two' && b % 4 === 0) bass(b ? low + 7 : low, 3); if (S.style === 'bossa' && [0, 3, 4, 7].includes(b)) bass(b === 0 || b === 3 ? low : low + 7, b % 4 ? 1 : 2.4); if (S.style === 'waltz' && b === 0) bass(low, 4);
    if (level > 0) {
      if (S.style === 'waltz') { if (b === 2 || b === 4) { comp(0.045, one * 1.2); brush(0.05, 0.09, 3800); } } else if (S.style === 'bossa') { if ([0, 3, 6].includes(b)) comp(0.05, one * 1.3); brush(b % 2 ? 0.018 : 0.034); if ([3, 6].includes(b)) tone(1500, t, { vol: 0.02, r: 0.03, to: music }); }
      else { if (b === 3 || (b === 6 && bar & 1)) comp(0.055, one * 0.9); if ([0, 2, 3, 4, 6, 7].includes(b)) brush(b % 4 === 2 ? 0.06 : 0.03, b % 4 === 2 ? 0.1 : 0.05); }
    }
    if (level > 1 && K.lead[k]) { const [n, l] = K.lead[k]; string(n, t, 0.15, one * (l + 0.8), music); }
  }
  const gap = (S, i) => (30 / S.bpm) * (S.eight === 6 ? 1 : i % 2 ? 2 * (1 - S.swing) : 2 * S.swing);
  const total = (S) => cook(S).chords.length * S.eight * 2;
  function tick() {
    if (!C || C.state !== 'running') return; const cur = demo || song; if (cur && !(hold && !demo)) { const S = SONGS[cur]; if (at < now()) at = now() + 0.08; while (at < now() + 0.25) { if (pos >= total(S)) { if (demo) { const id = demo; demo = null; over?.(id); return; } idx = (idx + 1) % list.length; song = list[idx]; pos = 0; at = now() + 3; told?.(song); return; } eighth(S, pos, at, demo ? 2 : Math.min(2, crew)); at += gap(S, pos); pos++; } }
    if (air && !demo && now() > amb) { amb = now() + (air === 'yard' ? 1.2 + Math.random() * 3 : 3 + Math.random() * 6); const t = now() + 0.02; if (air === 'yard') { const f = 2600 + Math.random() * 1500; for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) tone(f * (1 + (i % 2) * 0.1), t + i * 0.1, { vol: 0.012, r: 0.05, bend: 0.85, a: 0.01 }); } else tone(620 + Math.random() * 300, t, { vol: 0.015, r: 0.12, bend: 1.5, send: 1 }); }
  }
  const FX = {
    step(t) { tone(95 + Math.random() * 25, t, { vol: 0.05, r: 0.05, bend: 0.6 }); hiss(t, 0.04, { vol: 0.02, f: 700, q: 0.7 }); }, roll(t) { hiss(t, 0.16, { vol: 0.035, f: 190, q: 1, a: 0.05 }); },
    grab(t) { tone(190, t, { type: 'triangle', vol: 0.12, r: 0.07, bend: 0.7 }); hiss(t, 0.06, { vol: 0.06, f: 800 }); }, drop(t) { tone(130, t, { vol: 0.16, r: 0.09, bend: 0.6 }); string(41, t, 0.03, 0.9, world); }, take(t) { hiss(t, 0.08, { vol: 0.08, f: 1500 }); tone(300, t, { vol: 0.06, r: 0.08, bend: 1.3 }); }, put(t) { tone(170, t, { vol: 0.14, r: 0.08, bend: 0.6 }); hiss(t, 0.05, { vol: 0.07, f: 900 }); },
    hit(t, e) { const v = Math.min(1, (e?.v || 20) / 45); tone(72, t, { vol: 0.32 * (0.5 + v), r: 0.2, bend: 0.5 }); hiss(t, 0.09, { vol: 0.14, f: 600, q: 0.6 }); const base = 38 + Math.floor(Math.random() * 12); for (const d of [0, 1, 6, 11, 15, 22]) string(base + d, t + Math.random() * 0.05, 0.05 * (0.6 + v), 1.6, world, sour + 0.3); },
    crash(t, e) { FX.hit(t, { v: 45 }); hiss(t, 0.35, { vol: 0.16, f: 420, q: 0.5 }); const v = (e?.v || 30) / 40; for (let i = 0; i < 7; i++) string(34 + Math.floor(Math.random() * 46), t + 0.03 + Math.random() * 0.25, 0.045 * v, 1.8, world, sour + 0.4); },
    over(t) { tone(640, t, { type: 'triangle', vol: 0.09, r: 0.8, bend: 0.25 }); for (let i = 0; i < 8; i++) string(88 - i * 5, t + i * 0.09, 0.05, 0.5, world); }, heave(t) { hiss(t, 0.25, { vol: 0.05, f: 300, a: 0.08 }); string(40, t + 0.1, 0.04, 0.8, world); },
    slide(t) { for (let i = 0; i < 14; i++) hiss(t + i * 0.11, 0.1, { vol: 0.05 + i * 0.006, f: 170 + i * 14, q: 0.8 }); for (let i = 0; i < 9; i++) string(74 - i * 3, t + i * 0.12, 0.045, 0.3, world); }, fall(t) { tone(420, t, { type: 'triangle', vol: 0.09, r: 0.3, bend: 0.3 }); tone(80, t + 0.24, { vol: 0.24, r: 0.12, bend: 0.6 }); },
    door(t) { tone(190, t, { vol: 0.14, r: 0.08, bend: 0.7 }); tone(240, t + 0.1, { type: 'sawtooth', vol: 0.022, a: 0.1, r: 0.4, bend: 1.5, cut: 1000 }); }, shut(t) { tone(82, t, { vol: 0.34, r: 0.22, bend: 0.6 }); hiss(t, 0.1, { vol: 0.12, f: 380 }); }, lift(t) { tone(988, t + 0.7, { vol: 0.1, r: 0.8, send: 0.4 }); tone(784, t + 1, { vol: 0.1, r: 1, send: 0.4 }); hiss(t, 0.8, { vol: 0.05, f: 240, a: 0.3 }); },
    song(t) { [72, 76, 79, 84].forEach((n, i) => string(n, t + i * 0.08, 0.06, 0.6, world, 0)); }, done(t) { [60, 64, 67, 72, 76].forEach((n, i) => string(n, t + i * 0.1, 0.09, 1.4, world)); }, ui(t) { tone(520, t, { type: 'triangle', vol: 0.05, r: 0.04 }); }, ok(t) { tone(520, t, { type: 'triangle', vol: 0.06, r: 0.05 }); tone(780, t + 0.05, { type: 'triangle', vol: 0.06, r: 0.07 }); },
    tear(t) { hiss(t, 0.35, { vol: 0.12, f: 3200, a: 0.08 }); }, ring(t) { for (const d of [0, 0.6]) for (let i = 0; i < 6; i++) tone(i % 2 ? 880 : 740, t + d + i * 0.05, { type: 'square', vol: 0.018, r: 0.05, cut: 2400 }); }, tarp(t) { hiss(t, 0.7, { vol: 0.14, f: 1100, a: 0.2, q: 0.6 }); for (const n of [36, 43, 48, 51, 54]) string(n, t + 0.75, 0.09, 2.6, world, 0); },
    /** Голос: слогов столько, сколько букв, слов не разобрать. */
    voice(t, { who = 0, len = 10 } = {}) { const f = VOICE[who] || 150, n = Math.max(2, Math.min(9, Math.round(len / 3.4))); for (let i = 0; i < n; i++) tone(f * (1.12 - (i / n) * 0.2 + (Math.random() - 0.5) * 0.24), t + i * 0.085, { type: 'sawtooth', vol: 0.05, a: 0.012, r: 0.06, cut: 760 + Math.random() * 900 }); },
  };
  return {
    start, tick, get ready() { return C?.state === 'running'; }, play(k, e) { if (C?.state === 'running' && set.sfx > 0) FX[k]?.(now() + 0.01, e); },
    /** Что играет в этом месте; ambience — чем шумит само место. */
    place(songs, ambience = '') { air = ambience; if (list.join() === songs.join()) return; list = songs; idx = 0; song = list[0] || null; pos = 0; if (C) at = now() + 0.3; if (song) told?.(song); },
    /** n — сколько людей держит рояль, hits — сколько раз ударили. */
    state(n, hits) { crew = n; sour = 1 - Math.exp(-hits / 45); }, pause(v) { hold = v; }, get song() { return song; }, onSong(f) { told = f; }, onOver(f) { over = f; }, demo(id) { demo = id || null; pos = 0; if (C) at = now() + 0.1; }, get playing() { return demo; },
    volume() { if (C) { music.gain.setTargetAtTime(set.music, now(), 0.05); world.gain.setTargetAtTime(set.sfx, now(), 0.05); } }, sleep(v) { if (C) (v ? C.suspend?.() : C.resume?.())?.catch?.(() => {}); },
    /** Вся песня в ctx. Ноты подаём по четыре секунды: тысячи нот разом считаются в разы дольше. Где suspend нет, отдаём всё сразу. */
    whole(ctx, id) { start(ctx); const S = SONGS[id], n = total(S); let t = 0.1, i = 0; const upTo = (end) => { while (i < n && t < end) { eighth(S, i, t, 2); t += gap(S, i); i++; } }; if (!ctx.suspend) { upTo(Infinity); return; } upTo(5); for (let k = 4; k < ctx.length / ctx.sampleRate - 0.5; k += 4) ctx.suspend(k).then(() => { upTo(k + 5); ctx.resume(); }); },
  };
}
/** Песня целиком в файл WAV, в идеальном строе. */
export async function record(id) {
  const A = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, ctx = new A(2, Math.ceil((lengthOf(SONGS[id]) + 2.5) * 32000), 32000), s = createSound({ music: 0.8, sfx: 0 }); s.whole(ctx, id); const B = await ctx.startRendering(); return wav([B.getChannelData(0), B.getChannelData(1)], 32000);
}
export function wav(ch, rate) {
  const n = ch[0].length, b = new ArrayBuffer(44 + n * 4), d = new DataView(b), w = (at, s) => [...s].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0))); let peak = 1e-4; for (const c of ch) for (const v of c) peak = Math.max(peak, Math.abs(v)); const k = (0.89 / peak) * 32767;
  w(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, rate, true); d.setUint32(28, rate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 4, true);
  for (let i = 0, at = 44; i < n; i++) for (const c of ch) { d.setInt16(at, c[i] * k * Math.min(1, (n - i) / rate), true); at += 2; } return b;
}
