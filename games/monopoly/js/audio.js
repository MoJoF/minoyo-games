/* ============================================================================
   МОНОПОЛИЯ — музыка lo-fi и звуковые эффекты (Web Audio)
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { invalidate } from './state.js';
/* ---------------------------- relaxing lo-fi music ---------------------------- */
export const Lofi = (() => {
  let ac = null, master = null, musicGain = null, reverb = null, revSend = null;
  let delayIn = null, delayWet = null, epFilter = null, drumFilter = null;
  let noiseBuf = null, vinylBuf = null;
  let timer = null, running = false, step = 0, nextTime = 0, vinylSrc = null;

  const BPM = 102, STEP = 60 / BPM / 2;              // бодрее: одна восьмая ≈ 0.294 с
  const BARS = [
    { bass: 38, chord: [50, 53, 57, 60, 64] },       // Dm9
    { bass: 43, chord: [55, 59, 62, 65, 69] },       // G9
    { bass: 36, chord: [48, 52, 55, 59, 62] },       // Cmaj9
    { bass: 45, chord: [57, 60, 64, 67, 71] },       // Am9
    { bass: 38, chord: [50, 53, 57, 60, 64] },       // Dm9
    { bass: 43, chord: [55, 59, 62, 65, 69] },       // G9
    { bass: 36, chord: [48, 52, 55, 59, 62] },       // Cmaj9
    { bass: 41, chord: [53, 57, 60, 64, 67] },       // Fmaj9
  ];
  const ARP_A = [[0, 0, .85], [1, 2, .45], [2, 1, .6], [3, 3, .5], [4, 2, .65], [5, 4, .55], [6, 3, .6], [7, 1, .4]];
  const ARP_B = [[0, 0, .8], [1, 3, .42], [2, 2, .55], [4, 1, .58], [5, 4, .52], [6, 3, .5], [7, 2, .4]];
  const MELODY = [
    [[0, 74], [2, 77], [4, 81], [6, 79]],           // Dm9
    [[0, 74], [2, 79], [4, 78], [6, 74]],           // G9
    [[0, 76], [2, 79], [3, 81], [4, 84], [6, 79]],  // Cmaj9
    [[0, 81], [2, 79], [4, 76], [5, 72]],           // Am9
    [[0, 77], [2, 81], [4, 84], [6, 81]],           // Dm9
    [[0, 79], [2, 78], [4, 74], [6, 79]],           // G9
    [[0, 84], [2, 83], [4, 79], [5, 76], [6, 79]],  // Cmaj9
    [[0, 81], [2, 77], [4, 76], [6, 72]],           // Fmaj9
  ];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function makeReverb() {
    const sr = ac.sampleRate, len = Math.floor(sr * 2.6), buf = ac.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len, decay = Math.pow(1 - t, 2.7), n = Math.random() * 2 - 1;
        prev = prev * 0.62 + n * 0.38;
        d[i] = prev * decay;
      }
    }
    return buf;
  }
  function makeNoise(sec, hiss, popProb, popAmp) {
    const sr = ac.sampleRate, len = Math.floor(sr * sec), buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      let v = (Math.random() * 2 - 1) * hiss;
      if (popProb && Math.random() < popProb) v += (Math.random() * 2 - 1) * popAmp;
      d[i] = v;
    }
    return buf;
  }

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ac = new AC(); } catch (e) { return false; }
    master = ac.createGain(); master.gain.value = 0.9;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 3; comp.attack.value = 0.006; comp.release.value = 0.24;
    master.connect(comp); comp.connect(ac.destination);

    musicGain = ac.createGain(); musicGain.gain.value = 0.0001; musicGain.connect(master);

    reverb = ac.createConvolver(); reverb.buffer = makeReverb();
    const revOut = ac.createGain(); revOut.gain.value = 0.62; reverb.connect(revOut); revOut.connect(musicGain);
    revSend = ac.createGain(); revSend.gain.value = 1; revSend.connect(reverb);

    const delay = ac.createDelay(1.2); delay.delayTime.value = 0.39;
    const fb = ac.createGain(); fb.gain.value = 0.34; delay.connect(fb); fb.connect(delay);
    delayIn = ac.createGain(); delayIn.gain.value = 1; delayIn.connect(delay);
    delay.connect(reverb);
    delayWet = ac.createGain(); delayWet.gain.value = 0.28; delay.connect(delayWet); delayWet.connect(musicGain);

    epFilter = ac.createBiquadFilter(); epFilter.type = 'lowpass'; epFilter.frequency.value = 1550; epFilter.Q.value = 0.4;
    const epGain = ac.createGain(); epGain.gain.value = 0.9; epFilter.connect(epGain); epGain.connect(musicGain);
    const epRev = ac.createGain(); epRev.gain.value = 0.38; epFilter.connect(epRev); epRev.connect(revSend);

    drumFilter = ac.createBiquadFilter(); drumFilter.type = 'lowpass'; drumFilter.frequency.value = 5200;
    const drumGain = ac.createGain(); drumGain.gain.value = 0.85;
    drumFilter.connect(drumGain); drumGain.connect(musicGain);
    const drumRev = ac.createGain(); drumRev.gain.value = 0.08; drumFilter.connect(drumRev); drumRev.connect(revSend);

    noiseBuf = makeNoise(1.2, 1, 0, 0);
    return true;
  }

  function epNote(t, midi, vel, dur) {
    const f = mtof(midi);
    const g = ac.createGain(); g.connect(epFilter);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel * 0.15, t + 0.018);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vel * 0.07), t + 0.32);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const voices = [['sine', 0, -4, 1], ['triangle', 0, 5, 0.32], ['sine', 12, 3, 0.1]];
    for (const v of voices) {
      const o = ac.createOscillator();
      o.type = v[0]; o.frequency.value = f * Math.pow(2, v[1] / 12); o.detune.value = v[2];
      const og = ac.createGain(); og.gain.value = v[3];
      o.connect(og); og.connect(g);
      o.start(t); o.stop(t + dur + 0.06);
    }
  }
  function padNote(t, midi, vel, dur) {
    const f = mtof(midi);
    const g = ac.createGain(); g.connect(epFilter);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel * 0.05, t + 0.7);
    g.gain.setValueAtTime(vel * 0.05, Math.max(t + 0.71, t + dur - 1.0));
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = -6;
    o.connect(g); o.start(t); o.stop(t + dur + 0.05);
    const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.003;
    const g2 = ac.createGain(); g2.gain.value = 0.2; o2.connect(g2); g2.connect(g);
    o2.start(t); o2.stop(t + dur + 0.05);
  }
  function bass(t, midi, vel, dur) {
    const f = mtof(midi);
    const g = ac.createGain(); g.connect(musicGain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel * 0.26, t + 0.035);
    g.gain.setValueAtTime(vel * 0.26 * 0.85, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g);
    const o2 = ac.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f;
    const g2 = ac.createGain(); g2.gain.value = 0.22; o2.connect(g2); g2.connect(g);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function kick(t, vel) {
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel * 0.42, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(drumFilter); o.start(t); o.stop(t + 0.34);
  }
  function snare(t, vel) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 0.8;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel * 0.16, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(bp); bp.connect(g); g.connect(drumFilter);
    src.start(t, Math.random() * 0.5, 0.25);
    const o = ac.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.1);
    const g2 = ac.createGain();
    g2.gain.setValueAtTime(vel * 0.12, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g2); g2.connect(drumFilter); o.start(t); o.stop(t + 0.13);
  }
  function hat(t, vel) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6500;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel * 0.075, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(hp); hp.connect(g); g.connect(drumFilter);
    src.start(t, Math.random() * 0.5, 0.09);
  }
  function melody(t, midi, vel) {
    const f = mtof(midi);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel * 0.14, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g);
    const o2 = ac.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2; o2.detune.value = 4;
    const g2 = ac.createGain(); g2.gain.value = 0.12; o2.connect(g2); g2.connect(g);
    g.connect(musicGain); g.connect(revSend); g.connect(delayIn);
    o.start(t); o2.start(t); o.stop(t + 1.6); o2.stop(t + 1.6);
  }
  function startVinyl() {
    if (!vinylBuf) vinylBuf = makeNoise(3.5, 0.05, 0.00028, 0.65);
    vinylSrc = ac.createBufferSource(); vinylSrc.buffer = vinylBuf; vinylSrc.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 140;
    const vg = ac.createGain(); vg.gain.value = 0.0001;
    vinylSrc.connect(lp); lp.connect(hp); hp.connect(vg); vg.connect(musicGain);
    vinylSrc.start();
    vg.gain.setTargetAtTime(0.55, ac.currentTime, 0.5);
  }
  function scheduleStep(s, t) {
    const beat = s % 8, bar = Math.floor(s / 8), B = BARS[bar];
    const ts = t + ((s % 2 === 1) ? STEP * 0.09 : 0);
    const arp = (bar % 2 === 0) ? ARP_A : ARP_B;
    for (const a of arp) if (a[0] === beat) epNote(ts, B.chord[a[1]], a[2], 2.35);
    if (beat === 0) {
      for (const n of B.chord) padNote(t, n, 0.55, STEP * 8 + 0.4);
      bass(t, B.bass, 0.95, STEP * 7.6);
      bass(t + STEP * 4, B.bass + ((bar % 4 === 3) ? 7 : 0), 0.55, STEP * 3.7);
    }
    const kicks = (bar % 4 === 3) ? [0, 3] : [0, 3, 5];
    if (kicks.indexOf(beat) >= 0) kick(ts, beat === 0 ? 0.95 : 0.6);
    if (beat === 2 || beat === 6) snare(ts, beat === 2 ? 0.62 : 0.55);
    hat(ts, [0.55, 0.24, 0.42, 0.24, 0.48, 0.24, 0.42, 0.3][beat]);
    if (beat === 7 && bar % 2 === 1) hat(ts + STEP * 0.5, 0.26);
    for (const m of (MELODY[bar] || [])) if (m[0] === beat) melody(ts, m[1], 0.6);
  }
  function scheduler() {
    if (!running || !ac) return;
    while (nextTime < ac.currentTime + 0.2) {
      scheduleStep(step, nextTime);
      step = (step + 1) % (8 * BARS.length);
      nextTime += STEP;
    }
  }
  function start() {
    if (!ac && !init()) return;
    if (running) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    running = true;
    step = 0; nextTime = ac.currentTime + 0.12;
    musicGain.gain.cancelScheduledValues(ac.currentTime);
    musicGain.gain.setValueAtTime(0.0001, ac.currentTime);
    musicGain.gain.setTargetAtTime(0.62, ac.currentTime, 0.5);
    startVinyl();
    scheduler();
    timer = setInterval(scheduler, 35);
  }
  function stop() {
    if (!running) return;
    running = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (ac) {
      musicGain.gain.cancelScheduledValues(ac.currentTime);
      musicGain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.12);
      const vs = vinylSrc; vinylSrc = null;
      if (vs) { try { vs.stop(ac.currentTime + 0.7); } catch (e) { /* ignore */ } }
    }
  }
  return { start, stop, isRunning: () => running, state: () => (ac ? ac.state : 'none'), step: () => step };
})();

export function ensureMusic() { if (musicOn && !Lofi.isRunning()) Lofi.start(); }
export function toggleMusic() {
  musicOn = !musicOn;
  if (musicOn) Lofi.start(); else Lofi.stop();
  invalidate();
}

/* ---------------------------- ui sounds ---------------------------- */
export const Sfx = (() => {
  let ac = null;
  const counts = { click: 0, dice: 0, step: 0 };
  function audio() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ac = new AC(); } catch (e) { return null; }
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  /* короткий щелчок на каждое нажатие кнопки */
  function click() {
    counts.click += 1;
    const a = audio();
    if (!a) return;
    try {
      const t = a.currentTime;
      const o = a.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(1180, t);
      o.frequency.exponentialRampToValueAtTime(540, t + 0.055);
      const f = a.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 3400;
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.075, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      o.connect(f); f.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + 0.11);
    } catch (e) { /* звук не критичен */ }
  }
  /* бросок кубиков: шуршание + несколько «шлепков» по столу */
  function dice() {
    counts.dice += 1;
    const a = audio();
    if (!a) return;
    try {
      const t0 = a.currentTime;
      const sr = a.sampleRate, len = Math.floor(sr * 0.65);
      const buf = a.createBuffer(1, len, sr), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.7);
      }
      const src = a.createBufferSource(); src.buffer = buf;
      const bp = a.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 0.8;
      const g = a.createGain(); g.gain.value = 0.35;
      src.connect(bp); bp.connect(g); g.connect(a.destination);
      src.start(t0);
      for (let k = 0; k < 7; k++) {
        const t = t0 + 0.03 + Math.random() * 0.5;
        const o = a.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(240 + Math.random() * 430, t);
        o.frequency.exponentialRampToValueAtTime(90, t + 0.07);
        const og = a.createGain();
        og.gain.setValueAtTime(0.0001, t);
        og.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        o.connect(og); og.connect(a.destination);
        o.start(t); o.stop(t + 0.12);
      }
    } catch (e) { /* ignore */ }
  }
  /* мягкий тик: фишка сделала шаг по клетке */
  function step() {
    counts.step += 1;
    const a = audio();
    if (!a) return;
    try {
      const t = a.currentTime;
      /* короткий шуршящий «шаг» */
      const sr = a.sampleRate, len = Math.floor(sr * 0.06);
      const buf = a.createBuffer(1, len, sr), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const k = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 2.6) * (0.55 + 0.45 * Math.cos(k * 21));
      }
      const src = a.createBufferSource(); src.buffer = buf;
      const bp = a.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 680 + (counts.step % 4) * 95; bp.Q.value = 1.1;
      const g = a.createGain(); g.gain.value = 0.55;
      src.connect(bp); bp.connect(g); g.connect(a.destination);
      src.start(t);
      /* лёгкий низкий «удар» каблучка */
      const o = a.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(155, t);
      o.frequency.exponentialRampToValueAtTime(72, t + 0.045);
      const og = a.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.05, t + 0.006);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      o.connect(og); og.connect(a.destination);
      o.start(t); o.stop(t + 0.08);
    } catch (e) { /* звук не критичен */ }
  }
  return { click, dice, step, counts: () => ({ ...counts }), state: () => (ac ? ac.state : 'none') };
})();

