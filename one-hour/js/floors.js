// Этажи с четвёртого по девятый. Здесь только обстановка: что делают соседи — в deeds.js.
// light — цвет света на этаже (доля красного, зелёного, синего), dark — насколько темно, lamps — лампы: [x, y, z, радиус, сила].
import { H, builder, corner, corridor } from './build.js';

/** Дверь лифта на задней стене; он закрыт. */
const shaft = (k, x, z) => k.box(x, 0, z, 54, 1.4, 50, 'iron').box(x + 3, 1.4, z, 23, 0.6, 46, 'grey').box(x + 28, 1.4, z, 23, 0.6, 46, 'grey').box(x + 60, 0, z + 22, 6, 1.6, 8, 'iron');
/** Квартирная дверь на задней стене: закрытая или тёмный проём, в котором её рисуют отдельно. */
const flat = (k, x, z, open = false) => (open ? k.box(x, 0, z, 34, 1, 48, 'dark') : k.box(x + 2, 0, z, 30, 1.4, 46, 'door2').box(x + 26, 1.5, z + 21, 3, 1, 3, 'brass')).box(x + 3, 4, z, 28, 14, 0.7, open ? 'mat' : 'mat2');
const flatY = (k, y, z, open = false) => (open ? k.box(0, y, z, 1, 34, 48, 'dark') : k.box(0, y + 2, z, 1.4, 30, 46, 'door2').box(1.5, y + 26, z + 21, 1, 3, 3, 'brass')).box(4, y + 3, z, 14, 28, 0.7, open ? 'mat' : 'mat2');
const plant = (k, x, y, z) => k.box(x, y, z, 11, 11, 8, 'pot').box(x + 1, y + 1, z + 8, 9, 9, 11, 'leaf').box(x - 2, y + 3, z + 15, 15, 5, 7, 'leaf');

/** Четвёртый: дед услышал рояль. */
export function ded() {
  const k = builder(), { W, D } = corridor(k, { paint: 'moss', low: 'tile5', top: 'tile6' }); shaft(k, 404, 50); flat(k, 130, 50); flat(k, 210, 50, true);
  // стена деда: фотографии, грамоты, часы; под ней скамейка и стопка газет
  k.box(260, 0, 78, 14, 1, 17, 'frame').box(262, 1, 80, 10, 0.4, 13, 'grey').box(280, 0, 82, 11, 1, 14, 'frame').box(282, 1, 84, 7, 0.4, 10, 'sepia').box(296, 0, 76, 16, 1, 12, 'cream').box(299, 1, 79, 4, 0.4, 4, 'red').box(320, 0, 80, 12, 1.4, 12, 'wood').box(322, 1.4, 82, 8, 0.4, 8, 'cream').box(325.4, 1.8, 85, 1, 0.4, 4, 'eye');
  k.box(272, 3, 50, 44, 10, 1.6, 'wood').box(274, 5, 45, 3, 6, 6, 'iron').box(311, 5, 45, 3, 6, 6, 'iron').box(276, 4, 51.6, 11, 8, 5, 'paper'); plant(k, 176, 4, 50); k.box(182, 0, 78, 14, 1, 12, 'paper');
  k.box(446, 118, 0, 26, 40, 18, 'wood', { solid: true }).box(450, 122, 18, 18, 14, 9, 'card').box(410, 108, 0, 34, 5, 22, 'chalk'); k.box(462, 300, 0, 12, 26, 14, 'wood', { solid: true });
  return Object.assign(k.L, { size: [W, D], start: { x: 350, y: 286, a: Math.PI / 2 }, spawn: [[350, 236], [328, 240], [374, 240], [424, 236]], exit: (p, f) => f.played && p.x < 52, songs: ['slant', 'waltz'], air: 'stairs', light: [1.03, 1, 0.94],
    ded: { door: [227, 0, 50], home: [227, 14] } });
}

/** Пятый: сорвало кран. Всё, кроме нижней площадки, мокрое. */
export function flood(dry = false) {
  const k = builder(true), { W, D } = corner(k, 100, { paint: 'teal', low: 'tile3', top: 'tile5' }); flatY(k, 100, 50, true); flatY(k, 232, 50); k.box(30, 0, 50, 54, 1.4, 50, 'iron').box(33, 1.4, 50, 23, 0.6, 46, 'grey').box(58, 1.4, 50, 23, 0.6, 46, 'grey');
  k.box(0, 158, 50, 3, 3, 62, 'pole').box(0, 158, 74, 6, 5, 5, 'iron').box(0, 146, 92, 3, 12, 3, 'pole').box(0, 178, 76, 1, 14, 11, 'cream').box(1, 181, 79, 0.4, 7, 2, 'blue');
  k.box(6, 206, 50, 14, 14, 11, 'blue').box(8, 208, 60, 10, 10, 1.4, 'water').box(82, 262, 50, 12, 12, 9, 'red').box(84, 264, 58, 8, 8, 1.4, 'water'); k.box(212, 300, 0, 14, 20, 12, 'card', { solid: true }).box(214, 303, 12, 10, 12, 7, 'card');
  for (let i = 0; i < 4; i++) k.box(20 + i * 17, 262 - (i % 2) * 7, 50, 13, 9, 0.8, i % 2 ? 'lilac' : 'mint');
  if (!dry) k.item('cat', 150, 244, 0);
  const [sx, sy] = k.at(286, 150); return Object.assign(k.L, { size: [D, W], start: { x: sx, y: sy, a: k.turn(0) }, spawn: [[218, 160], [232, 196], [266, 200], [290, 200]].map((q) => k.at(...q)), exit: (p, f) => f.valve && p.x < 84 && p.y > 292, songs: ['leak', 'cat'], air: 'drip', light: [0.93, 1, 1.06],
    wet: [[0, 0, 100, 284], [100, 200, 196, 284], [100, 0, 200, 84]].map(([a, b, c, d]) => [...k.at(a, b), ...k.at(c, d)]), valve: { at: k.at(16, 160), r: 26, wheel: [...k.at(7, 160.5), 76.5] }, mop: { door: [...k.at(0, 117), 50], way: [k.at(24, 130), k.at(24, 212)] } });
}

/** Шестой: навстречу несут диван. Проход узкий, в нём помещается или диван, или рояль: пропустить можно, только загнав рояль в нишу. */
export function sofa() {
  const k = builder(true), { W, D } = corridor(k, { paint: 'dusty', low: 'tile6', top: 'tile4', nook: [132, 216, 44], lane: 58 }); flat(k, 250, 50); flat(k, 330, 50); shaft(k, 404, 50);
  k.box(150, 0, 80, 44, 1, 30, 'frame').box(152, 1, 82, 19, 0.6, 26, 'lit').box(173, 1, 82, 19, 0.6, 26, 'lit').box(298, 0, 78, 12, 1, 15, 'paper').box(378, 0, 76, 14, 1, 11, 'cream').box(380, 1, 79, 6, 0.4, 5, 'ochre');
  plant(k, 464, 84, 50); k.box(446, 86, 50, 12, 8, 9, 'card'); k.box(410, 109, 0, 48, 4, 26, 'chalk').box(452, 116, 0, 20, 52, 12, 'card', { solid: true }).box(454, 120, 12, 15, 20, 10, 'card');
  const [sx, sy] = k.at(350, 286); return Object.assign(k.L, { size: [D, W], start: { x: sx, y: sy, a: k.turn(Math.PI / 2) }, spawn: [[350, 236], [328, 240], [374, 240], [424, 236]].map((q) => k.at(...q)), exit: (p, f) => f.passed && p.y < 52, songs: ['first', 'smoke'], air: 'stairs', light: [1.06, 0.97, 0.86],
    sofa: { way: [[-30, 24], [66, 24], [250, 24], [350, 46], [350, 260], [352, 390]].map((q) => k.at(...q)), rest: 1, clear: 45 } });
}

/** Седьмой: день рождения. Гости водят хоровод прямо на площадке. */
export function party(over = false) {
  const k = builder(), lx = 176, { W, D } = corner(k, lx, { paint: 'mustard', low: 'tile6', top: 'tile3' }); flatY(k, 112, 50, true); k.box(0.4, 114, 50, 0.8, 30, 46, over ? 'dark' : 'lit'); flatY(k, 236, 50); shaft(k, 60, 50);
  // гирлянда флажков, шарики, стол с угощением
  const flag = ['red', 'mint', 'ochre', 'blue', 'pink']; for (let i = 0; i < 20; i++) { const z = 101 - Math.abs((i % 5) - 2) * -2.2; k.box(0, 14 + i * 13, z, 1, 7, 7, flag[i % 5]); } for (let i = 0; i < 12; i++) k.box(6 + i * 14, 0, 103 + Math.abs((i % 5) - 2) * 2, 7, 1, 7, flag[(i + 2) % 5]);
  for (const [y, z, m] of [[158, 88, 'red'], [166, 94, 'blue'], [152, 96, 'ochre'], [100, 90, 'mint'], [92, 96, 'pink']]) k.box(1, y, z, 8, 8, 10, m);
  k.box(4, 196, 50, 22, 34, 14, 'cream', { solid: true }).box(8, 202, 64, 11, 11, 6, 'pink').box(10, 204, 70, 7, 7, 3, 'white').box(13, 207, 73, 1.4, 1.4, 5, 'glow').box(9, 219, 64, 4, 4, 6, 'mint').box(17, 217, 64, 4, 4, 6, 'ochre'); for (let i = 0; i < 26; i++) k.box(28 + ((i * i * 31 + i * 17) % 137), 20 + ((i * i * 13 + i * 71) % 241), 50, 2.4, 2.4, 0.6, flag[i % 5]);
  if (over) { k.item('guest', 92, 150, 0.5, { who: 0 }).item('guest', 74, 226, 1.9, { who: 1 }).item('guest', 252, 262, 2.6, { who: 2 }); }
  return Object.assign(k.L, { size: [W, D], start: { x: 362, y: 146, a: 0 }, spawn: [[306, 160], [318, 196], [350, 196], [374, 196]], exit: (p) => p.x > lx + 120 && p.y < 84 && p.z > 90, songs: ['cake', 'quiet'], air: 'stairs', light: [1, 0.95, 0.98], dark: over ? 0.7 : 0.35, lamps: over ? [[60, 130, 96, 80, 0.8], [260, 200, 60, 120, 0.6]] : [[30, 130, 90, 110, 1], [110, 60, 100, 110, 0.8], [300, 220, 70, 130, 0.7]],
    box: { at: [22, 172], r: 26, spot: [10, 172] }, party: { ring: [100, 150, 46, 62], home: [[14, 72], [14, 92], [30, 186], [14, 248], [34, 240]], door: [0, 129, 50] } });
}

/** Восьмой: «у меня ребёнок спит». На полу резиновые уточки. */
export function hush(up = false) {
  const k = builder(), { W, D } = corridor(k, { paint: 'plum', low: 'tile5', top: 'tile4' }); flat(k, 136, 50); flat(k, 226, 50, true); shaft(k, 404, 50);
  k.box(276, 0, 76, 26, 1, 20, 'frame').box(278, 1, 78, 22, 0.4, 16, 'night').box(286, 1.4, 86, 5, 0.3, 5, 'cream').box(270, 4, 50, 7, 4, 3, 'pink').box(270, 10, 50, 7, 4, 3, 'pink').box(318, 0, 50, 12, 6, 40, 'wood').box(322, 6, 60, 4, 1, 26, 'gold').box(180, 0, 82, 12, 1, 15, 'paper'); plant(k, 112, 4, 50);
  k.box(410, 109, 0, 60, 3, 30, 'door2').box(448, 122, 0, 24, 30, 16, 'card', { solid: true });
  const ducks = up ? [[330, 60], [268, 34]] : [[338, 140], [366, 176], [318, 46], [272, 62], [226, 36], [168, 60]]; ducks.forEach(([x, y], i) => k.item('duck', x, y, i * 1.3));
  return Object.assign(k.L, { size: [W, D], start: { x: 350, y: 286, a: Math.PI / 2 }, spawn: [[350, 236], [328, 240], [374, 240], [424, 236]], exit: (p) => p.x < 52 && p.y < 100, songs: ['tiptoe', 'slavik'], air: 'night', light: [0.86, 0.84, 1.04], dark: 0.9, lamps: [[250, 40, 95, 120, 1.5], [350, 200, 60, 90, 0.9], [60, 40, 130, 80, 0.9]], quiet: true,
    nan: { door: [243, 0, 50], spot: [243, 34], home: [243, 12] } });
}

/** Девятый: короткий марш и квартира хозяйки. Стены со стороны зрителя срезаны, чтобы было видно комнату. */
export function top() {
  const k = builder(), W = 470, D = 310;
  k.floor(370, 150, W, 300, 0, 'tile5').stairs(280, 190, 370, 290, 'x', 50, 0, 9, 'step').floor(210, 150, 280, 300, 50, 'tile6', 50).floor(0, 0, 210, 300, 50, 'parquet', 50);
  // стены комнаты: обои, плинтус; дверь справа
  k.box(-8, -8, 0, 218, 8, 50 + H, 'wallp').box(-8, 0, 0, 8, 300, 50 + H, 'wallp').box(0, 0, 50, 210, 1.4, 4, 'wood').box(0, 0, 50, 1.4, 300, 4, 'wood');
  k.box(210, 0, 0, 6, 200, 60, 'cream').box(210, 264, 0, 6, 36, 60, 'cream').box(209, 196, 50, 8, 4, 52, 'wood').box(209, 264, 50, 8, 4, 16, 'wood').box(216, 144, 0, 64, 6, 62, 'mustard').box(280, 144, 0, 90, 6, 34, 'mustard').box(370, 144, 0, 100, 6, 40, 'mustard');
  k.wall(-20, -20, W + 20, 0).wall(-20, -20, 0, 330).wall(208, -20, 216, 200).wall(208, 264, 216, 330).wall(200, 140, W + 20, 152).wall(-20, 300, W + 20, 320).wall(W, 130, W + 20, 330).wall(280, 150, 372, 190).wall(280, 290, 372, 310);
  fence(k); k.box(W - 3, 150, 0, 3, 150, 6, 'plinth').box(216, 297, 50, 64, 3, 6, 'plinth').box(0, 297, 50, 210, 3, 5, 'wood');
  // окно с закатом и место для рояля
  k.box(58, 0, 72, 74, 1, 40, 'frame').box(61, 1, 75, 33, 0.6, 34, 'sunset').box(96, 1, 75, 33, 0.6, 34, 'sunset').box(46, 0, 66, 12, 2.4, 48, 'red').box(132, 0, 66, 12, 2.4, 48, 'red').box(42, 0, 113, 106, 3, 3, 'wood'); k.box(56, 26, 50, 78, 62, 0.8, 'rug').box(52, 22, 50, 86, 70, 0.5, 'gold');
  // шкаф, полка с книгами, телефон на тумбочке, стол с чашками и самоваром
  k.box(0, 96, 50, 20, 44, 46, 'wood', { solid: true }).box(20, 98, 54, 0.8, 19, 38, 'door2').box(20, 119, 54, 0.8, 19, 38, 'door2'); k.box(0, 168, 78, 8, 34, 2, 'wood'); for (let i = 0; i < 9; i++) k.box(1, 170 + i * 3.4, 80, 5, 2.8, 7 + (i % 3), ['red', 'blue', 'mint', 'ochre'][i % 4]);
  k.box(166, 0, 50, 24, 16, 18, 'wood', { solid: true }).box(171, 5, 68, 13, 8, 4, 'red').box(173, 7, 72, 9, 3, 2, 'eye'); k.box(24, 222, 50, 44, 46, 15, 'cream', { solid: true }).box(41, 240, 65, 10, 10, 13, 'gold').box(43.5, 242.5, 78, 5, 5, 4, 'gold'); for (const [x, y] of [[29, 228], [58, 228], [29, 258], [58, 258]]) k.box(x, y, 65, 5, 5, 4, 'white').box(x + 1, y + 1, 69, 3, 3, 0.4, 'clay');
  k.box(12, 236, 50, 9, 14, 12, 'red', { solid: true }).box(72, 236, 50, 9, 14, 12, 'red', { solid: true }); plant(k, 6, 8, 50); plant(k, 190, 184, 50); k.box(150, 0, 86, 12, 1, 14, 'frame').box(152, 1, 88, 8, 0.4, 10, 'sepia'); k.box(222, 172, 50, 26, 16, 0.7, 'mat');
  return Object.assign(k.L, { size: [W, D], start: { x: 416, y: 240, a: 0 }, spawn: [[396, 172], [420, 184], [444, 176], [400, 288]], exit: (p, f) => f.turn && p.x > 400 && p.z < 2, songs: ['nine', 'tea'], air: '', light: [1.08, 0.95, 0.86], dark: 0.25, lamps: [[110, 150, 112, 130, 0.8]],
    host: { in: [192, 232], aside: [160, 276], phone: [178, 26], table: [92, 250] }, shoes: { at: [236, 200], r: 24, row: [224, 160] }, rug: [95, 57], tea: { at: [48, 245], r: 46 } });
}
function fence(k) { for (let i = 0; i < 40; i++) for (const y of [190, 288]) k.box(280 + i * 2.2, y, 62.5 - (i * 50) / 40, 2.4, 2.4, 2, 'wood'); for (let i = 0; i <= 8; i++) for (const y of [190, 288]) k.box(280 + i * 11, y, 50 - i * 6.2, 2, 2, 13, 'iron'); for (let i = 0; i < 4; i++) k.box(278, 152 + i * 11, 50, 2, 2, 13, 'iron'); k.box(278, 152, 63, 2.4, 40, 2, 'wood'); }
export const UP = { ded, flood, sofa, party, hush, top };
