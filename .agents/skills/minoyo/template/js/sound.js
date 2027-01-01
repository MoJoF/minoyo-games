// Звуки кодом, без файлов. Браузер даёт звучать только после действия игрока — для этого start().
export function createSound(set) {
  let ctx = null;
  const tone = (freq, time, type = 'square') => {
    if (!ctx || ctx.state !== 'running' || !set.sound) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.012 * set.sound, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + time);
  };
  return {
    start() { try { ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); } catch { /* без звука */ } },
    ui: () => tone(660, 0.07), step: () => tone(150, 0.05, 'triangle'), use: () => tone(440, 0.18, 'sine'),
  };
}
