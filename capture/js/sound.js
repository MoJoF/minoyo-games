// --- ЗВУК: всё синтезируется Web Audio, без файлов ---
// Выстрелы — шум + низкий «удар», попадания — металлический звон, взрывы — шум с падающим фильтром.
// Громкость и панорама зависят от того, где звук относительно игрока.
import { game } from "./state.js";

const STORAGE_KEY = "capture.sound";
const LEVELS_KEY = "capture.volume";
const MUSIC_KEY = "capture.music";

let context = null;
let master = null;
let effectsBus = null; // выстрелы, взрывы, интерфейс
let musicBus = null; // фоновая музыка (js/music.js)
let noiseBuffer = null;
let enabled = localStorage.getItem(STORAGE_KEY) !== "off";
// Кнопка «Музыка» глушит только музыку, громкость музыки (ползунок) при этом не меняется.
let musicEnabled = localStorage.getItem(MUSIC_KEY) !== "off";
const musicListeners = new Set();
const lastPlayed = new Map();
const listeners = new Set();
// Громкость эффектов и музыки отдельно, 0…1. Кнопка «Звук» глушит эффекты, кнопка «Музыка» — музыку.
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
    master.gain.value = 0.9;
    master.connect(compressor);
    compressor.connect(context.destination);
    effectsBus = context.createGain();
    effectsBus.gain.value = enabled ? levels.effects : 0;
    effectsBus.connect(master);
    musicBus = context.createGain();
    musicBus.gain.value = musicEnabled ? levels.music : 0;
    musicBus.connect(master);
    noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
  }
  if (context.state === "suspended") context.resume().catch(() => {});
}

// Сирена тревоги (финал «Завода»): воет, пока game.alarm, — пила, высота качается вверх-вниз раз в SIREN_CYCLE с
// (в такт с красным светом, render.js). Идёт по каналу эффектов. Зовётся раз в кадр (main.js). Во время диалога
// (окно катсцены, game.inCutscene) молчит. В депо «Рождества» (map.depot) сирена молчит — остаётся только красный свет.
export const SIREN_CYCLE = 1.8;
let siren = null;
export function updateSiren() {
  const silent = Boolean(game.map && game.map.depot);
  const want = Boolean(game.alarm) && !silent && !game.inCutscene && game.phase === "running" && context && context.state === "running";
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

// Звуки цеха (сборочные цеха финала «Завода»): ровный гул моторов и шипение, поверх — лязг, удары и пневматика
// в случайном порядке. Пока game.factoryHum и нет тревоги (с тревогой цех замолкает, воет сирена). Раз в кадр (main.js).
let hum = null;
export function updateFactoryHum() {
  const want = Boolean(game.factoryHum) && !game.alarm && game.phase === "running" && context && context.state === "running";
  if (want && !hum) {
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(1, now + 0.8);
    gain.connect(effectsBus);
    const motor = context.createOscillator();
    motor.type = "sawtooth";
    motor.frequency.value = 49;
    const motorFilter = context.createBiquadFilter();
    motorFilter.type = "lowpass";
    motorFilter.frequency.value = 160;
    const motorGain = context.createGain();
    motorGain.gain.value = 0.05;
    motor.connect(motorFilter);
    motorFilter.connect(motorGain);
    motorGain.connect(gain);
    const hiss = context.createBufferSource();
    hiss.buffer = noiseBuffer;
    hiss.loop = true;
    const hissFilter = context.createBiquadFilter();
    hissFilter.type = "bandpass";
    hissFilter.frequency.value = 700;
    hissFilter.Q.value = 0.6;
    const hissGain = context.createGain();
    hissGain.gain.value = 0.018;
    hiss.connect(hissFilter);
    hissFilter.connect(hissGain);
    hissGain.connect(gain);
    motor.start(now);
    hiss.start(now);
    hum = { gain, sources: [motor, hiss], next: now + 0.4 };
  } else if (!want && hum) {
    const { gain, sources } = hum;
    hum = null;
    if (!context) return;
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    for (const source of sources) source.stop(now + 0.4);
  }
  if (!hum || context.currentTime < hum.next) return;
  // Следующий звук цеха: лязг, удар молота или выдох пневматики — тихо, по каналу цеха
  const out = hum.gain;
  const roll = Math.random();
  if (roll < 0.45) {
    tone(out, { type: "square", from: jitter(420, 0.25), to: jitter(330, 0.2), duration: 0.09, volume: 0.025 });
    noise(out, { duration: 0.07, volume: 0.05, filter: "highpass", from: 2200 });
  } else if (roll < 0.75) {
    tone(out, { type: "sine", from: jitter(95, 0.15), to: 45, duration: 0.3, volume: 0.09 });
    noise(out, { duration: 0.15, volume: 0.06, filter: "lowpass", from: 700, to: 150 });
  } else {
    noise(out, { duration: 0.45, volume: 0.05, filter: "bandpass", from: 3200, to: 1500, q: 1.2, attack: 0.02 });
  }
  hum.next = context.currentTime + 0.25 + Math.random() * 0.7;
}

// Фаза 3 финала «Завода»: свист ветра, пока отряд падает в трубе (game.pipe), и рокот огромной волны (линия
// game.scrollX на карте map.fall) — тем громче, чем ближе волна к слушателю. Раз в кадр (main.js).
let rush = null;
export function updateFallSound() {
  const map = game.map;
  const running = game.phase === "running" && context && context.state === "running" && map && map.fall;
  const listener = game.player || game.spectate;
  const windLevel = running && game.pipe ? 0.22 * (1 - game.pipe.out * 0.7) : 0;
  const near = running && game.scrollX != null && listener ? Math.max(0, 1 - Math.max(0, listener.x - game.scrollX) / 1200) : 0;
  const roarLevel = 0.04 + near * 0.3;
  const want = running && (windLevel > 0 || game.scrollX != null);
  if (want && !rush) {
    const now = context.currentTime;
    const make = (type, frequency, q) => {
      const source = context.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(effectsBus);
      source.start(now);
      return { source, filter, gain };
    };
    rush = { wind: make("bandpass", 900, 0.7), roar: make("lowpass", 260, 0.9) };
  } else if (!want && rush) {
    const now = context ? context.currentTime : 0;
    for (const part of [rush.wind, rush.roar]) {
      if (!context) break;
      part.gain.gain.cancelScheduledValues(now);
      part.gain.gain.setTargetAtTime(0.0001, now, 0.15);
      part.source.stop(now + 0.6);
    }
    rush = null;
  }
  if (!rush) return;
  const now = context.currentTime;
  rush.wind.gain.gain.setTargetAtTime(Math.max(0.0001, windLevel), now, 0.2);
  // Ветер в трубе «гуляет»: фильтр плавает
  rush.wind.filter.frequency.setTargetAtTime(700 + 500 * Math.sin(now * 1.3), now, 0.3);
  rush.roar.gain.gain.setTargetAtTime(game.scrollX != null ? roarLevel : 0.0001, now, 0.3);
}

// Для фоновой музыки (js/music.js): общий контекст, свой канал музыки (его глушит кнопка «Музыка») и шум.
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
  const on = kind === "music" ? musicEnabled : enabled;
  const level = on ? levels[kind] : 0;
  if (bus && context) bus.gain.setTargetAtTime(level, context.currentTime, 0.03);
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
  if (effectsBus && context) effectsBus.gain.setTargetAtTime(value ? levels.effects : 0, context.currentTime, 0.02);
  listeners.forEach((listener) => listener(enabled));
}

export function onSoundChange(listener) {
  listeners.add(listener);
}

export function isMusicEnabled() {
  return musicEnabled;
}

export function setMusicEnabled(value) {
  musicEnabled = value;
  localStorage.setItem(MUSIC_KEY, value ? "on" : "off");
  if (musicBus && context) musicBus.gain.setTargetAtTime(value ? levels.music : 0, context.currentTime, 0.03);
  musicListeners.forEach((listener) => listener(musicEnabled));
}

export function onMusicChange(listener) {
  musicListeners.add(listener);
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

// Звон колокольчика: высокий чистый тон с обертоном, volume — общая громкость (1 — полная)
function jingle(out, volume) {
  for (const [delay, pitch] of [[0, 1568], [0.09, 1760], [0.18, 1568]]) {
    tone(out, { type: "sine", from: pitch, duration: 0.5, volume: 0.05 * volume, delay, attack: 0.002 });
    tone(out, { type: "triangle", from: pitch * 2.4, duration: 0.2, volume: 0.015 * volume, delay, attack: 0.002 });
  }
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
  // Фаза 3 финала «Завода»: стены комнаты не расходятся — скрежет шестерён, удары и тяжёлый гул механизма
  mechGrind(out) {
    tone(out, { type: "sawtooth", from: 55, to: 38, duration: 1.6, volume: 0.12, attack: 0.15 });
    noise(out, { duration: 1.4, volume: 0.18, filter: "bandpass", from: 300, to: 180, q: 3, attack: 0.1 });
    for (let index = 0; index < 4; index += 1) {
      tone(out, { type: "square", from: 260 - index * 30, to: 200 - index * 30, duration: 0.1, volume: 0.05, delay: 0.2 + index * 0.33 });
      noise(out, { duration: 0.08, volume: 0.2, filter: "highpass", from: 2000, delay: 0.2 + index * 0.33 });
    }
  },
  // Полка «собралась» перед танком: короткая цифровая трель и щелчок стали
  platformBuild(out) {
    tone(out, { type: "triangle", from: 660, to: 1320, duration: 0.12, volume: 0.06 });
    tone(out, { type: "square", from: 1760, duration: 0.04, volume: 0.025, delay: 0.1 });
    noise(out, { duration: 0.05, volume: 0.1, filter: "bandpass", from: 2400, q: 2, delay: 0.12 });
  },
  // Танк зацепился за крюк ленты
  hookLatch(out) {
    tone(out, { type: "square", from: 880, to: 660, duration: 0.07, volume: 0.07 });
    noise(out, { duration: 0.1, volume: 0.22, filter: "bandpass", from: 2600, q: 2 });
    tone(out, { type: "sine", from: 220, to: 140, duration: 0.18, volume: 0.14, delay: 0.04 });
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
  // Бочка с топливом или цистерна (UPDATE.md, U1): глухой удар, огненный «вух» и треск
  // Салют (UPDATE.md, Y1–Y2): свист взлетающей ракеты, хлопок и треск рассыпающихся искр
  fireworks(out) {
    tone(out, { type: "sine", from: 900, to: 2200, duration: 0.35, volume: 0.05 });
    noise(out, { duration: 0.5, volume: 0.6, from: 2400, to: 300, attack: 0.003, delay: 0.35 });
    tone(out, { type: "sine", from: 120, to: 50, duration: 0.4, volume: 0.4, delay: 0.35 });
    for (let index = 0; index < 10; index += 1) {
      noise(out, { duration: 0.03, volume: 0.12, filter: "bandpass", from: jitter(3200, 0.4), q: 4, delay: 0.5 + index * 0.06 + Math.random() * 0.05 });
    }
  },
  // Гудок поезда (UPDATE.md, P1): два долгих аккорда, как у тепловоза
  trainHorn(out) {
    for (const [delay, length] of [[0, 0.7], [0.9, 1.1]]) {
      for (const freq of [311, 370, 466]) tone(out, { type: "sawtooth", from: freq, duration: length, volume: 0.05, attack: 0.04, delay });
    }
  },
  // Поезд на переезде: тяжёлый гул и стук колёс на стыках
  trainPass(out) {
    noise(out, { duration: 2.4, volume: 0.35, from: 260, to: 140, attack: 0.3 });
    tone(out, { type: "sine", from: 48, to: 42, duration: 2.4, volume: 0.4, attack: 0.3 });
    for (let index = 0; index < 8; index += 1) {
      noise(out, { duration: 0.05, volume: 0.25, filter: "bandpass", from: jitter(900, 0.2), q: 3, delay: 0.2 + index * 0.27 });
      noise(out, { duration: 0.05, volume: 0.2, filter: "bandpass", from: jitter(800, 0.2), q: 3, delay: 0.29 + index * 0.27 });
    }
  },
  // Штабель брёвен раскатился (UPDATE.md, L2): треск крепления, глухой гул катящихся брёвен, стук о землю
  logRoll(out) {
    noise(out, { duration: 0.12, volume: 0.5, filter: "bandpass", from: 2200, q: 2 });
    noise(out, { duration: 1.1, volume: 0.45, from: 500, to: 120, attack: 0.08, delay: 0.05 });
    tone(out, { type: "sine", from: 70, to: 45, duration: 1, volume: 0.5, delay: 0.05 });
    for (let index = 0; index < 5; index += 1) {
      noise(out, { duration: 0.07, volume: 0.3, filter: "bandpass", from: jitter(420, 0.3), q: 2.5, delay: 0.15 + index * 0.17 });
    }
  },
  barrelBlast(out) {
    noise(out, { duration: 1, volume: 0.8, from: 1800, to: 60, attack: 0.004 });
    tone(out, { type: "sine", from: 90, to: 24, duration: 0.9, volume: 0.8 });
    noise(out, { duration: 0.7, volume: 0.3, filter: "bandpass", from: 300, to: 900, q: 1.2, attack: 0.06, delay: 0.05 });
    for (let index = 0; index < 5; index += 1) {
      noise(out, { duration: 0.05, volume: 0.15, filter: "bandpass", from: jitter(1400, 0.4), q: 3, delay: 0.25 + index * 0.09 });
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
  // «Оглушение» Гайки (финал «Завода»): глухой удар и звон, уходящий вверх
  stunBlast(out) {
    tone(out, { type: "sine", from: 150, to: 38, duration: 1.0, volume: 0.24 });
    noise(out, { duration: 0.9, volume: 0.32, filter: "bandpass", from: 2600, to: 260, q: 1.1 });
    tone(out, { type: "triangle", from: 520, to: 2100, duration: 0.7, volume: 0.06, delay: 0.06 });
    tone(out, { type: "sine", from: 1320, to: 1320, duration: 1.2, volume: 0.035, delay: 0.15, attack: 0.05 });
  },
  // «Колокольный звон» (новый финал «Рождества», депо): удар большого колокола — низкий гул и долгие обертоны
  bellToll(out) {
    tone(out, { type: "sine", from: 196, to: 194, duration: 3.2, volume: 0.22, attack: 0.004 });
    tone(out, { type: "sine", from: 392, to: 390, duration: 2.4, volume: 0.1, attack: 0.004 });
    tone(out, { type: "sine", from: 466, to: 464, duration: 2.0, volume: 0.07, attack: 0.004 });
    tone(out, { type: "sine", from: 587, to: 585, duration: 1.6, volume: 0.06, attack: 0.004 });
    tone(out, { type: "sine", from: 98, to: 97, duration: 3.6, volume: 0.14, attack: 0.01 });
    noise(out, { duration: 0.12, volume: 0.3, filter: "bandpass", from: 2400, q: 2 });
  },
  // Колокольчик «Бубенчика» (новый финал «Рождества», котёл): звенит всё тише — три громкости
  bellJingle(out) {
    jingle(out, 1);
  },
  bellJingleSoft(out) {
    jingle(out, 0.45);
  },
  bellJingleFaint(out) {
    jingle(out, 0.16);
  },
  // Свеча у Старшей ёлки зажглась (ночной лес «Рождества»): шорох спички и тёплый звон
  candleLight(out) {
    noise(out, { duration: 0.18, volume: 0.22, filter: "bandpass", from: 3000, to: 1400, q: 1.5 });
    [784, 1175, 1568].forEach((frequency, index) =>
      tone(out, { type: "sine", from: frequency, duration: 0.5, volume: 0.09, delay: 0.08 + index * 0.07, attack: 0.01 }));
  },
  // Свеча погасла: пшик и тихий дымок
  candleOut(out) {
    noise(out, { duration: 0.3, volume: 0.2, filter: "highpass", from: 1800, to: 900, attack: 0.01 });
  },
  // Уровень «Снежки»: бросок снежка — мягкий «пуф» без грохота
  snowThrow(out) {
    noise(out, { duration: 0.12, volume: 0.3, filter: "bandpass", from: 1400, to: 500, q: 1.2, attack: 0.01 });
    tone(out, { type: "sine", from: jitter(260, 0.08), to: 120, duration: 0.09, volume: 0.12 });
  },
  // Снежок попал — рассыпчатый хруст
  snowHit(out) {
    noise(out, { duration: 0.16, volume: 0.32, filter: "lowpass", from: jitter(2200, 0.15), to: 500, attack: 0.005 });
  },
  // Лёд трещит под санями («Санный путь», C3): сухой щелчок и короткий треск
  iceCrack(out) {
    noise(out, { duration: 0.07, volume: 0.32, filter: "highpass", from: jitter(2600, 0.2), to: 1400, attack: 0.002 });
    for (let index = 0; index < 3; index += 1) {
      noise(out, { duration: 0.035, volume: 0.16, filter: "bandpass", from: jitter(1800, 0.4), q: 4, delay: 0.05 + index * 0.045 });
    }
    tone(out, { type: "sine", from: jitter(140, 0.1), to: 80, duration: 0.25, volume: 0.06 });
  },
  // Вагонетка покатилась (G2): стук колёс по стыкам, всё чаще
  cartRoll(out) {
    for (let index = 0; index < 10; index += 1) {
      const at = 2.2 * Math.sqrt(index / 10);
      noise(out, { duration: 0.05, volume: 0.2, filter: "bandpass", from: jitter(1300, 0.2), q: 5, delay: at });
    }
    noise(out, { duration: 2.4, volume: 0.12, filter: "bandpass", from: 500, to: 900, q: 2, attack: 0.3 });
  },
  // Шлаковый ковш (F2): скрип цепей, гул льющегося расплава и шипение
  ladlePour(out) {
    tone(out, { type: "sawtooth", from: 180, to: 140, duration: 0.8, volume: 0.06, attack: 0.05 });
    noise(out, { duration: 3.6, volume: 0.25, filter: "lowpass", from: 300, to: 500, attack: 0.4, delay: 0.7 });
    noise(out, { duration: 3.2, volume: 0.12, filter: "highpass", from: 3000, to: 2000, attack: 0.3, delay: 0.9 });
    for (let index = 0; index < 8; index += 1) {
      noise(out, { duration: 0.05, volume: 0.15, filter: "bandpass", from: jitter(2600, 0.3), q: 3, delay: 1 + index * 0.33 });
    }
  },
  // Печь в избе (N1): чирк спички, гул разгорающейся тяги, треск поленьев
  stoveLight(out) {
    noise(out, { duration: 0.18, volume: 0.22, filter: "bandpass", from: 3000, to: 1400, q: 1.5 });
    noise(out, { duration: 1.6, volume: 0.2, filter: "lowpass", from: 300, to: 700, attack: 0.4, delay: 0.2 });
    for (let index = 0; index < 6; index += 1) {
      noise(out, { duration: 0.04, volume: 0.18, filter: "highpass", from: jitter(2200, 0.3), delay: 0.6 + index * 0.21 + Math.random() * 0.1 });
    }
  },
  // Сигнальная ракета (N2): хлопок, свист взлёта, щелчок раскрытия и шипение горящей ракеты
  flareLaunch(out) {
    noise(out, { duration: 0.12, volume: 0.4, filter: "lowpass", from: 900, to: 200 });
    tone(out, { type: "sine", from: 500, to: 2200, duration: 0.9, volume: 0.08, attack: 0.02 });
    noise(out, { duration: 0.9, volume: 0.15, filter: "bandpass", from: 1500, to: 4000, q: 2 });
    noise(out, { duration: 0.08, volume: 0.35, filter: "bandpass", from: 2000, q: 3, delay: 0.9 });
    noise(out, { duration: 5, volume: 0.1, filter: "highpass", from: 3500, to: 2500, attack: 0.3, delay: 0.95 });
  },
  // Тревога в крепости (T1): набат — частые удары колокола, медь звенит поверх
  alarmBell(out) {
    for (let index = 0; index < 7; index += 1) {
      const delay = index * 0.62;
      const volume = 0.2 * (1 - index * 0.08);
      tone(out, { type: "sine", from: 330, to: 328, duration: 1.1, volume, attack: 0.004, delay });
      tone(out, { type: "sine", from: 792, to: 788, duration: 0.7, volume: volume * 0.45, attack: 0.004, delay });
      tone(out, { type: "sine", from: 1056, to: 1050, duration: 0.5, volume: volume * 0.3, attack: 0.004, delay });
      noise(out, { duration: 0.06, volume: 0.25, filter: "bandpass", from: 2600, q: 3, delay });
    }
  },
  // Прессы встали (P1): лязг стопоров и долгое шипение пара
  pressStop(out) {
    for (let index = 0; index < 3; index += 1) {
      noise(out, { duration: 0.08, volume: 0.3, filter: "bandpass", from: jitter(2400, 0.2), q: 5, delay: index * 0.18 });
      tone(out, { type: "square", from: 320, to: 180, duration: 0.12, volume: 0.06, delay: index * 0.18 });
    }
    noise(out, { duration: 1.6, volume: 0.25, filter: "highpass", from: 2500, to: 1500, attack: 0.05, delay: 0.5 });
  },
  // Гермоворота ядра (P3): три писка замка, гул моторов, тяжёлый скрежет створок
  hermeticOpen(out) {
    for (let index = 0; index < 3; index += 1) {
      tone(out, { type: "sine", from: 880 + index * 220, to: 880 + index * 220, duration: 0.12, volume: 0.12, delay: 0.3 + index * 0.45 });
    }
    tone(out, { type: "sawtooth", from: 45, to: 60, duration: 3, volume: 0.12, attack: 0.4, delay: 1.7 });
    noise(out, { duration: 3, volume: 0.2, filter: "lowpass", from: 400, to: 200, attack: 0.3, delay: 1.7 });
    noise(out, { duration: 0.4, volume: 0.4, filter: "lowpass", from: 700, to: 80, delay: 4.6 });
  },
  // Дредноут просыпается (L1): низкий рёв мотора нарастает, лязг гусениц
  bossWake(out) {
    tone(out, { type: "sawtooth", from: 38, to: 70, duration: 1.6, volume: 0.22, attack: 0.5 });
    tone(out, { type: "square", from: 55, to: 95, duration: 1.2, volume: 0.08, attack: 0.4, delay: 0.3 });
    noise(out, { duration: 1.8, volume: 0.25, filter: "lowpass", from: 250, to: 600, attack: 0.6 });
    for (let index = 0; index < 6; index += 1) {
      noise(out, { duration: 0.05, volume: 0.18, filter: "bandpass", from: jitter(2600, 0.2), q: 5, delay: 1.1 + index * 0.12 });
    }
  },
  // Землетрясение в ходах «Наковальни» (§29): низкий гул с перекатами и сыплющийся песок
  quake(out) {
    tone(out, { type: "sine", from: jitter(48, 0.1), to: 34, duration: 1.8, volume: 0.45, attack: 0.25 });
    noise(out, { duration: 1.9, volume: 0.5, filter: "lowpass", from: 420, to: 120, attack: 0.3 });
    for (let index = 0; index < 4; index += 1) {
      noise(out, { duration: 0.14, volume: 0.22, filter: "bandpass", from: jitter(420, 0.3), q: 3, delay: 0.3 + index * 0.33 + Math.random() * 0.1 });
    }
    noise(out, { duration: 1.2, volume: 0.07, filter: "highpass", from: 3500, to: 2500, attack: 0.4, delay: 0.4 });
  },
  // Камень с потолка ударил в пол (§29): глухой удар и осыпь
  rockDrop(out) {
    noise(out, { duration: 0.3, volume: 0.55, filter: "lowpass", from: 700, to: 90, attack: 0.005 });
    tone(out, { type: "sine", from: 95, to: 40, duration: 0.25, volume: 0.4 });
    for (let index = 0; index < 3; index += 1) {
      noise(out, { duration: 0.05, volume: 0.15, filter: "bandpass", from: jitter(1300, 0.3), q: 4, delay: 0.08 + index * 0.07 });
    }
  },
  // Кот в мешке пищит (L4): короткое «мя» и шорох мешка
  catSqueak(out) {
    tone(out, { type: "triangle", from: jitter(820, 0.1), to: jitter(1150, 0.1), duration: 0.16, volume: 0.09 });
    noise(out, { duration: 0.18, volume: 0.08, filter: "bandpass", from: 2200, q: 2, delay: 0.05 });
  },
  // Кот выскочил (L4): «мяу-у» с подъёмом и спадом
  catMeow(out) {
    tone(out, { type: "triangle", from: 640, to: 1050, duration: 0.22, volume: 0.1 });
    tone(out, { type: "triangle", from: 1050, to: 560, duration: 0.42, volume: 0.1, delay: 0.2 });
    tone(out, { type: "sine", from: 1280, to: 700, duration: 0.5, volume: 0.04, delay: 0.15 });
  },
  // Вертолёт раскручивает винты (L3): нарастающий свист турбины и всё чаще — хлопки лопастей
  heliSpool(out) {
    tone(out, { type: "sawtooth", from: 180, to: 520, duration: 2.6, volume: 0.05, attack: 0.6 });
    let at = 0;
    for (let index = 0; index < 16; index += 1) {
      noise(out, { duration: 0.07, volume: 0.22, filter: "lowpass", from: 420, to: 160, delay: at });
      at += Math.max(0.07, 0.24 - index * 0.012);
    }
  },
  // Вертолёт взлетает (L3): частые хлопки лопастей уходят вдаль
  heliTakeoff(out) {
    tone(out, { type: "sawtooth", from: 520, to: 380, duration: 3.5, volume: 0.05 });
    for (let index = 0; index < 34; index += 1) {
      noise(out, { duration: 0.06, volume: 0.25 * (1 - index / 40), filter: "lowpass", from: 450, to: 150, delay: index * 0.1 });
    }
  },
  // Купол станции раскрывается (L2): скрежет лепестков, шипение, гул снизу
  domeOpen(out) {
    tone(out, { type: "sawtooth", from: 70, to: 52, duration: 2.4, volume: 0.13, attack: 0.3 });
    noise(out, { duration: 2.4, volume: 0.16, filter: "bandpass", from: 900, to: 500, q: 3, attack: 0.2 });
    noise(out, { duration: 1.5, volume: 0.12, filter: "highpass", from: 3000, to: 5000, attack: 0.4, delay: 0.6 });
    noise(out, { duration: 0.35, volume: 0.35, filter: "lowpass", from: 700, to: 90, delay: 2.4 });
    tone(out, { type: "sine", from: 110, to: 160, duration: 1.6, volume: 0.1, attack: 0.6, delay: 1.6 });
  },
  // Дерево валится (B1, «Обоз»): треск ствола, шум ветвей в падении, глухой удар оземь
  treeFall(out) {
    for (let index = 0; index < 7; index += 1) {
      noise(out, { duration: 0.04, volume: 0.28, filter: "bandpass", from: jitter(1600, 0.3), q: 4, delay: index * 0.07 + Math.random() * 0.03 });
    }
    noise(out, { duration: 0.55, volume: 0.3, filter: "highpass", from: 1500, to: 3500, attack: 0.2, delay: 0.35 });
    noise(out, { duration: 0.7, volume: 0.6, filter: "lowpass", from: 600, to: 80, attack: 0.01, delay: 0.9 });
    tone(out, { type: "sine", from: 85, to: 35, duration: 0.6, volume: 0.55, delay: 0.9 });
  },
  // Жители выходят встречать (B2): дверной скрип и радостный гомон
  villageCheer(out) {
    tone(out, { type: "triangle", from: 380, to: 520, duration: 0.25, volume: 0.05 });
    for (let index = 0; index < 6; index += 1) {
      tone(out, { type: "triangle", from: jitter(620, 0.25), to: jitter(820, 0.2), duration: 0.18, volume: 0.05, delay: 0.25 + index * 0.11 });
    }
    noise(out, { duration: 0.8, volume: 0.06, filter: "bandpass", from: 1200, q: 1.5, delay: 0.25 });
  },
  // Стук молотка по кузову (B2): жители латают грузовик
  repairTap(out) {
    noise(out, { duration: 0.04, volume: 0.18, filter: "bandpass", from: jitter(2200, 0.15), q: 6 });
    tone(out, { type: "square", from: jitter(900, 0.1), to: 700, duration: 0.05, volume: 0.04 });
  },
  // Арка рушится (W2): треск камня, тяжёлый обвал и шорох песка
  archFall(out) {
    noise(out, { duration: 0.25, volume: 0.5, filter: "bandpass", from: 1400, q: 2 });
    noise(out, { duration: 1.6, volume: 0.65, filter: "lowpass", from: 900, to: 90, attack: 0.02, delay: 0.2 });
    tone(out, { type: "sine", from: 70, to: 32, duration: 1.4, volume: 0.55, delay: 0.25 });
    for (let index = 0; index < 5; index += 1) {
      noise(out, { duration: 0.12, volume: 0.25, filter: "bandpass", from: jitter(500, 0.3), q: 3, delay: 0.5 + index * 0.15 });
    }
  },
  // Глушилка зарядилась (W1): восходящий писк
  jamReady(out) {
    tone(out, { type: "square", from: 600, to: 1500, duration: 0.35, volume: 0.06 });
    tone(out, { type: "sine", from: 1500, to: 1500, duration: 0.15, volume: 0.1, delay: 0.38 });
  },
  // Разряд глушилки (W1): гул и электрический треск
  jamPulse(out) {
    tone(out, { type: "sawtooth", from: 180, to: 40, duration: 0.7, volume: 0.18 });
    noise(out, { duration: 0.5, volume: 0.35, filter: "highpass", from: 3000, to: 1200, attack: 0.005 });
    tone(out, { type: "sine", from: 1800, to: 300, duration: 0.5, volume: 0.12 });
  },
  // Заслон Кронверка падает (K2): лязг цепи и тяжёлый удар
  shutterDrop(out) {
    for (let index = 0; index < 6; index += 1) {
      noise(out, { duration: 0.05, volume: 0.22, filter: "bandpass", from: jitter(2600, 0.2), q: 5, delay: index * 0.06 });
    }
    noise(out, { duration: 0.5, volume: 0.6, from: 900, to: 80, attack: 0.005, delay: 0.38 });
    tone(out, { type: "sine", from: 110, to: 40, duration: 0.5, volume: 0.5, delay: 0.38 });
  },
  // Таран смял заслон (K2): скрежет металла и удар
  shutterBreak(out) {
    noise(out, { duration: 0.8, volume: 0.6, filter: "bandpass", from: 1800, to: 500, q: 1.5, attack: 0.005 });
    tone(out, { type: "sawtooth", from: 320, to: 90, duration: 0.6, volume: 0.12 });
    noise(out, { duration: 0.6, volume: 0.55, from: 1200, to: 60, attack: 0.004 });
  },
  // Оазис ожил на ступень (O1): плеск воды и светлый перелив
  oasisWater(out) {
    noise(out, { duration: 0.9, volume: 0.3, filter: "bandpass", from: 900, to: 2400, q: 0.9, attack: 0.08 });
    [523, 659, 784, 1047].forEach((frequency, index) =>
      tone(out, { type: "sine", from: frequency, to: frequency * 1.01, duration: 0.5, volume: 0.07, delay: 0.1 + index * 0.09 }));
  },
  // Лавина с козырька (V1, «Перевал»): хлопок, долгий нарастающий гул и шорох снега
  avalanche(out) {
    noise(out, { duration: 0.18, volume: 0.45, filter: "bandpass", from: 1600, q: 1.5 });
    noise(out, { duration: 2.2, volume: 0.55, filter: "lowpass", from: 700, to: 140, attack: 0.25, delay: 0.05 });
    tone(out, { type: "sine", from: 62, to: 38, duration: 1.9, volume: 0.5, delay: 0.1 });
    noise(out, { duration: 1.6, volume: 0.22, filter: "highpass", from: 2600, to: 1500, attack: 0.3, delay: 0.2 });
  },
  // Танк провалился в полынью (I2): тяжёлый всплеск и бульканье
  iceSplash(out) {
    noise(out, { duration: 0.6, volume: 0.42, filter: "lowpass", from: 1400, to: 200, attack: 0.01 });
    for (let index = 0; index < 4; index += 1) {
      tone(out, { type: "sine", from: jitter(320, 0.3), to: jitter(620, 0.2), duration: 0.09, volume: 0.07, delay: 0.25 + index * 0.13 });
    }
  },
  // Северное сияние (I3): тихий звенящий аккорд, медленно нарастает и тает
  aurora(out) {
    for (const [pitch, delay] of [[523, 0], [659, 0.5], [784, 1], [1047, 1.6]]) {
      tone(out, { type: "sine", from: pitch, duration: 4.5, volume: 0.05, attack: 1.2, delay });
    }
  },
  // Танк замёрз: звон льда
  freeze(out) {
    const pitch = jitter(1900, 0.06);
    tone(out, { type: "triangle", from: pitch, to: pitch * 1.06, duration: 0.5, volume: 0.09 });
    tone(out, { type: "sine", from: pitch * 1.5, duration: 0.35, volume: 0.06, delay: 0.06 });
    noise(out, { duration: 0.25, volume: 0.2, filter: "highpass", from: 3000, to: 1800, attack: 0.01 });
  },
  // Танк оттаял
  thaw(out) {
    noise(out, { duration: 0.3, volume: 0.16, filter: "bandpass", from: 900, to: 2400, q: 1.5, attack: 0.05 });
  },
  // Начинается метель: вой ветра
  windHowl(out) {
    noise(out, { duration: 2.6, volume: 0.28, filter: "bandpass", from: 400, to: 1100, q: 4, attack: 0.6 });
    noise(out, { duration: 2.2, volume: 0.18, filter: "bandpass", from: 900, to: 500, q: 5, attack: 0.5, delay: 0.5 });
  },
  // Сугроб шевелится — из-под снега лезет снеговик
  snowBurst(out) {
    noise(out, { duration: 0.4, volume: 0.3, filter: "lowpass", from: 900, to: 300, attack: 0.02 });
  },
  // Пар из котла бьёт из пола (метка — удар)
  steamHiss(out) {
    noise(out, { duration: 0.7, volume: 0.42, filter: "highpass", from: 2400, to: 1200, q: 0.7, attack: 0.02 });
    noise(out, { duration: 0.35, volume: 0.25, filter: "lowpass", from: 500 });
  },
  // Гудок «Бубенчика»: два тона, хрипло
  locoWhistle(out) {
    tone(out, { type: "sawtooth", from: 392, to: 386, duration: 1.1, volume: 0.06, attack: 0.05 });
    tone(out, { type: "sawtooth", from: 494, to: 488, duration: 1.1, volume: 0.05, attack: 0.05 });
    noise(out, { duration: 1.1, volume: 0.12, filter: "bandpass", from: 1800, q: 1.2, attack: 0.05 });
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
  // --- «Карманный» мир финала «Завода» (map.gb): 8-битные варианты — квадрат, треугольник и грубый шум ---
  gbShot(out) {
    tone(out, { type: "square", from: 880, to: 220, duration: 0.09, volume: 0.06 });
  },
  gbBoom(out) {
    noise(out, { duration: 0.4, volume: 0.35, filter: "lowpass", from: 1800, to: 200, q: 0.3 });
    tone(out, { type: "square", from: 140, to: 40, duration: 0.35, volume: 0.08 });
  },
  gbHit(out) {
    tone(out, { type: "square", from: 300, to: 150, duration: 0.07, volume: 0.07 });
    noise(out, { duration: 0.05, volume: 0.12, filter: "highpass", from: 3000 });
  },
  gbJump(out) {
    tone(out, { type: "square", from: 330, to: 990, duration: 0.12, volume: 0.06 });
  },
  gbPickup(out) {
    tone(out, { type: "square", from: 990, duration: 0.06, volume: 0.06 });
    tone(out, { type: "square", from: 1320, duration: 0.09, volume: 0.06, delay: 0.06 });
  },
  gbTurn(out) {
    tone(out, { type: "triangle", from: 520, to: 780, duration: 0.08, volume: 0.12 });
    tone(out, { type: "square", from: 780, duration: 0.05, volume: 0.05, delay: 0.09 });
  },
  gbError(out) {
    tone(out, { type: "square", from: 220, duration: 0.18, volume: 0.07 });
    tone(out, { type: "square", from: 180, duration: 0.3, volume: 0.07, delay: 0.22 });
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
const GLOBAL_SOUNDS = new Set(["tick", "score", "enemyScore", "pointCaptured", "stunBlast", "bellToll"]);
let soundRecorder = null;
export function setSoundRecorder(fn) {
  soundRecorder = fn;
}

// position — где прозвучало (в координатах карты). Без позиции — звук интерфейса.
// Выстрелы (пушки, турели, дроны, боссы). В бою ботов за главным меню их не слышно — только музыка и взрывы.
const SHOT_SOUNDS = new Set([
  "smokeShot", "tweensShot", "railFire", "railCharge", "scatterShot", "mortarShot", "flame", "bouncerShot", "rocketShot",
  "teslaZap", "teslaFizzle", "shredderShot", "shredderSpin", "droneHeal", "droneShot", "snowThrow"
]);

// «Карманный» мир: звуки боя — 8-битные
const GB_SOUNDS = { explosion: "gbBoom", kill: "gbBoom", hit: "gbHit", hurt: "gbHit", coverHit: "gbHit", jump: "gbJump", pickup: "gbPickup" };

export function playSound(name, position) {
  if (game.map && game.map.gb && !name.startsWith("gb")) {
    if (SHOT_SOUNDS.has(name)) name = "gbShot";
    else if (GB_SOUNDS[name]) name = GB_SOUNDS[name];
  }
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
