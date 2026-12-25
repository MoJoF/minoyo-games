// Место, где сейчас Юна: сцена, свет обоих миров, ходьба и столкновения. Без DOM — работает и в проверках.
import { createKit, raster, shade } from './iso.js';

const R = 3.5, UP = 6, DOWN = 9, TALL = 18, SPEED = 46;   // полуширина Юны, на какую ступеньку поднимется и с какой спустится, рост, скорость в точках за секунду

export function createWorld(place, st, [x, y, z]) {
  const w = { place, st, S: null, solids: [], x, y, z, face: 'front', left: false, moving: false, walked: 0 };
  let views = {};
  /** Перестроить сцену после того, как в ней что-то изменилось. */
  w.rebuild = () => { const k = createKit(); place.build(k, st); w.S = raster(k.things); w.solids = k.things.filter((t) => t.kind !== 'art' && !t.ghost); views = {}; };
  /** Точки сцены в одном из миров: silent — без наушников, heard — в наушниках. */
  w.view = (mode) => (views[mode] ||= (() => { const ink = new Uint8Array(w.S.w * w.S.h); return { S: w.S, mode, bits: shade(w.S, place.LOOK[mode](st), ink), ink }; })());

  const over = (t, px, py, r) => (t.kind === 'disc' ? Math.hypot(px - t.cx, py - t.cy) < t.r + r : px >= t.x0 - r && px < t.x1 + r && py >= t.y0 - r && py < t.y1 + r);
  /** Высота пола под точкой или null, если там пусто или слишком глубоко. */
  w.floor = (px, py, from = w.z) => { let best = null; for (const t of w.solids) if (t.z1 <= from + UP && t.z1 >= from - DOWN && over(t, px, py, 0) && (best === null || t.z1 > best)) best = t.z1; return best; };
  w.free = (px, py) => {
    const f = w.floor(px, py); if (f === null) return false;
    for (const [a, b] of [[-R, 0], [R, 0], [0, -R], [0, R]]) if (w.floor(px + a, py + b, f) === null) return false;
    for (const t of w.solids) if (t.z1 > f + UP && t.z0 < f + TALL && over(t, px, py, R)) return false; return true;
  };
  /** Шаг: mx и my — куда на экране (вправо и вниз), dt — секунды. walked — путь в точках экрана: по нему переставляются ноги. */
  w.walk = (mx, my, dt, gate) => {
    const l = Math.hypot(mx, my); w.moving = false; if (l < 0.05) return;
    const k = SPEED * Math.min(1, l) * dt / l, sx = mx * k, sy = my * k * 0.72, dx = sy + sx / 2, dy = sy - sx / 2;   // по вертикали экрана мир сжат, поэтому и шаг короче
    if (Math.abs(mx) > 0.15 * l) w.left = mx < 0; w.face = Math.abs(my) < 0.4 * Math.abs(mx) ? 'side' : my < 0 ? 'back' : 'front';   // боком — когда вверх или вниз почти не идёт
    const whole = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(whole));
    for (let i = 0; i < n; i++) {
      const a = dx / n, b = dy / n, was = [w.x, w.y], ok = (px, py) => w.free(px, py) && !(gate && gate(px, py, w.z));
      if (ok(w.x + a, w.y + b)) { w.x += a; w.y += b; } else if (ok(w.x + a, w.y)) w.x += a; else if (ok(w.x, w.y + b)) w.y += b; else break;
      const step = Math.hypot(w.x - was[0], w.y - was[1]); if (step < 1e-3) break; w.moving = true; w.walked += k * l * step / whole;
    }
  };
  /** Ноги плавно догоняют ступеньку. */
  w.settle = (dt) => { const f = w.floor(w.x, w.y); if (f === null) return; const d = f - w.z; w.z = Math.abs(d) < 0.3 ? f : w.z + Math.sign(d) * Math.min(Math.abs(d), dt * 46); };
  w.rebuild(); return w;
}
