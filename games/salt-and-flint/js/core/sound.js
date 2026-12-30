// Звуки кодом, без файлов. Браузер даёт звучать только после действия игрока: для этого start().
export function createSound(set) {
  let ctx = null, noise = null; const last = {};
  /** Не чаще раза в gap миллисекунд: в большой схватке сотня ударов не должна греметь разом. */
  const ready = (name, gap) => { if (!ctx || ctx.state !== 'running' || !set.sound) return false; const now = performance.now(); if (now - (last[name] ?? -1e9) < gap) return false; last[name] = now; return true; };
  function tone(freq, time, { type = 'triangle', to = freq, vol = 1, delay = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay; o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.014 * set.sound * vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + time); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + time);
  }
  function hiss(time, freq, vol = 1) {
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; g.gain.setValueAtTime(0.02 * set.sound * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time); s.connect(f).connect(g).connect(ctx.destination); s.start(t, Math.random() * 0.2, time);
  }
  const play = (name, gap, fn) => () => { if (ready(name, gap)) fn(); };
  return {
    start() { try { ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch { /* без звука */ } },
    ui: play('ui', 40, () => tone(520, 0.06)), select: play('select', 80, () => { tone(392, 0.08); tone(523, 0.1, { delay: 0.05 }); }), order: play('order', 80, () => { tone(294, 0.09, { type: 'square', vol: 0.5 }); tone(440, 0.12, { delay: 0.07 }); }),
    refuse: play('refuse', 250, () => tone(170, 0.16, { type: 'square', vol: 0.5, to: 120 })), place: play('place', 80, () => { hiss(0.12, 500, 1.5); tone(140, 0.12, { to: 90, vol: 1.4 }); }), built: play('built', 300, () => { tone(330, 0.12); tone(440, 0.12, { delay: 0.1 }); tone(554, 0.2, { delay: 0.2 }); }),
    hit: play('hit', 90, () => { hiss(0.06, 2600, 0.9); tone(900, 0.05, { type: 'square', to: 500, vol: 0.25 }); }), thud: play('thud', 140, () => { hiss(0.1, 320, 1.6); tone(110, 0.1, { to: 60, vol: 1.2 }); }), shot: play('shot', 110, () => hiss(0.09, 1500, 0.6)),
    fall: play('fall', 160, () => tone(220, 0.25, { to: 90 })), crash: play('crash', 300, () => { hiss(0.45, 260, 3); tone(80, 0.5, { to: 35, vol: 1.6 }); }), horn: play('horn', 1500, () => { tone(196, 0.5, { type: 'sawtooth', vol: 0.5 }); tone(147, 0.9, { type: 'sawtooth', vol: 0.5, delay: 0.45 }); }),
    win: play('win', 2000, () => [392, 494, 587, 784].forEach((f, i) => tone(f, 0.4, { delay: i * 0.16 }))), lose: play('lose', 2000, () => [330, 294, 247, 196].forEach((f, i) => tone(f, 0.5, { delay: i * 0.22 }))),
  };
}
