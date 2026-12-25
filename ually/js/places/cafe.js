// Кафе на углу. Внутри — стойка у правой стены и столик у окна, снаружи — второй столик, вывеска на столбе и спуск в метро.
// Передних стен нет, от них остался низкий порог: так видно, что внутри.
import { line } from '../iso.js';
import { GLYPHS } from '../font.js';
import { books, chair, frame, print, table, tiles, wall } from '../kit.js';
import { TEXT } from '../../texts.js';

export const W = 184, D = 122, H = 60, FLOOR = 3;
const IN = [106, 82], WIN = [24, 70, 18, 47], GATE = [30, 54];   // пол кафе, окно в левой стене, проём двери
export const WINDOW = [27, 45], STREET = [137, 90];   // середины столиков: у окна и на улице

const MACHINE = ['  .   .  ', ' ### ### '];
const BUNS = ['    .....    ', '  ..     ..  ', ' .  ..  .. . ', ' . .##..##. .', '. .#..##..#. .', '. .####.###. .', '#############'];
const TEA = ['   ..    ', '  .##.   ', '.......  ', '.......##', '.......# ', '.......##', ' .....   ', '#########'];
const COFFEE = [' ##### ', '#######', '.......', '.......', '#######', '#######', '#######', ' ..... ', ' ..... ', ' ..... '];
const COCOA = ['  .. ..  ', ' ...... ', '#######  ', '.......##', '.......# ', '.......# ', '.......##', '.......  '];
const DRUNK = [' .....   ', '.......##', '.......# ', '.......# ', '.......##', '#######  '];
export const CUPS = { tea: TEA, coffee: COFFEE, cocoa: COCOA };
/** Где стоят чашки на стойке. */
export const SHELF = { tea: [48, 19], coffee: [57, 19], cocoa: [66, 19] };
// велосипед нарисован сразу в изометрии, вдоль оси x: линии и бумага внутри колёс
const BIKE = [
  ' =          =              =',
  '=-==      ==-==          ==-=',
  ' =--==   =-----=       ==---=',
  '  ==--== =------=    ==----=',
  '   ===--=====---=  ==----==',
  '  =-------===--= ==-----=',
  ' =----------==--=----==--=',
  ' =--=====--=----=--== =--=',
  ' =--======--=-----=== =--=',
  ' =--=======--=-------==--=',
  ' =--======----=--=-----=--=',
  ' =--====--===-=--====-----=',
  '  =-====--===----=   ==---=',
  '  =--===----=----== ==--=--=',
  '   =--====-----=---=-------==',
  '    =--=====-----------------=',
  '     =--=====-------=---==----=',
  '      =--------=--===--===--=--=',
  '       =------==-=  =--===--==--=',
  '        ======--=   =--===--===-=',
  '              ==    =--====--==--=',
  '                     =-====--===-=',
  '                     =--========--=',
  '                      =-========--=',
  '                      =--=======--=',
  '                       =--======--=',
  '                        =---===---=',
  '                         =-------=',
  '                          ==----=',
  '                            ====',
];
const BUSH = ['   .#.  .#.  .#.   ', ' .##.#.#.##.##.#.. ', '.#.####.###.####.#.', '.##.##.###.##.###..', ' .#####.####.####. '];

const GLOW = 14;   // светится сама: видна белой и в темноте
/** Слово на вывеске — тем же шрифтом, что и весь текст, вдвое крупнее. */
function letters(word, c) { const rows = []; for (let y = 0; y < 7; y++) { const r = [...word].map((l) => (GLYPHS.get(l) || [])[y] || '').map((s) => [...s].map((p) => (p === '#' ? c + c : '  ')).join('')).join('  '); rows.push(r, r); } return rows; }
/** Светлое на рисунке горит само. */
const shine = (f, on) => (on ? (u, v) => { const t = f(u, v); return t === 1 ? GLOW : t; } : f);
/** Стул, перевёрнутый ножками вверх. */
function upturned(k, [x, y, z]) {
  k.box([x, y, z], [10, 10, 2], { tone: 0.5, top: 0.9, ghost: true }); for (const [a, b] of [[0, 0], [8, 0], [0, 8], [8, 8]]) k.box([x + a, y + b, z + 2], [2, 2, 8], { tone: 0.4, top: 0.95, ghost: true });
}
function round(k, [x, y], z) { k.disc([x, y, z], 5, 1, { tone: 0.5, clear: true }); k.box([x - 1, y - 1, z + 1], [2, 2, 11], { tone: 0.3 }); k.disc([x, y, z + 12], 11, 2, { tone: 0.6, top: 0.97 }); }

/** st: sign — вывеска горит, chairA и chairB — стулья спущены, order — заказы приняты, cup — что у Юны в руках, tea и coffee — уже на столиках, cocoa — выпито. */
export function build(k, st = {}) {
  // тротуар и пол кафе
  k.box([0, 0, -7], [W, D, 7], { top: tiles(0.97, 23), left: (u, v) => (v >= 5 && v < 6 ? line(0.95) : 0.95), right: (u, v) => (v >= 5 && v < 6 ? line(0.6) : 0.6), floor: true });
  k.next(); k.box([0, 0, 0], [IN[0], IN[1], FLOOR], { top: (u, v) => ((Math.floor((u + 2) / 13) + Math.floor((v + 4) / 13)) & 1 ? 0.5 : 1), left: 0.6, right: 0.4, floor: true });
  k.next(); wall(k, 'y', [0, 0, 0], IN[1], H, [WIN], { paint: (u, v) => (v < 21 ? (Math.floor(u) % 6 === 0 ? line(0.6) : 0.6) : v < 22 ? line(1) : 1), edge: 0.9 });
  k.next(); wall(k, 'x', [0, 0, 0], IN[0], H, [], { paint: (u, v) => (v < 22 ? 0.6 : 1), edge: 0.75 }); k.box([-4, -4, 0], [4, 4, H], { top: 0.95, join: 'wally' }); k.shutter([-4, -4, H], [IN[0] + 4, IN[1] + 4, 3]);
  // окно
  k.next(); k.box([-1, WIN[0] - 2, WIN[2] - 2], [5, WIN[1] - WIN[0] + 4, 2], { tone: 0.6, top: 0.95, ghost: true }); for (const y of [WIN[0], 46, WIN[1] - 1]) k.box([-3, y, WIN[2]], [1, 1.01, WIN[3] - WIN[2]], { tone: 0.2, ghost: true, clear: true }); k.box([-3, WIN[0], 36], [1, WIN[1] - WIN[0], 1.01], { tone: 0.2, ghost: true, clear: true });

  // за стойкой: полка с чашками, доска с меню, полосатый козырёк
  k.next(); k.box([26, 0, 34], [22, 6, 2], { tone: 0.5, ghost: true }); for (let i = 0; i < 4; i++) k.box([28 + i * 5, 1, 36], [3, 3, 4], { tone: i === 2 ? 0.2 : 0.95, ghost: true });
  k.next(); k.box([53, 0, 24], [30, 1, 20], { left: frame(30, 20, 1, line(1), (u, v) => ((v > 13 ? u > 7 && u < 21 && v < 16 : Math.floor(v) % 4 === 1 && (u < 13 || u > 18) && u > 3 && u < 25) ? 1 : 0.1)), tone: 0.5, ghost: true });
  k.next(); const stripe = (u) => (Math.floor(u / 6) % 2 ? GLOW : 0.12); k.box([18, 0, 53], [72, 9, 3], { top: stripe, left: stripe, right: 0.4, ghost: true }); for (let i = 0; i < 12; i++) k.box([18 + i * 6, 8, i % 2 ? 50 : 51], [6, 1, i % 2 ? 3 : 2], { tone: i % 2 ? GLOW : 0.12, ghost: true, clear: true });
  // стойка, витрина с булочками, шкаф
  k.next(); k.box([20, 13, FLOOR], [64, 11, 15], { left: (u, v) => (v > 12 ? line(0.5) : Math.floor(u) % 8 === 0 ? line(0.6) : 0.6), right: 0.35, top: 0.97 }); k.box([2, 1, FLOOR], [18, 23, 15], { left: frame(18, 15, 2, 0.6, 0.9), right: 0.35, top: 0.97 });
  k.next(); k.art([11, 14, 18], BUNS); k.next(); k.box([27, 14, 18], [16, 8, 13], { left: frame(16, 13, 1, line(0.8), (u, v) => (v > 7 ? (u > 2 && u < 12 && Math.floor(u) % 3 === 0 ? 0.1 : 0.8) : u > 2 && u < 11 ? 0.1 : 0.8)), right: 0.4, tone: 0.9, ghost: true }); k.art([34, 18, 31], MACHINE);
  k.next(); k.box([87, 1, FLOOR], [17, 14, 42], { left: (u, v) => (u < 1 || u >= 16 || Math.floor(v) % 14 === 0 ? line(0.85) : Math.abs(u - 8.5) < 1.5 && Math.floor(v) % 14 === 10 ? 0 : 0.85), right: 0.45, top: 0.95 });
  // чашки на стойке
  if (st.order) for (const id of ['tea', 'coffee', 'cocoa']) if (!st[id] && st.cup !== id) k.art([...SHELF[id], 18], CUPS[id]); else if (id === 'cocoa' && st.cocoa) k.art([...SHELF.cocoa, 18], DRUNK);

  // порог на месте передних стен и дверная рама
  k.next(); for (const [at, size] of [[[IN[0] - 3, 0, FLOOR], [3, GATE[0], 7]], [[IN[0] - 3, GATE[1], FLOOR], [3, IN[1] - GATE[1], 7]], [[0, IN[1] - 3, FLOOR], [IN[0] - 3, 3, 7]]]) k.box(at, size, { tone: 0.6, top: 0.95, left: 0.8, join: 'sill' });
  for (const y of [GATE[0] - 2, GATE[1]]) k.box([IN[0] - 3, y, FLOOR], [3, 2, 40], { tone: 0.3, right: 0.2, clear: true }); k.box([IN[0] - 3, GATE[0] - 2, FLOOR + 40], [3, GATE[1] - GATE[0] + 4, 3], { tone: 0.3, right: 0.2, ghost: true, clear: true }); k.box([IN[0], GATE[0] + 2, 0], [10, GATE[1] - GATE[0] - 4, 1], { top: frame(10, GATE[1] - GATE[0] - 4, 1, line(0.5), 0.5), tone: 0.3, floor: true });

  // столики: пока пол мыли, стулья подняли наверх
  k.next(); round(k, WINDOW, FLOOR); if (st.chairA) chair(k, [21, 56, FLOOR], [11, 11, 10]); else upturned(k, [WINDOW[0] - 5, WINDOW[1] - 5, FLOOR + 14]); if (st.tea) k.art([...WINDOW, FLOOR + 14], TEA);
  k.next(); round(k, STREET, 0); if (st.chairB) chair(k, [131, 101, 0], [11, 11, 10]); else upturned(k, [STREET[0] - 5, STREET[1] - 5, 14]); if (st.coffee) k.art([...STREET, 14], COFFEE);

  // вывеска на столбе и провод
  k.next(); k.box([148, 14, 0], [3, 3, 40], { tone: 0.4, right: 0.2 }); const word = letters(TEXT.cafe.sign, st.sign ? '.' : '#'), wide = Math.max(...word.map((r) => r.length)) + 8;
  k.box([149.5 - wide / 2, 15, 38], [wide, 4, 20], { left: frame(wide, 20, 1, line(0.5), shine(print(word, 18, st.sign ? 0.05 : 0.8, 3, 2), st.sign)), tone: 0.6, right: 0.3, ghost: true });
  k.next(); const wire = { tone: 0.05, ghost: true, clear: true }; k.box([IN[0], 10, 8], [1, 6, 7], { right: frame(6, 7, 1, line(1), 0.9), tone: 0.8, ghost: true }); if (st.sign) k.box([107, 12, 10], [3, 2, 2], wire); k.box([st.sign ? 109 : 122, 12, 0], [st.sign ? 39 : 26, 1.01, 1], wire); if (!st.sign) k.box([118, 11, 0], [4, 3, 3], { ...wire, top: 0.9 });

  // у переднего порога: диванчик, полка с книгами и вешалка; у входа меловая доска
  k.next(); k.box([44, 66, FLOOR], [34, 11, 8], { tone: 0.8, top: (u) => (Math.abs(u - 17) < 0.6 ? line(0.95) : 0.95), right: 0.4 }); k.box([44, 75, FLOOR + 8], [34, 3, 7], { tone: 0.7, right: 0.4 });
  k.next(); k.box([5, 70, FLOOR], [28, 8, 4], { tone: 0.6, right: 0.4 }); books(k, [6, 71, FLOOR + 4], [8, 8, -9, 7, 9, -8, 0, 8, -7], {});
  k.next(); k.box([110, 62, 0], [9, 7, 13], { left: frame(9, 13, 1, 0.8, (u, v) => (v > 3 && Math.floor(v) % 3 === 0 && u > 1 && u < 6 ? 1 : 0.1)), right: 0.5, top: 0.8 });

  // велосипед, кусты в ящике
  k.next(); k.art([66, 112, 0], BIKE, { plane: [2, 15] }); k.box([62, 109, 14], [9, 6, 6], { tone: 0.9, right: 0.45, left: (u) => (Math.abs(u - 4.5) < 1 ? 0.3 : 0.9), top: (u) => (Math.abs(u - 4.5) < 1 ? 0.4 : 0.95), ghost: true });
  k.shutter([65, 111, 0], [34, 2, 12], { ghost: false, clear: true }); for (const x of [67, 86]) k.shutter([x, 111.5, 1], [10, 1, 10]);
  k.next(); k.box([6, 88, 0], [24, 9, 8], { tone: 0.7, left: (u, v) => (Math.floor(v) % 4 === 3 ? line(0.7) : 0.7) }); k.art([18, 93, 8], BUSH);

  // спуск в метро
  k.next(); for (let i = 0; i < 4; i++) k.box([W + i * 7, 50, -9 - i * 4], [7, 26, 5], { top: 0.8 - i * 0.18, left: 0.7 - i * 0.15, right: 0.4, floor: true });
  k.next(); for (const y of [47, 76]) { k.box([W - 26, y, 0], [28, 3, 9], { tone: 0.6, left: bars, top: 0.95 }); } k.box([W - 24, 76, 9], [3, 3, 25], { tone: 0.4, right: 0.2 }); k.box([W - 30, 75, 32], [15, 5, 15], { left: frame(15, 15, 1, line(0.2), shine(print(['..     ..', '...   ...', '.... ....', '.. ... ..', '..  .  ..', '..     ..', '..     ..', '..     ..'], 13, 0.05, 2, 2), true)), tone: 0.5, right: 0.3, ghost: true });
}
const bars = (u, v) => (v > 7 || Math.floor(u) % 4 === 0 ? line(0.6) : 0.6);
export const LOOK = {
  // солнце только встало и светит с улицы: в кафе оно достаёт до порога, дальше светят лампы над стойкой
  silent: (st) => ({ day: true, crisp: true, base: [0.56, 0.6, 0.44], sun: { to: [-0.42, 0.8, 0.62], power: 0.75 }, lamps: [{ at: [56, 44, 50], far: 120, power: 0.7, soft: true }, ...(st.sign ? [{ at: [149, 44, 44], far: 90, power: 0.8, soft: true }] : [])] }),
  heard: (st) => ({ day: false, base: [0.05, 0.08, 0.04], lamps: [{ at: [56, 44, 46], far: 84, power: 0.9, soft: true }, ...(st.sign ? [{ at: [149, 46, 44], far: 84, power: 1, soft: true }] : [])] }),
};
