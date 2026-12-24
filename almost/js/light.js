// Свет ламп: считается один раз при постройке уровня. На каждую клетку — сколько света от ровных ламп (r), от мигающих (g)
// и насколько место открытое (b): у стен темнее. Дверь свет не держит. a — небо: 0 — под крышей, половина — под небом, но в тени, полный — на солнце.
import { CELL, ray } from './map.js';
const FAR = 7.5, wall = (m, dr, c) => c < 0 || (m.wall[c] > 0 && (!m.top[c] || m.top[c] > 17) && !m.low[c]);
export const FULL = 1.6;   // такой свет записан как 255

/** on — какие дела уже сделаны: от них зажигаются лампы с номером; sun — { a, up } откуда светит солнце: сторона и высота, в углах. */
export function bake(m, on = [], sun = null) {
  const n = m.w * m.h, L = [new Float32Array(n), new Float32Array(n)], out = new Uint8Array(n * 4), W = m.w;
  for (const l of m.lamps) {
    const far = l.far || FAR, R = Math.ceil(far / CELL), force = l.k || 1; if (l.kind > 1 || (l.on !== undefined && !on[l.on])) continue; const A = L[l.kind], ci = Math.floor(l.x / CELL), cj = Math.floor(l.z / CELL);
    for (let j = Math.max(0, cj - R); j <= Math.min(m.h - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(m.w - 1, ci + R); i++) {
      const c = j * m.w + i; if (m.wall[c]) continue; const dx = (i + 0.5) * CELL - l.x, dz = (j + 0.5) * CELL - l.z, d = Math.hypot(dx, dz); if (d > far) continue;
      const k = Math.max(0, 1 - d / far); let v = k * k / (0.55 + d * d * 0.11 * (FAR / far) ** 1.5) * 0.62 * force; if (d > 0.3 && ray(m, null, l.x + 0.01, l.z + 0.01, dx, dz, d, wall) < d - 0.05) v *= 0.14; A[c] += v;   // за углом — только отражённый свет
    }
  }
  /** Тень от солнца: идём от клетки к нему и смотрим, не выше ли луча стоит стена. */
  const lit = (c) => { if (!sun) return true; const i = c % W, j = (c - i) / W, dx = Math.sin(sun.a), dz = -Math.cos(sun.a), rise = Math.tan(sun.up) * CELL; for (let k = 1; k < 110; k++) { const x = Math.floor(i + 0.5 + dx * k), z = Math.floor(j + 0.5 + dz * k); if (x < 0 || z < 0 || x >= W || z >= m.h) return true; const q = z * W + x; if (m.wall[q] && m.y[q] + (m.cap[q] || m.top[q]) / 10 > m.y[c] + rise * k) return false; } return true; };
  for (let c = 0; c < n; c++) {
    let a = L[0][c], b = L[1][c], o = 1; const near = [c - 1, c + 1, c - W, c + W, c - W - 1, c - W + 1, c + W - 1, c + W + 1].filter((q) => q >= 0 && q < n);
    if (m.wall[c]) { const free = near.filter((q) => !m.wall[q]); a = b = 0; for (const q of free) { a += L[0][q] / free.length; b += L[1][q] / free.length; } a *= 0.7; b *= 0.7; o = 0.35; } else o = 1 - near.filter((q) => m.wall[q]).length * 0.045;
    out[c * 4] = Math.min(255, a / FULL * 255); out[c * 4 + 1] = Math.min(255, b / FULL * 255); out[c * 4 + 2] = o * 255; out[c * 4 + 3] = m.ceil[c] || (m.wall[c] && !m.top[c]) || (m.cap[c] && !m.wall[c]) ? 0 : lit(c) ? 255 : 128;
  }
  return out;
}
