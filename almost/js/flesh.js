// Герои из плоти: рисунки частей (js/art) обёрнуты вокруг живого скелета (rig.js). Вид спереди и сзади — цвет, вид сбоку — толщина.
// Каждый кадр тело собирается заново, поэтому руки, ноги, юбка и волосы гнутся плавно, без стыков.
import { clamp, lerp, smooth } from './math.js';
import { bend, bones, MEN } from './rig.js';
import { BAND } from './art/rachel.js';
import { add, AHEAD, boot, closed, cross, EACH, edge, frame, hull, patch, RIGHT, shell, solid, span, uAt, unit, UP, vAt } from './solid.js';

/** Сустав [вперёд, вправо, вверх] → место тела [вправо, вверх, вперёд]. */
const at3 = ([f, s, h]) => [s, h, f];
/** Череп: [высота на рисунке лица, полуширина, лоб и лицо впереди, затылок сзади, где самое широкое место]. */
const SKULL = [[-92, 0, -5, -7, -6], [-88, 22, 14, -26, -6], [-74, 44, 36, -45, -5], [-50, 57, 48, -57, -4], [-28, 62, 50.5, -63, -4], [-10, 62, 49, -64, -4], [14, 60, 49, -53, 0], [30, 56, 49.5, -42, 4], [46, 50.5, 49.5, -16, 11], [60, 40, 49, -4, 18], [73, 26, 46.5, 10, 26], [80, 15, 43, 18, 30], [84, 0, 36, 33, 35]];
/** Плавная строка таблицы: первое число — ключ. */
export function row(L, y) { const n = L.length; if (y <= L[0][0]) return L[0]; if (y >= L[n - 1][0]) return L[n - 1]; let i = 0; while (y > L[i + 1][0]) i++; const a = L[Math.max(0, i - 1)], b = L[i], c = L[i + 1], d = L[Math.min(n - 1, i + 2)], h = c[0] - b[0], t = (y - b[0]) / h; return b.map((_, q) => { if (!q) return y; const m0 = c[0] === a[0] ? 0 : (c[q] - a[q]) / (c[0] - a[0]) * h, m1 = d[0] === b[0] ? 0 : (d[q] - b[q]) / (d[0] - b[0]) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[q] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[q] + (t3 - t2) * m1; }); }
const steps = (n, a, b, f) => Array.from({ length: n + 1 }, (_, i) => f(lerp(a, b, i / n), i / n));

/** art: { cells: [спереди, сзади, сбоку], layers: их листы, coat: куртка на девочке }. Складывает героя в глину M. */
export function flesh(M, q, art) {
  const B = bones(q), { M: K } = B, [A0, A1, A2] = art.cells, [L0, L1, L2] = art.layers, long = (K.as || q.kind) === 'rachel'; M.u = K.unit;
  const first = M.v, tail = B.tail, drift = (k) => [tail[1] * k, 0, tail[0] * k], pelvis = at3(B.pelvis), waist = at3(B.waist), neck = at3(B.neck);
  /** Кольцо по рисункам спереди F0, сзади F1 и сбоку F2 на высоте y: два набора краёв листа, спереди и сзади. */
  const ring = (F0, F1, F2, y, p, [R, F], { wide = 1, deep = 1, inset = 0.93, thin = 1, rim = edge } = {}) => {
    const [a, b] = rim(F0, y), [c, d] = rim(F1, y), [e, f] = rim(F2, y), w = ((b - a) + (d - c)) / 4 * 0.98 * wide, m = ((c + d) - (a + b)) / 4, z = (e + f) / 2 * deep, D = (f - e) / 2 * deep * thin, o = { c: add(add(p, R, m), F, z), R, F, w, f: D, b: D };
    const face = (C, l, r) => { const k = (l + r) / 2, h = (r - l) / 2 * inset; return { ...o, ul: uAt(C, k - h), ur: uAt(C, k + h), v: vAt(C, y) }; }; return [face(F0, a, b), face(F1, c, d)];
  };
  const wrap = (G, more = {}) => { shell(M, more.open ? G.map((g) => g[0]) : closed(G.map((g) => g[0])), { layer: L0, ...more }); shell(M, more.open ? G.map((g) => g[1]) : closed(G.map((g) => g[1])), { layer: L1, back: true, ...more }); };
  /** Рука, нога, туловище: полоса рисунка вдоль суставов. */
  const limb = (id0, id1, id2, at, pts, rows, more = {}) => { const F0 = A0[id0], F1 = A1[id1], F2 = A2[id2], y0 = more.from ?? F0.box[1] + 1, y1 = more.till ?? F0.box[3] - 1; wrap(steps(rows, 0, 1, (t) => { const y = lerp(y0, y1, t ** (more.dense ?? 1)); const { p, T } = bend(at, pts, 1, more.round ?? 18, y); const s = more.puff ? Math.sqrt(1 - (1 - clamp((y - y0) / 15)) ** 2) * 0.8 + 0.2 : 1; return ring(F0, F1, F2, y, p, more.frame || frame(T), { ...more, wide: (more.wide?.(y) ?? 1) * s, thin: (more.thin?.(y) ?? 1) * s, inset: typeof more.inset === 'function' ? more.inset(y) : more.inset }); }), more); };

  // ---- ноги, обувь, таз
  // длины на рисунке: у маленькой Рэйчел он от взрослой, и нога с рукой короче нарисованных
  const Y = MEN[K.as] || K, a1 = Y.knee - Y.hip, a2 = Y.ankle - Y.knee; for (const g of B.legs) {
    const x = g.sd > 0 ? 'A' : 'B', y = g.sd > 0 ? 'B' : 'A', ankle = at3(g.ankle); limb('leg' + x, 'leg' + y, 'leg', [0, a1, a1 + a2], [at3(g.hip), at3(g.knee), ankle], 18, { round: 20, inset: 0.86, wide: (v) => lerp(0.62, 1, smooth(-20, 14, v)), thin: (v) => lerp(0.62, 1, smooth(-20, 14, v)) }); boot(M, A2.foot, L2, ankle, { pitch: g.pitch, turn: 0.1 * g.sd, W: (A0.footA.box[2] - A0.footA.box[0]) / 2 * 0.86 });
  }
  const up = unit(add(waist, pelvis, -1)), body = [RIGHT, cross(up, RIGHT).map((v) => -v)];
  if (!long) { const F0 = A0.hips, F1 = A1.hips, F2 = A2.hips; wrap(steps(10, -23, 32, (y) => ring(F0, F1, F2, y, add(pelvis, up, -y), body, { wide: lerp(0.84, 1.01, smooth(2, 16, y)), deep: lerp(0.8, 1.02, smooth(2, 16, y)) }))); }

  // ---- юбка: сверху держится на талии, подол отстаёт и расходится от шага
  if (long) {
    const y0 = 300, y1 = 458, S0 = A0.skirt, S1 = A1.skirt, S2 = A2.skirt, [ka, kb] = B.legs.map((g) => at3(g.knee)), top = add(pelvis, up, K.hip - y0), mid = [(ka[0] + kb[0]) / 2, 0, (ka[2] + kb[2]) / 2], hem = Math.max(16, top[1] - (y1 - y0)), end = add([lerp(top[0], mid[0], 0.6), hem, lerp(top[2], mid[2], 0.6)], drift(0.55));
    const half = add([lerp(top[0], end[0], 0.42 + B.low * 0.3), lerp(top[1], hem, 0.5), lerp(top[2], end[2], 0.42 + B.low * 0.3)], drift(0.1)), openF = Math.abs(ka[2] - kb[2]);
    /** Ткань лежит на ногах: на каждой высоте подол не ближе, чем бедро, колено или голень над ним. */
    const under = []; for (const g of B.legs) { const h = at3(g.hip), n = at3(g.knee), a = at3(g.ankle); for (const t of [0, 0.25, 0.5, 0.75, 1]) under.push([...add(h, add(n, h, -1), t), 23 - t * 3]); under.push([...add(n, add(a, n, -1), 0.45), 17]); }
    const reach = (y, s) => { let m = -1e9; for (const [x, h, z, r] of under) if (y < h + r) m = Math.max(m, (s ? s * z : Math.abs(x)) + r * (y > h ? Math.sqrt(1 - ((y - h) / r) ** 2) : 1)); return m; };
    const G = steps(14, y0 - 9, S0.box[3] - 1, (y) => { const { p } = bend([y0, (y0 + y1) / 2, y1], [top, half, end], 1, 40, y), t = clamp((y - y0) / (y1 - y0)), [f, b] = ring(S0, S1, S2, y, p, [RIGHT, AHEAD], { wide: lerp(1, 1 + clamp((openF - 34) / 260, 0, 0.3) + B.low * 0.25, t), deep: lerp(0.86, 1 + B.low * 0.2, t), inset: 0.9, rim: hull }), kn = smooth(0, 0.14, t); for (const g of [f, b]) { const y0 = g.c[1], z = g.c[2]; g.w = Math.max(g.w, (reach(y0, 0) - Math.abs(g.c[0])) * kn); g.f = Math.max(g.f, (reach(y0, 1) - z) * kn); g.b = Math.max(g.b, (reach(y0, -1) + z) * kn); } return [f, b]; });
    wrap(G, { open: true, n: 12, q0: -1.03, q1: 1.03, e: lerp(1, 0.55, B.low) }); const g = G[G.length - 3]; for (const k of [0, 1]) shell(M, [{ ...g[k], w: g[k].w * 0.97, f: g[k].f * 0.97, b: g[k].b * 0.97 }, { ...g[k], c: add(g[k].c, UP, 60), w: 0, f: 0, b: 0 }], { back: !!k, layer: k ? L1 : L0, shade: 0.3, n: 8 });
  }

  // ---- туловище и руки
  /** Низ рубашки скруглён: ближе к подолу ширина рисунка сужаться не должна, иначе сбоку остаются зубцы. */
  const hem = (C, y) => edge(C, Math.min(y, C.box[3] - 14));
  const breath = B.breath * 0.006; limb('torso', 'torso', 'torso', [K.neck, (K.hip + K.sh) / 2, K.hip], [neck, waist, pelvis], 18, { round: 26, n: 9, e: 0.86, rim: hem, wide: () => 1 + breath, thin: () => 1 + breath * 2, dense: 1.5, inset: (y) => lerp(0.82, 0.96, smooth(K.sh - 4, K.sh + 26, y)), frame: null });
  const trunk = M.v, [b1, b2, b3] = Y.arm; for (const g of B.arms) { const x = g.sd > 0 ? 'A' : 'B', y = g.sd > 0 ? 'B' : 'A'; limb('arm' + x, 'arm' + y, 'arm', [0, b1, b1 + b2, b1 + b2 + b3], [at3(g.sh), at3(g.el), at3(g.wr), at3(g.tip)], 19, { round: 15, inset: 0.84, dense: 1.35, puff: true, thin: (v) => 1 - 0.42 * smooth(b1 + b2 - 2, b1 + b2 + 10, v) }); if (g.sd > 0 && q.li > 0.4) torch(at3(g.wr), at3(g.tip)); }
  /** Фонарик в кулаке: светит вперёд, стекло горит само. */
  function torch(a, b) {
    const C = A2.torch, p = add(a, add(b, a, -1), 0.6), F = unit([0, Math.sin(B.look), Math.cos(B.look)]), [R, U] = [RIGHT, unit(cross(F, RIGHT))], G = steps(9, C.box[0] + 3.4, C.box[2] - 5, (x) => { const [t, l] = span(C, x), r = (l - t) / 2; return { c: add(p, F, x), R, F: U, w: r, f: r, b: r, ul: uAt(C, x), ur: uAt(C, x), v: vAt(C, (t + l) / 2) }; }); for (const back of [false, true]) shell(M, closed(G), { back, n: 6, layer: L2 });
    const u = uAt(C, 25.6), v = vAt(C, 0), end = { c: add(p, F, C.box[2] - 4.6), R, F: U, w: 5.6, f: 5.6, b: 5.6, ul: u, ur: u, v }; for (const back of [false, true]) shell(M, [end, { ...end, c: add(end.c, F, 0.4), w: 0, f: 0, b: 0 }], { back, n: 6, layer: L2, shade: 3 });
  }

  // ---- голова: череп, лицо, волосы
  const k = K.face, O = at3(B.head), nod = B.nod - B.look * 0.6, H = (() => { const c = Math.cos(nod), s = Math.sin(nod), cr = Math.cos(B.roll), sr = Math.sin(B.roll), F0 = [0, -s, c], U0 = [0, c, s]; return { R: add([cr, 0, 0], U0, sr), U: add(U0.map((v) => v * cr), RIGHT, -sr), F: F0 }; })();
  const put = (x, y, z) => add(add(add(O, H.R, x * k), H.U, -y * k), H.F, z * k), chin = long || q.kind === 'aurora' ? 1 : 1.045, skull = (y) => row(SKULL, y / (y > 0 ? chin : 1)), nose = (x, y) => 9 * Math.exp(-(((y - 34 * chin) / 7.5) ** 2) - (x / 6.5) ** 2) + 2.4 * Math.exp(-(((y - 12) / 14) ** 2) - (x / 6) ** 2);
  const HF = A0.head, HB = long ? A1.tail : A1.head, G = steps(22, -91.5, 84 * chin, (y) => { const [, w, f, b, z] = skull(y); return { c: put(0, y, z), R: H.R, F: H.F, w: w * k, f: (f - z) * k, b: (z - b) * k, ul: uAt(HF, -w * 0.93), ur: uAt(HF, w * 0.93), v: vAt(HF, Math.min(y, 82 * chin)), y, W: w }; });
  const from = M.v; shell(M, G, { n: 16, wrap: 0, layer: L0 }); for (let o = from; o < M.v; o += 10) { const i = (o - from) / 10, y = G[Math.floor(i / 17)].y, s = Math.sin(((i % 17) / 16 * 2 - 1) * Math.PI / 2) * G[Math.floor(i / 17)].W, h = nose(s, y) * k; if (h > 0.02) for (let j = 0; j < 3; j++) M.V[o + j] += H.F[j] * h * M.u; }
  // затылок под волосами — в цвет волос, а челюсть снизу и шея за ухом — кожа
  const low = G.findIndex((g) => g.y > 22), bare = [uAt(HF, -8), uAt(HF, 8), vAt(HF, -60)]; shell(M, G.slice(0, low + 1).map((g) => ({ ...g, ul: uAt(HB, -g.W * 0.8), ur: uAt(HB, g.W * 0.8), v: vAt(HB, Math.max(g.y, HB.box[1] + 14)) })), { back: true, n: 10, layer: L1, shade: 0.8 });
  shell(M, G.slice(low).map((g) => ({ ...g, ul: bare[0], ur: bare[1], v: bare[2] })), { back: true, n: 10, layer: L0, shade: 0.86 });
  /** Веки и открытый рот лежат на самом лице. */
  const mask = (id) => { const C = A0[id], [x0, y0, x1, y1] = C.box; patch(M, (u, v) => { const x = lerp(x0, x1, u), y = lerp(y0, y1, v), [, w, f, , z] = skull(y), s = clamp(x / w, -0.98, 0.98), c = Math.sqrt(1 - s * s), n = unit(add(add([0, 0, 0], H.R, -s * 0.8), H.F, c)); return { p: put(-x, y, z + (f - z) * c + nose(x, y) + 1.3), n }; }, C.uv, { nx: 14, ny: 6, layer: L0 }); };
  if ((q.t * 0.9 + K.seed * 1.3) % 3.4 < 0.12) mask('lids'); if (q.call > 0.3 || q.say) mask('talk');

  /** Волосы: гладкая форма, а пряди и зубцы вырезает прозрачность рисунка. С — чей рисунок, f и b — глубина на высоте y. */
  const mane = (C, y0, y1, rows, { f = () => 0, b = () => 0, z = () => 0, wide = 1, place = null, inset = 1, lift = 1, uvs = (y, w) => w * inset, side = (y) => Math.max(...hull(C, y).map(Math.abs)) }) => steps(rows, y0, y1, (y) => { const w = side(y) * wide, u = uvs(y, w), g = place ? place(y) : { p: put(0, y > 0 ? y * lift : y, 0), R: H.R, F: H.F }; return { c: add(g.p, g.F, z(y) * k), R: g.R, F: g.F, w: w * k, f: f(y) * k, b: b(y) * k, ul: uAt(C, -u), ur: uAt(C, u), v: vAt(C, Math.max(y, C.box[1] + 9)) }; });
  const dome = (y, top) => Math.sqrt(clamp(1 - clamp((-22 - y) / (-22 - top)) ** 2.3));
  /** Сколько рисунка берём в ширину: только сплошную часть — торчащие кончики прядей дали бы дыры на стыке спереди и сзади. Внизу кончики нужны. */
  const core = (C, n = 60) => (y, w) => lerp(Math.min(w, solid(C, y) * 0.96), w * 0.88, smooth(C.box[3] - n, C.box[3] - n * 0.35, y)), FH = A0.hair, SH = A2.hair, crown = Math.min(FH.box[1], (long ? A1.tail : A1.head).box[1]) + 3;
  {
    // чёлка и пряди у лица: передняя половина, рисунок наполовину спроецирован, чтобы лицо оставалось открытым
    const s = (y) => Math.max(...hull(FH, y).map(Math.abs)), W0 = s(-22) * (long ? 0.94 : 1), fr = mane(FH, crown, FH.box[3] - 1, 18, { side: (y) => (y < -22 ? W0 * dome(y, crown) : s(y) * (long ? 0.94 : 1)), f: (y) => (y < -22 ? 66 * dome(y, crown - 3) : lerp(66, 58, clamp((y + 22) / 60))) , b: () => 20, lift: long || q.kind === 'aurora' ? 1 : 0.62, uvs: core(FH) }); shell(M, closed(fr, 0.4, 0).slice(0, -1), { q0: -1.12, q1: 1.12, n: 18, wrap: 0.45, layer: L0 });
  }
  if (!long) {
    const spiky = q.kind !== 'aurora', C = A1.head, D = A0.back, top = crown, end = C.box[3] - 1, deep = (y) => -hull(SH, clamp(y, SH.box[1], SH.box[3]))[0], b = (y) => (y < -22 ? deep(-22) * dome(y, top) : deep(y)), w0 = (y) => Math.max(...hull(C, y).map(Math.abs)), w = (y) => (y < -22 ? w0(-22) * dome(y, top) : w0(y)); shell(M, closed(mane(C, top, end, 18, { b, side: w, f: () => 40, uvs: core(C) }), 0.4, 0).slice(0, -1), { back: true, q0: -1.3, q1: 1.3, n: 16, wrap: 0.7, layer: L1 });
    shell(M, mane(D, Math.max(D.box[1] + 2, -60), D.box[3] - 1, 8, { f: (y) => lerp(14, -6, clamp((y + 20) / 90)), side: (y) => w(clamp(y, top, end)) * 0.97 }).map((g) => ({ ...g, ul: uAt(D, D.box[0] + 3), ur: uAt(D, D.box[2] - 3) })), { n: 8, layer: L0, shade: 0.8 });
    // торчащие вихры: каждый — сужающаяся прядь, снятая с того же рисунка
    if (spiky) for (let i = 0; i < 40; i++) {
      const row = i >> 3, from = row > 2 ? 1.5 : 1.09, th = lerp(from, Math.PI * 2 - from, ((i & 7) + (row & 1) * 0.5) / 7.5), y = [-104, -84, -56, -26, 4][row] + ((i * 7) % 5) * 2, W = w(y), sn = Math.sin(th), cs = Math.cos(th), r = [W * sn, (cs > 0 ? 66 * dome(Math.min(y, -22), crown) : b(y)) * cs], a = put(r[0], y, r[1]), out = unit(add(add(add([0, 0, 0], H.R, sn), H.F, cs), H.U, row < 2 ? 0.75 - row * 0.4 : 0.05)), down = unit(add(add([0, 0, 0], H.U, -1), H.F, cs * 0.2)), side = unit(cross(out, down)), n = (40 + ((i * 5) % 4) * 4) * k, x = ((i * 37) % 100) - 50, wd = 5.6 * k;
      for (const s of [1, -1]) patch(M, (u, v) => { const t = v, h = wd * 2.4 * Math.sqrt(t + 0.02) * (1 - t); return { p: add(add(add(add(a, out, 0.8 * k), out, t * t * 0.5 * n), down, t * n * (row ? 0.95 : 0.6)), side, (u - 0.5) * 2 * h * s), n: out }; }, [uAt(C, x - 7), vAt(C, y - 2 < -40 ? -58 : -36), uAt(C, x + 7), vAt(C, 6)], { nx: 2, ny: 5, layer: L1, shade: s > 0 ? 0.94 : 0.7 });
    }
  } else {
    // длинные волосы: цепочка от затылка вниз, сверху держится за голову
    const C = A1.tail, D = A0.tail, E = A2.tail, y0 = 30, y1 = 476, top = crown, p0 = put(0, y0, 0), len = (y1 - y0) * k, pts = [0, 1, 2, 3].map((i) => { const t = i / 3, w = drift(0.8 * t ** 1.6), sway = Math.sin(q.t * 1.3 + i) * t * 1.2; return [p0[0] + w[0] + sway, Math.max(9 + (3 - i) * 14, p0[1] - len * t + Math.hypot(w[0], w[2]) * t * 0.16), p0[2] + w[2] + (lerp(p0[2], pelvis[2], 0.8) - p0[2]) * t]; });
    const place = (y) => { if (y <= y0) return { p: put(0, y, 0), R: H.R, F: H.F }; const { p, T } = bend([0, len / 3, len * 2 / 3, len], pts, 1, len / 8, (y - y0) * k), [R, F] = frame(T); return { p, R, F }; }, inn = (y) => edge(E, clamp(y, E.box[1], E.box[3]))[1] - 36, out = (y) => 36 - edge(E, clamp(y, E.box[1], E.box[3]))[0];
    const w0 = (y) => Math.max(...hull(C, y).map(Math.abs)), mid = (y) => lerp(0, -44, smooth(20, 130, y)), b = (y) => Math.max(20, (y < -22 ? 78 * dome(y, top) : Math.max(78, out(y) * 0.92)) + mid(y)), side = (y) => (y < -22 ? w0(-22) * dome(y, top) : w0(y)) * lerp(1, 0.9, smooth(60, 200, y)); shell(M, closed(mane(C, top, C.box[3] - 1, 26, { b, side, z: mid, place, f: (y) => 40 * (1 - smooth(0, 120, y)), uvs: core(C) }), 0.4, 0).slice(0, -1), { back: true, q0: -1.25, q1: 1.25, n: 18, wrap: 0.75, layer: L1 });
    shell(M, mane(D, -40, D.box[3] - 1, 16, { f: (y) => Math.max(3, Math.min(14, inn(y) - mid(y))), side, z: mid, place }).map((g) => ({ ...g, ul: uAt(D, D.box[0] + 8), ur: uAt(D, D.box[2] - 8) })), { n: 10, layer: L0, shade: 0.8 });
    // ободок с оборкой: лента по дуге через темя, верхний край отогнут назад. Бант — над правым ухом
    const N = A0.band, S = A0.bow, arc = (t) => { const x = clamp(t) * 6, i = Math.min(5, Math.floor(x)), f = x - i, p = [-1, 0, 1, 2].map((d) => BAND[clamp(i + d, 0, 6)]), h = (a, b, c, d) => ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3) / 2; return [h(...p.map((q) => q[0])), h(...p.map((q) => q[1]))]; };
    for (const s of [1, -1]) patch(M, (u, v) => { const a = arc(u), b = arc(u + 0.01), c = arc(u - 0.01), l = Math.hypot(b[0] - c[0], b[1] - c[1]), n = [(b[1] - c[1]) / l, (c[0] - b[0]) / l], o = lerp(17, -10, v), x = a[0] + n[0] * o * 0.8, y = a[1] + n[1] * o * 0.8; return { p: put(x, y, 14 - o * 0.62 + (s < 0 ? -1.6 : 0)), n: unit(add(add([0, 0, 0], add(add([0, 0, 0], H.R, -n[0]), H.U, -n[1]), 0.62 * s), H.F, 0.8 * s)), at: [a[0] + n[0] * o, a[1] + n[1] * o] }; }, N.uv, { nx: 22, ny: 2, layer: L0, uv: (u, v) => { const a = arc(u), b = arc(u + 0.01), c = arc(u - 0.01), l = Math.hypot(b[0] - c[0], b[1] - c[1]), o = lerp(17, -10, v); return [uAt(N, a[0] + (b[1] - c[1]) / l * o), vAt(N, a[1] + (c[0] - b[0]) / l * o)]; } });
    const bn = unit(add(add([0, 0, 0], H.R, 0.72), H.F, 0.69)), ex = cross(bn, H.U), c0 = put(80, -28, 22); for (const s of [1, -1]) patch(M, (u, v) => { const x = lerp(S.box[0], S.box[2], u), y = lerp(S.box[1], S.box[3], v), r = Math.abs(x) / 30, z = 5 + 7 * Math.sin(clamp(r) * 2.6) - 5 * r * r; return { p: add(add(add(c0, ex, x * k), H.U, -y * k), bn, (z + (s < 0 ? -1.5 : 0)) * k), n: unit(add(add([0, 0, 0], bn, s), ex, x / 60)) }; }, S.uv, { nx: 8, ny: 5, layer: L0 });
    // пряди, что падают на грудь
    for (const [id, s] of [['lockA', 1], ['lockB', -1]]) { const L = A0[id], x = 74 * s, a = put(x, 6, 22), l = 300 * k, P = [0, 1, 2, 3].map((i) => { const t = i / 3, w = drift(0.42 * t ** 1.6); return [a[0] + w[0] + s * t * 4, Math.max(9 + (3 - i) * 14, a[1] - l * t), a[2] + w[2] + 9 * smooth(0, 0.4, t) + (lerp(neck[2], pelvis[2], t) - neck[2])]; }), G = steps(12, L.box[1] + 2, L.box[3] - 2, (y) => { const { p, T } = bend([0, l / 3, l * 2 / 3, l], P, 1, l / 8, y * k), [R, F] = frame(T), [e, f] = hull(L, y), m = (e + f) / 2, w = (f - e) / 2; return { c: add(p, R, -m * k), R, F, w: w * k, f: 5, b: 3, ul: uAt(L, e), ur: uAt(L, f), v: vAt(L, y) }; }); shell(M, G, { n: 5, layer: L0, wrap: 0.3 }); shell(M, G.map((g) => ({ ...g, ul: g.ur, ur: g.ul })), { back: true, n: 5, layer: L0, wrap: 0.3, shade: 0.7 }); }
  }
  if (q.coat && art.coat) dress(M, B, art.coat, { neck, pelvis, first, trunk });
  return M;
}
/** Куртка до пола поверх девочки: широкие полы и рукава с её рук. art — { cells, layer }. */
function dress(M, B, { cells: A, layer }, { neck, pelvis, first, trunk }) {
  const sw = (C, G) => G.map((g, i) => ({ ...g, ul: C.uv[0], ur: C.uv[2], v: lerp(C.uv[1], C.uv[3], i / (G.length - 1)) })), top = neck[1] - 4, L = [[0, 16, 14, 15], [0.05, 33, 17, 20], [0.12, 45, 21, 25], [0.4, 48, 27, 31], [0.75, 54, 34, 37], [1, 57, 38, 40]], n = 16, mid = (t) => [lerp(neck[0], pelvis[0], Math.min(1, t * 2)), lerp(top, 42, t), lerp(neck[2], pelvis[2], Math.min(1, t * 2))];
  // платье и ноги под курткой: на каждой высоте полы шире их, а ниже подола не сужаются
  const need = Array.from({ length: n + 1 }, () => [0, 0, 0]); for (let o = first; o < trunk; o += EACH) { const x = M.V[o] / M.u, y = M.V[o + 1] / M.u, z = M.V[o + 2] / M.u, t = (y - top) / (42 - top); if (t < 0.1 || t > 1) continue; const c = mid(t), i = Math.round(t * n); for (const j of [i - 1, i, i + 1]) if (need[j]) { const q = need[j]; q[0] = Math.max(q[0], Math.abs(x - c[0]) + 4); q[1] = Math.max(q[1], z - c[2] + 4); q[2] = Math.max(q[2], c[2] - z + 4); } }
  for (let i = 1; i <= n; i++) for (const k of [0, 1, 2]) need[i][k] = Math.max(need[i][k], need[i - 1][k] * 0.985);
  const G = steps(n, 0, 1, (t, k) => { const [, w, f, b] = row(L, t), q = need[Math.round(k * n)]; return { c: mid(t), R: RIGHT, F: AHEAD, w: Math.max(w, q[0]), f: Math.max(f, q[1]), b: Math.max(b, q[2]) }; });
  shell(M, sw(A.coat, G), { n: 10, layer, e: 0.9 }); shell(M, sw(A.coatB, G), { n: 10, layer, back: true, e: 0.9 });
  for (const g of B.arms) { const P = [g.sh, g.el, g.wr, g.tip].map(at3), a = [0, 58, 112, 150], S = steps(10, -14, 140, (y) => { const { p, T } = bend(a, P, 1, 15, y), [R, F] = frame(T), r = y < 0 ? 18 * Math.sqrt(1 - (y / -15) ** 2) + 1 : lerp(18, 26, smooth(10, 120, y)); return { c: p, R, F, w: r, f: r, b: r }; }); for (const back of [false, true]) shell(M, sw(A.sleeve, S), { n: 6, layer, back }); }
}
