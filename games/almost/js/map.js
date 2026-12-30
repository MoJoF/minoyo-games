// Карта уровня: сетка клеток по полметра. Здесь всё, что спрашивают у места: можно ли пройти, видно ли, далеко ли идти.
// Карту строит уровень из зерна (levels/*.js), и дальше она не меняется. Двери открываются в мире: w.dr[i] = { o: открывают ли, k: насколько открыта }.
export const CELL = 0.5, BODY = 0.24, STEP = 0.3;   // STEP — на какую ступеньку можно шагнуть, метров

export function createMap(w, h, H = 2.7) {
  const n = w * h;
  return {
    w, h, H,
    wall: new Uint8Array(n),     // 0 — пусто, иначе номер вида стены
    top: new Uint8Array(n),      // высота стены в дециметрах; 0 — до потолка
    low: new Uint8Array(n),      // притолока над проёмом: высота в дециметрах, 0 — её нет. У невысокой стены (top) — верх окна
    cap: new Uint8Array(n),      // до какой высоты стоит стена над проёмом, если выше уже небо: дециметры, 0 — до потолка
    inner: new Uint8Array(n),    // какой стена видна изнутри дома; 0 — такой же, как снаружи
    grow: new Uint8Array(n),     // что растёт: 0 — ничего, 1 — пшеница, 2 — трава, 3 — бурьян (plants.js)
    floor: new Uint8Array(n), ceil: new Uint8Array(n),   // виды пола и потолка
    doorAt: new Uint8Array(n),   // номер двери + 1
    y: new Float32Array(n),      // высота пола посреди клетки, метров
    rise: new Float32Array(n), dir: new Uint8Array(n),   // пандус: насколько пол поднимается за клетку; dir 0 — вдоль x, 1 — вдоль z
    roof: new Float32Array(n).fill(H),   // высота потолка от нуля
    stuff: new Uint8Array(n),    // 1 — стоит вещь: пройти нельзя, но видно
    hill: null,                  // холмы: высота земли в узлах через метр, рядами по w / 2 + 1; m.y тогда — середина клетки (site.js)
    solids: [],                  // мебель: { kind, x, y, z, a, t, r } — см. stuff.js; у вещи, какой нет в списке, свои бруски: parts, w, h, d
    lamps: [],                   // { x, z, kind: 0 горит, 1 мигает, 2 погасла; on — горит, только когда сделано дело с этим номером; bare — без плафона на потолке; far, k — дальность и сила }
    doors: [],                   // { x, z, side: 0 стоит вдоль x, 1 вдоль z, cells }
    props: [],                   // что стоит и висит: { kind, x, z, a }
    spots: {},                   // важные места, у каждого уровня свои
  };
}
export const cellOf = (m, x, z) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL); return i < 0 || j < 0 || i >= m.w || j >= m.h ? -1 : j * m.w + i; };
export const midOf = (m, c) => [((c % m.w) + 0.5) * CELL, (Math.floor(c / m.w) + 0.5) * CELL];

/** Земля на холмах: плавно между узлами через метр. */
export function ground(m, x, z) { const W = m.w / 2 + 1, i = Math.max(0, Math.min(W - 2, Math.floor(x))), j = Math.max(0, Math.min(m.h / 2 - 1, Math.floor(z))), u = Math.max(0, Math.min(1, x - i)), v = Math.max(0, Math.min(1, z - j)), h = m.hill, k = j * W + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + W] * (1 - u) + h[k + W + 1] * u) * v; }
/** Высота пола в точке: на пандусе — с наклоном. */
export function floorAt(m, x, z) { const c = cellOf(m, x, z); if (c < 0) return 0; if (m.hill) return ground(m, x, z); const r = m.rise[c]; return r ? m.y[c] + (((m.dir[c] ? z : x) / CELL) % 1 - 0.5) * r : m.y[c]; }
/** Можно ли перейти из клетки a в соседнюю b в обе стороны: не слишком ли высока ступенька. */
export const level = (m, a, b) => Math.abs(m.y[a] - m.y[b]) <= STEP;
const shut = (m, dr, c) => { const d = m.doorAt[c]; return d > 0 && !(dr && dr[d - 1] && dr[d - 1].k > 0.6); };
export const solid = (m, dr, c) => c < 0 || m.wall[c] > 0 || m.stuff[c] > 0 || shut(m, dr, c);
const opaque = (m, dr, c) => c < 0 || (m.wall[c] > 0 && (m.top[c] === 0 || m.top[c] > 15)) || shut(m, dr, c);

/** Мешает ли что-нибудь стоять здесь телу радиусом r. y — на какой высоте ноги: уступ выше STEP — та же стена. */
export function blocked(m, dr, x, z, r = BODY, y = floorAt(m, x, z)) {
  const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const c = j * m.w + i, nx = Math.max(i * CELL, Math.min(x, (i + 1) * CELL)), nz = Math.max(j * CELL, Math.min(z, (j + 1) * CELL)), dx = x - nx, dz = z - nz;
    if (i >= 0 && j >= 0 && i < m.w && j < m.h && !solid(m, dr, c) && m.y[c] + (m.rise[c] ? ((m.dir[c] ? nz / CELL - j : nx / CELL - i) - 0.5) * m.rise[c] : 0) <= y + STEP + 0.001) continue;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}
/** Сдвигает тело, скользя вдоль стен. p.y — высота ног, если она есть: с уступа можно сойти, но не зайти на него. */
export function move(m, dr, p, dx, dz, r = BODY) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.15)); dx /= n; dz /= n; let y = p.y ?? floorAt(m, p.x, p.z);
  for (let k = 0; k < n; k++) {
    y = Math.max(y, floorAt(m, p.x, p.z)); if (blocked(m, dr, p.x, p.z, r, y)) { unstick(m, dr, p, r, y); return; }   // дверь закрылась прямо на нас
    if (dx && !blocked(m, dr, p.x + dx, p.z, r, y)) p.x += dx; if (dz && !blocked(m, dr, p.x, p.z + dz, r, y)) p.z += dz;
  }
}
/** Вытаскивает тело на ближайшее свободное место. */
export function unstick(m, dr, p, r = BODY, y = floorAt(m, p.x, p.z)) {
  for (let d = 0.05; d < 3; d += 0.05) for (let a = 0; a < 16; a++) { const x = p.x + Math.cos(a / 8 * Math.PI) * d, z = p.z + Math.sin(a / 8 * Math.PI) * d; if (!blocked(m, dr, x, z, r, y)) { p.x = x; p.z = z; return; } }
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
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.2); let y = floorAt(m, x0, z0); for (let k = 1; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n, f = floorAt(m, x, z); if (f < y - STEP - 0.001 || blocked(m, dr, x, z, r, y)) return false; y = f; } return true;
}

/** Поле расстояний до точки: сколько идти из каждой клетки, в метрах × 10. Закрытая дверь — лишние 3 метра, а не тупик. 65535 — не дойти. */
export function field(m, dr, x, z) {
  const F = new Uint16Array(m.w * m.h).fill(65535), s = cellOf(m, x, z); if (s < 0) return F;
  const B = Array.from({ length: 64 }, () => []), W = m.w; F[s] = 0; B[0].push(s); let live = 1;
  for (let d = 0; live > 0 && d < 65000; d++) {
    const L = B[d & 63];
    for (let q = 0; q < L.length; q++) {
      const c = L[q]; live--; if (F[c] !== d) continue; const i = c % W, j = (c - i) / W;
      const put = (k, v) => { if (m.wall[k] || m.stuff[k] || !level(m, c, k)) return; const e = d + v + (shut(m, dr, k) ? 30 : 0); if (e < F[k]) { F[k] = e; B[e & 63].push(k); live++; } };
      const l = i > 0, r = i < W - 1, u = j > 0, b = j < m.h - 1;
      if (l) put(c - 1, 5); if (r) put(c + 1, 5); if (u) put(c - W, 5); if (b) put(c + W, 5);
      const free = (k) => !m.wall[k] && !m.stuff[k] && level(m, c, k);
      if (l && u && free(c - 1) && free(c - W)) put(c - W - 1, 7); if (r && u && free(c + 1) && free(c - W)) put(c - W + 1, 7);
      if (l && b && free(c - 1) && free(c + W)) put(c + W - 1, 7); if (r && b && free(c + 1) && free(c + W)) put(c + W + 1, 7);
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
    if (!level(m, c, k) || (a && b && [c + a, c + b * W].some((q) => m.wall[q] || m.stuff[q] || !level(m, c, q)))) continue; if (F[k] < v) { v = F[k]; best = k; }
  }
  return best;
}
/** Куда смотреть из точки, чтобы видеть того, кто идёт по полю F: место в нескольких шагах вниз по полю. Дороги нет — null. */
export function towards(m, F, x, z, steps = 5) { const from = cellOf(m, x, z); let c = from; if (c < 0 || !(F[c] < 6e4)) return null; for (let k = 0; k < steps; k++) c = downhill(m, F, c); return c === from ? null : midOf(m, c); }
