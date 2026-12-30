// Пульт: дорожки, отзвук, эхо, поджатие под бочку, общий предел громкости. Работает в живом контексте и в OfflineAudioContext.
import { roomTail } from './dsp.js';

const rooms = new WeakMap();
function roomBuffer(ctx, o) {
  let own = rooms.get(ctx); if (!own) rooms.set(ctx, own = new Map()); const key = JSON.stringify(o); if (own.has(key)) return own.get(key);
  const [l, r] = roomTail(ctx.sampleRate, o), b = ctx.createBuffer(2, l.length, ctx.sampleRate); b.getChannelData(0).set(l); b.getChannelData(1).set(r); own.set(key, b); return b;
}
/** Кривая перегруза: чем больше amount, тем гуще. */
function driveCurve(amount) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * (1 + amount * 6)) / Math.tanh(1 + amount * 6); } return c; }
/** Ступеньки вместо плавной волны: хруст старых приставок. */
function stairCurve(bits) { const n = 4096, c = new Float32Array(n), q = 2 ** (bits - 1); for (let i = 0; i < n; i++) c[i] = Math.round(((i / (n - 1)) * 2 - 1) * q) / q; return c; }
const shaper = (ctx, curve) => { const s = ctx.createWaveShaper(); s.curve = curve; return s; };

/** Общий выход: сжимает пики, чтобы музыка со звуками боя не хрипела. */
export function createMaster(ctx, out = ctx.destination) {
  const input = ctx.createGain(), press = ctx.createDynamicsCompressor(); press.threshold.value = -10; press.knee.value = 8; press.ratio.value = 6; press.attack.value = 0.004; press.release.value = 0.18; input.connect(press).connect(out); return { input, press };
}

/**
 * Пульт одной песни.
 * @param {BaseAudioContext} ctx - Звуковой контекст.
 * @param {AudioNode} out - Куда отдать готовую смесь.
 * @param {object} song - Собранная песня из compileSong: tracks, mix, bpm.
 * @returns {{ bus: AudioNode, tracks: Record<string, object>, setLayer: Function, mute: Function, duck: Function, close: Function }}
 */
export function createMixer(ctx, out, song) {
  const bus = ctx.createGain(), { room = {}, echo = {}, vol = 1 } = song.mix, beat = 60 / song.bpm; bus.gain.value = vol; const rumble = ctx.createBiquadFilter(); rumble.type = 'highpass'; rumble.frequency.value = 28; bus.connect(rumble).connect(out);
  const wet = ctx.createConvolver(), wetOut = ctx.createGain(); wet.buffer = roomBuffer(ctx, { time: room.time ?? 2.2, dark: room.dark ?? 0.55 }); wetOut.gain.value = room.vol ?? 0.9; wet.connect(wetOut).connect(bus);
  const delay = ctx.createDelay(4), back = ctx.createGain(), dull = ctx.createBiquadFilter(), echoOut = ctx.createGain(); delay.delayTime.value = Math.min(3.9, (echo.beats ?? 0.75) * beat); back.gain.value = Math.min(0.85, echo.back ?? 0.35); dull.type = 'lowpass'; dull.frequency.value = echo.cut ?? 2600; echoOut.gain.value = echo.vol ?? 0.7;
  delay.connect(dull).connect(back).connect(delay); dull.connect(echoOut).connect(bus); echoOut.connect(wet);
  const tracks = {};
  for (const [name, t] of Object.entries(song.tracks)) {
    const input = ctx.createGain(), fader = ctx.createGain(), layer = ctx.createGain(), hush = ctx.createGain(); let tail = input;
    if (t.drive) tail = tail.connect(shaper(ctx, driveCurve(t.drive))); if (t.crush) tail = tail.connect(shaper(ctx, stairCurve(t.crush)));
    if (t.low) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = t.low; tail = tail.connect(f); } if (t.high) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = t.high; tail = tail.connect(f); }
    if (t.chorus) { const d = ctx.createDelay(0.05), o = ctx.createOscillator(), g = ctx.createGain(), mix = ctx.createGain(); d.delayTime.value = 0.017; o.frequency.value = 0.6; g.gain.value = 0.004 * t.chorus; o.connect(g).connect(d.delayTime); o.start(); mix.gain.value = 0.8; const sum = ctx.createGain(); tail.connect(sum); tail.connect(d).connect(mix).connect(sum); tail = sum; tracks[name] = { stop: () => o.stop() }; }
    fader.gain.value = t.vol ?? 1; tail = tail.connect(fader).connect(hush).connect(layer); if (t.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = t.pan; tail = tail.connect(p); }
    tail.connect(bus); if (t.room) { const s = ctx.createGain(); s.gain.value = t.room; tail.connect(s).connect(wet); } if (t.echo) { const s = ctx.createGain(); s.gain.value = t.echo; tail.connect(s).connect(delay); }
    tracks[name] = { ...tracks[name], input, fader, layer, hush, level: t.layer ?? 0, duck: t.duck ?? 0, muted: false, open: 1 };
  }
  const show = (t, time, long) => { layerTo(t.layer.gain, t.muted ? 0 : t.open, time, long); };
  return {
    bus, tracks,
    /** Напряжение от 0 до 3: дорожки со слоем выше него молчат. Дробная часть приоткрывает следующий слой. */
    setLayer(v, time = ctx.currentTime, long = 1.5) { for (const t of Object.values(tracks)) { t.open = Math.max(0, Math.min(1, v - t.level + 1)); show(t, time, long); } },
    mute(name, off, time = ctx.currentTime) { tracks[name].muted = off; show(tracks[name], time, 0.05); },
    /** Удар бочки в момент t: дорожки с duck приседают и возвращаются. */
    duck(t) { for (const k of Object.values(tracks)) if (k.duck) { const g = k.hush.gain; g.setTargetAtTime(1 - k.duck, t, 0.006); g.setTargetAtTime(1, t + 0.05, beat * 0.16); } },
    /** Отключает песню от выхода и гасит вечные генераторы. */
    close() { for (const t of Object.values(tracks)) t.stop?.(); rumble.disconnect(); },
  };
}
function layerTo(param, value, time, long) { param.cancelScheduledValues(time); param.setTargetAtTime(value, time, Math.max(0.01, long / 3)); }
