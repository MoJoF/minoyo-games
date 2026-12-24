// Карта уровня: сетка клеток по полметра. Здесь всё, что спрашивают у места: можно ли пройти, видно ли, далеко ли идти.
// Карту строит уровень из зерна (levels/*.js), и дальше она не меняется. Двери открываются в мире: w.dr[i] = { o: открывают ли, k: насколько открыта }.
export const CELL = 0.5, BODY = 0.24;

export function createMap(w, h, H = 2.7) {
  const n = w * h;
  return {
    w, h, H,
    wall: new Uint8Array(n),     // 0 — пусто, иначе номер вида стены
    top: new Uint8Array(n),      // высота стены в дециметрах; 0 — до потолка
    low: new Uint8Array(n),      // притолока над проёмом: высота в дециметрах, 0 — её нет
    floor: new Uint8Array(n), ceil: new Uint8Array(n),   // виды пола и потолка
    doorAt: new Uint8Array(n),   // номер двери + 1
    lamps: [],                   // { x, z, kind: 0 горит, 1 мигает, 2 погасла }
    doors: [],                   // { x, z, side: 0 стоит вдоль x, 1 вдоль z, cells }
    props: [],                   // что стоит и висит: { kind, x, z, a }
    spots: {},                   // важные места, у каждого уровня свои
  };
}
export const cellOf = (m, x, z) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL); return i < 0 || j < 0 || i >= m.w || j >= m.h ? -1 : j * m.w + i; };
export const midOf = (m, c) => [((c % m.w) + 0.5) * CELL, (Math.floor(c / m.w) + 0.5) * CELL];

const shut = (m, dr, c) => { const d = m.doorAt[c]; return d > 0 && !(dr && dr[d - 1] && dr[d - 1].k > 0.6); };
export const solid = (m, dr, c) => c < 0 || m.wall[c] > 0 || shut(m, dr, c);
const opaque = (m, dr, c) => c < 0 || (m.wall[c] > 0 && (m.top[c] === 0 || m.top[c] > 15)) || shut(m, dr, c);

/** Мешает ли что-нибудь стоять здесь телу радиусом r. */
export function blocked(m, dr, x, z, r = BODY) {
  const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (i >= 0 && j >= 0 && i < m.w && j < m.h && !solid(m, dr, j * m.w + i)) continue;
    const dx = x - Math.max(i * CELL, Math.min(x, (i + 1) * CELL)), dz = z - Math.max(j * CELL, Math.min(z, (j + 1) * CELL));
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}
/** Сдвигает тело, скользя вдоль стен. */
export function move(m, dr, p, dx, dz, r = BODY) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.15)); dx /= n; dz /= n;
  for (let k = 0; k < n; k++) {
    if (blocked(m, dr, p.x, p.z, r)) { unstick(m, dr, p, r); return; }   // дверь закрылась прямо на нас
    if (dx && !blocked(m, dr, p.x + dx, p.z, r)) p.x += dx; if (dz && !blocked(m, dr, p.x, p.z + dz, r)) p.z += dz;
  }
}
/** Вытаскивает тело на ближайшее свободное место. */
export function unstick(m, dr, p, r = BODY) {
  for (let d = 0.05; d < 3; d += 0.05) for (let a = 0; a < 16; a++) { const x = p.x + Math.cos(a / 8 * Math.PI) * d, z = p.z + Math.sin(a / 8 * Math.PI) * d; if (!blocked(m, dr, x, z, r)) { p.x = x; p.z = z; return; } }
}

/** Луч по сетке: сколько метров до первого непрозрачного места, но не больше max. */
export function ray(m, dr, x, z, dx, dz, max = 60, stop = opaque) {
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  let i = Math.floor(x / CELL), j = Math.floor(z / CELL), t = 0; const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ti = dx ? CELL / Math.abs(dx) : Infinity, tj = dz ? CELL / Math.abs(dz) : Infinity;
  let ni = dx ? ((dx > 0 ? (i + 1) * CELL - x : x - i * CELL) / Math.abs(dx)) : Infinity, nj = dz ? ((dz > 0 ? (j + 1) * CELL - z : z - j * CELL) / Math.abs(dz)) : Infinity;
  while (t < max) {
    if (stop(m, dr, i < 0 || j < 0 || i >= m.w || j >= m.h ? -1 : j * m.w + i)) return t;
    if (ni < nj) { t = ni; ni += ti; i += si; } else { t = nj; nj += tj; j += sj; }
  }
  return max;
}
/** Видно ли из одной точки другую. */
export const sees = (m, dr, x0, z0, x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0); return d < 0.01 || ray(m, dr, x0, z0, x1 - x0, z1 - z0, d) >= d - 0.01; };
/** Можно ли пройти по прямой, не задев углов. */
export function straight(m, dr, x0, z0, x1, z1, r = BODY + 0.005) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.2); for (let k = 1; k <= n; k++) if (blocked(m, dr, x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n, r)) return false; return true;
}

/** Поле расстояний до точки: сколько идти из каждой клетки, в метрах × 10. Закрытая дверь — лишние 3 метра, а не тупик. 65535 — не дойти. */
export function field(m, dr, x, z) {
  const F = new Uint16Array(m.w * m.h).fill(65535), s = cellOf(m, x, z); if (s < 0) return F;
  const B = Array.from({ length: 64 }, () => []), W = m.w; F[s] = 0; B[0].push(s); let live = 1;
  for (let d = 0; live > 0 && d < 65000; d++) {
    const L = B[d & 63];
    for (let q = 0; q < L.length; q++) {
      const c = L[q]; live--; if (F[c] !== d) continue; const i = c % W, j = (c - i) / W;
      const put = (k, v) => { if (m.wall[k]) return; const e = d + v + (shut(m, dr, k) ? 30 : 0); if (e < F[k]) { F[k] = e; B[e & 63].push(k); live++; } };
      const l = i > 0, r = i < W - 1, u = j > 0, b = j < m.h - 1;
      if (l) put(c - 1, 5); if (r) put(c + 1, 5); if (u) put(c - W, 5); if (b) put(c + W, 5);
      if (l && u && !m.wall[c - 1] && !m.wall[c - W]) put(c - W - 1, 7); if (r && u && !m.wall[c + 1] && !m.wall[c - W]) put(c - W + 1, 7);
      if (l && b && !m.wall[c - 1] && !m.wall[c + W]) put(c + W - 1, 7); if (r && b && !m.wall[c + 1] && !m.wall[c + W]) put(c + W + 1, 7);
    }
    L.length = 0;
  }
  return F;
}
/** Соседняя клетка, из которой идти ближе всего. */
export function downhill(m, F, c) {
  const W = m.w, i = c % W, j = (c - i) / W; let best = c, v = F[c];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    if ((!a && !b) || i + a < 0 || i + a >= W || j + b < 0 || j + b >= m.h) continue; const k = c + b * W + a;
    if (a && b && (m.wall[c + a] || m.wall[c + b * W])) continue; if (F[k] < v) { v = F[k]; best = k; }
  }
  return best;
}
