// Двор храма: размеры и препятствия (для логики) и вид (для отрисовки).
import { makeRng, TAU } from './math.js';

export const HALF = 13;                       // двор — квадрат от −HALF до HALF
export const COLLIDERS = [                    // круглые препятствия {x, z, r}
  { x: -8.5, z: -7.5, r: 0.8 },               // сакура
  { x: 3, z: -8, r: 0.5 }, { x: -3, z: -8, r: 0.5 },
  { x: 3, z: 0, r: 0.5 }, { x: -3, z: 0, r: 0.5 },
  { x: 3, z: 8, r: 0.5 }, { x: -3, z: 8, r: 0.5 },
  { x: 8.6, z: -5.4, r: 1.25 }, { x: 10.2, z: -4.2, r: 0.8 },   // камни сада
  { x: -9, z: 7.4, r: 1 },
];
const LANTERNS = COLLIDERS.slice(1, 7);
/** Тёплый свет фонарей: [x, y, z, r, g, b]. */
export const LIGHTS = LANTERNS.map((l) => [l.x, 1.5, l.z, 1.0, 0.5, 0.16]);

/** Собирает неподвижный мир: put(форма, x, y, z, sx, sy, sz, цвет, свечение, поворот). */
export function buildLevel(put) {
  const rnd = makeRng(7);
  put('box', 0, -0.5, 0, 80, 1, 80, [1, 1, 1], 2);            // земля: узор рисует шейдер

  // стены двора с черепичными крышами
  const wall = [0.6, 0.56, 0.5], tile = [0.17, 0.2, 0.3], wood = [0.34, 0.17, 0.11];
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
  const stone = [0.46, 0.47, 0.52];
  for (const l of LANTERNS) {
    put('box', l.x, 0.14, l.z, 0.8, 0.28, 0.8, stone, 0);
    put('cyl', l.x, 0.65, l.z, 0.3, 0.9, 0.3, stone, 0);
    put('box', l.x, 1.15, l.z, 0.64, 0.14, 0.64, stone, 0);
    put('box', l.x, 1.42, l.z, 0.42, 0.42, 0.42, [1, 0.72, 0.3], 1);
    put('cone', l.x, 1.86, l.z, 1.05, 0.5, 1.05, stone, 0);
  }

  // сакура
  const bark = [0.3, 0.19, 0.17], [t] = COLLIDERS;
  put('cyl', t.x, 1.3, t.z, 0.75, 2.6, 0.75, bark, 0);
  put('cyl', t.x + 0.7, 2.9, t.z + 0.2, 0.34, 2, 0.34, bark, 0, 0, 0.7);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 0.4 + Math.sqrt(i / 16) * 2.3, s = 1.5 + rnd() * 1.1;
    put('sph', t.x + Math.cos(a) * r, 3.6 + rnd() * 1.1 - r * 0.2, t.z + Math.sin(a) * r, s, s * 0.7, s, [0.96, 0.5 + rnd() * 0.14, 0.68], 0.12);
  }

  // камни сада
  for (const c of COLLIDERS.slice(7)) put('sph', c.x, 0.25, c.z, c.r * 2.1, c.r * 1.7, c.r * 1.8, stone, 0, rnd() * 3);

  // бамбук за стенами
  for (let i = 0; i < 90; i++) {
    const side = i % 3, o = (rnd() - 0.5) * 34, d = W + 1.6 + rnd() * 6;
    const x = side === 0 ? -d : side === 1 ? d : (Math.abs(o) < 8 ? Math.sign(o || 1) * (8.5 + rnd() * 8) : o);
    const z = side === 2 ? -d : o, h = 4 + rnd() * 3.4, g = 0.34 + rnd() * 0.2;
    put('cyl', x, h / 2, z, 0.17, h, 0.17, [0.2, g, 0.18], 0);
    for (let k = 0; k < 3; k++) put('sph', x + (rnd() - 0.5) * 0.9, h * (0.72 + k * 0.13), z + (rnd() - 0.5) * 0.9, 1.1, 0.35, 0.8, [0.14, g * 0.9, 0.17], 0, rnd() * TAU);
  }
}
