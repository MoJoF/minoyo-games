// Готовые вещи для мест: фонари, лавки, заборы, деревья, таблички, окна, машины. Всё ставит строитель из site.js (B).
// Стороны света — угол, как у взгляда: 0 смотрит на север (−z), четверть круга — на восток (+x).
import { CELL, cellOf } from './map.js';
import { LAYER as L } from './textures.js';
import { STUFF } from './stuff.js';
import { tri } from './site.js';

export const N = 0, E = Math.PI / 2, S = Math.PI, W = -Math.PI / 2, NOTE = 100;   // NOTE + i — надпись номер i из notes места
export function decor(B) {
  const { m, rng } = B, METAL = tri(L.metal), WOOD = tri(L.oldwood), own = (x, z, f, o, stop) => B.thing({ x, z, a: f + Math.PI, ...o }, stop); m.glows ||= [];
  const D = {
    /** Мебель из общего списка, лицом в сторону f. */
    put(kind, x, z, f = 0, { y = 0, stop = true, ...more } = {}) { const s = STUFF[kind]; m.solids.push({ kind, x, z, y, a: f + Math.PI, ...more }); if (stop) B.block(x, z, s.w, s.d, f + Math.PI); },
    /** Светится само: { x, y, z, w, h, d, a, layer, self }. on — с каким делом загорается, off — с каким гаснет. */
    glow(o) { m.glows.push({ a: 0, layer: L.lamp, self: 1.5, ...o }); },
    /** Фонарный столб; on — загорается вместе с этим делом. */
    post(x, z, { h = 4, on, kind = 0, far = 11, k = 1.5, skin = L.metal, dead = false, self = 2 } = {}) {
      const M = tri(skin); own(x, z, 0, { w: 0.14, d: 0.14, h, parts: [[0, h / 2, 0, 0.12, h, 0.12, M], [0, 0.2, 0, 0.22, 0.4, 0.22, M], [0, h + 0.05, 0, 0.46, 0.08, 0.46, M], [0, h - 0.32, 0, 0.3, 0.05, 0.3, M]] }); const c = cellOf(m, x, z); if (c >= 0) m.stuff[c] = 1;
      if (!dead) { m.lamps.push({ x, z, kind, bare: 1, far, k, ...(on === undefined ? {} : { on }) }); D.glow({ x, y: h - 0.14, z, w: 0.28, h: 0.3, d: 0.28, self, on, kind }); }
    },
    bench(x, z, f, w = 1.7) { own(x, z, f, { w, d: 0.55, h: 0.9, parts: [[0, 0.44, 0.05, w, 0.05, 0.16, WOOD], [0, 0.44, -0.14, w, 0.05, 0.16, WOOD], [0, 0.44, 0.22, w, 0.05, 0.12, WOOD], [0, 0.72, -0.26, w, 0.14, 0.04, WOOD], [0, 0.9, -0.28, w, 0.12, 0.04, WOOD], ...[-1, 1].flatMap((s) => [[s * (w / 2 - 0.16), 0.22, 0.02, 0.07, 0.44, 0.44, METAL], [s * (w / 2 - 0.16), 0.68, -0.25, 0.06, 0.5, 0.05, METAL]])] }, true); },
    /** Штакетник или сетка от точки до точки, в метрах. */
    fence(x0, z0, x1, z1, { h = 1.1, skin = L.oldwood, gap = 0.26, thin = 0.1, stop = true } = {}) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2)), a = Math.atan2(z1 - z0, x1 - x0), k = len / n, M = tri(skin); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, P = [[0, h * 0.3, -0.03, k, 0.07, 0.04, M], [0, h * 0.78, -0.03, k, 0.07, 0.04, M], [-k / 2, h * 0.52, -0.05, 0.09, h * 1.05, 0.09, M]]; for (let q = gap / 2; q < k; q += gap) P.push([q - k / 2, h * (0.49 + rng() * 0.03), 0, thin, h * 0.96, 0.025, M]); B.thing({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, a, w: k, h, d: 0.08, parts: P }); } if (stop) B.block((x0 + x1) / 2, (z0 + z1) / 2, len, 0.3, a);
    },
    /** Деревья там, где свободно: kinds — какие, gap — не ближе друг к другу, near — сколько клеток вокруг должны быть пусты. */
    trees(n, x0, z0, x1, z1, kinds, { gap = 2.6, keep = () => true } = {}) { const put = []; for (let t = 0; t < n * 12 && put.length < n; t++) { const x = x0 + rng() * (x1 - x0), z = z0 + rng() * (z1 - z0), c = cellOf(m, x, z); if (c < 0 || m.wall[c] || m.stuff[c] || m.ceil[c] || m.low[c] || !keep(x, z) || put.some((q) => Math.hypot(q[0] - x, q[1] - z) < gap)) continue; put.push([x, z]); B.prop(kinds[Math.floor(rng() * kinds.length)], x, z); } return put; },
    /** Щит с надписью на двух ногах. */
    sign(x, z, f, note, w = 1.4, h = 0.9, up = 1.2, skin = L.oldwood) { const M = tri(skin); own(x, z, f, { w, d: 0.12, h: up + h, parts: [[-w / 2 + 0.06, (up + h) / 2, -0.05, 0.08, up + h, 0.08, M], [w / 2 - 0.06, (up + h) / 2, -0.05, 0.08, up + h, 0.08, M], [0, up + h / 2, 0, w, h, 0.04, [note, skin, skin]]] }, true); },
    /** Табличка на стене: s — { x, z, a } на стене. */
    plate: (s, y, w, h, note, edge = L.metal, across = 0) => B.onWall(s, y, w, h, note, edge, 0.04, across),
    /** Окно на стене дома; lit — светится: когда да, решает место (see). */
    pane(s, y, w = 1.1, h = 1.2, { lit = false, across = 0, id } = {}) { if (!lit) { B.onWall(s, y, w, h, L.window, L.edge, 0.07, across); return; } D.glow({ x: s.x + Math.sin(s.a) * 0.05 - Math.cos(s.a) * across, y: y, z: s.z - Math.cos(s.a) * 0.05 - Math.sin(s.a) * across, a: s.a + Math.PI, w, h, d: 0.08, layer: L.lit, edge: L.edge, self: 1.1, id }); },
    /** Дверь на стене, которая не открывается. */
    blind(s, layer = L.door, w = 1, h = 2.1, across = 0) { B.onWall(s, h / 2, w, h, layer, L.edge, 0.07, across); },
    /** Легковая машина из брусков; f — куда смотрит капот. bare — без колёс. */
    car(x, z, f, skin = L.paintA, { bare = false, wheels = 4 } = {}) {
      const P = tri(skin), G = tri(L.glass), K = tri(L.felt), y = bare ? 0.2 : 0.42, T = [[0, y + 0.28, 0, 1.62, 0.5, 4.1, P], [0, y + 0.76, -0.25, 1.4, 0.5, 2.05, P], [0, y + 0.76, 0.8, 1.28, 0.42, 0.06, G], [0, y + 0.76, -1.3, 1.28, 0.42, 0.06, G], [-0.71, y + 0.77, -0.25, 0.03, 0.36, 1.8, G], [0.71, y + 0.77, -0.25, 0.03, 0.36, 1.8, G], [0, y + 0.1, 2.08, 1.66, 0.12, 0.08, METAL], [0, y + 0.1, -2.08, 1.66, 0.12, 0.08, METAL], ...[-0.55, 0.55].map((q) => [q, y + 0.36, 2.06, 0.26, 0.18, 0.05, tri(L.mirror)])];
      if (!bare) [[-0.74, 1.3], [0.74, 1.3], [-0.74, -1.3], [0.74, -1.3]].slice(0, wheels).forEach(([a, b]) => { T.push([a, 0.3, b, 0.2, 0.6, 0.42, K], [a, 0.3, b, 0.2, 0.42, 0.6, K]); }); own(x, z, f, { w: 1.7, d: 4.2, h: 1.45, parts: T }, true);
    },
    /** Домик: клетка угла (i, j), размер w × h клеток, side — куда смотрит дверь, off — её место от угла.
     *  door: true — с дверью, 'open' — проём, 'shut' — закрыт наглухо. win — шаг окон. Возвращает { x0, z0, x1, z1, x, z, a, out, mid }. */
    hut(i, j, w, h, side, { off = Math.floor((side === N || side === S ? w : h) / 2) - 1, wide = 2, door = true, skin = L.siding, inner = L.homely, floor = L.boards, ceil = L.ceil, top = 2.9, roof = 2.7, flat = 0, rise = 1.6, cover = L.shingle, win = 2.5, sill = 0.95, tall = 2 } = {}) {
      const x0 = i, z0 = j, x1 = i + w - 1, z1 = j + h - 1, along = side === N || side === S, q = along ? [i + off, side === S ? z1 : z0] : [side === E ? x1 : x0, j + off], x = along ? (q[0] + wide / 2) * CELL : (side === E ? x1 + 1 : x0) * CELL, z = along ? (side === S ? z1 + 1 : z0) * CELL : (q[1] + wide / 2) * CELL, shut = door === 'shut';
      B.house(x0, z0, x1, z1, { skin, inner, floor, ceil, top, roof }); B.each(x0 - 1, z0 - 1, x1 + 1, z1 + 1, (c) => { m.grow[c] = 0; }); if (shut) { B.block((x0 + x1 + 1) / 2 * CELL, (z0 + z1 + 1) / 2 * CELL, (w - 2) * CELL, (h - 2) * CELL); D.blind({ x, z, a: side }); } else B.gap(...q, wide, along ? 'x' : 'z', { low: 2.1, door: door === true && wide === 2 });
      if (win) for (const [s, len] of [[S, w], [N, w], [E, h], [W, h]]) for (let k = 2; k + 3 <= len - 1; k += Math.max(4, Math.round(win / CELL))) { const al = s === N || s === S, a = al ? i + k : s === E ? x1 : x0, b = al ? (s === S ? z1 : z0) : j + k; if (s === side && Math.abs((al ? a - q[0] : b - q[1])) < 4) continue; if (shut) D.pane({ x: al ? (a + 1) * CELL : (s === E ? x1 + 1 : x0) * CELL, z: al ? (s === S ? z1 + 1 : z0) * CELL : (b + 1) * CELL, a: s }, 1.5, 1, 1.05); else B.window(a, b, 2, al ? 'x' : 'z', { sill, low: tall }); }
      if (flat) B.flat(x0, z0, x1, z1, top, cover, 0.35, flat); else B.gable(x0, z0, x1, z1, top, { skin: cover, side: skin, rise }); return { x0, z0, x1, z1, x, z, a: side, out: [x + Math.sin(side) * 1.1, z - Math.cos(side) * 1.1], mid: [(x0 + x1 + 1) / 2 * CELL, (z0 + z1 + 1) / 2 * CELL] };
    },
    /** Автобус: нос смотрит в сторону f, двери — справа по ходу. on — когда загорается свет в салоне. */
    bus(x, z, f, note, on, skin = L.paintB) {
      const P = tri(skin), G = tri(L.glass), K = tri(L.felt), M = tri(L.metal), C = tri(L.paintA), T = [[0, 0.78, 0, 2.4, 0.76, 9.6, P], [0, 1.2, 0, 2.44, 0.1, 9.64, M], [0, 2.62, 0, 2.4, 0.4, 9.6, C], [0, 2.86, 0, 2.1, 0.1, 9.2, C], [0, 1.82, 4.72, 2.2, 1.2, 0.08, G], [0, 1.82, -4.72, 2.2, 1.2, 0.08, G], [0, 0.5, 4.84, 2.4, 0.22, 0.14, M], [0, 0.5, -4.84, 2.4, 0.22, 0.14, M], [0, 2.62, 4.83, 1.1, 0.3, 0.04, [note, L.metal, L.metal]]];
      for (const s of [-1, 1]) { T.push([s * 1.17, 1.82, 0, 0.05, 1.2, 9.4, G]); for (let k = -4; k <= 4; k++) T.push([s * 1.18, 1.82, k * 1.18, 0.07, 1.24, 0.12, C]); for (const b of [-2.9, 3]) T.push([s * 1.08, 0.46, b, 0.26, 0.92, 0.64, K], [s * 1.08, 0.46, b, 0.26, 0.64, 0.92, K], [s * 1.22, 0.46, b, 0.02, 0.36, 0.36, M]); } own(x, z, f, { w: 2.5, d: 9.8, h: 2.9, parts: T }, true);
      const at = (across, up, ahead, o) => D.glow({ x: x + Math.cos(f) * across + Math.sin(f) * ahead, y: up, z: z + Math.sin(f) * across - Math.cos(f) * ahead, a: f + Math.PI, on, ...o }); for (const s of [-1, 1]) { at(s * 0.85, 0.85, 4.86, { w: 0.34, h: 0.3, d: 0.06, self: 3 }); at(s * 0.95, 0.85, -4.86, { w: 0.2, h: 0.2, d: 0.06, layer: L.paintB, self: 1.4 }); for (const k of [-3.5, -2.35, -1.18, 0, 1.18, 2.35]) at(s * 1.215, 1.82, k + 0.59 - 0.59, { w: 0.02, h: 1.02, d: 0.98, layer: L.lit, self: 0.8 }); }
      const door = { x: x + Math.cos(f) * 1.28 + Math.sin(f) * 3.95, z: z + Math.sin(f) * 1.28 - Math.cos(f) * 3.95, a: f + Math.PI / 2 }; B.onWall(door, 1.35, 0.95, 2.05, L.shutter, L.metal, 0.05); return { ...door, out: [door.x + Math.sin(door.a) * 0.8, door.z - Math.cos(door.a) * 0.8] };
    },
    /** Провод между двумя точками [x, y, z]. */
    wire([x0, y0, z0], [x1, y1, z1], thick = 0.025) { const d = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0), n = 4, dip = d * 0.03; for (let k = 0; k < n; k++) { const f = (t) => y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * dip, t0 = k / n, t1 = (k + 1) / n, t = (t0 + t1) / 2, l = d / n, r = Math.atan2(f(t1) - f(t0), l); m.solids.push({ kind: 'own', x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, y: 0, up: (f(t0) + f(t1)) / 2, a, r, w: l, h: thick, d: thick, parts: [[0, 0, 0, l * 1.01, thick, thick, tri(L.felt)]] }); } },
    /** Школьная парта: крышка, полка, железные ножки; ученик сидит со стороны, обратной f. */
    pupil(x, z, f) { const T = tri(L.boards); own(x, z, f, { w: 1.25, d: 0.5, h: 0.76, parts: [[0, 0.735, 0, 1.25, 0.04, 0.5, T], [0, 0.6, 0.02, 1.1, 0.03, 0.4, T], [0, 0.46, 0.22, 1.1, 0.3, 0.03, T], ...[-0.56, 0.56].flatMap((q) => [[q, 0.36, -0.2, 0.04, 0.72, 0.04, METAL], [q, 0.36, 0.2, 0.04, 0.72, 0.04, METAL], [q, 0.03, 0, 0.04, 0.04, 0.5, METAL]])] }, true); },
    /** Простой брус: середина x, z, низ y. */
    beam: (x, y, z, w, h, d, layer, a = 0, stop = false) => B.thing({ x, z, a, w, h: y + h, d, parts: [[0, y + h / 2, 0, w, h, d, Array.isArray(layer) ? layer : tri(layer)]] }, stop),
    /** Окна в ряд по стене дома; стена — от клетки до клетки. rows — высоты, step — шаг в метрах, lit(k) — светится ли. */
    facade(x0, z0, x1, z1, f, rows, { step = 3, w = 1.3, h = 1.4, from = 1.5, lit = () => false, skip = () => false } = {}) { const along = f === N || f === S, len = (along ? x1 - x0 + 1 : z1 - z0 + 1) * CELL; let k = 0; for (let q = from; q < len - 0.8; q += step) for (const [r, y] of rows.entries()) { k++; if (skip(q, r)) continue; const x = along ? x0 * CELL + q : (f === E ? (x1 + 1) * CELL : x0 * CELL), z = along ? (f === S ? (z1 + 1) * CELL : z0 * CELL) : z0 * CELL + q; D.pane({ x, z, a: f }, y, w, h, { lit: lit(k, r) }); } },
  };
  return D;
}
