// Звуки и тихая музыка кото — всё синтезируется, файлов нет.
let ctx = null, out = null, noise = null, muted = false, nextNote = 0, noteI = 0, bus = 'sfx';
const level = { sfx: 0.8, music: 0.8 }, lines = {};   // громкости звуков и музыки, 0…1
const SCALE = [220, 233.08, 293.66, 329.63, 349.23, 440, 466.16, 587.33];   // лад хирадзёси

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.5; out.connect(ctx.destination);
  for (const k in level) { lines[k] = ctx.createGain(); lines[k].gain.value = loud(k); lines[k].connect(out); }
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  nextNote = ctx.currentTime + 0.5;
}
const loud = (k) => (level[k] * 1.12) ** 2;   // на слух громкость растёт ровно
export const volume = (k) => level[k];
/** Громкость звуков ('sfx') или музыки ('music'), 0…1. */
export function setVolume(k, v) { level[k] = Math.max(0, Math.min(1, v)); if (lines[k]) lines[k].gain.setTargetAtTime(loud(k), ctx.currentTime, 0.02); }
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; if (out) out.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02); }

function env(t, vol, dur) { const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); g.connect(lines[bus]); return g; }
function tone(type, f0, f1, vol, dur, at = 0) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(env(t, vol, dur)); o.start(t); o.stop(t + dur + 0.02);
}
function hiss(f0, f1, q, vol, dur, at = 0) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(); s.buffer = noise; b.type = 'bandpass'; b.Q.value = q;
  b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); s.connect(b); b.connect(env(t, vol, dur)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
const SFX = {
  swing: (e) => hiss(700, e.n === 2 ? 3600 : 2800, 1.6, 0.35, 0.16),
  hit: (e) => { hiss(1800, 300, 0.8, 0.6, 0.12); tone('sine', e.heavy ? 150 : 190, 50, 0.55, 0.16); },
  parry: () => { for (const f of [2093, 3140, 4700]) tone('triangle', f, f * 0.985, 0.22, 0.55); hiss(6000, 3000, 2, 0.4, 0.08); },
  block: () => { tone('square', 900, 500, 0.08, 0.09); hiss(3000, 1200, 2, 0.35, 0.09); },
  dodge: () => hiss(400, 1300, 1, 0.28, 0.2),
  sheathe: () => hiss(3500, 6500, 6, 0.3, 0.18),
  iai: () => { hiss(900, 7000, 1.2, 0.7, 0.22); tone('triangle', 2600, 2500, 0.12, 0.6); },
  flash: () => { tone('sawtooth', 70, 520, 0.2, 0.3); hiss(8000, 600, 0.7, 0.6, 0.5); tone('triangle', 1760, 1750, 0.16, 1.4); },
  stop: () => { tone('sine', 420, 28, 0.7, 0.75); for (const i of [0, 1, 2]) tone('square', 1900, 1700, 0.07, 0.035, 0.16 + i * 0.16); },
  cut: (e) => { hiss(1200 + e.n * 160, 9000, 1.4, 0.5, 0.16); tone('triangle', 2100 + (e.n % 5) * 240, 2000, 0.1, 0.35); },
  click: () => { tone('square', 2600, 1400, 0.16, 0.04); tone('triangle', 3300, 3280, 0.2, 0.9); }, hush: () => tone('sine', 60, 30, 0.5, 0.3),
  shatter: () => { tone('sine', 140, 26, 0.95, 0.9); hiss(7000, 900, 0.6, 0.8, 0.7); for (let i = 0; i < 9; i++) tone('triangle', 2200 + Math.random() * 3600, 1800, 0.07, 0.3, 0.03 + Math.random() * 0.5); },
  moon: () => { for (const f of [146.8, 220, 293.7, 440, 587]) tone('sine', f * 0.98, f, 0.13, 2); }, loose: () => { tone('triangle', 520, 90, 0.35, 0.2); hiss(1000, 7500, 1.3, 0.55, 0.35); },
  crack: () => { tone('sine', 100, 30, 0.8, 0.6); hiss(5000, 1200, 2, 0.6, 0.25); }, choir: () => { for (const f of [330, 415, 494, 659, 988]) tone('sine', f, f * 1.004, 0.1, 1.3); }, fall: () => { hiss(6000, 300, 0.8, 0.6, 0.65); tone('sawtooth', 900, 60, 0.14, 0.62); },
  impact: () => { tone('sine', 120, 22, 1, 1.1); hiss(3000, 120, 0.5, 0.9, 0.9); for (let i = 0; i < 7; i++) tone('triangle', 1800 + Math.random() * 3000, 1500, 0.06, 0.35, 0.1 + Math.random() * 0.4); },
  roar: () => { for (const f of [62, 71, 93]) tone('sawtooth', f * 1.7, f * 0.8, 0.26, 1); hiss(500, 160, 0.8, 0.7, 1); }, bite: () => { tone('square', 160, 40, 0.4, 0.14); hiss(2400, 200, 0.9, 0.8, 0.16); }, claw: () => { for (let i = 0; i < 4; i++) hiss(1500, 8500, 1.5, 0.45, 0.14, i * 0.018); },
  shot: (e) => {
    if (e.kind === 'fire') { hiss(900, 300, 0.9, 0.16, 0.2); return; } if (e.kind === 'arrow') { hiss(3000, 5200, 3, 0.35, 0.14); tone('triangle', 330, 150, 0.16, 0.09); return; } if (e.kind === 'thunder') { SFX.bolt(); return; } if (e.kind === 'dark' || e.kind === 'petal' || e.kind === 'wind') { hiss(700, 4200, 1.4, 0.4, 0.22); return; }
    tone('triangle', e.kind === 'blast' ? 240 : 420, 90, 0.3, 0.1); hiss(2600, 900, 1.4, 0.3, 0.1); },
  whirr: () => { for (let i = 0; i < 6; i++) hiss(500 + i * 90, 1500 + i * 160, 2.5, 0.12 + i * 0.03, 0.13, i * 0.13 - i * i * 0.006); for (let i = 0; i < 4; i++) tone('triangle', 3100 + i * 260, 3000, 0.04, 0.12, i * 0.16); },
  lash: () => { hiss(1500, 7500, 3, 0.4, 0.14); for (let i = 0; i < 4; i++) tone('triangle', 2400 + i * 420, 2200, 0.06, 0.12, i * 0.025); }, smoke: () => hiss(900, 180, 0.6, 0.5, 0.45),
  bolt: () => { hiss(9000, 500, 0.7, 0.75, 0.3); tone('sawtooth', 210, 38, 0.3, 0.45); hiss(300, 90, 0.6, 0.6, 0.9, 0.08); },
  chip: () => hiss(2200, 900, 3, 0.12, 0.05),
  boom: () => { tone('sine', 130, 34, 0.8, 0.5); hiss(1800, 160, 0.6, 0.6, 0.4); },
  leap: () => hiss(300, 1700, 1, 0.35, 0.35), slam: () => { tone('sine', 110, 30, 0.85, 0.5); hiss(1400, 150, 0.7, 0.55, 0.35); },
  hook: () => { hiss(1200, 4200, 4, 0.3, 0.16); tone('square', 700, 1500, 0.04, 0.12); },
  execute: () => { tone('sawtooth', 150, 45, 0.3, 0.4); tone('triangle', 3400, 3300, 0.14, 0.7); },
  draw: () => tone('triangle', 180, 420, 0.1, 0.5), blink: () => { hiss(6000, 700, 1.5, 0.4, 0.3); tone('sine', 900, 220, 0.18, 0.3); },
  burst: () => { tone('sine', 95, 30, 0.7, 0.4); hiss(1600, 200, 0.6, 0.45, 0.3); }, spark: () => { hiss(5000, 9000, 2, 0.4, 0.09); tone('square', 1500, 300, 0.06, 0.09); },
  phoenix: () => { for (const [i, f] of [440, 587, 880].entries()) tone('triangle', f, f * 1.5, 0.2, 0.9, i * 0.09); hiss(500, 5000, 1, 0.5, 0.8); },
  boon: () => { for (const [i, f] of [440, 587.33, 880].entries()) tone('triangle', f, f, 0.16, 0.7, i * 0.07); }, clear: (e) => { for (const [i, f] of (e.boss ? [293.66, 440, 587.33, 880] : [440, 587.33]).entries()) tone('triangle', f, f * 0.998, 0.18, 1.4, i * 0.14); },
  won: () => { for (const [i, f] of [293.66, 349.23, 440, 587.33, 698.46, 880].entries()) tone('triangle', f, f, 0.16, 2.2, i * 0.2); }, over: () => { tone('sine', 146.8, 73, 0.4, 2.4); tone('triangle', 220, 207, 0.12, 2, 0.3); },
  pick: () => tone('triangle', 700, 690, 0.08, 0.08),
  item: () => { for (const [i, f] of [880, 1174.7].entries()) tone('triangle', f, f, 0.13, 0.4, i * 0.09); }, quest: (e) => { for (const [i, f] of (e.what === 'done' ? [440, 587.33, 698.46, 880] : [587.33, 698.46]).entries()) tone('triangle', f, f * 0.998, 0.13, 1.1, i * 0.12); },
  eat: () => { for (const d of [0, 0.17, 0.34]) hiss(1400, 700, 2, 0.12, 0.07, d); }, heal: () => { for (const [i, f] of [523.25, 659.25, 880].entries()) tone('sine', f, f, 0.12, 0.5, i * 0.07); }, rice: () => SFX.item(), lift: () => { for (const [i, f] of [293.66, 440, 587.33, 880].entries()) tone('triangle', f, f, 0.13, 0.6, i * 0.08); },
  gift: () => SFX.boon(), join: () => SFX.won(), rest: () => { for (const [i, f] of [349.23, 440, 587.33].entries()) tone('sine', f, f, 0.14, 1.6, i * 0.16); }, kindle: () => { hiss(400, 3000, 1, 0.3, 0.4); tone('sine', 660, 880, 0.12, 0.9); },
  lit: () => { hiss(200, 5000, 0.7, 0.6, 1.2); for (const [i, f] of [146.8, 220, 293.66, 440, 587.33, 698.46, 880].entries()) tone('triangle', f, f, 0.15, 3 - i * 0.2, 0.25 + i * 0.13); },
  bell: (e) => { const f = 98 + e.n * 12; for (const [k, v, d] of [[1, 0.5, 5], [2.01, 0.24, 3.6], [2.76, 0.18, 2.6], [5.4, 0.08, 1.2]]) tone('sine', f * k, f * k * 0.997, v, d); hiss(900, 200, 0.8, 0.3, 0.1); },
  gale: () => { hiss(200, 1500, 0.8, 0.45, 2.4); hiss(500, 260, 1.4, 0.25, 2.2, 0.3); }, jingle: () => { for (let i = 0; i < 9; i++) tone('triangle', 2300 + Math.random() * 1500, 2200, 0.07, 0.3, i * 0.05); }, alarm: () => { tone('square', 620, 930, 0.07, 0.12); tone('square', 930, 920, 0.06, 0.14, 0.12); }, go: () => hiss(300, 900, 0.7, 0.2, 0.7), swap: () => { hiss(900, 4200, 1.4, 0.25, 0.16); tone('triangle', 1320, 1310, 0.08, 0.3); }, page: () => hiss(2500, 5200, 2, 0.22, 0.14), talk: () => tone('sine', 520, 505, 0.05, 0.05),
  warn: () => tone('triangle', 1250, 1240, 0.05, 0.14),
  wave: () => { tone('sine', 82, 60, 0.7, 0.9); tone('sine', 82, 60, 0.6, 0.9, 0.35); },
  die: (e) => { hiss(900, 120, 0.7, 0.45, 0.4); if (e.hero) tone('sine', 110, 40, 0.7, 1.6); },
};
export function play(e) { if (ctx && !muted && SFX[e.type]) SFX[e.type](e); }

/** Барабаны тайко: тихо в бою, во весь голос с боссом. */
const DRUM = { battle: 'x...x...x...x.x.', boss: 'X.xxX.x.X.xxXxxx' }; let nextBeat = 0, beat = 0;
function drums(mood) {
  const bar = DRUM[mood]; if (!bar) { nextBeat = 0; return; }
  if (nextBeat < ctx.currentTime - 0.5) nextBeat = ctx.currentTime + 0.1;
  while (nextBeat < ctx.currentTime + 0.2) {
    const c = bar[beat++ % bar.length], at = Math.max(0, nextBeat - ctx.currentTime), v = mood === 'boss' ? 1 : 0.55;
    if (c === 'X') { tone('sine', 92, 46, 0.42 * v, 0.42, at); hiss(700, 200, 0.8, 0.14 * v, 0.08, at); } else if (c === 'x') tone('sine', 128, 74, 0.2 * v, 0.2, at);
    nextBeat += mood === 'boss' ? 0.155 : 0.21;
  }
}
/** mood — '' (покой), 'battle' или 'boss'. */
export function musicTick(mood = '', place = '') {
  if (!ctx || ctx.state !== 'running') return; bus = 'music'; tune(mood, place); bus = 'sfx';
}
// У каждого места свой голос: высота, темп и то, что слышно вокруг
const VOICE = { estate: [0.84, 1.5], village: [1, 1], plain: [1.12, 0.9], swamp: [0.75, 1.7], garden: [1.26, 0.8], hollow: [0.67, 2], temple: [0.89, 1.4], harbor: [0.94, 1.2], pass: [0.79, 1.8], snow: [1.12, 1.5], theatre: [1.06, 0.8] };
const AROUND = {
  harbor: () => { hiss(260, 520, 0.6, 0.08, 2.6); if (Math.random() < 0.3) tone('sine', 196, 194, 0.05, 2.4, 0.8); }, pass: () => hiss(240, 900, 1.6, 0.08, 2.8), snow: () => { for (const i of [0, 0.3, 0.7]) tone('sine', 1760 + Math.random() * 900, 1750, 0.014, 0.5, i); }, theatre: () => { for (let i = 0; i < 4; i++) tone('triangle', 2300 + i * 340, 2280, 0.018, 0.4, i * 0.11); },
  estate: () => hiss(300, 700, 0.6, 0.05, 2.4), plain: () => hiss(420, 1500, 0.7, 0.07, 1.8), hollow: () => hiss(180, 420, 1.2, 0.09, 3), temple: () => tone('sine', 98, 97, 0.08, 4), garden: () => { tone('sine', 1500 + Math.random() * 900, 900, 0.03, 0.09); tone('sine', 1900, 1200, 0.02, 0.07, 0.12); },
  swamp: () => { const f = 130 + Math.random() * 90; for (let i = 0; i < 3; i++) tone('square', f, f * 0.8, 0.025, 0.07, i * 0.13); }, village: () => { for (const i of [0, 0.42]) { tone('triangle', 1650, 1600, 0.02, 0.25, i); hiss(3000, 1500, 3, 0.03, 0.04, i); } },
};
function tune(mood, place) {
  drums(mood); const [key, slow] = VOICE[place] || [1, 1]; if (AROUND[place] && Math.random() < 0.0035) AROUND[place]();
  if (nextNote < ctx.currentTime - 1) nextNote = ctx.currentTime + 0.1;
  while (nextNote < ctx.currentTime + 0.2) {
    noteI += Math.floor(Math.random() * 5) - 2; noteI = Math.max(0, Math.min(SCALE.length - 1, noteI));
    const at = Math.max(0, nextNote - ctx.currentTime), f = SCALE[noteI] * key;
    tone('triangle', f * 1.012, f, 0.075, 1.5, at); tone('sine', f * 2, f * 2, 0.025, 0.7, at);
    if (Math.random() < 0.18) tone('triangle', 110, 109, 0.07, 2.4, at);
    nextNote += [0.34, 0.34, 0.68, 0.68, 1.02, 2.04][Math.floor(Math.random() * 6)] * slow;
  }
}
