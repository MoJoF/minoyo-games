// Фигуры людей из простых тел. Руки и ноги тянутся к целям (обратная кинематика),
// поэтому удары — это ключевые положения кисти и клинка, а переходы между ними плавные.
import { add, sub, mul, cross, norm, dot, mix3, lerp, smooth, clamp, mat4Mul, root, apply, angDiff, TAU, K, ease, spinV } from './math.js';
import { SHOW, LOOP, inSaya, dropOf, tossOf } from './show.js';
import { IAI, ULTS, FOE, BLAST, LEAP, HOOK } from './sim.js';
import { HEROES } from './heroes.js';
import { ACTS, FOES } from './foes.js';

const IDLE = K([-0.14, 1.0, 0.4], [0.12, 0.6, 0.8], -0.15, 0.06, 0.05);
const RUN = K([-0.4, 0.92, -0.05], [-0.3, -0.12, -1], 0, 0.32, 0.06, 0);
const WALK = K([-0.32, 0.86, 0.12], [-0.25, -0.55, 0.7], 0, 0.1, 0.03, 0);
const BLOCK = K([-0.3, 1.26, 0.42], [0.92, 0.36, 0.12], 0.1, 0.02, 0.12);
const HURT = K([-0.45, 1.05, 0.2], [-0.5, 0.4, 0.6], 0.4, -0.35, 0.1, 0);
const DOWN = K([-0.6, 0.9, 0.3], [-0.9, 0, 0.4], 0.2, 0, 0, 0);
const STAGGER = K([-0.55, 1.35, -0.1], [-0.6, 0.5, -0.5], 0.7, -0.3, 0.14, 0);
const RAISE = K([-0.3, 1.62, 0.02], [-0.1, 0.75, -0.65], -0.5, -0.06, 0.06);

const SWINGS = [
  [[0, K([-0.42, 1.5, 0], [-0.35, 0.75, -0.6], -0.65, 0, 0.06)], [0.11, K([-0.4, 1.5, 0.05], [-0.4, 0.8, -0.4], -0.7, 0.02, 0.08)], [0.16, K([-0.05, 1.3, 0.62], [-0.15, 0.25, 0.95], 0, 0.2, 0.14)], [0.21, K([0.34, 0.92, 0.36], [0.85, -0.35, 0.4], 0.6, 0.26, 0.18)], [0.44, K([0.36, 0.9, 0.28], [0.9, -0.35, 0.1], 0.6, 0.2, 0.12)]],
  [[0, K([0.36, 1.1, 0.24], [0.95, 0.05, 0], 0.6, 0.1, 0.12)], [0.1, K([0.4, 1.14, 0.12], [0.85, 0.12, -0.5], 0.75, 0.08, 0.12)], [0.155, K([0.02, 1.16, 0.62], [0.1, 0, 1], 0, 0.18, 0.14)], [0.21, K([-0.48, 1.14, 0.3], [-0.97, 0.05, 0.2], -0.7, 0.16, 0.14)], [0.44, K([-0.48, 1.12, 0.16], [-0.95, 0.1, -0.25], -0.65, 0.1, 0.1)]],
  [[0, K([-0.2, 1.5, 0.1], [-0.2, 0.9, -0.2], -0.2, 0, 0)], [0.2, K([-0.05, 1.86, -0.08], [0, 0.45, -0.9], -0.1, -0.2, -0.04)], [0.27, K([-0.02, 1.4, 0.62], [0, 0.5, 0.86], 0, 0.25, 0.14)], [0.33, K([0, 0.82, 0.6], [0, -0.32, 0.95], 0, 0.5, 0.32)], [0.62, K([0, 0.84, 0.54], [0, -0.3, 0.95], 0, 0.42, 0.28)]],
];
const FOE_CUT = [[0, RAISE], [0.05, K([-0.05, 1.45, 0.55], [0, 0.5, 0.86], 0, 0.2, 0.1)], [0.13, K([0.2, 0.86, 0.5], [0.4, -0.4, 0.82], 0.4, 0.45, 0.24)], [0.3, K([0.22, 0.86, 0.45], [0.5, -0.4, 0.75], 0.4, 0.4, 0.2)]];
const FOE_BACK = [[0, K([0.34, 1.2, 0.2], [0.9, 0.3, -0.3], 0.65, 0.1, 0.1)], [0.05, K([0.2, 1.2, 0.5], [0.6, 0.1, 0.8], 0.3, 0.2, 0.12)], [0.13, K([-0.42, 1.2, 0.36], [-0.92, 0.2, 0.3], -0.6, 0.25, 0.16)], [0.3, K([-0.46, 1.2, 0.2], [-0.95, 0.25, -0.1], -0.65, 0.2, 0.14)]];
const SHEATHED = K([0.2, 0.98, 0.16], [0.42, -0.12, -0.9], 0.75, 0.42, 0.34);
const DRAWN = K([-0.5, 1.2, 0.34], [-0.96, 0.18, 0.2], -0.8, 0.32, 0.3, 0);

// Луна: арбалет в двух руках. Аврора: копьё. Рэя: низкая стойка, короткий клинок
const STANCE = {
  yaomi: { idle: IDLE, walk: WALK, run: RUN, block: BLOCK }, swordsman: { idle: IDLE, walk: WALK, run: RUN, block: BLOCK },
  luna: { idle: K([-0.18, 1.0, 0.28], [0.5, 0.42, 0.75], -0.2, 0.03, 0.03), walk: K([-0.16, 1.02, 0.28], [0.55, 0.3, 0.8], -0.15, 0.08, 0.03), run: K([-0.2, 1.0, 0.24], [0.75, 0.5, 0.4], -0.1, 0.28, 0.05), block: K([-0.3, 1.2, 0.42], [1, 0.12, 0.05], 0, 0, 0.1) },
  aurora: { idle: K([-0.24, 1.0, 0.24], [0.12, 0.72, 0.68], -0.3, 0.05, 0.07), walk: K([-0.3, 0.95, 0.12], [0.2, 0.5, 0.85], -0.2, 0.1, 0.04), run: K([-0.36, 0.92, -0.05], [0.15, 0.25, 1], -0.2, 0.3, 0.06), block: K([-0.36, 1.15, 0.4], [0.96, 0.28, 0], 0.05, 0, 0.12) },
  reya: { idle: K([-0.34, 0.92, 0.22], [0.35, 0.3, 0.88], -0.45, 0.24, 0.17, 0), walk: K([-0.36, 0.86, 0.02], [-0.15, -0.25, -0.95], 0, 0.22, 0.12, 0), run: K([-0.38, 0.95, -0.42], [-0.12, 0.05, -1], 0, 0.55, 0.16, 0), block: K([-0.2, 1.24, 0.42], [0.9, 0.42, 0.05], 0.15, 0.08, 0.16) },
};
const AIM = K([-0.1, 1.32, 0.3], [0.02, 0, 1], -0.25, 0.04, 0.05), KICK = K([-0.12, 1.38, 0.14], [0.02, 0.28, 0.95], -0.4, -0.1, 0.05);
const LUNA_SHOT = [[0, AIM], [0.09, AIM], [0.13, KICK], [0.32, AIM], [0.4, AIM]], LUNA_FAN = [[0, AIM], [0.19, K([-0.1, 1.2, 0.3], [0.02, 0.02, 1], -0.3, 0.12, 0.2)], [0.25, KICK], [0.66, AIM]];
const THRUST = [[0, K([-0.34, 1.12, -0.1], [0.14, 0.02, 1], -0.75, 0, 0.12)], [0.12, K([-0.36, 1.12, -0.24], [0.14, 0.02, 1], -0.9, -0.02, 0.14)], [0.18, K([-0.1, 1.2, 0.55], [0.01, 0, 1], 0.35, 0.32, 0.2)], [0.26, K([-0.1, 1.2, 0.52], [0.01, 0, 1], 0.35, 0.3, 0.2)], [0.46, K([-0.22, 1.05, 0.25], [0.08, 0.2, 1], -0.2, 0.12, 0.1)]];
const DIVE_UP = K([-0.12, 1.75, -0.05], [0, 0.35, -0.94], -0.2, -0.25, 0.1), DIVE_DOWN = K([-0.05, 1.0, 0.5], [0, -0.55, 0.84], 0.1, 0.55, 0.36);
const THROW = K([-0.4, 0.95, -0.2], [-0.2, 0.1, -0.95], 0.75, 0.12, 0.12, 0);
// Ульты: позы по времени сцены (сама сцена — в cine.js)
// keys — корпус и клинок, left — левая рука, spin — плавные обороты [от, до, сколько]
const SHEATHE = K([0.13, 1.0, 0.26], [0.32, -0.2, -0.93], 0.35, 0.12, 0.06, 0);
const ULT_POSE = {
  // танец: клинок скользит перед глазами, два оборота с широкими дугами, медленный возврат в ножны
  yaomi: {
    keys: [[0, K([-0.12, 1.22, 0.4], [0.9, 0.42, 0.1], 0.2, 0.05, 0.06, 0)], [0.5, K([-0.28, 1.34, 0.38], [0.95, 0.3, 0], 0.05, 0.03, 0.04, 0)], [1.05, K([-0.4, 1.4, 0.34], [0.97, 0.22, -0.08], -0.12, 0.02, 0.03, 0)],
      [1.28, K([-0.5, 1.3, 0.1], [-0.6, 0.35, -0.7], -0.6, -0.04, 0.12, 0)], [1.5, K([-0.2, 1.02, 0.56], [0.2, -0.25, 0.95], 0.15, 0.2, 0.2, 0)], [1.7, K([0.3, 1.38, 0.4], [0.88, 0.42, 0.15], 0.55, 0.02, 0.06, 0)], [1.9, K([0.02, 1.8, 0.1], [0.1, 0.98, -0.2], 0.05, -0.16, -0.04, 0)], [2.1, K([-0.52, 1.3, 0.24], [-0.94, 0.05, 0.3], -0.6, 0.12, 0.14, 0)], [2.28, K([-0.3, 1.12, 0.6], [-0.1, -0.1, -0.99], -0.1, 0.08, 0.05, 0)],
      [2.45, K([0.03, 1.07, 0.74], [0.17, -0.13, -0.97], 0.1, 0.08, 0.04, 0)], [2.75, K([0.09, 1.04, 0.52], [0.25, -0.17, -0.95], 0.2, 0.1, 0.05, 0)], [3.0, SHEATHE], [3.5, K([0.14, 0.99, 0.24], [0.33, -0.2, -0.92], 0.36, 0.05, 0.03, 0)], [4, K([0.14, 0.99, 0.24], [0.33, -0.2, -0.92], 0.3, 0.02, 0.02, 0)]],
    left: [[0, [0.24, 1.02, 0.2]], [1.05, [0.34, 1.02, 0.12]], [1.4, [0.56, 1.3, -0.08]], [1.75, [0.3, 1.5, -0.3]], [2.05, [0.58, 1.38, 0.12]], [2.35, [0.2, 0.98, 0.18]], [4, [0.2, 0.98, 0.16]]], spin: [1.12, 2.34, 2],
  },
  // выстрел в небо: рука раскрывается к луне, арбалет поднимается широкой дугой, отдача гаснет
  luna: {
    keys: [[0, K([-0.24, 1.0, 0.34], [-0.1, 0.55, 0.83], 0.1, 0.06, 0.05, 0)], [0.6, K([-0.34, 1.14, 0.24], [-0.36, 0.9, 0.2], -0.05, 0, 0.03, 0)], [1.1, K([-0.44, 1.22, 0.18], [-0.6, 0.78, 0.15], -0.2, -0.02, 0.04, 0)], [1.55, K([-0.5, 1.5, 0.16], [-0.5, 0.86, 0.05], -0.32, -0.07, 0.01, 0)], [2.0, K([-0.32, 1.74, 0.12], [-0.12, 0.99, -0.08], -0.15, -0.15, -0.03, 0)], [2.27, K([-0.31, 1.77, 0.12], [-0.1, 0.99, -0.1], -0.12, -0.17, -0.04, 0)], [2.38, K([-0.35, 1.53, 0.02], [-0.2, 0.96, -0.3], -0.34, -0.24, 0.1, 0)], [2.85, K([-0.44, 1.5, 0.16], [-0.42, 0.9, 0.08], -0.28, -0.08, 0.02, 0)], [3.35, K([-0.5, 1.12, 0.2], [-0.62, 0.1, 0.7], -0.3, 0.04, 0.05, 0)], [4.3, K([-0.26, 1.0, 0.28], [0.3, 0.1, 0.9], -0.2, 0.04, 0.03, 0)]],
    left: [[0, [0.16, 1.2, 0.34]], [0.7, [0.14, 1.34, 0.32]], [1.25, [0.4, 1.4, 0.34]], [1.8, [0.52, 1.66, 0.18]], [2.27, [0.36, 1.78, 0.2]], [2.42, [0.44, 1.6, 0.04]], [3, [0.54, 1.24, 0.12]], [4.3, [0.36, 0.98, 0.14]]],
  },
  // взлёт с оборотом, копьё описывает круг над головой, замах всем телом и бросок
  aurora: {
    keys: [[0, K([-0.38, 1.04, 0.28], [-0.08, 0.98, 0.15], -0.05, 0.03, 0.03, 0)], [0.55, K([-0.4, 1.12, 0.24], [-0.16, 0.98, 0.06], -0.12, 0, 0.02, 0)], [0.98, K([-0.42, 1.0, 0.22], [-0.22, 0.96, 0.1], 0.1, 0.12, 0.015, 0)], [1.3, K([-0.42, 1.42, 0.16], [-0.5, 0.86, 0.1], -0.2, -0.08, 0, 0)], [1.65, K([-0.34, 1.74, 0.14], [-0.92, 0.38, 0.05], -0.1, -0.12, -0.02, 0)], [1.95, K([-0.24, 1.82, 0.1], [0.1, 0.55, -0.83], 0.05, -0.12, -0.02, 0)], [2.2, K([-0.34, 1.76, 0.04], [0.5, 0.86, 0.05], -0.3, -0.16, 0, 0)], [2.42, K([-0.42, 1.66, -0.2], [0.25, 0.75, -0.62], -0.75, -0.28, 0.02, 0)], [2.62, K([-0.02, 1.16, 0.56], [0.1, -0.6, 0.79], 0.45, 0.32, 0.08, 0)], [2.95, K([0.1, 1.0, 0.42], [0.25, -0.6, 0.75], 0.5, 0.2, 0.06, 0)], [3.35, K([-0.3, 1.0, 0.36], [-0.2, -0.35, 0.92], 0.1, 0.3, 0.03, 0)], [4.2, K([-0.32, 1.04, 0.26], [0.05, 0.5, 0.86], -0.2, 0.06, 0.06, 0)]],
    left: [[0, [0.12, 1.24, 0.34]], [0.9, [0.24, 1.08, 0.3]], [1.35, [0.56, 1.3, 0.1]], [1.8, [0.56, 1.56, 0.02]], [2.2, [0.42, 1.62, 0.26]], [2.42, [0.22, 1.5, 0.5]], [2.65, [0.5, 1.12, -0.14]], [3.1, [0.56, 1.3, -0.12]], [3.6, [0.44, 1.1, 0.14]], [4.2, [0.32, 0.98, 0.16]]], spin: [1.02, 2.2, 1],
  },
  // зов: клинок уходит вниз за спину, рука ведёт дракона, укус — широкий удар наотмашь
  reya: {
    keys: [[0, K([-0.16, 1.02, 0.4], [0.9, 0.36, 0.15], 0.1, 0.1, 0.08, 0)], [0.55, K([-0.28, 1.1, 0.38], [0.96, 0.24, 0.05], -0.05, 0.07, 0.06, 0)], [1.05, K([-0.42, 1.16, 0.3], [0.9, 0.4, -0.15], -0.2, 0.03, 0.05, 0)], [1.4, K([-0.55, 1.18, 0.02], [-0.6, 0.35, -0.7], -0.35, 0.04, 0.12, 0)], [1.85, K([-0.48, 0.95, -0.14], [-0.5, -0.45, -0.72], -0.15, 0.1, 0.18, 0)], [2.5, K([-0.46, 1.0, -0.14], [-0.6, -0.35, -0.72], 0.35, 0.06, 0.1, 0)], [2.95, K([-0.46, 1.42, -0.12], [-0.5, 0.55, -0.67], -0.55, -0.08, 0.08, 0)], [3.14, K([-0.44, 1.56, -0.12], [-0.4, 0.7, -0.6], -0.75, -0.12, 0.07, 0)], [3.3, K([0, 1.2, 0.6], [0.2, 0, 0.98], 0.1, 0.24, 0.18, 0)], [3.44, K([0.36, 0.95, 0.3], [0.92, -0.25, 0.3], 0.65, 0.26, 0.2, 0)], [3.75, K([0.36, 0.98, 0.16], [0.88, -0.2, -0.42], 0.68, 0.16, 0.14, 0)], [4.2, K([-0.1, 0.96, 0.36], [0.55, 0.2, 0.8], 0, 0.18, 0.14, 0)]],
    left: [[0, [0.2, 1.04, 0.3]], [0.9, [0.3, 1.0, 0.26]], [1.35, [0.42, 1.36, 0.3]], [1.8, [0.3, 1.72, 0.3]], [2.4, [0.46, 1.62, 0.22]], [2.9, [0.22, 1.66, 0.44]], [3.14, [0.24, 1.46, 0.5]], [3.4, [0.5, 1.1, -0.2]], [4.2, [0.34, 1.0, 0.05]]],
  },
};
const HERO_SWINGS = { yaomi: SWINGS, luna: [LUNA_SHOT, LUNA_SHOT, LUNA_FAN], aurora: [THRUST, SWINGS[1], SWINGS[2]], reya: [SWINGS[0], SWINGS[1], SWINGS[0], SWINGS[2]] };
/** Высота прыжка над землёй. */
export const airOf = (e) => {
  if (e.st === 'act') { const [a, b, h] = e.act === 'vault' ? [0.35, 0.85, 2.6] : e.act === 'thunder' ? [0.3, 1.25, 2.8] : [9, 10, 0]; return e.t > a && e.t < b ? Math.sin((e.t - a) / (b - a) * Math.PI) * h : 0; }
  if (e.st === 'ult' && e.kind === 'aurora') { const h = ULTS.aurora.hit, up = ease((e.t - 1) / 1.05), dn = ease((e.t - h + 0.62) / 0.6); return up * (1 - dn) * (5.2 + 0.12 * Math.sin(e.t * 2.6)); }
  return e.st === 'leap' && e.t > LEAP.wind && e.t < LEAP.land ? Math.sin((e.t - LEAP.wind) / (LEAP.land - LEAP.wind) * Math.PI) * 1.9 : 0;
};

const blend = (a, b, t) => ({ h: mix3(a.h, b.h, t), b: norm(mix3(a.b, b.b, t)), tw: lerp(a.tw, b.tw, t), ln: lerp(a.ln, b.ln, t), dy: lerp(a.dy, b.dy, t), l: lerp(a.l, b.l, t) });
const flat = (p) => (Array.isArray(p) ? p : [...p.h, ...p.b, p.tw, p.ln, p.dy, p.l]);
const pose = (a) => ({ h: [a[0], a[1], a[2]], b: norm([a[3], a[4], a[5]]), tw: a[6], ln: a[7], dy: a[8], l: a[9] });
/** Гладкая кривая через ключи: скорость непрерывна, но за крайние положения не заносит. flow — номер на выборе: движение не замирает на каждом ключе, а проходит его по дуге. */
const CURVES = new WeakMap();
function curve(keys, t, flow = false) {
  let C = CURVES.get(keys);
  if (!C) {
    const T = keys.map((k) => k[0]), P = keys.map((k) => flat(k[1])), n = T.length;
    const M = P.map((p, i) => p.map((_, c) => {
      if (!i || i === n - 1) return 0; const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i], d0 = (P[i][c] - P[i - 1][c]) / h0, d1 = (P[i + 1][c] - P[i][c]) / h1;
      if (flow) return Math.abs(d0) < 1e-6 || Math.abs(d1) < 1e-6 ? 0 : (d0 * h1 + d1 * h0) / (h0 + h1);
      return d0 * d1 <= 0 ? 0 : 3 * (h0 + h1) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
    }));
    CURVES.set(keys, C = { T, P, M });
  }
  const { T, P, M } = C, n = T.length; if (t <= T[0]) return P[0]; if (t >= T[n - 1]) return P[n - 1];
  let i = 0; while (T[i + 1] <= t) i++; const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * h, c = 3 * u2 - 2 * u3, d = (u3 - u2) * h;
  return P[i].map((v, k) => v * a + M[i][k] * b + P[i + 1][k] * c + M[i + 1][k] * d);
}
const track = (keys, t, flow) => pose(curve(keys, t, flow));
/** Пружина без перелёта (z = 1) или с лёгким перелётом (z < 1): у движения есть вес и инерция. */
function spring(S, goal, w, dt, z = 1) {
  if (!S.x) { S.x = [...goal]; S.v = goal.map(() => 0); return S.x; }
  if (!(dt > 0)) return S.x;
  const q = z < 1 ? w * Math.sqrt(1 - z * z) : 0, E = Math.exp(-w * z * dt), c = q ? Math.cos(q * dt) : 1, s = q ? Math.sin(q * dt) / q : dt;
  for (let i = 0; i < goal.length; i++) { const d = S.x[i] - goal[i], k = S.v[i] + w * z * d, n = E * (d * c + k * s); S.x[i] = goal[i] + n; S.v[i] = E * (k * c - q * q * d * s) - w * z * n; }
  return S.x;
}

// Лучник: левая рука держит лук, правая тянет тетиву. Боссы: замах над головой, сбоку, руки к небу
const BOW = K([-0.24, 1.02, 0.24], [0.1, 0.3, 0.95], -0.3, 0.02, 0.03, 0), CASTING = K([-0.34, 1.72, 0.16], [-0.2, 0.96, 0.1], 0, -0.14, -0.02, 0), RAM = K([-0.3, 1.0, -0.3], [-0.2, 0.2, -1], 0.2, 0.62, 0.2, 0);
const OVER = [[0, S0()], [0.5, K([-0.24, 1.72, -0.06], [-0.05, 0.6, -0.8], -0.3, -0.2, 0.02)], [0.76, K([-0.2, 1.78, -0.1], [0, 0.45, -0.9], -0.35, -0.26, 0)], [0.87, K([0, 0.95, 0.6], [0.02, -0.35, 0.94], 0.2, 0.5, 0.3)], [1.2, K([0, 0.92, 0.55], [0.05, -0.4, 0.92], 0.2, 0.44, 0.28)], [1.75, S0()]];
const SIDE = [[0, S0()], [0.42, K([-0.52, 1.24, -0.16], [-0.8, 0.2, -0.56], -0.95, 0.02, 0.12)], [0.56, K([-0.5, 1.22, -0.18], [-0.75, 0.2, -0.62], -1, 0.02, 0.14)], [0.64, K([0, 1.12, 0.62], [0.1, 0, 1], 0, 0.2, 0.18)], [0.74, K([0.46, 1.08, 0.26], [0.95, 0, 0.1], 0.85, 0.2, 0.16)], [1.35, S0()]];
// Нагината: два встречных взмаха, выпад с возвратом, древко вокруг себя, прыжок с опорой. Цепь: раскрутка над головой и бросок
const REAP = [[0, S0()], [0.4, K([-0.46, 1.2, -0.12], [-0.85, 0.15, -0.5], -0.95, 0.02, 0.12)], [0.55, K([-0.46, 1.18, -0.16], [-0.8, 0.12, -0.58], -1, 0.02, 0.14)], [0.65, K([0, 1.08, 0.52], [0.05, -0.05, 1], 0, 0.2, 0.18)], [0.75, K([0.36, 1.08, 0.24], [0.95, 0, 0.2], 0.8, 0.18, 0.16)], [1.08, K([0.38, 1.24, 0.08], [0.9, 0.2, -0.4], 0.95, 0.04, 0.12)], [1.2, K([0, 1.1, 0.54], [-0.05, 0.02, 1], 0, 0.2, 0.18)], [1.3, K([-0.42, 1.08, 0.24], [-0.95, -0.02, 0.25], -0.8, 0.2, 0.16)], [1.7, S0()]];
const STAB = [[0, K([-0.32, 1.12, -0.16], [0.1, 0.02, 1], -0.8, 0, 0.12)], [0.1, K([-0.34, 1.12, -0.24], [0.1, 0.02, 1], -0.95, -0.02, 0.14)], [0.16, K([-0.08, 1.18, 0.55], [0.01, 0, 1], 0.35, 0.32, 0.2)], [0.26, K([-0.08, 1.18, 0.52], [0.01, 0, 1], 0.35, 0.3, 0.2)], [0.4, K([-0.3, 1.12, -0.1], [0.1, 0.02, 1], -0.7, 0.04, 0.12)]];
const VAULT = [[0, S0()], [0.32, K([-0.1, 1.2, 0.5], [0.05, -0.8, 0.6], 0, 0.3, 0.3)], [0.55, DIVE_UP], [0.76, DIVE_UP], [0.86, DIVE_DOWN], [1.3, DIVE_DOWN], [1.7, S0()]], ICHI = [[0, K([-0.2, 1.4, 0.1], [-0.05, 0.9, -0.4], -0.1, -0.05, 0.02)], [0.12, K([-0.06, 1.84, -0.08], [0, 0.4, -0.92], -0.05, -0.22, -0.04)], [0.22, K([-0.05, 1.86, -0.1], [0, 0.35, -0.94], -0.05, -0.24, -0.04)], [0.3, K([0, 0.88, 0.62], [0, -0.3, 0.95], 0, 0.5, 0.32)], [0.56, K([0, 0.88, 0.56], [0, -0.28, 0.95], 0, 0.42, 0.28)]];
const HURL = K([-0.46, 1.0, -0.2], [-0.5, 0.5, -0.7], 0.75, 0.16, 0.14, 0), COIL = K([-0.42, 1.0, 0.14], [-0.5, 0.5, 0.6], -0.35, 0.02, 0.1, 0), LURK = K([-0.4, 0.9, 0.1], [-0.4, 0.1, -0.9], 0, 0.5, 0.4, 0);
function S0() { return K([-0.2, 1.0, 0.36], [0.1, 0.62, 0.78], -0.15, 0.08, 0.06); }
/** Поза босса в приёме: руки и клинок идут по тем же мгновениям, что и урон. */
function actPose(e, r) {
  const A = ACTS[e.act], t = e.t; r.k = 34;
  switch (A.pose) {
    case 'over': r.pose = track(OVER, t); r.blade = t > A.at - 0.08 && t < A.at + 0.12; break;
    case 'side': { const k = 0.6 / A.at; r.pose = track(SIDE, t * k); r.blade = t > A.at - 0.04 && t < A.at + 0.16; break; }
    case 'hits': case 'thrust': case 'ichi': {   // замах начинается, как только прошёл предыдущий удар
      const H = A.hits, n = H.findIndex((q) => t < q + 0.16), i = n < 0 ? H.length - 1 : n, at = H[i], keys = A.pose === 'thrust' ? STAB : A.pose === 'ichi' ? ICHI : SWINGS[i === H.length - 1 && i > 3 ? 2 : i % 2], hit = A.pose === 'thrust' ? 0.16 : A.pose === 'ichi' ? 0.28 : keys === SWINGS[2] ? 0.28 : 0.14;
      r.pose = n < 0 && t > at + 0.35 ? S0() : track(keys, Math.max(0, t - at + hit)); r.blade = t > at - 0.05 && t < at + 0.16; r.k = n < 0 && t > at + 0.35 ? 16 : 50; break;
    }
    case 'reap': r.pose = track(REAP, t); r.k = 46; r.blade = (t > 0.55 && t < 0.78) || (t > 1.1 && t < 1.33); r.long = 0.2; break;
    case 'whirl': { const q = clamp((t - 0.55) / 1.45, 0, 1); r.pose = q > 0 && q < 1 ? K([-0.36, 1.16, 0.3], [-0.9, 0.05, 0.42], 0, 0.1, 0.14) : t < 0.6 ? REAP[2][1] : S0(); r.k = 24; r.spin = -q * TAU * 5; r.blade = q > 0.02 && q < 0.98; r.long = 0.22; break; }
    case 'vault': r.pose = track(VAULT, t); r.k = 40; r.blade = t > 0.76 && t < 0.96; break;
    case 'chain': {
      const q = clamp((t - 0.62) / 0.12, 0, 1), pull = smooth((t - 0.95) / 0.2); r.pose = t < 0.62 ? COIL : t < 1.3 ? HURL : track(SWINGS[0], t - 1.5 + 0.14); r.k = t > 1.3 ? 50 : 26; r.blade = t > 1.45 && t < 1.66;
      r.left = t < 0.62 ? [0.3, 1.72, 0.1] : t < 1.36 ? [lerp(0.3, 0.12, q), lerp(1.72, 1.25, q), lerp(lerp(0.1, 0.6, q), 0, pull)] : null; break;
    }
    case 'wheel': r.pose = COIL; r.k = 18; r.left = t < A.dur - 0.5 ? [0.16, 1.86, 0.08] : null; break;
    case 'smoke': r.pose = t < 0.3 ? LURK : t < 0.8 ? K([-0.46, 1.4, -0.2], [-0.6, 0.6, -0.5], -0.8, 0, 0.14, 0) : track(SWINGS[1], t - 0.95 + 0.14); r.k = t < 0.8 ? 24 : 50; r.blade = t > 0.9 && t < 1.1; break;
    case 'thunder': r.pose = t < 0.3 ? LURK : t < 0.88 ? DIVE_UP : t < 1.25 ? DIVE_DOWN : S0(); r.k = 34; r.blade = t > 0.86 && t < 1.1; break;
    case 'charge': r.pose = RAM; r.k = 16; break;
    case 'iai': r.pose = t < 0.8 ? SHEATHED : DRAWN; r.k = t < 0.8 ? 20 : 44; r.blade = t > 0.78 && t < 1.1; r.long = 0.3; break;
    default: r.pose = t < A.dur - 0.35 ? CASTING : S0(); r.k = 14; r.left = t < A.dur - 0.35 ? [0.42, 1.66 + 0.05 * Math.sin(t * 9), 0.2] : null;
  }
}
/** Целевая поза по состоянию: поза, скорость перехода, доп. поворот, падение, светится ли след клинка. */
function target(e, speed) {
  const t = e.t, S = STANCE[e.kind] || STANCE.swordsman, r = { pose: S.idle, left: null, k: 14, spin: 0, fall: 0, blade: false };
  if (e.kind === 'archer') { r.pose = BOW; r.left = [0.2, 1.05, 0.34]; }
  if (LOOKS[e.kind].folk) { folkPose(e, LOOKS[e.kind], speed, r); return r; }
  switch (e.st) {
    case 'act': actPose(e, r); break;
    case 'draw': { const q = smooth(t / 0.55); r.pose = K([lerp(0, -0.24, q), 1.42, lerp(0.5, 0.06, q)], [0, 0, 1], -0.7 * q, 0, 0.05, 0); r.left = [0.08, 1.4, 0.62]; r.k = 22; break; }
    case 'slip': r.pose = K([-0.34, 0.95, 0], [-0.3, 0, -1], 0, 0.5, 0.36, 0); r.k = 26; break;
    case 'move': r.pose = blend(S.walk, S.run, clamp((speed - 3.6) / 2.4, 0, 1)); r.k = 11; break;
    case 'block': r.pose = S.block; r.k = 34; break;
    case 'attack': {
      const a = HEROES[e.kind].combo[e.combo], keys = HERO_SWINGS[e.kind][e.combo];
      r.pose = track(keys, t * keys[keys.length - 1][0] / a.dur); r.k = 60; r.blade = !a.shot && t > a.from - 0.02 && t < a.to + 0.05; break;
    }
    case 'blast': r.pose = t < BLAST.fire ? AIM : K([-0.14, 1.42, 0.05], [0, 0.55, 0.83], -0.4, -0.35, 0.1); r.k = 34; break;
    case 'leap': r.pose = t < LEAP.wind ? K([-0.3, 0.9, 0], [0, 0.3, 1], -0.3, 0.45, 0.34) : t < LEAP.land - 0.09 ? DIVE_UP : DIVE_DOWN; r.k = t > LEAP.land - 0.09 ? 48 : 26; r.blade = t > LEAP.land - 0.12 && t < LEAP.land + 0.08; break;
    case 'hook': r.pose = THROW; r.k = 34; r.left = e.done ? null : [0.18, 1.32, 0.6]; if (e.done) { r.pose = track(SWINGS[0], (t - e.done) * 1.6 + 0.12); r.blade = t < e.done + 0.1; } break;
    case 'iai': r.pose = t < IAI.wind ? SHEATHED : DRAWN; r.k = t < IAI.wind ? 24 : 30; r.blade = t > IAI.wind && t < IAI.wind + IAI.dash + 0.12; break;
    case 'ult': { const u = ULT_POSE[e.kind]; r.pose = track(u.keys, t); r.k = 26; r.left = curve(u.left, t); if (u.spin) r.spin = ease((t - u.spin[0]) / (u.spin[1] - u.spin[0])) * u.spin[2] * TAU; r.blade = e.kind === 'yaomi' && t > 1.2 && t < 2.26 || e.kind === 'reya' && t > 3.16 && t < 3.5; r.long = 0.3; break; }
    case 'dodge': r.pose = K([-0.34, 0.95, 0], [-0.3, 0, -1], 0, 0.5, 0.36, 0); r.k = 26; break;
    case 'hurt': r.pose = HURT; r.k = 26; break;
    case 'stagger': r.pose = STAGGER; r.k = 20; break;
    case 'wind': r.pose = RAISE; r.k = e.chain ? 18 : 9; break;
    case 'strike': r.pose = track(e.chain % 2 ? FOE_BACK : FOE_CUT, t); r.k = 60; r.blade = t < FOE.strike + 0.04; break;
    case 'rest': if (e.kind !== 'archer') r.pose = blend(FOE_CUT[3][1], S.idle, smooth(t / FOES[e.kind].rest)); break;
    case 'dead': r.pose = DOWN; r.k = 9; r.fall = smooth(t / 0.5); break;
    default:
  }
  return r;
}

// Жители истории: у каждого свои руки — кто метёт, кто кланяется рису, кто просто слушает
function folkPose(e, L, speed, r) {
  const t = e.t, bent = L.bent || 0, step = Math.min(1, speed) * Math.sin(t * 7) * 0.2; r.k = 9; r.pose = K([-0.29, 0.86, 0.1 + step], [0, -1, 0.15], 0, 0.03 + bent, 0.02 + bent * 0.2, 0); r.left = [0.29, 0.86, 0.1 - step];
  if (L.weapon === 'cane') { r.pose = K([-0.3, 0.92, 0.3], [0, -1, 0.02], 0, 0.06 + bent, 0.04, 0); r.left = [0.24, 0.84, 0.14 - step]; }
  if (e.job === 'sweep' && speed < 0.3 && !e.talking) { const q = Math.sin(t * 2.3); r.pose = K([-0.12, 1.12, 0.34], [q * 0.4, -0.9, 0.5], q * 0.35, 0.16 + bent, 0.05, 0); r.left = [0.06 + q * 0.06, 0.88, 0.46]; }
  else if (e.job === 'plant' && !e.talking) { const q = 0.5 + 0.5 * Math.sin(t * 1.6); r.pose = K([-0.14, 0.42 + q * 0.16, 0.56], [0, -1, 0.3], 0, 0.62 + q * 0.2, 0.16, 0); r.left = [0.18, 0.6, 0.44]; }
  else if (e.job === 'smith' && !e.talking) { const q = (t % 1.15) / 1.15, up = q < 0.6 ? smooth(q / 0.6) : 1 - smooth((q - 0.6) / 0.12); r.k = 22; r.pose = K([-0.24, 0.92 + up * 0.7, 0.5 - up * 0.45], [0, 0.35 + up * 0.5, 0.9 - up], 0.1 - up * 0.25, 0.3 - up * 0.3, 0.08, 0); r.left = [0.16, 0.9, 0.5]; }
  else if (e.job === 'sit') { r.pose = K([-0.24, 0.62, 0.3], [0, -1, 0.2], 0, 0.28, 0.46, 0); r.left = [0.24, 0.62, 0.3]; }
  else if (e.talking) { const q = Math.sin(t * 2.6), v = Math.sin(t * 1.7 + 1); r.pose = K([-0.24, 1.08 + q * 0.09, 0.34], [0, 0.4, 0.9], v * 0.1, 0.05 + bent, 0.02, 0); r.left = [0.26, 0.98 + v * 0.07, 0.26]; if (L.weapon === 'cane' || L.weapon === 'broom') { r.pose = K([-0.3, 0.95, 0.3], [0, -1, 0.02], v * 0.08, 0.06 + bent, 0.04, 0); } }
}

const skin = [0.86, 0.68, 0.56], tan = [0.74, 0.55, 0.42], black = [0.13, 0.11, 0.13], gray = [0.72, 0.72, 0.74];
const folk = (top, skirt, trim, hat, more) => ({ folk: true, top, skirt, trim, hat, skin, hair: black, weapon: 'none', blade: [0.8, 0.8, 0.85], trail: [1, 1, 1], ...more });
const LOOKS = {
  gen: folk([0.34, 0.32, 0.3], [0.26, 0.25, 0.26], [0.6, 0.55, 0.42], 'bald', { hair: gray, bent: 0.22, weapon: 'cane', slim: 0.92 }), old: folk([0.4, 0.38, 0.34], [0.32, 0.3, 0.28], [0.7, 0.66, 0.56], 'wrap', { bent: 0.26, weapon: 'broom', slim: 0.9 }),
  saburo: folk([0.18, 0.36, 0.5], [0.24, 0.26, 0.34], [0.86, 0.68, 0.3], 'knot', { wide: 1.2 }), man: folk([0.3, 0.4, 0.26], [0.24, 0.24, 0.22], [0.6, 0.5, 0.34], 'knot', { skin: tan }), shinji: folk([0.24, 0.2, 0.3], [0.2, 0.17, 0.24], [0.6, 0.2, 0.24], 'knot', { slim: 0.9 }),
  tetsu: folk([0.42, 0.3, 0.22], [0.22, 0.2, 0.22], [0.9, 0.88, 0.8], 'band', { wide: 1.3, bare: true, skin: tan, weapon: 'hammer', hair: gray }), goro: folk([0.5, 0.42, 0.26], [0.34, 0.3, 0.2], [0.62, 0.5, 0.3], 'straw', { skin: tan, weapon: 'hoe' }), roku: folk([0.24, 0.4, 0.42], [0.3, 0.3, 0.28], [0.6, 0.55, 0.4], 'wide', { skin: tan, hair: gray, bent: 0.14, weapon: 'oar' }),
  tsune: folk([0.62, 0.36, 0.2], [0.46, 0.26, 0.2], [0.92, 0.78, 0.4], 'bun', { robe: true, wide: 1.16, hair: gray }), kiku: folk([0.5, 0.36, 0.56], [0.4, 0.3, 0.48], [0.86, 0.82, 0.7], 'bun', { robe: true, bent: 0.2, hair: gray, slim: 0.9 }),
  rin: folk([0.62, 0.56, 0.42], [0.4, 0.36, 0.3], [0.25, 0.42, 0.85], 'scarf', { cloth: [0.2, 0.42, 0.95], slim: 0.94 }), haru: folk([0.86, 0.5, 0.56], [0.7, 0.36, 0.44], [0.95, 0.9, 0.8], 'bun', { robe: true, slim: 0.92 }), natsu: folk([0.34, 0.56, 0.72], [0.26, 0.42, 0.6], [0.95, 0.9, 0.7], 'scarf', { robe: true, slim: 0.94, cloth: [0.95, 0.95, 0.9] }),
  aki: folk([0.96, 0.56, 0.2], [0.84, 0.36, 0.16], [0.98, 0.95, 0.9], 'bun', { robe: true, slim: 0.9, hair: [0.55, 0.24, 0.12], fox: true }), fuyu: folk([0.78, 0.82, 0.9], [0.6, 0.64, 0.78], [0.36, 0.44, 0.7], 'long', { robe: true, slim: 0.9 }),
  mitsu: folk([0.95, 0.74, 0.25], [0.86, 0.5, 0.2], [0.9, 0.3, 0.26], 'tails', { robe: true, slim: 0.86, scale: 0.64 }), kid: folk([0.35, 0.62, 0.42], [0.26, 0.42, 0.34], [0.9, 0.85, 0.6], 'knot', { slim: 0.9, scale: 0.6 }), hoshi: folk([0.55, 0.66, 1], [0.4, 0.5, 0.86], [1, 0.96, 0.8], 'tails', { robe: true, slim: 0.86, scale: 0.68, hair: [0.78, 0.82, 0.98] }),
  kanji: folk([0.2, 0.28, 0.42], [0.2, 0.22, 0.3], [0.9, 0.86, 0.7], 'knot', { hair: gray, slim: 0.94 }), sen: folk([0.26, 0.5, 0.56], [0.2, 0.36, 0.42], [0.95, 0.6, 0.3], 'scarf', { cloth: [0.95, 0.55, 0.3], skin: tan }), isao: folk([0.14, 0.18, 0.32], [0.2, 0.2, 0.26], [0.95, 0.78, 0.36], 'band', { wide: 1.2, skin: tan, hair: gray }),
  bosun: folk([0.7, 0.66, 0.58], [0.22, 0.24, 0.36], [0.8, 0.2, 0.18], 'band', { wide: 1.3, skin: tan, bare: true }), cook: folk([0.92, 0.9, 0.84], [0.4, 0.38, 0.36], [0.9, 0.5, 0.24], 'band', { wide: 1.34 }), cabin: folk([0.3, 0.46, 0.7], [0.24, 0.26, 0.34], [0.9, 0.9, 0.86], 'knot', { scale: 0.68, slim: 0.9 }), kadzu: folk([0.42, 0.56, 0.5], [0.26, 0.3, 0.3], [0.9, 0.7, 0.3], 'knot', { skin: tan }),
  den: folk([0.56, 0.5, 0.42], [0.4, 0.34, 0.28], [0.8, 0.76, 0.66], 'wide', { weapon: 'cane', hair: gray, bent: 0.1 }), yuki: folk([0.86, 0.9, 1], [0.62, 0.7, 0.9], [0.95, 0.6, 0.5], 'long', { robe: true, slim: 0.9 }),
  una: folk([0.36, 0.4, 0.62], [0.3, 0.32, 0.5], [0.95, 0.92, 0.86], 'bun', { robe: true, bent: 0.2, weapon: 'cane', hair: [0.92, 0.92, 0.96] }), maren: folk([0.62, 0.24, 0.22], [0.5, 0.2, 0.2], [0.95, 0.9, 0.8], 'scarf', { robe: true, wide: 1.16, cloth: [0.9, 0.86, 0.8] }), eila: folk([0.3, 0.5, 0.56], [0.24, 0.4, 0.48], [0.95, 0.92, 0.8], 'tails', { robe: true, slim: 0.92, hair: [0.86, 0.7, 0.4] }),
  ole: folk([0.8, 0.36, 0.24], [0.3, 0.3, 0.4], [0.95, 0.95, 0.95], 'knot', { scale: 0.62, slim: 0.94, hair: [0.86, 0.72, 0.42] }), torvin: folk([0.42, 0.44, 0.5], [0.3, 0.32, 0.38], [0.8, 0.3, 0.26], 'bald', { wide: 1.2, hair: [0.9, 0.9, 0.94] }), siver: folk([0.5, 0.52, 0.66], [0.4, 0.42, 0.56], [0.75, 0.62, 0.4], 'long', { hair: [0.72, 0.66, 0.86] }), siver2: folk([0.44, 0.36, 0.66], [0.34, 0.3, 0.5], [0.95, 0.9, 0.7], 'long', { hair: [0.72, 0.66, 0.86] }),
  prom: folk([0.14, 0.13, 0.16], [0.12, 0.11, 0.14], [0.5, 0.48, 0.52], 'band', { slim: 0.88, hair: black }), zen: folk([0.72, 0.4, 0.2], [0.5, 0.26, 0.22], [0.95, 0.84, 0.5], 'bald', { hair: gray, wide: 1.08 }),
  seiji: folk([0.2, 0.2, 0.32], [0.16, 0.15, 0.24], [0.85, 0.66, 0.3], 'kabuto', { wide: 1.14, pads: true, hair: gray }), yasu: folk([0.24, 0.2, 0.3], [0.2, 0.17, 0.24], [0.6, 0.2, 0.24], 'straw', { slim: 0.94, skin: tan }), mon: folk([0.5, 0.62, 0.72], [0.36, 0.46, 0.58], [0.96, 0.96, 0.98], 'scarf', { robe: true, wide: 1.1, cloth: [0.95, 0.95, 1] }),
  riku: folk([0.86, 0.5, 0.24], [0.36, 0.3, 0.3], [0.95, 0.9, 0.7], 'knot', { scale: 0.64, slim: 0.9 }), tami: folk([0.92, 0.62, 0.42], [0.66, 0.36, 0.3], [0.98, 0.94, 0.86], 'bun', { robe: true, wide: 1.12 }), heizo: folk([0.3, 0.3, 0.34], [0.22, 0.22, 0.26], [0.95, 0.66, 0.26], 'band', { hair: gray, skin: tan, slim: 0.94 }),
  gem: folk([0.36, 0.44, 0.4], [0.28, 0.32, 0.3], [0.86, 0.86, 0.78], 'bald', { robe: true, bent: 0.14, slim: 0.9, hair: gray }), bunta: folk([0.28, 0.26, 0.4], [0.22, 0.2, 0.3], [0.9, 0.88, 0.82], 'knot', { slim: 0.88 }), mats: folk([0.76, 0.76, 0.84], [0.56, 0.56, 0.7], [0.62, 0.26, 0.34], 'bun', { robe: true, bent: 0.12, hair: gray }),
  shizu: folk([1, 0.62, 0.7], [0.9, 0.42, 0.52], [1, 0.92, 0.7], 'tails', { robe: true, slim: 0.86, scale: 0.62 }),
  luna: { hero: true, trail: [0.6, 0.7, 1.2] }, aurora: { hero: true, trail: [0.95, 0.45, 1.2], from: 0.9, len: 1.75 },
  reya: { hero: true, trail: [0.15, 0.9, 1.3], from: 0.15, len: 0.95 }, yaomi: { hero: true, trail: [1.25, 0.3, 0.45] },
  swordsman: { top: [0.2, 0.27, 0.5], trim: [0.55, 0.5, 0.42], skirt: [0.3, 0.29, 0.36], skin: [0.76, 0.58, 0.46], blade: [0.9, 0.8, 0.72], trail: [1.1, 0.35, 0.2], hat: 'straw', len: 1.12 },
  archer: { top: [0.2, 0.42, 0.24], trim: [0.6, 0.5, 0.3], skirt: [0.22, 0.27, 0.2], skin: [0.76, 0.58, 0.46], blade: [0.9, 0.8, 0.72], trail: [0.6, 1, 0.4], hat: 'wide', weapon: 'bow' },
  assassin: { top: [0.17, 0.14, 0.24], trim: [0.62, 0.1, 0.2], skirt: [0.13, 0.12, 0.18], skin: [0.7, 0.54, 0.44], blade: [0.75, 0.95, 0.8], trail: [0.4, 1.1, 0.6], hat: 'hood', weapon: 'twin', len: 0.62, slim: 0.88 },
  ronin: { top: [0.42, 0.13, 0.12], trim: [0.75, 0.62, 0.35], skirt: [0.2, 0.17, 0.2], skin: [0.74, 0.55, 0.43], blade: [0.95, 0.88, 0.8], trail: [1.2, 0.5, 0.2], hat: 'kabuto', len: 1.5, wide: 1.16, pads: true },
  tomoe: { top: [0.93, 0.7, 0.3], trim: [0.75, 0.16, 0.14], skirt: [0.62, 0.13, 0.13], skin: [0.95, 0.78, 0.68], blade: [0.95, 0.95, 0.9], trail: [1.4, 0.9, 0.3], hat: 'tail', hair: [0.2, 0.15, 0.2], weapon: 'pole', len: 1.9, slim: 0.84, pads: true, robe: true },
  ito: { top: [0.3, 0.26, 0.44], trim: [1, 0.32, 0.55], skirt: [0.2, 0.17, 0.32], skin: [0.96, 0.8, 0.74], blade: [0.95, 0.9, 1], trail: [1.4, 0.4, 0.8], hat: 'bells', hair: [0.5, 0.12, 0.26], weapon: 'kusari', len: 0.6, slim: 0.8, robe: true },
  oni: { top: [0.78, 0.13, 0.1], trim: [0.86, 0.68, 0.28], skirt: [0.5, 0.36, 0.16], skin: [0.85, 0.17, 0.12], blade: [0.42, 0.34, 0.32], trail: [1.4, 0.4, 0.15], hat: 'oni', weapon: 'club', len: 1.3, wide: 1.34, bare: true },
  kitsune: { top: [0.93, 0.9, 0.95], trim: [0.9, 0.3, 0.2], skirt: [0.88, 0.24, 0.2], skin: [0.95, 0.8, 0.72], blade: [0.6, 0.95, 1], trail: [0.4, 0.9, 1.4], hat: 'fox', weapon: 'fan', len: 0.62, slim: 0.9 },
  shogun: { top: [0.14, 0.12, 0.2], trim: [0.85, 0.64, 0.22], skirt: [0.2, 0.1, 0.16], skin: [0.62, 0.56, 0.62], blade: [0.75, 0.6, 1], trail: [0.75, 0.35, 1.5], hat: 'crown', len: 1.45, wide: 1.2, pads: true, cape: [0.5, 0.05, 0.12] },
};

const M4 = new Float32Array(16);
/** Тело от точки a до точки b: ось y — вдоль, w и d — толщина. */
function bone(batch, R, shape, a, b, w, d, c, em = 0, n = null) {
  const v = sub(b, a), len = Math.hypot(v[0], v[1], v[2]) || 0.001, y = mul(v, 1 / len);
  const x = norm(cross(y, n || (Math.abs(y[2]) > 0.95 ? [0, -1, 0] : [0, 0, 1]))), z = cross(x, y), m = mul(add(a, b), 0.5);
  M4.set([x[0] * w, x[1] * w, x[2] * w, 0, v[0], v[1], v[2], 0, z[0] * d, z[1] * d, z[2] * d, 0, m[0], m[1], m[2], 1]);
  batch.push(shape, mat4Mul(R, M4), c, em);
}
function ball(batch, R, p, sx, sy, sz, c, em = 0) {
  M4.set([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, p[0], p[1], p[2], 1]);
  batch.push('sph', mat4Mul(R, M4), c, em);
}
/** Сустав между a и целью t: сгиб в сторону pole. Возвращает [сустав, достижимый конец]. */
function joint(a, t, l1, l2, pole) {
  let v = sub(t, a), d = Math.hypot(v[0], v[1], v[2]) || 0.001; const u = mul(v, 1 / d);
  d = clamp(d, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.005);
  const s = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - s * s));
  const p = norm(sub(pole, mul(u, dot(pole, u))));
  return [add(add(a, mul(u, s)), mul(p, h)), add(a, mul(u, d))];
}

/** Система координат части тела: начало o, ось y вдоль y, ось z — насколько можно ближе к hint. */
function frame(R, o, y, hint, k = 1) {
  y = norm(y); let z = sub(hint, mul(y, dot(hint, y))); z = Math.hypot(...z) < 0.02 ? norm(cross([1, 0, 0], y)) : norm(z); const x = cross(y, z);
  return mat4Mul(R, new Float32Array([x[0] * k, x[1] * k, x[2] * k, 0, y[0] * k, y[1] * k, y[2] * k, 0, z[0] * k, z[1] * k, z[2] * k, 0, o[0], o[1], o[2], 1]));
}
const RIM = { yaomi: [1, 0.45, 0.5, 0.4], luna: [0.65, 0.78, 1, 0.45], aurora: [0.85, 0.6, 1, 0.42], reya: [0.3, 0.85, 1, 0.45] };

/** Рисует бойца. vis — память отрисовки (плавность поз, шаг, след клинка). */
export function drawFighter(batch, e, vis, x, z, f, dt, time, cast, close = false) {
  const L = LOOKS[e.kind], speed = Math.hypot(e.vx, e.vz), T = target(e, speed);
  const show = e.show ? SHOW[e.kind] : null; let body = null;
  if (show) {   // героиню только что выбрали — номер играется с начала, потом повторяется; первая и последняя позы совпадают
    if (!(time - vis.seen < 0.25)) { vis.sp = null; vis.trail = []; vis.showT = 0; vis.spin = undefined; } vis.seen = time;
    if (vis.showT > LOOP) vis.showT -= LOOP; vis.was = vis.showT; vis.showT += dt; const s = vis.showT;
    // движение начинают таз и ноги, за ними идёт корпус, последними — кисти
    T.pose = track(show.keys, s, true); T.left = curve(show.left, s, true); T.k = 26; body = curve(show.body, s + 0.09, true); T.spin = body[2]; T.blade = show.glow.some(([a, b]) => s > a && s < b); T.long = 0.2;
    const lead = track(show.keys, s + 0.06, true); T.pose.tw = lead.tw; T.pose.ln = lead.ln;
  }
  const frozen = e.stop > 0 ? 0 : dt;
  // корпус ведёт, кисть догоняет, клинок — последним; в ударах запаздывание почти незаметно
  const G = flat(T.pose), w = T.k * 2, slack = clamp(1 - (T.k - 20) / 30, 0, 1), sp = vis.sp ||= { h: {}, b: {}, c: {}, l: {}, w: {}, tw: {}, wind: {} };
  if (e.show) { const q = time * 0.9 + e.id; G[0] += 0.012 * Math.sin(q); G[1] += 0.014 * Math.sin(q * 1.3 + 1); G[6] += 0.05 * Math.sin(q * 0.6); }
  const ph = spring(sp.h, G.slice(0, 3), w, frozen), pb = spring(sp.b, G.slice(3, 6), w * lerp(1, 0.72, slack), frozen, lerp(1, 0.82, slack)), pc = spring(sp.c, G.slice(6), w * lerp(1, 0.85, slack), frozen);
  vis.pose = pose([...ph, ...pb, ...pc]); vis.lag = spring(sp.tw, [vis.pose.tw], 9, frozen)[0];
  vis.fall = T.fall;
  const moving = clamp(speed / 1.2, 0, 1) * (['iai', 'dead', 'hurt', 'leap', 'hook', 'blast', 'ult'].includes(e.st) ? 0 : 1);
  vis.move = lerp(vis.move || 0, moving, 1 - Math.exp(-12 * dt));
  vis.phase = (vis.phase || 0) + frozen * (3.2 + speed * 1.55);
  vis.sp.spinV = frozen && vis.spin !== undefined ? clamp(angDiff(vis.spin || 0, T.spin) / frozen, -14, 14) : 0; vis.spin = T.spin;
  const p = vis.pose, idle = 1 - vis.move, breath = Math.sin(time * 2.2 + e.id) * 0.015;
  const sink = e.st === 'dead' && !L.hero ? Math.max(0, e.t - 1.5) * 0.7 : 0;
  const rise = e.st === 'spawn' ? (1 - smooth(e.t / 0.5)) * -1.9 : 0;
  const R = root(x, 0.2 * vis.fall - sink + rise + airOf(e) + (show ? dropOf(show, vis.showT) : 0), z, f + vis.spin, -vis.fall * 1.45);

  // ноги шагают по направлению движения относительно взгляда
  const da = angDiff(f, Math.atan2(e.vx, e.vz)), sx = Math.sin(da), sz = Math.cos(da);
  const stride = Math.min(0.46, 0.14 + speed * 0.055) * vis.move, bob = (0.5 + 0.5 * Math.cos(vis.phase * 2)) * 0.05 * vis.move, sway = (Math.cos(vis.phase) * 0.028 * vis.move + Math.sin(time * 0.95 + e.id) * 0.016 * (1 - vis.move)) * (L.hero ? 1 : 0.5);
  const hips = [sway, (e.show ? 0.965 : 0.94) - p.dy + bob + breath * 0.4, 0], fly = smooth(airOf(e) / 0.7);
  const foot = (side) => {
    const ph = vis.phase + (side > 0 ? Math.PI : 0), s = Math.sin(ph) * stride, lift = smooth(Math.max(0, Math.cos(ph))) * (0.1 + speed * 0.02) * vis.move;
    const deep = (1 + p.dy * 1.6) * (lerp(e.kind === 'aurora' ? 0.6 : 1, 0.35, fly));
    return [side * (0.13 + 0.03 * idle * deep) + sx * s, (L.hero ? 0.032 : 0.07) + lift, (side < 0 ? 0.2 : -0.24) * idle * deep + sz * s];
  };
  if (L.hero) { drawHero(cast, e, vis, { R, L, T, p, hips, foot, breath, stride, speed, time, close, x, z, f, frozen, fly, sway, pose: show, body }); return; }
  const F = FOES[e.kind] || {}, size = (F.scale || L.scale || 1) * (e.elite ? 1.22 : 1); if (size !== 1) for (let i = 0; i < 12; i++) R[i] *= size;
  if (e.hid) { vis.trail = []; vis.hand ||= [0, 1, 0]; return; }   // растворилась в дыму
  const fat = L.wide || L.slim || 1, gold = [1, 0.78, 0.3];
  for (const side of [-1, 1]) {
    const a = add(hips, [side * 0.1 * fat, 0, 0]), [knee, end] = joint(a, foot(side), 0.46, 0.46, [side * 0.15, 0, 1]);
    bone(batch, R, 'tap', knee, add(a, [0, 0.06, 0]), 0.34 * fat, 0.36 * fat, L.skirt);
    bone(batch, R, 'tap', add(end, [0, 0.02, 0]), add(knee, [0, 0.05, 0]), 0.36 * fat, 0.38 * fat, L.bare ? L.skin : L.skirt);
    bone(batch, R, 'box', add(end, [0, -0.02, -0.08]), add(end, [0, -0.02, 0.15]), 0.12 * fat, 0.1, L.trim);
  }

  // корпус
  const chest = add(hips, [0, 0.5 * Math.cos(p.ln) + breath, 0.5 * Math.sin(p.ln)]), ct = Math.cos(p.tw), st = Math.sin(p.tw);
  const turn = (v) => [v[0] * ct + v[2] * st, v[1], -v[0] * st + v[2] * ct];
  bone(batch, R, 'tap', chest, sub(hips, [0, 0.04, 0]), 0.46 * fat, 0.32 * fat, L.bare ? L.skin : L.top); bone(batch, R, 'cyl', add(hips, [0, 0.02, 0]), add(hips, [0, 0.16, 0.02]), 0.36 * fat, 0.3 * fat, L.trim);
  if (L.robe) for (let i = 0; i < 6; i++) {   // полы кимоно расходятся на шаге и в развороте
    const q = i * TAU / 6 + 0.5, w = 0.2 + 0.05 * Math.sin(time * 3 + i) + Math.min(0.16, speed * 0.025) + (Math.abs(vis.sp.spinV) > 5 ? 0.3 : 0), s = Math.sin(q), c = Math.cos(q);
    bone(batch, R, 'tap', add(hips, [s * (0.1 + w), -0.56 + w * 0.3, c * (0.08 + w) - Math.min(0.2, speed * 0.03)]), add(hips, [s * 0.12, 0.06, c * 0.1]), 0.3, 0.12, i % 2 ? L.skirt : mix3(L.skirt, L.top, 0.35), 0.05, [s, 0, c]);
  }
  if (L.pads) for (const side of [-1, 1]) bone(batch, R, 'tap', add(chest, turn([side * 0.36 * fat, -0.2, 0])), add(chest, turn([side * 0.2 * fat, 0.07, 0])), 0.32, 0.36, L.top, 0.05);
  if (L.pads) bone(batch, R, 'box', add(chest, turn([0, -0.26, 0.15 * fat])), add(chest, turn([0, 0, 0.16 * fat])), 0.3, 0.06, L.trim, 0.1);
  if (L.cape) { const w = 0.5 + Math.min(0.5, speed * 0.08); for (const s of [-0.16, 0, 0.16]) bone(batch, R, 'box', add(chest, turn([s * 1.3, 0.02, -0.17])), add(hips, turn([s * 2 + 0.05 * Math.sin(time * 3 + s * 9), -0.62, -0.2 - w * 0.6 + 0.06 * Math.sin(time * 4 + s * 7)])), 0.24, 0.04, L.cape, 0.12); }
  const head = add(chest, [0, 0.24, 0.05 + p.ln * 0.1]), H = (x, y, z) => add(head, turn([x, y, z]));
  bone(batch, R, 'cyl', chest, head, 0.12 * fat, 0.12 * fat, L.skin);
  ball(batch, R, head, 0.27, 0.31, 0.28, L.hat === 'hood' ? L.top : L.skin, 0.12);
  headgear(batch, R, L, H, e, time, gold);

  // руки: правая держит меч, левая — на рукояти или в противоход
  const hand = p.h, blade = p.b, grip = add(hand, mul(blade, L.weapon === 'pole' || e.act === 'spear' ? -0.5 : -0.17));
  const loose = add(chest, turn([0.3, -0.42, 0.06 - Math.sin(vis.phase) * stride * 0.9])); let left = loose;
  for (const side of [-1, 1]) {
    const a = add(chest, turn([side * 0.22 * fat, -0.06, 0])), goal = side < 0 ? hand : leftHand(vis, T, mix3(loose, grip, ['twin', 'fan', 'kusari'].includes(L.weapon) || (e.kind === 'shogun' && e.rage && e.act !== 'spear') ? 0 : p.l), frozen);
    const [elbow, end] = joint(a, goal, 0.3, 0.3, [side * 0.8, -0.6, -0.3]);
    bone(batch, R, 'cyl', a, elbow, 0.15 * fat, 0.15 * fat, L.bare ? L.skin : L.top); bone(batch, R, 'tap', end, elbow, 0.21 * (L.bare ? 0.8 : fat), 0.19 * (L.bare ? 0.8 : fat), L.bare ? L.skin : L.top);
    ball(batch, R, end, 0.11 * fat, 0.11 * fat, 0.11 * fat, L.skin, 0.1);
    if (side < 0) vis.hand = end; else { left = end; vis.left = apply(R, end); }
  }
  if (L.folk) { tool(L.weapon, vis.hand, left, blade); vis.trail = []; return; }
  const o = vis.hand, on = (t) => add(o, mul(blade, t)), warn = e.st === 'wind' || e.st === 'draw' || (e.st === 'act' && (ACTS[e.act].hits ? ACTS[e.act].hits.some((q) => e.t > q - 0.32 && e.t < q) : e.t < ACTS[e.act].at)), flash = warn && (e.t > 0.2 || F.boss) ? 0.5 + 0.5 * Math.sin(e.t * 40) : 0;
  const steel = flash ? [1, 0.5, 0.3] : e.psn > 0 ? [0.4, 1, 0.5] : L.blade, glow = 0.7 + flash * 0.3, brass = [0.85, 0.65, 0.25], len = L.len || 1.12;
  if (L.weapon === 'bow') {   // лук в левой руке, стрела на тетиве, пока целится
    const c = left, up = 0.62, tip = (s) => add(c, [0, s * up, -0.16]), mid = e.st === 'draw' ? o : add(c, [0, 0, -0.16]);
    for (const s of [-1, 1]) { bone(batch, R, 'cyl', c, add(c, [0, s * up * 0.55, 0.05]), 0.05, 0.05, [0.62, 0.34, 0.16], 0.2); bone(batch, R, 'cyl', add(c, [0, s * up * 0.55, 0.05]), tip(s), 0.045, 0.045, [0.62, 0.34, 0.16], 0.2); bone(batch, R, 'cyl', tip(s), mid, 0.018, 0.018, [0.95, 0.95, 0.85], 0.7); }
    if (e.st === 'draw') bone(batch, R, 'cyl', mid, add(c, [0, 0, 0.25]), 0.035, 0.035, steel, glow);
    vis.trail = []; return;
  }
  if (L.weapon === 'club') {   // канабо с шипами
    bone(batch, R, 'cyl', on(-0.3), on(0.3), 0.07, 0.07, L.trim); bone(batch, R, 'tap', on(len), on(0.25), 0.3, 0.3, steel, flash * 0.6);
    for (let i = 0; i < 9; i++) { const c = on(0.5 + (i % 3) * 0.3), q = i * 2.09; ball(batch, R, add(c, [Math.cos(q) * 0.13, Math.sin(q) * 0.1, Math.sin(q) * 0.13]), 0.09, 0.09, 0.09, gold, 0.25); }
  } else if (L.weapon === 'pole') pole(on, 1.05, len, L.trim);
  else if (L.weapon === 'kusari') {   // серп в правой руке, цепь с гирей — от левой
    const side = norm(cross(blade, [0, 1, 0.01])), up = norm(cross(side, blade)); bone(batch, R, 'cyl', on(-0.16), on(0.42), 0.06, 0.06, L.trim); let q = on(0.42);
    for (let i = 1; i <= 5; i++) { const f = i * 0.36, n = add(on(0.42 + Math.sin(f) * 0.14), mul(up, -(1 - Math.cos(f)) * 0.42)); bone(batch, R, 'box', q, n, 0.13 - i * 0.017, 0.05, steel, glow); q = n; }
    vis.chain = apply(R, left);
  } else if (L.weapon === 'fan') {   // веер, вокруг — огни
    const sx = norm(cross(blade, [0, 0, 1])); for (let i = -3; i <= 3; i++) bone(batch, R, 'box', o, add(o, add(mul(blade, len * Math.cos(i * 0.2)), mul(sx, len * Math.sin(i * 0.2)))), 0.1, 0.02, i % 2 ? [1, 0.95, 0.9] : [0.95, 0.3, 0.2], 0.4);
    for (let i = 0; i < 3 + (e.rage ? 3 : 0); i++) { const q = time * 1.8 + i * TAU / (3 + (e.rage ? 3 : 0)); ball(batch, R, [Math.sin(q) * 0.95, 1.25 + 0.18 * Math.sin(time * 3 + i), Math.cos(q) * 0.95], 0.17, 0.24, 0.17, [0.4, 0.85, 1], 1); }
  } else if (e.act === 'spear' && e.st === 'act') pole(on, 0.9, 2.5, [0.3, 0.2, 0.3]);
  else {
    if (e.kind === 'shogun' && e.rage) { const d = norm([0.35, 0.9, -0.3]), q = (t) => add(left, mul(d, t)); pole(q, 0.9, 1.35, [0.3, 0.2, 0.3], true); }   // вторая фаза: в левой руке копьё
    for (const [g, dir] of L.weapon === 'twin' ? [[o, blade], [left, norm([-blade[0], blade[1], blade[2]])]] : [[o, blade]]) {
      const q = (t) => add(g, mul(dir, t)); bone(batch, R, 'cyl', q(-0.22), q(0.08), 0.055, 0.055, L.trim); bone(batch, R, 'cyl', q(0.08), q(0.12), 0.17, 0.17, brass);
      bone(batch, R, 'box', q(0.12), q(len), 0.055 * (len > 1.3 ? 1.3 : 1), 0.055, steel, glow);
    }
  }
  const tip = e.act === 'spear' && e.st === 'act' ? 2.5 : len;
  leaveTrail(vis, T, frozen, time, L, apply(R, on(L.weapon === 'pole' || tip > 2 ? tip - 0.7 : 0.3)), apply(R, on(tip + 0.08)));
  /** Что в руках у жителя. */
  function tool(kind, h, l, d) {
    const q = (t) => add(h, mul(d, t)), wood = [0.6, 0.46, 0.28];
    if (kind === 'cane') bone(batch, R, 'cyl', q(-0.12), q(0.9), 0.05, 0.05, wood); else if (kind === 'hammer') { bone(batch, R, 'cyl', q(-0.1), q(0.5), 0.05, 0.05, wood); bone(batch, R, 'box', add(q(0.5), [-0.02, -0.14, 0]), add(q(0.5), [0.02, 0.14, 0]), 0.16, 0.16, [0.5, 0.52, 0.6], 0.2); }
    else if (kind === 'broom') { const v = e.job === 'sweep' && !e.talking ? norm(sub(l, h)) : d, p = (t) => add(h, mul(v, t)); bone(batch, R, 'cyl', p(-0.4), p(0.9), 0.045, 0.045, wood); bone(batch, R, 'tap', p(1.24), p(0.82), 0.4, 0.2, [0.62, 0.5, 0.28]); }
    else if (kind === 'hoe' || kind === 'oar') { const v = [0, 1, 0.04], p = (t) => add(h, mul(v, t)); bone(batch, R, 'cyl', p(-0.84), p(0.95), 0.05, 0.05, wood); bone(batch, R, 'box', p(0.92), add(p(kind === 'oar' ? 1.4 : 0.94), kind === 'oar' ? [0, 0, 0] : [0, -0.06, 0.32]), 0.2, 0.05, kind === 'oar' ? wood : [0.6, 0.62, 0.68], 0.15); }
  }
  /** Древко с клинком: at — точка вдоль древка, back — сколько его за рукой, end — где остриё. */
  function pole(at, back, end, wood, calm) {
    bone(batch, R, 'cyl', at(-back), at(end - 0.6), 0.06, 0.06, wood, 0.15); bone(batch, R, 'cyl', at(end - 0.66), at(end - 0.56), 0.15, 0.15, brass, 0.3); bone(batch, R, 'cone', at(end - 0.7), at(end - 0.95), 0.16, 0.16, [1, 0.25, 0.2], 0.4);
    bone(batch, R, 'box', at(end - 0.58), at(end - 0.2), 0.12, 0.05, calm ? L.blade : steel, glow); bone(batch, R, 'cone', at(end - 0.22), at(end), 0.12, 0.05, calm ? L.blade : steel, glow);
  }
}
/** Шляпы, рога, шлемы и маски: по ним врагов различают издалека. */
function headgear(batch, R, L, H, e, time, gold) {
  const straw = e.elite ? [0.95, 0.3, 0.2] : [0.72, 0.58, 0.32], eyes = (c) => { for (const s of [-1, 1]) ball(batch, R, H(s * 0.06, 0.02, 0.125), 0.05, 0.035, 0.04, c, 1); };
  if (L.folk && L.hat !== 'wrap') { for (const s of [-1, 1]) ball(batch, R, H(s * 0.055, 0.02, 0.13), 0.042, 0.055, 0.03, [0.06, 0.04, 0.06]); if (L.robe) for (const s of [-1, 1]) ball(batch, R, H(s * 0.09, -0.045, 0.11), 0.06, 0.04, 0.04, [1, 0.5, 0.5], 0.3); }
  const cap = (k = 0) => { ball(batch, R, H(0, 0.05, -0.03), 0.31, 0.31 + k, 0.31, L.hair, 0.06); ball(batch, R, H(0, -0.015, 0.045), 0.23, 0.25, 0.21, L.skin, 0.12); };
  switch (L.hat) {
    case 'bald': for (const s of [-1, 1]) ball(batch, R, H(s * 0.12, -0.01, -0.04), 0.1, 0.18, 0.2, L.hair, 0.1); bone(batch, R, 'cone', H(0, -0.12, 0.1), H(0, -0.36, 0.12), 0.18, 0.1, L.hair, 0.1); break;
    case 'knot': ball(batch, R, H(0, 0.04, -0.05), 0.29, 0.27, 0.27, L.hair, 0.05); bone(batch, R, 'cyl', H(0, 0.17, -0.12), H(0, 0.2, 0.03), 0.08, 0.07, L.hair, 0.05); break;
    case 'band': cap(); bone(batch, R, 'cyl', H(0, 0.05, 0), H(0, 0.1, 0), 0.32, 0.32, L.trim, 0.3); bone(batch, R, 'cone', H(0, -0.1, 0.1), H(0, -0.26, 0.12), 0.24, 0.14, L.hair, 0.05); break;
    case 'bun': cap(); ball(batch, R, H(0, 0.22, -0.09), 0.17, 0.16, 0.17, L.hair, 0.06); bone(batch, R, 'cyl', H(-0.14, 0.24, -0.09), H(0.14, 0.2, -0.09), 0.03, 0.03, L.trim, 0.6); if (L.fox) for (const s of [-1, 1]) bone(batch, R, 'cone', H(s * 0.08, 0.13, 0), H(s * 0.12, 0.2, 0), 0.06, 0.05, L.hair, 0.1); break;
    case 'long': cap(); bone(batch, R, 'tap', H(0, -0.5, -0.17), H(0, 0.12, -0.08), 0.3, 0.14, L.hair, 0.05); break;
    case 'tails': cap(); for (const s of [-1, 1]) { ball(batch, R, H(s * 0.17, 0.1, -0.02), 0.07, 0.07, 0.07, L.trim, 0.5); const w = 0.03 * Math.sin(time * 3 + s); bone(batch, R, 'tap', H(s * 0.26, -0.2 + w, -0.05), H(s * 0.18, 0.08, -0.03), 0.09, 0.09, L.hair, 0.08); } break;
    case 'scarf': cap(); bone(batch, R, 'sph', H(0, 0.02, -0.05), H(0, 0.23, -0.03), 0.35, 0.33, L.cloth, 0.12); bone(batch, R, 'cone', H(0, 0.03, -0.14), H(0, -0.14, -0.24), 0.16, 0.06, L.cloth, 0.1); break;
    case 'wrap': ball(batch, R, H(0, 0.01, 0), 0.31, 0.34, 0.31, [0.85, 0.82, 0.74], 0.12); for (const y of [-0.08, 0.1]) bone(batch, R, 'cyl', H(0, y, 0.005), H(0.01, y + 0.035, 0.005), 0.33, 0.33, [0.7, 0.66, 0.58], 0.05); bone(batch, R, 'box', H(-0.09, 0.025, 0.15), H(0.09, 0.025, 0.15), 0.05, 0.03, [0.1, 0.07, 0.08]); bone(batch, R, 'cone', H(0, 0.12, 0), H(0, 0.28, -0.01), 0.7, 0.7, [0.6, 0.5, 0.3]); break;
    case 'wide': bone(batch, R, 'cone', H(0, 0.09, 0), H(0, 0.2, -0.01), 0.92, 0.92, e.elite ? straw : [0.4, 0.5, 0.26]); break;
    case 'hood': ball(batch, R, H(0, 0.03, -0.02), 0.32, 0.36, 0.33, L.top); bone(batch, R, 'box', H(-0.12, 0, 0.12), H(0.12, 0, 0.12), 0.06, 0.05, L.skin, 0.2); eyes([1, 0.3, 0.25]);
      for (const s of [0, 1]) bone(batch, R, 'box', H(0.02, 0.04, -0.14), H(0.08 + s * 0.08, -0.08 - s * 0.1, -0.5 - 0.08 * Math.sin(time * 5 + s)), 0.07, 0.02, L.trim, 0.2); break;
    case 'kabuto': bone(batch, R, 'tap', H(0, 0.02, -0.01), H(0, 0.24, -0.01), 0.42, 0.42, [0.22, 0.19, 0.22]); bone(batch, R, 'tap', H(0, -0.1, -0.05), H(0, 0.1, -0.03), 0.5, 0.44, [0.3, 0.12, 0.12]); for (const s of [-1, 1]) bone(batch, R, 'cone', H(s * 0.06, 0.16, 0.14), H(s * 0.3, 0.42, 0.12), 0.07, 0.04, e.elite ? [1, 0.35, 0.2] : gold, 0.35); break;
    case 'tail': {   // высокий хвост, белая повязка, пластины по бокам
      ball(batch, R, H(0, 0.05, -0.025), 0.32, 0.31, 0.32, L.hair, 0.08); ball(batch, R, H(0, -0.02, 0.055), 0.22, 0.24, 0.21, L.skin, 0.2); bone(batch, R, 'box', H(-0.14, 0.075, 0.12), H(0.14, 0.075, 0.12), 0.05, 0.05, [1, 0.97, 0.92], 0.6); ball(batch, R, H(0, 0.08, 0.15), 0.07, 0.07, 0.03, [1, 0.25, 0.2], 0.9);
      const sway = Math.sin(time * 2.1 + e.id) * 0.05; let a = H(0, 0.17, -0.12); for (let i = 1; i <= 5; i++) { const b = H(sway * i, 0.24 - i * 0.17 + (i === 1 ? 0.05 : 0), -0.18 - i * 0.055 - Math.min(0.3, Math.hypot(e.vx, e.vz) * 0.03) * i * 0.4); bone(batch, R, 'tap', b, a, 0.2 - i * 0.012, 0.15 - i * 0.012, L.hair, 0.1); a = b; }
      for (const s of [-1, 1]) { bone(batch, R, 'box', H(s * 0.15, -0.2, 0.05), H(s * 0.145, 0.06, 0.05), 0.07, 0.06, L.hair, 0.08); bone(batch, R, 'box', H(s * 0.05, 0.17, -0.15), H(s * 0.3, 0.02 + sway, -0.3), 0.06, 0.02, [1, 0.97, 0.92], 0.5); } eyes(e.rage ? [1, 0.4, 0.2] : [1, 0.75, 0.25]); break;
    }
    case 'bells': {   // два хвоста с бубенцами, маска на пол-лица, длинный шарф
      ball(batch, R, H(0, 0.05, -0.025), 0.32, 0.31, 0.32, L.hair, 0.12); ball(batch, R, H(0, -0.01, 0.05), 0.22, 0.24, 0.21, L.skin, 0.2); bone(batch, R, 'box', H(-0.11, -0.085, 0.105), H(0.11, -0.085, 0.105), 0.11, 0.09, L.top, 0.1); bone(batch, R, 'box', H(-0.12, 0.1, 0.11), H(0.12, 0.1, 0.11), 0.08, 0.05, L.hair, 0.12);
      for (const s of [-1, 1]) { ball(batch, R, H(s * 0.17, 0.13, -0.03), 0.1, 0.1, 0.1, gold, 0.8); let a = H(s * 0.18, 0.13, -0.05); for (let i = 1; i <= 4; i++) { const b = H(s * (0.18 + i * 0.045), 0.16 - i * 0.17, -0.06 - i * 0.03 - Math.min(0.35, Math.hypot(e.vx, e.vz) * 0.035) * i * 0.4 + 0.03 * Math.sin(time * 3 + i + s)); bone(batch, R, 'tap', b, a, 0.15 - i * 0.015, 0.13 - i * 0.012, L.hair, 0.14); a = b; }
        bone(batch, R, 'box', H(s * 0.06, -0.16, -0.1), H(s * 0.12, -0.3 + 0.07 * Math.sin(time * 4 + s), -0.75 - 0.06 * Math.sin(time * 5 + s)), 0.11, 0.025, L.trim, 0.4); }
      bone(batch, R, 'cyl', H(0, -0.22, 0), H(0, -0.13, 0), 0.26, 0.26, L.trim, 0.35); eyes(e.rage ? [1, 0.25, 0.5] : [1, 0.6, 0.85]); break;
    }
    case 'oni': bone(batch, R, 'sph', H(0, 0.02, -0.16), H(0, 0.24, -0.04), 0.42, 0.4, [0.12, 0.08, 0.08]); for (const s of [-1, 1]) { bone(batch, R, 'cone', H(s * 0.08, 0.12, 0.07), H(s * 0.17, 0.4, 0.1), 0.1, 0.1, [0.95, 0.88, 0.7], 0.2); bone(batch, R, 'cone', H(s * 0.06, -0.1, 0.13), H(s * 0.07, 0, 0.17), 0.04, 0.04, [1, 0.95, 0.8], 0.4); } eyes([1, 0.9, 0.3]); break;
    case 'fox': bone(batch, R, 'tap', H(0, -0.5, -0.2), H(0, 0.15, -0.05), 0.42, 0.2, [0.97, 0.93, 0.9]); ball(batch, R, H(0, 0.05, -0.02), 0.31, 0.31, 0.31, [0.97, 0.93, 0.9]); ball(batch, R, H(0, -0.01, 0.05), 0.22, 0.25, 0.22, L.skin, 0.15);
      for (const s of [-1, 1]) { bone(batch, R, 'cone', H(s * 0.09, 0.12, 0), H(s * 0.14, 0.36, 0), 0.13, 0.08, [0.97, 0.93, 0.9]); bone(batch, R, 'cone', H(s * 0.095, 0.14, 0.02), H(s * 0.14, 0.3, 0.02), 0.07, 0.06, [1, 0.45, 0.4], 0.2); } eyes([0.3, 0.9, 1]);
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.42 + 0.1 * Math.sin(time * 2 + i), b = [Math.sin(a) * 0.55, 0.95, -0.35], c = [Math.sin(a) * 1.05, 1.35 + 0.35 * Math.cos(a) + 0.06 * Math.sin(time * 2.6 + i), -0.62]; bone(batch, R, 'tap', b, [Math.sin(a) * 0.05, 0.9, -0.1], 0.3, 0.3, [0.95, 0.9, 0.88], 0.1); bone(batch, R, 'cone', b, c, 0.32, 0.32, [1, 0.62, 0.4], 0.25); } break;
    case 'crown': bone(batch, R, 'tap', H(0, 0.02, -0.01), H(0, 0.24, -0.01), 0.42, 0.42, [0.12, 0.1, 0.16]); bone(batch, R, 'tap', H(0, -0.12, -0.05), H(0, 0.1, -0.03), 0.54, 0.46, [0.16, 0.12, 0.2]); ball(batch, R, H(0, -0.03, 0.06), 0.24, 0.24, 0.2, [0.08, 0.07, 0.1]); eyes([0.8, 0.4, 1]);
      for (const s of [-1, 1]) { bone(batch, R, 'tap', H(s * 0.05, 0.14, 0.15), H(s * 0.24, 0.3, 0.13), 0.09, 0.03, gold, 0.5); bone(batch, R, 'cone', H(s * 0.24, 0.3, 0.13), H(s * 0.2, 0.58, 0.1), 0.08, 0.03, gold, 0.5); } ball(batch, R, H(0, 0.2, 0.16), 0.12, 0.12, 0.04, [1, 0.3, 0.2], 0.9); break;
    default: bone(batch, R, 'cone', H(0, 0.05, 0), H(0, 0.27, -0.01), 0.74, 0.74, straw);
  }
}

/** Левая рука: переход между «держит рукоять» и своим движением — весом, а не скачком. */
function leftHand(vis, T, rest, dt) {
  if (T.left) spring(vis.sp.l, T.left, 34, dt); const k = clamp(spring(vis.sp.w, [T.left ? 1 : 0], 15, dt)[0], 0, 1); if (!T.left && k < 0.01) vis.sp.l.x = null;
  return vis.sp.l.x ? mix3(rest, vis.sp.l.x, k) : rest;
}

/** Светящийся след клинка между точками a и b. */
function leaveTrail(vis, T, frozen, time, L, a, b) {
  vis.trail ||= []; if (T.blade && frozen) vis.trail.push({ a, b, t: time });
  while (vis.trail.length && time - vis.trail[0].t > (T.long || 0.13)) vis.trail.shift();
  vis.trailColor = L.trail;
}

/** Поворачивает v так же, как кратчайший поворот переводит a в b (оба единичные). */
const turnTo = (v, a, b) => { const c = 1 + dot(a, b); if (c < 0.02) return v; const q = add(a, b); return add(sub(v, mul(q, dot(q, v) / c)), mul(b, 2 * dot(a, v))); };
/** Оси части тела: y вдоль, z — как можно ближе к hint. */
const axes = (o, y, hint) => { y = norm(y); let z = sub(hint, mul(y, dot(hint, y))); z = Math.hypot(...z) < 0.02 ? norm(cross([1, 0, 0], y)) : norm(z); return { o, x: cross(y, z), y, z }; };
const at = (F, v) => add(F.o, add(add(mul(F.x, v[0]), mul(F.y, v[1])), mul(F.z, v[2])));
/** Матрица части; up — на сколько её начало сдвинуто вдоль собственной оси: так соседняя кость ведёт чужие вершины. */
const matOf = (R, F, up = 0, long = 1) => { const o = add(F.o, mul(F.y, up)); return mat4Mul(R, new Float32Array([...F.x, 0, ...mul(F.y, long), 0, ...F.z, 0, ...o, 1])); };
/** Та же часть, повёрнутая вокруг точки o кратчайшим путём так, чтобы смотреть вдоль y: рукав и чулок не перекручиваются. */
const bent = (F, y, o) => ({ o, x: turnTo(F.x, F.y, y), y, z: turnTo(F.z, F.y, y) });

/** Стопа в номере: [x, z, разворот, пятка] и шаги [от, до, x, z, разворот, пятка, высота]. Место — на полу, а не относительно тела: корпус поворачивается над стоящей ногой. */
function footAt(list, t) {
  let [x, z, yaw, heel] = list[0], lift = 0, point = 0;
  for (let i = 1; i < list.length; i++) {
    const [a, b, X, Z, Y, H, h] = list[i]; if (t <= a) break;
    const u = (t - a) / (b - a), q = ease(u), far = Math.hypot(X - x, Z - z), up = h ?? (far > 0.03 ? 0.03 + far * 0.2 : 0);
    if (u < 1.25) { lift = u < 1 ? up * Math.sin(Math.PI * smooth(u)) ** 1.2 : 0; point = (up ? 0.75 : Math.abs(Y - yaw) > 0.4 ? 0.5 : 0) * smooth(u / 0.3) * (1 - smooth((u - 0.7) / 0.55)); }
    x = lerp(x, X, q); z = lerp(z, Z, q); yaw = lerp(yaw, Y, q); heel = lerp(heel, H, q);
  }
  return { x, z, yaw, heel: Math.max(heel, point), lift };
}

/** Героиня из гладких сеток: у каждой части своя скульптура, а в суставах части плавно переходят одна в другую. */
function drawHero(cast, e, vis, { R, L, T, p, hips, foot, breath, stride, speed, time, close, x, z, f, frozen, fly, sway, pose: S0, body }) {
  if (S0 && S0.hide && vis.showT > S0.hide[0] && vis.showT < S0.hide[1]) { vis.trail = []; return; }   // в дыму
  const M = cast.get(e.kind, close), s0 = vis.showT, sp = vis.sp, gaze = S0 ? curve(S0.look, s0 + 0.1, true) : [0, 0, 0], B = body || [0, 0, 0, Math.cos(vis.phase) * 0.05 * vis.move, -Math.cos(vis.phase) * 0.06 * vis.move];
  const ct = Math.cos(p.tw), st = Math.sin(p.tw), turn = (v) => [v[0] * ct + v[2] * st, v[1], -v[0] * st + v[2] * ct], cs = Math.cos(vis.spin), sn = Math.sin(vis.spin), local = (X, Z) => [X * cs - Z * sn, X * sn + Z * cs];   // с пола — в оси тела
  // таз переносится на опорную ногу, грудь наклоняется навстречу
  const slow = S0 ? Math.sin(time * 0.8 + e.id) : 0, off = S0 ? local(B[0] + slow * 0.01, B[1]) : [0, 0]; hips = [hips[0] + off[0], hips[1], hips[2] + off[1]];
  const hand = [p.h[0] + off[0], p.h[1], p.h[2] + off[1]], roll = B[3] + slow * 0.012, side = B[4] - slow * 0.02 - sway * 1.2, mid = turn([0, 0, 1]);
  const feet = [-1, 1].map((k) => {
    if (S0) { const q = footAt(S0.feet[k < 0 ? 0 : 1], s0 + 0.05), l = local(q.x, q.z); return { p: [l[0], 0.032 + q.lift, l[1]], yaw: q.yaw - vis.spin, heel: q.heel }; }
    const q = foot(k), ph = vis.phase + (k > 0 ? Math.PI : 0); return { p: q, yaw: k * 0.12, heel: vis.move * clamp(0.1 - Math.sin(ph) * 0.45 + Math.max(0, Math.cos(ph)) * 0.35, 0, 0.9) + fly * 0.8 };
  });
  const H = axes(hips, [Math.sin(roll), Math.cos(roll), Math.sin(p.ln) * 0.35], [mid[0] * 0.4, 0, 1]);
  // до опорной ноги нужно дотянуться: таз оседает, а вторая нога встаёт на носок
  if (S0) { const need = feet.map((q, i) => { const a = at(H, [i ? 0.075 : -0.075, -0.02, 0]); return a[1] - q.p[1] - Math.sqrt(Math.max(0.2, 0.908 ** 2 - (a[0] - q.p[0]) ** 2 - (a[2] - q.p[2]) ** 2)); }), d = Math.max(0, Math.min(...need)); sp.low = lerp(sp.low ?? d, d, 1 - Math.exp(-14 * frozen)); hips = H.o = add(H.o, [0, -Math.max(sp.low, d * 0.6), 0]); }
  const ln = p.ln, spine = norm([Math.sin(side), Math.cos(ln), Math.sin(ln)]), waist = add(H.o, mul(H.y, 0.17)), C = axes(add(waist, mul(norm(add(H.y, mul(spine, 1.4))), 0.33 + breath)), spine, mid), chest = C.o;
  const nod = Math.sin(time * 0.7 + e.id * 2) * 0.03 * (1 - vis.move), look = S0 ? 0.02 + gaze[2] : ln * 0.35, nape = at(C, [0, 0.185, 0.026]);
  const N = axes(nape, norm([spine[0] * 0.45 + gaze[0] + nod * 0.6, 1, look]), [Math.sin(vis.lag) * 0.35 + nod + gaze[1], 0, 1]); N.o = add(nape, mul(N.y, 0.13)); const head = N.o;
  // ветер: волосы и полы отстают от движения, на ульте взлетают, при обороте — разлетаются
  const whirl = sp.spinV || 0, drag = (key, l, k) => { if (!S0) return [0, 0, 0]; const q = [l[0] * cs + l[2] * sn, l[1], l[2] * cs - l[0] * sn], o = sp[key] || q, v = frozen ? mul(sub(q, o), -k / frozen) : [0, 0, 0], [vx, vz] = local(v[0], v[2]); sp[key] = q; return [vx, v[1], vz].map((n) => clamp(n, -0.4, 0.4)); };   // скорость считается на полу, а не в крутящихся осях тела
  const lift = e.st === 'ult' ? 0.42 + 0.07 * Math.sin(time * 3.4) + 0.03 * Math.sin(time * 5.3 + 1) : 0, back = Math.min(0.62, speed * 0.085), turnRate = clamp((vis.lag - p.tw) * 0.5 - (S0 ? 0 : whirl * 0.035), -0.45, 0.45), wind = [Math.sin(time * 1.6 + e.id) * 0.035 + Math.sin(time * 2.7) * 0.012 + Math.sin(vis.phase) * 0.04 * vis.move + turnRate, back * 0.3 + lift, -back - lift * 0.35];
  vis.wind = [...spring(sp.wind, add(wind, drag('dh', H.o, 0.32)), S0 ? 6.5 : 9, frozen, S0 ? 0.34 : 0.5)];   // перелетают и успокаиваются
  const hair = [...spring(sp.hair ||= {}, add(wind, add(drag('dn', at(N, [0, 0, 0.1]), 0.3), [0, Math.abs(whirl) * 0.02, 0])), S0 ? 5.5 : 9, frozen, S0 ? 0.3 : 0.5)], flare = S0 ? [...spring(sp.flare ||= {}, [Math.min(0.5, Math.abs(whirl) * 0.07), clamp(-whirl * 0.09, -0.65, 0.65)], 7, frozen, 0.4)] : null;
  const blink = e.st === 'dead' || (time * 0.31 + e.id * 0.37) % 1 < 0.035, stare = ['ult', 'iai', 'attack', 'blast', 'leap', 'hook'].includes(e.st);
  const put = (name, F, { long = 1, ...more } = {}) => {
    if (!M || !M[name]) return; const m = matOf(R, F, 0, long), W = name === 'head' ? hair : vis.wind, dir = (v) => dot(v, W);   // ветер из осей тела — в оси части
    cast.figs.push({ mesh: M[name], m, sway: [dir(F.x), dir(F.y), dir(F.z)], face: name === 'head' ? cast.face(e.kind) : null, cloth: M.atlas, frame: stare ? 2 : blink ? 1 : 0, rim: RIM[e.kind], line: close ? 0.00085 : 0, key: close ? 1 : 1.08, ...more });
  };
  const legs = [];
  for (const k of [-1, 1]) {
    // в длинном кимоно ноги в полёте вытянуты: согнутые колени проткнули бы юбку
    const S = k < 0 ? 'R' : 'L', F = feet[k < 0 ? 0 : 1], a = at(H, [k * 0.075, -0.02, 0]), long = e.kind === 'aurora' ? (e.st === 'ult' ? 1 : fly) : 0;
    let q = mix3(F.p, add(a, turn([k * -0.01, -Math.min(0.905, a[1] + airOf(e) - 0.03), -0.05])), long), heel = F.heel * (1 - long); const fwd = [Math.sin(F.yaw), 0, Math.cos(F.yaw)], ball = add(q, mul(fwd, 0.105));
    const rise = (h) => add(ball, [-fwd[0] * 0.105 * Math.cos(h), 0.105 * Math.sin(h) * 1.15, -fwd[2] * 0.105 * Math.cos(h)]); q = rise(heel);
    for (let i = 0; i < 9 && S0 && Math.hypot(...sub(q, a)) > 0.912; i++) q = rise(heel += 0.12);   // не достаёт — поднимается на носок
    const [knee, end] = joint(a, q, 0.46, 0.46, [Math.sin(F.yaw * 0.6) + k * 0.1, 0, Math.cos(F.yaw * 0.6)]), up = norm(sub(knee, a)), dn = norm(sub(end, knee));
    const TH = axes(a, up, [0, 0, -1]), SH = bent(TH, dn, knee), toe = [fwd[0] * Math.cos(heel), -Math.sin(heel), fwd[2] * Math.cos(heel)], sole = [-fwd[0] * Math.sin(heel), -Math.cos(heel), -fwd[2] * Math.sin(heel)], FT = axes(end, sole, mul(toe, -1)); SH.z = turnTo(TH.z, up, dn);
    put('thigh' + S, TH, { b: matOf(R, bent(TH, dn, knee), -0.46), join: [-99, -98, 0.34, 0.58] });
    put('shin' + S, SH, { a: matOf(R, bent(SH, up, knee)), b: matOf(R, FT, -0.46), join: [-0.12, 0.12, 0.38, 0.46] });
    const d = sub(knee, a), g = sub(end, a), low = e.kind === 'aurora' ? 0.92 : 0, inH = (v) => { const q = [dot(v, H.x), 0, dot(v, H.z)], n = Math.hypot(...q); return n > 0.3 ? mul(q, 0.3 / n) : q; }, kn = inH(d), ft = inH(g); legs.push([...mul(kn, 0.9), ...(low ? mul(ft, low) : mul(kn, 1.05))]);
  }
  put('hips', H, { b: matOf(R, C, -0.5), join: [-99, -98, 0.04, 0.38], legs: new Float32Array([...legs[0], ...legs[1]]), flare });
  put('torso', C, { a: matOf(R, H, 0.5), b: matOf(R, N, -0.315), join: [-0.46, -0.12, 0.09, 0.27] }); put('head', N, { flare: flare && [0, flare[1] * 0.8] });
  const blade = p.b, grip = add(hand, mul(blade, e.kind === 'luna' ? 0.3 : e.kind === 'aurora' ? 0.36 : -0.17)), loose = add(chest, turn([0.27, -0.44, 0.06 - Math.sin(vis.phase) * stride * 0.9])), swing = S0 && S0.elbow ? curve(S0.elbow, s0 + 0.03, true) : [0, 0];
  if (T.left) T.left = [T.left[0] + off[0], T.left[1], T.left[2] + off[1]];
  for (const k of [-1, 1]) {
    const S = k < 0 ? 'R' : 'L', goal = k < 0 ? hand : leftHand(vis, T, mix3(loose, grip, p.l), frozen), base = at(C, [k * 0.158, -0.012, 0]), high = clamp((goal[1] - base[1]) / 0.5, -0.4, 1), reach = clamp(dot(sub(goal, base), C.z) / 0.5, -0.5, 1);
    // плечо идёт за рукой, локоть запаздывает и описывает дугу
    const a = add(base, add(mul(C.y, 0.05 * Math.max(0, high) - 0.012), add(mul(C.z, 0.035 * reach), mul(C.x, -k * 0.02 * Math.max(0, high))))), e0 = swing[k < 0 ? 0 : 1], way0 = [k * (0.8 + 0.3 * e0), -0.6 + 0.45 * Math.max(0, high) + 1.3 * e0, -0.3 + 0.25 * Math.max(0, high)];
    const pole = S0 ? spring(sp['p' + S] ||= {}, way0, 11, frozen, 0.65) : way0, [elbow, end] = joint(a, goal, 0.3, 0.3, pole), up = norm(sub(elbow, a)), dn = norm(sub(end, elbow));
    const A = axes(a, up, [0, -0.2, -1]), F = axes(elbow, dn, [0, -1, -0.35]);
    // кисть: правая обхватывает рукоять, левая тянется за движением
    let hy, hz = F.z;
    if (k < 0) { const c = dot(blade, F.z), g = c < 0 ? mul(blade, -1) : blade; hz = norm(mix3(F.z, g, 0.75)); hy = norm(add(dn, mul(hz, -dot(dn, hz) * 0.85))); }
    else { const o = sp.lh || end, v = frozen ? mul(sub(end, o), 1 / frozen) : [0, 0, 0]; sp.lh = end; hy = norm(add(dn, add(mul(v, -0.3), [0, S0 && T.left ? -0.18 : 0, 0]))); hz = turnTo(F.z, dn, hy); }
    const w = spring(sp['w' + S] ||= {}, [...hy, ...hz], 18, frozen, 0.75), W = axes(end, w.slice(0, 3), w.slice(3));
    put('arm' + S, A, { b: matOf(R, bent(A, dn, elbow), -0.3), join: [-99, -98, 0.2, 0.4] });
    put('fore' + S, F, { a: matOf(R, bent(F, up, elbow)), b: matOf(R, W, -0.3), join: [-0.08, 0.08, 0.27, 0.32], wrist: true });
    if (k < 0) vis.hand = end; else vis.left = apply(R, end);
  }
  const gone = e.kind === 'aurora' && e.st === 'ult' && e.t > 2.6 && e.t < ULTS.aurora.hit;   // копьё брошено в небо
  let hint = e.kind === 'luna' ? [0, -1, S0 ? 1 : 0.05] : [0, -1, 0.6], way = blade, from = vis.hand;
  if (S0) { const s = vis.showT; for (const [a, b, n, k] of S0.twirl) if (s > a && s < b) { const q = ease((s - a) / (b - a)) * n * TAU; way = spinV(way, k, q); hint = spinV(hint, k, q); } from = add(from, [0, tossOf(S0, s), 0]); }
  if (M && M.saya) {   // ножны у пояса: клинок уходит в устье и укорачивается ровно настолько, насколько вошёл
    const mouth = at(H, [0.17, 0, 0.06]), rest = norm(sub(at(H, [0.11, -0.32, -0.94]), H.o)), w = S0 ? inSaya(s0, S0) : e.st === 'ult' ? smooth((e.t - 2.22) / 0.14) : e.st === 'iai' && e.t < IAI.wind ? 1 : 0;
    const stow = S0 ? Math.max(1 - smooth((s0 - S0.grab) / 0.18), smooth((s0 - S0.click - 0.12) / 0.2)) : 0, gap = sub(mouth, from), d = Math.hypot(...gap);
    let dir = rest; if (w > 0) { way = norm(mix3(way, norm(gap), w)); dir = norm(mix3(rest, way, w)); }
    let k = lerp(1, clamp((d - 0.11) / 1.05, 0.02, 1), w); if (stow > 0) { way = norm(mix3(way, rest, stow)); dir = norm(mix3(dir, rest, stow)); from = mix3(from, sub(mouth, mul(rest, 0.115)), stow); k = lerp(k, 0.02, stow); }   // рука отпустила рукоять — меч висит сам
    put('saya', axes(mouth, dir, [0, -1, 0.6])); put('blade', axes(add(from, mul(way, 0.11 * (1 - k))), way, hint), { long: k }); vis.mouth = apply(R, sub(mouth, mul(dir, 0.1)));
  }
  if (!gone) put('weapon', axes(from, way, hint));
  const on = (t) => apply(R, add(from, mul(way, t)));
  vis.head = apply(R, head); vis.tip = on(L.len || 1.2);
  leaveTrail(vis, T, frozen, time, L, on(L.from ?? 0.3), vis.tip);
}

/** Дракон вдоль пути path(k): k = 0 — голова, 1 — кончик хвоста. */
export function drawDragon(cast, path, step, headSize, size, n, open, face = null, extra = {}) {
  const X = cast.extra; if (!X.head) return;
  const h = path(0), dir = norm(sub(face || h, face ? h : path(step))), rim = [0.2, 0.8, 1, 0.8];
  const place = (o, z, k, up = [0, 1, 0]) => { z = norm(z); const x = norm(cross(up, z)), y = cross(z, x); return new Float32Array([x[0] * k, x[1] * k, x[2] * k, 0, y[0] * k, y[1] * k, y[2] * k, 0, z[0] * k, z[1] * k, z[2] * k, 0, ...o, 1]); };
  const H = place(h, dir, headSize), tilt = (a) => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]);
  cast.figs.push({ mesh: X.head, m: mat4Mul(H, tilt(-open * 0.45)), rim, sway: [0, 0, -0.3], ...extra }, { mesh: X.jaw, m: mat4Mul(H, tilt(open)), rim, ...extra });
  let prev = h; for (let i = 1; i <= n; i++) { const q = path(i / n), k = i / n, w = size * (k < 0.12 ? 0.75 + k * 2 : 1) * (1 - k ** 3 * 0.92); const d = sub(prev, q), l = Math.hypot(...d) || 0.01, m = place(mul(add(prev, q), 0.5), d, w); for (let j = 8; j < 11; j++) m[j] *= l / w; cast.figs.push({ mesh: X.body, m, rim, ...extra }); prev = q; }
}
