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
  ult: () => { tone('sawtooth', 90, 360, 0.18, 0.5); tone('triangle', 880, 875, 0.15, 1.2); },
  shot: (e) => { tone('triangle', e.kind === 'blast' ? 240 : 420, 90, 0.3, 0.1); hiss(2600, 900, 1.4, 0.3, 0.1); },
  chip: () => hiss(2200, 900, 3, 0.12, 0.05),
  boom: () => { tone('sine', 130, 34, 0.8, 0.5); hiss(1800, 160, 0.6, 0.6, 0.4); },
  leap: () => hiss(300, 1700, 1, 0.35, 0.35), slam: () => { tone('sine', 110, 30, 0.85, 0.5); hiss(1400, 150, 0.7, 0.55, 0.35); },
  rain: () => { for (const f of [587, 880, 1174]) tone('sine', f, f * 0.99, 0.08, 1.4); }, drops: () => hiss(4200, 1500, 2, 0.16, 0.12),
  nova: (e) => { for (const f of [330, 495, 660]) tone('triangle', f * (1 + e.n * 0.12), f, 0.09, 0.8); tone('sine', 100, 40, 0.6, 0.4); },
  hook: () => { hiss(1200, 4200, 4, 0.3, 0.16); tone('square', 700, 1500, 0.04, 0.12); },
  blink: () => hiss(5200, 900, 2.5, 0.35, 0.1), execute: () => { tone('sawtooth', 150, 45, 0.3, 0.4); tone('triangle', 3400, 3300, 0.14, 0.7); },
  whirl: () => hiss(500, 3000, 1.3, 0.35, 0.2),
  burst: () => { tone('sine', 120, 32, 0.8, 0.6); hiss(2500, 200, 0.6, 0.6, 0.45); },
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
