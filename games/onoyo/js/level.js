// Двор храма: размеры и препятствия (для логики) и вид (для отрисовки).
import { makeRng, TAU } from './math.js';
import { placeRoom } from './places.js';
import { buildPlace } from './scenery.js';

export const HALF = 13;                       // двор — квадрат от −HALF до HALF
export const COLLIDERS = [                    // круглые препятствия {x, z, r, k — что это}
  { x: -8.5, z: -7.5, r: 0.8, k: 'tree' },
  { x: 3, z: -8, r: 0.5, k: 'lamp' }, { x: -3, z: -8, r: 0.5, k: 'lamp' },
  { x: 3, z: 0, r: 0.5, k: 'lamp' }, { x: -3, z: 0, r: 0.5, k: 'lamp' },
  { x: 3, z: 8, r: 0.5, k: 'lamp' }, { x: -3, z: 8, r: 0.5, k: 'lamp' },
  { x: 8.6, z: -5.4, r: 1.25, k: 'stone' }, { x: 10.2, z: -4.2, r: 0.8, k: 'stone' },
  { x: -9, z: 7.4, r: 1, k: 'stone' },
];
// Главы забега: свет фонарей, цвет всей картины (r, g, b, сила), что летит в воздухе
export const THEMES = {
  yard: { light: [1.0, 0.5, 0.16], tint: null, petal: [1, 0.55, 0.72], wall: [0.6, 0.56, 0.5], tile: [0.17, 0.2, 0.3], wood: [0.34, 0.17, 0.11], stone: [0.46, 0.47, 0.52] },
  grove: { light: [0.3, 0.9, 0.62], tint: [0.55, 1, 0.8, 0.3], petal: [0.5, 0.95, 0.5], wall: [0.2, 0.3, 0.2], tile: [0.12, 0.24, 0.16], wood: [0.24, 0.28, 0.13], stone: [0.36, 0.46, 0.4] },
  castle: { light: [1.0, 0.24, 0.12], tint: [1, 0.55, 0.6, 0.28], petal: [1, 0.45, 0.12], wall: [0.26, 0.22, 0.28], tile: [0.1, 0.08, 0.14], wood: [0.42, 0.07, 0.08], stone: [0.3, 0.28, 0.34] },
};

/** Комната по зерну: всегда одна и та же для того же зерна, поэтому по сети передаётся только зерно. */
const rooms = new Map();
export function roomOf({ s, theme, boss, place, lit, white, grow }) {
  if (place) return placeRoom(place, lit, white, grow);   // место истории: размеры и земля у каждого свои
  const key = `${s}|${theme}|${boss}`; let r = rooms.get(key); if (r) return r;
  let list = COLLIDERS;
  if (s) {
    const rnd = makeRng(s); list = [];
    const add = (k, x, z, q) => {   // проходы не уже двух метров, у входа и в середине свободно
      if (Math.hypot(x, z - 5) < 3 + q || Math.hypot(x, z) < 2.2 + q || list.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + q + 2)) return false;
      list.push({ x, z, r: q, k }); return true;
    };
    const lit = theme === 'castle' ? 'fire' : 'lamp';
    if (boss) for (const [x, z] of [[-9.5, -9.5], [9.5, -9.5], [-9.5, 9.5], [9.5, 9.5]]) add(lit, x, z, 0.5);
    else {
      for (let i = 0, n = 0; i < 80 && n < 5; i++) if (add(lit, (rnd() - 0.5) * 21, (rnd() - 0.5) * 21, 0.5)) n++;
      const big = theme === 'castle' ? ['pillar', 'pillar', 'stone'] : theme === 'grove' ? ['bush', 'stone', 'bush'] : ['tree', 'stone', 'stone'], m = 4 + Math.floor(rnd() * 4);
      for (let i = 0, n = 0; i < 90 && n < m; i++) { const k = big[n % 3]; if (add(k, (rnd() - 0.5) * 22, (rnd() - 0.5) * 22, k === 'pillar' ? 0.7 : k === 'tree' ? 0.8 : 0.8 + rnd() * 0.5)) n++; }
    }
  }
  r = { s, theme, boss, T: THEMES[theme], b: { x0: -HALF, x1: HALF, z0: -HALF, z1: HALF }, boxes: [], wet: null, colliders: list, lights: list.filter((c) => c.k === 'lamp' || c.k === 'fire').map((l) => [l.x, 1.5, l.z, ...THEMES[theme].light]) };
  if (rooms.size > 40) rooms.clear(); rooms.set(key, r); return r;
}

/** Собирает неподвижный мир комнаты: put(форма, x, y, z, sx, sy, sz, цвет, свечение, поворот). */
export function buildLevel(put, room = roomOf({ s: 0, theme: 'yard' })) {
  if (room.place) { buildPlace(put, room); return; }
  const rnd = makeRng(7 + room.s), { wall, tile, wood, stone } = room.T, of = (...k) => room.colliders.filter((c) => k.includes(c.k)), glow = room.T.light;
  put('box', 0, -0.5, 0, 80, 1, 80, [1, 1, 1], 2);            // земля: узор рисует шейдер

  // стены двора с черепичными крышами
  const W = HALF + 0.9;
  for (const [x, z, rot] of [[0, -W, 0], [-W, 0, 1], [W, 0, 1]]) {
    const r = rot ? Math.PI / 2 : 0;
    put('box', x, 1.05, z, W * 2, 2.1, 0.5, wall, 0, r);
    put('box', x, 0.3, z, W * 2, 0.6, 0.62, wood, 0, r);
    put('box', x, 2.25, z, W * 2 + 0.6, 0.26, 1.3, tile, 0, r);
    put('box', x, 2.5, z, W * 2 + 0.6, 0.3, 0.6, tile, 0, r);
    for (let i = -6; i <= 6; i++) {
      const o = i * W / 6.5;
      put('box', rot ? x : o, 1.1, rot ? o : z, 0.3, 2.2, 0.66, wood, 0, r);
    }
  }
  // спереди низкая ограда, чтобы не закрывала обзор
  for (const s of [-1, 1]) {
    put('box', s * 8.2, 0.75, W, 11, 0.14, 0.16, wood, 0);
    put('box', s * 8.2, 0.4, W, 11, 0.12, 0.14, wood, 0);
    for (let i = 0; i < 6; i++) put('box', s * (2.9 + i * 2.1), 0.45, W, 0.2, 0.95, 0.24, wood, 0);
  }

  // тории у входа
  const red = [0.8, 0.13, 0.09];
  for (const s of [-1, 1]) { put('cyl', s * 2.3, 2, W, 0.42, 4, 0.42, red, 0.06); put('cyl', s * 2.3, 0.2, W, 0.62, 0.4, 0.62, tile, 0); }
  put('box', 0, 3.3, W, 5.4, 0.28, 0.28, red, 0.06);
  put('box', 0, 4.05, W, 6.6, 0.32, 0.44, red, 0.06);
  put('box', 0, 4.28, W, 7, 0.18, 0.6, tile, 0);

  // храм за северной стеной
  put('box', 0, 1.6, -W - 5, 13, 3.4, 6, wall, 0);
  for (let i = -3; i <= 3; i++) put('box', i * 1.9, 1.7, -W - 1.95, 0.3, 3.4, 0.3, red, 0.05);
  for (let i = 0; i < 5; i++) put('box', 0, 3.5 + i * 0.5, -W - 5, 16 - i * 2.4, 0.52, 9 - i * 1.7, tile, 0);
  for (const s of [-1, 1]) put('box', s * 2.8, 1.7, -W - 1.98, 1.4, 1.4, 0.1, [1, 0.66, 0.26], 0.9);

  // каменные фонари
  for (const l of of('lamp')) {
    put('box', l.x, 0.14, l.z, 0.8, 0.28, 0.8, stone, 0);
    put('cyl', l.x, 0.65, l.z, 0.3, 0.9, 0.3, stone, 0);
    put('box', l.x, 1.15, l.z, 0.64, 0.14, 0.64, stone, 0);
    put('box', l.x, 1.42, l.z, 0.42, 0.42, 0.42, [Math.min(1, glow[0] + 0.1), Math.min(1, glow[1] + 0.22), Math.min(1, glow[2] + 0.14)], 1);
    put('cone', l.x, 1.86, l.z, 1.05, 0.5, 1.05, stone, 0);
  }

  // жаровни замка
  for (const l of of('fire')) {
    for (let i = 0; i < 3; i++) put('cyl', l.x + Math.sin(i * 2.1) * 0.24, 0.5, l.z + Math.cos(i * 2.1) * 0.24, 0.09, 1, 0.09, [0.2, 0.18, 0.2], 0);
    put('cyl', l.x, 1.05, l.z, 0.9, 0.26, 0.9, [0.22, 0.2, 0.22], 0); put('cone', l.x, 1.5, l.z, 0.6, 0.8, 0.6, [1, 0.45, 0.12], 1); put('cone', l.x + 0.1, 1.4, l.z, 0.34, 0.9, 0.34, [1, 0.8, 0.35], 1);
  }
  for (const c of of('pillar')) { put('cyl', c.x, 2.2, c.z, c.r * 1.7, 4.4, c.r * 1.7, wood, 0); put('cyl', c.x, 0.2, c.z, c.r * 2.2, 0.4, c.r * 2.2, stone, 0); put('cyl', c.x, 3.3, c.z, c.r * 1.8, 0.2, c.r * 1.8, [0.8, 0.6, 0.25], 0.1); }

  // сакура
  const bark = [0.3, 0.19, 0.17];
  for (const t of of('tree')) {
    put('cyl', t.x, 1.3, t.z, 0.75, 2.6, 0.75, bark, 0);
    put('cyl', t.x + 0.7, 2.9, t.z + 0.2, 0.34, 2, 0.34, bark, 0, 0, 0.7);
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = 0.4 + Math.sqrt(i / 16) * 2.3, s = 1.5 + rnd() * 1.1;
      put('sph', t.x + Math.cos(a) * r, 3.6 + rnd() * 1.1 - r * 0.2, t.z + Math.sin(a) * r, s, s * 0.7, s, [0.96, 0.5 + rnd() * 0.14, 0.68], 0.12);
    }
  }
  // куст бамбука посреди рощи
  for (const c of of('bush')) for (let i = 0; i < 7; i++) {
    const a = i * 2.4, q = c.r * 0.75 * Math.sqrt(i / 7), h = 2.4 + rnd() * 1.6, x = c.x + Math.cos(a) * q, z = c.z + Math.sin(a) * q;
    put('cyl', x, h / 2, z, 0.16, h, 0.16, [0.3, 0.55, 0.24], 0.02); put('sph', x, h * 0.95, z, 0.9, 0.3, 0.7, [0.2, 0.5, 0.22], 0, rnd() * TAU);
  }

  // камни
  for (const c of of('stone')) put('sph', c.x, 0.25, c.z, c.r * 2.1, c.r * 1.7, c.r * 1.8, stone, 0, rnd() * 3);

  if (room.theme === 'castle') {   // вокруг замка — знамёна и башни
    for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, z = -W + 1.5 + Math.floor(i / 2) * 3.7; put('cyl', s * (W + 1), 2.6, z, 0.12, 5.2, 0.12, [0.2, 0.18, 0.2], 0); put('box', s * (W + 1), 3.7, z + 0.55, 0.06, 2.2, 1, [0.72, 0.06, 0.1], 0.1); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { put('box', s * (W + 5), 2 + i * 3, -W - 4, 6 - i * 1.3, 3, 6 - i * 1.3, wall, 0); put('box', s * (W + 5), 3.6 + i * 3, -W - 4, 7.6 - i * 1.4, 0.4, 7.6 - i * 1.4, tile, 0); }
    return;
  }
  // бамбук за стенами
  for (let i = 0; i < (room.theme === 'grove' ? 170 : 90); i++) {
    const side = i % 3, o = (rnd() - 0.5) * 34, d = W + 1.6 + rnd() * 6;
    const x = side === 0 ? -d : side === 1 ? d : (Math.abs(o) < 8 ? Math.sign(o || 1) * (8.5 + rnd() * 8) : o);
    const z = side === 2 ? -d : o, h = 4 + rnd() * 3.4, g = 0.34 + rnd() * 0.2;
    put('cyl', x, h / 2, z, 0.17, h, 0.17, [0.2, g, 0.18], 0);
    for (let k = 0; k < 3; k++) put('sph', x + (rnd() - 0.5) * 0.9, h * (0.72 + k * 0.13), z + (rnd() - 0.5) * 0.9, 1.1, 0.35, 0.8, [0.14, g * 0.9, 0.17], 0, rnd() * TAU);
  }
}
