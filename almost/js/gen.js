// Общие приёмы для построения уровней: комнаты между линиями, проёмы, расстановка вещей подальше друг от друга.
import { CELL, cellOf, field, midOf, blocked } from './map.js';

/** Связный план: какие соседние комнаты точно соединены (остов дерева), чтобы не было запертых мест. */
export function spanning(rng, cols, rows) {
  const seen = new Set(['0,0']), stack = [[0, 0]], links = new Set();
  while (stack.length) {
    const k = rng() < 0.75 ? stack.length - 1 : Math.floor(rng() * stack.length), [i, j] = stack[k];   // иногда ветвимся из середины: меньше длинных кишок
    const next = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < cols && b < rows && !seen.has(a + ',' + b));
    if (!next.length) { stack.splice(k, 1); continue; }
    const [a, b] = rng.pick(next); seen.add(a + ',' + b); stack.push([a, b]); links.add(edge(i, j, a, b));
  }
  return links;
}
/** Имя стены между двумя соседними комнатами: 'x' — между левой и правой, 'z' — между верхней и нижней. */
export const edge = (i, j, a, b) => (j === b ? `x${Math.min(i, a)},${j}` : `z${i},${Math.min(j, b)}`);
/** Линии сетки с неравным шагом: от 0 до size. */
export function lines(rng, size, lo, hi) {
  const L = [0]; for (;;) { const at = L[L.length - 1] + rng.int(lo, hi); if (at > size - 1 - lo) break; L.push(at); } L.push(size - 1); return L;
}
/** Прямоугольник клеток одним видом. */
export function fill(m, A, x0, z0, x1, z1, v) { for (let j = Math.max(0, z0); j <= Math.min(m.h - 1, z1); j++) for (let i = Math.max(0, x0); i <= Math.min(m.w - 1, x1); i++) A[j * m.w + i] = v; }

/** Расставляет n мест как можно дальше друг от друга и от уже занятых: из точек list, считая путь ногами. */
export function spread(m, list, taken, n, rng) {
  const best = new Float32Array(list.length).fill(1e9), out = [];
  const near = (x, z) => { const F = field(m, null, x, z); list.forEach(([a, b], i) => { best[i] = Math.min(best[i], F[cellOf(m, a, b)]); }); };
  for (const [x, z] of taken) near(x, z);
  for (let k = 0; k < n; k++) {
    const order = list.map((_, i) => i).filter((i) => best[i] < 6e4 && best[i] > 0).sort((a, b) => best[b] - best[a]); if (!order.length) break;
    const i = order[Math.floor(rng() * Math.min(order.length, 1 + order.length * 0.12))]; out.push(list[i]); near(...list[i]);   // не всегда самое дальнее: иначе вещи всегда лежали бы по углам
  }
  return out;
}
/** Стена рядом с точкой, на которую можно что-нибудь повесить: { x, z — на поверхности стены, a — куда смотрит }. */
export function wallNear(m, x, z, wide = 1) {
  const W = m.w; let best = null, near = 1e9; const n = Math.ceil(wide / 2 / CELL);
  for (let j = 1; j < m.h - 1; j++) for (let i = 1; i < W - 1; i++) {
    const c = j * W + i, px = (i + 0.5) * CELL, pz = (j + 0.5) * CELL, d = Math.hypot(px - x, pz - z); if (m.wall[c] || m.low[c] || m.doorAt[c] || d >= near) continue;
    for (const [di, dj, a] of [[0, -1, Math.PI], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]]) {   // a — направление от стены в комнату
      let ok = true; for (let k = -n; k <= n && ok; k++) { const w = c + dj * W + di + (di ? k * W : k), f = c + (di ? k * W : k), f2 = f - dj * W - di; ok = m.wall[w] > 0 && !m.top[w] && !m.wall[f] && !m.low[f] && !m.doorAt[f] && !m.wall[f2]; }
      if (ok) { near = d; best = { x: px + di * CELL / 2, z: pz + dj * CELL / 2, a }; break; }
    }
  }
  return best;
}
/** Свободная точка рядом: середина ближайшей пустой клетки. */
export function openNear(m, x, z) {
  let best = null, near = 1e9; for (let c = 0; c < m.wall.length; c++) { if (m.wall[c] || m.doorAt[c]) continue; const [a, b] = midOf(m, c), d = Math.hypot(a - x, b - z); if (d < near && !blocked(m, null, a, b)) { near = d; best = [a, b]; } } return best;
}
