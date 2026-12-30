// Фоновая музыка в стиле lofi (просьба пользователя 2026-12-07). Готовых треков в проекте нет,
// поэтому музыка собирается на лету через Web Audio: аккорды электропиано, бас, мягкие барабаны со свингом,
// мелодия, треск винила; аккорды и бас — через тёплый фильтр.
// Песен восемь (просьба пользователя 2026-12-24), ноты — songs.js. Играют по очереди вразнобой, каждая около
// минуты-двух. ВРЕМЕННО: громкости подобраны на слух.
// Приглушение (НГ-2а): setMuffled — тише и «за стеной», пока открыты меню паузы или компьютер.
//
// Ноты одного такта — чистая функция barEvents() (проверяется тестами); LofiMusic только проигрывает их.
// Контекст звука общий с эффектами (audio-context.js, этап 15а); разрешение звука — там же.

import { AudioHub } from './audio-context.js';
import { SONGS } from './songs.js';

/** Громкость музыки при 100% в настройках. ВРЕМЕННО. */
export const MUSIC_LEVEL = 0.32;
/** Приглушение (НГ-2а): доля громкости и срез верхов фильтром, Гц; постоянная времени перехода, с (~0,3 с до цели). ВРЕМЕННО. */
export const MUFFLE_LEVEL = 0.4;
export const MUFFLE_CUTOFF_HZ = 700;
export const OPEN_CUTOFF_HZ = 20000;
export const MUFFLE_TIME_CONSTANT = 0.1;

/** Ноты челесты: до-мажорная пентатоника, две октавы над аккордами. Мелодия ходит по ним шагами. */
export const CELESTA_NOTES = Object.freeze([72, 74, 76, 79, 81, 84, 86, 88]);

export function midiToFrequency(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Детерминированный генератор случайных чисел (mulberry32): тот же такт звучит одинаково. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Время шестнадцатой step от начала такта, в долях удара, со свингом песни. */
export function stepBeat(step, swing) {
  return Math.floor(step / 2) * 0.5 + (step % 2 ? swing * 0.5 : 0);
}

/**
 * Песня по четыре такта: что играет. line — строка гармонии и мелодии (0 — A, 1 — B),
 * lead — звучит ли мелодия, drums — ударные: 0 нет, 1 только тарелочка, 2 все.
 */
export const FORM = Object.freeze([
  { line: 0, lead: false, drums: 1 },
  { line: 0, lead: true, drums: 2 },
  { line: 1, lead: true, drums: 2 },
  { line: 0, lead: true, drums: 2 },
  { line: 1, lead: false, drums: 1 },
  { line: 0, lead: true, drums: 2 },
  { line: 1, lead: true, drums: 2 },
  { line: 0, lead: true, drums: 0 },
]);
export const SONG_BARS = FORM.length * 4;

const DRUM_VELOCITY = { x: 1, o: 0.5 };

/**
 * Ноты такта number (0…SONG_BARS - 1) песни. Событие: { type, beat (от начала такта), midi?, velocity, length? (в ударах) }.
 * type: chord | bass | celesta | vibes | flute | pluck | kick | snare | bell | hat.
 */
export function barEvents(song, number) {
  const rng = seededRandom(number * 7919 + 17 + song.bpm * 101);
  const part = FORM[Math.floor(number / 4) % FORM.length];
  const bar = number % 4;
  const { bass, chord } = song.chords[part.line][bar];
  const at = (step) => stepBeat(step, song.swing);
  const steps = song.beats * 4;
  const last = number === SONG_BARS - 1;
  const events = [];
  // Аккорд — на первую долю, иногда ещё раз «подтолкнуть» во второй половине. Последний такт — дозвучать.
  events.push({ type: 'chord', beat: 0, midi: chord, velocity: 0.75, length: song.beats - 0.4 });
  if (!last && rng() < 0.45) events.push({ type: 'chord', beat: at(steps - 5), midi: chord, velocity: 0.45, length: 1.2 });
  // Бас: первая доля и середина, иногда подход в конце такта.
  events.push({ type: 'bass', beat: 0, midi: bass, velocity: 0.9, length: 1.6 });
  if (!last) {
    events.push({ type: 'bass', beat: 2, midi: rng() < 0.5 ? bass : bass + 7, velocity: 0.75, length: song.beats === 3 ? 0.9 : 1.4 });
    if (rng() < 0.3) events.push({ type: 'bass', beat: at(steps - 1), midi: bass + 12, velocity: 0.5, length: 0.4 });
  }
  // Ударные по рисунку песни; тарелочка чуть живее ровной.
  for (let step = 0; step < steps; step += 1) {
    const hit = (name) => DRUM_VELOCITY[song.drums[name][step]];
    if (part.drums === 2 && hit('kick')) events.push({ type: 'kick', beat: at(step), velocity: hit('kick') });
    if (part.drums === 2 && hit('snare')) events.push({ type: 'snare', beat: at(step), velocity: hit('snare') * 0.8 });
    if (part.drums > 0 && hit('hat')) events.push({ type: song.drums.hatType, beat: at(step), velocity: hit('hat') * (0.65 + rng() * 0.25) });
  }
  if (part.lead && song.melody) {
    for (const note of song.melody[part.line]) {
      if (note.bar !== bar) continue;
      events.push({ type: song.lead, beat: at(note.step * 2), midi: note.midi, velocity: (note.step === 0 ? 0.75 : 0.62) + rng() * 0.08, length: note.length * 0.5 });
    }
  } else if (part.lead && rng() < 0.8) {
    // Своей мелодии нет: 2–4 ноты по пентатонике плавными шагами (не дальше двух ступеней).
    const count = 2 + Math.floor(rng() * 3);
    let index = 2 + Math.floor(rng() * 4);
    let step = Math.floor(rng() * 3) * 2;
    for (let i = 0; i < count && step < steps; i += 1) {
      events.push({ type: song.lead, beat: at(step), midi: CELESTA_NOTES[index], velocity: 0.55 + rng() * 0.2, length: 1 });
      index = Math.max(0, Math.min(CELESTA_NOTES.length - 1, index + Math.floor(rng() * 5) - 2));
      step += 2 + Math.floor(rng() * 3) * 2;
    }
  }
  // Конец строки — «искры»: аккорд вверх на две октавы выше, шестнадцатыми.
  if (bar === 3 && song.lead === 'celesta') {
    chord.forEach((midi, i) => events.push({ type: 'celesta', beat: at(steps - 4 + i), midi: midi + 24, velocity: 0.3, length: 0.5, sparkle: true }));
  }
  return events;
}

/** Порядок песен: все по разу вразнобой, потом заново; одна и та же подряд не играет. */
export function shuffledSongs(previous = -1, random = Math.random) {
  const order = SONGS.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order[0] === previous) order.push(order.shift());
  return order;
}

/** Тишина между песнями, с. */
const SONG_GAP_SECONDS = 2;
/** Сколько секунд вперёд планируются ноты и как часто проверять, с. */
const LOOKAHEAD_SECONDS = 0.3;
const SCHEDULE_INTERVAL_MS = 50;

export class LofiMusic {
  /** @param {{ hub?: AudioHub, createContext?: () => AudioContext | null }} [options] */
  constructor({ hub, createContext } = {}) {
    this.ctx = null;
    this.volume = 1;
    this.enabled = true;
    this.hidden = false;
    /** Песни, которые ещё сыграют; первая — та, что звучит. */
    this.queue = shuffledSongs();
    this.bar = 0;
    this.nextBarTime = 0;
    this.timer = null;
    /** Приглушена (меню паузы, компьютер — НГ-2а). */
    this.muffled = false;
    this.hub = hub ?? new AudioHub({ createContext });
    this.hub.add(this);
  }

  /** Громкость 0…100 и выключатель из настроек («Музыка»). */
  setVolume(volume, on) {
    this.volume = Math.max(0, Math.min(100, volume)) / 100;
    this.enabled = on;
    this.#applyGain();
    this.#updateRunning();
  }

  /** Действие игрока: браузер разрешает звук (см. AudioHub.unlock). */
  unlock() {
    this.hub.unlock();
  }

  /**
   * Приглушить (меню паузы или компьютер открыты) или вернуть: громкость MUFFLE_LEVEL и срез верхов,
   * плавно. Вызывается каждый кадр — меняется только при смене состояния.
   */
  setMuffled(on) {
    if (on === this.muffled) return;
    this.muffled = on;
    this.#applyMuffle();
  }

  #applyMuffle() {
    if (!this.duck) return;
    const now = this.ctx.currentTime;
    this.duck.gain.cancelScheduledValues(now);
    this.duck.gain.setTargetAtTime(this.muffled ? MUFFLE_LEVEL : 1, now, MUFFLE_TIME_CONSTANT);
    this.muffle.frequency.cancelScheduledValues(now);
    this.muffle.frequency.setTargetAtTime(this.muffled ? MUFFLE_CUTOFF_HZ : OPEN_CUTOFF_HZ, now, MUFFLE_TIME_CONSTANT);
  }

  /** Вкладка браузера скрыта — тишина; вернулась — играет дальше. */
  setHidden(hidden) {
    this.hub.setHidden(hidden);
  }

  // ---------- слушатель AudioHub ----------

  attach(ctx) {
    this.ctx = ctx;
    this.#buildGraph();
    this.#updateRunning();
  }

  wantsAudio() {
    return this.enabled && this.volume > 0;
  }

  onHidden(hidden) {
    this.hidden = hidden;
    this.#updateRunning();
  }

  #buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    // Приглушение (НГ-2а): громкость и фильтр после общей громкости, перед динамиками.
    this.duck = ctx.createGain();
    this.duck.gain.value = this.muffled ? MUFFLE_LEVEL : 1;
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = this.muffled ? MUFFLE_CUTOFF_HZ : OPEN_CUTOFF_HZ;
    this.muffle.Q.value = 0.5;
    this.master.connect(this.duck).connect(this.muffle);
    // Челеста и бубенцы — мимо тёплого фильтра: звенят.
    this.bright = ctx.createGain();
    this.bright.connect(this.master);
    // Тёплый звук: срезать верх, как у старой записи.
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 2600;
    this.tone.Q.value = 0.3;
    this.tone.connect(this.master);
    /** Подключена ли музыка к динамикам: выключенная — отключена полностью (см. #updateRunning). */
    this.connected = false;
    // «Плавание» плёнки: медленное колебание высоты всех нот.
    this.wobble = ctx.createOscillator();
    this.wobble.frequency.value = 0.35;
    this.wobbleDepth = ctx.createGain();
    this.wobbleDepth.gain.value = 6; // центов
    this.wobble.connect(this.wobbleDepth);
    this.wobble.start();
    this.noise = this.#noiseBuffer(2);
    this.#startVinyl();
    this.#applyGain();
  }

  #applyGain() {
    if (!this.master) return;
    const now = this.ctx.currentTime;
    const target = this.enabled ? this.volume * MUSIC_LEVEL : 0;
    this.master.gain.cancelScheduledValues(now);
    // Выключение — сразу тишина; изменение громкости — плавно, без щелчка.
    if (target === 0) this.master.gain.setValueAtTime(0, now);
    else this.master.gain.setTargetAtTime(target, now, 0.1);
  }

  /** Подключить музыку к динамикам или отключить полностью. */
  #connect(on) {
    if (on === this.connected) return;
    if (on) this.muffle.connect(this.ctx.destination);
    else this.muffle.disconnect();
    this.connected = on;
  }

  #updateRunning() {
    if (!this.ctx) return;
    const play = this.enabled && this.volume > 0 && !this.hidden;
    // Выключенная музыка отключается от динамиков: приостановки звука мало — Safari на iPhone после
    // звонка или уведомления может сам возобновить звук (пользователь 2026-12-07: «выключение не отключает»).
    // Сам контекст остаётся работать, если звучат эффекты (AudioHub.refresh).
    this.#connect(play);
    if (play && !this.timer) {
      this.nextBarTime = Math.max(this.nextBarTime, this.ctx.currentTime + 0.1);
      this.timer = setInterval(() => this.#schedule(), SCHEDULE_INTERVAL_MS);
    } else if (!play) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.hub.refresh();
  }

  #schedule() {
    const ctx = this.ctx;
    // После долгой паузы не догонять пропущенное — начать с ближайшего такта.
    if (this.nextBarTime < ctx.currentTime) this.nextBarTime = ctx.currentTime + 0.05;
    while (this.nextBarTime < ctx.currentTime + LOOKAHEAD_SECONDS) {
      const song = SONGS[this.queue[0]];
      const beatSeconds = 60 / song.bpm;
      for (const event of barEvents(song, this.bar)) this.#play(event, this.nextBarTime + event.beat * beatSeconds, beatSeconds);
      this.bar += 1;
      this.nextBarTime += song.beats * beatSeconds;
      if (this.bar < SONG_BARS) continue;
      this.bar = 0;
      this.nextBarTime += SONG_GAP_SECONDS;
      const played = this.queue.shift();
      if (this.queue.length === 0) this.queue = shuffledSongs(played);
    }
  }

  #play(event, time, beatSeconds) {
    const length = (event.length ?? 0.25) * beatSeconds;
    switch (event.type) {
      case 'chord':
        event.midi.forEach((midi, i) => this.#keys(midi, time + i * 0.012, length, event.velocity * 0.16));
        break;
      case 'bass':
        this.#bass(event.midi, time, length, event.velocity * 0.32);
        break;
      case 'celesta':
        this.#celesta(event.midi, time, event.velocity * 0.1);
        break;
      case 'vibes':
        this.#vibes(event.midi, time, length, event.velocity * 0.13);
        break;
      case 'flute':
        this.#flute(event.midi, time, length, event.velocity * 0.1);
        break;
      case 'pluck':
        this.#pluck(event.midi, time, event.velocity * 0.17);
        break;
      case 'hat':
        this.#noiseHit(time, event.velocity * 0.045, 'highpass', 7000, 0.05, this.bright);
        break;
      case 'kick':
        this.#kick(time, event.velocity * 0.6);
        break;
      case 'snare':
        this.#snare(time, event.velocity * 0.22);
        break;
      case 'bell':
        this.#bell(time, event.velocity * 0.05);
        break;
      default:
        break;
    }
  }

  /** Электропиано: синус с тихим треугольником октавой выше, мягкая атака и долгое затухание. */
  #keys(midi, time, length, level) {
    const ctx = this.ctx;
    const freq = midiToFrequency(midi);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.02);
    gain.gain.setTargetAtTime(level * 0.5, time + 0.05, 0.4);
    gain.gain.setTargetAtTime(0, time + length, 0.25);
    gain.connect(this.tone);
    for (const [type, mult, amount] of [['sine', 1, 1], ['triangle', 2, 0.18]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq * mult;
      this.wobbleDepth.connect(osc.detune);
      const g = ctx.createGain();
      g.gain.value = amount;
      osc.connect(g).connect(gain);
      osc.start(time);
      osc.stop(time + length + 1.5);
      osc.onended = () => this.wobbleDepth.disconnect(osc.detune);
    }
  }

  /** Челеста: чистый тон и тихий звонкий обертон, мгновенная атака, долгое затухание. */
  #celesta(midi, time, level) {
    const ctx = this.ctx;
    const freq = midiToFrequency(midi);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.004);
    gain.gain.setTargetAtTime(0, time + 0.004, 0.45);
    gain.connect(this.bright);
    for (const [mult, amount] of [[1, 1], [4, 0.12], [6.8, 0.04]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.value = amount;
      osc.connect(g).connect(gain);
      osc.start(time);
      osc.stop(time + 2.5);
    }
  }

  /** Голос мелодии: осциллятор через свою огибающую. */
  #voice(output, type, frequency, amount, time, stop) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = this.ctx.createGain();
    gain.gain.value = amount;
    osc.connect(gain).connect(output);
    osc.start(time);
    osc.stop(stop);
    return osc;
  }

  /** Вибрафон: мягкий удар, долгий звон и медленное дрожание громкости. */
  #vibes(midi, time, length, level) {
    const freq = midiToFrequency(midi);
    const stop = time + length + 2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.008);
    gain.gain.setTargetAtTime(0, time + 0.05 + length * 0.5, 0.5);
    const tremolo = this.ctx.createGain();
    tremolo.gain.value = 0.85;
    this.#voice(tremolo.gain, 'sine', 4.5, 0.15, time, stop);
    gain.connect(tremolo).connect(this.bright);
    this.#voice(gain, 'sine', freq, 1, time, stop);
    this.#voice(gain, 'sine', freq * 4, 0.07, time, stop);
  }

  /** Флейта: плавная атака, дрожание высоты под конец ноты, немного дыхания. */
  #flute(midi, time, length, level) {
    const freq = midiToFrequency(midi);
    const stop = time + length + 0.5;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.06);
    gain.gain.setTargetAtTime(0, time + Math.max(0.1, length - 0.06), 0.08);
    gain.connect(this.bright);
    const vibrato = this.ctx.createGain();
    vibrato.gain.setValueAtTime(0, time);
    vibrato.gain.linearRampToValueAtTime(freq * 0.006, time + 0.5);
    this.#voice(vibrato, 'sine', 5, 1, time, stop);
    vibrato.connect(this.#voice(gain, 'sine', freq, 1, time, stop).frequency);
    this.#voice(gain, 'triangle', freq, 0.25, time, stop);
    this.#noiseHit(time, level * 0.12, 'bandpass', freq * 2, 0.12, this.bright, 2);
  }

  /** Гитара: щипок, яркость быстро уходит. */
  #pluck(midi, time, level) {
    const freq = midiToFrequency(midi);
    const stop = time + 1.6;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 6, time);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.5, time + 0.35);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.005);
    gain.gain.setTargetAtTime(0, time + 0.01, 0.35);
    filter.connect(gain).connect(this.bright);
    this.#voice(filter, 'triangle', freq, 1, time, stop);
    this.#voice(filter, 'sawtooth', freq, 0.18, time, stop);
  }

  /** Бубенцы: высокий узкий шум и два негармоничных звона, быстро гаснут. */
  #bell(time, level) {
    this.#noiseHit(time, level, 'bandpass', 8000, 0.09, this.bright, 4);
    const ctx = this.ctx;
    for (const freq of [5300, 7900]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * (0.98 + Math.random() * 0.04);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(level * 0.5, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
      osc.connect(gain).connect(this.bright);
      osc.start(time);
      osc.stop(time + 0.15);
    }
  }

  #bass(midi, time, length, level) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = midiToFrequency(midi);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.015);
    gain.gain.setTargetAtTime(0, time + length * 0.7, 0.12);
    osc.connect(gain).connect(this.tone);
    osc.start(time);
    osc.stop(time + length + 0.6);
  }

  #kick(time, level) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(110, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
    osc.connect(gain).connect(this.tone);
    osc.start(time);
    osc.stop(time + 0.4);
  }

  #noiseHit(time, level, filterType, frequency, decay, output = this.tone, q = 1) {
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + decay);
    source.connect(filter).connect(gain).connect(output);
    source.start(time, Math.random() * 1.5);
    source.stop(time + decay + 0.05);
  }

  #snare(time, level) {
    this.#noiseHit(time, level, 'bandpass', 1800, 0.18);
  }

  /** Треск винила: тихое шипение и редкие щелчки, по кругу. */
  #startVinyl() {
    const ctx = this.ctx;
    const seconds = 4;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const rng = seededRandom(42);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (rng() * 2 - 1) * 0.006;
      if (rng() < 0.00012) data[i] += (rng() * 2 - 1) * 0.35;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3000;
    filter.Q.value = 0.5;
    source.connect(filter).connect(this.master);
    source.start();
  }

  #noiseBuffer(seconds) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }
}
