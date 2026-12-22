// Звуки и тихая музыка кото — всё синтезируется, файлов нет.
let ctx = null, out = null, noise = null, muted = false, nextNote = 0, noteI = 0;
const SCALE = [220, 233.08, 293.66, 329.63, 349.23, 440, 466.16, 587.33];   // лад хирадзёси

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.5; out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  nextNote = ctx.currentTime + 0.5;
}
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; if (out) out.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02); }

function env(t, vol, dur) { const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); g.connect(out); return g; }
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
  shot: (e) => { tone('triangle', e.kind === 'blast' ? 240 : 420, 90, 0.3, 0.1); hiss(2600, 900, 1.4, 0.3, 0.1); },
  chip: () => hiss(2200, 900, 3, 0.12, 0.05),
  boom: () => { tone('sine', 130, 34, 0.8, 0.5); hiss(1800, 160, 0.6, 0.6, 0.4); },
  leap: () => hiss(300, 1700, 1, 0.35, 0.35), slam: () => { tone('sine', 110, 30, 0.85, 0.5); hiss(1400, 150, 0.7, 0.55, 0.35); },
  hook: () => { hiss(1200, 4200, 4, 0.3, 0.16); tone('square', 700, 1500, 0.04, 0.12); },
  execute: () => { tone('sawtooth', 150, 45, 0.3, 0.4); tone('triangle', 3400, 3300, 0.14, 0.7); },
  warn: () => tone('triangle', 1250, 1240, 0.05, 0.14),
  wave: () => { tone('sine', 82, 60, 0.7, 0.9); tone('sine', 82, 60, 0.6, 0.9, 0.35); },
  die: (e) => { hiss(900, 120, 0.7, 0.45, 0.4); if (e.hero) tone('sine', 110, 40, 0.7, 1.6); },
};
export function play(e) { if (ctx && !muted && SFX[e.type]) SFX[e.type](e); }

export function musicTick() {
  if (!ctx || ctx.state !== 'running') return;
  if (nextNote < ctx.currentTime - 1) nextNote = ctx.currentTime + 0.1;
  while (nextNote < ctx.currentTime + 0.2) {
    noteI += Math.floor(Math.random() * 5) - 2; noteI = Math.max(0, Math.min(SCALE.length - 1, noteI));
    const at = Math.max(0, nextNote - ctx.currentTime), f = SCALE[noteI];
    tone('triangle', f * 1.012, f, 0.075, 1.5, at); tone('sine', f * 2, f * 2, 0.025, 0.7, at);
    if (Math.random() < 0.18) tone('triangle', 110, 109, 0.07, 2.4, at);
    nextNote += [0.34, 0.34, 0.68, 0.68, 1.02, 2.04][Math.floor(Math.random() * 6)];
  }
}
