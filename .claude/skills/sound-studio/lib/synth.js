// Синтезатор: играет одну ноту по описанию инструмента в любом звуковом контексте, живом или OfflineAudioContext.
import { TIMBRES } from './instruments.js';
import { hz } from './theory.js';

const waves = new WeakMap(), noises = new WeakMap();
function waveOf(ctx, name) {
  let own = waves.get(ctx); if (!own) waves.set(ctx, own = new Map());
  if (!own.has(name)) { const list = TIMBRES[name], real = new Float32Array(list.length + 1), imag = new Float32Array(list.length + 1); list.forEach((v, i) => { imag[i + 1] = v; }); own.set(name, ctx.createPeriodicWave(real, imag)); }
  return own.get(name);
}
function noiseOf(ctx) {
  if (!noises.has(ctx)) { const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); let s = 12345; for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; d[i] = s / 0x3fffffff - 1; } noises.set(ctx, b); }
  return noises.get(ctx);
}

/** Огибающая громкости с плоскими ступенями: подъём, спад до уровня, затухание. end это конец ноты до затухания. */
function shape(param, t, end, [a, d, s, r], top) {
  param.setValueAtTime(0, t); param.linearRampToValueAtTime(top, t + a);
  const left = end - t - a, sus = Math.max(0.0001, s * top);
  if (left > 0) param.setTargetAtTime(sus, t + a, Math.max(0.005, d / 3));
  // к концу ноты звук спал ровно настолько, насколько успел: считаем сами, потому что cancelAndHold есть не везде
  const now = left > 0 ? sus + (top - sus) * Math.exp(-left / Math.max(0.005, d / 3)) : top * Math.max(0.05, (end - t) / a);
  param.setValueAtTime(now, Math.max(end, t + a)); param.exponentialRampToValueAtTime(0.0001, Math.max(end, t + a) + r);
  return Math.max(end, t + a) + r;
}

/**
 * Ставит ноту в очередь.
 * @param {BaseAudioContext} ctx - Звуковой контекст.
 * @param {AudioNode} out - Куда играть.
 * @param {object} p - Инструмент из INSTRUMENTS.
 * @param {{ midi: number, vel: number, dur: number, from?: number|null }} note - Высота, сила от 0 до 1, длина в секундах, from это прошлая нота для скольжения.
 * @param {number} t - Когда играть, секунды контекста.
 * @returns {number} Когда нота окончательно стихнет.
 */
export function playNote(ctx, out, p, note, t) {
  const f = hz(note.midi), end = t + Math.max(0.02, note.dur), amp = ctx.createGain(), level = p.gain * (0.35 + 0.65 * note.vel) ; const stop = shape(amp.gain, t, end, p.amp, level) + 0.02; let head = amp; const tuned = [];
  if (p.cut) {
    const flt = ctx.createBiquadFilter(), top = ctx.sampleRate * 0.45, base = Math.min(top, p.cut * (p.track ? (f / 261.6) ** p.track : 1)); flt.type = p.type ?? 'lowpass'; flt.Q.value = p.q ?? 0.7; flt.frequency.setValueAtTime(base, t);
    if (p.env) { const [a, d, s] = p.fenv, peak = Math.min(top, base + p.env * (0.4 + 0.6 * note.vel)); flt.frequency.linearRampToValueAtTime(peak, t + a); flt.frequency.setTargetAtTime(base + (peak - base) * s, t + a, Math.max(0.005, d / 3)); }
    flt.connect(amp); head = flt; if (p.lfo?.cut) lfo(ctx, p.lfo, p.lfo.cut, flt.frequency, t, stop);
  }
  const osc = (wave, freq, cents, vol, pan) => {
    const o = ctx.createOscillator(); if (Object.hasOwn(TIMBRES, wave)) o.setPeriodicWave(waveOf(ctx, wave)); else o.type = wave;
    if (p.glide && note.from) { o.frequency.setValueAtTime(freq * 2 ** ((note.from - note.midi) / 12), t); o.frequency.exponentialRampToValueAtTime(freq, t + p.glide); } else o.frequency.setValueAtTime(freq, t);
    o.detune.setValueAtTime(cents, t); let tail = o; if (vol !== 1) { const g = ctx.createGain(); g.gain.value = vol; tail = tail.connect(g); } if (pan && ctx.createStereoPanner) { const s = ctx.createStereoPanner(); s.pan.value = pan; tail = tail.connect(s); }
    tail.connect(head); o.start(t); o.stop(stop); tuned.push(o); return o;
  };
  const n = p.uni?.n ?? 1, share = 1 / Math.sqrt(n);
  for (const o of p.osc) for (let i = 0; i < n; i++) { const side = n > 1 ? (i / (n - 1)) * 2 - 1 : 0; osc(o.wave, f * 2 ** ((o.oct ?? 0) + (o.semi ?? 0) / 12), (o.cents ?? 0) + side * (p.uni?.cents ?? 0), (o.vol ?? 1) * share, side * (p.uni?.wide ?? 0)); }
  if (p.fm) { const m = ctx.createOscillator(), g = ctx.createGain(), deep = f * p.fm.ratio * p.fm.index * (0.5 + 0.5 * note.vel); m.frequency.setValueAtTime(f * p.fm.ratio, t); g.gain.setValueAtTime(deep, t); g.gain.setTargetAtTime(deep * p.fm.floor, t, p.fm.decay / 3); m.connect(g); for (const o of tuned) g.connect(o.frequency); m.start(t); m.stop(stop); }
  if (p.lfo?.cents) for (const o of tuned) lfo(ctx, p.lfo, p.lfo.cents, o.detune, t, stop);
  if (p.lfo?.amp) lfo(ctx, p.lfo, p.lfo.amp * level * 0.5, amp.gain, t, stop);
  if (p.noise) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseOf(ctx); s.loop = true; b.type = 'bandpass'; b.frequency.value = p.noiseCut ?? 2000; b.Q.value = 0.7; g.gain.setValueAtTime(p.noise, t); g.gain.setTargetAtTime(0.0001, t, (p.noiseTime ?? 0.05) / 2); s.connect(b).connect(g).connect(amp); s.start(t, (note.midi * 0.137) % 0.8); s.stop(Math.min(stop, t + (p.noiseTime ?? 0.05) * 5)); }
  amp.connect(out); tuned[0].onended = () => amp.disconnect(); return stop;   // отзвучавшая нота не должна занимать процессор
}
function lfo(ctx, { rate, delay = 0 }, depth, param, t, stop) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.setValueAtTime(delay ? 0 : depth, t); if (delay) { g.gain.setValueAtTime(0, t + delay); g.gain.linearRampToValueAtTime(depth, t + delay + 0.4); } o.connect(g).connect(param); o.start(t); o.stop(stop); }

/** Играет готовый буфер: удар или звук игры. */
export function playBuffer(ctx, out, buffer, t, { vol = 1, rate = 1, pan = 0 } = {}) {
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = vol; let tail = s.connect(g); if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; tail = tail.connect(p); }
  tail.connect(out); s.start(t); s.onended = () => tail.disconnect(); return s;
}
