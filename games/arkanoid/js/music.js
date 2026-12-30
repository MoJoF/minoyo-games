// --- ФОНОВАЯ МУЗЫКА: простой чиптюн-секвенсор на Web Audio ---
// Бас на долях + арпеджио по аккордам. У каждого мира своя тональность, лад и темп.
import { sound } from './sound.js';
import { settings } from './storage.js';

const PROGRESSIONS = {
  major: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]],  // I–V–vi–IV
  minor: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]]  // i–VI–III–VII
};

const DEFAULT_THEME = { root: 57, tempo: 112, mode: 'minor', wave: 'square' };
const STEPS_PER_LOOP = 64; // 4 такта по 16 шестнадцатых

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

class Music {
  constructor() {
    this.enabled = settings.music;
    this.playing = false;
    this.theme = { ...DEFAULT_THEME };
    this.timer = null;
    this.master = null;
    this.nextTime = 0;
    this.stepIdx = 0;
  }

  setTheme(theme) {
    this.theme = { ...DEFAULT_THEME, ...(theme || {}) };
  }

  // Запускает музыку, если она включена и браузер уже разрешил звук.
  ensure() {
    if (!this.enabled || this.playing || document.hidden) return;
    sound.init();
    const ctx = sound.ctx;
    if (!ctx) return;
    this.master = ctx.createGain();
    this.master.gain.value = 0.045;
    this.master.connect(ctx.destination);
    this.playing = true;
    this.nextTime = ctx.currentTime + 0.05;
    this.stepIdx = 0;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stop() {
    if (!this.playing) return;
    clearInterval(this.timer);
    this.timer = null;
    this.playing = false;
    const ctx = sound.ctx;
    if (ctx && this.master) {
      const m = this.master;
      m.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      setTimeout(() => m.disconnect(), 400);
    }
    this.master = null;
  }

  schedule() {
    const ctx = sound.ctx;
    if (!ctx || !this.master) return;
    const stepDur = 60 / this.theme.tempo / 4;
    // После долгого сна вкладки не догоняем пропущенное, а начинаем с текущего момента.
    if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.stepIdx, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.stepIdx = (this.stepIdx + 1) % STEPS_PER_LOOP;
    }
  }

  playStep(i, t, stepDur) {
    const prog = PROGRESSIONS[this.theme.mode] || PROGRESSIONS.minor;
    const chord = prog[Math.floor(i / 16)];
    const s = i % 16;
    const root = this.theme.root;

    if (s % 4 === 0) {
      this.note(root - 12 + chord[0], 'triangle', t, stepDur * 3.5, 0.9);
    }
    if (s % 2 === 0) {
      const arp = chord[(s / 2) % 3] + (s >= 8 ? 12 : 0);
      this.note(root + arp, this.theme.wave, t, stepDur * 1.6, 0.28);
    }
  }

  note(midi, type, t, dur, vol) {
    const ctx = sound.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(midiToFreq(midi), t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

export const music = new Music();
