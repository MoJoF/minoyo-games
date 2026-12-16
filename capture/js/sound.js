// --- ЗВУК: всё синтезируется Web Audio, без файлов ---
// Выстрелы — шум + низкий «удар», попадания — металлический звон, взрывы — шум с падающим фильтром.
// Громкость и панорама зависят от того, где звук относительно игрока.
import { game } from "./state.js";

const STORAGE_KEY = "capture.sound";
const LEVELS_KEY = "capture.volume";

let context = null;
let master = null;
let effectsBus = null; // выстрелы, взрывы, интерфейс
let musicBus = null; // фоновая музыка (js/music.js)
let noiseBuffer = null;
let enabled = localStorage.getItem(STORAGE_KEY) !== "off";
const lastPlayed = new Map();
const listeners = new Set();
// Громкость эффектов и музыки отдельно, 0…1. Кнопка «Звук» глушит всё сразу поверх них.
const levels = loadLevels();
const levelListeners = new Set();

function loadLevels() {
  const clamp = (value, fallback) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback);
  try {
    const saved = JSON.parse(localStorage.getItem(LEVELS_KEY) || "{}") || {};
    return { effects: clamp(saved.effects, 1), music: clamp(saved.music, 0.7) };
  } catch (error) {
    return { effects: 1, music: 0.7 };
  }
}

export function initAudio() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return;
  if (!context) {
    context = new AudioContextConstructor();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 4;
    master = context.createGain();
    master.gain.value = enabled ? 0.9 : 0;
    master.connect(compressor);
    compressor.connect(context.destination);
    effectsBus = context.createGain();
    effectsBus.gain.value = levels.effects;
    effectsBus.connect(master);
    musicBus = context.createGain();
    musicBus.gain.value = levels.music;
    musicBus.connect(master);
    noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
  }
  if (context.state === "suspended") context.resume().catch(() => {});
}

// Сирена тревоги (финал «Завода»): воет, пока game.alarm, — пила, высота качается вверх-вниз раз в SIREN_CYCLE с
// (в такт с красным светом, render.js). Идёт по каналу эффектов. Зовётся раз в кадр (main.js).
export const SIREN_CYCLE = 1.8;
let siren = null;
export function updateSiren() {
  const want = Boolean(game.alarm) && game.phase === "running" && context && context.state === "running";
  if (want && !siren) {
    const now = context.currentTime;
    const osc = context.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 640;
    const lfo = context.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 1 / SIREN_CYCLE;
    const depth = context.createGain();
    depth.gain.value = 240;
    lfo.connect(depth);
    depth.connect(osc.frequency);
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1700;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.5);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(effectsBus);
    osc.start(now);
    lfo.start(now);
    siren = { osc, lfo, gain };
  } else if (!want && siren) {
    const { osc, lfo, gain } = siren;
    siren = null;
    if (!context) return;
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    osc.stop(now + 0.45);
    lfo.stop(now + 0.45);
  }
}

// Для фоновой музыки (js/music.js): общий контекст, свой канал музыки (кнопка «Звук» глушит и его) и шум.
export function audioOut() {
  return context ? { context, master: musicBus, noiseBuffer } : null;
}

export function getVolume(kind) {
  return levels[kind];
}

// kind — "effects" или "music", value — 0…1. Сохраняется в localStorage.
export function setVolume(kind, value) {
  if (!(kind in levels)) return;
  levels[kind] = Math.max(0, Math.min(1, Number(value) || 0));
  localStorage.setItem(LEVELS_KEY, JSON.stringify(levels));
  const bus = kind === "music" ? musicBus : effectsBus;
  if (bus && context) bus.gain.setTargetAtTime(levels[kind], context.currentTime, 0.03);
  levelListeners.forEach((listener) => listener(kind, levels[kind]));
}

export function onVolumeChange(listener) {
  levelListeners.add(listener);
}

export function isSoundEnabled() {
  return enabled;
}

export function setSoundEnabled(value) {
  enabled = value;
  localStorage.setItem(STORAGE_KEY, value ? "on" : "off");
  if (master && context) master.gain.setTargetAtTime(value ? 0.9 : 0, context.currentTime, 0.02);
  listeners.forEach((listener) => listener(enabled));
}

export function onSoundChange(listener) {
  listeners.add(listener);
}

function output(volume, pan) {
  const gain = context.createGain();
  gain.gain.value = volume;
  if (context.createStereoPanner && pan) {
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    gain.connect(panner);
    panner.connect(effectsBus);
  } else {
    gain.connect(effectsBus);
  }
  return gain;
}

function tone(destination, { type = "sine", from, to = from, duration, volume = 0.2, delay = 0, attack = 0.005, detune = 0 }) {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.detune.value = detune;
  oscillator.frequency.setValueAtTime(from, start);
  if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
  return oscillator;
}

function noise(destination, { duration, volume = 0.2, delay = 0, filter = "lowpass", from = 2000, to = from, q = 0.8, attack = 0.003 }) {
  const start = context.currentTime + delay;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  const biquad = context.createBiquadFilter();
  biquad.type = filter;
  biquad.Q.value = q;
  biquad.frequency.setValueAtTime(from, start);
  if (to !== from) biquad.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(biquad);
  biquad.connect(gain);
  gain.connect(destination);
  source.start(start, Math.random() * 0.5);
  source.stop(start + duration + 0.02);
}

const jitter = (value, amount) => value * (1 + (Math.random() * 2 - 1) * amount);

const SOUNDS = {
  // --- прототипы новых пушек (полигон) ---
  scatterShot(out) {
    noise(out, { duration: 0.22, volume: 0.7, from: 3200, to: 300 });
    noise(out, { duration: 0.09, volume: 0.3, filter: "highpass", from: 2400, q: 0.6 });
    tone(out, { type: "sine", from: jitter(120, 0.05), to: 40, duration: 0.2, volume: 0.65 });
  },
  mortarShot(out) {
    tone(out, { type: "sine", from: jitter(90, 0.05), to: 34, duration: 0.3, volume: 0.75 });
    noise(out, { duration: 0.25, volume: 0.35, from: 900, to: 120 });
    // свист летящей мины
    tone(out, { type: "sine", from: 1400, to: 520, duration: 1.0, volume: 0.035, delay: 0.12, attack: 0.2 });
  },
  flame(out) {
    noise(out, { duration: 0.16, volume: 0.22, filter: "bandpass", from: jitter(600, 0.15), q: 0.7, attack: 0.02 });
    noise(out, { duration: 0.12, volume: 0.08, filter: "highpass", from: 3000, q: 0.5 });
  },
  bouncerShot(out) {
    tone(out, { type: "triangle", from: jitter(520, 0.05), to: 260, duration: 0.12, volume: 0.16 });
    noise(out, { duration: 0.08, volume: 0.25, from: 2600, to: 600 });
  },
  bounce(out) {
    const pitch = jitter(1500, 0.12);
    tone(out, { type: "sine", from: pitch, to: pitch * 1.3, duration: 0.12, volume: 0.09 });
    tone(out, { type: "triangle", from: pitch * 2.1, duration: 0.08, volume: 0.04 });
  },
  rocketShot(out) {
    noise(out, { duration: 0.45, volume: 0.3, filter: "bandpass", from: 500, to: 1800, q: 0.9, attack: 0.04 });
    tone(out, { type: "sawtooth", from: 90, to: 160, duration: 0.3, volume: 0.05 });
  },
  lockOn(out) {
    for (let index = 0; index < 3; index += 1) tone(out, { type: "square", from: 1760, duration: 0.05, volume: 0.05, delay: index * 0.08 });
  },
  teslaZap(out) {
    noise(out, { duration: 0.18, volume: 0.32, filter: "highpass", from: 1800, q: 0.7 });
    tone(out, { type: "sawtooth", from: jitter(220, 0.1), to: 90, duration: 0.18, volume: 0.09 });
    tone(out, { type: "square", from: 3200, to: 900, duration: 0.07, volume: 0.03 });
  },
  teslaFizzle(out) {
    noise(out, { duration: 0.1, volume: 0.12, filter: "highpass", from: 2400, q: 0.6 });
  },
  smokeShot(out) {
    noise(out, { duration: 0.16, volume: 0.55, from: 2400, to: 260 });
    tone(out, { type: "sine", from: jitter(150, 0.06), to: 48, duration: 0.16, volume: 0.6 });
    tone(out, { type: "square", from: jitter(320, 0.06), to: 120, duration: 0.05, volume: 0.06 });
  },
  tweensShot(out) {
    const pitch = jitter(980, 0.1);
    tone(out, { type: "square", from: pitch, to: pitch * 0.45, duration: 0.06, volume: 0.07 });
    noise(out, { duration: 0.035, volume: 0.18, filter: "bandpass", from: 3200, q: 1.4 });
  },
  // Пулемёт: сухой короткий треск (звучит часто, поэтому тихий и дешёвый) и вой раскрутки стволов
  shredderShot(out) {
    noise(out, { duration: 0.045, volume: 0.22, filter: "bandpass", from: jitter(2300, 0.15), q: 1.1 });
    tone(out, { type: "square", from: jitter(210, 0.08), to: 90, duration: 0.04, volume: 0.07 });
  },
  shredderSpin(out) {
    tone(out, { type: "sawtooth", from: 70, to: 260, duration: 0.85, volume: 0.05, attack: 0.15 });
    tone(out, { type: "triangle", from: 140, to: 520, duration: 0.85, volume: 0.06, attack: 0.2 });
    noise(out, { duration: 0.8, volume: 0.05, filter: "bandpass", from: 600, to: 2200, q: 2, attack: 0.2 });
  },
  // Дроны-помощники: «Оса» — тонкий щелчок, «Светлячок» — мягкий двойной перезвон
  droneShot(out) {
    tone(out, { type: "square", from: jitter(1500, 0.08), to: 700, duration: 0.05, volume: 0.045 });
    noise(out, { duration: 0.03, volume: 0.09, filter: "highpass", from: 3500 });
  },
  droneIntercept(out) {
    tone(out, { type: "sawtooth", from: 2400, to: 600, duration: 0.12, volume: 0.06 });
    noise(out, { duration: 0.14, volume: 0.16, filter: "bandpass", from: 1800, to: 500, q: 1.2 });
  },
  // Ворота завода разъезжаются: гул мотора и лязг
  gateOpen(out) {
    tone(out, { type: "sawtooth", from: 70, to: 110, duration: 0.9, volume: 0.07, attack: 0.1 });
    noise(out, { duration: 0.6, volume: 0.1, filter: "bandpass", from: 400, to: 900, q: 2 });
    tone(out, { type: "square", from: 300, to: 240, duration: 0.18, volume: 0.04, delay: 0.75 });
  },
  // Удар заводского пресса: глухой низкий бум и звон металла
  pressSlam(out) {
    tone(out, { type: "sine", from: 110, to: 38, duration: 0.45, volume: 0.32 });
    noise(out, { duration: 0.22, volume: 0.28, filter: "lowpass", from: 900, to: 120 });
    tone(out, { type: "square", from: 620, to: 560, duration: 0.3, volume: 0.035, delay: 0.02 });
  },
  droneHeal(out) {
    tone(out, { type: "sine", from: 880, duration: 0.18, volume: 0.09 });
    tone(out, { type: "sine", from: 1320, duration: 0.24, volume: 0.07, delay: 0.08 });
  },
  railCharge(out) {
    const oscillator = tone(out, { type: "sine", from: 180, to: 1100, duration: 0.8, volume: 0.16, attack: 0.25 });
    tone(out, { type: "triangle", from: 360, to: 2200, duration: 0.8, volume: 0.05, attack: 0.3, detune: 9 });
    const lfo = context.createOscillator();
    const depth = context.createGain();
    lfo.frequency.value = 22;
    depth.gain.value = 40;
    lfo.connect(depth);
    depth.connect(oscillator.frequency);
    lfo.start();
    lfo.stop(context.currentTime + 0.82);
  },
  railFire(out) {
    noise(out, { duration: 0.28, volume: 0.5, filter: "highpass", from: 5000, to: 700 });
    tone(out, { type: "sawtooth", from: 1700, to: 70, duration: 0.32, volume: 0.18 });
    tone(out, { type: "sine", from: 95, to: 32, duration: 0.42, volume: 0.6 });
  },
  hit(out) {
    tone(out, { type: "sine", from: jitter(1250, 0.05), duration: 0.12, volume: 0.16 });
    tone(out, { type: "sine", from: jitter(1810, 0.05), duration: 0.09, volume: 0.1 });
    noise(out, { duration: 0.04, volume: 0.25, filter: "highpass", from: 2500 });
  },
  hurt(out) {
    tone(out, { type: "square", from: 220, to: 110, duration: 0.14, volume: 0.12 });
    noise(out, { duration: 0.12, volume: 0.35, from: 1200, to: 300 });
  },
  coverHit(out) {
    noise(out, { duration: 0.08, volume: 0.35, from: 700, to: 250 });
  },
  coverBreak(out) {
    noise(out, { duration: 0.4, volume: 0.5, from: 1500, to: 150 });
    for (let index = 0; index < 4; index += 1) {
      noise(out, { duration: 0.04, volume: 0.2, filter: "bandpass", from: jitter(900, 0.4), q: 3, delay: 0.05 + index * 0.06 });
    }
  },
  explosion(out) {
    noise(out, { duration: 0.85, volume: 0.75, from: 2600, to: 70, attack: 0.004 });
    tone(out, { type: "sine", from: 110, to: 28, duration: 0.7, volume: 0.7 });
    noise(out, { duration: 0.3, volume: 0.25, filter: "bandpass", from: 400, q: 2, delay: 0.12 });
  },
  reload(out) {
    noise(out, { duration: 0.03, volume: 0.3, filter: "bandpass", from: 2600, q: 3 });
    noise(out, { duration: 0.04, volume: 0.35, filter: "bandpass", from: 1800, q: 3, delay: 0.13 });
    tone(out, { type: "square", from: 300, duration: 0.03, volume: 0.04, delay: 0.13 });
  },
  // Порыв ветра перед бурей: длинный шум, фильтр гуляет вверх-вниз.
  wind(out) {
    noise(out, { duration: 2.4, volume: 0.35, filter: "bandpass", from: 300, to: 900, q: 0.8, attack: 0.6 });
    noise(out, { duration: 1.8, volume: 0.25, filter: "bandpass", from: 1200, to: 500, q: 1.2, delay: 0.5, attack: 0.4 });
  },
  // --- Модули ---
  dash(out) {
    noise(out, { duration: 0.22, volume: 0.4, filter: "bandpass", from: 600, to: 2400, q: 1.5 });
    tone(out, { type: "sawtooth", from: 180, to: 520, duration: 0.18, volume: 0.08 });
  },
  shieldUp(out) {
    tone(out, { type: "sine", from: 300, to: 900, duration: 0.3, volume: 0.18 });
    tone(out, { type: "triangle", from: 600, to: 1500, duration: 0.25, volume: 0.08, delay: 0.05 });
  },
  shieldHit(out) {
    tone(out, { type: "sine", from: 1300, to: 900, duration: 0.09, volume: 0.12 });
  },
  shieldBreak(out) {
    noise(out, { duration: 0.3, volume: 0.35, filter: "highpass", from: 2500 });
    tone(out, { type: "triangle", from: 1200, to: 200, duration: 0.3, volume: 0.12 });
  },
  minePlace(out) {
    noise(out, { duration: 0.06, volume: 0.35, filter: "bandpass", from: 900, q: 3 });
    tone(out, { type: "square", from: 220, duration: 0.05, volume: 0.05, delay: 0.05 });
  },
  mineArm(out) {
    tone(out, { type: "square", from: 1600, duration: 0.05, volume: 0.06 });
    tone(out, { type: "square", from: 1600, duration: 0.05, volume: 0.06, delay: 0.1 });
  },
  repair(out) {
    [520, 660, 880].forEach((frequency, index) =>
      tone(out, { type: "triangle", from: frequency, duration: 0.1, volume: 0.12, delay: index * 0.06 }));
  },
  jump(out) {
    tone(out, { type: "square", from: 180, to: 620, duration: 0.2, volume: 0.07 });
    noise(out, { duration: 0.12, volume: 0.25, filter: "lowpass", from: 600 });
  },
  land(out) {
    noise(out, { duration: 0.25, volume: 0.45, filter: "lowpass", from: 500, to: 120 });
    tone(out, { type: "sine", from: 120, to: 50, duration: 0.2, volume: 0.25 });
  },
  hookFire(out) {
    noise(out, { duration: 0.18, volume: 0.3, filter: "bandpass", from: 2400, to: 900, q: 2 });
    tone(out, { type: "sawtooth", from: 900, to: 300, duration: 0.15, volume: 0.05 });
  },
  hookHit(out) {
    tone(out, { type: "square", from: 700, to: 500, duration: 0.06, volume: 0.08 });
    noise(out, { duration: 0.08, volume: 0.3, filter: "highpass", from: 2000 });
  },
  smokePuff(out) {
    noise(out, { duration: 0.6, volume: 0.4, filter: "lowpass", from: 1200, to: 300, attack: 0.02 });
  },
  decoy(out) {
    [880, 660, 990].forEach((frequency, index) =>
      tone(out, { type: "triangle", from: frequency, duration: 0.07, volume: 0.07, delay: index * 0.05 }));
  },
  decoyPop(out) {
    tone(out, { type: "square", from: 1200, to: 200, duration: 0.18, volume: 0.07 });
    noise(out, { duration: 0.1, volume: 0.2, filter: "highpass", from: 3000 });
  },
  turretDeploy(out) {
    noise(out, { duration: 0.08, volume: 0.35, filter: "bandpass", from: 800, q: 3 });
    tone(out, { type: "square", from: 300, to: 600, duration: 0.12, volume: 0.06, delay: 0.08 });
  },
  emp(out) {
    tone(out, { type: "sawtooth", from: 60, to: 900, duration: 0.35, volume: 0.1 });
    noise(out, { duration: 0.4, volume: 0.35, filter: "bandpass", from: 400, to: 3000, q: 1.5 });
  },
  anchorDown(out) {
    noise(out, { duration: 0.12, volume: 0.4, filter: "lowpass", from: 700 });
    tone(out, { type: "square", from: 160, to: 90, duration: 0.15, volume: 0.08 });
  },
  anchorUp(out) {
    tone(out, { type: "square", from: 90, to: 200, duration: 0.15, volume: 0.07 });
  },
  overdrive(out) {
    tone(out, { type: "sawtooth", from: 200, to: 900, duration: 0.45, volume: 0.08 });
    noise(out, { duration: 0.3, volume: 0.2, filter: "bandpass", from: 1500, q: 1 });
  },
  overheat(out) {
    noise(out, { duration: 0.7, volume: 0.3, filter: "highpass", from: 3000, to: 1500, attack: 0.02 });
  },
  reloaded(out) {
    noise(out, { duration: 0.05, volume: 0.35, filter: "bandpass", from: 3400, q: 4 });
    tone(out, { type: "triangle", from: 1400, duration: 0.06, volume: 0.08, delay: 0.02 });
  },
  flagTake(out) {
    [660, 880, 1320].forEach((frequency, index) =>
      tone(out, { type: "triangle", from: frequency, duration: 0.12, volume: 0.2, delay: index * 0.07 }));
  },
  flagDrop(out) {
    tone(out, { type: "square", from: 440, to: 140, duration: 0.25, volume: 0.1 });
  },
  flagReturn(out) {
    tone(out, { type: "triangle", from: 988, duration: 0.1, volume: 0.18 });
    tone(out, { type: "triangle", from: 740, duration: 0.16, volume: 0.18, delay: 0.1 });
  },
  score(out) {
    [523, 659, 784, 1047].forEach((frequency, index) => {
      tone(out, { type: "triangle", from: frequency, duration: 0.18, volume: 0.2, delay: index * 0.09 });
      tone(out, { type: "square", from: frequency, duration: 0.1, volume: 0.04, delay: index * 0.09 });
    });
    [523, 659, 784].forEach((frequency) =>
      tone(out, { type: "triangle", from: frequency * 2, duration: 0.5, volume: 0.1, delay: 0.38 }));
  },
  enemyScore(out) {
    [392, 330, 262].forEach((frequency, index) =>
      tone(out, { type: "triangle", from: frequency, duration: 0.18, volume: 0.16, delay: index * 0.11 }));
  },
  pointCaptured(out) {
    tone(out, { type: "sine", from: 784, duration: 0.35, volume: 0.2 });
    tone(out, { type: "sine", from: 1175, duration: 0.45, volume: 0.16, delay: 0.1 });
  },
  pointLost(out) {
    tone(out, { type: "sine", from: 587, duration: 0.25, volume: 0.18 });
    tone(out, { type: "sine", from: 392, duration: 0.4, volume: 0.18, delay: 0.14 });
  },
  // Телепорт («Память»): вжух вверх и звон
  teleport(out) {
    tone(out, { type: "sine", from: 220, to: 1760, duration: 0.32, volume: 0.14, attack: 0.04 });
    noise(out, { duration: 0.25, volume: 0.08, filter: "highpass", from: 1200, to: 5000 });
    tone(out, { type: "triangle", from: 1568, duration: 0.25, volume: 0.09, delay: 0.22 });
  },
  pickup(out) {
    [1046, 1318, 1568, 2093].forEach((frequency, index) =>
      tone(out, { type: "sine", from: frequency, duration: 0.14, volume: 0.13, delay: index * 0.045 }));
  },
  kill(out) {
    tone(out, { type: "triangle", from: 1568, duration: 0.12, volume: 0.18 });
    tone(out, { type: "triangle", from: 2093, duration: 0.22, volume: 0.15, delay: 0.07 });
  },
  respawn(out) {
    tone(out, { type: "sine", from: 260, to: 780, duration: 0.35, volume: 0.15, attack: 0.08 });
  },
  victory(out) {
    const melody = [523, 659, 784, 1047, 784, 1047];
    melody.forEach((frequency, index) =>
      tone(out, { type: "triangle", from: frequency, duration: 0.22, volume: 0.2, delay: index * 0.13 }));
    [523, 659, 784, 1047].forEach((frequency) =>
      tone(out, { type: "triangle", from: frequency, duration: 0.9, volume: 0.08, delay: 0.8 }));
  },
  defeat(out) {
    [392, 349, 311, 262].forEach((frequency, index) =>
      tone(out, { type: "triangle", from: frequency, to: frequency * 0.97, duration: 0.32, volume: 0.17, delay: index * 0.2 }));
  },
  tick(out) {
    tone(out, { type: "square", from: 1200, duration: 0.03, volume: 0.05 });
  },
  click(out) {
    tone(out, { type: "triangle", from: 700, to: 900, duration: 0.05, volume: 0.1 });
  },
  guardianStep(out) {
    tone(out, { type: "sine", from: 70, to: 40, duration: 0.18, volume: 0.2 });
  }
};

// Сетевая игра: хост пересылает гостям звуки боя — те, что звучат в точке карты, и общие (GLOBAL).
// Звуки без позиции — личные (ранение, перезарядка, возрождение): гость выводит их сам из снимков.
const GLOBAL_SOUNDS = new Set(["tick", "score", "enemyScore", "pointCaptured"]);
let soundRecorder = null;
export function setSoundRecorder(fn) {
  soundRecorder = fn;
}

// position — где прозвучало (в координатах карты). Без позиции — звук интерфейса.
// Выстрелы (пушки, турели, дроны, боссы). В бою ботов за главным меню их не слышно — только музыка и взрывы.
const SHOT_SOUNDS = new Set([
  "smokeShot", "tweensShot", "railFire", "railCharge", "scatterShot", "mortarShot", "flame", "bouncerShot", "rocketShot",
  "teslaZap", "teslaFizzle", "shredderShot", "shredderSpin", "droneHeal", "droneShot"
]);

export function playSound(name, position) {
  if (soundRecorder) {
    if (position) soundRecorder(["snd", name, Math.round(position.x), Math.round(position.y)]);
    else if (GLOBAL_SOUNDS.has(name)) soundRecorder(["snd", name]);
  }
  if (!context || !enabled || !SOUNDS[name]) return;
  if (game.demo && SHOT_SOUNDS.has(name)) return;
  // Сцена-диалог перед миссией идёт поверх боя ботов из меню — его звуки там лишние
  if (game.demo && game.cutsceneMusic) return;
  const now = context.currentTime;
  if (now - (lastPlayed.get(name) || 0) < 0.03) return;
  lastPlayed.set(name, now);
  let volume = 1;
  let pan = 0;
  const listener = game.player || game.spectate;
  // За меню идёт бой ботов — его слышно тихо, под музыкой
  if (game.demo) volume = 0.3;
  if (position && listener) {
    const dx = position.x - listener.x;
    const dy = position.y - listener.y;
    volume *= Math.max(0.12, Math.min(1, 1 - Math.hypot(dx, dy) / 1300));
    pan = Math.max(-1, Math.min(1, dx / 700)) * 0.6;
  }
  SOUNDS[name](output(volume, pan));
}
