// Подъезд: площадка Юны наверху, пролёт вправо, площадка с дверью № 8, пролёт влево, первый этаж и выход. Двери стоят сами по себе, стен почти нет.
import { line } from '../iso.js';
import { frame, print, table, wall } from '../kit.js';

export const TOP = 80, MID = 40, STEPS = 10, RISE = 4;
const slab = (k, [x, y, z], [w, d], o = {}) => k.box([x, y, z - 7], [w, d, 7], { top: 0.97, left: (u, v) => (v >= 5 && v < 6 ? line(0.95) : 0.95), right: (u, v) => (v >= 5 && v < 6 ? line(0.6) : 0.6), floor: true, ...o });

const FROG = ['      #     ', '    .....   ', '  .........  ', ' ..#.....#.. ', ' ........... ', ' ...#####... ', '.###.###.###.', '      #     ', '      #     ', '      #     ', '      # #   ', '       #    '];
const FROG_SHUT = ['    #  ', '   ... ', '  .#.#.', '  .....', '  .###.', '  .....', '   ... ', '   ... ', '    .  ', '    #  ', '  # #  ', '   ##  '];
const FERN = ['     .     .   ', ' .. .#.  .#. ..', '.##..#. .#..##.', ' ..#..#.#.##.. ', '...##.###.#... ', '.###.#####.###.', ' .. .#.#.#. .. ', '     #####     '];
const digits = { 1: ['.#', '##', '.#', '.#', '.#'], 2: ['##', '.#', '##', '#.', '##'], 8: ['###', '#.#', '###', '#.#', '###'], 3: ['###', '..#', '.##', '..#', '###'] };

/** Дверь с косяком, стоит вдоль x лицом к зрителю влево. o: num — номер, glass — стекло вместо филёнок. */
function door(k, [x, y, z], w, h, o = {}) {
  const face = (u, v) => { if (o.glass) return u < 2 || u >= w - 2 || v < 3 || v >= h - 2 || Math.abs(u - w / 2) < 1 ? 0.2 : v > 14 && v < 16 ? 0.2 : Math.floor(u + v) % 9 === 0 && v > 18 ? line(1) : 1; const m = 4, inner = (lo, hi) => v >= lo && v < hi && u >= m && u < w - m, rim = (lo, hi) => inner(lo, hi) && !(v >= lo + 1 && v < hi - 1 && u >= m + 1 && u < w - m - 1); if (rim(4, 17) || rim(21, h - 5)) return line(1); return u >= w - 3 && u < w - 1 && v > 17 && v < 21 ? 0 : o.tone ?? 0.5; };
  k.box([x, y, z], [w, 3, h], { left: face, tone: 0.5 }); k.box([x - 3, y, z], [3, 4, h + 3], { tone: 0.95, right: 0.3 }); k.box([x + w, y, z], [3, 4, h + 3], { tone: 0.95, right: 0.3 }); k.box([x - 3, y, z + h], [w + 6, 4, 3], { tone: 0.95, right: 0.3 });
  if (o.num) { const s = String(o.num), rows = [0, 1, 2, 3, 4].map((r) => [...s].map((c) => digits[c][r].replaceAll('.', ' ')).join(' ')), n = rows[0].length + 4; k.box([x + (w - n) / 2, y + 3, z + h - 14], [n, 1, 9], { left: print(rows, 9, 12, 2, 2), tone: 1, ghost: true }); }
}
function flight(k, axis, at, z, wide) {
  for (let i = 0; i < STEPS; i++) { const h = z - RISE * (i + 1) + RISE; const o = { top: 0.97, left: 0.8, right: 0.5, floor: true }; if (axis === 'x') k.box([at[0] + i * 7, at[1], h - RISE - 5], [7, wide, 5 + RISE - RISE], { ...o }); else k.box([at[0], at[1] + i * 7, h - RISE - 5], [wide, 7, 5], { ...o }); }
}
/** Перила: стойки и поручень вдоль края пролёта или площадки. */
function rail(k, a, b, n) { for (let i = 0; i <= n; i++) { const f = i / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f; k.box([x, y, z], [1.01, 1.01, 14], { tone: 0.2, ghost: true, clear: true }); } }

/** st: lamp — лампа горит, umbrella — '' лежит, 'hand' у Юны, 'hung' висит, open — дверь на улицу открыта. */
export function build(k, st = {}) {
  // верхняя площадка
  slab(k, [0, 0, TOP], [58, 46]); k.next(); door(k, [10, 0, TOP], 22, 41, { num: 12 }); k.next(); k.box([11, 5, TOP], [20, 10, 1], { top: frame(20, 10, 1, line(0.5), 0.5), tone: 0.3, floor: true, ghost: true });
  k.next(); k.box([40, 2, TOP], [14, 10, 9], { tone: 0.8, left: (u, v) => (Math.floor(v) % 3 === 0 ? line(0.8) : 0.8) }); k.art([47, 7, TOP + 9], FERN);
  k.next(); for (let i = 0; i < 7; i++) k.box([0, 3 + i * 7, TOP], [1.01, 1.01, 15], { tone: 0.2, ghost: true, clear: true }); k.box([0, 0, TOP + 15], [2, 46, 2], { tone: 0.5, clear: true });
  if (!st.umbrella) { k.next(); k.art([20, 34, TOP], FROG); }
  // пролёт вправо и площадка второго этажа
  k.next(); flight(k, 'x', [58, 6], TOP, 26);
  k.next(); slab(k, [128, 0, MID], [52, 50]);
  k.next(); wall(k, 'x', [128, 0, MID], 52, 62, [[8, 30, 0, 40]], { edge: 0.8, paint: (u, v) => (v < 20 ? 0.5 : v < 21 ? line(1) : 1) }); door(k, [136, -3, MID], 22, 39, { num: 8 }); if (st.umbrella === 'hung') k.art([155, 3, MID + 8], FROG_SHUT);
  k.next(); k.box([168, 0, MID + 46], [3, 6, 2], { tone: 0.3, ghost: true }); k.box([166, 5, MID + 39], [7, 7, 7], { tone: st.lamp ? 1 : 0.4, left: frame(7, 7, 1, 0.2, st.lamp ? 1 : 0.3), right: frame(7, 7, 1, 0.2, st.lamp ? 1 : 0.2), ghost: true, clear: true });
  k.next(); table(k, [166, 2, MID], [12, 11, 11], { tone: 0.6 }); k.box([168, 4, MID + 11], [8, 7, 4], { tone: 0.9, ghost: true, right: 0.4 });
  // пролёт влево и первый этаж
  k.next(); flight(k, 'y', [146, 50], MID, 28);
  k.next(); slab(k, [62, 120, 0], [118, 48]);
  k.next(); door(k, [70, 120, 0], 22, 41, { num: 3 }); k.next(); door(k, [104, 120, 0], 32, 44, { glass: true }); k.box([99, 121, 18], [2, 4, 9], { left: 1, tone: 1, ghost: true });
  k.next(); k.box([140, 121, 14], [2, 3, 12], { tone: 0.2, ghost: true }); k.box([138.5, 122, 14], [8, 3, 12], { left: (u, v) => (u >= 1 && u < 7 && v >= 2 && v < 10 && Math.floor(u) % 2 === 1 && Math.floor(v) % 2 === 0 ? 14 : 0.1), tone: 0.3, ghost: true });
  k.next(); k.box([64, 150, 0], [12, 14, 9], { tone: 0.8 }); k.box([66, 152, 9], [8, 10, 5], { tone: 0.95, right: 0.5, ghost: true });
  k.next(); for (let i = 0; i < 6; i++) k.box([95 + i * 7, 142, 0], [5, 10, 0.5], { top: 0.5, tone: 0.5, ghost: true, floor: true, clear: true });
}
export const LOOK = {
  silent: (st) => ({ day: true, base: st.lamp ? [0.8, 0.86, 0.74] : [0.52, 0.7, 0.42], sun: st.open ? { to: [-0.2, -1, 0.7], power: 0.5 } : null, lamps: st.lamp ? [{ at: [169, 22, MID + 36], far: 150, power: 0.5, soft: true }] : [{ at: [20, 60, TOP + 60], far: 110, power: 0.5, soft: true }] }),
  heard: (st) => ({ day: false, base: [0.05, 0.08, 0.04], lamps: [{ at: [169, 30, MID + 34], far: st.lamp ? 90 : 34, power: 0.9, soft: true }, { at: [90, 150, 30], far: 60, power: 0.7, soft: true }, { at: [24, 28, TOP + 28], far: 46, power: 0.7, soft: true }] }),
};
