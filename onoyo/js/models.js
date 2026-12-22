// Фигуры людей из простых тел. Руки и ноги тянутся к целям (обратная кинематика),
// поэтому удары — это ключевые положения кисти и клинка, а переходы между ними плавные.
import { add, sub, mul, cross, norm, dot, mix3, lerp, smooth, clamp, mat4Mul, root, apply, angDiff, TAU } from './math.js';
import { IAI, ULT, FOE, BLAST, RAIN, LEAP, NOVA, HOOK, SHADOW } from './sim.js';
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
const SKYWARD = K([-0.12, 1.55, 0.18], [0, 0.96, 0.25], -0.1, -0.22, 0.06);
const THRUST = [[0, K([-0.34, 1.12, -0.1], [0.14, 0.02, 1], -0.75, 0, 0.12)], [0.12, K([-0.36, 1.12, -0.24], [0.14, 0.02, 1], -0.9, -0.02, 0.14)], [0.18, K([-0.1, 1.2, 0.55], [0.01, 0, 1], 0.35, 0.32, 0.2)], [0.26, K([-0.1, 1.2, 0.52], [0.01, 0, 1], 0.35, 0.3, 0.2)], [0.46, K([-0.22, 1.05, 0.25], [0.08, 0.2, 1], -0.2, 0.12, 0.1)]];
const DIVE_UP = K([-0.12, 1.75, -0.05], [0, 0.35, -0.94], -0.2, -0.25, 0.1), DIVE_DOWN = K([-0.05, 1.0, 0.5], [0, -0.55, 0.84], 0.1, 0.55, 0.36);
const THROW = K([-0.4, 0.95, -0.2], [-0.2, 0.1, -0.95], 0.75, 0.12, 0.12, 0);
const HERO_SWINGS = { yaomi: SWINGS, luna: [LUNA_SHOT, LUNA_SHOT, LUNA_FAN], aurora: [THRUST, SWINGS[1], SWINGS[2]], reya: [SWINGS[0], SWINGS[1], SWINGS[0], SWINGS[2]] };
/** Высота прыжка над землёй. */
export const airOf = (e) => (e.st === 'leap' && e.t > LEAP.wind && e.t < LEAP.land ? Math.sin((e.t - LEAP.wind) / (LEAP.land - LEAP.wind) * Math.PI) * 1.9 : 0);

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
    case 'rain': r.pose = SKYWARD; r.k = 20; break;
    case 'leap': r.pose = t < LEAP.wind ? K([-0.3, 0.9, 0], [0, 0.3, 1], -0.3, 0.45, 0.34) : t < LEAP.land - 0.09 ? DIVE_UP : DIVE_DOWN; r.k = t > LEAP.land - 0.09 ? 48 : 26; r.blade = t > LEAP.land - 0.12 && t < LEAP.land + 0.08; break;
    case 'nova': { const a = -t * 21; r.pose = t < NOVA.waves[2][0] ? K([-0.05, 1.72, 0.12], [Math.sin(a), 0.06, Math.cos(a)], 0, -0.05, 0) : DIVE_DOWN; r.k = 90; r.blade = t < NOVA.waves[2][0] + 0.12; break; }
    case 'hook': r.pose = THROW; r.k = 34; r.left = e.done ? null : [0.18, 1.32, 0.6]; if (e.done) { r.pose = track(SWINGS[0], (t - e.done) * 1.6 + 0.12); r.blade = t < e.done + 0.1; } break;
    case 'shadow': r.pose = track(SWINGS[Math.max(0, e.tick) % 2], (t % SHADOW.every) + 0.1); r.k = 90; r.blade = e.tick >= 0 && t < SHADOW.n * SHADOW.every; break;
    case 'iai': r.pose = t < IAI.wind ? SHEATHED : DRAWN; r.k = t < IAI.wind ? 24 : 30; r.blade = t > IAI.wind && t < IAI.wind + IAI.dash + 0.12; break;
    case 'ult': r.pose = DRAWN; r.k = 20; r.spin = -t * TAU / 0.36; r.blade = true; if (t > ULT.dur - 0.3) r.pose = K([-0.3, 1.8, 0.1], [-0.3, 1, 0.1], 0, -0.1, 0, 0); break;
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
  luna: { top: [0.56, 0.62, 0.98], trim: [0.96, 0.94, 0.8], skirt: [0.3, 0.33, 0.72], skin: [0.98, 0.84, 0.78], hair: [0.86, 0.88, 1], blade: [0.7, 0.8, 1], trail: [0.6, 0.7, 1.2], hero: true, hairdo: 'tails', eyes: [0.2, 0.3, 0.8], weapon: 'crossbow' },
  aurora: { top: [0.16, 0.62, 0.5], trim: [0.98, 0.8, 0.36], skirt: [0.9, 0.93, 0.86], skin: [0.95, 0.74, 0.6], hair: [0.98, 0.62, 0.25], blade: [0.75, 1, 0.9], trail: [0.3, 1.1, 0.75], hero: true, hairdo: 'braid', eyes: [0.05, 0.4, 0.3], weapon: 'spear', armor: true },
  reya: { top: [0.34, 0.27, 0.46], trim: [1, 0.5, 0.14], skirt: [0.26, 0.22, 0.36], skin: [0.88, 0.66, 0.52], hair: [0.42, 0.33, 0.5], blade: [1, 0.86, 0.66], trail: [1.2, 0.6, 0.2], hero: true, hairdo: 'short', eyes: [0.55, 0.2, 0.05], weapon: 'short', slim: true, scarf: true },
  yaomi: { top: [0.95, 0.9, 0.92], trim: [0.84, 0.12, 0.2], skirt: [0.8, 0.11, 0.19], skin: [0.96, 0.76, 0.64], hair: [0.2, 0.13, 0.26], blade: [0.8, 0.92, 1], trail: [0.55, 0.85, 1.1], hero: true, hairdo: 'ponytail', eyes: [0.4, 0.05, 0.12], weapon: 'katana' },
  swordsman: { top: [0.2, 0.27, 0.5], trim: [0.55, 0.5, 0.42], skirt: [0.3, 0.29, 0.36], skin: [0.76, 0.58, 0.46], hair: [0.12, 0.1, 0.12], blade: [0.9, 0.8, 0.72], trail: [1.1, 0.35, 0.2], hero: false, weapon: 'katana' },
};

const M4 = new Float32Array(16);
/** Тело от точки a до точки b: ось y — вдоль, w и d — толщина. */
function bone(batch, R, shape, a, b, w, d, c, em = 0) {
  const v = sub(b, a), len = Math.hypot(v[0], v[1], v[2]) || 0.001, y = mul(v, 1 / len);
  const x = norm(cross(y, Math.abs(y[2]) > 0.95 ? [0, -1, 0] : [0, 0, 1])), z = cross(x, y), m = mul(add(a, b), 0.5);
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

/** Рисует бойца. vis — память отрисовки (плавность поз, шаг, след клинка). */
export function drawFighter(batch, e, vis, x, z, f, dt, time) {
  const L = LOOKS[e.kind], speed = Math.hypot(e.vx, e.vz), T = target(e, speed);
  const frozen = e.stop > 0 ? 0 : dt;
  vis.pose = vis.pose ? blend(vis.pose, T.pose, 1 - Math.exp(-T.k * frozen)) : T.pose;
  vis.spin = T.spin; vis.fall = T.fall;
  const moving = clamp(speed / 1.2, 0, 1) * (['iai', 'dead', 'hurt', 'leap', 'hook', 'blast', 'shadow'].includes(e.st) ? 0 : 1);
  vis.move = lerp(vis.move || 0, moving, 1 - Math.exp(-12 * dt));
  vis.phase = (vis.phase || 0) + frozen * (3.2 + speed * 1.55);
  const p = vis.pose, idle = 1 - vis.move, breath = Math.sin(time * 2.2 + e.id) * 0.015;
  const sink = e.st === 'dead' && !L.hero ? Math.max(0, e.t - 1.5) * 0.7 : 0;
  const rise = e.st === 'spawn' ? (1 - smooth(e.t / 0.5)) * -1.9 : 0;
  const R = root(x, 0.2 * vis.fall - sink + rise + airOf(e), z, f + vis.spin, -vis.fall * 1.45);

  // ноги шагают по направлению движения относительно взгляда
  const da = angDiff(f, Math.atan2(e.vx, e.vz)), sx = Math.sin(da), sz = Math.cos(da);
  const stride = Math.min(0.46, 0.14 + speed * 0.055) * vis.move, bob = Math.abs(Math.cos(vis.phase)) * 0.055 * vis.move;
  const hips = [0, 0.94 - p.dy + bob + breath * 0.4, 0];
  const foot = (side) => {
    const ph = vis.phase + (side > 0 ? Math.PI : 0), s = Math.sin(ph) * stride, lift = Math.max(0, Math.cos(ph)) * (0.1 + speed * 0.02) * vis.move;
    const deep = 1 + p.dy * 1.6;
    return [side * (0.13 + 0.03 * idle * deep) + sx * s, 0.07 + lift, (side < 0 ? 0.2 : -0.24) * idle * deep + sz * s];
  };
  for (const side of [-1, 1]) {
    const a = add(hips, [side * 0.1, 0, 0]), [knee, end] = joint(a, foot(side), 0.46, 0.46, [side * 0.15, 0, 1]);
    bone(batch, R, 'tap', knee, add(a, [0, 0.06, 0]), L.slim ? 0.23 : 0.34, L.slim ? 0.24 : 0.36, L.skirt);
    bone(batch, R, 'tap', add(end, [0, 0.02, 0]), add(knee, [0, 0.05, 0]), L.slim ? 0.18 : 0.36, L.slim ? 0.19 : 0.38, L.skirt);
    bone(batch, R, 'box', add(end, [0, -0.02, -0.08]), add(end, [0, -0.02, 0.15]), 0.12, 0.1, L.trim);
  }

  // корпус
  const chest = add(hips, [0, 0.5 * Math.cos(p.ln) + breath, 0.5 * Math.sin(p.ln)]), ct = Math.cos(p.tw), st = Math.sin(p.tw);
  const turn = (v) => [v[0] * ct + v[2] * st, v[1], -v[0] * st + v[2] * ct];
  bone(batch, R, 'tap', chest, sub(hips, [0, 0.04, 0]), 0.46, 0.32, L.top);
  bone(batch, R, 'cyl', add(hips, [0, 0.02, 0]), add(hips, [0, 0.16, 0.02]), 0.36, 0.3, L.trim);
  const head = add(chest, [0, 0.24, 0.05 + p.ln * 0.1]);
  bone(batch, R, 'cyl', chest, head, 0.12, 0.12, L.skin);
  ball(batch, R, head, 0.27, 0.31, 0.28, L.skin, 0.12);

  if (L.hero) for (const s of [-1, 1]) {   // глаза и брови видны вблизи, на экране выбора
    const eye = add(head, [s * 0.058, 0.0, 0.128]); bone(batch, R, 'box', eye, add(eye, [0, 0.05, 0]), 0.04, 0.03, L.eyes, 0.5);
    bone(batch, R, 'box', add(head, [s * 0.03, 0.075, 0.125]), add(head, [s * 0.09, 0.082, 0.11]), 0.016, 0.03, [0.2, 0.12, 0.12], 0.2);
  }

  // волосы и лента героини, соломенная шляпа мечника
  const back = clamp(0.1 + speed * 0.075, 0, 0.62), sway = Math.sin(time * 3.1 + e.id) * 0.04 + Math.sin(vis.phase) * 0.05 * vis.move;
  if (L.scarf) {   // маска и длинный шарф
    ball(batch, R, add(head, [0, -0.07, 0.03]), 0.27, 0.18, 0.27, L.trim, 0.2);
    let a = add(chest, [0.04, 0.12, -0.12]); bone(batch, R, 'cyl', add(chest, [0, 0.05, 0]), add(chest, [0, 0.16, 0.02]), 0.33, 0.3, L.trim, 0.2);
    for (let i = 0; i < 4; i++) { const b = add(a, [Math.sin(time * 4 - i * 0.9 + vis.phase * 0.4) * 0.07, -0.2 + back * 0.32 + Math.sin(time * 5 - i) * 0.03, -0.09 - back * 0.34]); bone(batch, R, 'box', a, b, 0.15 - i * 0.02, 0.04, L.trim, 0.3); a = b; }
  }
  if (L.hero) ball(batch, R, add(head, [0, 0.055, -0.045]), 0.32, 0.31, 0.3, L.hair, 0.05);
  if (L.hairdo === 'short') {
    for (const [x, y, z] of [[-0.1, 0.16, -0.12], [0.1, 0.15, -0.13], [0, 0.2, -0.05], [0, 0.08, -0.19]]) bone(batch, R, 'cone', add(head, [x * 0.6, y * 0.6, z * 0.6]), add(head, [x * 1.5, y * 1.35, z * 1.6]), 0.14, 0.14, L.hair, 0.05);
  } else if (L.hairdo === 'tails') {
    for (const s of [-1, 1]) {
      const a = add(head, [s * 0.16, 0.12, -0.07]), b = add(a, [s * 0.16 + sway, -0.26 + back * 0.25, -0.06 - back * 0.25]), c = add(b, [s * 0.02 + sway, -0.42 + back * 0.4, -0.04 - back * 0.4]);
      ball(batch, R, a, 0.11, 0.11, 0.11, L.trim, 0.4); bone(batch, R, 'cyl', a, b, 0.12, 0.11, L.hair, 0.1); bone(batch, R, 'cone', b, c, 0.13, 0.11, L.hair, 0.1);
    }
  } else if (L.hairdo === 'braid') {
    let a = add(head, [0, -0.02, -0.17]);
    for (let i = 0; i < 5; i++) { const b = add(a, [sway * (0.5 + i * 0.3), -0.15 + back * 0.15, -0.04 - back * 0.16]); ball(batch, R, mul(add(a, b), 0.5), 0.15 - i * 0.012, 0.17, 0.14, L.hair, 0.05); a = b; }
    ball(batch, R, a, 0.1, 0.1, 0.1, L.trim, 0.4);
  }
  if (L.armor) for (const s of [-1, 1]) { bone(batch, R, 'box', add(chest, turn([s * 0.24, 0.05, 0])), add(chest, turn([s * 0.37, -0.2, 0])), 0.1, 0.32, L.trim, 0.1); }
  if (L.hairdo === 'ponytail') {
    const a = add(head, [0, 0.13, -0.16]), b = add(a, [sway, -0.2 + back * 0.25, -0.12 - back * 0.3]), c = add(b, [sway, -0.36 + back * 0.4, -0.03 - back * 0.42]);
    ball(batch, R, a, 0.13, 0.13, 0.13, L.trim, 0.3);
    bone(batch, R, 'cyl', a, b, 0.14, 0.12, L.hair); bone(batch, R, 'cone', b, c, 0.15, 0.12, L.hair);
    const k = add(hips, [0, 0.1, -0.16]);
    for (const s of [-1, 1]) bone(batch, R, 'box', k, add(k, [s * 0.14 + sway, -0.4 + back * 0.3, -0.1 - back * 0.5]), 0.09, 0.03, L.trim, 0.15);
  }
  if (!L.hero) {
    bone(batch, R, 'cone', add(head, [0, 0.05, 0]), add(head, [0, 0.27, -0.01]), 0.74, 0.74, [0.72, 0.58, 0.32]);
  }

  // руки: правая держит меч, левая — на рукояти или в противоход
  const hand = p.h, blade = p.b, grip = add(hand, mul(blade, L.weapon === 'crossbow' ? 0.3 : L.weapon === 'spear' ? 0.36 : -0.17));
  const loose = add(chest, turn([0.3, -0.42, 0.06 - Math.sin(vis.phase) * stride * 0.9]));
  for (const side of [-1, 1]) {
    const a = add(chest, turn([side * 0.22, -0.06, 0])), goal = side < 0 ? hand : T.left || mix3(loose, grip, p.l);
    const [elbow, end] = joint(a, goal, 0.3, 0.3, [side * 0.8, -0.6, -0.3]);
    const wood = L.scarf && side > 0 ? [0.72, 0.5, 0.3] : L.top;   // у Рэи левая рука — протез с крюком
    bone(batch, R, 'cyl', a, elbow, 0.15, 0.15, wood); bone(batch, R, 'tap', end, elbow, L.slim ? 0.15 : 0.21, L.slim ? 0.15 : 0.19, wood);
    ball(batch, R, end, 0.11, 0.11, 0.11, L.skin, 0.1);
    if (side < 0) vis.hand = end; else vis.left = apply(R, end);
  }
  const o = vis.hand, on = (t) => add(o, mul(blade, t)), flash = e.st === 'wind' && e.t > 0.2 ? 0.5 + 0.5 * Math.sin(e.t * 40) : 0;
  const steel = flash ? [1, 0.5, 0.3] : L.blade, glow = 0.7 + flash * 0.3, brass = [0.85, 0.65, 0.25], wood = [0.5, 0.3, 0.2];
  let from = 0.3, len = 1.2;   // какая часть оружия оставляет след
  if (L.weapon === 'crossbow') {
    const side = norm(cross(Math.abs(blade[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], blade)), nose = on(0.52);
    bone(batch, R, 'box', on(-0.3), nose, 0.09, 0.11, wood); bone(batch, R, 'box', on(-0.36), on(-0.18), 0.1, 0.2, wood);
    for (const s of [-1, 1]) {
      const end = add(on(0.34), mul(side, s * 0.46)); bone(batch, R, 'box', nose, end, 0.06, 0.07, brass, 0.3);
      bone(batch, R, 'box', end, on(0.05), 0.022, 0.022, L.blade, 0.8);
    }
    if (e.st !== 'attack' || e.t > 0.26 || e.t < 0.09) bone(batch, R, 'box', on(0.05), on(0.66), 0.05, 0.05, L.blade, 1);
  } else if (L.weapon === 'spear') {
    from = 0.9; len = 1.62;
    bone(batch, R, 'cyl', on(-0.75), on(1.2), 0.055, 0.055, wood); bone(batch, R, 'cyl', on(1.1), on(1.2), 0.12, 0.12, brass, 0.3);
    bone(batch, R, 'cone', on(1.2), on(1.68), 0.15, 0.06, steel, glow);
    const k = on(1.12); bone(batch, R, 'box', k, add(k, [sway, -0.26, -0.05 - back * 0.3]), 0.1, 0.03, [0.9, 0.15, 0.2], 0.3);
  } else {
    if (L.weapon === 'short') { from = 0.15; len = 0.95; }
    bone(batch, R, 'cyl', on(-0.22), on(0.08), 0.055, 0.055, L.trim); bone(batch, R, 'cyl', on(0.08), on(0.12), 0.17, 0.17, brass);
    bone(batch, R, 'box', on(0.12), on(len - 0.08), 0.055, 0.055, steel, glow);
    if (e.kind === 'yaomi' && e.st !== 'iai') bone(batch, R, 'cyl', add(hips, [0.2, 0.12, 0.2]), add(hips, [0.28, -0.12, -0.6]), 0.06, 0.06, [0.4, 0.08, 0.14]);
    if (L.weapon === 'short') bone(batch, R, 'cyl', add(chest, turn([0.2, 0.18, -0.2])), add(hips, turn([-0.16, 0.05, -0.2])), 0.07, 0.07, [0.3, 0.2, 0.2]);
  }

  vis.trail ||= [];
  if (T.blade) { if (frozen) vis.trail.push({ a: apply(R, on(from)), b: apply(R, on(len)), t: time }); }
  while (vis.trail.length && time - vis.trail[0].t > (e.st === 'ult' || e.st === 'nova' ? 0.2 : 0.13)) vis.trail.shift();
  vis.trailColor = L.trail;
}
