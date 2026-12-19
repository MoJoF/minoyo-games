/* ============================================================================
   МОНОПОЛИЯ — эффекты: тосты, всплывающие суммы, конфетти
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { fillRR, mw, txt, fitSize } from './engine.js';
import { invalidate } from './state.js';

/* ---------------------------- эффекты ---------------------------- */
export function fxToast(text, color) {
  fxToasts.push({ text, color: color || '#e2e8f0', t0: performance.now(), life: 3200 });
  if (fxToasts.length > 4) fxToasts.shift();
  invalidate();
}

export function fxFloat(text, x, y, color) {
  fxMoneyFx.push({ text, x, y, color: color || '#ffd166', t0: performance.now(), life: 1500 });
  invalidate();
}

export function fxConfettiBurst() {
  const colors = ['#fcd34d', '#f87171', '#4ade80', '#60a5fa', '#c084fc', '#f472b6', '#34d399'];
  const now = performance.now();
  for (let i = 0; i < 110; i++) {
    fxConfetti.push({
      x0: 80 + Math.random() * 840,
      y0: -40 - Math.random() * 260,
      vx: (Math.random() - 0.5) * 130,
      vy: 130 + Math.random() * 210,
      w: 9 + Math.random() * 12,
      h: 6 + Math.random() * 9,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 7,
      color: colors[i % colors.length],
      t0: now,
      life: 4200 + Math.random() * 1600,
    });
  }
  invalidate();
}

export const fxActive = () => !!(fxToasts.length || fxMoneyFx.length || fxConfetti.length);

/* время идёт: выбрасываем устаревшие частицы и перерисовываем сцену */
export function fxTick() {
  const now = performance.now();
  while (fxToasts.length && now - fxToasts[0].t0 > fxToasts[0].life) fxToasts.shift();
  while (fxMoneyFx.length && now - fxMoneyFx[0].t0 > fxMoneyFx[0].life) fxMoneyFx.shift();
  if (fxConfetti.length) {
    fxConfetti = fxConfetti.filter(q => now - q.t0 < q.life);
    if (!fxConfetti.length) fxConfetti = [];
  }
  if (fxActive()) invalidate();
}

/* ---------------------------- отрисовка ---------------------------- */
/* тосты и суммы — над доской */
export function drawFxBoard(c) {
  const now = performance.now();
  let ty = 30;
  for (const t of fxToasts) {
    const age = now - t.t0;
    const a = age < 250 ? age / 250 : (age > t.life - 350 ? Math.max(0, (t.life - age) / 350) : 1);
    c.save();
    c.globalAlpha = a;
    const fs = 25, pad = 26;
    const tw = Math.min(760, mw(c, t.text, fs, 700) + pad * 2);
    const x = 500 - tw / 2;
    fillRR(c, x, ty, tw, 46, 23, 'rgba(15,23,42,0.92)', t.color, 2);
    txt(c, t.text, 500, ty + 24, fitSize(c, t.text, fs, 700, tw - 18), 700, t.color);
    c.restore();
    ty += 56;
  }
  for (const f of fxMoneyFx) {
    const k = (now - f.t0) / f.life;
    if (k < 0 || k > 1) continue;
    c.save();
    c.globalAlpha = 1 - k * k;
    txt(c, f.text, f.x, f.y - 70 * k, 30, 900, f.color);
    c.restore();
  }
}

/* конфетти — поверх всего, включая окна */
export function drawFxOverlay(c) {
  if (!fxConfetti.length) return;
  const now = performance.now();
  c.save();
  for (const q of fxConfetti) {
    const t = (now - q.t0) / 1000;
    const x = q.x0 + q.vx * t, y = q.y0 + q.vy * t + 190 * t * t;
    const a = q.life - (now - q.t0) < 500 ? Math.max(0, (q.life - (now - q.t0)) / 500) : 1;
    c.save();
    c.globalAlpha = a;
    c.translate(x, y);
    c.rotate(q.rot + q.vr * t);
    c.fillStyle = q.color;
    c.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
    c.restore();
  }
  c.restore();
}
