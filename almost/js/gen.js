// Общие приёмы для построения уровней: комнаты между линиями, проёмы, расстановка вещей подальше друг от друга.
import { CELL, cellOf, field, level, midOf, blocked } from './map.js';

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
export function wallNear(m, x, z, wide = 1, tall = 0) { let w = null; for (const R of [8, 20, 60]) { w = hunt(m, x, z, wide, tall, R); if (w && w.d <= R * CELL) break; } if (w) delete w.d; return w; }   // сначала рядом, потом шире: на большой карте так быстрее
function hunt(m, x, z, wide, tall, R) {
  const W = m.w; let best = null, near = 1e9; const n = Math.ceil(wide / 2 / CELL);
  const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
  for (let j = Math.max(1, cj - R); j < Math.min(m.h - 1, cj + R); j++) for (let i = Math.max(1, ci - R); i < Math.min(W - 1, ci + R); i++) {
    const c = j * W + i, px = (i + 0.5) * CELL, pz = (j + 0.5) * CELL, d = Math.hypot(px - x, pz - z); if (m.wall[c] || m.stuff[c] || m.low[c] || m.doorAt[c] || d >= near || m.roof[c] - m.y[c] < tall) continue;
    for (const [di, dj, a] of [[0, -1, Math.PI], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]]) {   // a — направление от стены в комнату
      let ok = true; for (let k = -n; k <= n && ok; k++) { const w = c + dj * W + di + (di ? k * W : k), f = c + (di ? k * W : k), f2 = f - dj * W - di; ok = !m.stuff[f] && !m.stuff[f2] && !m.rise[f] && m.y[f] === m.y[c] && m.y[f2] === m.y[c] && m.wall[w] > 0 && !m.top[w] && !m.wall[f] && !m.low[f] && !m.doorAt[f] && !m.wall[f2]; }
      if (ok) { near = d; best = { d, x: px + di * CELL / 2, y: m.y[c], z: pz + dj * CELL / 2, a }; break; }
    }
  }
  return best;
}
/** Свободная точка рядом: середина ближайшей пустой клетки. */
export function openNear(m, x, z) {
  let best = null, near = 1e9; const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), R = 60; for (let j = Math.max(0, cj - R); j < Math.min(m.h, cj + R); j++) for (let i = Math.max(0, ci - R); i < Math.min(m.w, ci + R); i++) { const c = j * m.w + i; if (m.wall[c] || m.stuff[c] || m.doorAt[c]) continue; const [a, b] = midOf(m, c), d = Math.hypot(a - x, b - z); if (d < near && !blocked(m, null, a, b)) { near = d; best = [a, b]; } } return best;
}

/** Части, между которыми не пройти ногами: { id: номер части у каждой клетки, size: сколько в ней клеток }. */
export function parts(m) {
  const W = m.w, n = W * m.h, id = new Int32Array(n).fill(-1), size = [], Q = new Int32Array(n);
  for (let s = 0; s < n; s++) { if (id[s] >= 0 || m.wall[s] || m.stuff[s]) continue; const k = size.length; let a = 0, b = 0; Q[b++] = s; id[s] = k; while (a < b) { const c = Q[a++], i = c % W; for (const q of [i ? c - 1 : -1, i < W - 1 ? c + 1 : -1, c - W, c + W]) if (q >= 0 && q < n && id[q] < 0 && !m.wall[q] && !m.stuff[q] && level(m, c, q)) { id[q] = k; Q[b++] = q; } } size.push(b); }
  return { id, size };
}
/** Пробивает проёмы, чтобы в каждую заметную часть можно было попасть; мелкие запертые места закладывает стеной. least — с какого размера место стоит спасать. */
export function mend(m, skin, least = 12) {
  const W = m.w, n = W * m.h; for (let t = 0; t < 90; t++) {
    const { id, size } = parts(m); let main = 0; size.forEach((v, k) => { if (v > size[main]) main = k; }); if (!size.some((v, k) => k !== main && v >= least)) break;
    // волна из главной части: по полу бесплатно, сквозь стену — шаг; несёт с собой высоту пола, с которого вошла в стену
    const D = new Int16Array(n).fill(32767), from = new Int32Array(n).fill(-1), Y = new Float32Array(n), hit = new Set(), ends = []; let now = [], next = []; for (let c = 0; c < n; c++) if (id[c] === main) { D[c] = 0; Y[c] = m.y[c]; now.push(c); }
    for (let d = 0; d < 9 && now.length; d++) { for (const c of now) { const i = c % W, j = (c - i) / W; for (const [q, ok] of [[c - 1, i > 1], [c + 1, i < W - 2], [c - W, j > 1], [c + W, j < m.h - 2]]) { if (!ok || D[q] <= d + 1 || m.stuff[q]) continue; if (m.wall[q]) { D[q] = d + 1; from[q] = c; Y[q] = Y[c]; next.push(q); } else if (id[q] !== main && !hit.has(id[q]) && size[id[q]] >= least && d > 0 && Math.abs(m.y[q] - Y[c]) <= 0.26) { hit.add(id[q]); ends.push(c); } } } now = next; next = []; }
    if (!ends.length) break; for (const e of ends) for (let c = e; c >= 0 && m.wall[c]; c = from[c]) { m.wall[c] = 0; m.top[c] = 0; m.y[c] = Y[c]; m.rise[c] = 0; m.low[c] = 21; m.roof[c] = Math.max(m.roof[c], Y[c] + 2.3); }
  }
  const { id, size } = parts(m); let main = 0; size.forEach((v, k) => { if (v > size[main]) main = k; }); for (let c = 0; c < n; c++) if (!m.wall[c] && id[c] !== main) { m.wall[c] = skin[c]; m.top[c] = 0; m.low[c] = 0; }
}
/** Можно ли заставить вещью эти клетки, никого не заперев: проход вокруг них остаётся цельным. Пол под вещью и рядом — ровный. */
export function fits(m, cells, tall) {
  const W = m.w, own = new Set(cells), y = m.y[cells[0]], ring = new Set(); if (!cells.length) return false;
  for (const c of cells) { const i = c % W; if (i < 2 || i > W - 3 || c < W * 2 || c >= W * (m.h - 2) || m.wall[c] || m.stuff[c] || m.low[c] || m.doorAt[c] || m.rise[c] || m.y[c] !== y || m.roof[c] - y < tall) return false; for (const q of [c - 1, c + 1, c - W, c + W, c - W - 1, c - W + 1, c + W - 1, c + W + 1]) if (!own.has(q)) { if (m.doorAt[q] || m.low[q]) return false; if (!m.wall[q] && !m.stuff[q]) ring.add(q); } }
  if (!ring.size) return false; const first = ring.values().next().value, seen = new Set([first]), Q = [first]; while (Q.length) { const c = Q.pop(); for (const q of [c - 1, c + 1, c - W, c + W]) if (ring.has(q) && !seen.has(q) && level(m, c, q)) { seen.add(q); Q.push(q); } } return seen.size === ring.size;
}
