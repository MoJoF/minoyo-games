// --- ВИЗУАЛЬНЫЕ ЭФФЕКТЫ: частицы, всплывающие очки, уведомления, тряска ---
import { state } from './state.js';
import { recordEvent } from './online/events.js';

const r1 = (v) => Math.round(v * 10) / 10;

export class Particle {
  constructor(x, y, color) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.size = Math.random() * 3 + 2;
    const angle = Math.random() * Math.PI * 2;
    const spd = Math.random() * 4 + 1.5;
    this.vx = Math.cos(angle) * spd;
    this.vy = Math.sin(angle) * spd;
    this.alpha = 1;
    this.decay = Math.random() * 0.03 + 0.02;
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.alpha -= this.decay;
  }

  draw(c) {
    c.globalAlpha = Math.max(0, this.alpha);
    c.fillStyle = this.color;
    c.fillRect(this.x, this.y, this.size, this.size);
  }
}

const MAX_PARTICLES = 600;

// Выпустить count частиц из точки; speedMult разгоняет их (для взрывов).
export function spawnParticles(x, y, color, count, speedMult = 1) {
  recordEvent(['p', r1(x), r1(y), color, count, speedMult]);
  for (let i = 0; i < count; i++) {
    if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
    const p = new Particle(x, y, color);
    p.vx *= speedMult;
    p.vy *= speedMult;
    state.particles.push(p);
  }
}

// Всплывающий текст над местом события («+50», «Мультимяч»).
export function addFloater(text, x, y, color = '#ffffff', size = 14) {
  recordEvent(['f', text, r1(x), r1(y), color, size]);
  state.floaters.push({ text, x, y, color, size, life: 50, maxLife: 50 });
}

// Сообщение по центру экрана на несколько секунд.
export function showNotice(text, steps = 180) {
  recordEvent(['n', text, steps]);
  state.notice = { text, timer: steps };
}

export function shake(amount) {
  recordEvent(['k', amount]);
  state.screenShake = Math.max(state.screenShake, amount);
}

export function hitStop(steps) {
  state.hitStop = Math.max(state.hitStop, steps);
}

export function updateEffects() {
  const { particles, floaters } = state;
  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].update();
    if (particles[i].alpha <= 0) particles.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 0.7;
    f.life--;
    if (f.life <= 0) floaters.splice(i, 1);
  }
  if (state.notice && state.notice.timer > 0) state.notice.timer--;
  if (state.screenShake > 0) state.screenShake--;
}
