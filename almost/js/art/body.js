// Скелет: где у человека голова, плечи, колени в каждом кадре и с каждой стороны. Одежду поверх рисуют файлы героев.
// Кадры: 0 стоит, 1–4 идёт, 5 присел. Стороны: 0 спереди, 1 сзади, 2 сбоку (смотрит вправо).
import { fill, ink, line, path, solid, tube } from './kit.js';
export const WIDE = 288, TALL = 640, GROUND = 626;

/** M — мерки героя: head, sh, hip, knee, ankle — высоты; wide, hipw — полуширина плеч и бёдер; arm — длины плеча и предплечья. */
export function skeleton(M, view, frame) {
  const X = WIDE / 2, low = frame === 5, ph = frame >= 1 && frame <= 4 ? (frame - 1) / 4 : -1, drop = low ? M.sit : 0, bob = ph < 0 ? 0 : frame % 2 ? 5 : -2, L = (y) => (low ? (M.hip + drop - y) / (M.hip - M.sh) * (view === 2 ? 30 : 0) : 0), T = (y) => y + (low ? drop + (y < M.hip ? (M.hip - y) * 0.1 : 0) : bob);
  const x0 = X + (low && view === 2 ? -16 : 0), lean = (y) => (low && view === 2 ? Math.max(0, M.hip - y) * 0.2 : 0), B = { x: x0, y: T, low, lean, view, frame, ph, legs: [], arms: [], head: [x0 + lean(M.head) + (view === 2 ? 4 : 0), T(M.head), low && view < 2 ? 0 : 0] };
  const a1 = M.knee - M.hip, a2 = M.ankle - M.knee, u1 = M.arm[0], u2 = M.arm[1], hipY = T(M.hip), shY = T(M.sh);
  for (const s of view === 2 ? [-1, 1] : [-1, 1]) {   // s = −1: левая на рисунке или дальняя
    const p = ph < 0 ? 0 : (ph + (s < 0 ? 0.5 : 0)) % 1, swing = p > 0.5 ? Math.sin((p - 0.5) * Math.PI * 2) : 0, far = view === 2 && s < 0;
    if (view === 2) {
      if (low) { const hx = x0 - 12 + (far ? 6 : 0), kx = hx + (far ? 46 : 54), ky = hipY - (far ? 22 : 10), ax = kx - (far ? 30 : 46); B.legs.push({ s, far, hip: [hx, hipY], knee: [kx, ky], ankle: [ax, GROUND - 24], foot: [ax, GROUND, 0] }); }
      else { const th = ph < 0 ? (far ? 0.03 : -0.02) : 0.33 * (M.stride || 1) * Math.cos(p * Math.PI * 2) + swing * 0.3, kn = ph < 0 ? 0.03 : 0.1 + swing * 1.0 + (p === 0.5 ? 0.3 : 0), hx = x0 + (far ? 2 : -2), kx = hx + Math.sin(th) * a1, ky = hipY + Math.cos(th) * a1, ax = kx + Math.sin(th - kn) * a2, ay = Math.min(GROUND - 22, ky + Math.cos(th - kn) * a2), tilt = ph < 0 ? 0 : p === 0 ? -0.22 : p === 0.5 ? 0.5 : swing > 0 ? 0.45 : 0; B.legs.push({ s, far, hip: [hx, hipY], knee: [kx, ky], ankle: [ax, ay], foot: [ax, Math.min(GROUND, ay + 24), tilt] }); }
      const sw = ph < 0 ? 0.04 : -0.4 * (M.swing || 1) * Math.cos(p * Math.PI * 2), sx = x0 - 2 + lean(M.sh), e = low ? 0.62 : 0.18 + Math.max(0, sw) * 0.6, a = low ? (far ? 0.3 : 0.16) : sw, ex = sx + Math.sin(a) * u1, ey = shY + 4 + Math.cos(a) * u1, wx = ex + Math.sin(a + e) * u2, wy = ey + Math.cos(a + e) * u2; B.arms.push({ s, far, sh: [sx, shY + 4], el: [ex, ey], wr: [wx, wy], turn: -(a + e) });
    } else {
      const fw = view ? -1 : 1;   // сзади те же ноги, но дальняя и ближняя меняются местами
      if (low) { const kx = X + s * (M.hipw + 23), ky = hipY - 6, ax = X + s * (M.hipw + 8); B.legs.push({ s, hip: [X + s * M.hipw * 0.7, hipY + 4], knee: [kx, ky], ankle: [ax, GROUND - 24], foot: [ax + s * 2, GROUND, 0] }); }
      else { const f = ph < 0 ? 0 : Math.cos(p * Math.PI * 2) * fw, lift = ph < 0 ? 0 : (f < 0 ? -f * 16 : 0) + swing * 34, hx = X + s * M.hipw, ax = X + s * (M.hipw + (ph < 0 ? 2 : -3)), ky = M.knee + bob - lift * 0.35 + (f > 0 ? 3 : 0), ay = Math.min(GROUND - 23, M.ankle - lift + (f > 0 ? f * 3 : 0)); B.legs.push({ s, hip: [hx, hipY], knee: [(hx + ax) / 2 + s * 1.5, ky], ankle: [ax, ay], foot: [ax + s * 1.5, ay + 23, 0] }); }
      const k = ph < 0 ? 0 : -Math.cos(p * Math.PI * 2) * fw, sx = X + s * M.wide; if (low) B.arms.push({ s, sh: [sx, shY + 6], el: [sx + s * 15, shY + u1 * 0.86], wr: [sx + s * 2, shY + u1 + u2 * 0.62], turn: s * 0.35 }); else B.arms.push({ s, back: k < 0, sh: [sx, shY + 6], el: [sx + s * 11, shY + u1 - Math.abs(k) * 6], wr: [sx + s * (14 - Math.abs(k) * 5), shY + u1 + u2 - Math.abs(k) * 20 + (k < 0 ? 6 : 0)], turn: -s * 0.06 });
    }
  } return B;
}
/** Нога в штанине: стоя — одна труба, сидя — отдельно бедро и голень. w — полуширина бедра, колена, икры, щиколотки. */
export function legShape(L, w, low, view) {
  const [h, k, a] = [L.hip, L.knee, L.ankle], mid = (p, q, dx = 0) => [(p[0] + q[0]) / 2 + dx, (p[1] + q[1]) / 2]; if (!low) return [tube([[...h, w[0]], [...mid(h, k), (w[0] + w[1]) / 2 + 0.4], [...k, w[1]], [...mid(k, a, view === 2 ? -2 : 0), w[2]], [...a, w[3]]], false)];
  return [tube([[...h, w[0] + 2], [...mid(h, k), w[0] + 1], [...k, w[1] + 4]], 2), tube([[...a, w[3]], [...mid(k, a, view === 2 ? -3 : 0), w[2] + 1.5], [k[0], k[1] + 2, w[1] + 3.5]])];
}
const TONE = (A, S) => (A.far ? { ...S, base: S.shade } : S);
/** Ладонь продолжает руку: у запястья линии нет. */
const palm = (g, P, S, d) => { solid(g, path(P), S, { d, lw: 0 }); line(g, P, S.line, 1); };
/** Кисть спереди и сзади: пальцы полусогнуты. */
export function hand(g, A, S, k = 1) { const [x, y] = A.wr, s = A.s; g.save(); g.translate(x, y); g.rotate(A.turn || 0); g.scale(-s * k, k); solid(g, path([[-4.5, 0], [-8, 8], [-9.5, 18], [-7, 20], [-4, 12]]), S, { d: 1.5, lw: 1 }); palm(g, [[-4.6, -3], [-6, 8], [-5, 18], [-3, 29], [1, 31], [4.5, 29], [7, 19], [7.5, 9], [4.6, -3]], S, 3); line(g, [[-1.5, 16], [-1, 28]], S.deep, 0.9); line(g, [[2, 16], [2, 28]], S.deep, 0.9); g.restore(); }
/** Кисть сбоку. */
export function handSide(g, A, S, k = 1) { const [x, y] = A.wr, C = TONE(A, S); g.save(); g.translate(x, y); g.rotate(A.turn || 0); g.scale(k, k); palm(g, [[-4.6, -3], [-6, 8], [-6, 18], [-4, 28], [1, 29], [5, 20], [7, 8], [4.6, -3]], C, 2.5); solid(g, path([[2, 2], [7, 8], [8, 18], [5, 20], [2, 12]]), C, { d: 1.5, lw: 1 }); line(g, [[-2, 17], [-1.5, 27]], S.deep, 0.9); g.restore(); }
export { fill, ink };
