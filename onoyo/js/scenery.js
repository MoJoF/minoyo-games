// Постройки, деревья и мелочи мест истории: где о них спотыкаются (solidOf) и как они выглядят (buildPlace, drawMark).
// Предмет — [вид, x, z, размеры и поворот…]; put(форма, x, y, z, sx, sy, sz, цвет, свечение, поворот, наклон).
import { makeRng, TAU } from './math.js';
import { wallsOf } from './homes.js';
import { drawInside, thingsOf } from './indoor.js';
import { SUMMER, drawFest, ram } from './festdraw.js';
import { WINTER, drawSleigh, festive, gift, horse, longTable } from './winter.js';

const C = {
  wood: [0.36, 0.22, 0.14], dark: [0.2, 0.15, 0.13], char: [0.13, 0.12, 0.14], plaster: [0.62, 0.58, 0.5], tile: [0.2, 0.23, 0.34], thatch: [0.54, 0.44, 0.25], stone: [0.46, 0.47, 0.52], red: [0.8, 0.13, 0.09],
  flame: [1, 0.55, 0.15], glow: [1, 0.78, 0.4], paper: [0.95, 0.86, 0.66], rope: [0.7, 0.58, 0.36], bark: [0.3, 0.2, 0.16], leaf: [0.17, 0.42, 0.2], iron: [0.3, 0.32, 0.38], bronze: [0.32, 0.46, 0.38],
};
const box = (x, z, w, d) => ({ x, z, hx: w / 2, hz: d / 2 }), ring = (x, z, r) => ({ x, z, r });
/** Стена вдоль x (rot = 0) или вдоль z (rot = 1). */
const beam = (x, z, len, thick, rot) => (rot ? box(x, z, thick, len) : box(x, z, len, thick));

/** Препятствия предмета: круги {x, z, r} и прямоугольники {x, z, hx, hz}. low — через него летят стрелы. */
export function solidOf([k, x, z, a, b, c]) {
  switch (k) {
    case 'wall': return [beam(x, z, a, 0.9, b)];
    case 'fence': return [{ ...beam(x, z, a, 0.4, b), low: true }];
    case 'hedge': return [{ ...beam(x, z, a, 1.5, b), low: true }];
    case 'gate': return b ? [ring(x, z - a / 2, 0.6), ring(x, z + a / 2, 0.6)] : [ring(x - a / 2, z, 0.6), ring(x + a / 2, z, 0.6)];
    case 'torii': return a ? [ring(x, z - 2.3, 0.35), ring(x, z + 2.3, 0.35)] : [ring(x - 2.3, z, 0.35), ring(x + 2.3, z, 0.35)];
    case 'house': case 'shed': case 'hut': return [box(x, z, a, b)];
    case 'home': return wallsOf(x, z, c, thingsOf(c.set));   // c — устройство дома, см. homes.js
    case 'hall': return [box(x, z, a, b)];
    case 'forge': return [box(x, z - b * 0.3, a, b * 0.4), ...[-1, -0.08, 1].map((s) => ring(x + s * (a / 2 - 0.15), z + b * 0.12, 0.25)), ring(x - 1.6, z + b * 0.3, 0.5), ring(x + 0.6, z + b * 0.33, 0.45), ring(x + 2.5, z + b * 0.3, 0.45), box(x + a / 2 + 0.55, z + 0.9, 1, 1.2)];
    case 'ruin': return [box(x, z - b / 2, a, 0.7), box(x - a / 2, z, 0.7, b), box(x + a * 0.2, z + b / 2, a * 0.3, 0.7), ring(x + a / 2, z - b * 0.28, 0.35), ring(x + a / 2, z + b * 0.4, 0.35), ring(x - 0.6, z - 0.4, 0.9), ring(x + a * 0.2, z - b * 0.2, 0.7)];
    case 'pavilion': return [-1, 1].flatMap((i) => [ring(x + i * a / 2, z - a / 2, 0.3), ring(x + i * a / 2, z + a / 2, 0.3)]);
    case 'bridge': case 'arch': return c ? [{ ...box(x, z - b / 2, a, 0.35), low: true }, { ...box(x, z + b / 2, a, 0.35), low: true }] : [{ ...box(x - b / 2, z, 0.35, a), low: true }, { ...box(x + b / 2, z, 0.35, a), low: true }];
    case 'beacon': return [ring(x, z, 1.35)];
    case 'well': return [{ ...ring(x, z, 1.05), low: true }];
    case 'rock': return [ring(x, z, a)]; case 'crag': return [ring(x, z, a * 0.85)];
    case 'lone': return [ring(x, z, 0.9)];
    case 'tent': return [ring(x, z, 1.5)]; case 'tentlow': return [ring(x, z, 1.2)];
    case 'stall': return [box(x, z, 3.4, 1.2)]; case 'shrine': return [box(x, z, 1.8, 1.6)];
    case 'bell': return [ring(x - 1.5, z, 0.3), ring(x + 1.5, z, 0.3)];
    case 'cart': case 'boat': return [{ ...ring(x, z, 0.95), low: true }];
    case 'hay': return [ring(x, z, 0.95)]; case 'campfire': return [{ ...ring(x, z, 0.5), low: true }];
    case 'jars': return [{ ...ring(x, z, 0.7), low: true }];
    case 'bamboo': return [ring(x, z, 1)];
    case 'willow': case 'cherry': case 'maple': case 'wisteria': case 'twisted': case 'pine': case 'dead': return [ring(x, z, 0.5)];
    case 'lamp': case 'tomb': case 'stoneman': case 'stump': return [ring(x, z, 0.45)];
    case 'store': case 'lodge': return [box(x, z, a, b)];
    case 'crate': return [{ ...box(x, z, 2, 1.4), low: true }]; case 'net': return [{ ...beam(x, z, a, 0.4, b), low: true }];
    case 'menhir': return [ring(x, z, a)]; case 'drift': return [{ ...ring(x, z, a * 0.62), low: true }]; case 'cairn': case 'drum': return [ring(x, z, k === 'drum' ? 0.8 : 0.55)];
    case 'pyre': return [{ ...ring(x, z, 1), low: true }]; case 'sled': case 'nanny': return [{ ...ring(x, z, k === 'sled' ? 0.8 : 0.4), low: true }];
    case 'stage': return [box(x, z, a, 5)]; case 'screen': return [beam(x, z, a, 0.6, b)]; case 'viewer': return [{ ...ring(x, z, 0.5), low: true }]; case 'poster': return [ring(x, z, 0.35)];
    case 'garland': return b ? [ring(x, z - a / 2, 0.2), ring(x, z + a / 2, 0.2)] : [ring(x - a / 2, z, 0.2), ring(x + a / 2, z, 0.2)];
    case 'keep': return [box(x, z, a, b)]; case 'roof': return [-1, 1].flatMap((i) => [ring(x + i * a / 2, z - b / 2, 0.3), ring(x + i * a / 2, z + b / 2, 0.3)]);
    // дополнения и новые уголки
    case 'mill': return [box(x, z, 7, 6), { ...box(x + 5, z, 1.4, 5), low: true }]; case 'villa': return [box(x, z, a, b)]; case 'palace': return [box(x, z, a, b)]; case 'tower': return [ring(x, z, a)];
    case 'awning': return [-1, 1].flatMap((i) => [ring(x + i * a / 2, z - b / 2, 0.22), ring(x + i * a / 2, z + b / 2, 0.22)]); case 'salt': return [{ ...ring(x, z, a * 0.8), low: true }];
    case 'parasol': case 'cairnlit': return [ring(x, z, 0.3)]; case 'tub': return [{ ...ring(x, z, 1), low: true }]; case 'blades': return [{ ...ring(x, z, 0.8), low: true }]; case 'bench': return [{ ...box(x, z, a, 0.8), low: true }];
    case 'straw': return [ring(x, z, 0.3)]; case 'goose': return [{ ...ring(x, z, 0.3), low: true }];
    // дороги: доска объявлений, алтарь, дверь без дома
    case 'notice': return [Math.abs(Math.sin(a)) > 0.5 ? box(x, z, 0.5, 2.8) : box(x, z, 2.8, 0.5)]; case 'jizo': return [ring(x, z, 0.6)]; case 'door': return [box(x, z, 2.2, 0.5)];
    default: { const F = WINTER.solid[k] || SUMMER.solid[k]; return F ? F(x, z, a, b, c) : []; }
  }
}

const tone = (c, k) => c.map((v) => Math.min(1, v * k));
/** Местные координаты предмета, повёрнутого на rot. */
const turned = (put, x, z, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return (shape, dx, y, dz, sx, sy, sz, col, em = 0, r = 0, tilt = 0) => put(shape, x + dx * c + dz * s, y, z - dx * s + dz * c, sx, sy, sz, col, em, rot + r, tilt); };
/** Двускатная крыша: конёк вдоль z местных координат. */
function gable(p, w, d, y, h, col, lap = 1) {
  const run = w / 2 + lap, a = Math.atan2(h, run), len = Math.hypot(run, h) + 0.1;
  for (const s of [-1, 1]) { p('box', s * run / 2, y + h / 2, 0, len, 0.3, d + lap * 2, col, 0, 0, s * a); for (let i = 0; i < 3; i++) p('box', s * run * (0.24 + i * 0.3), y + h * (0.86 - i * 0.3), 0, 0.12, 0.16, d + lap * 2 + 0.1, tone(col, 1.35), 0, 0, s * a); }
  p('box', 0, y + h + 0.1, 0, 0.5, 0.34, d + lap * 2 + 0.3, tone(col, 0.7));
}
const crown = (put, rnd, x, y, z, r, n, col, flat = 0.6, em = 0.06) => { for (let i = 0; i < n; i++) { const a = i * 2.4, q = r * Math.sqrt((i + 0.3) / n), s = r * (0.55 + rnd() * 0.35); put('sph', x + Math.cos(a) * q, y - q * 0.22 + rnd() * r * 0.3, z + Math.sin(a) * q, s, s * flat, s, tone(col, 0.8 + rnd() * 0.4), em); } };

const DRAW = {
  /** Доска объявлений: два столба, крыша, листки вразнобой. */
  notice(put, lit, rnd, x, z, rot = 0) {
    const p = turned(put, x, z, rot), g = turned(put, x, z, rot + Math.PI / 2); for (const s of [-1, 1]) p('box', s * 1.3, 1.25, 0, 0.18, 2.5, 0.18, C.wood); p('box', 0, 1.45, 0, 2.5, 1.5, 0.12, tone(C.wood, 1.35), 0.06); gable(g, 0.9, 2.9, 2.35, 0.5, C.thatch, 0.25);
    for (let i = 0; i < 8; i++) { const c = [[0.98, 0.92, 0.76], [0.92, 0.84, 0.66], [1, 0.97, 0.88]][i % 3]; p('box', (i % 4 - 1.5) * 0.58 + (rnd() - 0.5) * 0.1, i < 4 ? 1.8 : 1.14, 0.09, 0.42, 0.5 + rnd() * 0.08, 0.03, c, 0.5, 0, (rnd() - 0.5) * 0.24); for (const k of [0.1, 0, -0.1]) p('box', (i % 4 - 1.5) * 0.58, (i < 4 ? 1.8 : 1.14) + k, 0.12, 0.26, 0.03, 0.02, [0.3, 0.2, 0.2], 0.1); }
  },
  /** Придорожный Дзидзо: каменный малыш в красном нагруднике под навесом. */
  jizo(put, lit, rnd, x, z) {
    put('box', x, 0.2, z, 1.3, 0.4, 1.1, C.stone); put('tap', x, 0.85, z, 0.6, 0.95, 0.5, tone(C.stone, 1.25)); put('sph', x, 1.42, z, 0.46, 0.46, 0.44, tone(C.stone, 1.35)); put('box', x, 1.06, z + 0.24, 0.42, 0.34, 0.08, [0.92, 0.16, 0.14], 0.35); put('sph', x, 1.62, z, 0.5, 0.2, 0.48, [0.92, 0.16, 0.14], 0.3);
    for (const s of [-1, 1]) { put('box', x + s * 0.62, 1.05, z - 0.3, 0.12, 2, 0.12, C.wood); put('box', x + s * 0.09, 1.44, z + 0.21, 0.09, 0.03, 0.03, C.dark); } gable(turned(put, x, z - 0.1, Math.PI / 2), 1, 1.4, 2, 0.45, C.tile, 0.2);
  },
  /** Дверь, оставшаяся от дома. */
  door(put, lit, rnd, x, z) { for (const s of [-1, 1]) put('box', x + s * 0.95, 1.35, z, 0.26, 2.7, 0.3, C.char); put('box', x, 2.7, z, 2.6, 0.24, 0.36, C.char); put('box', x, 1.3, z, 1.66, 2.5, 0.12, [0.72, 0.4, 0.24], 0.22); for (const y of [0.6, 1.3, 2]) put('box', x, y, z, 1.7, 0.1, 0.18, C.dark); put('sph', x + 0.6, 1.25, z + 0.12, 0.14, 0.14, 0.1, C.glow, 0.5); for (let i = 0; i < 7; i++) put('box', x + (rnd() - 0.5) * 6, 0.12, z + (rnd() - 0.5) * 4 - 1, 0.5 + rnd() * 0.7, 0.24, 0.24, C.char, 0, rnd() * 3); },
  wall(put, lit, rnd, x, z, len, rot) {
    const p = turned(put, x, z, rot ? Math.PI / 2 : 0); p('box', 0, 1, 0, len, 2, 0.5, C.plaster); p('box', 0, 0.28, 0, len, 0.56, 0.64, C.stone); p('box', 0, 2.12, 0, len + 0.3, 0.24, 1.25, C.tile); p('box', 0, 2.36, 0, len + 0.3, 0.26, 0.55, tone(C.tile, 1.3));
    for (let i = 0, n = Math.round(len / 2.4); i <= n; i++) p('box', (i / n - 0.5) * len, 1.05, 0, 0.26, 2.1, 0.62, C.wood);
  },
  fence(put, lit, rnd, x, z, len, rot) { const p = turned(put, x, z, rot ? Math.PI / 2 : 0); for (const y of [0.45, 0.85]) p('box', 0, y, 0, len, 0.1, 0.1, C.wood); for (let i = 0, n = Math.round(len / 1.5); i <= n; i++) p('box', (i / n - 0.5) * len, 0.55, 0, 0.16, 1.1 + rnd() * 0.2, 0.16, C.wood); },
  hedge(put, lit, rnd, x, z, len, rot) { const p = turned(put, x, z, rot ? Math.PI / 2 : 0), n = Math.round(len / 1.1); for (let i = 0; i < n; i++) p('sph', ((i + 0.5) / n - 0.5) * len, 0.5, 0, 1.5, 1.25 + rnd() * 0.15, 1.4, tone(C.leaf, 0.75 + rnd() * 0.5)); },
  gate(put, lit, rnd, x, z, w, rot) {
    const p = turned(put, x, z, rot ? Math.PI / 2 : 0); for (const s of [-1, 1]) { p('cyl', s * w / 2, 2, 0, 0.7, 4, 0.7, C.wood); p('box', s * w / 2, 0.25, 0, 1.1, 0.5, 1.1, C.stone); p('box', s * (w / 2 - 1.5), 1.6, s * 1.4 + 0.2, 0.16, 3, 2.9, C.dark, 0, 0.2 * s); }
    p('box', 0, 3.7, 0, w + 1.6, 0.4, 0.5, C.wood); p('box', 0, 4.3, 0, w + 3, 0.34, 2.8, C.tile); p('box', 0, 4.62, 0, w + 2, 0.34, 1.7, tone(C.tile, 1.25)); p('box', 0, 4.92, 0, w + 1.2, 0.3, 0.7, C.tile);
  },
  torii(put, lit, rnd, x, z, rot) { const p = turned(put, x, z, rot ? Math.PI / 2 : 0); for (const s of [-1, 1]) { p('cyl', s * 2.3, 2, 0, 0.42, 4, 0.42, C.red, 0.05); p('cyl', s * 2.3, 0.2, 0, 0.62, 0.4, 0.62, C.tile); } p('box', 0, 3.3, 0, 5.4, 0.28, 0.28, C.red, 0.05); p('box', 0, 4.05, 0, 6.6, 0.32, 0.44, C.red, 0.05); p('box', 0, 4.28, 0, 7, 0.18, 0.6, C.tile); },
  house(put, lit, rnd, x, z, w, d) {
    const p = turned(put, x, z, Math.PI / 2), win = lit ? C.glow : [0.24, 0.25, 0.34]; put('box', x, 0.25, z, w + 0.7, 0.5, d + 0.9, C.stone); put('box', x, 1.7, z, w, 2.6, d, C.plaster);
    for (const s of [-1, 1]) for (const t of [-1, 1]) put('box', x + s * w / 2, 1.7, z + t * d / 2, 0.3, 2.7, 0.3, C.wood);
    put('box', x, 2.2, z, w + 0.12, 0.2, d + 0.12, C.wood); put('box', x, 0.62, z, w + 0.12, 0.2, d + 0.12, C.wood);
    put('box', x - w * 0.14, 1.4, z + d / 2 + 0.03, 1.5, 1.9, 0.1, C.dark); put('box', x - w * 0.14 - 0.38, 1.4, z + d / 2 + 0.07, 0.68, 1.74, 0.08, win, lit ? 0.85 : 0);
    for (const s of [-1, 1]) { put('box', x + w * 0.27, 1.62, z + s * (d / 2 + 0.03), 1.7, 0.95, 0.1, win, lit ? 0.9 : 0); for (const i of [-0.42, 0, 0.42]) put('box', x + w * 0.27 + i, 1.62, z + s * (d / 2 + 0.08), 0.08, 1, 0.06, C.dark); }
    put('box', x - w * 0.14, 0.2, z + d / 2 + 0.75, 1.8, 0.34, 0.7, C.wood); gable(p, d, w, 2.95, d * 0.42, C.thatch, 0.95);
    if (lit) { put('cyl', x - w * 0.14 + 1.1, 2.2, z + d / 2 + 0.5, 0.36, 0.5, 0.36, [1, 0.4, 0.22], 1); }
  },
  /** Дом, в который можно войти. put.part говорит main.js, что видно снаружи (h), а что — только изнутри: r — всегда, число — верх этой стены. */
  home(put, lit, rnd, x, z, w, d, H) {
    const p = turned(put, x, z, H.rot), { W, D, door, i } = H, z1 = D / 2 + (H.skin === 'lodge' ? 0.2 : 0.08); if (H.skin === 'manor') { for (const s of [-1, 1]) { p('box', 0, 0.05, s * (D / 2 + 0.65), W + 2.6, 0.1, 1.3, tone(C.wood, 1.15)); p('box', s * (W / 2 + 0.65), 0.05, 0, 1.3, 0.1, D, tone(C.wood, 1.15)); } for (let k = 0, n = Math.round(W / 1.2); k < n; k++) p('box', ((k + 0.5) / n - 0.5) * (W + 2.6), 0.11, D / 2 + 0.7, 0.05, 0.02, 1.2, C.dark); }   // веранда идёт вокруг дома и видна всегда; под сам дом не заходит, иначе закроет пол
    put.part = { i, k: 'h' }; DRAW[H.skin === 'hut' ? 'house' : H.skin](p, lit, rnd, 0, 0, W, D);
    if (H.skin === 'hut') { for (const s of [-1, 1]) for (const t of [-1, 1]) p('cyl', s * W * 0.5, 1.3, t * D * 0.5, 0.4, 2.7, 0.4, C.bark); for (let k = 0; k < 6; k++) p('cyl', W / 2 - 0.5 - (k % 3) * 0.44, 0.7 + (k > 2 ? 0.4 : 0), D / 2 + 0.5, 0.4, 0.8, 0.4, tone(C.bark, 1.2 + (k % 2) * 0.3), 0, 0, 1.57); }
    p('box', door, 1.25, z1, 1.7, 2.1, 0.14, [1, 0.62, 0.28], lit ? 0.85 : 0.5); for (const s of [-1, 1]) p('box', door + s * 0.92, 1.3, z1 + 0.04, 0.2, 2.4, 0.24, C.wood); p('box', door, 2.46, z1 + 0.04, 2.2, 0.2, 0.26, C.wood);   // открытая дверь: внутри всегда горит очаг
    for (const s of [-1, 0, 1]) p('box', door + s * 0.56, 2.02, z1 + 0.14, 0.52, 0.72, 0.05, H.cloth, 0.14); p('box', door, 0.12, z1 + 0.7, 1.9, 0.24, 0.9, C.stone); p('box', door + 1.36, 1.9, z1 + 0.3, 0.32, 0.46, 0.32, [1, 0.5, 0.26], lit ? 1 : 0.6); if (put.festive) festive(p, W, D, door, i);
    drawInside(p, H, lit, (k) => { put.part = { i, k: k === '' ? 'r' : k }; }); put.part = null;
  },
  shed(put, lit, rnd, x, z, w, d) { put('box', x, 1, z, w, 2, d, C.wood); for (let i = 0; i < 5; i++) put('box', x + (i / 4 - 0.5) * w, 1, z + d / 2 + 0.03, 0.1, 2, 0.08, C.dark); gable(turned(put, x, z, Math.PI / 2), d, w, 2, d * 0.32, C.thatch, 0.5); },
  /** Кузница: слева под навесом горн с трубой, справа — изба с занавеской, перед ними двор: наковальня, бочка с водой, точило. */
  forge(put, lit, rnd, x, z, w, d) {
    const back = z - d * 0.3, front = z + d * 0.12, brick = [0.62, 0.26, 0.17], steel = [0.75, 0.8, 0.9];
    put('box', x, 0.04, z, w + 0.4, 0.08, d + 0.2, [0.2, 0.15, 0.12]); for (let i = 0; i < 9; i++) put('box', x + (i / 8 - 0.5) * w, 0.1, z + d / 2 + 0.1, 0.8, 0.16, 0.3, tone(C.stone, 0.6 + (i % 3) * 0.12));   // двор: чёрная от угля земля, по краю камень
    // изба справа
    const hx = x + w * 0.22, hw = w * 0.56, hd = d * 0.4, wall = back + hd / 2;
    put('box', hx, 0.25, back, hw + 0.3, 0.5, hd + 0.3, C.stone); put('box', hx, 1.6, back, hw, 2.4, hd, C.plaster); for (const s of [-1, 0, 1]) put('box', hx + s * hw / 2, 1.5, wall, 0.26, 2.8, 0.26, C.wood); for (const s of [-1, 1]) for (const y of [0.62, 2.1, 2.8]) put('box', hx, y, back + s * hd / 2, hw + 0.1, 0.18, 0.16, C.wood);
    put('box', hx - hw * 0.25, 1.35, wall + 0.03, 1.5, 1.9, 0.08, C.dark); for (const s of [-1, 0, 1]) put('box', hx - hw * 0.25 + s * 0.48, 1.85, wall + 0.12, 0.44, 0.84, 0.05, [0.16, 0.24, 0.5], 0.14); put('box', hx - hw * 0.25, 1.9, wall + 0.16, 0.44, 0.12, 0.03, C.paper, 0.3); put('box', hx - hw * 0.25, 1.72, wall + 0.16, 0.1, 0.4, 0.03, C.paper, 0.3);   // на занавеске молот
    put('box', hx + hw * 0.25, 1.4, wall + 0.03, 1.5, 0.9, 0.08, lit ? C.glow : [0.24, 0.25, 0.34], lit ? 0.9 : 0); for (const s of [-0.5, -0.17, 0.17, 0.5]) put('box', hx + hw * 0.25 + s, 1.4, wall + 0.09, 0.08, 0.96, 0.05, C.dark);
    for (const k of [0, 1, 2, 3]) { put('box', x + w * 0.5 + 0.12, 1.1 + k * 0.34, back, 0.08, 0.07, 1.7 - (k % 2) * 0.4, steel, 0.12); put('box', x + w * 0.5 + 0.12, 1.1 + k * 0.34, back + 1 - (k % 2) * 0.2, 0.1, 0.1, 0.36, C.red, 0.05); }   // мечи на боковой стене
    // горн слева: кирпичный очаг, колпак и труба выше крыши
    const gx = x - w * 0.29; put('box', gx, 0.5, back, 2.5, 1, 1.9, brick); for (let i = 0; i < 10; i++) put('box', gx - 1 + (i % 5) * 0.5, 0.3 + Math.floor(i / 5) * 0.42, back + 0.97, 0.42, 0.32, 0.06, tone(brick, 0.75 + (i * 7 % 5) * 0.14)); put('box', gx, 1.04, back, 2.7, 0.14, 2.1, C.stone);
    put('box', gx, 1.14, back + 0.1, 1.7, 0.12, 1.2, [1, 0.42, 0.12], 0.95); for (let i = 0; i < 7; i++) put('sph', gx - 0.6 + (i % 4) * 0.4, 1.22, back - 0.1 + (i % 3) * 0.24, 0.34, 0.24, 0.34, i % 2 ? C.char : [1, 0.5, 0.16], i % 2 ? 0 : 0.9); put('cone', gx - 0.2, 1.6, back, 0.7, 0.9, 0.6, C.flame, 1); put('cone', gx + 0.35, 1.45, back + 0.1, 0.45, 0.6, 0.4, [1, 0.75, 0.3], 1);
    for (const s of [-1, 1]) put('box', gx + s * 1.15, 1.7, back - 0.3, 0.3, 1.3, 1.1, brick); put('box', gx, 2.45, back - 0.3, 2.5, 0.5, 1.4, tone(brick, 0.8)); put('box', gx, 3, back - 0.35, 1.7, 0.7, 1.1, brick); put('box', gx, 4.5, back - 0.4, 0.95, 3, 0.95, tone(brick, 0.9)); put('box', gx, 6.05, back - 0.4, 1.25, 0.24, 1.25, C.stone); put('box', gx, 6.2, back - 0.4, 0.6, 0.08, 0.6, [1, 0.4, 0.14], 0.8);
    put('tap', gx + 1.75, 0.9, back + 0.3, 0.7, 0.5, 1.3, [0.42, 0.26, 0.17], 0, 0.3); for (const y of [0.6, 0.9, 1.2]) put('box', gx + 1.75, y, back + 0.3, 0.74, 0.06, 1.34, C.dark, 0, 0.3);   // мехи
    // крыша на столбах: под ней горн и вход в избу
    gable(turned(put, x, (back - d * 0.2 + front) / 2, Math.PI / 2), front - back + d * 0.2, w, 2.95, d * 0.27, C.tile, 0.55);
    for (const s of [-1, -0.08, 1]) { put('cyl', x + s * (w / 2 - 0.15), 1.5, front, 0.3, 3, 0.3, C.wood); put('box', x + s * (w / 2 - 0.15), 0.12, front, 0.5, 0.24, 0.5, C.stone); } put('box', x, 2.86, front, w + 0.5, 0.24, 0.26, C.wood); for (const s of [-1, 1]) put('box', x + s * (w / 2 - 0.6), 2.5, front, 0.9, 0.12, 0.14, C.wood, 0, 0, s * 0.7);
    put('box', x + w * 0.2, 2.35, front + 0.1, 1.5, 0.62, 0.1, tone(C.wood, 1.5), 0.08); put('box', x + w * 0.2, 2.42, front + 0.17, 0.62, 0.2, 0.04, C.iron, 0.3); put('box', x + w * 0.2, 2.26, front + 0.17, 0.1, 0.3, 0.04, C.paper, 0.2);   // вывеска: молот
    if (lit) put('cyl', x + w * 0.42, 2.3, front + 0.2, 0.36, 0.5, 0.36, [1, 0.4, 0.22], 1);
    // двор
    put('cyl', x - 1.6, 0.3, z + d * 0.3, 0.76, 0.6, 0.76, C.bark); put('cyl', x - 1.6, 0.56, z + d * 0.3, 0.8, 0.06, 0.8, C.iron); put('box', x - 1.6, 0.72, z + d * 0.3, 0.5, 0.22, 0.36, C.iron); put('box', x - 1.6, 0.9, z + d * 0.3, 1.05, 0.18, 0.44, [0.62, 0.66, 0.76], 0.1); put('cone', x - 0.98, 0.9, z + d * 0.3, 0.2, 0.44, 0.2, [0.62, 0.66, 0.76], 0.1, 0, -1.57); put('box', x - 1.7, 1.04, z + d * 0.3, 0.8, 0.1, 0.16, [1, 0.5, 0.18], 1);   // наковальня и полоса железа, красная от жара
    put('cyl', x + 0.6, 0.45, z + d * 0.33, 0.86, 0.9, 0.86, tone(C.wood, 1.5)); for (const y of [0.2, 0.7]) put('cyl', x + 0.6, y, z + d * 0.33, 0.92, 0.08, 0.92, C.iron); put('cyl', x + 0.6, 0.88, z + d * 0.33, 0.7, 0.06, 0.7, [0.3, 0.62, 0.95], 0.35);   // бочка: закаливать
    put('cyl', x + 2.5, 0.7, z + d * 0.3, 0.9, 0.2, 0.9, [0.66, 0.64, 0.58], 0.05, 0, 1.57); for (const s of [-1, 1]) put('box', x + 2.5 + s * 0.26, 0.4, z + d * 0.3, 0.1, 0.8, 0.5, C.wood); put('box', x + 2.82, 0.7, z + d * 0.3, 0.4, 0.08, 0.08, C.iron);   // точило
    for (let i = 0; i < 9; i++) put('sph', x - w * 0.46 + (i % 3) * 0.3, 0.16 + (i > 5 ? 0.2 : 0), z + d * 0.42 - Math.floor((i % 6) / 3) * 0.3, 0.38, 0.32, 0.38, i % 4 ? C.char : tone(C.char, 1.7));   // уголь
    for (let i = 0; i < 9; i++) put('cyl', x + w / 2 + 0.55, 0.28 + Math.floor(i / 3) * 0.34, z + 0.5 + (i % 3) * 0.38 + (i > 5 ? 0.1 : 0), 0.34, 1, 0.34, tone(C.bark, 1.1 + (i % 3) * 0.2), 0, 0, 1.57);   // дрова
  },
  hut(put, lit, rnd, x, z, w, d) { for (const s of [-1, 1]) for (const t of [-1, 1]) put('cyl', x + s * w * 0.45, 0.6, z + t * d * 0.45, 0.26, 1.6, 0.26, C.bark); DRAW.house((...a) => put(a[0], a[1], a[2] + 0.35, ...a.slice(3)), lit, rnd, x, z, w, d); put('box', x + 1, 0.16, z - d / 2 - 0.9, 1.6, 0.24, 1.3, C.wood, 0, 0, 0.06); },
  hall(put, lit, rnd, x, z, w, d) {
    put('box', x, 1.9, z, w, 3.8, d, C.plaster); for (let i = 0; i <= 8; i++) put('box', x + (i / 8 - 0.5) * w, 1.9, z + d / 2 + 0.06, 0.32, 3.8, 0.3, C.red, 0.05);
    for (const s of [-1, 1]) for (const o of [1.4, 4, 6.8]) put('box', x + s * o, 1.8, z + d / 2 + 0.05, 1.7, 2, 0.1, lit ? C.glow : [0.24, 0.22, 0.32], lit ? 0.9 : 0);
    for (let i = 0; i < 5; i++) put('box', x, 4 + i * 0.52, z, w + 3 - i * 2.9, 0.54, d + 4 - i * 1.7, i % 2 ? tone(C.tile, 1.25) : C.tile); for (let i = 0; i < 3; i++) put('box', x, 0.15 + i * 0.16, z + d / 2 + 1.3 - i * 0.4, 6, 0.3 + i * 0.32, 0.5, C.stone);
  },
  ruin(put, lit, rnd, x, z, w, d) {   // сгорел дотла: обломки стен, обугленные столбы, провалившаяся крыша
    for (let i = 0; i < 9; i++) { const h = 0.6 + rnd() * 1.9; put('box', x + ((i + 0.5) / 9 - 0.5) * w, h / 2, z - d / 2, w / 9, h, 0.5, i % 3 ? C.char : tone(C.plaster, 0.5)); }
    for (let i = 0; i < 6; i++) { const h = 0.5 + rnd() * 2.2; put('box', x - w / 2, h / 2, z + ((i + 0.5) / 6 - 0.5) * d, 0.5, h, d / 6, i % 2 ? C.char : tone(C.plaster, 0.45)); }
    for (let i = 0; i < 3; i++) put('box', x + w * (0.1 + i * 0.1), 0.3 + rnd() * 0.3, z + d / 2, w * 0.1, 0.6 + rnd() * 0.8, 0.5, C.char);
    for (const [i, k] of [[0.5, -0.28], [0.5, 0.4]]) { put('cyl', x + i * w, 1.7, z + k * d, 0.36, 3.4, 0.36, C.char); }
    put('box', x + w * 0.18, 1.5, z - d * 0.16, 0.34, 0.34, d * 0.95, C.char, 0, 0.5, 0.35); put('box', x - w * 0.2, 1.3, z - d * 0.2, w * 0.7, 0.3, 0.3, C.char, 0, 0.35, -0.3); put('box', x + w * 0.2, 0.5, z + d * 0.1, w * 0.4, 0.26, 0.3, C.char, 0, -0.6, 0.12);
    for (let i = 0; i < 14; i++) put('box', x + (rnd() - 0.5) * w * 0.9, 0.12, z + (rnd() - 0.5) * d * 0.9, 0.3 + rnd() * 0.7, 0.2, 0.3 + rnd() * 0.5, rnd() < 0.3 ? C.tile : C.char, 0, rnd() * 3);
    put('box', x - 0.6, 0.35, z - 0.4, 1.4, 0.7, 1.4, C.stone); put('box', x - 0.6, 0.72, z - 0.4, 0.9, 0.1, 0.9, [0.9, 0.28, 0.1], lit ? 0.9 : 0.35);
  },
  pavilion(put, lit, rnd, x, z, a) { for (const i of [-1, 1]) for (const j of [-1, 1]) put('cyl', x + i * a / 2, 1.5, z + j * a / 2, 0.3, 3, 0.3, C.red, 0.05); put('box', x, 0.12, z, a + 1, 0.24, a + 1, C.wood); for (let i = 0; i < 4; i++) put('box', x, 3.1 + i * 0.4, z, a + 2.4 - i * 1.6, 0.42, a + 2.4 - i * 1.6, i % 2 ? tone(C.tile, 1.25) : C.tile); put('cyl', x, 2.6, z, 0.5, 0.6, 0.5, lit ? C.glow : C.paper, lit ? 1 : 0); },
  bridge(put, lit, rnd, x, z, len, w, along) { const p = turned(put, x, z, along ? 0 : Math.PI / 2); for (let i = 0, n = Math.round(len / 0.62); i < n; i++) p('box', ((i + 0.5) / n - 0.5) * len, 0.05, 0, 0.5, 0.14, w - 0.2, tone(C.wood, 1.1 + rnd() * 0.4)); for (const s of [-1, 1]) { p('box', 0, 0.95, s * w / 2, len, 0.12, 0.14, C.wood); p('box', 0, 0.5, s * w / 2, len, 0.08, 0.1, C.wood); for (let i = 0; i < 6; i++) p('box', (i / 5 - 0.5) * len, 0.55, s * w / 2, 0.2, 1.2, 0.2, C.wood); } },
  arch(put, lit, rnd, x, z, len, w, along) { const p = turned(put, x, z, along ? 0 : Math.PI / 2); for (let i = 0, n = Math.round(len / 0.6); i < n; i++) p('box', ((i + 0.5) / n - 0.5) * len, 0.06, 0, 0.5, 0.14, w - 0.2, [0.62, 0.16, 0.12]); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const k = (i + 0.5) / 8 - 0.5, y = 0.85 + 0.55 * Math.cos(k * 3); p('box', k * len, y, s * w / 2, len / 8 + 0.12, 0.14, 0.16, C.red, 0.06, 0, Math.sin(k * 3) * 0.32); p('box', k * len, y / 2, s * w / 2, 0.14, y, 0.14, C.red, 0.05); } },
  beacon(put, lit, rnd, x, z) {   // большой фонарь: пока погашен — тёмная громада, зажжён — виден отовсюду
    put('cyl', x, 0.2, z, 3, 0.4, 3, C.stone); put('cyl', x, 0.55, z, 2.2, 0.36, 2.2, tone(C.stone, 1.15)); put('cyl', x, 1.4, z, 0.8, 1.7, 0.8, C.stone); put('box', x, 2.3, z, 2.1, 0.26, 2.1, C.stone);
    put('box', x, 3.1, z, 1.35, 1.35, 1.35, lit ? [1, 0.86, 0.5] : [0.16, 0.17, 0.24], lit ? 1 : 0); for (const i of [-1, 1]) for (const j of [-1, 1]) put('box', x + i * 0.72, 3.1, z + j * 0.72, 0.2, 1.4, 0.2, C.dark); for (const i of [-1, 1]) { put('box', x, 3.1, z + i * 0.72, 0.12, 1.4, 0.06, C.dark); put('box', x + i * 0.72, 3.1, z, 0.06, 1.4, 0.12, C.dark); }
    for (let i = 0; i < 3; i++) put('box', x, 3.95 + i * 0.32, z, 3 - i * 0.95, 0.34, 3 - i * 0.95, i % 2 ? tone(C.tile, 1.3) : C.tile); put('sph', x, 4.95, z, 0.42, 0.5, 0.42, lit ? C.flame : C.stone, lit ? 1 : 0);
  },
  well(put, lit, rnd, x, z) { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; put('box', x + Math.sin(a) * 0.95, 0.45, z + Math.cos(a) * 0.95, 0.62, 0.9, 0.4, tone(C.stone, 0.85 + rnd() * 0.3), 0, a); } put('cyl', x, 0.75, z, 1.5, 0.06, 1.5, [0.1, 0.16, 0.3]); for (const s of [-1, 1]) put('box', x + s * 1.05, 1.5, z, 0.18, 2.2, 0.18, C.wood); gable(turned(put, x, z, Math.PI / 2), 2, 2.4, 2.5, 0.6, C.thatch, 0.25); put('cyl', x, 1.75, z, 0.34, 0.4, 0.34, C.wood); },
  bucket(put, lit, rnd, x, z) { put('cyl', x, 0.24, z, 0.5, 0.48, 0.5, C.wood); put('cyl', x, 0.47, z, 0.4, 0.04, 0.4, [0.3, 0.45, 0.7], 0.2); },
  rock(put, lit, rnd, x, z, r) { put('sph', x, r * 0.35, z, r * 2.1, r * 1.7, r * 1.8, tone(C.stone, 0.75 + rnd() * 0.4), 0, rnd() * 3); put('sph', x + r * 0.7, r * 0.2, z + r * 0.5, r, r * 0.8, r, tone(C.stone, 0.7), 0, rnd() * 3); },
  crag(put, lit, rnd, x, z, r) { for (let i = 0; i < 7; i++) { const a = i * 2.4, q = r * 0.5 * Math.sqrt(i / 7), h = r * (1.5 - i * 0.12) * (0.8 + rnd() * 0.5); put('tap', x + Math.cos(a) * q, h / 2 - 0.2, z + Math.sin(a) * q, r * (0.9 + rnd() * 0.4), h, r * (0.8 + rnd() * 0.4), tone(C.stone, 0.5 + rnd() * 0.4), 0, rnd() * 3, (rnd() - 0.5) * 0.3); } },
  lamp(put, lit, rnd, x, z) { put('box', x, 0.14, z, 0.8, 0.28, 0.8, C.stone); put('cyl', x, 0.65, z, 0.3, 0.9, 0.3, C.stone); put('box', x, 1.15, z, 0.64, 0.14, 0.64, C.stone); put('box', x, 1.42, z, 0.42, 0.42, 0.42, lit ? C.glow : [0.2, 0.22, 0.32], lit ? 1 : 0.3); put('cone', x, 1.86, z, 1.05, 0.5, 1.05, C.stone); },
  tomb(put, lit, rnd, x, z) { put('box', x, 0.12, z, 0.9, 0.24, 0.9, C.stone); put('box', x, 0.75, z, 0.46, 1.1, 0.3, tone(C.stone, 1.15), 0, 0.08); put('cyl', x + 0.35, 0.34, z + 0.45, 0.05, 0.3, 0.05, [1, 0.5, 0.3], 0.8); },
  stoneman(put, lit, rnd, x, z) { put('sph', x, 0.45, z, 1, 0.95, 0.9, tone(C.stone, 1.1)); put('sph', x, 1, z, 0.55, 0.55, 0.52, tone(C.stone, 1.15)); put('cyl', x + 0.75, 0.15, z + 0.35, 0.34, 0.3, 0.34, [0.45, 0.32, 0.26]); },
  shrine(put, lit, rnd, x, z) { put('box', x, 0.3, z, 1.8, 0.6, 1.6, C.stone); put('box', x, 1.2, z, 1.2, 1.2, 1, C.wood); put('box', x, 1.2, z + 0.52, 0.7, 0.8, 0.06, lit ? C.glow : C.dark, lit ? 0.9 : 0); gable(turned(put, x, z, Math.PI / 2), 1.2, 1.4, 1.8, 0.6, C.tile, 0.4); put('box', x, 1.72, z + 0.7, 1.5, 0.1, 0.1, C.rope, 0.2); for (const s of [-0.4, 0, 0.4]) put('box', x + s, 1.5, z + 0.72, 0.12, 0.34, 0.03, [0.95, 0.95, 0.95], 0.4); },
  tent(put, lit, rnd, x, z) { put('cone', x, 1.3, z, 3.6, 2.6, 3.6, [0.42, 0.36, 0.3]); put('box', x, 0.7, z + 1.35, 0.8, 1.4, 0.3, C.dark, 0, 0, 0); put('cyl', x, 2.8, z, 0.1, 0.8, 0.1, C.wood); },
  tentlow(put, lit, rnd, x, z) { gable(turned(put, x, z, 0.5), 2, 2.6, 0, 1.3, [0.36, 0.42, 0.34], 0.1); },
  campfire(put, lit, rnd, x, z) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; put('sph', x + Math.sin(a) * 0.55, 0.12, z + Math.cos(a) * 0.55, 0.32, 0.26, 0.32, C.stone); } for (let i = 0; i < 3; i++) put('cyl', x, 0.2, z, 0.14, 0.9, 0.14, C.bark, 0, i * 2.1, 1.25); put('cone', x, 0.6, z, 0.6, 0.95, 0.6, C.flame, 1); put('cone', x + 0.08, 0.5, z + 0.06, 0.34, 1, 0.34, [1, 0.85, 0.4], 1); },
  jars(put, lit, rnd, x, z) { for (const [i, j, s] of [[0, 0, 1], [0.62, 0.2, 0.8], [-0.2, 0.6, 0.7]]) { put('sph', x + i, 0.42 * s, z + j, 0.72 * s, 0.86 * s, 0.72 * s, [0.5, 0.3, 0.2]); put('cyl', x + i, 0.86 * s, z + j, 0.34 * s, 0.16, 0.34 * s, C.dark); } },
  cart(put, lit, rnd, x, z, rot = 0) { const p = turned(put, x, z, rot); p('box', 0, 0.75, 0, 2, 0.16, 1.1, C.wood); for (const s of [-1, 1]) { p('box', 0, 1, s * 0.52, 2, 0.4, 0.08, C.wood); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; p('box', Math.cos(a) * 0.5, 0.55 + Math.sin(a) * 0.5, s * 0.68, 0.4, 0.1, 0.1, C.dark, 0, 0, -a - Math.PI / 2); } p('box', 1.6, 0.7, s * 0.35, 1.4, 0.08, 0.08, C.wood, 0, 0, 0.18); } },
  boat(put, lit, rnd, x, z, rot = 0) { const p = turned(put, x, z, rot); for (let i = 0; i < 7; i++) { const k = i / 6 - 0.5; p('box', k * 3.6, 0.12 + k * k * 1.1, 0, 0.62, 0.3, 1.15 - k * k * 2.6, C.wood); } for (const s of [-1, 1]) p('box', 0, 0.42, s * 0.55, 2.6, 0.16, 0.1, tone(C.wood, 1.3)); p('cyl', 0.4, 0.6, 0.1, 0.07, 3.4, 0.07, C.rope, 0, 0.3, 1.35); },
  dock(put, lit, rnd, x, z) { for (let i = 0; i < 6; i++) put('box', x + i * 0.62, 0.16, z, 0.5, 0.12, 1.8, tone(C.wood, 1 + rnd() * 0.4)); for (const s of [-1, 1]) put('cyl', x - 0.2, 0.4, z + s * 0.8, 0.2, 1.4, 0.2, C.bark); },
  hay(put, lit, rnd, x, z) { put('tap', x, 0.9, z, 2, 1.8, 2, C.thatch); put('sph', x, 1.8, z, 1.3, 0.9, 1.3, tone(C.thatch, 1.15)); put('cyl', x, 2.4, z, 0.1, 0.7, 0.1, C.wood); },
  stall(put, lit, rnd, x, z) { put('box', x, 0.5, z, 3.4, 1, 1.2, C.wood); for (const s of [-1, 1]) put('box', x + s * 1.6, 1.5, z - 0.5, 0.12, 3, 0.12, C.wood); for (let i = 0; i < 6; i++) put('box', x - 1.5 + i * 0.6, 2.6, z + 0.1, 0.6, 0.1, 2, i % 2 ? [0.9, 0.86, 0.76] : [0.75, 0.2, 0.18], 0.05); for (let i = 0; i < 6; i++) put('sph', x - 1.3 + i * 0.5, 1.12, z + 0.1, 0.34, 0.28, 0.34, i % 2 ? [0.95, 0.5, 0.2] : [0.5, 0.72, 0.3], 0.1); },
  banner(put, lit, rnd, x, z) { put('cyl', x, 2.1, z, 0.1, 4.2, 0.1, C.dark); put('box', x + 0.42, 3, z, 0.76, 2, 0.05, [0.72, 0.08, 0.12], 0.12); put('box', x + 0.42, 3.2, z + 0.04, 0.3, 0.3, 0.04, [0.95, 0.85, 0.6], 0.3); },
  bell(put, lit, rnd, x, z) { for (const s of [-1, 1]) put('box', x + s * 1.5, 1.6, z, 0.3, 3.2, 0.3, C.red, 0.05); put('box', x, 3.2, z, 3.8, 0.26, 0.3, C.red, 0.05); gable(turned(put, x, z, Math.PI / 2), 1.6, 3.4, 3.4, 0.7, C.tile, 0.4); put('tap', x, 2.05, z, 1.25, 1.4, 1.25, C.bronze, 0.1); put('cyl', x, 1.38, z, 1.32, 0.16, 1.32, tone(C.bronze, 1.4), 0.15); put('sph', x, 2.75, z, 0.8, 0.5, 0.8, C.bronze, 0.1); put('cyl', x, 1.9, z + 1.5, 0.2, 1.5, 0.2, C.wood, 0, Math.PI / 2, 1.57); },
  straw(put, lit, rnd, x, z, rot) { scarecrow(put, x, z, rot ?? rnd() * 0.8 - 0.4, rnd() < 0.5); },
  goose(put, lit, rnd, x, z, rot = 0) { const p = turned(put, x, z, rot), w = [0.92, 0.92, 0.9]; p('sph', 0, 0.42, 0, 0.46, 0.42, 0.72, w, 0.15); p('cyl', 0, 0.78, 0.26, 0.13, 0.66, 0.13, w, 0.15); p('sph', 0, 1.12, 0.3, 0.22, 0.2, 0.26, w, 0.15); p('box', 0, 1.1, 0.48, 0.1, 0.07, 0.2, [1, 0.55, 0.1], 0.4); p('box', 0, 0.12, 0, 0.26, 0.24, 0.08, [1, 0.55, 0.1], 0.2); },
  cat(put, lit, rnd, x, z) { const c = [0.95, 0.52, 0.16]; put('sph', x, 0.3, z, 0.62, 0.56, 0.7, c, 0.15); put('sph', x, 0.64, z + 0.26, 0.36, 0.32, 0.34, c, 0.15); for (const s of [-1, 1]) { put('cone', x + s * 0.11, 0.85, z + 0.26, 0.13, 0.18, 0.1, c, 0.15); put('box', x + s * 0.08, 0.67, z + 0.43, 0.06, 0.05, 0.03, [0.5, 1, 0.5], 0.9); } put('cyl', x + 0.3, 0.12, z + 0.3, 0.1, 0.6, 0.1, c, 0.1, 0.4, 1.5); },
  stump(put, lit, rnd, x, z) { put('tap', x, 0.3, z, 1, 0.6, 1, C.bark); put('cyl', x, 0.61, z, 0.56, 0.04, 0.56, C.thatch); },
  // --- гавань
  store(put, lit, rnd, x, z, w, d) {   // склад: тёмные доски, большие двери, знак на стене
    put('box', x, 0.2, z, w + 0.5, 0.4, d + 0.5, C.stone); put('box', x, 1.9, z, w, 3.4, d, [0.3, 0.2, 0.15]); for (let i = 0, n = Math.round(w); i <= n; i++) put('box', x + (i / n - 0.5) * w, 1.9, z + d / 2 + 0.03, 0.12, 3.4, 0.08, i % 3 ? C.dark : C.wood);
    put('box', x, 1.4, z + d / 2 + 0.08, 2.8, 2.4, 0.1, [0.44, 0.3, 0.2]); for (const s of [-1, 1]) put('box', x + s * 0.7, 1.4, z + d / 2 + 0.14, 0.1, 2.3, 0.06, C.iron); put('cyl', x, 3, z + d / 2 + 0.12, 1, 0.08, 1, lit ? C.glow : [0.5, 0.5, 0.56], lit ? 0.6 : 0.1, 0, 0); gable(turned(put, x, z, Math.PI / 2), d, w, 3.6, d * 0.3, C.tile, 0.8);
  },
  crate(put, lit, rnd, x, z, n = 3) { for (const [i, y, j] of [[-0.5, 0.45, 0], [0.5, 0.45, 0.1], [0, 1.3, 0]].slice(0, n)) { const s = 0.85 + rnd() * 0.12, r = rnd() * 0.3 - 0.15; put('box', x + i, y, z + j, s, 0.86, s, tone(C.wood, 1.2 + rnd() * 0.5), 0, r); for (const t of [-0.3, 0.3]) put('box', x + i, y + t, z + j, s + 0.05, 0.1, s + 0.05, C.dark, 0, r); } },
  net(put, lit, rnd, x, z, len, rot) { const p = turned(put, x, z, rot ? Math.PI / 2 : 0); for (const s of [-1, 0, 1]) p('cyl', s * len / 2, 1, 0, 0.13, 2, 0.13, C.bark); for (let i = 0; i < 5; i++) p('box', 0, 0.5 + i * 0.32, 0, len, 0.03, 0.04, C.rope, 0.06); for (let i = 0, n = Math.round(len * 1.6); i <= n; i++) p('box', (i / n - 0.5) * len, 1.1, 0, 0.03, 1.4, 0.04, C.rope, 0.06, 0, (i % 2 ? 1 : -1) * 0.12); for (let i = 0; i < 4; i++) p('sph', (i / 3 - 0.5) * len * 0.8, 0.42, 0.05, 0.2, 0.2, 0.2, [0.8, 0.42, 0.2], 0.15); },
  pier(put, lit, rnd, x, z, len, w) {   // настил на сваях, доски поперёк
    const along = len >= w, n = Math.round(len / 0.62); for (let i = 0; i < n; i++) put('box', x, 0.05, z + ((i + 0.5) / n - 0.5) * len, w, 0.14, 0.5, tone(C.wood, 1.1 + rnd() * 0.45)); for (const s of [-1, 1]) for (let i = 0, m = Math.max(2, Math.round((along ? len : w) / 3)); i <= m; i++) { const q = i / m - 0.5; put('cyl', along ? x + s * w / 2 : x + q * w, 0.35, along ? z + q * len : z + s * len / 2, 0.26, 1.2, 0.26, C.bark); }
  },
  mast(put, lit, rnd, x, z) { DRAW.boat(put, lit, rnd, x, z, rnd() * 3); put('cyl', x, 2.6, z, 0.12, 5, 0.12, C.wood, 0, rnd() * 6, 0.05); put('box', x, 3.4, z, 1.9, 0.08, 0.08, C.wood, 0, 0.6); put('box', x, 2.6, z, 1.6, 1.5, 0.05, lit ? C.paper : [0.4, 0.4, 0.46], lit ? 0.12 : 0, 0.6); },
  ship(put, lit, rnd, x, z, len) {   // корабль клана: высокие борта, красный парус рёбрами
    for (let i = 0; i < 9; i++) { const k = i / 8 - 0.5, w = 4.4 * (1 - 1.9 * k * k); put('box', x, 0.9 + k * k * 3.4, z + k * len, w, 1.9, len / 8 + 0.1, i % 2 ? C.dark : tone(C.dark, 1.3)); put('box', x, 1.95 + k * k * 3.4, z + k * len, w + 0.25, 0.22, len / 8 + 0.1, C.red, 0.08); }
    put('box', x, 3, z + len * 0.32, 2.6, 1.6, 2.6, C.wood); put('box', x, 3.95, z + len * 0.32, 3.4, 0.3, 3.4, C.tile); put('box', x - 1.33, 3, z + len * 0.32, 0.06, 0.7, 1, C.glow, 0.8); put('cyl', x, 5.4, z - 0.6, 0.34, 9, 0.34, C.wood);
    for (let i = 0; i < 6; i++) { put('box', x - 0.1, 3.4 + i * 1.05, z - 0.6, 0.1, 0.95, 5.6 - Math.abs(i - 2) * 0.5, tone([0.62, 0.08, 0.1], 0.85 + (i % 2) * 0.4), 0.14); put('box', x, 3.9 + i * 1.05, z - 0.6, 0.18, 0.12, 5.9 - Math.abs(i - 2) * 0.5, C.dark); } put('cyl', x - 0.2, 6.6, z - 0.6, 0.1, 1.5, 1.5, [0.95, 0.85, 0.6], 0.4);
  },
  // --- перевал и снег
  menhir(put, lit, rnd, x, z, r) { const h = r * 1.7 + 0.9, a = rnd() * 3; put('tap', x, h / 2 - 0.1, z, r * 2, h, r * 1.5, tone(C.stone, 0.8 + rnd() * 0.3), 0, a, (rnd() - 0.5) * 0.12); put('sph', x, h - 0.12, z, r * 1.2, r * 0.36, r, [0.62, 0.68, 0.8], 0.06); put('sph', x + 0.3, 0.02, z + r * 0.8, r * 1.8, 0.34, r * 0.8, [0.42, 0.48, 0.6], 0.03); for (let i = 0; i < 3; i++) put('box', x + (i - 1) * r * 0.36, h * 0.5, z + r * 0.72, 0.06, h * 0.32, 0.05, lit ? C.glow : [0.5, 0.62, 0.8], lit ? 0.7 : 0.2, 0, (i - 1) * 0.2); },
  cairn(put, lit, rnd, x, z) { for (let i = 0; i < 5; i++) put('sph', x + (rnd() - 0.5) * 0.12, 0.2 + i * 0.27, z + (rnd() - 0.5) * 0.12, 1 - i * 0.17, 0.34, 0.86 - i * 0.14, tone(C.stone, 0.8 + rnd() * 0.5), 0, rnd() * 3); put('box', x + 0.3, 1.5, z, 0.6, 0.22, 0.03, [0.85, 0.3, 0.25], 0.2, 0.3, 0.2); },
  drift(put, lit, rnd, x, z, r) { const a = rnd() * 0.8 - 0.4; for (let i = 0; i < 4; i++) put('sph', x + i * r * 0.12, -0.05, z + i * r * 0.16, r * (2.2 - i * 0.5), r * (0.5 + i * 0.1), r * (1.3 - i * 0.24), tone([0.44, 0.5, 0.62], 0.75 + i * 0.14), 0.02, a); },
  lodge(put, lit, rnd, x, z, w, d) {   // северный дом: брёвна, крутая крыша под снегом, свет в маленьких окнах
    const snow = [0.4, 0.46, 0.6]; put('box', x, 0.2, z, w + 0.6, 0.4, d + 0.6, C.stone); for (let i = 0; i < 6; i++) put('box', x, 0.6 + i * 0.42, z, w + (i % 2) * 0.3, 0.38, d + ((i + 1) % 2) * 0.3, tone([0.4, 0.27, 0.18], 0.9 + (i % 2) * 0.25));
    put('box', x - w * 0.16, 1.4, z + d / 2 + 0.18, 1.3, 1.9, 0.1, C.dark); put('cyl', x - w * 0.16 + 0.35, 1.4, z + d / 2 + 0.26, 0.12, 0.12, 0.12, C.bronze, 0.3); for (const s of [-1, 1]) put('box', x + w * 0.26, 1.8, z + s * (d / 2 + 0.17), 1, 0.8, 0.1, lit ? C.glow : [0.24, 0.26, 0.36], lit ? 0.95 : 0.05);
    const p = turned(put, x, z, Math.PI / 2); gable(p, d, w, 2.95, d * 0.62, C.bark, 0.7); const run = d / 2 + 0.7, h = d * 0.62, a = Math.atan2(h, run); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const k = (i + 0.5) / 5; p('box', s * run * (1 - k), 2.95 + h * k + 0.2 + (i % 2) * 0.1, 0, Math.hypot(run, h) * 0.205, 0.24, w + 1.2, tone(snow, i % 2 ? 1.25 : 0.72), 0.03, 0, s * a); }
    for (const s of [-1, 1]) for (const t of [-1, 1]) p('box', t * 0.35, 2.95 + h + 0.4, s * (w / 2 + 0.7), 0.16, 1.3, 0.16, C.wood, 0, 0, t * 0.6); put('box', x + w * 0.28, 2.95 + h * 0.8, z - d * 0.12, 0.7, 1.7, 0.7, C.stone); if (lit) put('sph', x + w * 0.28, 2.95 + h + 1, z - d * 0.12, 0.7, 0.8, 0.7, [0.6, 0.62, 0.7], 0.1);
  },
  pyre(put, lit, rnd, x, z) { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; put('sph', x + Math.sin(a) * 1.15, 0.16, z + Math.cos(a) * 1.15, 0.5, 0.4, 0.5, C.stone); } for (let i = 0; i < 6; i++) put('cyl', x, 0.7, z, 0.22, 1.9, 0.22, C.bark, 0, i * 1.05, 0.6); put('cone', x, 1.2, z, 1.2, 2.1, 1.2, C.flame, 1); put('cone', x + 0.12, 0.9, z + 0.1, 0.7, 1.9, 0.7, [1, 0.85, 0.4], 1); },
  sled(put, lit, rnd, x, z, rot = 0) { const p = turned(put, x, z, rot); p('box', 0, 0.42, 0, 2, 0.1, 0.9, C.wood); for (const s of [-1, 1]) { p('box', 0, 0.1, s * 0.4, 2.3, 0.08, 0.08, C.dark); p('box', 1.2, 0.3, s * 0.4, 0.5, 0.08, 0.08, C.dark, 0, 0, 0.8); for (const t of [-0.7, 0, 0.7]) p('box', t, 0.26, s * 0.4, 0.07, 0.3, 0.07, C.wood); } p('sph', -0.3, 0.66, 0, 1, 0.5, 0.7, [0.6, 0.42, 0.3]); p('box', -0.3, 0.7, 0, 0.1, 0.54, 0.74, C.rope); },
  nanny(put, lit, rnd, x, z, rot = 0) { goat(put, x, z, rot, 0, 0, [0.62, 0.54, 0.44]); },
  // --- квартал театра
  stage(put, lit, rnd, x, z, w) {   // помост, занавес складками, крыша на столбах; гарда на цепи — находка «sun»
    put('box', x, 0.55, z, w, 1.1, 5, [0.42, 0.27, 0.17]); for (let i = 0; i < 12; i++) put('box', x + ((i + 0.5) / 12 - 0.5) * w, 0.55, z + 2.53, 0.1, 1.1, 0.06, C.dark); put('box', x, 1.12, z + 2.4, w, 0.1, 0.3, C.bronze, 0.2);
    for (let i = 0; i < 15; i++) put('cyl', x + ((i + 0.5) / 15 - 0.5) * (w - 2), 3.6, z - 1.6, 1.5, 5, 0.9, tone([0.6, 0.06, 0.1], i % 2 ? 1.25 : 0.8), 0.08); for (const s of [-1, 1]) { put('cyl', x + s * (w / 2 - 0.4), 3.4, z + 2, 0.6, 6.8, 0.6, C.red, 0.06); put('cyl', x + s * (w / 2 - 0.4), 2.2, z + 2, 0.7, 0.3, 0.7, C.glow, 0.3); }
    for (let i = 0; i < 4; i++) put('box', x, 6.6 + i * 0.5, z + 0.4, w + 2.6 - i * 3, 0.52, 6.4 - i * 1.3, i % 2 ? tone(C.tile, 1.3) : C.tile); for (let i = 0; i < 9; i++) put('cyl', x + (i / 8 - 0.5) * (w - 2), 6, z + 2.6, 0.5, 0.66, 0.5, lit ? [1, 0.36, 0.2] : [0.4, 0.12, 0.12], lit ? 0.9 : 0.15);
  },
  screen(put, lit, rnd, x, z, len, rot) { const p = turned(put, x, z, rot ? Math.PI / 2 : 0), n = Math.round(len / 2); for (let i = 0; i < n; i++) { const q = ((i + 0.5) / n - 0.5) * len, s = i % 2 ? 1 : -1; p('box', q, 1.5, 0, 2.02, 2.8, 0.1, [0.86, 0.68, 0.36], 0.08, s * 0.25); p('box', q, 1.5, 0.08, 1.4, 2, 0.05, i % 3 ? [0.2, 0.32, 0.5] : [0.62, 0.14, 0.16], 0.1, s * 0.25); p('sph', q + 0.2, 1.9, 0.1, 0.6, 0.6, 0.08, C.glow, 0.25, s * 0.25); } },
  viewer(put, lit, rnd, x, z, i = 0) {   // зритель на скамье, лицом к сцене; цепь уходит вперёд
    const c = [[0.36, 0.34, 0.5], [0.5, 0.3, 0.3], [0.3, 0.42, 0.4], [0.5, 0.44, 0.32], [0.42, 0.3, 0.46]][i % 5], h = 0.92 + rnd() * 0.16; put('box', x, 0.22, z + 0.1, 1.5, 0.16, 0.6, C.wood); for (const s of [-1, 1]) put('box', x + s * 0.6, 0.1, z + 0.1, 0.12, 0.24, 0.5, C.dark);
    put('tap', x, 0.72 * h, z, 0.86, 0.9 * h, 0.6, tone(c, lit ? 1.3 : 0.9)); put('sph', x, 1.36 * h, z - 0.05, 0.42, 0.46, 0.42, i % 3 ? [0.16, 0.13, 0.15] : [0.6, 0.6, 0.62]); if (i % 4 === 1) put('cone', x, 1.6 * h, z, 0.9, 0.3, 0.9, C.thatch); if (!lit) for (let k = 0; k < 5; k++) put('box', x + 0.3, 0.5 - k * 0.09, z - 0.5 - k * 0.24, 0.1, 0.05, 0.2, [0.75, 0.78, 0.9], 0.35, k % 2 ? 0.5 : -0.5);
  },
  drum(put, lit, rnd, x, z) { for (const s of [-1, 1]) put('box', x + s * 0.7, 0.7, z, 0.14, 1.4, 1, C.wood); put('cyl', x, 1.25, z, 1.5, 1.2, 1.5, C.red, 0.06, Math.PI / 2, 1.57); for (const s of [-1, 1]) put('cyl', x, 1.25, z + s * 0.62, 1.4, 0.06, 1.4, C.paper, 0.1, Math.PI / 2, 1.57); },
  poster(put, lit, rnd, x, z) { for (const s of [-1, 1]) put('box', x + s * 0.7, 1.3, z, 0.12, 2.6, 0.12, C.wood); put('box', x, 1.7, z, 1.3, 1.6, 0.06, C.paper, lit ? 0.3 : 0.06); put('sph', x, 1.85, z + 0.05, 0.7, 0.86, 0.06, [0.94, 0.94, 0.94], 0.2); for (const s of [-1, 1]) put('box', x + s * 0.16, 1.95, z + 0.1, 0.16, 0.06, 0.04, C.dark); put('box', x, 1.66, z + 0.1, 0.26, 0.07, 0.04, C.red, 0.3); put('box', x, 1.12, z + 0.05, 1, 0.12, 0.04, C.red, 0.2); },
  garland(put, lit, rnd, x, z, len, rot) { const p = turned(put, x, z, rot ? Math.PI / 2 : 0), n = Math.round(len / 1.3); for (const s of [-1, 1]) p('cyl', s * len / 2, 1.9, 0, 0.16, 3.8, 0.16, C.wood); for (let i = 0; i <= n; i++) { const k = i / n - 0.5, y = 3.1 + k * k * 2; p('box', k * len, y + 0.34, 0, len / n + 0.05, 0.04, 0.04, C.rope, 0.05, 0, k * 0.9 * (4 / len)); if (i && i < n) p('sph', k * len, y, 0, 0.46, 0.56, 0.46, lit ? [1, 0.4, 0.22] : [0.42, 0.14, 0.14], lit ? 0.95 : 0.12); } },
  // --- чёрный замок и дальние покои
  keep(put, lit, rnd, x, z, w, d) {   // главная башня: каменное основание и ярусы, один меньше другого
    put('box', x, 1.6, z, w + 3, 3.2, d + 3, tone(C.stone, 0.6)); for (let i = 0; i < 16; i++) put('box', x + (rnd() - 0.5) * (w + 2), 0.5 + rnd() * 2.2, z + d / 2 + 1.52, 1.6 + rnd(), 0.8, 0.14, tone(C.stone, 0.5 + rnd() * 0.5));
    for (let i = 0; i < 4; i++) {
      const k = 1 - i * 0.2, W = w * k, D = d * k, y = 3.2 + i * 3.7; put('box', x, y + 1.3, z, W, 2.6, D, [0.17, 0.15, 0.21]); put('box', x, y + 0.5, z, W + 0.1, 0.24, D + 0.1, [0.6, 0.46, 0.24], 0.1);
      for (let j = 0, n = Math.round(W / 3); j < n; j++) put('box', x + ((j + 0.5) / n - 0.5) * W, y + 1.5, z + D / 2 + 0.05, 1.1, 0.9, 0.1, lit || (i === 2 && j === 1) ? C.glow : [0.3, 0.26, 0.38], lit ? 0.9 : i === 2 && j === 1 ? 0.7 : 0.1);
      put('box', x, y + 2.8, z, W + 3, 0.4, D + 3, C.tile); put('box', x, y + 3.15, z, W + 1.6, 0.36, D + 1.6, tone(C.tile, 1.35)); for (const s of [-1, 1]) put('cone', x + s * (W / 2 + 1.4), y + 3.2, z + D / 2 + 1.3, 0.5, 0.9, 0.5, [0.7, 0.55, 0.26], 0.2);
    }
    for (const s of [-1, 1]) put('cone', x + s * w * 0.16, 18.8, z, 0.6, 1.8, 0.6, [0.95, 0.75, 0.32], 0.5);
  },
  boards(put, lit, rnd, x, z, w, d) {   // соловьиный пол: светлые доски вразбежку, у краёв тёмный брус
    const n = Math.round(w / 4), m = Math.round(d / 0.75); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) put('box', x + ((i + 0.5 + (j % 2) * 0.5 - 0.25) / n - 0.5) * w, 0.02, z + ((j + 0.5) / m - 0.5) * d, w / n - 0.12, 0.07, d / m - 0.12, tone([0.66, 0.44, 0.26], 0.8 + rnd() * 0.5), 0.04);
    for (const s of [-1, 1]) put('box', x, 0.05, z + s * (d / 2 + 0.1), w, 0.14, 0.2, C.dark);
  },
  roof(put, lit, rnd, x, z, w, d) {   // комната без передней стены: столбы, балки, перекладина; крыши нет, чтобы видеть, что внутри
    for (const i of [-1, 1]) for (const j of [-1, 1]) { put('cyl', x + i * w / 2, 1.7, z + j * d / 2, 0.34, 3.4, 0.34, C.wood); put('box', x + i * w / 2, 0.15, z + j * d / 2, 0.7, 0.3, 0.7, C.stone); }
    for (const i of [-1, 1]) put('box', x + i * w / 2, 3.4, z, 0.26, 0.26, d + 0.6, C.wood); put('box', x, 3.4, z - d / 2, w + 0.6, 0.3, 0.3, C.wood);
    for (const j of [-1, 1]) put('box', x, 0.04, z + j * d / 2, w, 0.12, 0.24, C.dark); for (const i of [-1, 1]) put('box', x + i * w / 2, 0.04, z, 0.24, 0.12, d, C.dark); put('cyl', x + w * 0.32, 2.7, z - d * 0.3, 0.5, 0.66, 0.5, lit ? C.glow : [0.5, 0.42, 0.34], lit ? 0.95 : 0.3);
  },
  // --- деревья
  // --- «Сотая свеча» и остров
  mill(put, lit, rnd, x, z) {   // мельница: дом и колесо у восточной стены
    DRAW.house(put, lit, rnd, x, z, 7, 6); const X = x + 4.9; put('cyl', X - 0.6, 2.1, z, 0.36, 2.2, 0.36, C.wood, 0, 0, 1.57); for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; put('box', X, 2.1 + Math.cos(q) * 2.1, z + Math.sin(q) * 2.1, 1.1, 0.14, 0.62, tone(C.wood, 1.3), 0, 0, 0); put('box', X, 2.1 + Math.cos(q) * 1.05, z + Math.sin(q) * 1.05, 0.12, Math.abs(Math.cos(q)) * 2 + 0.12, Math.abs(Math.sin(q)) * 2 + 0.12, C.wood); }
    put('box', X, 0.12, z, 1.5, 0.24, 5.4, C.stone);
  },
  wicks(put, lit, rnd, x, z, h) { for (let i = 0; i < 100; i++) { const [a, b, y] = wickAt(i, x, z, h); put('cyl', a, y / 2, b, 0.1, y, 0.1, C.dark); put('cyl', a, y + 0.02, b, 0.44, 0.07, 0.44, C.bronze); put('cyl', a, y + 0.25, b, 0.22, 0.42, 0.22, C.paper, 0.16); } },
  parasol(put, lit, rnd, x, z) { put('cyl', x, 1.5, z, 0.1, 3, 0.1, C.dark); put('cone', x, 2.9, z, 3.4, 0.8, 3.4, C.red, 0.12); put('cone', x, 3.02, z, 1.5, 0.62, 1.5, C.paper, 0.2); for (let i = 0; i < 8; i++) { const q = i / 8 * TAU; put('cyl', x + Math.sin(q) * 1.62, 2.44, z + Math.cos(q) * 1.62, 0.08, 0.22, 0.08, C.paper, 0.3); } },
  bench(put, lit, rnd, x, z, len) { put('box', x, 0.42, z, len, 0.12, 0.9, tone(C.wood, 1.5)); put('box', x, 0.5, z, len * 0.8, 0.05, 0.94, C.red, 0.08); for (const s of [-1, 1]) put('box', x + s * len * 0.4, 0.2, z, 0.14, 0.42, 0.7, C.dark); },
  tub(put, lit, rnd, x, z) { put('cyl', x, 0.5, z, 2, 1, 2, tone(C.wood, 1.4)); put('cyl', x, 0.98, z, 1.7, 0.08, 1.7, [0.4, 0.62, 0.8], 0.35); for (const y of [0.25, 0.75]) put('cyl', x, y, z, 2.06, 0.1, 2.06, C.iron); },
  blades(put, lit, rnd, x, z) { for (let i = 0; i < 9; i++) { const q = i * 2.4, r = 0.3 + i * 0.08; blade(put, x + Math.sin(q) * r, z + Math.cos(q) * r, 1 + rnd() * 0.4, rnd() * 6, (rnd() - 0.5) * 0.7); } },
  cairnlit(put, lit, rnd, x, z) { DRAW.cairn(put, lit, rnd, x, z); put('cyl', x, 1.62, z, 0.14, 0.3, 0.14, C.paper, 0.2); },
  villa(put, lit, rnd, x, z, w, d) {   // белый дом острова: плоские тени, соломенно-золотая крыша, синие ставни
    const p = turned(put, x, z, Math.PI / 2), white = [0.9, 0.88, 0.82]; put('box', x, 0.2, z, w + 0.6, 0.4, d + 0.8, [0.72, 0.7, 0.66]); put('box', x, 1.7, z, w, 2.8, d, white); put('box', x - w * 0.16, 1.3, z + d / 2 + 0.04, 1.4, 2, 0.1, [0.2, 0.36, 0.56]); put('box', x - w * 0.16, 2.5, z + d / 2 + 0.3, 2, 0.12, 0.7, [0.96, 0.66, 0.26], 0.1);
    for (const s of [-1, 1]) { put('box', x + w * 0.25, 1.7, z + s * (d / 2 + 0.04), 1.3, 1, 0.1, lit ? C.glow : [0.24, 0.42, 0.62], lit ? 0.8 : 0.05); for (const i of [-1, 1]) put('box', x + w * 0.25 + i * 0.95, 1.7, z + s * (d / 2 + 0.08), 0.5, 1.1, 0.08, [0.2, 0.36, 0.56]); } gable(p, d, w, 3.05, d * 0.3, [0.86, 0.62, 0.3], 0.8);
  },
  manor(put, lit, rnd, x, z, w, d) {   // большой дом в дальних покоях: все ставни закрыты, щели заклеены бумагой
    const shut = [0.3, 0.2, 0.14]; put('box', x, 1.75, z, w, 2.9, d, tone(C.plaster, 0.86));
    for (const s of [-1, 1]) { for (let i = 0, n = Math.round(w / 2); i <= n; i++) put('box', x + (i / n - 0.5) * w, 1.75, z + s * (d / 2 + 0.05), 0.24, 3, 0.22, C.wood); for (let i = 0, n = Math.round(w / 2); i < n; i++) { const X = x + ((i + 0.5) / n - 0.5) * w; if (s > 0 && Math.abs(X - x) < 1.4) continue; put('box', X, 1.5, z + s * (d / 2 + 0.04), 1.7, 2, 0.12, i % 2 ? shut : tone(shut, 1.2)); for (const y of [0.9, 1.5, 2.1]) put('box', X, y, z + s * (d / 2 + 0.12), 1.7, 0.07, 0.05, tone(shut, 0.6)); put('box', X + 0.92, 1.5, z + s * (d / 2 + 0.16), 0.12, 2, 0.03, [1, 0.8, 0.46], 0.6); }   // сквозь бумагу в щелях виден свет
      if (s > 0) for (const q of [-1, 1]) { put('cyl', x + q * 2.6, 2.66, z + d / 2 + 0.8, 0.03, 0.7, 0.03, C.rope); put('sph', x + q * 2.6, 2.1, z + d / 2 + 0.8, 0.5, 0.62, 0.5, [1, 0.56, 0.28], 0.95); }   // фонари у входа
      for (let i = 0, n = Math.round(d / 2); i < n; i++) put('box', x + s * (w / 2 + 0.04), 1.5, z + ((i + 0.5) / n - 0.5) * d, 0.12, 2, 1.7, i % 2 ? shut : tone(shut, 1.2)); }
    for (let i = 0; i < 6; i++) put('box', x, 3.4 + i * 0.5, z, w + 3 - i * 2.6, 0.54, d + 3 - i * 2.1, i % 2 ? tone(C.tile, 1.25) : C.tile); put('box', x, 6.4, z, w - 11, 0.4, 0.6, tone(C.tile, 0.7)); for (const s of [-1, 1]) put('cone', x + s * (w / 2 - 5.4), 6.7, z, 0.5, 0.9, 0.5, tone(C.tile, 0.8));
  },
  palace(put, lit, rnd, x, z, w, d) {   // дворец Полудня: белые ярусы, золотые кромки, солнечный круг
    const white = [0.94, 0.9, 0.82], gold = [1, 0.74, 0.3]; put('box', x, 0.4, z, w + 2.4, 0.8, d + 2.4, [0.74, 0.7, 0.64]); for (let i = 0; i < 3; i++) { const k = 1 - i * 0.26, y = 0.8 + i * 4; put('box', x, y + 1.6, z, w * k, 3.2, d * k, white); for (let j = 0, n = 9 - i * 2; j <= n; j++) put('box', x + (j / n - 0.5) * w * k, y + 1.6, z + d * k / 2 + 0.05, 0.24, 3.2, 0.2, gold, 0.12); for (const s of [-1, 1]) put('box', x + s * w * k * 0.27, y + 1.5, z + d * k / 2 + 0.04, w * k * 0.2, 1.8, 0.1, lit ? C.glow : [0.36, 0.56, 0.76], lit ? 0.9 : 0.12); put('box', x, y + 3.4, z, w * k + 2.6, 0.36, d * k + 2.6, [0.3, 0.46, 0.62]); put('box', x, y + 3.74, z, w * k + 1.2, 0.34, d * k + 1.2, gold, 0.1); }
    put('cyl', x, 11.4, z + d * 0.26, 3, 0.2, 3, gold, 0.7, 0, 1.57);
  },
  tower(put, lit, rnd, x, z, r) { for (let i = 0; i < 6; i++) put('cyl', x, 1 + i * 2, z, r * 2 * (1 - i * 0.07), 2, r * 2 * (1 - i * 0.07), i % 2 ? [0.92, 0.88, 0.8] : [0.82, 0.76, 0.68]); put('cyl', x, 12.2, z, r * 2, 0.4, r * 2, C.wood); put('cyl', x, 13.2, z, r * 1.1, 1.7, r * 1.1, lit ? C.glow : [0.5, 0.7, 0.86], lit ? 1 : 0.4); put('cone', x, 14.7, z, r * 1.9, 1.4, r * 1.9, [0.3, 0.46, 0.62]); put('box', x, 1.2, z + r * 0.95, 1, 2.2, 0.3, C.dark); },
  awning(put, lit, rnd, x, z, w, d) {   // навес: ткань на шестах, под ней тень
    for (const s of [-1, 1]) for (const t of [-1, 1]) put('cyl', x + s * w / 2, 1.4, z + t * d / 2, 0.13, 2.8, 0.13, C.wood); const n = 5; for (let i = 0; i < n; i++) put('box', x + ((i + 0.5) / n - 0.5) * w, 2.74 - Math.sin((i + 0.5) / n * Math.PI) * 0.3, z, w / n + 0.05, 0.07, d + 0.5, i % 2 ? [0.95, 0.9, 0.8] : [0.26, 0.46, 0.66], 0.06); put('box', x, 0.03, z, w, 0.02, d, [0.1, 0.1, 0.16]);
  },
  salt(put, lit, rnd, x, z, r) { put('cone', x, r * 0.55, z, r * 2, r * 1.2, r * 2, [0.95, 0.95, 0.96], 0.1); put('cone', x + r * 0.7, r * 0.3, z + r * 0.4, r * 1.1, r * 0.66, r * 1.1, [0.88, 0.9, 0.94], 0.08); },
  cherry(put, lit, rnd, x, z) { put('cyl', x, 1.2, z, 0.6, 2.4, 0.6, C.bark, 0, 0, 0.08); for (let i = 0; i < 4; i++) put('cyl', x + Math.sin(i * 1.7) * 0.7, 2.7, z + Math.cos(i * 1.7) * 0.7, 0.2, 1.8, 0.2, C.bark, 0, i * 1.7 - 1.57, 0.8); if (lit) crown(put, rnd, x, 3.9, z, 2.3, 15, [0.96, 0.56, 0.7], 0.65, 0.16); else for (let i = 0; i < 7; i++) put('cyl', x + Math.sin(i * 2.4) * 1.4, 3.5, z + Math.cos(i * 2.4) * 1.4, 0.09, 1.7, 0.09, C.bark, 0, i * 2.4 - 1.57, 0.6 + rnd() * 0.5); },
  maple(put, lit, rnd, x, z) { put('cyl', x, 1.4, z, 0.5, 2.8, 0.5, C.bark); crown(put, rnd, x, 3.8, z, 2.1, 13, lit ? [0.95, 0.34, 0.12] : [0.34, 0.2, 0.18], 0.7, lit ? 0.12 : 0); },
  willow(put, lit, rnd, x, z) { put('cyl', x, 1.7, z, 0.6, 3.4, 0.6, C.bark, 0, rnd() * 6, 0.14); const c = lit ? [0.45, 0.7, 0.25] : [0.2, 0.32, 0.26]; crown(put, rnd, x, 4.1, z, 1.7, 8, c, 0.6); for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 1 + rnd() * 1.3, h = 1.6 + rnd() * 1.4; put('cyl', x + Math.cos(a) * r, 3.9 - h / 2, z + Math.sin(a) * r, 0.12, h, 0.12, tone(c, 0.8 + rnd() * 0.5)); } },
  wisteria(put, lit, rnd, x, z) { put('cyl', x, 1.5, z, 0.7, 3, 0.7, C.bark, 0, rnd() * 6, 0.18); const c = lit ? [0.76, 0.5, 1] : [0.3, 0.26, 0.4]; crown(put, rnd, x, 3.9, z, 2.6, 12, tone(c, 0.8), 0.45, lit ? 0.12 : 0); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.6 + Math.sqrt(i / 26) * 2.6, h = 0.9 + rnd() * 1.1; put('cone', x + Math.cos(a) * r, 3.4 - h / 2, z + Math.sin(a) * r, 0.34, -h, 0.34, tone(c, 0.8 + rnd() * 0.5), lit ? 0.3 : 0); } },
  pine(put, lit, rnd, x, z) { const h = 5 + rnd() * 2.4; put('cyl', x, h * 0.3, z, 0.42, h * 0.6, 0.42, C.bark); for (let i = 0; i < 4; i++) put('cone', x, h * (0.42 + i * 0.17), z, 3.2 - i * 0.68, h * 0.3, 3.2 - i * 0.68, tone([0.13, 0.34, 0.2], 0.8 + i * 0.15 + rnd() * 0.15)); },
  lone(put, lit, rnd, x, z) { put('cyl', x, 2, z, 1, 4, 1, C.bark, 0, 0.4, 0.2); put('cyl', x + 1.4, 4.2, z, 0.5, 3, 0.5, C.bark, 0, 0.2, 0.9); put('cyl', x - 0.2, 4.6, z, 0.4, 2.6, 0.4, C.bark, 0, 2, 0.5); for (const [i, y, j, r] of [[2.6, 5.4, 0.4, 2], [-0.8, 6.2, 0, 2.2], [0.8, 4.6, 1.6, 1.4]]) crown(put, rnd, x + i, y, z + j, r, 8, [0.14, 0.38, 0.22], 0.35); },
  twisted(put, lit, rnd, x, z) { const a = rnd() * 6; let px = x, y = 0, pz = z; for (let i = 0; i < 4; i++) { const t = (rnd() - 0.3) * 0.9; put('cyl', px, y + 0.7, pz, 0.5 - i * 0.1, 1.6, 0.5 - i * 0.1, C.bark, 0, a + i, t); px += Math.sin(t) * Math.cos(a + i) * 1.2; pz -= Math.sin(t) * Math.sin(a + i) * 1.2; y += Math.cos(t) * 1.25; } for (let i = 0; i < 5; i++) { const q = i * 1.26 + a; put('cyl', x + Math.cos(q) * 0.7, 0.25, z + Math.sin(q) * 0.7, 0.16, 1.2, 0.16, C.bark, 0, -q, -1); } crown(put, rnd, px, y + 0.3, pz, 1.6, 7, lit ? [0.32, 0.56, 0.22] : [0.16, 0.28, 0.22], 0.4); for (let i = 0; i < 6; i++) put('cyl', px + (rnd() - 0.5) * 2.4, y - 0.7, pz + (rnd() - 0.5) * 2.4, 0.06, 1.2 + rnd(), 0.06, [0.3, 0.42, 0.28]); },
  dead(put, lit, rnd, x, z) { put('cyl', x, 1.6, z, 0.46, 3.2, 0.46, C.char, 0, 1, 0.1); for (let i = 0; i < 6; i++) put('cyl', x + Math.sin(i * 2.1) * 0.7, 2.6 + i * 0.25, z + Math.cos(i * 2.1) * 0.7, 0.12, 1.7, 0.12, C.char, 0, i * 2.1 - 1.57, 0.9); },
  bamboo(put, lit, rnd, x, z) { for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 1.1 * Math.sqrt(i / 9), h = 4 + rnd() * 3, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q; put('cyl', X, h / 2, Z, 0.17, h, 0.17, [0.28, 0.5 + rnd() * 0.12, 0.22]); for (const k of [0.75, 0.95]) put('sph', X + (rnd() - 0.5) * 0.8, h * k, Z + (rnd() - 0.5) * 0.8, 1, 0.34, 0.8, [0.18, 0.46, 0.2], 0, rnd() * TAU); } },
};
/** Коза: step — фаза шага, down — легла. */
export function goat(put, x, z, rot, step = 0, down = 0, c = [0.94, 0.94, 0.92]) {
  const p = turned(put, x, z, rot), y = 0.72 - down * 0.3, horn = [0.7, 0.6, 0.42]; p('sph', 0, y, -0.05, 0.62, 0.6, 1.1, c, 0.12); p('sph', 0, y - 0.12, 0, 0.5, 0.5, 0.8, tone(c, 0.85), 0.08); p('cyl', 0, y + 0.3, 0.46, 0.24, 0.55, 0.24, c, 0.12); p('sph', 0, y + 0.56, 0.62, 0.28, 0.27, 0.44, c, 0.14); p('cone', 0, y + 0.3, 0.76, 0.12, -0.3, 0.1, c, 0.14);
  for (const s of [-1, 1]) { p('box', s * 0.1, y + 0.62, 0.78, 0.05, 0.05, 0.05, [0.1, 0.08, 0.1]); p('box', s * 0.2, y + 0.58, 0.52, 0.2, 0.06, 0.1, c, 0.1); for (let i = 0; i < 3; i++) p('cyl', s * (0.08 + i * 0.03), y + 0.76 + i * 0.1, 0.5 - i * 0.1, 0.08 - i * 0.02, 0.16, 0.08 - i * 0.02, horn, 0.12); 
    if (down < 0.6) for (const t of [-1, 1]) p('box', s * 0.18, 0.24 - down * 0.1, t * 0.34 + Math.sin(step + (s * t > 0 ? 0 : 3.14)) * 0.12, 0.13, 0.5 - down * 0.2, 0.13, tone(c, 0.8), 0.06);
    else { p('box', s * 0.22, 0.09, 0.62, 0.14, 0.15, 0.6, tone(c, 0.82), 0.08); p('sph', s * 0.28, 0.25, -0.34, 0.34, 0.44, 0.6, tone(c, 0.92), 0.08); p('box', s * 0.36, 0.09, -0.1, 0.13, 0.15, 0.5, tone(c, 0.82), 0.08); } }   // лёжа: передние ноги вытянуты, задние подобраны
  p('box', 0, y + 0.18, -0.62, 0.1, 0.24, 0.08, c, 0.1);
}
/** Прочая живность: лиса, щенок с варежкой, корова. step — фаза шага. */
export function critter(put, kind, x, z, rot, step = 0, time = 0) {
  if (kind === 'horse') { horse(put, x, z, rot, step, time); return; } if (kind === 'shade') { strayShade(put, x, z, rot, step, time); return; } if (kind === 'ram') { ram(put, x, z, rot, step, time); return; }
  const p = turned(put, x, z, rot), leg = (s, t, h, w, c) => p('box', s, h / 2, t + Math.sin(step + (s * t > 0 ? 0 : 3.14)) * h * 0.24, w, h, w, c, 0.06);
  if (kind === 'cow') {
    const c = [0.5, 0.34, 0.24], w = [0.94, 0.92, 0.86]; p('sph', 0, 1.12, 0, 1.1, 1.1, 2.1, c, 0.08); p('sph', 0.3, 1.24, 0.3, 0.66, 0.8, 0.8, w, 0.08); p('sph', -0.34, 1.1, -0.5, 0.6, 0.76, 0.7, w, 0.08); p('sph', 0, 1.36, 1.14, 0.54, 0.6, 0.76, c, 0.1); p('sph', 0, 1.22, 1.5, 0.4, 0.34, 0.32, [0.92, 0.7, 0.66], 0.14);
    for (const s of [-1, 1]) { p('cone', s * 0.26, 1.74, 1.02, 0.12, 0.36, 0.12, w, 0.1, 0, -s * 0.5); p('sph', s * 0.4, 1.46, 0.98, 0.34, 0.14, 0.18, c, 0.08); p('box', s * 0.2, 1.46, 1.46, 0.07, 0.08, 0.06, C.dark); for (const t of [-0.62, 0.62]) leg(s * 0.32, t, 0.8, 0.24, tone(c, 0.75)); } p('cyl', 0.1 * Math.sin(time * 1.7), 1, -1.08, 0.08, 0.9, 0.08, c, 0.06, 0, 0.1); p('cyl', 0, 0.98, 1.2, 0.2, 0.22, 0.2, [0.95, 0.78, 0.36], 0.4); return;
  }
  const wolf = kind === 'wolf', fox = kind === 'fox' || wolf, c = wolf ? [0.5, 0.54, 0.64] : fox ? [1, 0.46, 0.14] : [0.17, 0.15, 0.19], w = wolf ? [0.8, 0.84, 0.92] : fox ? [0.98, 0.94, 0.88] : [0.34, 0.3, 0.36], k = wolf ? 1.3 : fox ? 1 : 0.86, wag = Math.sin(time * (fox ? 2 : 11)) * (fox ? 0.12 : 0.22);
  p('sph', 0, 0.42 * k, -0.04, 0.38 * k, 0.4 * k, 0.86 * k, c, 0.14); p('sph', 0, 0.4 * k, 0.28 * k, 0.32 * k, 0.36 * k, 0.36 * k, w, 0.14); p('sph', 0, 0.72 * k, 0.46 * k, 0.4 * k, 0.36 * k, 0.4 * k, c, 0.16); p('sph', 0, 0.67 * k, 0.68 * k, 0.19 * k, 0.17 * k, 0.34 * k, w, 0.14); p('sph', 0, 0.68 * k, 0.8 * k, 0.08, 0.08, 0.08, C.dark);
  for (const s of [-1, 1]) { if (fox) p('cone', s * 0.13 * k, 0.98 * k, 0.42 * k, 0.15 * k, 0.28 * k, 0.1 * k, c, 0.16); else p('sph', s * 0.2, 0.72 * k, 0.4 * k, 0.13, 0.32, 0.18, tone(c, 0.8), 0.1); p('sph', s * 0.1, 0.78 * k, 0.62 * k, 0.07, 0.08, 0.05, fox ? C.dark : [1, 0.84, 0.5], fox ? 0 : 0.6); for (const t of [-0.26, 0.24]) leg(s * 0.13, t * k, 0.34 * k, 0.1, fox ? [0.24, 0.14, 0.12] : tone(c, 0.9)); }
  if (fox) { p('sph', wag, 0.5 * k, -0.66 * k, 0.3, 0.3, 0.72, c, 0.16, 0, 0); p('sph', wag * 1.4, 0.54 * k, -0.98 * k, 0.2, 0.2, 0.28, w, 0.2); } else { p('sph', wag, 0.62, -0.42, 0.14, 0.34, 0.16, c, 0.1); p('sph', 0, 0.42, 0.5, 0.22, 0.26, 0.14, [0.95, 0.24, 0.2], 0.4); for (let i = 0; i < 6; i++) p('sph', Math.sin(i * 2.2) * 0.16, 0.5 + (i % 2) * 0.08, -0.26 + i * 0.1, 0.2, 0.2, 0.2, tone(c, 1.25), 0.1); }
}
/** Тень без хозяина: лежит на земле и идёт сама, вытянувшись вперёд; рваный рукав — левый. */
function strayShade(put, x, z, rot, step, time) {
  const p = turned(put, x, z, rot), k = [0.05, 0.04, 0.09], s = 0.05 * Math.sin(time * 1.1), leg = Math.sin(step) * 0.26; p('sph', 0, 0.04, 0.5, 0.7 + s, 0.05, 1.3, k); p('sph', s, 0.05, 1.4, 0.46, 0.05, 0.5, k); p('box', 0, 0.045, 0.9, 0.86, 0.04, 0.3, k);
  for (const q of [-1, 1]) { p('box', q * 0.17, 0.04, -0.4 + leg * q, 0.2, 0.04, 1, k); p('box', q * 0.5, 0.045, 0.62 - leg * q * 0.7, 0.18, 0.04, q > 0 ? 0.5 : 0.9, k, 0, 0); } for (let i = 0; i < 3; i++) p('box', 0.44 + i * 0.09, 0.045, 0.28 - (i % 2) * 0.12, 0.05, 0.04, 0.2, k);
}
const PLUMES = [[0.98, 0.95, 0.88], [0.95, 0.66, 0.26], [0.5, 0.3, 0.2], [0.9, 0.86, 0.8], [0.24, 0.22, 0.28]];
/** Курица: клюёт, бежит, хлопая крыльями, или сидит без сил. st — peck, run, sit. */
export function hen(put, x, z, rot, step, time, coat, st = 'peck') {
  const p = turned(put, x, z, rot), c = PLUMES[coat], run = st === 'run', sit = st === 'sit', y = sit ? 0.24 : 0.42 + (run ? 0.05 * Math.abs(Math.sin(step * 5)) : 0), bob = st === 'peck' ? Math.max(0, Math.sin(time * 2.1 + coat * 1.9)) ** 3 : 0, flap = run ? 0.5 + 0.5 * Math.sin(time * 26) : sit ? 0.25 + 0.1 * Math.sin(time * 9) : 0;
  p('sph', 0, y, 0, 0.44, 0.42, 0.58, c, 0.18); p('sph', 0, y + 0.12, -0.3, 0.26, 0.34, 0.26, tone(c, 0.85), 0.14); const hy = y + 0.32 - bob * 0.34, hz = 0.26 + bob * 0.14; p('cyl', 0, y + 0.16 - bob * 0.12, 0.2, 0.18, 0.3, 0.18, c, 0.18); p('sph', 0, hy, hz, 0.23, 0.23, 0.23, c, 0.22); p('cone', 0, hy - 0.01, hz + 0.15, 0.08, 0.08, 0.16, [1, 0.72, 0.2], 0.4); p('box', 0, hy + 0.14, hz, 0.05, 0.12, 0.2, [1, 0.2, 0.2], 0.55); p('sph', 0, hy - 0.12, hz + 0.09, 0.07, 0.12, 0.06, [1, 0.2, 0.2], 0.5);
  for (const s of [-1, 1]) { p('sph', s * (0.22 + flap * 0.16), y + flap * 0.16, -0.04, 0.12 + flap * 0.22, 0.26, 0.42, tone(c, 0.78), 0.14); p('sph', s * 0.08, hy + 0.03, hz + 0.09, 0.04, 0.05, 0.03, C.dark); if (!sit) p('box', s * 0.09, y / 2 - 0.08, run ? Math.sin(step * 5 + s * 1.57) * 0.16 : 0, 0.04, y - 0.12, 0.04, [1, 0.72, 0.2], 0.2); }
}
/** Телега Тобэя: едет туда, куда смотрит f; step — сколько проехала, bags — сколько мешков цело. */
export function wagon(put, x, z, f, step, bags) {
  const p = turned(put, x, z, f), jolt = 0.03 * Math.sin(step * 5); p('box', 0, 0.82 + jolt, 0, 1.3, 0.16, 2.3, tone(C.wood, 1.2), 0.05);
  for (const s of [-1, 1]) { p('box', s * 0.62, 1.04 + jolt, 0, 0.08, 0.36, 2.3, C.wood, 0.05); p('box', s * 0.5, 0.82, 1.75, 0.09, 0.09, 1.5, C.wood); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + step / 0.55; p('box', s * 0.8, 0.55 + Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0.1, 0.16, 0.34, C.dark); if (i % 2) p('box', s * 0.8, 0.55 + Math.sin(a) * 0.25, Math.cos(a) * 0.25, 0.06, 0.1, 0.1, C.rope); } }
  for (let i = 0; i < bags; i++) { p('sph', (i % 2 - 0.5) * 0.62, 1.2 + jolt + (i > 3 ? 0.42 : 0), i > 3 ? (i - 4.5) * 0.4 - 0.1 : (i >> 1) * 1 - 0.5, 0.66, 0.6, 0.86, [0.95, 0.88, 0.68], 0.2); p('box', (i % 2 - 0.5) * 0.62, 1.5 + jolt + (i > 3 ? 0.42 : 0), i > 3 ? (i - 4.5) * 0.4 - 0.1 : (i >> 1) * 1 - 0.5, 0.16, 0.12, 0.16, [0.86, 0.26, 0.2], 0.3); }
}
/** Нити с бубенцами поперёк дорог. */
export function drawThreads(put, list, time) { for (const [a, b, c, d] of list) { const len = Math.hypot(c - a, d - b), rot = Math.atan2(-(d - b), c - a), n = Math.round(len / 1.1); put('box', (a + c) / 2, 0.5, (b + d) / 2, len, 0.1, 0.1, [1, 0.36, 0.56], 1, rot); for (const [x, z] of [[a, b], [c, d]]) { put('cyl', x, 0.5, z, 0.2, 1.1, 0.2, C.wood); put('sph', x, 1.1, z, 0.3, 0.3, 0.3, [1, 0.36, 0.56], 0.8); } for (let i = 1; i < n; i++) { const k = i / n; put('sph', a + (c - a) * k, 0.4 + 0.02 * Math.sin(time * 5 + i), b + (d - b) * k, 0.26, 0.3, 0.26, [1, 0.85, 0.45], 0.7 + 0.3 * Math.sin(time * 3 + i * 1.7)); } } }
/** Пугало: крестовина, рогожа, шляпа. Под таким же прячутся чужие. */
export function scarecrow(put, x, z, rot = 0, wide = true) { const p = turned(put, x, z, rot); p('cyl', 0, 0.9, 0, 0.12, 1.8, 0.12, C.wood); p('box', 0, 1.35, 0, 1.6, 0.12, 0.12, C.wood); p('tap', 0, 1.05, 0, 0.8, 0.9, 0.5, C.thatch); for (const s of [-1, 1]) p('box', s * 0.62, 1.15, 0, 0.36, 0.5, 0.12, [0.45, 0.4, 0.42]); p('sph', 0, 1.78, 0, 0.36, 0.4, 0.36, C.paper); if (wide) p('cone', 0, 2.04, 0, 1, 0.34, 1, C.thatch); }

/** Свечи в том порядке, в каком горят: последние четыре — у входа в зал, их видно с порога. */
const WICKS = [0, 99, 3, 96]; for (let i = 0; i < 100; i++) { const k = i * 37 % 100; if (!WICKS.includes(k)) WICKS.push(k); }
/** Где стоит свеча i из ста: тремя рядами вокруг зала со стороной h, с проходом посреди южной стороны. Третье число — высота подставки. */
export function wickAt(i, x, z, h) {
  const n = WICKS[i], row = n % 3, H = h + 0.9 + row * 0.62, D = H - 4.4, L = H * 6 + D * 2; let s = Math.floor(n / 3) / 33 * L, a, b;
  if (s < D) [a, b] = [-4.4 - s, H]; else if ((s -= D) < H * 2) [a, b] = [-H, H - s]; else if ((s -= H * 2) < H * 2) [a, b] = [-H + s, -H]; else if ((s -= H * 2) < H * 2) [a, b] = [H, -H + s]; else [a, b] = [H - (s - H * 2), H];
  return [x + a, z + b, 0.5 + row * 0.36 + (n * 7 % 5) * 0.05];
}
/** Меч, воткнутый в землю. */
function blade(put, x, z, s, a, tilt) { put('box', x, 0.5 * s, z, 0.09, 1 * s, 0.03, [0.62, 0.66, 0.76], 0.12, a, tilt); const k = Math.sin(tilt) * s; put('cyl', x - k * Math.cos(a), 1.04 * s, z + k * Math.sin(a), 0.24, 0.05, 0.24, [0.6, 0.46, 0.2], 0.1, a, tilt); put('box', x - k * 1.25 * Math.cos(a), 1.26 * s, z + k * 1.25 * Math.sin(a), 0.07, 0.42 * s, 0.07, [0.26, 0.14, 0.16], 0, a, tilt); }

Object.assign(DRAW, WINTER.draw, SUMMER.draw);

const SMALL = {
  katana(put, x, z, s, a) { blade(put, x, z, s * 1.1, a, Math.sin(a * 5) * 0.32); },
  bush(put, x, z, s, a, P) { put('sph', x, 0.3 * s, z, 1.1 * s, 0.8 * s, 1 * s, tone(P.grass, 0.8 + (a % 1) * 0.5)); },
  tuft(put, x, z, s, a, P) { for (const i of [-1, 0, 1]) put('cone', x + i * 0.13 * s, 0.32 * s, z, 0.1, 0.72 * s, 0.1, tone(P.grass, 1.25), 0, a + i, i * 0.28); },
  stalk(put, x, z, s, a) { put('cyl', x, 0.75 * s, z, 0.05, 1.5 * s, 0.05, [0.55, 0.5, 0.3], 0, a, 0.1); put('sph', x + 0.16 * Math.cos(a), 1.6 * s, z - 0.16 * Math.sin(a), 0.16, 0.6, 0.16, [0.88, 0.84, 0.72], 0.12, a, 0.25); },
  reed(put, x, z, s, a) { for (const i of [0, 1, 2]) put('cyl', x + Math.sin(a + i * 2) * 0.2, 0.6 * s, z + Math.cos(a + i * 2) * 0.2, 0.06, 1.3 * s + i * 0.2, 0.06, [0.28, 0.44, 0.24], 0, a, 0.08 * i); put('cyl', x + Math.sin(a) * 0.2, 1.25 * s, z + Math.cos(a) * 0.2, 0.13, 0.36, 0.13, [0.42, 0.26, 0.16]); },
  pad(put, x, z, s, a, P, lit) { put('cyl', x, 0.03, z, 0.7 * s, 0.05, 0.7 * s, [0.2, 0.48, 0.26]); if (a > 4.6) { put('cone', x, 0.14, z, 0.34, -0.26, 0.34, lit ? [1, 0.8, 0.9] : [0.5, 0.5, 0.56], lit ? 0.35 : 0); } },
  flower(put, x, z, s, a, P, lit) { put('cyl', x, 0.16, z, 0.04, 0.32, 0.04, P.grass); put('sph', x, 0.36, z, 0.2 * s, 0.16 * s, 0.2 * s, lit ? P.bloom : [0.34, 0.34, 0.4], lit ? 0.3 : 0); },
  fern(put, x, z, s, a, P) { for (let i = 0; i < 4; i++) put('cone', x + Math.cos(a + i * 1.57) * 0.22, 0.2, z + Math.sin(a + i * 1.57) * 0.22, 0.16, 0.7 * s, 0.06, tone(P.grass, 1.1), 0, -a - i * 1.57, 0.9); },
};
const RIM = { estate: ['pine', 'dead', 'pine'], village: ['bamboo', 'maple', 'pine'], plain: ['pine', 'rock', 'maple'], garden: ['wisteria', 'pine', 'cherry'], hollow: ['crag', 'pine', 'crag'], temple: ['pine', 'cherry', 'pine'], harbor: ['pine', 'rock', 'maple'], pass: ['crag', 'crag', 'pine'], snow: ['pine', 'crag', 'pine'], theatre: ['bamboo', 'maple', 'pine'], town: ['pine', 'maple', 'pine'], castle: ['pine', 'crag', 'pine'], rooms: ['bamboo', 'cherry', 'pine'],
  inn: ['pine', 'dead', 'bamboo'], mill: ['willow', 'dead', 'pine'], bride: ['bamboo', 'cherry', 'pine'], cross: ['willow', 'dead', 'willow'], quay: ['pine', 'rock', 'maple'], tea: ['pine', 'bamboo', 'cherry'], salt: ['rock', 'crag', 'rock'], palace: ['cherry', 'pine', 'cherry'], cape: ['rock', 'pine', 'rock'], springs: ['pine', 'crag', 'maple'], swords: ['dead', 'rock', 'pine'], meadow: ['willow', 'maple', 'pine'], den: ['pine', 'maple', 'pine'], misoka: ['spruce', 'spruce', 'spruce'], slope: ['spruce', 'crag', 'spruce'], stairs: ['spruce', 'spruce', 'crag'], peak: ['crag', 'crag', 'spruce'] };

/** Собирает место целиком. */
export function buildPlace(put, room) {
  const { P, lit, half: [hx, hz] } = room, rnd = makeRng(5 + P.ground);
  put.festive = !!P.cover; put('box', 0, -0.5, 0, (hx + 40) * 2, 1, (hz + 40) * 2, [1, 1, 1], 2);
  for (const [k, ...a] of room.props) if (DRAW[k]) DRAW[k](put, lit, rnd, ...a);
  for (const [k, x, z, s, a] of room.scatter) SMALL[k](put, x, z, s, a, P, lit);
  // за краем места стоят деревья и скалы: видно, где оно кончается, а у выходов — просвет
  const rim = RIM[room.place]; if (!rim) return;
  const edge = (side, o, i) => {
    const d = 2.6 + rnd() * 4.5, x = side === 'e' ? hx + d : side === 'w' ? -hx - d : o, z = side === 'n' ? -hz - d : side === 's' ? hz + d : o;
    if (side === P.bare || P.exits.some((e) => e.side === side && Math.abs(o - e.at) < e.w + 2.4) || room.land.deep(x, z) > -0.6) return; const k = rim[i % rim.length]; DRAW[k](put, lit, rnd, x, z, k === 'crag' ? 3 + rnd() * 2 : k === 'rock' ? 1 + rnd() : undefined);
  };
  let i = 0; for (const side of ['n', 'e', 's', 'w']) { const l = side === 'n' || side === 's' ? hx : hz, gap = side === 's' ? 5.4 : 3.8; for (let o = -l - 2; o <= l + 2; o += gap) edge(side, o + rnd() * 1.6, i++); }
}

/** Находка или примета, с которой можно что-то сделать. on — для могил и фонарей: горит. */
export function drawMark(put, m, time, on, who) {
  const { x, z } = m, up = 0.1 * Math.sin(time * 2.4 + x), glint = m.clue && on ? 0 : 0.55 + 0.45 * Math.sin(time * 4 + z);   // прочитанное больше не мерцает
  switch (m.look) {
    case 'page': put('box', x, 0.7 + up, z, 0.42, 0.56, 0.03, C.paper, 0.9, time * 0.8, 0.12); for (const i of [-0.12, 0, 0.12]) put('box', x, 0.7 + up + i, z, 0.28, 0.04, 0.05, [0.3, 0.2, 0.2], 0.2, time * 0.8, 0.12); break;
    case 'iron': put('sph', x, 0.35, z, 0.8, 0.6, 0.66, [0.35, 0.42, 0.62], 0.3 + glint * 0.5, x); put('box', x, 0.5, z, 0.3, 0.3, 0.3, [0.7, 0.85, 1], glint, time * 0.4, 0.6); break;
    case 'bolt': put('cyl', x, 0.55, z, 0.07, 1.1, 0.07, [0.7, 0.75, 0.95], 0.7, 0.4, 0.4); for (const s of [0, 1]) put('box', x + 0.2, 1, z, 0.24, 0.22, 0.03, [0.6, 0.7, 1], 0.6 + glint * 0.4, 0.4 + s * 1.57, 0.4); break;
    case 'poppy': case 'lotus': case 'iris': { const w = 0.3 - 0.17 * (m.shut || 0), h = 0.24 + 0.12 * (m.shut || 0), c = m.look === 'poppy' ? [1, 0.16, 0.12] : m.look === 'lotus' ? [1, 0.9, 0.95] : [0.32, 0.4, 1]; for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3, r = i ? 0.34 : 0; put('cyl', x + Math.sin(a) * r, 0.3, z + Math.cos(a) * r, 0.05, 0.6, 0.05, C.leaf, 0.1); put(m.look === 'iris' ? 'cone' : 'sph', x + Math.sin(a) * r, 0.66, z + Math.cos(a) * r, w, h, w, c, (0.55 + glint * 0.35) * (1 - 0.7 * (m.shut || 0))); } break; }
    case 'oil': put('sph', x, 0.42, z, 0.72, 0.84, 0.72, [0.62, 0.36, 0.2], 0.15 + glint * 0.2); put('cyl', x, 0.88, z, 0.34, 0.18, 0.34, C.glow, 0.5 + glint * 0.5); break;
    case 'bar': put('box', x, 1.3, z, 0.24, 2.7, 0.24, tone(C.wood, 1.5), glint * 0.25, 0, 0.16); break;
    case 'track': for (let i = 0; i < 7; i++) { put('box', x + i * 0.75 - 2, 0.02, z + (i % 2 ? 0.16 : -0.16), 0.36, 0.04, 0.16, [0.62, 0.52, 0.42], glint * 0.3); if (i % 2) put('cyl', x + i * 0.75 - 1.8, 0.02, z + 0.55, 0.14, 0.04, 0.14, [0.7, 0.6, 0.5], glint * 0.3); } break;
    case 'hearth': put('box', x + 0.6, 0.82, z + 0.4, 0.4, 0.04, 0.3, C.paper, 0.4 + glint * 0.5, 0.5); break;
    case 'post': put('box', x, 1, z, 0.36, 2, 0.3, [0.5, 0.34, 0.22]); put('cone', x, 2.16, z, 0.6, 0.4, 0.5, [0.86, 0.92, 1], 0.12); for (let i = 0; i < 4; i++) put('box', x, 1.6 - i * 0.24, z + 0.17, 0.2, 0.09, 0.03, [1, 0.8, 0.45], 0.35 + glint * 0.5, 0, i % 2 ? 0.4 : -0.4); break;
    case 'coal': for (let i = 0; i < 4; i++) put('sph', x + Math.sin(i * 1.6) * 0.2, 0.12, z + Math.cos(i * 1.6) * 0.2, 0.24, 0.2, 0.24, [1, 0.36, 0.1], 0.6 + 0.4 * Math.sin(time * 5 + i)); break;
    case 'hearthstone': for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; put('box', x + Math.sin(a) * 0.62, 0.22, z + Math.cos(a) * 0.62, 0.5, 0.44, 0.3, tone(C.stone, 0.8 + (i % 3) * 0.2), 0, a); } if (on) { put('cone', x, 0.8, z, 0.8, 1.3 + 0.1 * Math.sin(time * 9), 0.8, C.flame, 1); put('cone', x, 0.6, z, 0.46, 1.1, 0.46, [1, 0.85, 0.4], 1); } else { put('cyl', x, 0.22, z, 0.9, 0.2, 0.9, [0.2, 0.22, 0.3], 0.1); put('sph', x, 1.3 + up, z, 0.16, 0.2, 0.16, [0.55, 0.75, 1], glint); } break;
    case 'ropes': for (let i = 0; i < 7; i++) put('cyl', x, 0.45 + i * 0.16, z, 0.7 - Math.abs(i - 3) * 0.05, 0.07, 0.62 - Math.abs(i - 3) * 0.05, C.rope, 0.2, i, 0.12); for (let i = 0; i < 6; i++) put('sph', x + Math.sin(i * 2.2) * 0.38, 0.5 + i * 0.16, z + Math.cos(i * 2.2) * 0.34, 0.12, 0.12, 0.12, [1, 0.8, 0.5], 0.4); put('sph', x, 1.52, z, 0.7, 0.16, 0.4, [0.9, 0.95, 1], 0.2); break;
    case 'mask': { const c = [[1, 0.82, 0.4], [1, 0.26, 0.2], [0.5, 0.66, 1]][m.face], g = m.gaze || 0, p = turned(put, x, z, (who ? Math.atan2(who.rx - x, who.rz - z) : 0) + (1 - g) * Math.PI);   // глядит — лицом к героине, глаза горят
      p('sph', 0, 1.05 + up, 0, 0.66, 0.84, 0.26, c, 0.45 + glint * 0.2 + g * 0.2); for (const s of [-1, 1]) p('box', s * 0.14, 1.13 + up, 0.13, 0.15, 0.07 + g * 0.05, 0.1, g > 0.5 ? [1, 1, 0.9] : C.dark, g > 0.5 ? 1 : 0, 0, s * (m.face - 1) * 0.5); p('box', 0, 0.86 + up, 0.14, 0.24, 0.07, 0.08, C.dark, 0); break; }
    case 'sun': { const y = 4.3, a = 0.5 * Math.sin(time * 0.7), X = x + a * 0.8; for (let i = 0; i < 12; i++) put('box', x + a * 0.8 * (1 - i / 12), y + 0.7 + i * 0.2, z, 0.07, 0.18, 0.07, [0.8, 0.8, 0.9], 0.5, i % 2 ? 0.8 : 0); for (let i = 0; i < 16; i++) { const q = i / 16 * TAU + time * 0.2; put('box', X + Math.cos(q) * 0.62, y + Math.sin(q) * 0.62, z, 0.3, 0.3, 0.12, [1, 0.78, 0.3], 0.95, 0, q); } for (let i = 0; i < 4; i++) { const q = i / 4 * TAU + time * 0.2; put('box', X + Math.cos(q) * 0.3, y + Math.sin(q) * 0.3, z, 0.5, 0.1, 0.1, [1, 0.88, 0.5], 1, 0, q); } break; }
    case 'herb': for (let i = 0; i < 7; i++) { const a = i * 0.9 + x, r = 0.1 + (i % 3) * 0.12; put('cone', x + Math.sin(a) * r, 0.4, z + Math.cos(a) * r, 0.16, 0.8 + (i % 2) * 0.24, 0.1, [0.66, 0.84, 0.72], 0.35 + glint * 0.4, a, 0.24); } break;
    case 'straw': scarecrow(put, x, z, x * 0.3, x < -18); if (m.label) put('box', x + 0.05, 1.2, z + 0.3, 0.34, 0.42, 0.04, C.paper, 0.5 + glint * 0.4); break;
    case 'chest': put('box', x, 0.4, z, 1.5, 0.8, 0.9, [0.4, 0.24, 0.15], 0.1); put('cyl', x, 0.82, z, 0.86, 1.5, 0.7, [0.46, 0.28, 0.17], 0.1, 0, 1.57); for (const s of [-0.5, 0, 0.5]) put('box', x + s, 0.5, z + 0.03, 0.14, 1.2, 0.96, C.iron, 0.2); put('box', x, 0.66, z + 0.5, 0.26, 0.3, 0.08, C.glow, 0.4 + glint * 0.5); break;
    case 'bed': case 'futon': {
      put('box', x, 0.12, z, 1.7, 0.24, 3, [0.86, 0.84, 0.9], 0.12); put('box', x, 0.34, z - 1.05, 0.9, 0.2, 0.42, [0.95, 0.95, 1], 0.25); if (m.look === 'futon') { put('box', x + 0.1, 0.32, z + 0.8, 1.6, 0.18, 0.9, [0.8, 0.42, 0.5], 0.15, 0.2); break; }
      const b = 0.03 * Math.sin(time * 3.4); put('sph', x, 0.36 + b, z + 0.42, 1.5, 0.62 + b * 2, 2.3, [0.84, 0.42, 0.52], 0.18); for (let i = 0; i < 5; i++) put('sph', x + Math.sin(i * 2.3) * 0.44, 0.6 + b, z + 0.2 + i * 0.26, 0.2, 0.1, 0.2, [1, 0.86, 0.7], 0.4);
      put('sph', x, 0.56, z - 0.98, 0.44, 0.4, 0.48, [0.98, 0.8, 0.72], 0.35); put('sph', x, 0.5, z - 1.12, 0.62, 0.36, 0.5, [0.16, 0.12, 0.16]); for (const s of [-1, 1]) { put('sph', x + s * 0.13, 0.62, z - 0.8, 0.12, 0.08, 0.08, [1, 0.42, 0.4], 0.6); put('cyl', x + s * 0.34, 0.4, z - 0.8, 0.13, 0.7, 0.13, [0.16, 0.12, 0.16], 0, s * 0.4, 1.4); } put('box', x, 0.74, z - 1.02, 0.4, 0.08, 0.18, [0.92, 0.96, 1], 0.4); break;
    }
    case 'sword': {   // «Рассвет» на подставке: пока спит — тлеет, как угли
      for (const s of [-1, 1]) put('box', x + s * 0.55, 0.36, z, 0.12, 0.72, 0.3, C.dark); put('box', x, 0.1, z, 1.5, 0.12, 0.4, C.wood); put('box', x + 0.28, 0.78, z, 1.7, 0.12, 0.12, [0.5, 0.08, 0.14], 0.3, 0, 0.03); put('box', x - 0.9, 0.75, z, 0.6, 0.11, 0.11, [0.95, 0.9, 0.8], 0.3); put('cyl', x - 0.58, 0.76, z, 0.36, 0.08, 0.36, [1, 0.78, 0.3], 0.95, 0, 1.57);
      for (let i = 0; i < 6; i++) { const q = (time * 0.35 + i / 6) % 1; put('sph', x - 0.58 + Math.sin(i * 2 + time) * 0.3, 0.8 + q * 1.5, z + Math.cos(i * 2 + time) * 0.24, 0.09 * (1 - q), 0.09 * (1 - q), 0.09 * (1 - q), [1, 0.76, 0.34], 1); } break;
    }
    case 'winShut': case 'winOpen': case 'winNight': {   // окно в западной стене комнаты
      const p = turned(put, x, z, m.face ?? Math.PI / 2), open = m.look !== 'winShut', sun = m.look === 'winOpen'; for (const s of [-1, 1]) p('box', s * 1.1, 1.6, 0, 0.2, 2.2, 0.3, C.wood); for (const y of [0.6, 2.7]) p('box', 0, y, 0, 2.4, 0.2, 0.34, C.wood); p('box', 0, 1.65, -0.05, 2, 1.9, 0.08, sun ? [1, 0.86, 0.52] : open ? [0.14, 0.18, 0.4] : [0.2, 0.15, 0.13], sun ? 1 : open ? 0.6 : 0);
      if (!open) { for (const k of [-0.66, 0.66]) p('box', 0, 1.65, 0.14, 2.5, 0.26, 0.1, tone(C.wood, 1.5), 0.1, 0, k); break; } for (const s of [-1, 1]) p('box', s * 1.5, 1.65, 0.36, 0.12, 1.9, 0.9, tone(C.wood, 1.3), 0.06);
      if (sun) { p('box', 0.2, 0.07, 2.3, 2.1, 0.02, 3, [1, 0.84, 0.5], 0.5, 0.12); p('sph', 0.3, 0.86, 0.2, 0.3, 0.28, 0.4, [0.6, 0.42, 0.28], 0.25); p('sph', 0.3, 1.06 + 0.02 * Math.sin(time * 9), 0.36, 0.2, 0.2, 0.2, [0.5, 0.32, 0.22], 0.25); p('cone', 0.3, 1.05, 0.52, 0.06, 0.14, 0.06, [1, 0.7, 0.2], 0.6, 0, 1.57); } else for (let i = 0; i < 6; i++) p('box', Math.sin(i * 2.4) * 0.8, 1.3 + (i % 3) * 0.4, 0.02, 0.07, 0.07, 0.04, [1, 1, 0.9], 0.6 + 0.4 * Math.sin(time * 2 + i)); break;
    }
    case 'broom': put('cyl', x, 1, z, 0.07, 1.9, 0.07, C.rope, 0.1, 0, 0.1); put('tap', x - 0.1, 0.25, z, 0.46, 0.55, 0.26, C.thatch, 0.1); put('box', x + 0.7, 0.12, z + 0.3, 0.42, 0.2, 0.34, C.paper, 0.4 + glint * 0.4, 0.4); put('sph', x + 0.7, 0.28, z + 0.3, 0.26, 0.2, 0.24, C.stone); break;
    case 'stele': put('box', x, 0.9, z, 1.1, 1.8, 0.34, tone(C.stone, 1.1)); for (let i = 0; i < 5; i++) put('box', x - 0.32 + i * 0.16, 1.05, z + 0.19, 0.06, 1 - (i % 2) * 0.2, 0.03, [0.7, 0.8, 1], 0.4 + glint * 0.4); break;
    // --- дороги
    case 'jizo': put('cyl', x, 0.1, z - 0.1, 0.5, 0.12, 0.5, C.bronze, 0.1); for (let i = 0; i < 3; i++) { const q = (time * 0.3 + i / 3) % 1; put('sph', x + Math.sin(i * 2.4 + time) * 0.16, 0.25 + q * 0.9, z - 0.1, 0.1 * (1 - q), 0.14 * (1 - q), 0.1 * (1 - q), [1, 0.8, 0.45], 1); } break;
    case 'mound': put('sph', x, 0.02, z, 1.6, 0.5, 1.3, [0.42, 0.3, 0.2], 0.08); put('cyl', x + 0.2, 0.7, z, 0.08, 1.3, 0.08, C.wood, 0.1, 0, 0.14); put('box', x + 0.32, 1.24, z, 0.44, 0.24, 0.04, [0.95, 0.24, 0.2], 0.4 + glint * 0.3, 0.2 * Math.sin(time * 3)); break;
    case 'bundle': put('sph', x, 0.34, z, 0.84, 0.66, 0.78, [0.34, 0.24, 0.6], 0.2 + glint * 0.15); for (const s of [-1, 1]) { put('cone', x + s * 0.18, 0.8, z, 0.2, 0.4, 0.14, [0.44, 0.32, 0.74], 0.25, 0, -s * 0.8); put('sph', x + s * 0.24, 0.4, z + 0.3, 0.14, 0.14, 0.08, [0.96, 0.9, 0.7], 0.5); } break;
    case 'umbrella': { const s = 0.06 * Math.sin(time * 1.3); put('cyl', x + s, 0.66, z, 0.09, 1.3, 0.09, C.wood, 0.1, 0, s); put('cone', x + s * 1.6, 1.3, z, 1.5, 0.9, 1.5, [0.8, 0.2, 0.2], 0.25); put('cone', x + s * 1.8, 1.62, z, 0.7, 0.42, 0.7, [0.96, 0.9, 0.78], 0.25); put('sph', x + s, 1.16, z + 0.42, 0.3, 0.26, 0.14, [1, 1, 0.94], 0.5); put('sph', x + s, 1.16, z + 0.5, 0.12, 0.14, 0.06, C.dark, 0); break; }
    case 'shade': { const s = 0.1 * Math.sin(time * 0.9), k = [0.03, 0.025, 0.05]; put('sph', x, 0.03, z, 0.9 + s, 0.05, 1.7, k); put('sph', x + s, 0.035, z - 1.1, 0.62, 0.05, 0.62, k); for (const q of [-1, 1]) { put('box', x + q * 0.62 + s, 0.03, z - 0.3 + q * s, 0.24, 0.04, 1, k, 0, q * 0.4); put('box', x + q * 0.24, 0.03, z + 1.1, 0.26, 0.04, 1, k, 0, q * 0.08); } break; }
    case 'hen': hen(put, x, z, m.coat * 1.4 + Math.sin(time * 0.2 + m.coat) * 0.7, 0, time, m.coat); break;
    case 'roofer': {   // Магоити сидит на крыше дома О-Кими, рядом лежит лестница; рукой машет
      const X = -11, Y = 3.3, Z = -7, wave = Math.sin(time * 3) * 0.3 * (Math.sin(time * 0.5) > 0 ? 1 : 0.15), b = [0.24, 0.42, 0.6]; put('sph', X, Y + 0.36, Z, 0.62, 0.8, 0.5, b, 0.2); put('sph', X, Y + 0.96, Z + 0.04, 0.4, 0.42, 0.4, [0.95, 0.76, 0.6], 0.2); put('sph', X, Y + 1.1, Z - 0.04, 0.44, 0.3, 0.42, C.dark, 0.05); put('sph', X, Y + 1.32, Z - 0.06, 0.16, 0.2, 0.16, C.dark, 0.05);
      for (const s of [-1, 1]) { put('box', X + s * 0.2, Y - 0.02, Z + 0.42, 0.22, 0.2, 0.8, [0.2, 0.22, 0.3], 0.1, 0, 0); put('box', X + s * 0.2, Y - 0.22, Z + 0.84, 0.18, 0.44, 0.18, [0.95, 0.76, 0.6], 0.14); } put('box', X + 0.46 + wave * 0.5, Y + 0.96, Z, 0.16, 0.76, 0.18, b, 0.2, 0, -0.35 - wave); put('sph', X + 0.62 + wave * 0.9, Y + 1.36, Z, 0.19, 0.19, 0.19, [0.95, 0.76, 0.6], 0.24); put('box', X - 0.42, Y + 0.36, Z + 0.1, 0.16, 0.66, 0.18, b, 0.2, 0, -0.2);
      for (const s of [-0.24, 0.24]) put('box', X + 2.4, Y + 0.28 + s * 0.8, Z - 0.2 - s, 2.9, 0.1, 0.1, [0.86, 0.66, 0.38], 0.2); for (let i = 0; i < 6; i++) put('box', X + 1.2 + i * 0.48, Y + 0.28, Z - 0.2, 0.08, 0.1, 0.56, [0.86, 0.66, 0.38], 0.2); break;
    }
    case 'rod': {   // удочка воткнута между досок, рядом ведро; пока её держат, леску и поплавок рисует main.js
      const [fx, fz] = m.float, a = Math.atan2(fx - x, fz - z), p = turned(put, x, z, a); for (let i = 0; i < 6; i++) p('cyl', 0, 0.5 + i * 0.34, 0.15 + i * 0.3, 0.09 - i * 0.01, 0.52, 0.09 - i * 0.01, [0.8, 0.62, 0.3], 0.2); const q = turned(put, x + 0.9, z - 0.5, 0); q('cyl', 0, 0.3, 0, 0.6, 0.6, 0.6, C.wood, 0.06); q('cyl', 0, 0.61, 0, 0.5, 0.03, 0.5, [0.3, 0.55, 0.75], 0.5); q('cyl', 0, 0.44, 0, 0.64, 0.08, 0.64, C.dark, 0.1); break;
    }
    case 'wallgap': put('box', x, 1.5, z - 0.02, 0.12, 0.62, 0.1, [1, 0.8, 0.45], 0.9 + 0.1 * Math.sin(time * 2)); for (const s of [-1, 1]) put('box', x + s * 0.34, 1.5, z - 0.03, 0.44, 0.74, 0.1, [0.4, 0.38, 0.42], 0.04); for (let i = 0; i < 3; i++) { const q = (time * 0.25 + i / 3) % 1; put('sph', x + Math.sin(i * 2 + time * 0.7) * 0.1, 1.6 + q * 0.9, z + 0.1 + q * 0.5, 0.16 + q * 0.3, 0.14 + q * 0.24, 0.16, [0.8, 0.86, 0.95], 0.4 * (1 - q)); } break;
    case 'wetstep': for (let i = 0; i < 4; i++) { const s = i % 2 ? 0.18 : -0.18, d = i * 0.52 - 0.8, w = [0.36, 0.66, 0.95]; put('sph', x - d, 0.03, z + s, 0.42, 0.05, 0.24, w, 0.35 + glint * 0.4); put('sph', x - d - 0.26, 0.03, z + s, 0.16, 0.05, 0.22, w, 0.35 + glint * 0.4); } if (m.id === 'wet0') for (const s of [-0.16, 0.16]) { put('box', x + 1.2, 0.06, z - 0.7 + s, 0.52, 0.08, 0.24, [0.72, 0.52, 0.3], 0.15); put('box', x + 1.28, 0.12, z - 0.7 + s, 0.06, 0.05, 0.24, [0.9, 0.3, 0.3], 0.3); } break;
    case 'cat': {
      const c = [[1, 0.52, 0.16], [0.13, 0.12, 0.16], [0.97, 0.96, 0.94], [0.94, 0.9, 0.84], [0.62, 0.62, 0.66]][m.coat], d = m.coat === 3 ? [0.9, 0.46, 0.16] : tone(c, 0.72), p = turned(put, x, z, who ? Math.atan2(who.rx - x, who.rz - z) : 0), tail = Math.sin(time * 1.6 + x) * 0.16;
      p('sph', 0, 0.3, -0.06, 0.4, 0.56, 0.5, c, 0.18); p('sph', 0.1, 0.42, -0.12, 0.26, 0.3, 0.3, d, 0.14); p('sph', 0, 0.68, 0.1, 0.36, 0.32, 0.32, c, 0.2); for (const s of [-1, 1]) { if (m.coat !== 4 || s > 0) p('cone', s * 0.11, 0.9, 0.08, 0.13, 0.2, 0.08, c, 0.2); p('sph', s * 0.08, 0.7, 0.25, 0.07, 0.08, 0.04, [0.6, 1, 0.5], 0.7); p('box', s * 0.1, 0.12, 0.14, 0.1, 0.24, 0.12, c, 0.18); if (m.coat === 4) p('box', s * 0.12, 0.62, 0.27, 0.18, 0.04, 0.03, [1, 1, 1], 0.6, 0, s * 0.3); }
      for (let i = 0; i < 5; i++) p('sph', 0.2 + i * 0.08 + tail * i * 0.3, 0.12 + i * i * 0.03, -0.3 - i * 0.03, 0.12, 0.12, 0.12, i % 2 ? d : c, 0.18); break;
    }
    // --- в домах: то, о чём рассказывают хозяева
    case 'catnap': { const p = turned(put, x, z, m.rot || 0), b = 0.02 * Math.sin(time * 1.4), c = [0.94, 0.9, 0.84], d = [0.9, 0.46, 0.16]; p('sph', 0, 0.42, 0, 0.62, 0.3 + b, 0.46, c, 0.16); p('sph', -0.12, 0.48 + b, 0.03, 0.28, 0.2, 0.3, d, 0.16); p('sph', 0.24, 0.46, 0.1, 0.24, 0.2, 0.22, c, 0.2); for (const s of [-1, 1]) p('cone', 0.24 + s * 0.07, 0.58, 0.08, 0.09, 0.12, 0.06, d, 0.2); for (let i = 0; i < 5; i++) p('sph', 0.28 - i * 0.12, 0.38, 0.22 + Math.sin(i * 0.8) * 0.04, 0.12, 0.1, 0.1, i % 2 ? d : c, 0.16); break; }
    case 'catring': for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.5; drawMark(put, { look: 'cat', coat: i, x: x + Math.sin(a) * 1.25, z: z + Math.cos(a) * 1.25 }, time, on, { rx: x, rz: z }); } break;
    case 'strawlie': {   // пугало под одеялом: голова на подушке, соломенные руки поверх
      const p = turned(put, x, z, m.rot || 0); p('sph', 0, 0.42, -0.72, 0.38, 0.32, 0.4, C.paper, 0.1); for (const s of [-1, 1]) { p('box', s * 0.08, 0.57, -0.7, 0.06, 0.03, 0.06, C.dark); p('box', s * 0.46, 0.46, -0.16, 0.42, 0.12, 0.14, C.thatch, 0.06, s * 0.5); } p('box', 0, 0.57, -0.6, 0.14, 0.03, 0.03, C.dark); p('cyl', 0, 0.3, 0.32, 0.86, 1.3, 0.42, [0.74, 0.16, 0.14], 0.05, 0, 1.57); for (let i = 0; i < 5; i++) p('box', -0.16 + i * 0.08, 0.4, -0.46, 0.04, 0.05, 0.24, C.thatch, 0.1, (i - 2) * 0.2); break; }
    case 'strawsit': {   // то же пугало у очага: в шапке Тасукэ и с чашкой
      const p = turned(put, x, z, (m.rot || 0) + 1.4); p('tap', 0, 0.62, 0, 0.72, 0.86, 0.5, C.thatch); for (const s of [-1, 1]) { p('box', s * 0.42, 0.72, 0.12, 0.16, 0.56, 0.16, [0.45, 0.4, 0.42], 0, 0, s * 0.3); p('cyl', s * 0.2, 0.14, 0.42, 0.2, 0.7, 0.2, C.thatch, 0, 0, 1.57); } p('sph', 0, 1.2, 0, 0.36, 0.4, 0.36, C.paper, 0.1); for (const s of [-1, 1]) p('box', s * 0.08, 1.24, 0.17, 0.05, 0.07, 0.03, C.dark); p('box', 0, 1.1, 0.17, 0.14, 0.03, 0.03, C.red); p('cyl', 0, 1.42, 0, 0.42, 0.2, 0.42, [0.2, 0.26, 0.5], 0.08); p('cyl', 0, 1.33, 0, 0.62, 0.04, 0.62, [0.14, 0.18, 0.36], 0.05); p('cyl', 0.5, 0.12, 0.5, 0.2, 0.16, 0.2, C.red, 0.2); p('sph', 0.5, 0.32 + 0.06 * Math.sin(time * 1.6), 0.5, 0.1, 0.12, 0.1, [1, 1, 1], 0.3); break; }
    // --- «Лишняя чашка»
    case 'sleigh': { const a = m.rot ?? -1.57; drawSleigh(put, x, z, a); if (m.horse) horse(put, x + Math.sin(a) * 3, z + Math.cos(a) * 3, a, 0, time); break; }
    case 'longtable': longTable(put, x, z, time, m.cold); break;
    case 'gift': gift(put, x, 0.02 + Math.max(0, up) * 0.6, z, 0.66, m.hue, x, 0.2 + glint * 0.25); break;
    case 'cups': { put('box', x, 0.5, z, 2.2, 0.12, 1.1, C.wood); for (const s of [-1, 1]) put('box', x + s * 0.9, 0.24, z, 0.12, 0.48, 0.9, C.dark); for (let i = 0; i < 12; i++) { const X = x - 0.88 + (i % 6) * 0.35, Z = z + (i > 5 ? 0.24 : -0.24), seven = i < 7; put('cyl', X, 0.64, Z, 0.17, 0.16, 0.17, seven ? [0.9, 0.24, 0.2] : C.paper, seven ? 0.3 : 0.15); if (seven) { const q = (time * 0.3 + i / 7) % 1; put('sph', X, 0.78 + q * 0.5, Z, 0.12 * (1 - q), 0.14 * (1 - q), 0.12 * (1 - q), [1, 1, 1], 0.4); } } break; }
    case 'omikuji': { put('box', x, 0.9, z, 1, 1.8, 0.8, [0.8, 0.18, 0.16], 0.12); put('box', x, 1.9, z, 1.3, 0.16, 1.1, C.dark); put('box', x, 2.02, z, 1.2, 0.12, 1, [0.8, 0.86, 0.98], 0.05); put('box', x, 1.2, z + 0.41, 0.7, 0.5, 0.04, C.paper, 0.35 + glint * 0.3); put('cyl', x, 0.7, z + 0.44, 0.16, 0.1, 0.16, C.dark, 0, 0, 0); for (let i = 0; i < 5; i++) put('box', x - 0.24 + i * 0.12, 1.2, z + 0.44, 0.04, 0.36 - (i % 2) * 0.1, 0.02, C.dark); break; }
    case 'omipine': { put('cyl', x, 1.1, z, 0.36, 2.2, 0.36, C.bark, 0, 0, 0.06); for (let i = 0; i < 4; i++) put('sph', x + Math.sin(i * 1.9) * 0.7, 2.1 + i * 0.4, z + Math.cos(i * 1.9) * 0.6, 1.9 - i * 0.26, 0.6, 1.7 - i * 0.2, [0.12, 0.34, 0.2]); for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 0.5 + (i % 5) * 0.2; put('box', x + Math.sin(a) * r, 1.6 + (i % 7) * 0.24, z + Math.cos(a) * r, 0.09, 0.3, 0.05, C.paper, 0.35 + (i === 21 ? glint * 0.4 : 0), a, 0.1 * Math.sin(time * 2 + i)); } break; }
    case 'hooks': { put('box', x, 1.7, z - 0.3, 3.4, 0.16, 0.12, C.wood); for (let i = 0; i < 12; i++) { const X = x - 1.54 + i * 0.28, last = i === 11; put('cyl', X, 1.56, z - 0.2, 0.05, 0.2, 0.05, last ? [1, 0.9, 0.5] : C.iron, last ? 0.5 + glint * 0.5 : 0.1); } for (const s of [-0.12, 0.12]) { put('sph', x + 1.3 + s, 0.12, z + 0.5, 0.16, 0.22, 0.36, [0.36, 0.22, 0.14], 0.1); } break; }
    case 'lasttrack': for (let i = 0; i < 6; i++) { const q = (time * 0.35 + i / 6) % 1; put('sph', x + Math.sin(i * 2.4) * 0.5 * q, 0.1 + q * 1.8, z + Math.cos(i * 2.4) * 0.5 * q, 0.12 * (1 - q), 0.12 * (1 - q), 0.12 * (1 - q), [0.8, 0.92, 1], 0.4 + glint * 0.5); } break;
    case 'marker7': for (let i = 0; i < 7; i++) { const h = 1.9 - i * 0.2, X = x - 3 + i * 0.86; for (let k = 0; k < 3; k++) put('cone', X, h * (0.28 + k * 0.24), z, h * (0.62 - k * 0.15), h * 0.44, h * (0.62 - k * 0.15), tone([0.1, 0.36, 0.2], 0.85 + k * 0.16)); put('sph', X, h * 1.02, z, 0.1, 0.12, 0.1, [1, 0.86, 0.5], 0.6 + 0.4 * Math.sin(time * 2 + i)); } put('sph', x + 3.1, 0.03, z, 0.7, 0.1, 0.6, [0.2, 0.14, 0.12]); break;
    // --- дополнения и новые уголки
    case 'wicks': for (let i = 0; i < on; i++) { const [a, b, y] = wickAt(i, x, z, m.h), f = 0.03 * Math.sin(time * 9 + i * 1.7); put('cone', a + f, y + 0.68, b, 0.24, 0.48 + f, 0.24, on > 4 ? [1, 0.82, 0.46] : [0.62, 0.86, 1], 1); } break;
    case 'candle': put('cyl', x, 0.45, z, 0.5, 0.9, 0.5, C.stone); put('cyl', x, 1.05, z, 0.16, 0.34, 0.16, C.paper, 0.3); put('cone', x, 1.36, z, 0.16, 0.34 + 0.04 * Math.sin(time * 9), 0.16, C.flame, 1); break;
    case 'veil': put('cyl', x, 0.6, z, 0.16, 1.2, 0.16, C.wood); put('box', x, 1.5, z, 0.7, 0.8, 0.7, on ? [1, 0.86, 0.6] : [0.3, 0.3, 0.38], on ? 1 : 0.1); put('box', x, 1.96, z, 0.9, 0.1, 0.9, C.dark); if (!on) put('sph', x, 2.3 + up, z, 0.14, 0.14, 0.14, C.glow, glint); break;
    case 'sluice': { for (const s of [-1, 1]) put('box', x + s * 0.7, 0.9, z, 0.22, 1.8, 0.22, C.wood); put('box', x, 1.8, z, 1.8, 0.2, 0.3, C.wood); put('box', x, on ? 1.35 : 0.6, z, 1.2, 0.9, 0.12, tone(C.wood, 1.6)); const c = [[0.95, 0.95, 1], [1, 0.42, 0.22], [0.36, 0.7, 0.4], [0.9, 0.8, 0.6]][m.turn]; put('box', x, on ? 1.42 : 0.68, z + 0.09, 0.5, 0.42, 0.06, c, 0.4 + glint * 0.4); if (on) put('box', x, 0.08, z, 1.1, 0.1, 1.4, [0.4, 0.7, 1], 0.7); break; }
    case 'stream': { const L = m.to; for (let k = 0; k + 3 < L.length; k += 2) { const dx = L[k + 2] - L[k], dz = L[k + 3] - L[k + 1], len = Math.hypot(dx, dz), a = Math.atan2(dx, dz), n = Math.round(len / 1.1); put('box', L[k] + dx / 2, 0.03, L[k + 1] + dz / 2, m.w, 0.05, len + 1.4, [0.08, 0.2, 0.46], 0.3, a); for (let i = 0; i < n; i++) { const q = ((i + time * 0.9) % n) / n, s = Math.sin(i * 2.4 + k) * m.w * 0.4; put('box', L[k] + dx * q + Math.cos(a) * s, 0.07, L[k + 1] + dz * q - Math.sin(a) * s, m.w * (0.12 + 0.05 * (i % 4)), 0.03, 0.14, i % 3 ? [0.3, 0.56, 0.95] : [0.66, 0.86, 1], 0.7, a); } } break; }
    case 'ghostfire': case 'glimmer': for (let i = 0; i < 4; i++) { const q = (time * 0.4 + i / 4) % 1; put('sph', x + Math.sin(i * 2 + time) * 0.14, 0.5 + q * 0.7, z + Math.cos(i * 2 + time) * 0.14, 0.22 * (1 - q), 0.3 * (1 - q), 0.22 * (1 - q), m.look === 'glimmer' ? [0.7, 0.9, 1] : [0.5, 0.8, 1], 1); } break;
    case 'stub': put('cyl', x, 0.2, z, 0.2, 0.32, 0.2, C.paper, 0.35); put('cyl', x, 0.05, z, 0.5, 0.06, 0.5, C.bronze); put('cone', x, 0.5 + up * 0.3, z, 0.12, 0.26, 0.12, [0.62, 0.86, 1], glint); break;
    case 'dress': put('box', x, 0.4, z, 1.5, 0.8, 0.9, [0.36, 0.14, 0.16], 0.1); put('tap', x, 1, z, 0.9, 0.5, 0.6, [0.98, 0.95, 0.95], 0.4 + glint * 0.3); put('sph', x + 0.3, 1.3, z, 0.24, 0.2, 0.24, [1, 0.3, 0.3], 0.5); break;
    case 'mirror': { const q = m.face[on - 1], p = turned(put, x, z, q); put('cyl', x, 0.7, z, 0.2, 1.4, 0.2, C.wood); put('cyl', x, 0.1, z, 1, 0.2, 1, C.stone); p('cyl', 0, 1.9, 0, 1.5, 0.12, 1.5, [0.8, 0.92, 1], 0.55 + glint * 0.4, 0, 0); p('box', 0, 1.9, 0, 1.7, 1.7, 0.08, [0.8, 0.6, 0.26], 0.2); p('box', 0, 1.9, 0.07, 1.4, 1.4, 0.06, [0.75, 0.9, 1], 0.7 + glint * 0.3); break; }
    case 'lens': put('cyl', x, 1, z, 0.9, 2, 0.9, C.stone); put('sph', x, 2.5, z, 1.3, 1.3, 0.5, on ? [1, 0.9, 0.5] : [0.4, 0.6, 0.8], on ? 1 : 0.35); break;
    case 'sunstone': put('cone', x, 1.4, z, 1.2, 2.8, 1.2, [1, 0.84, 0.44], 0.75 + glint * 0.25); put('cyl', x, 0.14, z, 2, 0.28, 2, C.stone); break;
    case 'portrait': for (const s of [-1, 1]) put('cyl', x + s * 0.7, 1.1, z, 0.1, 2.2, 0.1, C.wood); put('box', x, 1.5, z, 1.3, 1.7, 0.08, [0.96, 0.9, 0.76], 0.25 + glint * 0.2); put('sph', x, 1.8, z + 0.05, 0.4, 0.46, 0.08, [0.9, 0.7, 0.56], 0.3); put('tap', x, 1.2, z + 0.05, 0.8, 0.8, 0.08, [0.3, 0.44, 0.66], 0.2); break;
    case 'dial': { put('cyl', x, 0.3, z, 2.4, 0.6, 2.4, C.stone); put('cone', x, 1, z, 0.3, 1, 0.3, [1, 0.74, 0.3], 0.5); put('box', x + 0.1, 0.62, z + 0.5, 0.12, 0.02, 0.8, [0.1, 0.1, 0.16]); put('box', x - 0.5, 0.63, z - 0.2, 0.9, 0.02, 0.12, [0.06, 0.05, 0.1], 0, 0.5 + 0.2 * Math.sin(time * 0.7)); break; }
    case 'hull': { const p = turned(put, x, z, 0.6); for (let i = 0; i < 7; i++) { if (i === 3) continue; const k = i / 6 - 0.5; p('box', k * 3.6, 0.3 + k * k * 1.1, 0, 0.56, 0.12, 1.3 - k * k * 2.4, tone(C.wood, 1.3)); } p('box', 0.05, 0.4, 0, 0.3, 0.3, 0.6, C.dark, glint * 0.3); break; }
    case 'flute': put('cyl', x, 0.6 + up, z, 0.1, 1, 0.1, [0.86, 0.7, 0.36], 0.4 + glint * 0.4, 0.6, 1.2); put('cyl', x, 0.18, z, 0.8, 0.36, 0.8, C.stone); break;
    case 'bowl': put('cyl', x, 0.18, z, 0.8, 0.36, 0.8, C.stone); put('cone', x, 0.52, z, 0.5, -0.36, 0.5, [0.3, 0.5, 0.62], 0.3 + glint * 0.4); put('box', x + 0.08, 0.58, z, 0.05, 0.3, 0.4, [1, 0.8, 0.36], 0.7); break;
    case 'dusk': {   // «Закат» на подставке: вокруг клинка — вечер
      for (const s of [-1, 1]) put('box', x + s * 0.4, 0.5, z, 0.12, 1, 0.3, C.dark); put('box', x, 0.1, z, 1.3, 0.12, 0.5, C.wood); put('box', x + 0.14, 1.06, z, 1.1, 0.11, 0.11, [0.2, 0.16, 0.4], 0.35, 0, 0.03); put('cyl', x - 0.4, 1.05, z, 0.3, 0.07, 0.3, [1, 0.5, 0.3], 0.95, 0, 1.57); put('box', x - 0.66, 1.04, z, 0.42, 0.1, 0.1, [0.95, 0.6, 0.4], 0.35);
      for (let i = 0; i < 9; i++) { const q = (time * 0.25 + i / 9) % 1, a = i * 2.4 + time * 0.4; put('sph', x + Math.sin(a) * (0.4 + q), 0.9 + q * 1.7, z + Math.cos(a) * (0.4 + q), 0.1 * (1 - q), 0.1 * (1 - q), 0.1 * (1 - q), i % 2 ? [1, 0.5, 0.3] : [0.6, 0.5, 1], 1); } break;
    }
    case 'steam': for (let i = 0; i < 7; i++) { const q = (time * 0.16 + i / 7) % 1, a = i * 2.4, r = 0.5 + q * (m.h || 1.4); put('sph', x + Math.sin(a + time * 0.2) * r, 0.2 + q * 2.6, z + Math.cos(a) * r, 0.7 * q + 0.2, 0.4 * q + 0.1, 0.7 * q + 0.2, [0.72, 0.78, 0.86], 0.24 * (1 - q)); } break;
    case 'boulder': put('sph', x, 0.6, z, 2.2, 1.7, 2, tone(C.stone, 0.9)); put('sph', x + 0.6, 0.3, z + 0.7, 0.9, 0.7, 0.9, tone(C.stone, 1.2)); for (let i = 0; i < 3; i++) put('sph', x - 0.9 + i * 0.8, 0.2, z + 0.9, 0.16, 0.16, 0.16, [0.8, 0.9, 1], glint); break;
    case 'towel': put('box', x, 0.5, z, 0.8, 0.06, 0.5, [0.96, 0.96, 1], 0.4 + glint * 0.3, 0.4, 0.2); for (let i = 0; i < 4; i++) put('box', x + 0.6 + i * 0.42, 0.03, z + (i % 2 ? 0.2 : -0.1), 0.18, 0.04, 0.26, [0.5, 0.4, 0.34], glint * 0.4); break;
    case 'macaque': { const c = [0.62, 0.5, 0.44], b = 0.03 * Math.sin(time * 3); put('sph', x, 0.42 + b, z, 0.7, 0.74, 0.6, c, 0.1); put('sph', x, 0.94 + b, z + 0.12, 0.42, 0.4, 0.38, c, 0.1); put('sph', x, 0.92 + b, z + 0.28, 0.26, 0.26, 0.14, [0.95, 0.5, 0.44], 0.3); put('sph', x + 0.26, 0.5, z + 0.3, 0.34, 0.3, 0.34, [0.96, 0.96, 1], 0.35); put('sph', x + 0.28, 0.66, z + 0.36, 0.18, 0.18, 0.16, [0.95, 0.56, 0.5], 0.3); break; }
    case 'steel': { const p = turned(put, x, z, x); p('box', 0, 0.7, 0, 0.13, 1.4, 0.05, [0.76, 0.84, 1], 0.3 + glint * 0.5, 0, 0.1); p('cyl', -0.14, 1.42, 0, 0.36, 0.06, 0.36, [1, 0.76, 0.34], 0.6, 0, 0.1); p('box', -0.18, 1.72, 0, 0.1, 0.56, 0.1, [0.5, 0.12, 0.16], 0.2, 0, 0.1); if (m.tie) p('box', -0.04, 1.6, 0.06, 0.34, 0.12, 0.05, m.tie, 0.7, 0, 0.5); break; }
    case 'scrap': put('box', x, 0.9 + up, z, 0.8, 0.8, 0.03, m.tone || [1, 0.4, 0.3], 0.5 + glint * 0.3, time * 0.5, 0.78); put('box', x, 0.9 + up, z, 0.06, 1.2, 0.05, C.rope, 0.2, time * 0.5, 0.78); break;
    case 'cradle': { const a = 0.12 * Math.sin(time * 2), p = turned(put, x, z, 0.4); p('box', 0, 0.45, 0, 1.2, 0.5, 0.7, tone(C.wood, 1.5), 0.05, 0, a); p('sph', -0.3, 0.76, 0, 0.32, 0.3, 0.32, [0.98, 0.8, 0.7], 0.3); p('sph', 0.16, 0.72, 0, 0.8, 0.3, 0.6, [0.6, 0.8, 0.95], 0.25); break; }
    case 'grave': {
      put('box', x, 0.14, z, 0.8, 0.28, 0.8, C.stone); put('box', x, 0.62, z, 0.4, 0.8, 0.26, tone(C.stone, 1.1)); if (on) { put('cone', x, 0.5, z + 0.55, 0.26, 0.5, 0.26, [0.5, 0.85, 1], 1); put('sph', x, 1.4 + up, z, 0.2, 0.26, 0.2, [0.6, 0.9, 1], 1); }
      if (m.grave === 0) { put('sph', x + 0.5, 0.22, z + 0.3, 0.24, 0.3, 0.2, [0.9, 0.5, 0.5], 0.2); put('sph', x + 0.5, 0.45, z + 0.3, 0.2, 0.2, 0.2, C.paper, 0.2); } else if (m.grave === 1) put('box', x + 0.5, 0.3, z + 0.3, 0.26, 0.36, 0.26, C.paper, 0.2); else if (m.grave === 2) put('box', x + 0.45, 0.3, z + 0.35, 0.34, 0.12, 0.04, [0.9, 0.7, 0.3], 0.3, 0.4); else put('cyl', x + 0.5, 1.1, z, 0.07, 2.2, 0.07, C.wood, 0.1, 0, 0.12);
      break;
    }
    default: drawFest(put, m, time, on, who, up, glint);
  }
}
