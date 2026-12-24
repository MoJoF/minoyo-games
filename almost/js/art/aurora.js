// Аврора: голубое каре, жёлтая заколка-роза, белая футболка, синие джинсы, белые кеды.
import { blend, both, edge, fill, fold, ink, line, lock, oval, path, solid, taper, tube, within } from './kit.js';
import { EYES, front, side, SKIN } from './face.js';
import { hand, handSide, legShape } from './body.js';

const H = { shine: '#d9f4ff', top: '#9fdcf8', mid: '#62bdee', low: '#2f8fd2', deep: '#1f6db4', line: '#174b83', inner: '#1f7fc0' };
const TEE = { base: '#fbfcff', shade: '#cdd5e8', deep: '#a3b0cf', light: '#ffffff', line: '#525f80' }, JEAN = { base: '#4a72b4', shade: '#31538f', deep: '#223d70', light: '#7ea3da', line: '#1a2b50', stitch: '#d9b778' }, SHOE = { base: '#f7f8fb', shade: '#c6ccda', deep: '#9aa3b8', line: '#4c5468' };

/** Заколка: роза с двумя листьями. */
function rose(g, x, y, k = 1) {
  g.save(); g.translate(x, y); g.scale(k, k); for (const [a, b] of [[-0.6, 1], [2.5, 0.9]]) { g.save(); g.rotate(a); const l = path([[8, 0, 1], [16, -6], [25, 0, 1], [16, 5]]); solid(g, l, { base: '#5aa04c', shade: '#3a7636', line: '#23491f' }, { d: 2, lw: 1.5 }); line(g, [[10, 0], [22, 0]], '#2f6a2c', 1); g.restore(); }
  const C = { base: '#ffd84a', shade: '#eda922', deep: '#cf8413', light: '#fff2a8', line: '#8c5208' }; for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * 1.047 + 0.3); solid(g, path([[0, 0], [8, -9], [15, -6], [16, 3], [9, 8]]), C, { d: 2.4, lw: 1.5 }); g.restore(); } for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * 1.57 + 0.8); solid(g, path([[0, 0], [5, -6], [10, -3], [9, 4], [4, 5]]), C, { d: 1.8, lw: 1.3 }); g.restore(); } solid(g, oval(0, 0, 4.6), C, { d: 1.6, lw: 1.3 }); line(g, [[-2.4, 0.8], [0, -2.2], [2.4, 0.4], [0, 2]], '#a8660c', 1.2); g.restore();
}
const headFront = {
  behind(g) {   // волосы за шеей: рваный низ каре
    const back = path([[-60, -50], [-82, 0], [-86, 48], [-92, 84, 1], [-74, 78], [-70, 100, 1], [-54, 86], [-40, 104, 1], [-26, 88], [0, 94], [24, 88], [40, 104, 1], [54, 86], [71, 100, 1], [75, 78], [93, 82, 1], [86, 46], [82, 0], [60, -50], [0, -90]]); fill(g, back, blend(g, 0, -40, 0, 104, H.deep, H.inner, '#2ca6e0')); within(g, back, () => { for (let k = -6; k < 7; k++) fold(g, [[k * 11, 10], [k * 13, 60], [k * 13.5 + 3, 98]], 2.6, k % 2 ? H.deep : '#48c0ee', 0.55); }); ink(g, back, H.line, 2);
  },
  over(g) {
    const cap = path([[-61, 30, 1], [-76, 14], [-82, -28], [-66, -78], [-26, -104], [18, -106], [60, -84], [80, -34], [77, 14], [62, 30, 1], [60, -8], [46, -36], [10, -50], [-34, -40], [-56, -10]]); fill(g, cap, blend(g, -40, -106, 50, 20, H.top, H.mid, H.low)); ink(g, cap, H.line, 2);
    // пряди от пробора
    const L = [[[[22, -99], [48, -62], [62, -18], [66, 26]], 15], [[[16, -100], [-46, -72], [-64, -26], [-66, 20]], 16], [[[14, -100], [-30, -74], [-54, -42], [-54, -8]], 15], [[[20, -98], [40, -72], [52, -46], [51, -16]], 14], [[[14, -99], [-14, -76], [-38, -46], [-38, -13]], 15], [[[16, -98], [2, -72], [-18, -44], [-21, -8]], 14], [[[19, -98], [14, -68], [2, -40], [-2, -2]], 12.5], [[[20, -98], [28, -72], [26, -46], [15, -22]], 9]]; L.forEach(([p, w], i) => lock(g, p, w, H, { lw: 1.7, tone: i % 3 === 1 ? 1 : 0 }));
    // боковые пряди вдоль щёк, концы загибаются внутрь
    for (const [p, w, t] of [[[[-66, -30], [-80, 20], [-78, 62], [-58, 92]], 15, 1], [[[-62, -20], [-66, 26], [-62, 58], [-46, 78]], 11, 0], [[[68, -34], [81, 18], [80, 60], [63, 92]], 15, 1], [[[62, -20], [66, 24], [63, 58], [49, 80]], 11, 0], [[[-74, 10], [-90, 48], [-100, 70], [-114, 80]], 6, 0], [[[76, 10], [90, 46], [98, 66], [112, 72]], 6, 0]]) lock(g, p, w, H, { lw: 1.7, tone: t });
    // блик
    g.globalAlpha = 0.85; for (const p of [[[-66, -38], [-52, -56], [-42, -59]], [[-38, -58], [-28, -67], [-16, -69]], [[-12, -66], [-4, -72], [4, -71]], [[34, -70], [46, -61], [52, -50]], [[56, -48], [64, -36], [67, -26]]]) fill(g, taper(p, 4.2, 0.5, 0.2), H.shine); g.globalAlpha = 1; rose(g, 57, -34, 1.12);
  },
};
export function aurora(g, view, B) {
  const { head, legs, arms, y } = B, s = 0.47, inHead = (f) => { g.save(); g.translate(head[0], head[1]); g.rotate(head[2] || 0); g.scale(s, s); f(); g.restore(); };
  const leg = (L) => {   // бедро — колено — щиколотка, кед
    const p = legShape(L, [view < 2 ? 19.5 : 20, 12.6, 12.5, 10.5], B.low, view); shoe(g, L, view); for (const q of p) solid(g, q, JEAN, { d: 7, base: L.far ? JEAN.shade : blend(g, L.hip[0] - 18, 0, L.hip[0] + 18, 0, '#4a72b4', '#5f8acb', '#446aa9') });
    within(g, p[p.length - 1], () => { const [kx, ky] = L.knee, [ax, ay] = L.ankle; if (!B.low) fold(g, [[kx - 12, ky - 9], [kx, ky - 4], [kx + 11, ky - 8]], 1.6, JEAN.deep, 0.8); fold(g, [[kx + 12, ky + 4], [kx + 1, ky + 7], [kx - 8, ky + 3]], 1.5, JEAN.deep, 0.8); fold(g, [[kx - 9, ky - 26], [kx - 2, ky - 50], [kx - 3, ky - 88]], 3.4, '#8fb2e6', 0.35); for (const k of [6, 13, 21]) fold(g, [[ax - 10, ay - k], [ax, ay - k + 4], [ax + 10, ay - k - 2]], 1.4, JEAN.deep, 0.75); line(g, [[ax - 11, ay - 3], [ax + 11, ay - 3]], JEAN.stitch, 0.7); if (view < 2) line(g, [[L.hip[0] + L.s * 15, L.hip[1]], [kx + L.s * 10.5, ky], [ax + L.s * 8.5, ay]], JEAN.line, 0.9); });
  };
  const arm = (A) => {
    const [sx, sy] = A.sh, [ex, ey] = A.el, [wx, wy] = A.wr, k = view < 2 ? 0.45 : 0.3, sk = tube([[sx + (ex - sx) * k, sy + (ey - sy) * k, 8.6], [ex, ey, 7], [(ex + wx) / 2, (ey + wy) / 2, 6.7], [wx, wy, 4.7]], false); solid(g, sk, SKIN, { d: 4, base: A.far ? '#eec7b5' : SKIN.base }); line(g, [[ex - 4, ey + 1], [ex + 2, ey + 3]], SKIN.deep, 0.8); (view === 2 ? handSide : hand)(g, A, SKIN); sleeve(g, A, view);
  };
  const X = B.x, T = y;   // T(высота стоя) → высота сейчас: при присяде туловище ниже
  if (view < 2) {
    if (view === 0) inHead(() => headFront.behind(g)); if (!B.low) legs.forEach(leg); else solid(g, oval(X, legs[0].hip[1] + 4, 34, 21), JEAN, { base: JEAN.shade });
    const pel = path(both([[0, 318], [33, 318, 1], [38, 342], [37.5, 372], [30, 392], [8, 384], [0, 372]]).map(([a, b, c]) => [X + a, T(b), c])); if (!B.low) { fill(g, pel, blend(g, X - 38, 0, X + 38, 0, '#456dae', '#5b85c6', '#5480c0', '#3d64a4')); for (const q of [-1, 1]) line(g, [[X + q * 34, T(322)], [X + q * 38.4, T(346)], [X + q * 38, T(376)]], JEAN.line, 1.1); line(g, [[X, T(366)], [X, T(378)]], JEAN.line, 1.1); for (const q of [-1, 1]) { fold(g, [[X + q * 3, T(368)], [X + q * 14, T(362)], [X + q * 26, T(364)]], 1.8, JEAN.deep, 0.75); fold(g, [[X + q * 4, T(374)], [X + q * 13, T(376)], [X + q * 22, T(384)]], 1.5, JEAN.deep, 0.6); } } if (view === 1 && !B.low) for (const q of [-1, 1]) { const p = path([[X + q * 10, T(340), 1], [X + q * 27, T(338), 1], [X + q * 26, T(357)], [X + q * 18, T(362), 1], [X + q * 11, T(357)]]); fill(g, p, '#5480c2'); ink(g, p, JEAN.stitch, 0.9); }
    if (view === 0 && !B.low) { line(g, [[X, T(338)], [X + 1, T(364)]], JEAN.line, 1.2); for (const q of [-1, 1]) line(g, [[X + q * 32, T(340)], [X + q * 24, T(350)], [X + q * 15, T(341)]], JEAN.stitch, 0.8); }
    const neck = path(both([[0, 170], [11, 170], [11, 190], [19, 202], [0, 212]]).map(([a, b, c]) => [X + a, T(b), c])); fill(g, neck, SKIN.base); within(g, neck, () => { fill(g, path([[X - 16, T(168)], [X + 16, T(168)], [X + 13, T(186)], [X - 2, T(192)], [X - 13, T(182)]]), SKIN.shade); }); ink(g, neck, SKIN.line, 1); if (view === 0) for (const q of [-1, 1]) line(g, [[X + q * 3, T(203)], [X + q * 9, T(200)], [X + q * 15, T(200)]], SKIN.deep, 0.8);
    arms.filter((A) => A.back).forEach(arm);
    const tee = path(both([[0, view ? 200 : 209], [11, view ? 199 : 206], [17, 198, 1], [32, 203], [42, 212], [37, 238], [33.5, 262], [30, 290], [33, 314], [37, 336, 1], [18, 341], [0, 342]]).map(([a, b, c]) => [X + a, T(b), c])); solid(g, tee, TEE, { d: 9 });
    within(g, tee, () => {
      if (view === 0) { fold(g, [[X - 34, T(236)], [X - 22, T(252)], [X - 8, T(256)]], 2.2, TEE.shade); fold(g, [[X + 35, T(234)], [X + 23, T(252)], [X + 7, T(257)]], 2.8, TEE.shade); fold(g, [[X + 6, T(262)], [X + 14, T(284)], [X + 12, T(312)]], 3, TEE.shade, 0.9); fold(g, [[X - 14, T(266)], [X - 18, T(290)], [X - 12, T(318)]], 2.4, TEE.shade, 0.8); } else { fold(g, [[X - 16, T(214)], [X - 20, T(240)], [X - 14, T(262)]], 2.4, TEE.shade, 0.8); fold(g, [[X + 17, T(214)], [X + 21, T(240)], [X + 13, T(262)]], 2.8, TEE.shade, 0.9); line(g, [[X, T(222)], [X, T(290)]], TEE.shade, 1.4); }
      for (const [a, b, c, d, e, f, w] of [[-34, 300, -20, 309, -2, 306, 2.6], [32, 294, 18, 307, 2, 312, 3], [-30, 320, -12, 325, 8, 319, 2.2], [34, 318, 22, 327, 8, 330, 2.4]]) fold(g, [[X + a, T(b)], [X + c, T(d)], [X + e, T(f)]], w, TEE.shade, 0.95); line(g, [[X - 38, T(332)], [X, T(338)], [X + 38, T(332)]], TEE.deep, 0.9);
    }); if (view === 0) line(g, [[X - 17, T(202)], [X, T(214)], [X + 17, T(202)]], TEE.deep, 1.1); else line(g, [[X - 17, T(203)], [X, T(207)], [X + 17, T(203)]], TEE.deep, 1.1);
    if (B.low) legs.forEach(leg); arms.filter((A) => !A.back).forEach(arm);
    if (view === 0) inHead(() => { front(g, SKIN, EYES.aurora, { mouth: 'smile', tilt: 1 }); const shade = path([[-60, -60], [60, -60], [60, -14], [44, -14], [20, -24], [6, -2], [-10, -4], [-30, -8], [-48, -4], [-60, 24]]); within(g, path([[-60, -28], [0, -92], [60, -28], [58, 20], [0, 84], [-58, 20]]), () => { g.globalAlpha = 0.4; fill(g, shade, SKIN.shade); g.globalAlpha = 1; }); headFront.over(g); }); else inHead(() => backHair(g));
  } else {
    legs.filter((L) => L.far).forEach(leg); arms.filter((A) => A.far).forEach(arm); if (!B.low) legs.filter((L) => !L.far).forEach(leg); else solid(g, oval(legs[1].hip[0] + 4, legs[1].hip[1] + 1, 21, 21), JEAN);
    const neck = path([[-11, 166], [8, 168], [8, 188], [11, 200], [0, 210], [-15, 204], [-12, 190]].map(([a, b, c]) => [X + a + B.lean(b), T(b), c])); fill(g, neck, SKIN.base); edge(g, neck, SKIN.shade, -3, 8); ink(g, neck, SKIN.line, 1.2); if (!B.low) { const q = path([[X - 19, T(316)], [X + 18, T(316)], [X + 19, T(345)], [X + 17, T(372)], [X + 2, T(392)], [X - 17, T(378)], [X - 23, T(350)]]); fill(g, q, blend(g, X - 22, 0, X + 20, 0, '#456dae', '#5b85c6', '#4871b2')); line(g, [[X - 20, T(318)], [X - 23, T(350)], [X - 19, T(376)]], JEAN.line, 1.1); line(g, [[X + 18, T(318)], [X + 19, T(345)], [X + 17.5, T(370)]], JEAN.line, 1.1); line(g, [[X - 14, T(344)], [X - 2, T(350)], [X - 1, T(338)]], JEAN.stitch, 0.8); fold(g, [[X + 17, T(362)], [X + 6, T(368)], [X - 4, T(366)]], 1.8, JEAN.deep, 0.7); }
    const tee = path([[-13, 197, 1], [2, 206], [12, 201, 1], [20, 222], [24, 240], [20, 260], [16, 284], [19, 314], [21, 336, 1], [0, 342], [-22, 338, 1], [-20, 312], [-16, 286], [-20, 252], [-21, 222]].map(([a, b, c]) => [X + a + B.lean(b), T(b), c])); solid(g, tee, TEE, { d: 7 }); within(g, tee, () => { for (const [a, b, c, d, e, f, w] of [[22, 250, 10, 262, 2, 262, 2.4], [-18, 292, -4, 304, 12, 300, 2.6], [-20, 318, -4, 324, 14, 318, 2.4], [-14, 230, -10, 256, -4, 278, 2.4]]) fold(g, [[X + a + B.lean(b), T(b)], [X + c + B.lean(d), T(d)], [X + e + B.lean(f), T(f)]], w, TEE.shade); });
    if (B.low) legs.filter((L) => !L.far).forEach(leg); arms.filter((A) => !A.far).forEach(arm); inHead(() => { side(g, SKIN, EYES.aurora); sideHair(g); });
  }
}
/** Короткий рукав: плечо переходит в него без шва. */
function sleeve(g, A, view) {
  const s = A.s, [x, y] = A.sh, L = Math.hypot(A.el[0] - x, A.el[1] - y), ux = (A.el[0] - x) / L, uy = (A.el[1] - y) / L; const at = (along, across) => [x + ux * along + uy * across, y + uy * along - ux * across];
  const P = view < 2 ? [at(-10, -s * 13), at(-7.5, 0), at(1, s * 8.5), at(22, s * 12.5), [...at(43, s * 14), 1], at(47, s * 1), [...at(45, -s * 11.5), 1], at(27, -s * 10), at(12, -s * 9)] : [at(-2, -12), at(-11, -3), at(-9, 7), at(2, 13), at(22, 13.5), [...at(42, 14.5), 1], at(45, 0), [...at(42, -14.5), 1], at(20, -13)], p = path(P), base = A.far ? '#dde3f0' : TEE.base;
  fill(g, p, base); g.globalAlpha = 0.8; edge(g, p, TEE.shade, -6, -2); g.globalAlpha = 1; within(g, p, () => { const q = view < 2 ? s : 1; fold(g, [at(39, -q * 6), at(24, -q * 5), at(6, q * 1)], 2, TEE.shade); fold(g, [at(37, q * 9), at(31, q * 5), at(24, q * 5)], 1.6, TEE.shade); line(g, [at(39, 16), at(42, 0), at(39, -16)], TEE.deep, 0.8); }); line(g, view < 2 ? P.slice(1) : [...P.slice(3), P[0], P[1]], TEE.line, 1.1);
}
function backHair(g) {
  const p = path([[-26, -104], [22, -105], [62, -82], [82, -30], [85, 24], [90, 66], [94, 86, 1], [76, 82], [70, 102, 1], [54, 88], [38, 106, 1], [22, 92], [2, 104, 1], [-18, 92], [-36, 106, 1], [-52, 88], [-69, 102, 1], [-75, 82], [-94, 86, 1], [-88, 60], [-85, 20], [-80, -34], [-62, -82]]); fill(g, p, blend(g, 0, -106, 0, 106, H.top, H.mid, H.low, H.deep)); ink(g, p, H.line, 2);
  within(g, p, () => { for (let k = -6; k <= 6; k++) lock(g, [[k * 3, -100], [k * 11, -50], [k * 14.5, 20], [k * 13 + (k % 2 ? 5 : -4), 100 - Math.abs(k)]], 11, H, { lw: 1.4, tone: Math.abs(k) % 2, belly: 0.6 }); g.globalAlpha = 0.8; for (const k of [-50, -28, -4, 22, 46]) fill(g, taper([[k - 11, -46 + Math.abs(k) * 0.35], [k, -56 + Math.abs(k) * 0.35], [k + 11, -47 + Math.abs(k) * 0.35]], 4, 0.5, 0.2), H.shine); g.globalAlpha = 1; }); ink(g, p, H.line, 2); rose(g, 70, -34, 1);
}
function sideHair(g) {
  const p = path([[-10, -106], [30, -96], [56, -66], [60, -34], [50, -12, 1], [40, -26], [20, -32], [14, 10], [22, 52], [26, 82, 1], [8, 78], [0, 98, 1], [-16, 84], [-32, 102, 1], [-46, 86], [-66, 100, 1], [-72, 76], [-94, 82, 1], [-88, 40], [-90, -10], [-78, -64], [-46, -98]]); fill(g, p, blend(g, 30, -100, -50, 100, H.top, H.mid, H.low)); ink(g, p, H.line, 2);
  within(g, p, () => { for (let k = 0; k < 7; k++) lock(g, [[-6 - k * 3, -102], [-30 - k * 9, -50], [-6 - k * 14, 20], [16 - k * 16, 98]], 12, H, { lw: 1.4, tone: k % 2, belly: 0.6 }); }); ink(g, p, H.line, 2);
  for (const [q, w, t] of [[[[-8, -100], [34, -78], [54, -42], [51, -4]], 13, 0], [[[-10, -100], [18, -74], [38, -40], [38, -8]], 13, 1], [[[-12, -98], [6, -66], [22, -30], [24, 6]], 13, 0], [[[-10, -90], [2, -40], [14, 20], [30, 74]], 13, 1], [[[-24, -80], [-12, -20], [-2, 40], [10, 90]], 12, 0], [[[-70, 20], [-86, 60], [-108, 80]], 6, 0]]) lock(g, q, w, H, { lw: 1.7, tone: t }); g.globalAlpha = 0.85; for (const q of [[[26, -72], [36, -62], [42, -50]], [[2, -68], [12, -62], [20, -50]], [[-30, -62], [-18, -66], [-8, -60]], [[-62, -44], [-52, -56], [-40, -60]]]) fill(g, taper(q, 4.2, 0.5, 0.2), H.shine); g.globalAlpha = 1; rose(g, 6, -38, 1.1);
}
/** Кед: резиновая подошва, носок, шнурки. */
function shoe(g, L, view) {
  const [x, y] = L.ankle, f = L.foot; g.save(); g.translate(f[0], f[1]); g.rotate(f[2] || 0); const c = L.far ? { ...SHOE, base: '#d5dae6' } : SHOE;
  if (view < 2) { const w = 12, up = path([[-w + 2, -26], [w - 2, -26], [w + 1, -12], [w + 2, -5, 1], [-w - 2, -5, 1], [-w - 1, -12]]); solid(g, up, c, { d: 4 }); const sole = path([[-w - 3, -8, 1], [w + 3, -8, 1], [w + 3, -1], [0, 1], [-w - 3, -1]]); solid(g, sole, { base: '#ffffff', shade: '#c9cfdc', line: SHOE.line }, { d: 3 }); line(g, [[-w - 2, -4], [w + 2, -4]], '#4f7ec4', 1.2); if (view === 0) for (const k of [-23, -19, -15]) line(g, [[-5, k], [5, k + 1.5]], '#8d96ab', 1.3); else line(g, [[0, -25], [0, -9]], '#8d96ab', 1); }
  else { const up = path([[-13, -26], [5, -26], [11, -15], [25, -10], [30, -4, 1], [-14, -4, 1], [-15, -14]]); solid(g, up, c, { d: 4 }); solid(g, path([[-16, -7, 1], [29, -7, 1], [32, -3], [28, 1], [-14, 1], [-17, -2]]), { base: '#ffffff', shade: '#c9cfdc', line: SHOE.line }, { d: 3 }); line(g, [[-15, -3], [30, -3]], '#4f7ec4', 1.2); for (const k of [0, 5, 10]) line(g, [[3 + k, -21 + k * 0.9], [9 + k, -23 + k * 0.9]], '#8d96ab', 1.3); } g.restore();
}
