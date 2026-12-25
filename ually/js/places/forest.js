// Ночной лес: три холма над туманом. На левом — развилка с указателем, на среднем — поляна, где пасётся олень, на правом — лагерь с костром.
import { line } from '../iso.js';
import { GLOW, frame } from '../kit.js';

const B = 4, C = 14, DEEP = 26;   // высота поляны и лагеря; левый холм — ноль; толщина земли
export const CAMP = C, GLADE = B, FIRE = [140, 52], SIGN = [56, 132], POT = [108, 64], HOME = [184, 74];
/** Холмы полосками: от y до y, от x до x. */
const HILLS = [
  [0, [[96, 104, 12, 60], [104, 116, 4, 70], [116, 154, 0, 76], [154, 164, 4, 72], [164, 170, 10, 60]]],
  [B, [[122, 130, 104, 138], [130, 160, 98, 146], [160, 168, 104, 140]]],
  [C, [[4, 12, 100, 184], [12, 24, 92, 194], [24, 84, 88, 198], [84, 92, 92, 192], [92, 98, 104, 176]]],
];
/** Туман: где он лежит. */
export const MIST = { z: -16, low: -7, lands: [[0, 96, 76, 170], [98, 122, 146, 168], [88, 4, 198, 98]] };
/** Где стоит олень: на поляне, у лагеря и на тропинке домой; WALK — как он идёт через туман, WAIT — как отходит к тропинке. */
export const DEER = { glade: [124, 142, B], camp: [100, 78, C], home: [186, 60, C] }, WALK = [[124, 142, B], [120, 124, B], [120, 116, 6], [121, 108, 9], [120, 100, 12], [122, 92, C], [112, 86, C], [100, 78, C]], WAIT = [[100, 78, C], [114, 88, C], [160, 88, C], [178, 72, C], [186, 60, C]];

const POSE = {
  legs: { stand: ['  ...         ...  ', '  . .         . .  ', '  . .         . .  ', '  . .         . .  ', '  . .         . .  ', '  # #         # #  '], a: ['  ...         ...  ', '  ....        . .. ', ' .   .       .   . ', ' .   .       .   . ', ' .    .     .     .', ' #    #     #     #'], b: ['  ...         ...  ', '  ..          ..   ', '  ..          ..   ', '  .  .        .  . ', '  .            .   ', '  #            #   '] },
  body: ['               .... ', '  .           ..... ', ' .................. ', ' .................. ', ' .................. ', '  ................. ', '  ................  ', '  ...............   '],
  /** Голова: смотрит вбок, прямо на нас или щиплет траву. */
  side: ['      .   .   .   .', '      .  .     .  .', '   .  . .   .   . .', '    . ..     .  .. ', '     ..      . ..  ', '      ...   ...    ', '        .. ..      ', '         ...       ', '        ......     ', '       ...#....    ', '       .......#    ', '       .....       ', '      .....        ', '      ....         '],
  look: ['  .  .       .  .  ', '  .  .       .  .  ', '  . .         . .  ', '   ..  .   .  ..   ', '    .. .   . ..    ', '     ...   ...     ', '       .. ..       ', '    .. ..... ..    ', '     .........     ', '      .#...#.      ', '      .......      ', '       .....       ', '       ..#..       ', '       .....       '],
};
const blank = (n) => Array(n).fill(''), over = (list) => { const h = Math.max(...list.map(([r, , y]) => r.length + y)), w = Math.max(...list.map(([r, x]) => Math.max(...r.map((l) => l.length)) + x)), g = Array.from({ length: h }, () => Array(w).fill(' ')); for (const [r, x, y] of list) r.forEach((l, j) => [...l].forEach((c, i) => { if (c !== ' ') g[y + j][x + i] = c; })); return g.map((l) => l.join('')); };
const deer = (head, legs, at) => over([[POSE.legs[legs], 0, 20], [POSE.body, 0, 13], [POSE[head], at, 0]]), DEERS = {};
/** Рисунок оленя: pose — side или look, step — 0 стоит, 1 и 2 — шаг. */
export const drawBeast = (pose, step = 0) => (DEERS[pose + step] ||= deer(pose, ['stand', 'a', 'b'][step], pose === 'look' ? 8 : 9));
export const LADLE = ['#   ', '#   ', ' #  ', ' #  ', ' #  ', ' ## ', ' ## '];
const POTS = ['  #######  ', ' #       # ', '###########', '#.........#', '#.........#', '#.........#', ' #.......# ', '  #######  '], PACK = ['    ###    ', '   #   #   ', '  #######  ', ' #########  ', ' #.......# ', ' ######### ', '##..###..##', '##..#.#..##', '##..###..##', '###########', ' ######### '], SHROOM = ['  ###  ', ' #.#.# ', '#######', '  ...  ', '  ...  '];
const MOON = ['      ........      ', '    ............    ', '  .......#........  ', ' .....#..##........ ', ' ....###...........  ', '....................', '...........###......', '..........#####.....', '...........###......', '....#...............', '...##...............', ' .............#....  ', ' .......#..........  ', '  ......##........  ', '    ............    ', '      ........      '];

const mod = (a, n) => ((a % n) + n) % n, hash = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
const moss = (tone) => (u, v) => { const X = Math.floor(u - v), Y = Math.floor((u + v) / 2), a = Math.floor(X / 9), b = Math.floor(Y / 5), h = hash(a + 3, b), x = mod(X, 9) - Math.floor(h * 30 % 6), y = mod(Y, 5) - 1; return h < 0.34 && ((y === 0 && (x === 0 || x === 2)) || (y === 1 && x === 1)) ? line(tone) : tone; };
const rock = (tone) => (u, v) => (hash(Math.floor(u / 7), Math.floor(v / 5)) < 0.18 && mod(v, 5) < 1 ? line(tone) : tone);
/** Хвоя: косые штрихи вниз по ярусу. */
const needles = (tone) => (x, y) => { const h = hash(Math.floor(x / 2), Math.floor(y / 3)); return h < 0.2 ? line(tone) : h > 0.82 ? tone * 0.4 : tone; };
function pine(k, x, y, z, s) { const m = 6.5 * s; k.next(); k.box([x - 1.5, y - 1.5, z], [3, 3, 7 * s], { tone: 0.3, left: 0.4, right: 0.2, climb: false }); k.shutter([x - m, y - m, z], [m * 2, m * 2, 20], { ghost: false, clear: true, climb: false }); [[13, 17, 5], [10.5, 15, 15], [7.5, 14, 25]].forEach(([r, h, up]) => k.cone([x, y, z + up * s], r * s, h * s, { leaf: needles(0.62) })); }
function log(k, [x, y, z], [w, d]) { k.box([x, y, z], [w, d, 6], { climb: false, tone: 0.6, top: (u, v) => (Math.floor(w > d ? v : u) % 3 === 2 && hash(Math.floor((w > d ? u : v) / 6), 2) < 0.7 ? line(0.95) : 0.95), left: w > d ? (u, v) => (v > 2 && v < 3 ? line(0.8) : 0.8) : (u, v) => (Math.hypot(u - d / 2, v - 3) < 1.4 ? 0.1 : 0.95), right: w > d ? (u, v) => (Math.hypot(u - d / 2, v - 3) < 1.4 ? 0.1 : 0.95) : 0.5 }); }
/** Палатка: скаты из тонких слоёв, вход спереди. */
function tent(k, [x, y, z], w, d, h) {
  k.next(); for (let i = 0; i < h; i++) { const s = w / 2 * i / h; k.box([x + s, y, z + i], [w - 2 * s, d, 1], { fuse: 'tent', climb: false, tone: 0.9, top: 0.95, right: (u) => (Math.abs(u - d / 2) < 0.6 ? line(0.95) : 0.95), left: (u) => { const c = u + s - w / 2, open = (h - 4 - i) * 0.36; return i < h - 4 && Math.abs(c) < open ? (Math.abs(c) < 0.8 && i > h * 0.45 ? 0.9 : 0.05) : 0.7; } }); }
  k.shutter([x + w * 0.25, y, z], [w * 0.5, d, h * 0.6]);
}
/** Указатель: way — куда смотрит стрелка: 0 — вправо-вниз, 1 — влево-вниз, 2 — влево-вверх, 3 — вправо-вверх, к костру. */
function signpost(k, way) {
  const [x, y] = SIGN; k.next(); k.disc([x, y, 0], 5, 2, { tone: 0.6, top: 0.9 }); k.box([x - 1.5, y - 1.5, 2], [3, 3, 25], { tone: 0.5, left: 0.7, right: 0.3 }); const along = way % 2 === 0, ahead = way === 0 || way === 1 ? 1 : -1;
  const draw = (u, v) => { const t = (u - 15) * ahead, r = Math.abs(v - 6.5); return t > -10 && t < 4 && r < 1.1 ? 0 : t >= 2 && t < 10.5 && r < (10.5 - t) * 0.56 ? 0 : GLOW; };
  if (along) k.box([x - 15, y + 1.5, 15], [30, 2, 13], { left: draw, right: 0.4, top: 0.95, tone: 0.6, ghost: true }); else k.box([x + 1.5, y - 15, 15], [2, 30, 13], { right: draw, left: 0.6, top: 0.95, tone: 0.6, ghost: true });
}

/** st: way — куда повёрнут указатель, stones — видно, где перешёл олень, answered — мама знает, что Юна рядом, drunk — какао выпито, кружка вверх дном. */
export function build(k, st = {}) {
  // холмы: сверху мох, вниз сужаются
  HILLS.forEach(([z, rows], n) => { if (n) k.next(); for (const [a, b, l, r] of rows) for (const [inset, up, h] of [[0, 0, 9], [5, 9, 9], [12, 18, DEEP - 18]]) { const y1 = b - (b === rows.at(-1)[1] ? inset : 0); if (y1 <= a) continue; k.box([l, a, z - up - h], [r - inset - l, y1 - a, h], { join: `hill${n}${up}`, top: up ? 0.5 : moss(0.86), left: rock(up ? 0.6 : 0.8), right: rock(up ? 0.35 : 0.5), ghost: !!up, clear: !!up }); } });
  // камни через туман: к поляне лежат всегда, к лагерю — там, где прошёл олень
  k.next(); const stone = (x, y, z, r = 6) => k.disc([x, y, z - 3], r, 3, { tone: 0.6, top: 0.95, ghost: true }), way = (x, y, z, w, d) => k.shutter([x, y, z - 3], [w, d, 3], { ghost: false, clear: true });
  stone(20, 178, -3); stone(18, 192, -7, 5); stone(82, 142, 1.5); stone(92, 144, 3); way(72, 136, 1.5, 15, 13); way(86, 136, 3, 14, 13);
  if (st.stones) { stone(120, 118, 6); stone(121, 109, 9); stone(120, 100, 12); way(114, 113, 6, 13, 12); way(114, 105, 9, 13, 9); way(114, 95, 12, 13, 11); }
  if (st.answered) { stone(204, 74, 12); stone(217, 76, 9, 5); stone(229, 78, 5, 4.5); }

  // левый холм: ёлки, указатель, пень
  for (const [x, y, s] of [[17, 102, 1.15], [48, 99, 0.95], [10, 126, 1], [8, 150, 0.8]]) pine(k, x, y, 0, s); signpost(k, st.way ?? 0); k.next(); k.disc([28, 134, 0], 6, 6, { climb: false, tone: 0.6, top: (u, v) => (Math.abs(Math.hypot(u - 6, v - 6) - 3.2) < 0.6 ? line(0.95) : 0.95) }); k.art([66, 154, 0], SHROOM); k.ball([46, 160, 2], 5, { leaf: needles(0.6), ghost: false, z0: 0 });
  // поляна
  k.next(); log(k, [110, 159, B], [22, 6]); k.art([104, 156, B], SHROOM); k.ball([137, 134, B + 2], 5, { leaf: needles(0.6), ghost: false, z0: B });

  // лагерь: ёлки сзади, палатка, костёр, брёвна
  for (const [x, y, s] of [[104, 16, 1.2], [126, 11, 0.95], [94, 40, 0.9], [190, 7, 0.9], [148, 9, 0.8]]) pine(k, x, y, C, s); tent(k, [156, 14, C], 32, 30, 25);
  const [fx, fy] = FIRE; k.next(); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; k.ball([fx + Math.cos(a) * 9, fy + Math.sin(a) * 9, C + 1], 2.6, { tone: 0.95, ghost: true }); } k.box([fx - 7, fy - 1.5, C], [14, 3, 3], { tone: 0.3, top: 0.5, ghost: true }); k.box([fx - 1.5, fy - 7, C + 2], [3, 14, 3], { tone: 0.3, top: 0.5, ghost: true }); k.shutter([fx - 9, fy - 9, C], [18, 18, 12], { ghost: false, clear: true });
  k.next(); log(k, [128, 75, C], [24, 7]); log(k, [162, 44, C], [7, 26]);
  // пень с котелком и поварёшкой, рюкзак, фонарь у палатки
  const [px, py] = POT; k.next(); k.disc([px, py, C], 7, 8, { tone: 0.6, top: 0.95, left: (u) => (Math.floor(u) % 4 === 0 ? line(0.7) : 0.7) }); k.art([px, py + 2, C + 8], POTS); k.art([184, 53, C], PACK); k.next(); k.box([150, 45, C], [4, 4, 1.5], { tone: 0.3, ghost: true }); k.box([150, 45, C + 1.5], [4, 4, 5], { tone: GLOW, ghost: true }); k.box([149.5, 44.5, C + 6.5], [5, 5, 1.5], { tone: 0.3, ghost: true });
  if (st.answered) { k.next(); k.box([131, 76, C + 6], [6, 6, 6], { tone: 0.95, top: st.drunk ? 0.95 : (u, v) => (Math.hypot(u - 3, v - 3) < 2.2 ? 0.1 : 0.95), ghost: true }); }

  // небо: луна и звёзды далеко позади всего
  k.next(); const far = { lift: -900 }; k.art([20, 60, 38], MOON, far); for (const [X, Y, big] of [[-150, -8, 1], [-128, 22], [-92, -26], [-52, -34, 1], [-18, -18], [22, -40], [60, -28, 1], [112, -38], [150, -22], [176, -4, 1], [-172, 34], [196, 30]]) k.art([X / 2 + 40, -X / 2 + 40, 40 - Y], big ? ['  #  ', '     ', '#   #', '     ', '  #  '].map((r, j) => (j === 2 ? '# # #' : r)) : ['#'], { bare: true, ...far });
}
export const LOOK = {
  silent: () => ({ day: true, crisp: true, base: [0.4, 0.42, 0.22], sun: { to: [0.3, 0.62, 0.72], power: 0.55 }, lamps: [{ at: [FIRE[0], FIRE[1], C + 16], far: 78, power: 0.8, soft: true }] }),
  heard: (st) => { const at = DEER[st.home ? 'home' : st.stones ? 'camp' : 'glade']; return { day: false, base: [0.13, 0.12, 0.05], lamps: [{ at: [FIRE[0], FIRE[1], C + 18], far: 86, power: 1.15, soft: true }, ...(st.turned && !st.stones ? [{ at: [at[0] + 6, at[1] + 6, at[2] + 20], far: 46, power: 0.7, soft: true }] : []), { at: [152, 52, C + 10], far: 30, power: 0.7, soft: true }, { at: [SIGN[0] + 12, SIGN[1] + 14, 40], far: 60, power: 0.7, soft: true }] }; },
};
