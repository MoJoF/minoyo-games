// --- ЗВУКОВОЙ ДВИЖОК (Web Audio API) ---
// Все звуки синтезируются на лету осцилляторами, внешних файлов нет.
import { settings } from './storage.js';
import { recordEvent } from './online/events.js';

class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = settings.sound;
  }

  // AudioContext создаётся только после жеста пользователя (требование браузеров).
  init() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && !document.hidden) {
      this.ctx.resume();
    }
  }

  playTone(freq, type = 'sine', duration = 0.08, gainVal = 0.15, delay = 0) {
    if (!this.enabled || !this.ctx) return;
    try {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(gainVal, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + duration);
    } catch (e) { }
  }

  // Тон со скольжением частоты (взрывы, лазеры).
  sweep(from, to, type, duration, gainVal) {
    if (!this.enabled || !this.ctx) return;
    try {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + duration);
      gain.gain.setValueAtTime(gainVal, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + duration);
    } catch (e) { }
  }

  // Вибрация на телефонах; следует за настройкой звука.
  vibrate(ms) {
    if (this.enabled && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (e) { }
    }
  }

  hitPaddle() { this.playTone(320, 'sine', 0.08, 0.2); }
  hitWall() { this.playTone(220, 'square', 0.04, 0.08); }

  hitBrick(row) {
    const freqs = [587, 523, 440, 392, 349, 293];
    const f = freqs[row % freqs.length] || 440;
    this.playTone(f, 'triangle', 0.09, 0.2);
  }

  hitSteel() {
    this.playTone(180, 'square', 0.05, 0.18);
    this.playTone(120, 'triangle', 0.05, 0.15, 0.025);
  }

  explode() { this.sweep(160, 30, 'sawtooth', 0.35, 0.3); }
  laser() { this.sweep(1200, 400, 'square', 0.07, 0.05); }
  portal() { this.sweep(300, 900, 'sine', 0.15, 0.15); }
  stun() { this.sweep(500, 80, 'sawtooth', 0.25, 0.2); }
  bossHit() { this.playTone(110, 'square', 0.12, 0.22); }

  unlock() {
    [660, 880, 1320].forEach((f, i) => this.playTone(f, 'triangle', 0.12, 0.18, i * 0.07));
  }

  powerup(bad) {
    const notes = bad ? [400, 300, 220] : [523, 659, 784];
    notes.forEach((f, i) => this.playTone(f, 'square', 0.08, 0.1, i * 0.06));
  }

  combo(mult) {
    this.playTone(500 + mult * 120, 'triangle', 0.12, 0.15);
  }

  loseLife() {
    this.playTone(180, 'sawtooth', 0.25, 0.25);
  }

  win() {
    [440, 554, 659, 880].forEach((f, i) => this.playTone(f, 'triangle', 0.2, 0.25, i * 0.12));
  }

  gameOver() {
    [300, 260, 220, 160].forEach((f, i) => this.playTone(f, 'sawtooth', 0.22, 0.2, i * 0.14));
  }
}

export const sound = new SoundFX();

// Онлайн: звуки игры хоста повторяются у гостей (см. online/events.js)
export const NET_SOUNDS = ['hitPaddle', 'hitWall', 'hitBrick', 'hitSteel', 'explode', 'laser', 'portal', 'stun',
  'bossHit', 'unlock', 'powerup', 'combo', 'loseLife', 'win', 'gameOver'];
NET_SOUNDS.forEach(name => {
  const original = sound[name].bind(sound);
  sound[name] = (...args) => {
    recordEvent(['s', name, ...args]);
    original(...args);
  };
  sound[name].local = original; // без записи — для гостей
});
