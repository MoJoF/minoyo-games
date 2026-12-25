// Метро, станция «Обычная». Слева лестница с улицы и вестибюль с турникетами, дальше платформа, у правой стены — пути.
// Поезд — такой же предмет, как и остальные: пока он едет, его рисует train() отдельно, а когда встал, он часть сцены и в него можно войти.
import { line } from '../iso.js';
import { GLOW, face, frame, letters, print, shine, tiles, wall } from '../kit.js';
import { TEXT } from '../../texts.js';

export const W = 212, D = 100, H = 66, EDGE = 38;
const LOW = -14, CAR = [64, 198], ROOF = 44, DOORS = [[84, 104], [148, 168]], GATE = [68, 14];   // уровень рельсов, вагон, крыша, двери, турникеты: где и какой длины
/** Что здесь ездит: far — сколько ехать до остановки, span — за этими границами x поезда не видно, rest — каким место станет, когда он приедет. */
export const MOVER = { build: (k) => train(k, false), far: 208, span: [-3, W], rest: { train: 1, shut: 1 } };

export const TOKEN = [' ### ', '#...#', '#.#.#', '#...#', ' ### '];
export const CLIP = ['## ##', ' #.# ', ' #.# ', '.....', ' #.# ', ' #.# ', '## ##', '#   #'];
// афиша парка: утка на пруду
const DUCK = ['    ....', '   ......', '   .#......', '   .....', '    ...', '     ..      .', '    ....   ...', '   ..........', '   .........', '    .......', '', '..  ...  ...  ...', '  ..   ..   ..', '', '    ........'];
const DISH = ['     ###     ', '    #...#    ', '    #.#.#    ', '    #...#    ', '  ...###...  ', '.............', ' ........... '], EMPTY = ['   .......   ', ' ..#######.. ', '.............', ' ........... '];
const GUITAR = ['    ###    ', '    #.#    ', '    ###    ', '     #     ', '     #     ', '     #     ', '     #     ', '   #####   ', '  ##.#.##  ', '  ##.#.##  ', '   #.#.#   ', '  ##...##  ', ' ##.....## ', ' ###...### ', ' ######### ', ' ##.....## ', '  #######  '];
const NOTES = [' ............. ', ' .##..#...##.. ', ' .......#..... ', ' .#..##...#.#. ', ' ............. ', ' ..##..#.##.#. ', ' .#....#...... ', ' ....##..#.##. ', '...............', '    ##   ##    '];
const HELD = NOTES.map((r, y) => (y < 3 ? r.slice(0, 6) + ['###', '#.#', '###'][y] + r.slice(9) : r));

/** Поезд у платформы: хвостовой вагон уходит в тоннель, в переднем можно ехать. open — двери открыты. */
export function train(k, open) {
  const skin = (u, v) => (v < 6 ? 0.2 : v >= 11 && v < 14 ? 0.08 : v > 48 && v < 49 ? line(0.97) : 0.97), side = (a, b, holes) => wall(k, 'x', [a, 36, -8], b - a, ROOF + 8, holes, { thick: 2, join: `side${a}`, paint: skin, edge: 0.5, cap: 0.9, right: 0.3 });
  const glass = (from, to) => [from, to, 20, 43], shell = (a, b) => {
    k.box([a, 8, -8], [b - a, 2, ROOF + 8], { tone: 0.6, left: (u, v) => (v > 24 && v < 43 && (u + 22) % 44 > 4 && (u + 22) % 44 < 40 ? 0.08 : 0.8) }); k.box([a, 10, -3], [b - a, 26, 3], { top: (u) => (u % 11 < 1 ? line(0.8) : 0.8), tone: 0.3 });
    k.box([a, 8, ROOF], [b - a, 28, 3], { top: (u, v) => (v < 1.2 || v > 26.8 || (v > 9 && v < 19 && u % 40 > 12 && u % 40 < 30 && (Math.floor(u) % 3 === 0 || v < 10 || v > 18)) ? line(0.97) : 0.97), left: 0.6, right: 0.4 });
  };
  // хвостовой вагон
  k.next(); shell(-6, CAR[0] - 6); side(-6, CAR[0] - 6, [glass(12, 32), glass(36, 58)]); k.box([-6, 10, 0], [62, 8, 8], { tone: 0.5, top: 0.7 }); k.box([CAR[0] - 8, 8, -8], [2, 28, ROOF + 8], { right: 0.35, tone: 0.5 }); k.box([CAR[0] - 6, 16, -6], [6, 12, 40], { tone: 0.12 });
  // передний вагон: стены, окна, двери
  const [a, b] = CAR; k.next(); shell(a, b); k.box([a, 8, -8], [2, 28, ROOF + 8], { right: 0.8, tone: 0.5 });
  side(a, b, [glass(4, 16), ...DOORS.map(([p, q]) => [p - a, q - a, 8, 46]), glass(44, 61), glass(63, 80), glass(b - a - 20, b - a - 4)]);
  k.box([b - 2, 8, -8], [2, 28, ROOF + 8], { tone: 0.6, right: (u, v) => (v > 22 && v < 44 && u > 3 && u < 25 ? (Math.abs(u - 14) < 0.7 ? line(0.95) : 0.08) : v > 11 && v < 17 && (Math.abs(u - 6) < 3 || Math.abs(u - 22) < 3) ? GLOW : v < 6 ? 0.2 : 0.95) });
  // сиденья и поручни
  k.next(); for (const [x, w] of [[a + 3, 14], [108, 36]]) { k.box([x, 10, 0], [w, 9, 8], { tone: 0.45, left: 0.35, top: 0.95 }); k.box([x, 10, 8], [w, 2, 7], { tone: 0.6, top: 0.95 }); } k.box([174, 10, 0], [2, 24, ROOF], { tone: 0.6, right: 0.5, left: 0.7 });
  for (const x of [94, 126, 158]) k.box([x, 25, 0], [1.01, 1.01, ROOF], { tone: 0.9, ghost: true, clear: true });
  // двери: открытые створки спрятаны в стенках
  k.next(); for (const [p, q] of DOORS) {
    const m = (p + q) / 2, leaf = frame(10, 38, 1, line(0.97), (u, v) => (v > 12 && v < 32 && u > 1 && u < 7 ? 0.08 : v > 1 && v < 5 ? 0.08 : 0.97)); if (!open) for (const x of [p, m]) k.box([x, 34.6, 0], [10, 1, 38], { left: leaf, right: 0.4, tone: 0.8 }); k.box([p, 34, -3], [q - p, 6, 3], { top: 0.4, tone: 0.3, floor: true });
  }
}

/** st: token — жетон взят, gate — турникет открыт, clip — прищепка в руках, pinned — ноты прищеплены, clock — часы подведены, train — поезд стоит, shut — двери закрылись. */
export function build(k, st = {}) {
  // пути и платформа
  k.box([0, 0, LOW - 6], [W, EDGE, 6], { top: (u) => (u % 10 < 4 ? 0.3 : 0.6), left: 0.6, right: 0.4, floor: true }); for (const y of [14, 28]) k.box([0, y, LOW], [W, 2, 2], { tone: 0.3, top: 0.97 });
  const floor = tiles(0.97, 15); k.next(); k.box([0, EDGE, LOW - 6], [W, D - EDGE, 6 - LOW], { top: (u, v) => (v < 2 ? 0.6 : v < 7 ? (u % 4 < 2 && v > 3 && v < 5 ? 0 : v > 6 ? line(1) : 1) : floor(u, v)), left: (u, v) => (v >= 15 && v < 16 ? line(0.95) : v > 15 ? 0.95 : 0.6), right: (u, v) => (v >= 15 && v < 16 ? line(0.6) : 0.6), floor: true });
  // стены: в левой — тоннель, на правой — название станции
  const paint = (u, v) => { const z = v + LOW; return z < 0 ? 0.35 : z < 40 ? (z < 1 || Math.floor(u) % 14 === 0 && Math.floor(z / 10) % 2 || Math.floor(u + 7) % 14 === 0 && !(Math.floor(z / 10) % 2) || Math.floor(z) % 10 === 0 ? line(0.97) : 0.97) : z < 42 ? 0.2 : 0.97; };
  k.next(); wall(k, 'x', [0, 0, LOW], W, H - LOW, [], { paint, edge: 0.75 }); k.next(); wall(k, 'y', [0, 0, LOW], 62, H - LOW, [[6, EDGE, 0, 62]], { paint: (u, v) => (u > 3 && u < 41 && v < 65 ? (u < 4.2 || u > 39.8 || v > 63.8 ? line(0.6) : 0.6) : paint(u, v)), edge: 0.9 }); k.box([-4, -4, LOW], [4, 4, H - LOW], { top: 0.95, join: 'wally' });
  k.box([-9, 4, LOW], [4, 36, 64], { tone: 0, right: 0 });
  const word = letters(TEXT.metro.sign, '#'), wide = Math.max(...word.map((r) => r.length)) + 10, tall = word.length + 6; k.next(); k.box([118 - wide / 2, 0, 44], [wide, 1, tall], { left: frame(wide, tall, 1, 0, print(word, tall - 2, GLOW, 4, 2)), tone: 0.8, ghost: true });
  // схема линии и афиша
  k.next(); k.box([112, 0, 13], [40, 1, 20], { left: frame(40, 20, 1, line(1), (u, v) => (Math.abs(v - 9) < 1 && u > 4 && u < 34 ? 0 : [5, 14, 24, 33].some((x) => Math.hypot(u - x, v - 9) < 2.6) ? 0 : v > 13 && v < 16 && u > 4 && u < 20 ? 0.1 : GLOW)), tone: 0.6, ghost: true });
  k.box([28, 0, 8], [22, 1, 28], { left: frame(22, 28, 1, line(1), shine(print(DUCK, 26, 0.02, 2, 5), true)), tone: 0.6, ghost: true });

  // лестница с улицы
  k.next(); for (let i = 0; i < 4; i++) k.box([-8 * (i + 1), 66, LOW - 6 + i * 4], [8, 28, 10 - LOW], { top: 0.95, left: 0.7, right: 0.6, floor: true }); k.box([-32, 63, 12], [32, 3, 14], { tone: 0.7, top: 0.95 });
  // вестибюль: перегородка у путей, автомат с проездными, будка дежурной
  k.next(); k.box([0, EDGE, 0], [GATE[0], 3, 12], { tone: 0.7, top: 0.95, right: 0.4 });
  k.next(); k.box([3, 44, 0], [13, 12, 30], { left: 0.7, right: frame(12, 30, 1, line(0.5), (u, v) => (v > 15 && v < 26 && u > 1 && u < 8 ? GLOW : v > 7 && v < 10 && u > 2 && u < 7 ? 0 : 0.5)), top: 0.95 });
  k.next(); k.box([38, 43, 0], [26, 18, 13], { left: frame(26, 13, 2, 0.97, 0.6), right: 0.4, top: 0.9 }); for (const [x, y] of [[38, 43], [62, 43], [38, 59], [62, 59]]) k.box([x, y, 13], [2, 2, 21], { tone: 0.3, right: 0.2, clear: true }); k.box([36, 41, 34], [30, 22, 4], { tone: 0.5, right: 0.3, top: 0.95 });
  k.box([43, 49, 13], [8, 6, 5], { tone: 0.2, top: 0.6, ghost: true }); k.box([39, 61, 11], [24, 6, 2], { tone: 0.5, top: 0.97, ghost: true }); k.art([50, 65, 13], st.token ? EMPTY : DISH);
  // турникеты: проход и выход
  k.next(); for (const y of [62, 80, 97]) k.box([GATE[0], y, 0], [GATE[1], y > 90 ? 3 : 4, 14], { tone: 0.95, right: 0.5, left: (u, v) => (v > 9 && v < 11 ? 0.1 : 0.97), top: (u) => (u > 2 && u < 6 ? 0.1 : 0.97) });
  for (const [y, w, shut] of [[66, 14, !st.gate], [84, 13, true]]) if (shut) k.box([GATE[0] + 6, y, 3], [2, w, 8], { tone: 0.15, top: 0.95, right: 0.15 });

  // музыкант: табурет, гитара и ноты на пюпитре
  k.next(); k.box([116, 50, 0], [10, 10, 9], { tone: 0.4, top: 0.95, left: 0.5 }); k.art([113, 63, 0], GUITAR); k.next(); k.box([137, 55, 0], [1, 1, 14], { tone: 0.1, ghost: true, clear: true }); k.art([137, 55, 13], st.pinned ? HELD : NOTES);
  // скамейка с газетой, прищепка на полу
  k.next(); k.box([106, 86, 0], [3, 8, 6], { tone: 0.4 }); k.box([143, 86, 0], [3, 8, 6], { tone: 0.4 }); k.box([102, 85, 6], [48, 10, 2], { tone: 0.6, top: (u, v) => (Math.floor(v) % 4 === 3 ? line(0.95) : 0.95) }); k.box([110, 87, 8], [10, 7, 1], { top: (u, v) => (v < 2 || (Math.floor(v) % 2 && u > 1 && u < 8) ? 0.1 : 1), tone: 0.8, ghost: true });
  if (!st.clip && !st.pinned) k.art([160, 90, 0], CLIP);
  // часы на столбе
  k.next(); k.box([184, 84, 0], [3, 3, 30], { tone: 0.4, right: 0.2 }); const dial = face(21, 7, st.clock ? 40 : 10); k.box([175, 83, 30], [21, 5, 21], { left: shine(dial, true), right: 0.3, tone: 0.5, top: 0.9, ghost: true });
  k.next(); k.box([199, 44, 0], [9, 9, 11], { tone: 0.6, right: 0.4, top: frame(9, 9, 1, line(0.9), 0) });
  if (st.train) train(k, !st.shut);
}
const CABIN = [[94, 22, 40], [128, 24, 40], [160, 22, 40]];
export const LOOK = {
  silent: (st) => ({ day: true, crisp: true, base: [0.68, 0.7, 0.42], lamps: [{ at: [36, 78, 60], far: 110, power: 0.55, soft: true }, { at: [140, 72, 62], far: 130, power: 0.6, soft: true }, ...(st.train ? CABIN.map((at) => ({ at, far: 60, power: 0.5, soft: true })) : [])] }),
  heard: (st) => ({ day: false, base: [0.05, 0.08, 0.04], lamps: [{ at: [30, 80, 56], far: 84, power: 0.9, soft: true }, { at: [138, 74, 58], far: 92, power: 1, soft: true }, ...(st.train ? CABIN.map((at) => ({ at, far: 54, power: 1, soft: true })) : [])] }),
};
