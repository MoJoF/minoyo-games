// Парк с прудом. Слева выход из метро и беседка, посередине пруд с мостиком, справа будка с вентилем и ворота, за которыми лес.
// Люди и утки здесь помечены wet: их видно только в воде.
import { line } from '../iso.js';
import { GLOW, frame, table, tiles } from '../kit.js';
import { MOM, OLD, RITA, TIM } from '../people.js';

export const W = 190, D = 150, WATER = -6;
const DEEP = -20, GAZEBO = [22, 32], MID = 94;
/** Берег: от y до y, где кончается левая сторона и начинается правая. */
const SHORE = [[0, 20, 95, 95], [20, 28, 60, 128], [28, 40, 50, 138], [40, 112, 46, 142], [112, 136, 43, 145], [136, 150, 48, 140]];
/** Высота мостика над серединой пруда — дугой. */
const arch = (x) => Math.max(0, Math.round(12 * (1 - ((x - MID) / 50) ** 2)));
export const FOUNTAIN = [82, 31], BRIDGE = [MID, 76, arch(MID)], STUCK = [138, 122], LOOSE = [112, 140], SHORES = [35, 124];

/** Пока фонтан бьёт, вода рябит и ничего не отражает. */
export const rough = (st) => !st.calm;
/** Откуда бьёт фонтан. */
export const spray = (st) => (st.calm ? [] : [[...FOUNTAIN, WATER + 11]]);
export const rush = (st) => (st.calm ? 0 : 1);

export const NET = ['           ####', '          #....#', '         #.#.#.#', '         #..#..#', '         #.#.#.#', '         #....# ', '        #####   ', '       #        ', '      #         ', '     #          ', '    #           ', '   #            ', '  #             ', ' #              ', '#               '];
/** Он же в руке: сеткой вверх. */
export const HAND = ['  ###  ', ' #.#.# ', '#.#.#.#', '##.#.##', '#.#.#.#', ' #.#.# ', '  ###  ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   '];
export const JAR = [' ##### ', ' ##### ', '#.....#', '#.#.#.#', '##.#.##', '#.#.#.#', '##.#.##', ' ##### '];
const DUCK = ['   ####        ', '  ##.###       ', '....####       ', '   #####       ', '    ...        ', '    ####    ## ', '   ########### ', '   ####....### ', '    #########  ', '     ......    '];
// удочка: слева рука, справа поплавок
const ROD = Array.from({ length: 38 }, (_, y) => Array.from({ length: 45 }, (_, x) => ((x < 23 && y === Math.floor((22 - x) / 2)) || (x === 22 && y % 3 !== 2) || (y > 35 && x > 20 && x < 24) ? '#' : ' ')).join(''));

const mod = (a, n) => ((a % n) + n) % n, hash = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
/** Трава: редкие пучки по чистому полю. */
const BLADES = ['# # ', ' ## ', '  # #', ' # #'].map((s) => [s, ' #  ']);
const grass = (tone, thick = 0.3) => (u, v) => { const X = Math.floor(u - v), Y = Math.floor((u + v) / 2), a = Math.floor(X / 11), b = Math.floor(Y / 6), h = hash(a, b); if (h > thick) return tone; const x = mod(X, 11) - Math.floor(h * 20 % 6), y = mod(Y, 6) - 1 - Math.floor(h * 97 % 3), rows = BLADES[Math.floor(h * 53) % 4]; return rows[y]?.[x] === '#' ? line(tone) : tone; };
/** Срез земли: сверху дёрн, ниже камешки. */
const soil = (tone) => (u, v) => { const d = -DEEP - v, a = Math.floor(u / 9), b = Math.floor(d / 6), h = hash(a + 7, b + 3); if (d < 2.5 + 1.8 * hash(Math.floor(u / 3), 1)) return 0.12; return d > 6 && h < 0.3 && Math.hypot((mod(u, 9) - 4) / 1.7, mod(d, 6) - 3) < 1.5 ? line(tone) : tone; };
/** Листья: светлее к макушке, снизу крапинки. */
const leaf = (tone) => (x, y) => { const h = hash(Math.floor(x / 3), Math.floor(y / 2)); return h < 0.16 ? line(tone) : h > 0.8 ? tone * 0.45 : tone; };

function tree(k, x, y, h, list, tone = 0.9) { k.next(); k.box([x - 1.5, y - 1.5, 0], [3, 3, h], { tone: 0.4, left: 0.5, right: 0.25, ghost: h < 1 }); for (const [a, b, c, r] of list) k.ball([x + a, y + b, h + c], r, { leaf: leaf(tone), under: 0.3 }); }
/** Каменный фонарь: столбик, окошко с огнём, крышка. */
function lantern(k, x, y) { k.next(); k.box([x - 4, y - 4, 0], [8, 8, 3], { tone: 0.7, top: 0.95 }); k.box([x - 2, y - 2, 3], [4, 4, 11], { tone: 0.6, right: 0.35 }); const pane = frame(8, 7, 1, 0.1, GLOW); k.box([x - 4, y - 4, 14], [8, 8, 7], { left: pane, right: pane, tone: 0.6 }); k.box([x - 6, y - 6, 21], [12, 12, 2], { tone: 0.5, top: 0.95 }); k.box([x - 3, y - 3, 23], [6, 6, 2], { tone: 0.5, top: 0.95 }); }
export const LANTERNS = [[12, 82], [150, 60], [143, 14]];

/** Беседка: круглый пол, шесть столбов и крыша в два яруса. */
function gazebo(k, st) {
  const [x, y] = GAZEBO, R = 18; k.next(); k.disc([x, y, 0], R, 3, { tone: 0.7, top: (u, v) => (Math.abs(Math.hypot(u - R, v - R) - R + 3) < 0.7 ? line(0.95) : 0.95) }); table(k, [x - 5, y - 5, 3], [10, 10, 11], { leg: 2, top: 0.95 });
  if (!st.jar && !st.ducks) k.art([x, y + 2, 14], JAR);
  for (let i = 0; i < 6; i++) { const a = (i + 0.25) / 6 * Math.PI * 2, px = x + Math.cos(a) * 15, py = y + Math.sin(a) * 15; k.box([px - 1, py - 1, 3], [2, 2, 39], { tone: 0.35, left: 0.6, right: 0.2 }); }
  // крыша — конус из тонких кругов с рёбрами: правый бок светлый, левый в тени
  const cone = (name, z, from, to, h) => { const skin = (r) => (u, v) => { const p = u - r, q = v - r, a = Math.atan2(q, p), n = a / Math.PI * 7; return Math.abs(n - Math.round(n)) < 1.1 / Math.max(2, Math.hypot(p, q)) ? line(a > 1.1 ? 0.3 : 0.9) : a > 1.1 ? 0.5 : 1.2; }; k.disc([x, y, z - 2], from + 1, 2, { left: 0.1, top: 0.95, tone: 0.3, ghost: true, clear: true }); for (let i = 0; i < h; i++) { const r = from + (to - from) * i / (h - 1); k.disc([x, y, z + i], r, 1, { join: name, tone: 0.5, ghost: true, clear: true, top: skin(r), left: (u) => (u < r * 1.42 ? 0.5 : 1.2) }); } k.shutter([x - from * 0.7, y - from * 0.7, z], [from * 1.4, from * 1.4, 2]); };
  k.next(); cone('low', 43, 22, 9, 10); k.disc([x, y, 53], 7, 6, { left: (u) => (Math.floor(u) % 5 < 2 ? 0.1 : 0.9), tone: 0.9, ghost: true }); cone('high', 60, 13, 1, 10); k.ball([x, y, 71], 2.2, { tone: 0.95 });
}

/** st: calm — фонтан выключен, net — сачок у Юны, freed — фонарик уплыл из кувшинок, jar — банка у Юны, ducks — утки приплыли. */
export function build(k, st = {}) {
  // земля кусками вокруг пруда и вода
  const land = (x, y, w, d) => k.box([x, y, DEEP], [w, d, -DEEP], { join: 'land', top: grass(0.97), left: soil(0.9), right: soil(0.6), floor: true });
  for (const [a, b, l, r] of SHORE) { if (l >= r) { land(0, a, W, b - a); continue; } land(0, a, l, b - a); land(r, a, W - r, b - a); }
  k.box([40, 19, DEEP], [108, 130.9, WATER - DEEP], { water: true, ghost: true, clear: true, top: 0.97, left: (u, v) => { const d = WATER - DEEP - v; return d < 1 ? line(0.9) : d < 5 ? 0.9 : 0.45; }, tone: 0.9 });
  // камни по берегу
  k.next(); for (const [x, y, r] of [[61, 21, 3], [66, 19, 2.4], [51, 30, 3], [47, 44, 2.6], [47, 51, 3.4], [47, 93, 2.6], [46, 99, 3.6], [44, 115, 3], [44, 121, 2.4], [50, 145, 3.4], [128, 21, 3], [138, 31, 3.4], [142, 45, 2.6], [142, 98, 3.4], [143, 105, 2.4]]) k.ball([x, y, -4], r, { tone: 0.95 });
  // выход из метро: ступеньки снизу и знак
  k.next(); for (let i = 0; i < 4; i++) k.box([-8 * (i + 1), 112, DEEP - 6], [8, 26, 22 - 4 * i], { top: 0.95, left: 0.7, right: 0.6, floor: true });
  k.box([-32, 109, DEEP - 6], [46, 3, 37], { tone: 0.6, top: 0.95, left: tiles(0.9, 9, 6) }); k.box([16, 110, 0], [2, 2, 30], { tone: 0.3, right: 0.15 });
  const M = ['##   ##', '### ###', '#######', '## # ##', '##   ##', '##   ##', '##   ##']; k.box([10.5, 110, 30], [13, 2, 13], { left: (u, v) => { const x = Math.floor(u) - 3, y = 9 - Math.floor(v); return u < 1 || v < 1 || u > 12 || v > 12 ? 0 : M[y]?.[x] === '#' ? 0 : GLOW; }, tone: 0.5, top: 0.95 });
  // дорожка плитами
  k.next(); for (const [x, y] of [[10, 125], [21, 115], [31, 101], [37, 86], [152, 80], [161, 69], [166, 56], [167, 42], [166, 28], [166, 14], [27, 76], [22, 62], [165, 84], [170, 96]]) k.disc([x, y, 0], 5, 0.6, { tone: 0.6, top: 0.95, ghost: true, clear: true });

  // деревья позади пруда
  tree(k, 64, 9, 20, [[-7, 3, 8, 11], [8, -1, 9, 12], [0, 0, 21, 11]]); tree(k, 97, 8, 14, [[0, 1, 8, 10], [5, 0, 17, 8]], 0.6); tree(k, 119, 9, 20, [[-7, 2, 7, 10], [6, 2, 6, 9], [0, 0, 18, 10]]);
  k.next(); for (const [x, y, r] of [[80, 13, 5], [183, 70, 6], [181, 60, 4], [5, 64, 5], [185, 32, 5]]) k.ball([x, y, r * 0.5], r, { leaf: leaf(0.8), ghost: false, climb: false, z0: 0 });
  // ворота
  k.next(); for (const x of [150, 178]) { k.box([x - 1.5, 5.5, 0], [7, 7, 4], { tone: 0.2 }); k.box([x, 7, 4], [4, 4, 42], { tone: 0.45, left: 0.6, right: 0.25 }); } k.box([146, 7.5, 34], [40, 3, 4], { tone: 0.5, top: 0.95 }); k.box([163, 8, 38], [5, 2, 8], { tone: 0.6 }); k.box([143, 6, 46], [46, 6, 3], { tone: 0.12, top: 0.95 }); k.box([140, 5, 49], [52, 8, 3], { tone: 0.6, top: 0.95, join: 'beam' }); k.box([137, 5, 51], [6, 8, 3], { tone: 0.6, top: 0.95, join: 'beam' }); k.box([189, 5, 51], [6, 8, 3], { tone: 0.6, top: 0.95, join: 'beam' });
  // тропинка за воротами
  for (const [y, s] of [[-14, 9], [-27, 7], [-39, 5]]) k.box([167 - s, y, -4 - (9 - s)], [s * 2, 9, 4], { tone: 0.7, top: 0.95, right: 0.5, floor: true });

  gazebo(k, st); for (const [x, y] of LANTERNS) lantern(k, x, y);
  // мостик: доски дугой, столбики и перила. Тень от него падает только на воду, где её не видно, поэтому он clear
  k.next(); for (let i = 0; i < 34; i++) { const x = 43 + i * 3, z = arch(x + 1.5); k.box([x, 69, z - 3], [3, 14, 3.4], { fuse: 'deck', tone: 0.4, top: (u) => (i % 2 && u < 1 ? line(0.95) : 0.95), left: 0.2, right: 0.95, floor: true, clear: true }); }
  for (const y of [68.5, 82]) { for (let i = 0; i <= 6; i++) { const x = 44 + i * 16.4; k.box([x - 1, y, arch(x)], [2, 1.5, 10], { tone: 0.3, left: 0.1, right: 0.1, ghost: true, clear: true }); } for (let i = 0; i < 34; i++) { const x = 43 + i * 3; k.box([x, y, arch(x + 1.5) + 9], [3, 1.5, 2], { fuse: 'rail' + y, tone: 0.9, top: 0.97, left: 0.95, right: 0.5, ghost: true, clear: true }); } }

  // фонтан посреди пруда
  const [fx, fy] = FOUNTAIN; k.next(); k.disc([fx, fy, WATER - 3], 8, 5, { tone: 0.8, top: 0.95 }); k.disc([fx, fy, WATER + 2], 2.5, 7, { tone: 0.6, top: 0.95 }); k.disc([fx, fy, WATER + 9], 5, 2, { tone: 0.6, top: 0.95 });
  // будка сторожа: на стене вентиль
  k.next(); k.box([166, 100, 0], [16, 13, 19], { left: tiles(0.95, 16, 5), right: 0.45, tone: 0.9 }); k.box([163, 97, 19], [22, 19, 3], { tone: 0.4, top: 0.95 }); const a = st.calm ? 0.78 : 0;
  k.box([167.5, 113, 2], [13, 1.5, 13], { left: (u, v) => { const x = u - 6.5, y = v - 6.5, d = Math.hypot(x, y), t = Math.atan2(y, x) + a; return d > 6.4 ? line(0.95) : d > 4.6 || d < 1.6 || Math.abs(Math.sin(t * 2)) < 0.3 ? 0.05 : 0.95; }, tone: 0.5 }); k.box([145, 110, 0], [21, 3, 3], { tone: 0.3, top: 0.6 });
  // скамейка у будки
  k.next(); for (const x of [160, 176]) k.box([x, 131, 0], [3, 8, 6], { tone: 0.4 }); k.box([157, 130, 6], [25, 10, 2], { tone: 0.6, top: (u, v) => (Math.floor(v) % 4 === 3 ? line(0.95) : 0.95) });
  // удочка и складной стульчик на берегу
  k.next(); table(k, [31, 104, 0], [9, 9, 8], { leg: 2, top: 0.95 }); k.art([60, 110, WATER], ROD, { bare: true, lift: 8 });
  // кувшинки
  k.next(); for (const [x, y, r] of [[131, 114, 4], [140, 133, 4], [129, 131, 5], [135, 142, 4], [108, 28, 4], [126, 40, 5]]) k.disc([x, y, WATER], r, 0.7, { tone: 0.5, top: (u, v) => (Math.abs(v - r) < 0.8 && u > r ? 0.1 : 0.95), ghost: true });
  k.art([129, 132, WATER], [' . . ', '.#.#.', ' ... ']); k.art([126, 41, WATER], [' . . ', '.#.#.', ' ... ']);
  if (st.ducks) for (const [x, y] of [[52, 126], [56, 132], [60, 127], [66, 133], [58, 138]]) k.box([x, y, WATER], [2, 2, 0.6], { tone: 0.95, ghost: true });   // овсянка
  // бумажный фонарик
  const [lx, ly] = st.freed ? LOOSE : STUCK, glow = frame(7, 8, 1, 0.1, GLOW); k.next(); k.box([lx - 4.5, ly - 4.5, WATER], [9, 9, 1], { tone: 0.2, top: 0.6, ghost: true }); k.box([lx - 3.5, ly - 3.5, WATER + 1], [7, 7, 8], { left: glow, right: glow, top: 0.6, tone: 0.5, ghost: true });
  if (!st.net) k.art([42, 38, 0], NET); else if (st.freed) k.art([160, 128, 0], NET);
  if (st.ducks) k.art([35, 133, 0], JAR);

  // только в воде: люди и утки
  const wet = { wet: true, lift: 24 }; k.next(); k.art([54, 84, arch(54)], TIM, wet); k.art([69, 84, arch(69)], MOM, wet); k.art([84, 84, arch(84)], RITA, wet); k.art([38, 110, 4], OLD, wet);
  if (st.ducks) for (const [x, y, flip] of [[71, 133, false], [84, 122, true], [95, 137, false]]) k.art([x, y, WATER], DUCK, { ...wet, flip });
}
const FIRES = [...LANTERNS.map(([x, y]) => ({ at: [x + 6, y + 6, 18], far: 62, power: 1.1, soft: true })), { at: [22, 32, 38], far: 46, power: 0.8, soft: true }, { at: [17, 118, 34], far: 50, power: 0.9, soft: true }];
export const LOOK = {
  silent: () => ({ day: true, crisp: true, base: [0.42, 0.5, 0.3], sun: { to: [0.62, 0.28, 0.5], power: 0.9 } }),
  heard: (st) => { const [x, y] = st.freed ? LOOSE : STUCK; return { day: false, base: [0.1, 0.13, 0.06], lamps: [...FIRES, { at: [x + 6, y + 6, 4], far: 40, power: 0.9, soft: true }] }; },
};
