// Гостиная. У правой стены торшер, диван под фотографиями, проигрыватель и пластинки, в углу холодильник, справа стойка с чайником. Слева окно, мамино пальто и дверь.
import { line } from '../iso.js';
import { GLOW, boards, chair, frame, print, table, wall } from '../kit.js';
import { JUNA_SIT, MOM_SIT, OLD, POST, RITA, TIM, TIMMOM } from '../people.js';

export const W = 156, D = 104, H = 62;
const WIN = [22, 56, 20, 49], DOOR = [78, 100, 0, 43];   // окно и дверь в левой стене: от, до, снизу, сверху
export const LAMP = [10, 10], SOFA = [47, 22], PLAYER = [91, 10], KETTLE = [145, 47], TABLE = [49, 42], RACK = { ship: 107, cat: 118, sun: 129 };
/** Где кто стоит в самом конце. */
export const CROWD = { post: [28, 74], timmom: [100, 74], tim: [84, 80], old: [112, 40], rita: [126, 62] };

/** Конверты пластинок, девять на девять. */
const ART = {
  ship: ['    #    ', '    ##   ', '   ###   ', '  ####   ', ' #####   ', '    #    ', '######## ', ' ######  ', '- - - - -'],
  cat: [' #   #   ', ' #####   ', ' #.#.#   ', ' #####   ', '  ####  #', '  ##### #', '  ######.', '  ##### .', '  # # #  '],
  sun: ['    #    ', ' #     # ', '   ###   ', '  #####  ', '# ##### #', '  #####  ', '   ###   ', ' #     # ', '    #    '],
};
const boxed = (rows) => ['###########', ...rows.map((r) => `#${[...r].map((c) => (c === '#' || c === '-' ? '#' : '.')).join('')}#`), '###########'];
/** Пластинка в руках у Юны. */
export const COVER = Object.fromEntries(Object.entries(ART).map(([id, rows]) => [id, boxed(rows)]));
const KETTLES = ['     ##       ', '   ......     ', '  ........### ', '.. .......  ##', ' ..........  #', '  .........  #', '  .........  #', '  ......... ##', ' .........### ', ' ..........   ', ' ..........   ', ' ##########   ', '############  '];
const CUP = { mom: ['.......  ', '.#.#.#.##', '..#.#.. #', '.#.#.#.##', ' .....   '], juna: ['.......  ', '#######.#', '....... #', '#######.#', ' .....   '] };
const PHONES = ['  .....  ', ' .     . ', '.       .', '...   ...', '.#.   .#.', '...   ...'], PARCEL = 6;
/** Фотография над диваном: мама, а рядом с ней — Юна или пустое место. */
const MOMS = ['                ', '   ###          ', '  #####         ', '  #...#         ', '  #...#         ', '   ...          ', '  ####          ', ' ######         ', ' ######         ', ' ######         ', ' ######         ', ' ######         '];
const BOTH = ['                ', '   ###          ', '  #####         ', '  #...#   ###   ', '  #...#  #####  ', '   ...   #...#  ', '  ####  ##...## ', ' ###### # ... # ', ' ######  .###.  ', ' ######  #####  ', ' ######  #####  ', ' ######  #####  '];
const SEA = ['      ..  ', '      ..  ', '          ', '   #      ', '  ###     ', ' #####    ', '- - - - - ', ' - - - - -'], PEAK = ['       ## ', '   #   ## ', '  ###     ', ' #### #   ', '##########', '##########', '##########'];
const mod = (a, n) => ((a % n) + n) % n;
/** Обои: внизу панель, выше — редкие точки в шахматном порядке. */
const paper = (u, v) => (v < 3 ? 0.4 : v < 18 ? (mod(u, 9) < 1 ? line(0.82) : 0.82) : v < 20 ? 0.5 : mod(v, 9) < 1 && mod(u + (mod(Math.floor(v / 9), 2) ? 6 : 0), 12) < 1.2 ? line(1) : 1);
const linen = (tone) => (u, v) => (mod(u + v * 0.5, 7) < 1 ? line(tone) : tone);

/** st: lamp — торшер горит, kettle — чайник вскипел, cups — чашки на столе, rec — какая пластинка у Юны в руках, record — наша играет, off — наушники сняты, bell — звонят в дверь, all — все пришли, gift — посылка на столе, sat — Юна села. */
export function build(k, st = {}) {
  k.box([0, 0, -7], [W, D, 7], { top: boards(0.86, 9, 48), left: (u, v) => (v >= 5 && v < 6 ? line(0.95) : 0.95), right: (u, v) => (v >= 5 && v < 6 ? line(0.6) : 0.6), floor: true });
  k.next(); wall(k, 'y', [0, 0, 0], D, H, [WIN, DOOR], { paint: paper, edge: 0.9 });
  k.next(); wall(k, 'x', [0, 0, 0], W, H, [], { paint: paper, edge: 0.75 }); k.box([-4, -4, 0], [4, 4, H], { top: 0.95, join: 'wally' }); k.shutter([-4, -20, H], [4, D + 40, 200]);

  // окно с занавесками
  k.next(); k.box([-1, WIN[0] - 2, WIN[2] - 2], [4, WIN[1] - WIN[0] + 4, 2], { tone: 0.6, top: 0.95, ghost: true }); for (const y of [WIN[0], 38.5, WIN[1] - 1]) k.box([-3, y, WIN[2]], [1, 1.01, WIN[3] - WIN[2]], { tone: 0.2, ghost: true, clear: true }); k.box([-3, WIN[0], 39], [1, WIN[1] - WIN[0], 1.01], { tone: 0.2, ghost: true, clear: true });
  k.next(); k.box([1, 14, 51], [1.5, 50, 1.5], { tone: 0.2, ghost: true, clear: true }); for (const y of [16, 55]) k.box([0, y, 12], [2, 7, 39], { tone: 0.9, right: (u) => (mod(u, 3) < 1 ? line(0.9) : 0.9), ghost: true, clear: true });

  // пальто на крючке, дверь, коврик
  k.next(); k.box([0, 64, 40], [2, 12, 2], { tone: 0.3, ghost: true }); k.box([0, 65, 15], [4, 10, 24], { tone: 0.35, top: 0.6, right: (u, v) => (Math.abs(u - 5) < 0.6 ? 0 : Math.abs(u - 7) < 0.7 && mod(v, 6) < 1.4 ? 1 : v < 2 ? 0.1 : 0.35), left: 0.2, ghost: true });
  k.next(); const dw = DOOR[1] - DOOR[0], dh = DOOR[3], leaf = frame(dw, dh, 2, 0.35, (u, v) => (u > dw - 7 && u < dw - 5 && v > 14 && v < 18 ? 0 : v > 22 && v < 34 && u > 4 && u < dw - 11 ? 0.9 : 0.6));
  if (st.all) k.box([1, DOOR[0] - 1, 0], [dw - 2, 2, dh], { left: leaf, tone: 0.5, right: 0.3, top: 0.9 }); else k.box([-3, DOOR[0], 0], [2, dw, dh], { right: leaf, tone: 0.5 });
  for (const y of [DOOR[0] - 3, DOOR[1]]) k.box([-1, y, 0], [2, 3, dh + 3], { tone: 0.3, ghost: true }); k.box([-1, DOOR[0] - 3, dh], [2, dw + 6, 3], { tone: 0.3, ghost: true }); if (st.all) k.shutter([-3, DOOR[0], 0], [2, dw, dh], { ghost: false, clear: true });
  k.box([2, DOOR[0] + 1, 0], [12, dw - 2, 0.6], { top: frame(12, dw - 2, 1, line(0.5), 0.5), tone: 0.3, ghost: true, clear: true });
  if (!st.sat) for (const y of [66, 71]) k.box([1, y, 0], [6, 3, 2], { tone: 0.3, top: (u) => (u < 3 ? 0.95 : 0.2), ghost: true });   // тапочки под пальто
  k.next(); table(k, [13, 48, 0], [9, 9, 9], { leg: 2, thick: 2, tone: 0.5 });

  // торшер
  k.next(); k.disc([...LAMP, 0], 4, 1, { tone: 0.5 }); k.box([LAMP[0] - 0.8, LAMP[1] - 0.8, 1], [1.6, 1.6, 35], { tone: 0.2 }); k.disc([...LAMP, 35], 8, 10, { tone: st.lamp ? GLOW : 0.8, left: st.lamp ? GLOW : (u) => (mod(u, 4) < 1 ? line(0.8) : 0.8), top: st.lamp ? GLOW : 0.5, ghost: true, clear: true });
  // диван с подушками, над ним фотографии
  k.next(); k.box([25, 5, 0], [44, 16, 8], { tone: 0.75, top: linen(0.95), left: (u, v) => (Math.abs(u - 22) < 0.6 && v > 3 ? line(0.75) : 0.75), climb: false }); k.box([25, 1, 0], [44, 5, 18], { tone: 0.8, top: 0.95, left: linen(0.9) }); for (const x of [20, 69]) k.box([x, 2, 0], [5, 19, 13], { tone: 0.8, top: 0.95, left: 0.7, right: 0.45 });
  k.box([27, 6, 8], [9, 4, 8], { tone: 0.95, left: (u, v) => (mod(u + v, 4) < 1 ? 0.2 : 0.95), right: 0.5, ghost: true });
  k.next(); const photo = (x, z, w, h, rows) => k.box([x, 0, z], [w, 1, h], { left: frame(w, h, 1, line(1), print(rows, h - 2, 1, Math.max(0, Math.round((w - 2 - rows[0].length) / 2)), h - 2 - rows.length)), tone: 0.4, ghost: true }); photo(23, 31, 12, 11, SEA); photo(39, 27, 18, 16, st.off ? BOTH : MOMS); photo(61, 32, 12, 10, PEAK);

  // проигрыватель на тумбе
  k.next(); k.box([79, 2, 0], [24, 15, 15], { tone: 0.6, left: frame(24, 15, 2, 0.6, (u) => (mod(u, 2) < 1 ? 0.95 : 0.15)), right: 0.35, top: 0.95 }); k.next(); k.box([81, 3, 15], [20, 12, 4], { tone: 0.8, left: (u, v) => (u > 15 && u < 18 && v > 1 && v < 3 ? 0 : 0.8), right: 0.4, top: 0.9, ghost: true });
  k.disc([89.5, 9, 19], 5.4, 1, { tone: 0.4, top: st.record ? (u, v) => { const r = Math.hypot(u - 5.4, v - 5.4); return r < 1 ? 1 : r < 2.4 ? 0.9 : mod(r, 2) < 0.7 ? 0.5 : 0.05; } : 0.6, ghost: true }); k.box([97, 5, 19], [1.5, 7, 1.5], { tone: 0.2, ghost: true });
  // пластинки стоят в ящике обложками к нам
  k.next(); k.box([105, 2, 0], [36, 12, 13], { tone: 0.55, left: (u, v) => (mod(v, 6) < 1 ? line(0.55) : 0.55), right: 0.35, top: 0.3 }); for (const [id, x] of Object.entries(RACK)) if (st.rec !== id) k.box([x - 1, 6, 13], [11, 2, 11], { left: print(boxed(ART[id]), 11, 1), tone: 0.8, right: 0.4, ghost: true });
  // холодильник
  k.next(); k.box([143, 1, 0], [13, 14, 44], { tone: 0.95, left: (u, v) => (v < 2 ? 0.3 : Math.abs(v - 28) < 0.6 ? line(0.95) : u > 1.5 && u < 3 && ((v > 14 && v < 24) || (v > 31 && v < 38)) ? 0 : u > 6 && u < 10 && v > 34 && v < 39 ? 0.3 : 0.95), right: 0.5, top: 0.97 });

  // стол, стулья, ковёр
  k.next(); k.box([27, 28, 0], [48, 44, 0.4], { top: frame(48, 44, 2, line(0.95), (u, v) => (u < 4 || v < 4 || u > 40 || v > 36 ? 0.95 : mod(u + v, 10) < 1 || mod(u - v, 10) < 1 ? line(0.75) : 0.75)), tone: 0.95, ghost: true, floor: true, clear: true });
  k.next(); table(k, [34, 34, 0], [30, 16, 14], { tone: 0.55 }); if (st.cups) { k.art([43, 41, 14], CUP.mom); k.art([57, 41, 14], CUP.juna); } if (st.gift) k.box([49, 43, 14], [PARCEL + 2, PARCEL, 5], { tone: 0.8, left: (u) => (Math.abs(u - 4) < 0.8 ? 0.2 : 0.8), top: (u) => (Math.abs(u - 4) < 0.8 ? 0.3 : 0.95), right: 0.4, ghost: true }); if (st.sat) k.art([38, 47, 14], PHONES);
  k.next(); chair(k, [36, 53, 0], [11, 10, 9]); chair(k, [52, 53, 0], [11, 10, 9]);

  // стойка с чайником: за ней кухня
  k.next(); k.box([139, 34, 0], [13, 42, 18], { tone: 0.7, left: (u, v) => (v > 15 ? line(0.7) : 0.7), right: (u, v) => (v > 15 || mod(u, 14) < 1 ? line(0.6) : 0.6), top: 0.97 }); k.next(); k.art([KETTLE[0], KETTLE[1], 18], KETTLES, { flip: true }); k.box([141, 60, 18], [8, 11, 6], { tone: 0.6, left: 0.5, right: (u, v) => (mod(v, 2) < 1 ? line(0.6) : 0.6), top: 0.9, ghost: true });

  // люди: сначала одна мама, потом все
  const stand = (rows, [x, y], flip) => { k.next(); k.art([x, y, 0], rows, { flip }); k.shutter([x - 4, y - 4, 0], [8, 8, 20], { ghost: false, clear: true, climb: false }); };
  if (st.off) { k.next(); k.art([SOFA[0] - 6, SOFA[1], 0], MOM_SIT, { lift: 4 }); } if (st.sat) k.art([SOFA[0] + 10, SOFA[1], 2], JUNA_SIT, { lift: 4, flip: true }); if (st.all) { stand(POST, CROWD.post); stand(OLD, CROWD.old, true); stand(RITA, CROWD.rita, true); stand(TIMMOM, CROWD.timmom, true); stand(TIM, CROWD.tim, true); }
}
const TORCH = [LAMP[0] + 4, LAMP[1] + 4, 40];
export const LOOK = {
  // до рассвета комната серая, торшер отвоёвывает у неё угол с диваном, а в самом конце в окно светит солнце
  silent: (st) => (st.off ? { day: true, crisp: true, grooves: true, base: [0.56, 1, 0.74], sun: { to: [-1, -0.16, 0.4], power: 1.2 }, lamps: [{ at: [4, 39, 58], far: 340, power: 1.3 }] } : st.lamp ? { day: true, grooves: true, base: [0.5, 0.52, 0.36], lamps: [{ at: TORCH, far: 150, power: 0.75, soft: true }] } : { day: true, grooves: true, base: [0.38, 0.4, 0.24], lamps: [{ at: [3, 39, 40], far: 70, power: 0.35, soft: true }] }),
  heard: (st) => (st.dead ? { day: false, grooves: true, base: [0.05, 0.07, 0.03], lamps: [{ at: TORCH, far: 48, power: 0.8, soft: true }] } : st.lamp ? { day: false, grooves: true, base: [0.07, 0.1, 0.05], lamps: [{ at: TORCH, far: 104, power: 1.05, soft: true }, { at: [96, 26, 44], far: 64, power: 0.6, soft: true }] } : { day: false, grooves: true, base: [0.06, 0.08, 0.04], lamps: [{ at: [10, 39, 40], far: 62, power: 0.7, soft: true }] }),
};
