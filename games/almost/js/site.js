// Строитель мест: стены, дома, окна, крыши, столбы, вещи из своих брусков. Из него собраны все места, кроме жёлтых комнат и «Никого».
// Всё меряется клетками по полметра: (x0, z0) — первая клетка, (x1, z1) — последняя.
import { CELL, cellOf, createMap, field, ground, midOf } from './map.js';
import { furnish, mend, openNear } from './gen.js';
import { LAYER as L } from './textures.js';
import { clamp, makeRng } from './math.js';

const SKY = 40;   // так высоко небо: потолка у таких клеток нет
export const tri = (k) => [k, k, k];
/** o: H — высота, от которой считается рисунок стен, wall — чем заполнить место сначала (0 — пусто), floor, ceil, sky — открытое небо. */
export function site(seed, w, h, { H = 2.7, wall = 0, floor = L.concrete, ceil = 0, roof = null } = {}) {
  const m = createMap(w, h, H), rng = makeRng(seed), at = (i, j) => j * w + i, each = (x0, z0, x1, z1, f) => { for (let j = Math.max(0, z0); j <= Math.min(h - 1, z1); j++) for (let i = Math.max(0, x0); i <= Math.min(w - 1, x1); i++) f(at(i, j), i, j); };
  each(0, 0, w - 1, h - 1, (c) => { m.wall[c] = wall; m.floor[c] = floor; m.ceil[c] = ceil; m.roof[c] = roof ?? (ceil ? H : SKY); });
  const B = {
    m, rng, at, each, w, h,
    /** Стена; top — высота в метрах, без неё — до потолка. */
    wall(x0, z0, x1, z1, skin, top = 0, inner = 0) { each(x0, z0, x1, z1, (c) => { m.wall[c] = skin; m.top[c] = Math.round(top * 10); m.inner[c] = inner; m.low[c] = 0; m.cap[c] = 0; m.grow[c] = 0; }); },
    /** Пол без стен. o: floor, ceil, roof, y, grow. */
    clear(x0, z0, x1, z1, o = {}) { each(x0, z0, x1, z1, (c) => { m.wall[c] = m.top[c] = m.low[c] = m.cap[c] = m.inner[c] = 0; m.grow[c] = o.grow || 0; if (o.floor) m.floor[c] = o.floor; if (o.ceil !== undefined) { m.ceil[c] = o.ceil; m.roof[c] = o.roof ?? (o.ceil ? H : SKY); } else if (o.roof) m.roof[c] = o.roof; if (o.y !== undefined) m.y[c] = o.y; }); },
    /** Комната в сплошной стене: внутри от (x0, z0) до (x1, z1), стены вокруг — skin. */
    room(x0, z0, x1, z1, { skin, floor, ceil = L.ceil, roof = H, y = 0 }) { each(x0 - 1, z0 - 1, x1 + 1, z1 + 1, (c) => { if (m.wall[c]) m.wall[c] = skin; }); B.clear(x0, z0, x1, z1, { floor, ceil, roof, y }); },
    /** Дом: стены по краю, внутри пол и потолок. top — высота стен снаружи, roof — потолок внутри. */
    house(x0, z0, x1, z1, { skin, inner = skin, floor, ceil = L.ceil, top = 3, roof = 2.7 }) { B.wall(x0, z0, x1, z1, skin, top, inner); B.clear(x0 + 1, z0 + 1, x1 - 1, z1 - 1, { floor, ceil, roof }); },
    /** Проём длиной n клеток от (i, j): along — 'x' или 'z', вдоль чего идёт стена. low — высота в метрах, door — с дверью. */
    gap(i, j, n, along, { low = 2.1, door = false } = {}) {
      const cells = []; for (let k = 0; k < n; k++) { const c = along === 'x' ? at(i + k, j) : at(i, j + k), out = along === 'x' ? w : 1, room = [c + out, c - out].find((q) => m.ceil[q] && !m.wall[q]); m.cap[c] = m.top[c]; m.wall[c] = m.top[c] = 0; m.low[c] = Math.round(low * 10); if (room !== undefined) { m.ceil[c] = m.ceil[room]; m.floor[c] = m.floor[room]; m.roof[c] = m.roof[room]; m.y[c] = m.y[room]; } cells.push(c); }
      if (door) { const [x, z] = midOf(m, cells[0]), [x2, z2] = midOf(m, cells[1]); m.doors.push({ x: (x + x2) / 2, z: (z + z2) / 2, side: along === 'z' ? 1 : 0, cells: cells.slice(0, 2) }); for (const c of cells.slice(0, 2)) m.doorAt[c] = m.doors.length; } return cells;
    },
    /** Окно без стекла, с переплётом: снизу подоконник, сверху притолока. */
    window(i, j, n, along, { sill = 0.9, low = 2.1, frame = L.edge } = {}) {
      for (let k = 0; k < n; k++) { const c = along === 'x' ? at(i + k, j) : at(i, j + k); m.cap[c] = m.top[c]; m.top[c] = Math.round(sill * 10); m.low[c] = Math.round(low * 10); }
      const W = n * CELL, H = low - sill, F = tri(frame), x = (i + (along === 'x' ? n / 2 : 0.5)) * CELL, z = (j + (along === 'x' ? 0.5 : n / 2)) * CELL, a = along === 'x' ? 0 : Math.PI / 2; B.thing({ x, z, y: sill, a, w: W, h: H, d: 0.08, parts: [[0, 0.03, 0, W, 0.06, 0.1, F], [0, H - 0.03, 0, W, 0.06, 0.1, F], [-W / 2 + 0.03, H / 2, 0, 0.06, H, 0.1, F], [W / 2 - 0.03, H / 2, 0, 0.06, H, 0.1, F], [0, H / 2, 0, 0.05, H, 0.05, F], [0, H * 0.66, 0, W, 0.04, 0.05, F]] }); return { x, z, a, w: W, h: H, y: sill + H / 2 };
    },
    /** Вещь из своих брусков: { x, z, y, a, w, h, d, parts }; stop — занимает клетки, пройти нельзя. */
    thing(o, stop = false) { const s = { kind: 'own', y: 0, a: 0, ...o }; m.solids.push(s); if (stop) B.block(s.x, s.z, s.w, s.d, s.a); return s; },
    /** Закрывает клетки под прямоугольником. */
    block(x, z, W, D, a = 0) { const c = Math.cos(a), s = Math.sin(a), R = Math.hypot(W, D) / 2 + 0.3; each(Math.floor((x - R) / CELL), Math.floor((z - R) / CELL), Math.floor((x + R) / CELL), Math.floor((z + R) / CELL), (k, i, j) => { const dx = (i + 0.5) * CELL - x, dz = (j + 0.5) * CELL - z; if (Math.abs(dx * c + dz * s) < W / 2 + 0.12 && Math.abs(-dx * s + dz * c) < D / 2 + 0.12) m.stuff[k] = 1; }); },
    /** Двускатная крыша над домом: конёк вдоль длинной стороны. */
    gable(x0, z0, x1, z1, y, { skin, side, rise = 1.7, over = 0.45 }) {
      const X = (x1 - x0 + 1) * CELL, Z = (z1 - z0 + 1) * CELL, long = X >= Z, D = long ? Z : X, W = long ? X : Z, t = Math.atan2(rise, D / 2), len = (D / 2 + over) / Math.cos(t), x = (x0 + x1 + 1) / 2 * CELL, z = (z0 + z1 + 1) / 2 * CELL, a = long ? 0 : Math.PI / 2, F = tri(skin), S = tri(side), N = 7;
      for (const s of [-1, 1]) { const mid = (D / 2 + over) / 2, px = long ? 0 : -s * mid, pz = long ? s * mid : 0; m.solids.push({ kind: 'own', x: x + px, z: z + pz, y: 0, up: y + rise - mid * Math.tan(t) + 0.06, a, t: s * t, w: W, h: 0.1, d: len, parts: [[0, 0, 0, W + over * 2, 0.09, len, F]] }); }
      const steps = []; for (let k = 0; k < N; k++) { const u = (k + 0.5) / N; steps.push([0, rise * u, 0, W - 0.04, rise / N + 0.01, D * (1 - u) - 0.02, S]); } m.solids.push({ kind: 'own', x, z, y: 0, up: y, a, w: W, h: rise, d: D, parts: steps });
    },
    /** Плоская крыша с карнизом. */
    flat(x0, z0, x1, z1, y, skin, over = 0.25, thick = 0.18) { const W = (x1 - x0 + 1) * CELL + over * 2, D = (z1 - z0 + 1) * CELL + over * 2; m.solids.push({ kind: 'own', x: (x0 + x1 + 1) / 2 * CELL, z: (z0 + z1 + 1) / 2 * CELL, y: 0, up: y, a: 0, w: W, h: thick, d: D, parts: [[0, thick / 2, 0, W, thick, D, tri(skin)]] }); },
    /** Коробка на стене дома: дверь, табличка, тёмное окно. s — { x, z, a } на стене, a — куда смотрит. */
    onWall(s, y, W, H, layer, edge = layer, d = 0.06, across = 0) { m.solids.push({ kind: 'own', x: s.x + Math.sin(s.a) * d / 2 - Math.cos(s.a) * across, z: s.z - Math.cos(s.a) * d / 2 - Math.sin(s.a) * across, y: 0, up: y - H / 2, a: s.a + Math.PI, w: W, h: H, d, parts: [[0, H / 2, 0, W, H, d, [layer, edge, edge]]] }); },
    /** Фигура или дерево: картинка из sprites.js. stop — нельзя пройти сквозь. */
    prop(kind, x, z, more = {}, stop = true) { m.props.push({ kind, x, z, ...more }); if (stop) { const c = cellOf(m, x, z); if (c >= 0) m.stuff[c] = 1; } },
    /** Лампа; y ниже потолка — на столбе или бра: плафона на потолке у неё нет. */
    lamp(x, z, kind = 0, more = {}) { m.lamps.push({ x, z, kind, ...more }); },
    /** Лампы рядами в комнате. */
    lamps(x0, z0, x1, z1, dx, dz, dead = 0.1, flick = 0.08, more = {}) { for (let i = x0 + (dx >> 1); i < x1; i += dx) for (let j = z0 + (dz >> 1); j < z1; j += dz) { let ok = true; for (let a = -2; a < 2; a++) for (let b = -1; b < 1; b++) { const c = at(i + a, j + b); ok &&= m.ceil[c] > 0 && !m.wall[c] && !m.low[c] && m.roof[c] === m.roof[at(i, j)]; } if (ok) { const r = rng(); B.lamp(i * CELL, j * CELL, r < dead ? 2 : r < dead + flick ? 1 : 0, more); } } },
    /** Холмы: f(x, z) — высота земли в метрах. Дома и лестницы ставим только там, где она ровная. */
    hills(f) { const W = w / 2 + 1; m.hill = new Float32Array(W * (h / 2 + 1)); for (let k = 0; k < m.hill.length; k++) m.hill[k] = f(k % W, Math.floor(k / W)); each(0, 0, w - 1, h - 1, (c, i, j) => { m.y[c] = ground(m, (i + 0.5) * CELL, (j + 0.5) * CELL); }); },
    /** Точка посреди прямоугольника. */
    mid: (x0, z0, x1 = x0, z1 = z0) => [(x0 + x1 + 1) / 2 * CELL, (z0 + z1 + 1) / 2 * CELL],
    open: (x, z) => openNear(m, x, z),
    /** Заделывает места, куда не попасть. Вещи и уступы не в счёт: чаша бассейна остаётся чашей. */
    mend(skin) { const was = m.stuff.slice(), y = m.y.slice(); m.stuff.fill(0); m.y.fill(0); mend(m, new Uint8Array(w * h).fill(skin)); m.y.set(y); for (let c = 0; c < was.length; c++) m.stuff[c] = m.wall[c] ? 0 : was[c]; },
    /** Мебель, люди: key — что нельзя загораживать. */
    furnish: (key) => furnish(m, key),
    /** Считает дорогу от начала и отдаёт карту. spots — start, exit, mids и остальное. */
    done(spots) { const way = field(m, null, ...spots.start); let long = 1; for (const [x, z] of [...(spots.items || []), ...(spots.mids || []), spots.exit.out]) { const d = way[cellOf(m, x, z)]; if (d < 6e4) long = Math.max(long, d); } m.spots = { items: [], mids: [], marks: [], ...spots, way, long }; return m; },
  };
  return B;
}
/** Плавный шум 0…1 с шагом в единицу: из него холмы, поляны, берега. */
export function noise(rng) { const p = rng() * 900, h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7 + p) * 43758.5453; return s - Math.floor(s); }, e = (t) => t * t * (3 - 2 * t); return (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = e(x - i), v = e(z - j); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }; }
/** Место перед вещью на стене. */
export const facing = (x, z, a, d = 0.6) => ({ x, z, a, out: [x + Math.sin(a) * d, z - Math.cos(a) * d] });
/** Насколько далеко зашёл игрок, 0…1. */
export const depth = (m, p) => { const d = m.spots.way[cellOf(m, p.x, p.z)] ?? 0; return d > 6e4 ? 0.5 : clamp(d / m.spots.long); };
