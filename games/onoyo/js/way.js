// Дорога в обход препятствий: спутницы и те, кого ведут домой, обходят дома, камни и воду, а не упираются в них.
// Место делим на клетки по 0,4 метра (иначе не найти узкие двери), путь ищем по ним (A*), потом спрямляем: идти надо от угла к углу, а не по лесенке.
const Q = 0.4, PAD = 0.45, CAP = 14000, grids = new WeakMap(), ways = new WeakMap(), extra = new WeakMap();
/** То, что стоит в месте не всегда: сани, накрытый стол, занятая постель. list — прямоугольники, пустой — ничего такого нет. */
export const block = (R, list) => { const L = list && list.length ? list : null; if ((extra.get(R) || null) !== L) extra.set(R, L); };

/** Клетки места: 1 — стена, камень или край; воду узнаём, когда до клетки дошла очередь (2 — сухо, 3 — глубоко). */
function gridOf(R) {
  const more = extra.get(R) || null; let G = grids.get(R); if (G && G.more === more) return G; const { x0, x1, z0, z1 } = R.b, nx = Math.ceil((x1 - x0) / Q), nz = Math.ceil((z1 - z0) / Q), cell = new Uint8Array(nx * nz); G = { R, x0, z0, nx, nz, cell, more };
  const mark = (ax, bx, az, bz, hit) => { for (let j = Math.max(0, Math.floor((az - z0) / Q)); j <= Math.min(nz - 1, Math.floor((bz - z0) / Q)); j++) for (let i = Math.max(0, Math.floor((ax - x0) / Q)); i <= Math.min(nx - 1, Math.floor((bx - x0) / Q)); i++) if (hit(x0 + (i + 0.5) * Q, z0 + (j + 0.5) * Q)) cell[j * nx + i] = 1; };
  for (const c of R.colliders) { const r = c.r + PAD; mark(c.x - r, c.x + r, c.z - r, c.z + r, (x, z) => Math.hypot(x - c.x, z - c.z) < r); }
  for (const c of more ? [...R.boxes, ...more] : R.boxes) { const a = c.hx + PAD, b = c.hz + PAD; mark(c.x - a, c.x + a, c.z - b, c.z + b, (x, z) => Math.abs(x - c.x) < a && Math.abs(z - c.z) < b); }
  grids.set(R, G); return G;
}
const open = (G, i, j) => {
  if (i < 0 || j < 0 || i >= G.nx || j >= G.nz) return false; const k = j * G.nx + i; if (G.cell[k]) return G.cell[k] === 2;
  const wet = G.R.wet && G.R.wet(G.x0 + (i + 0.5) * Q, G.z0 + (j + 0.5) * Q); G.cell[k] = wet ? 3 : 2; return !wet;
};
const cellOf = (G, x, z) => [Math.floor((x - G.x0) / Q), Math.floor((z - G.z0) / Q)];
/** Свободно ли место под ногами. */
export const freeAt = (R, x, z) => { const G = gridOf(R); return open(G, ...cellOf(G, x, z)); };
/** Можно ли пройти от точки до точки по прямой. Своя клетка не в счёт: у самой стены стоять можно. */
export function clearWay(R, ax, az, bx, bz) {
  const G = gridOf(R), d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (Q * 0.5)); for (let k = 1; k <= n; k++) { const t = k / n; if (t * d > Q * 0.8 && !open(G, ...cellOf(G, ax + (bx - ax) * t, az + (bz - az) * t))) return false; } return true;
}
/** Ближайшая свободная клетка к точке, не дальше r клеток. */
function nearby(G, i, j, r = 5) {
  if (open(G, i, j)) return [i, j]; let best = null, m = 1e9; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const d = a * a + b * b; if (d < m && open(G, i + a, j + b)) { m = d; best = [i + a, j + b]; } } return best;
}
const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
/** Углы пути от a до b или null, если туда не дойти. */
export function pathTo(R, ax, az, bx, bz) {
  const G = gridOf(R), s = nearby(G, ...cellOf(G, ax, az)), e = nearby(G, ...cellOf(G, bx, bz)); if (!s || !e) return null;
  const { nx } = G, end = e[1] * nx + e[0], from = new Map(), cost = new Map(), heap = [], far = (i, j) => { const a = Math.abs(i - e[0]), b = Math.abs(j - e[1]); return Math.max(a, b) + 0.414 * Math.min(a, b); };
  const push = (f, k) => { let i = heap.push([f, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
  const start = s[1] * nx + s[0], shut = new Set(); cost.set(start, 0); push(far(...s), start); let n = 0;
  while (heap.length && n++ < CAP) {
    const k = pop()[1]; if (k === end) break; if (shut.has(k)) continue; shut.add(k); const i = k % nx, j = (k - i) / nx, c = cost.get(k);
    for (const [a, b, d] of STEPS) { if (!open(G, i + a, j + b) || (a && b && (!open(G, i + a, j) || !open(G, i, j + b)))) continue; const q = k + b * nx + a, v = c + d; if (v < (cost.get(q) ?? 1e9)) { cost.set(q, v); from.set(q, k); push(v + far(i + a, j + b), q); } }
  }
  if (!cost.has(end)) return null; const pts = []; for (let k = end; k !== undefined; k = from.get(k)) pts.push([G.x0 + (k % nx + 0.5) * Q, G.z0 + (Math.floor(k / nx) + 0.5) * Q]); pts.reverse();
  const out = []; let at = [ax, az]; for (let i = 0; i < pts.length;) { let j = i; while (j + 1 < pts.length && clearWay(R, ...at, ...pts[j + 1])) j++; out.push(pts[j]); at = pts[j]; i = j + 1; } return out;
}
/** Куда шагать прямо сейчас, чтобы дойти до (x, z): сама цель, угол, который надо обогнуть, или null — не дойти. e — кто идёт, now — время мира. */
export function wayTo(R, e, x, z, now) {
  if (clearWay(R, e.x, e.z, x, z)) { ways.delete(e); return [x, z]; }
  let W = ways.get(e); if (!W || W.R !== R || Math.hypot(W.x - x, W.z - z) > 1.2 || now - W.t > 1.5 || now < W.t) { W = { R, x, z, t: now, i: 0, pts: pathTo(R, e.x, e.z, x, z) }; ways.set(e, W); }
  if (!W.pts) return null; const at = (i) => W.pts[Math.min(i, W.pts.length - 1)];
  while (W.i < W.pts.length - 1 && (Math.hypot(at(W.i)[0] - e.x, at(W.i)[1] - e.z) < 0.3 || clearWay(R, e.x, e.z, ...at(W.i + 1)))) W.i++;
  return at(W.i);
}
/** Угол, ближайший к a, в сторону которого есть куда шагнуть. */
export function freeTurn(R, e, a, step = 1.1) { for (const d of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) if (clearWay(R, e.x, e.z, e.x + Math.sin(a + d) * step, e.z + Math.cos(a + d) * step)) return a + d; return a; }
