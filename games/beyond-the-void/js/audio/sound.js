// Звуки интерфейса кодом, без файлов. Браузер даёт звучать только после действия игрока: для этого start().
export function createSound(set) {
  let ctx = null;
  const tone = (freq, time, loud) => {
    if (!ctx || ctx.state !== 'running' || !set.sound) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * set.sound, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + time); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + time);
  };
  return {
    start() { try { ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); } catch { /* звука в этом браузере нет */ } },
    move: () => tone(520, 0.05, 0.006), use: () => tone(780, 0.12, 0.01), back: () => tone(390, 0.12, 0.009),
  };
}
