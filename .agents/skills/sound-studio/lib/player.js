// Проигрыватель для игры: песни по кругу, плавная смена, напряжение по слоям, короткие вставки поверх.
// Ноты ставятся в очередь на секунду вперёд, поэтому подвисший кадр музыку не рвёт.
import { createMixer } from './mixer.js';
import { playEvent } from './render.js';
import { compileSong } from './score.js';

const AHEAD = 1.2, TICK = 200;

/**
 * @param {AudioContext} ctx - Живой контекст. Его создают и будят только после действия игрока.
 * @param {AudioNode} out - Куда играть: обычно ползунок громкости музыки.
 * @returns {object} Методы описаны внутри.
 */
export function createPlayer(ctx, out) {
  let now = null, timer = 0, layer = 3; const dying = new Set(), ready = new Map();
  const built = (song) => { if (!ready.has(song)) ready.set(song, compileSong(song)); return ready.get(song); };
  function open(song, { fade, once, vol = 1 }) {
    const s = built(song), gain = ctx.createGain(), t = ctx.currentTime; gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(vol, t + Math.max(0.02, fade)); gain.connect(out);
    const mixer = createMixer(ctx, gain, s); mixer.setLayer(layer, t, 0.01); return { song, s, gain, mixer, start: t + 0.08, i: 0, once, done: false };
  }
  function close(p, fade) { if (!p || p.closing) return; p.closing = true; const t = ctx.currentTime; p.gain.gain.cancelScheduledValues(t); p.gain.gain.setTargetAtTime(0.0001, t, Math.max(0.01, fade / 4)); dying.add(p); setTimeout(() => { p.mixer.close(); p.gain.disconnect(); dying.delete(p); }, (fade + 0.3) * 1000); }
  function feed(p) {
    const { s } = p, until = ctx.currentTime + AHEAD; if (p.done) return;
    for (let guard = 0; guard < 5000; guard++) {
      if (p.i >= s.events.length) { if (s.loopFrom === null || p.once) { p.done = true; p.ends = p.start + s.seconds; return; } p.start += s.seconds - s.loopFrom; p.i = s.events.findIndex((e) => e.t >= s.loopFrom - 1e-6); }
      const e = s.events[p.i], at = p.start + e.t; if (at > until) return; if (at > ctx.currentTime - 0.05) playEvent(ctx, p.mixer, s, e, Math.max(at, ctx.currentTime)); p.i++;
    }
  }
  const tick = () => { if (ctx.state !== 'running') return; if (now) { feed(now); if (now.done && ctx.currentTime > now.ends + 2) { const { then } = now; close(now, 1); now = null; if (then) then(); } } };
  const watch = () => { timer ||= setInterval(tick, TICK); tick(); };
  const self = {
    /** Играет песню по кругу. Та же песня не начинается заново. fade это секунды перехода; once играет один раз; then зовётся в конце. */
    play(song, { fade = 1.5, once = false, vol = 1, then = null } = {}) { if (now?.song === song && !now.closing) return; if (now) close(now, fade); now = open(song, { fade: now ? fade : Math.min(fade, 0.4), once, vol }); now.then = then; watch(); },
    stop(fade = 1) { if (now) close(now, fade); now = null; clearInterval(timer); timer = 0; },
    /** Напряжение от 0 до 3: какие слои слышно. Меняется плавно, песня не сбивается. */
    tension(v, long = 2) { layer = v; now?.mixer.setLayer(v, ctx.currentTime, long); },
    mute(name, off) { now?.mixer.mute(name, off); },
    /** Громкость одной дорожки: для пульта и для сцен, где инструмент уходит. */
    level(name, vol) { if (now?.mixer.tracks[name]) now.mixer.tracks[name].fader.gain.setTargetAtTime(vol, ctx.currentTime, 0.05); },
    /** Где сейчас песня: секунды от начала с учётом круга; нужно пульту. */
    get time() { if (!now) return 0; const t = ctx.currentTime - now.start; return t < 0 && now.s.loopFrom !== null ? t + now.s.seconds - now.s.loopFrom : t; },
    get song() { return now?.song ?? null; }, get playing() { return !!now; },
    /** Перейти к секунде: песня продолжит оттуда. */
    seek(t) { if (!now) return; const { song, once } = now; close(now, 0.1); now = open(song, { fade: 0.05, once }); now.start -= t; now.i = Math.max(0, now.s.events.findIndex((e) => e.t >= t - 1e-6)); tick(); },
  };
  return self;
}
