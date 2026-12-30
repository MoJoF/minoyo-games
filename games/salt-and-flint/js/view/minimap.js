// Мини-карта: ромб, в котором клетка — одна точка. Чужие показаны крестиками, свои квадратами.
import { BUILDINGS } from '../data/rules.js';
import { HALF_W, toWorld } from './iso.js';
import { makeCanvas } from './sprites.js';

const COLORS = ['#2f5a44', '#3c7396', '#74adb8', '#6f6a74', '#a8703f', '#86a557'];

export function createMinimap(canvas, match, camera) {
  const { grid } = match, n = grid.n, base = makeCanvas(n * 2, n), g = base.getContext('2d'), c = canvas.getContext('2d'); let version = 0;
  canvas.width = n * 2; canvas.height = n;
  const spot = (x, y) => [x - y + n, (x + y) / 2];
  function paint() { version = grid.version; g.clearRect(0, 0, n * 2, n); for (let i = 0; i < n * n; i++) { const x = i % n, y = (i - x) / n, [px, py] = spot(x, y); g.fillStyle = grid.block[i] === 2 ? '#1f3a3a' : grid.road[i] ? '#d19a4e' : COLORS[grid.ground[i]]; g.fillRect(px - 1, Math.floor(py), 2, 1); } }
  return {
    draw() {
      if (version !== grid.version) paint(); c.clearRect(0, 0, n * 2, n); c.drawImage(base, 0, 0);
      c.strokeStyle = '#d19a4e'; c.lineWidth = 1; c.beginPath(); c.moveTo(n, 0.5); c.lineTo(2 * n - 1, n / 2); c.lineTo(n, n - 0.5); c.lineTo(1, n / 2); c.closePath(); c.stroke();
      for (const b of match.state.buildings) { if (BUILDINGS[b.kind].flat) continue; const s = BUILDINGS[b.kind].size, [x, y] = spot(b.x + s / 2, b.y + s / 2); c.fillStyle = b.side ? '#e28a6a' : '#e9dfc2'; c.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), Math.max(1, s), Math.max(1, s)); }
      for (const u of match.state.units) { const [x, y] = spot(u.x, u.y).map(Math.round); if (u.side) { c.fillStyle = '#e0602f'; c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); } else if (u.squad) { c.fillStyle = '#7fb2e0'; c.fillRect(x, y, 2, 2); } }
      const [l, t, r, b] = camera.view(); c.strokeStyle = '#e9dfc2'; c.lineWidth = 1; const k = HALF_W; c.strokeRect(Math.round(l / k + n) + 0.5, Math.round(t / k) + 0.5, Math.round((r - l) / k), Math.round((b - t) / k));
    },
    /** Точка мини-карты (доли от 0 до 1) в клетки. */
    at: (fx, fy) => toWorld((fx * 2 * n - n) * HALF_W, fy * n * HALF_W),
  };
}
