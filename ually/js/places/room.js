// Комната Юны, 6 утра. x — вдоль правой стены (к зрителю вправо), y — вдоль левой (к зрителю влево).
import { line } from '../iso.js';
import { boards, books, boardsV, chair, frame, print, table, tiles, wall } from '../kit.js';

export const W = 124, D = 112, H = 62;
const WIN = [22, 62, 22, 50], DOOR = [82, 104, 0, 43];   // окно и дверь в левой стене: от, до, снизу, сверху
const beams = (u, v) => (v >= 32 && v < 35 ? 0.5 : v < 3 ? 0.2 : 1);

const FICUS = [
  '      ...      ', '  ... .#.. ... ', ' ..#.. .#.  .#..', '  ..#.. #...#.. ', '    ..#.#.#..   ', ' ...  ..#..  ...', '..#....##...#.. ', ' ...##. #.##..  ', '     .#.#.      ', '      ..#.      ', '        #       ', '        #       '];
const FICUS_SAD = ['       ..   ', '      ..#.  ', ' ...  .#    ', '..#.. #  ...', '.#. ..# ..#.', '.#    #.#.#.', '..    #   ..', '      #     ', '      #     '];
const KETTLE = ['    ...     ', '   .   .    ', '   .   .    ', '    ###     ', '#. .....    ', ' ........   ', '  .......#  ', '  ......##  ', '   .####    '];
const CAN = ['  ###      ', ' #   #   ..', ' #   #  .. ', '#..... ..  ', '#........  ', ' ......    ', ' ......    ', ' ......    '];
const CLOCK = ['..   ..', ' ..... ', '...#...', '...#...', '...##..', '.......', ' ..... ', ' .   . '];
const CUP = ['....', '....', '....', ' .. '];
const ASLEEP = ['   ####   ', '  ######  ', ' ####.... ', ' ###.#.#. ', ' ###..... ', '  ##....  '];
const PHONES = ['  .....  ', ' .     . ', '.       .', '...   ...', '.#.   .#.', '...   ...'];
const CAT = [' #   # ', ' ##### ', '#.###.#', '#######', ' ##### ', ' ##### ', '#######', '#######'];

/** st — что уже сделано: blinds — окно открыто, watered — фикус полит, phones — наушники взяты, awake — Юна встала. */
export function build(k, st = {}) {
  k.box([0, 0, -7], [W, D, 7], { top: boards(0.8, 9, 52), left: (u, v) => (v >= 5 && v < 6 ? line(0.95) : 0.95), right: (u, v) => (v >= 5 && v < 6 ? line(0.6) : 0.6), floor: true });
  k.next(); wall(k, 'y', [0, 0, 0], D, H, [WIN, DOOR], { paint: beams, edge: 0.9 });
  k.next(); wall(k, 'x', [0, 0, 0], W, H, [], { paint: (u, v) => (v < 32 && v >= 3 && Math.floor(u) % 31 === 30 ? line(0.97) : beams(u, v)), edge: 0.75 });
  k.box([-4, -4, 0], [4, 4, H], { top: 0.95, join: 'wally' }); k.shutter([-4, -20, H], [4, D + 40, 200]);

  // окно: рама, жалюзи или открытые створки
  k.next(); k.box([-1, WIN[0] - 2, WIN[2] - 2], [3, WIN[1] - WIN[0] + 4, 2], { tone: 0.6, ghost: true });
  k.box([-1, WIN[0] - 2, WIN[3]], [2, WIN[1] - WIN[0] + 4, 2], { tone: 0.6, ghost: true });
  if (st.blinds) { k.box([-3, WIN[0], WIN[3] - 4], [2, WIN[1] - WIN[0], 4], { tone: 0.8, ghost: true }); for (const y of [WIN[0], 41, WIN[1] - 1]) k.box([-3, y, WIN[2]], [1, 1.01, WIN[3] - WIN[2]], { tone: 0.2, ghost: true }); }
  else for (let z = WIN[2]; z < WIN[3]; z += 4) k.box([-3, WIN[0], z], [2, WIN[1] - WIN[0], 3], { tone: 0.9, ghost: true });

  // дверь
  k.next(); const dw = DOOR[1] - DOOR[0], dh = DOOR[3]; k.box([-3, DOOR[0], 0], [2, dw, dh], { right: frame(dw, dh, 2, 0.35, (u, v) => (v > 20 && v < 35 && u > 2 && u < dw - 7 ? (Math.floor(u) % 5 === 0 || Math.floor(v) % 6 === 0 ? line(0.95) : 0.95) : u > dw - 7 && u < dw - 5 && v > 14 && v < 18 ? 0 : 0.6)), tone: 0.5 });
  k.box([-1, DOOR[0] - 3, 0], [2, 3, dh + 3], { tone: 0.3, ghost: true }); k.box([-1, DOOR[1], 0], [2, 3, dh + 3], { tone: 0.3, ghost: true }); k.box([-1, DOOR[0] - 3, dh], [2, dw + 6, 3], { tone: 0.3, ghost: true });
  k.box([1, DOOR[0], 0], [11, dw, 1], { top: frame(11, dw, 1, line(0.5), 0.5), tone: 0.3, floor: true });

  // стол с компьютером
  k.next(); table(k, [16, 1, 0], [46, 17, 21], { tone: 0.55 }); k.box([46, 2, 3], [14, 14, 15], { left: (u, v) => (Math.floor(v) % 7 === 0 ? line(0.8) : Math.floor(v) % 7 === 4 && u > 5 && u < 9 ? 0 : 0.8), tone: 0.6 });
  k.next(); k.box([24, 5, 21], [7, 4, 2], { tone: 0.3, ghost: true }); k.box([19, 5, 23], [18, 3, 14], { left: frame(18, 14, 2, 0.95, st.pc ? 1 : 0.02), tone: 0.8, ghost: true }); k.box([20, 12, 21], [15, 5, 1], { top: (u, v) => (Math.floor(u) % 3 === 2 || Math.floor(v) % 2 === 1 ? line(0.95) : 0.95), tone: 0.6, ghost: true });
  k.art([41, 8, 21], CLOCK); if (!st.phones) k.art([54, 11, 21], PHONES);
  k.next(); chair(k, [22, 23, 0], [14, 13, 12], { back: 11 });

  // полка с книгами, плакат, шкаф
  k.next(); k.box([18, 0, 44], [42, 8, 2], { tone: 0.5, ghost: true }); books(k, [20, 0, 46], [9, -10, 9, 8, -8, 10, 0, 0], {}); k.art([55, 4, 46], CAT);
  k.next(); k.box([68, 0, 34], [17, 1, 21], { left: frame(17, 21, 1, line(0.95), print([' ........... ', ' .....###... ', ' ....#####.. ', ' ....#####.. ', ' .....###... ', ' ........... ', ' ..#........ ', ' .###...#... ', ' #####.###.. ', ' ########### ', ' ########### ', ' ##.##.##.## ', ' ########### '], 18, 1, 1, 1)), tone: 0.9, ghost: true });
  k.next(); k.box([92, 1, 0], [30, 18, 53], { left: (u, v) => (u < 1 || u >= 29 || v < 3 || v >= 52 || Math.abs(u - 15) < 0.6 ? line(0.85) : (Math.abs(u - 12) < 1 || Math.abs(u - 18) < 1) && v > 22 && v < 30 ? 0 : 0.85), right: 0.45, top: 0.95 }); k.box([97, 4, 53], [13, 11, 7], { tone: 0.9, right: 0.5, ghost: true });

  // тумба с фикусом у окна
  k.next(); k.box([2, 64, 0], [13, 14, 14], { tone: 0.8, right: frame(14, 14, 2, 0.8, 0.5) }); k.disc([8.5, 71, 14], 5, 7, { tone: 0.5, top: 0.1, ghost: true }); k.art([8.5, 71, 21], st.watered ? FICUS : FICUS_SAD); if (!st.can) k.art([22, 72, 0], CAN);

  // коврик, низкий столик с чайником
  k.next(); k.disc([54, 66, 0], 24, 0.4, { top: (u, v) => { const r = Math.hypot(u - 24, v - 24); return r > 22.8 ? line(0.95) : r > 19 ? 0.95 : r > 15 ? 0.45 : r > 12 ? 0.95 : 0.45; }, left: 0.95, ghost: true, floor: true, clear: true });
  k.next(); table(k, [44, 57, 0], [20, 18, 10], { tone: 0.6, thick: 2 }); k.art([51, 64, 10], KETTLE); k.art([58, 70, 10], CUP);

  // матрас с одеялом
  k.next(); k.box([78, 32, 0], [42, 26, 4], { tone: 0.95, left: 0.75, right: 0.6, floor: true }); k.box([108, 35, 4], [10, 20, 3], { tone: 0.97, left: 0.6, ghost: true }); if (st.awake) k.box([78, 31, 4], [16, 28, 3], { top: (u, v) => (Math.floor(u + v * 0.5) % 6 === 0 ? line(0.9) : 0.9), left: 0.5, right: 0.4, ghost: true }); else k.box([77, 31, 4], [30, 28, 5], { top: (u, v) => (Math.floor(u + v * 0.5) % 7 === 0 ? line(0.95) : 0.95), left: 0.5, right: 0.4, ghost: true }); if (!st.awake) k.art([110, 47, 7], ASLEEP, { lift: 6 });

  // телевизор
  k.next(); k.box([82, 84, 0], [26, 16, 9], { tone: 0.6, left: frame(26, 9, 2, 0.6, 0.1), top: 0.9 }); k.box([86, 86, 9], [18, 12, 15], { left: frame(18, 15, 2, 0.8, (u, v) => (u > 10 ? (Math.floor(v) % 3 === 0 ? 0 : 0.8) : 0.05)), tone: 0.75, right: 0.4, ghost: true }); k.art([95, 91, 24], ['#     #', ' #   # ', '  # #  ', '   #   ']);
  // стопка коробок у стены
  k.next(); k.box([110, 66, 0], [12, 12, 9], { tone: 0.9, right: 0.5, left: (u, v) => (Math.abs(u - 6) < 1.5 ? 0.5 : 0.9), top: (u) => (Math.abs(u - 6) < 1.5 ? 0.5 : 0.9) });
}
export const LOOK = {
  // окно открыто: солнце кладёт на пол светлую полосу, а небо подсвечивает всю комнату, и тень остаётся только за мебелью
  silent: (st) => (st.blinds ? { day: true, crisp: true, grooves: true, base: [0.48, 1, 0.7], sun: { to: [-1, -0.22, 0.42], power: 1.2 }, lamps: [{ at: [4, 42, 60], far: 330, power: 1.35 }] } : { day: true, grooves: true, base: [0.71, 0.62, 0.45] }),
  heard: (st) => ({ day: false, grooves: true, base: [0.06, 0.1, 0.05], lamps: [{ at: [54, 66, 30], far: 74, power: 0.85, soft: true }] }),
};
