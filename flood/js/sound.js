// Звуки и музыка кодом, без файлов. Браузер даёт звучать только после действия игрока — для этого start().

// Восемь тактов по восемь долей: полутоны от ля малой октавы, null — пауза.
const TUNE = [0, 7, 12, 7, 3, 7, 12, null, -2, 5, 10, 5, 2, 5, 10, null, -4, 3, 8, 3, 0, 3, 8, null, -5, 2, 7, 11, 14, 11, 7, null];
const BEAT = 0.19;

export function createSound(set) {
  let ctx = null, next = 0, beat = 0;
  const tone = (freq, time, vol, type = 'square', to = freq, at = 0) => {
    if (!ctx || ctx.state !== 'running' || !vol) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = at || ctx.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + time);
  };
  const fx = (freq, time, type, to) => tone(freq, time, 0.012 * set.sound, type, to);
  const sounds = {
    jump: () => fx(260, 0.12, 'square', 520), boost: () => fx(300, 0.22, 'square', 900), spring: () => fx(200, 0.3, 'sine', 1100),
    land: () => fx(130, 0.05, 'triangle'), coin: () => { fx(990, 0.07, 'square'); fx(1480, 0.16, 'square'); }, crumble: () => fx(150, 0.35, 'sawtooth', 50),
    bubble: () => fx(500, 0.4, 'sine', 120), rescue: () => fx(330, 0.35, 'triangle', 990), over: () => fx(300, 0.9, 'sawtooth', 60), ui: () => fx(660, 0.06, 'square'),
  };
  return {
    start() { try { ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); } catch { /* без звука */ } },
    play: (name) => sounds[name]?.(),
    /** Раз в кадр, пока идёт забег: заказывает ноты чуть наперёд. */
    music() {
      if (!ctx || ctx.state !== 'running') return;
      if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
      while (next < ctx.currentTime + 0.2) {
        const note = TUNE[beat % TUNE.length];
        if (note !== null) tone(220 * 2 ** (note / 12), BEAT * 0.9, 0.006 * set.music, 'triangle', undefined, next);
        if (beat % 8 === 0) tone(55 * 2 ** (TUNE[beat % TUNE.length] / 12) * 2, BEAT * 3.5, 0.008 * set.music, 'sine', undefined, next);
        beat++; next += BEAT;
      }
    },
  };
}
