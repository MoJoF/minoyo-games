// Мелочи, которые нужны всем: случайные числа из зерна, углы, плавность.
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** Поворот от угла a к углу b кратчайшим путём. */
export const turn = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
/** Угол, под которым из точки видно сторону (dx, dz): 0 — на север (−z), растёт вправо. */
export const heading = (dx, dz) => Math.atan2(dx, -dz);

/** Случайные числа из зерна: одно зерно — один и тот же уровень у всех игроков. */
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));   // целое от a до b включительно
  r.pick = (list) => list[Math.floor(r() * list.length)];
  r.mix = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
  return r;
}
