// Рисует песню целиком в OfflineAudioContext: для файла WAV, для замеров и для прослушивания без задержек.
import { drumSound, KIT_LEVEL } from './drums.js';
import { INSTRUMENTS } from './instruments.js';
import { createMaster, createMixer } from './mixer.js';
import { compileSong } from './score.js';
import { playBuffer, playNote } from './synth.js';

const kits = new WeakMap();
/** Буфер ударного: считается один раз на контекст. */
export function drumBuffer(ctx, kit, name) {
  let own = kits.get(ctx); if (!own) kits.set(ctx, own = new Map()); const key = `${kit}/${name}`;
  if (!own.has(key)) { const data = drumSound(kit, name, ctx.sampleRate), b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.getChannelData(0).set(data); own.set(key, b); } return own.get(key);
}

/** Ставит одно событие партитуры в очередь. at это время контекста. */
export function playEvent(ctx, mixer, song, e, at) {
  const track = song.tracks[e.track], out = mixer.tracks[e.track].input;
  if (e.drum) { playBuffer(ctx, out, drumBuffer(ctx, track.kit, e.drum), at, { vol: e.vel * KIT_LEVEL[track.kit] }); if (e.drum === 'kick') mixer.duck(at); } else playNote(ctx, out, INSTRUMENTS[track.play], e, at);
}

/**
 * Рисует песню.
 * @param {object} song - Песня в записи score.js.
 * @param {object} [o] - { rate частота, layer напряжение от 0 до 3, only список дорожек, from и to секунды, tail сколько секунд дозвучать }.
 * @returns {Promise<AudioBuffer>} Готовый звук, два канала.
 */
export async function renderSong(song, { rate = 44100, layer = 3, only = null, from = 0, to = null, tail = 3 } = {}) {
  const s = compileSong(song), end = to ?? s.seconds, long = end - from + tail, ctx = new OfflineAudioContext(2, Math.ceil(long * rate), rate), master = createMaster(ctx), mixer = createMixer(ctx, master.input, s); mixer.setLayer(layer, 0, 0.001); if (only) for (const name of Object.keys(s.tracks)) if (!only.includes(name)) mixer.mute(name, true, 0);
  // звуковые узлы создаём порциями: у длинной песни их десятки тысяч, и все сразу занимают лишнюю память
  const list = s.events.filter((e) => e.t >= from - 1e-6 && e.t < end), step = 4; let i = 0; const feed = (until) => { while (i < list.length && list[i].t - from < until) { playEvent(ctx, mixer, s, list[i], list[i].t - from + 0.02); i++; } }; feed(step * 1.5);
  for (let t = step; t < long; t += step) ctx.suspend(t).then(() => { feed(t + step * 1.5); ctx.resume(); });
  return ctx.startRendering();
}

/**
 * Кодирует звук в WAV, 16 бит.
 * @param {Float32Array[]} channels - Каналы.
 * @param {number} rate - Частота.
 * @returns {Uint8Array} Файл целиком.
 */
export function toWav(channels, rate) {
  const n = channels[0].length, c = channels.length, b = new DataView(new ArrayBuffer(44 + n * c * 2)), text = (at, s) => [...s].forEach((ch, i) => b.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF'); b.setUint32(4, 36 + n * c * 2, true); text(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, c, true); b.setUint32(24, rate, true); b.setUint32(28, rate * c * 2, true); b.setUint16(32, c * 2, true); b.setUint16(34, 16, true); text(36, 'data'); b.setUint32(40, n * c * 2, true);
  for (let i = 0, at = 44; i < n; i++) for (const ch of channels) { b.setInt16(at, Math.max(-1, Math.min(1, ch[i])) * 32767, true); at += 2; } return new Uint8Array(b.buffer);
}
