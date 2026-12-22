// Фигуры людей из простых тел. Руки и ноги тянутся к целям (обратная кинематика),
// поэтому удары — это ключевые положения кисти и клинка, а переходы между ними плавные.
import { add, sub, mul, cross, norm, dot, mix3, lerp, smooth, clamp, mat4Mul, root, apply, angDiff, TAU } from './math.js';
import { COMBO, DODGE, IAI, ULT, FOE } from './sim.js';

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

const blend = (a, b, t) => ({ h: mix3(a.h, b.h, t), b: norm(mix3(a.b, b.b, t)), tw: lerp(a.tw, b.tw, t), ln: lerp(a.ln, b.ln, t), dy: lerp(a.dy, b.dy, t), l: lerp(a.l, b.l, t) });
function track(keys, t) {
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return blend(keys[i - 1][1], keys[i][1], smooth((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])));
  return keys[keys.length - 1][1];
}

/** Целевая поза по состоянию: поза, скорость перехода, доп. поворот, падение, светится ли след клинка. */
function target(e, speed) {
  const t = e.t, r = { pose: IDLE, k: 14, spin: 0, fall: 0, blade: false };
  switch (e.st) {
    case 'move': r.pose = blend(WALK, RUN, clamp((speed - 3.6) / 2.4, 0, 1)); r.k = 11; break;
    case 'block': r.pose = BLOCK; r.k = 34; break;
    case 'attack': { const a = COMBO[e.combo]; r.pose = track(SWINGS[e.combo], t); r.k = 60; r.blade = t > a.from - 0.02 && t < a.to + 0.05; break; }
    case 'iai': r.pose = t < IAI.wind ? SHEATHED : DRAWN; r.k = t < IAI.wind ? 24 : 30; r.blade = t > IAI.wind && t < IAI.wind + IAI.dash + 0.12; break;
    case 'ult': r.pose = DRAWN; r.k = 20; r.spin = -t * TAU / 0.36; r.blade = true; if (t > ULT.dur - 0.3) r.pose = K([-0.3, 1.8, 0.1], [-0.3, 1, 0.1], 0, -0.1, 0, 0); break;
    case 'dodge': r.pose = K([-0.34, 0.95, 0], [-0.3, 0, -1], 0, 0.5, 0.36, 0); r.k = 26; break;
    case 'hurt': r.pose = HURT; r.k = 26; break;
    case 'stagger': r.pose = STAGGER; r.k = 20; break;
    case 'wind': r.pose = RAISE; r.k = e.chain ? 18 : 9; break;
    case 'strike': r.pose = track(FOE_CUT, t); r.k = 60; r.blade = t < FOE.strike + 0.04; break;
    case 'rest': r.pose = blend(FOE_CUT[3][1], IDLE, smooth(t / FOE.rest)); break;
    case 'dead': r.pose = DOWN; r.k = 9; r.fall = smooth(t / 0.5); break;
    default:
  }
  return r;
}

const LOOKS = {
  yaomi: { top: [0.95, 0.9, 0.92], trim: [0.84, 0.12, 0.2], skirt: [0.8, 0.11, 0.19], skin: [0.96, 0.76, 0.64], hair: [0.2, 0.13, 0.26], blade: [0.8, 0.92, 1], trail: [0.55, 0.85, 1.1], hero: true },
  swordsman: { top: [0.2, 0.27, 0.5], trim: [0.55, 0.5, 0.42], skirt: [0.3, 0.29, 0.36], skin: [0.76, 0.58, 0.46], hair: [0.12, 0.1, 0.12], blade: [0.9, 0.8, 0.72], trail: [1.1, 0.35, 0.2], hero: false },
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
  const moving = clamp(speed / 1.2, 0, 1) * (e.st === 'iai' || e.st === 'dead' || e.st === 'hurt' ? 0 : 1);
  vis.move = lerp(vis.move || 0, moving, 1 - Math.exp(-12 * dt));
  vis.phase = (vis.phase || 0) + frozen * (3.2 + speed * 1.55);
  const p = vis.pose, idle = 1 - vis.move, breath = Math.sin(time * 2.2 + e.id) * 0.015;
  const sink = e.st === 'dead' && !L.hero ? Math.max(0, e.t - 1.5) * 0.7 : 0;
  const rise = e.st === 'spawn' ? (1 - smooth(e.t / 0.5)) * -1.9 : 0;
  const R = root(x, 0.2 * vis.fall - sink + rise, z, f + vis.spin, -vis.fall * 1.45);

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
    bone(batch, R, 'tap', knee, add(a, [0, 0.06, 0]), 0.34, 0.36, L.skirt);
    bone(batch, R, 'tap', add(end, [0, 0.02, 0]), add(knee, [0, 0.05, 0]), 0.36, 0.38, L.skirt);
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

  // волосы и лента героини, соломенная шляпа мечника
  const back = clamp(0.1 + speed * 0.075, 0, 0.62), sway = Math.sin(time * 3.1 + e.id) * 0.04 + Math.sin(vis.phase) * 0.05 * vis.move;
  if (L.hero) {
    ball(batch, R, add(head, [0, 0.055, -0.045]), 0.32, 0.31, 0.3, L.hair);
    const a = add(head, [0, 0.13, -0.16]), b = add(a, [sway, -0.2 + back * 0.25, -0.12 - back * 0.3]), c = add(b, [sway, -0.36 + back * 0.4, -0.03 - back * 0.42]);
    ball(batch, R, a, 0.13, 0.13, 0.13, L.trim, 0.3);
    bone(batch, R, 'cyl', a, b, 0.14, 0.12, L.hair); bone(batch, R, 'cone', b, c, 0.15, 0.12, L.hair);
    const k = add(hips, [0, 0.1, -0.16]);
    for (const s of [-1, 1]) bone(batch, R, 'box', k, add(k, [s * 0.14 + sway, -0.4 + back * 0.3, -0.1 - back * 0.5]), 0.09, 0.03, L.trim, 0.15);
  } else {
    bone(batch, R, 'cone', add(head, [0, 0.05, 0]), add(head, [0, 0.27, -0.01]), 0.74, 0.74, [0.72, 0.58, 0.32]);
  }

  // руки: правая держит меч, левая — на рукояти или в противоход
  const hand = p.h, blade = p.b, grip = sub(hand, mul(blade, 0.17));
  const loose = add(chest, turn([0.3, -0.42, 0.06 - Math.sin(vis.phase) * stride * 0.9]));
  for (const side of [-1, 1]) {
    const a = add(chest, turn([side * 0.22, -0.06, 0])), goal = side < 0 ? hand : mix3(loose, grip, p.l);
    const [elbow, end] = joint(a, goal, 0.3, 0.3, [side * 0.8, -0.6, -0.3]);
    bone(batch, R, 'cyl', a, elbow, 0.15, 0.15, L.top); bone(batch, R, 'tap', end, elbow, 0.21, 0.19, L.top);
    ball(batch, R, end, 0.11, 0.11, 0.11, L.skin, 0.1);
    if (side < 0) vis.hand = end;
  }
  const o = vis.hand, tip = add(o, mul(blade, 1.12)), flash = e.st === 'wind' && e.t > 0.2 ? 0.5 + 0.5 * Math.sin(e.t * 40) : 0;
  bone(batch, R, 'cyl', sub(o, mul(blade, 0.22)), add(o, mul(blade, 0.08)), 0.055, 0.055, L.trim);
  bone(batch, R, 'cyl', add(o, mul(blade, 0.08)), add(o, mul(blade, 0.12)), 0.17, 0.17, [0.85, 0.65, 0.25]);
  bone(batch, R, 'box', add(o, mul(blade, 0.12)), tip, 0.055, 0.055, flash ? [1, 0.5, 0.3] : L.blade, 0.7 + flash * 0.3);
  if (L.hero && e.st !== 'iai') bone(batch, R, 'cyl', add(hips, [0.2, 0.12, 0.2]), add(hips, [0.28, -0.12, -0.6]), 0.06, 0.06, [0.4, 0.08, 0.14]);

  vis.trail ||= [];
  if (T.blade) { if (frozen) vis.trail.push({ a: apply(R, add(o, mul(blade, 0.3))), b: apply(R, add(o, mul(blade, 1.2))), t: time }); }
  while (vis.trail.length && time - vis.trail[0].t > (e.st === 'ult' ? 0.2 : 0.13)) vis.trail.shift();
  vis.trailColor = L.trail;
}
