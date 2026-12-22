// Фигуры людей из простых тел. Руки и ноги тянутся к целям (обратная кинематика),
// поэтому удары — это ключевые положения кисти и клинка, а переходы между ними плавные.
import { add, sub, mul, cross, norm, dot, mix3, lerp, smooth, clamp, mat4Mul, root, apply, angDiff, TAU } from './math.js';
import { IAI, ULTS, FOE, BLAST, LEAP, HOOK } from './sim.js';
import { HEROES } from './heroes.js';

// Местные оси: +z — вперёд, +y — вверх, правая рука — на −x.
// h — правая кисть, b — направление клинка, tw — поворот корпуса, ln — наклон, dy — присед, l — левая рука на рукояти
const K = (h, b, tw = 0, ln = 0, dy = 0, l = 1) => ({ h, b, tw, ln, dy, l });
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
// Стойки на экране выбора, как на портретах: [поза, левая рука]
const SHOW = {
  yaomi: [K([-0.56, 1.62, 0.16], [-0.16, -0.98, 0.14], -0.12, 0, 0.02, 0), [0.3, 1.04, 0.24]],
  luna: [K([-0.4, 1.08, 0.3], [-0.55, -0.42, 0.7], -0.25, 0, 0.02, 0), null],
  aurora: [K([-0.46, 1.0, 0.24], [-0.27, 0.95, 0.12], -0.15, 0, 0.02, 0), [0.36, 1.08, 0.18]],
  reya: [K([-0.42, 0.98, 0.18], [-0.42, -0.78, 0.45], -0.3, 0.02, 0.04, 0), [0.27, 1.02, 0.24]],
};
// Ульты: позы по времени сцены (сама сцена — в cine.js)
const SHEATHE = K([0.13, 1.0, 0.26], [0.32, -0.2, -0.93], 0.35, 0.12, 0.06, 0);
const ULT_POSE = {
  yaomi: { keys: [[0, K([-0.34, 1.34, 0.36], [0.96, 0.27, -0.05], 0, 0.04, 0.04, 0)], [1.1, K([-0.34, 1.38, 0.36], [0.96, 0.27, -0.05], 0, 0.04, 0.04, 0)], [1.25, DRAWN], [2.3, DRAWN], [2.35, K([0.05, 1.06, 0.72], [0.18, -0.14, -0.97], 0.1, 0.1, 0.05, 0)], [2.95, K([0.12, 1.02, 0.34], [0.3, -0.18, -0.94], 0.3, 0.12, 0.06, 0)], [3.02, SHEATHE], [4, SHEATHE]], left: (t) => (t > 2.3 ? [0.2, 0.98, 0.16] : null) },
  luna: { keys: [[0, K([-0.36, 1.16, 0.2], [-0.42, 0.9, 0.05], -0.1, 0, 0.02, 0)], [1.1, K([-0.36, 1.2, 0.2], [-0.42, 0.9, 0.05], -0.1, 0, 0.02, 0)], [1.35, K([-0.34, 1.72, 0.12], [-0.12, 0.98, -0.1], -0.15, -0.12, 0, 0)], [2.3, K([-0.34, 1.76, 0.12], [-0.12, 0.98, -0.1], -0.15, -0.12, 0, 0)], [2.36, K([-0.34, 1.52, 0.05], [-0.15, 0.98, -0.25], -0.3, -0.25, 0.1, 0)], [2.8, K([-0.34, 1.72, 0.12], [-0.12, 0.98, -0.1], -0.15, -0.12, 0, 0)], [3.6, K([-0.3, 1.02, 0.24], [0.4, -0.35, 0.8], -0.2, 0.05, 0.03, 0)]] },
  aurora: { keys: [[0, K([-0.3, 1.12, 0.26], [0.1, 0.99, 0.05], -0.1, 0, 0.03, 0)], [1, K([-0.3, 1.12, 0.26], [0.1, 0.99, 0.05], -0.1, 0.1, 0.12, 0)], [1.35, K([-0.3, 1.78, 0.05], [0.25, 0.95, 0.1], -0.2, -0.15, -0.03, 0)], [2.45, K([-0.3, 1.78, -0.1], [0.2, 0.75, -0.6], -0.5, -0.25, 0, 0)], [2.65, DIVE_DOWN], [4.2, DIVE_DOWN]], left: (t) => (t > 1.2 && t < 2.45 ? [0.42, 1.55, 0.2] : null) },
  reya: { keys: [[0, K([-0.3, 1.3, 0.34], [0.9, 0.42, 0.05], -0.1, 0.08, 0.06, 0)], [1.05, K([-0.3, 1.3, 0.34], [0.9, 0.42, 0.05], -0.1, 0.08, 0.06, 0)], [1.3, K([-0.42, 1.0, -0.1], [-0.5, -0.4, -0.7], 0.5, 0.1, 0.14, 0)], [4.2, K([-0.42, 1.0, -0.1], [-0.5, -0.4, -0.7], 0.5, 0.1, 0.14, 0)]], left: (t) => (t > 1.15 ? [0.2, 1.62, 0.42] : null) },
};
const HERO_SWINGS = { yaomi: SWINGS, luna: [LUNA_SHOT, LUNA_SHOT, LUNA_FAN], aurora: [THRUST, SWINGS[1], SWINGS[2]], reya: [SWINGS[0], SWINGS[1], SWINGS[0], SWINGS[2]] };
/** Высота прыжка над землёй. */
export const airOf = (e) => (e.st === 'ult' && e.kind === 'aurora' ? 5.2 * smooth((e.t - 1) / 0.55) * (1 - smooth((e.t - ULTS.aurora.hit + 0.12) / 0.12)) : e.st === 'leap' && e.t > LEAP.wind && e.t < LEAP.land ? Math.sin((e.t - LEAP.wind) / (LEAP.land - LEAP.wind) * Math.PI) * 1.9 : 0);

const blend = (a, b, t) => ({ h: mix3(a.h, b.h, t), b: norm(mix3(a.b, b.b, t)), tw: lerp(a.tw, b.tw, t), ln: lerp(a.ln, b.ln, t), dy: lerp(a.dy, b.dy, t), l: lerp(a.l, b.l, t) });
function track(keys, t) {
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return blend(keys[i - 1][1], keys[i][1], smooth((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  return keys[keys.length - 1][1];
}

/** Целевая поза по состоянию: поза, скорость перехода, доп. поворот, падение, светится ли след клинка. */
function target(e, speed) {
  const t = e.t, S = STANCE[e.kind], r = { pose: S.idle, left: null, k: 14, spin: 0, fall: 0, blade: false };
  switch (e.st) {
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
    case 'ult': { const u = ULT_POSE[e.kind]; r.pose = track(u.keys, t); r.k = 40; r.left = u.left ? u.left(t) : null; break; }
    case 'dodge': r.pose = K([-0.34, 0.95, 0], [-0.3, 0, -1], 0, 0.5, 0.36, 0); r.k = 26; break;
    case 'hurt': r.pose = HURT; r.k = 26; break;
    case 'stagger': r.pose = STAGGER; r.k = 20; break;
    case 'wind': r.pose = RAISE; r.k = e.chain ? 18 : 9; break;
    case 'strike': r.pose = track(FOE_CUT, t); r.k = 60; r.blade = t < FOE.strike + 0.04; break;
    case 'rest': r.pose = blend(FOE_CUT[3][1], S.idle, smooth(t / FOE.rest)); break;
    case 'dead': r.pose = DOWN; r.k = 9; r.fall = smooth(t / 0.5); break;
    default:
  }
  return r;
}

const LOOKS = {
  luna: { hero: true, trail: [0.6, 0.7, 1.2] }, aurora: { hero: true, trail: [0.95, 0.45, 1.2], from: 0.9, len: 1.75 },
  reya: { hero: true, trail: [0.15, 0.9, 1.3], from: 0.15, len: 0.95 }, yaomi: { hero: true, trail: [1.25, 0.3, 0.45] },
  swordsman: { top: [0.2, 0.27, 0.5], trim: [0.55, 0.5, 0.42], skirt: [0.3, 0.29, 0.36], skin: [0.76, 0.58, 0.46], hair: [0.12, 0.1, 0.12], blade: [0.9, 0.8, 0.72], trail: [1.1, 0.35, 0.2], hero: false, weapon: 'katana' },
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
  if (e.show) [T.pose, T.left] = SHOW[e.kind];
  const frozen = e.stop > 0 ? 0 : dt;
  vis.pose = vis.pose ? blend(vis.pose, T.pose, 1 - Math.exp(-T.k * frozen)) : T.pose;
  vis.spin = T.spin; vis.fall = T.fall;
  const moving = clamp(speed / 1.2, 0, 1) * (['iai', 'dead', 'hurt', 'leap', 'hook', 'blast', 'ult'].includes(e.st) ? 0 : 1);
  vis.move = lerp(vis.move || 0, moving, 1 - Math.exp(-12 * dt));
  vis.phase = (vis.phase || 0) + frozen * (3.2 + speed * 1.55);
  const p = vis.pose, idle = 1 - vis.move, breath = Math.sin(time * 2.2 + e.id) * 0.015;
  const sink = e.st === 'dead' && !L.hero ? Math.max(0, e.t - 1.5) * 0.7 : 0;
  const rise = e.st === 'spawn' ? (1 - smooth(e.t / 0.5)) * -1.9 : 0;
  const R = root(x, 0.2 * vis.fall - sink + rise + airOf(e), z, f + vis.spin, -vis.fall * 1.45);

  // ноги шагают по направлению движения относительно взгляда
  const da = angDiff(f, Math.atan2(e.vx, e.vz)), sx = Math.sin(da), sz = Math.cos(da);
  const stride = Math.min(0.46, 0.14 + speed * 0.055) * vis.move, bob = Math.abs(Math.cos(vis.phase)) * 0.055 * vis.move;
  const hips = [0, (e.show ? 0.965 : 0.94) - p.dy + bob + breath * 0.4, 0];
  const foot = (side) => {
    const ph = vis.phase + (side > 0 ? Math.PI : 0), s = Math.sin(ph) * stride, lift = Math.max(0, Math.cos(ph)) * (0.1 + speed * 0.02) * vis.move;
    const deep = (1 + p.dy * 1.6) * (e.show || airOf(e) > 0.5 ? 0.35 : e.kind === 'aurora' ? 0.6 : 1);
    return [side * (0.13 + 0.03 * idle * deep) + sx * s, (L.hero ? 0.032 : 0.07) + lift, (side < 0 ? 0.2 : -0.24) * idle * deep + sz * s];
  };
  if (L.hero) { drawHero(cast, e, vis, { R, L, T, p, hips, foot, breath, stride, speed, time, close, x, z, f, frozen }); return; }
  for (const side of [-1, 1]) {
    const a = add(hips, [side * 0.1, 0, 0]), [knee, end] = joint(a, foot(side), 0.46, 0.46, [side * 0.15, 0, 1]);
    bone(batch, R, 'tap', knee, add(a, [0, 0.06, 0]), 0.34, 0.36, L.skirt);
    bone(batch, R, 'tap', add(end, [0, 0.02, 0]), add(knee, [0, 0.05, 0]), 0.36, 0.38, L.skirt);
    bone(batch, R, 'box', add(end, [0, -0.02, -0.08]), add(end, [0, -0.02, 0.15]), 0.12, 0.1, L.trim);
  }

  // корпус
  const chest = add(hips, [0, 0.5 * Math.cos(p.ln) + breath, 0.5 * Math.sin(p.ln)]), ct = Math.cos(p.tw), st = Math.sin(p.tw);
  const turn = (v) => [v[0] * ct + v[2] * st, v[1], -v[0] * st + v[2] * ct];
  bone(batch, R, 'tap', chest, sub(hips, [0, 0.04, 0]), 0.46, 0.32, L.top); bone(batch, R, 'cyl', add(hips, [0, 0.02, 0]), add(hips, [0, 0.16, 0.02]), 0.36, 0.3, L.trim);
  const head = add(chest, [0, 0.24, 0.05 + p.ln * 0.1]);
  bone(batch, R, 'cyl', chest, head, 0.12, 0.12, L.skin);
  ball(batch, R, head, 0.27, 0.31, 0.28, L.skin, 0.12);

  bone(batch, R, 'cone', add(head, [0, 0.05, 0]), add(head, [0, 0.27, -0.01]), 0.74, 0.74, [0.72, 0.58, 0.32]);   // соломенная шляпа

  // руки: правая держит меч, левая — на рукояти или в противоход
  const hand = p.h, blade = p.b, grip = add(hand, mul(blade, -0.17));
  const loose = add(chest, turn([0.3, -0.42, 0.06 - Math.sin(vis.phase) * stride * 0.9]));
  for (const side of [-1, 1]) {
    const a = add(chest, turn([side * 0.22, -0.06, 0])), goal = side < 0 ? hand : T.left || mix3(loose, grip, p.l);
    const [elbow, end] = joint(a, goal, 0.3, 0.3, [side * 0.8, -0.6, -0.3]);
    bone(batch, R, 'cyl', a, elbow, 0.15, 0.15, L.top); bone(batch, R, 'tap', end, elbow, 0.21, 0.19, L.top);
    ball(batch, R, end, 0.11, 0.11, 0.11, L.skin, 0.1);
    if (side < 0) vis.hand = end; else vis.left = apply(R, end);
  }
  const o = vis.hand, on = (t) => add(o, mul(blade, t)), flash = e.st === 'wind' && e.t > 0.2 ? 0.5 + 0.5 * Math.sin(e.t * 40) : 0;
  const steel = flash ? [1, 0.5, 0.3] : L.blade, glow = 0.7 + flash * 0.3, brass = [0.85, 0.65, 0.25];
  bone(batch, R, 'cyl', on(-0.22), on(0.08), 0.055, 0.055, L.trim); bone(batch, R, 'cyl', on(0.08), on(0.12), 0.17, 0.17, brass);
  bone(batch, R, 'box', on(0.12), on(1.12), 0.055, 0.055, steel, glow);
  leaveTrail(vis, T, frozen, time, L, apply(R, on(0.3)), apply(R, on(1.2)));
}

/** Светящийся след клинка между точками a и b. */
function leaveTrail(vis, T, frozen, time, L, a, b) {
  vis.trail ||= []; if (T.blade && frozen) vis.trail.push({ a, b, t: time });
  while (vis.trail.length && time - vis.trail[0].t > 0.13) vis.trail.shift();
  vis.trailColor = L.trail;
}

/** Героиня из гладких сеток: те же суставы, что у врагов, но у каждой части своя скульптура. */
function drawHero(cast, e, vis, { R, L, T, p, hips, foot, breath, stride, speed, time, close, x, z, f, frozen }) {
  const M = cast.get(e.kind, close), up = Math.cos(p.ln), out = Math.sin(p.ln);
  const chest = add(hips, [0, 0.5 * up + breath, 0.5 * out]), ct = Math.cos(p.tw), st = Math.sin(p.tw), turn = (v) => [v[0] * ct + v[2] * st, v[1], -v[0] * st + v[2] * ct];
  const spine = [0, up, out], head = add(chest, add(mul(spine, 0.315), [0, 0, 0.03])), look = e.show ? 0.02 : p.ln * 0.35;
  // ветер: волосы и полы отстают от движения, на ульте взлетают
  const lift = e.st === 'ult' ? 0.5 + 0.12 * Math.sin(time * 9) : 0, back = Math.min(0.62, speed * 0.085), wind = [Math.sin(time * 2.3 + e.id) * 0.03 + Math.sin(vis.phase) * 0.05 * vis.move, back * 0.3 + lift, -back - lift * 0.35];
  vis.wind = mix3(vis.wind || wind, wind, 1 - Math.exp(-7 * (frozen || 0)));
  const blink = e.st === 'dead' || (time * 0.31 + e.id * 0.37) % 1 < 0.035, stare = ['ult', 'iai', 'attack', 'blast', 'leap', 'hook'].includes(e.st);
  const put = (name, o, y, hint) => {
    if (!M || !M[name]) return; const m = frame(R, o, y, hint), W = vis.wind, r = R;   // ветер из осей тела — в оси части
    const w = [r[0] * W[0] + r[4] * W[1] + r[8] * W[2], r[1] * W[0] + r[5] * W[1] + r[9] * W[2], r[2] * W[0] + r[6] * W[1] + r[10] * W[2]];
    cast.figs.push({ mesh: M[name], m, sway: [m[0] * w[0] + m[1] * w[1] + m[2] * w[2], m[4] * w[0] + m[5] * w[1] + m[6] * w[2], m[8] * w[0] + m[9] * w[1] + m[10] * w[2]], face: name === 'head' ? cast.face(e.kind) : null, cloth: M.atlas, frame: stare ? 2 : blink ? 1 : 0, rim: RIM[e.kind], line: close ? 0.00085 : 0, key: close ? 1 : 1.08 });
  };
  // в длинном кимоно ноги в полёте вытянуты: согнутые колени проткнули бы юбку
  for (const side of [-1, 1]) {
    const a = add(hips, turn([side * 0.075, -0.02, 0])), long = e.kind === 'aurora' && airOf(e) > 0.2, [knee, end] = joint(a, long ? add(a, turn([side * -0.01, -0.905, -0.05])) : foot(side), 0.46, 0.46, [side * 0.12, 0, 1]), S = side < 0 ? 'R' : 'L';
    put('thigh' + S, a, sub(knee, a), [0, 0, -1]); put('shin' + S, knee, sub(end, knee), [side * -0.12, 0.25, -1]);
  }
  const mid = turn([0, 0, 1]);
  put('hips', hips, [0, 1, out * 0.35], [mid[0] * 0.5, 0, 1]); put('torso', chest, spine, mid); put('head', head, [0, 1, look], [mid[0] * 0.35, 0, 1]);
  const hand = p.h, blade = p.b, grip = add(hand, mul(blade, e.kind === 'luna' ? 0.3 : e.kind === 'aurora' ? 0.36 : -0.17)), loose = add(chest, turn([0.27, -0.44, 0.06 - Math.sin(vis.phase) * stride * 0.9]));
  for (const side of [-1, 1]) {
    const a = add(chest, turn([side * 0.158, -0.012, 0])), [elbow, end] = joint(a, side < 0 ? hand : T.left || mix3(loose, grip, p.l), 0.3, 0.3, [side * 0.8, -0.6, -0.3]), S = side < 0 ? 'R' : 'L';
    put('arm' + S, a, sub(elbow, a), [0, -0.2, -1]); put('fore' + S, elbow, sub(end, elbow), [0, -1, -0.35]);
    if (side < 0) vis.hand = end; else vis.left = apply(R, end);
  }
  const gone = e.kind === 'aurora' && e.st === 'ult' && e.t > 2.6 && e.t < ULTS.aurora.hit;   // копьё брошено в небо
  if (!gone) put('weapon', vis.hand, blade, e.kind === 'luna' ? [0, -1, 0.05] : [0, -1, 0.6]);
  const on = (t) => apply(R, add(vis.hand, mul(blade, t)));
  if (e.show) {
    if (e.kind === 'yaomi') put('prop', add(chest, [0.34, 0.42, -0.3]), [0.45, 0.85, 0.1], [-0.28, 0.05, 1]);
    if (e.kind === 'aurora') put('prop', add(chest, [0.3, 0.5, -0.34]), [0.35, 0.9, 0.1], [-0.2, -0.05, 1]);
    if (e.kind === 'luna') put('prop', add(chest, [0.16, 0.12, -0.75]), [0, 1, 0], [0, 0, 1]);
    if (e.kind === 'reya') drawDragon(cast, (k) => { const a = 0.35 - k * 6.4, r = 0.8 + 0.12 * Math.sin(k * 9); return apply(R, [0.02 + Math.sin(a + 1.2) * r * 0.86, 2.02 - k * 1.55 + 0.05 * Math.sin(time * 1.3 + k * 9), Math.cos(a + 1.2) * r * 0.45 - 0.78]); }, 0.03, 0.44, 0.115, 34, 0.2 + 0.08 * Math.sin(time * 1.4), apply(R, [0.45, 1.95, 1.6]));
  }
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
