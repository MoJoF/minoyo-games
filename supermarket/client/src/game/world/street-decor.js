// Вещи на улице у зала: где стоят и через что нельзя пройти. Рисуют их rendering/decor.js и winter.js,
// столкновения — player.js; на сервере та же таблица — server/supermarket/src/sim/street.rs.
//
// col, row — клетка, dx — сдвиг по X, px. until: помещение — вещь стоит, пока оно не открыто.
// Сугробы, гирлянды и машины проходу не мешают.

import { TILE } from './tile-map.js';

/** Обычные вещи: настройка «Украшения». */
export const STREET_DECOR = Object.freeze([
  // Растения у проёмов, вывеска между выходами (почтовый ящик — в ряду 8), фонари у дороги.
  { sprite: 'plant', col: 20, row: 3 },
  { sprite: 'plant', col: 20, row: 11 },
  { sprite: 'sign', col: 20, row: 6 },
  { sprite: 'lamp', col: 21, row: 2, dx: 8 },
  { sprite: 'lamp', col: 21, row: 7, dx: 8 },
  { sprite: 'lamp', col: 21, row: 12, dx: 8 },
]);

/** Новогодние вещи: настройка «Новый год на улице». На их месте обычные не стоят. */
export const STREET_HOLIDAY = Object.freeze([
  { sprite: 'fir-small', col: 20, row: 3 },
  { sprite: 'fir-small', col: 20, row: 11 },
  { sprite: 'drift-1', col: 20, row: 0, dx: 6 },
  { sprite: 'drift-2', col: 21, row: 4, dx: 6 },
  // Площадь через дорогу.
  { sprite: 'lamp', col: 27, row: 3 },
  { sprite: 'lamp', col: 35, row: 3 },
  { sprite: 'fir-small', col: 28, row: 1, dx: 4 },
  { sprite: 'fir-small', col: 34, row: 1, dx: 4 },
  { sprite: 'drift-1', col: 29, row: 2, dx: 12 },
  { sprite: 'snowman', col: 28, row: 5, dx: 4 },
  { sprite: 'bench', col: 34, row: 5, dx: 2 },
  { sprite: 'gifts', col: 30, row: 6, dx: -14 },
  { sprite: 'gifts', col: 32, row: 6, dx: 16 },
  { sprite: 'drift-1', col: 34, row: 7, dx: 10 },
  { sprite: 'drift-2', col: 27, row: 7, dx: 8 },
  { sprite: 'candy-cane', col: 28, row: 8, dx: 8 },
  { sprite: 'candy-cane', col: 34, row: 8, dx: -8 },
  { sprite: 'fir-small', col: 28, row: 11, until: 'parking' },
  { sprite: 'fir-small', col: 34, row: 10, until: 'parking' },
  { sprite: 'fir-small', col: 32, row: 12, dx: 8, until: 'parking' },
  { sprite: 'drift-1', col: 30, row: 10, until: 'parking' },
  { sprite: 'drift-2', col: 33, row: 11, until: 'parking' },
]);

/** Главная ёлка и щит с поздравлением: тоже новогодние, рисует winter.js. */
export const TREE = Object.freeze({ sprite: 'fir-big', col: 31, row: 6 });
export const BOARD = Object.freeze({ sprite: 'board', col: 31, row: 8 });

/** Знак парковки: стоит всегда, когда она открыта. */
export const PARKING_SIGN = Object.freeze({ sprite: 'parking-sign', col: 27, row: 8, dx: -4 });

/** Нижний край вещи — чуть выше нижнего края клетки. */
export const GROUND_INSET = 2;

/** Основание вещи на земле, px: ширина и глубина. Крона и верх проходу не мешают. */
const BASE = Object.freeze({
  plant: [20, 10],
  sign: [26, 10],
  lamp: [12, 8],
  'fir-small': [28, 14],
  'fir-big': [44, 20],
  snowman: [36, 14],
  bench: [60, 18],
  gifts: [52, 20],
  'candy-cane': [12, 8],
  board: [148, 10],
  'parking-sign': [10, 8],
});

const TS = 32;
const FESTIVE = [...STREET_HOLIDAY, TREE, BOARD];
const at = (list, { col, row }) => list.some((item) => item.col === col && item.row === row);
const PLAIN = STREET_DECOR.filter((item) => !at(STREET_HOLIDAY, item));

/** Прямоугольник основания; null — вещь проходу не мешает. */
function base({ sprite, col, row, dx = 0 }) {
  if (!BASE[sprite]) return null;
  const [w, h] = BASE[sprite];
  const left = (col + 0.5) * TS + dx - w / 2;
  const bottom = (row + 1) * TS - GROUND_INSET;
  return { left, right: left + w, top: bottom - h, bottom };
}

/**
 * Сквозь что не пройти на улице: только то, что игрок видит при своих настройках.
 * @param {import('./tile-map.js').TileMap} map  карта зала; на клетке с оборудованием вещь не стоит
 * @param {{ decor: boolean, holiday: boolean }} shown  настройки игрока
 * @param {boolean} parking  парковка открыта
 */
export function streetSolids(map, { decor, holiday }, parking) {
  const items = [
    ...(decor ? (holiday ? PLAIN : STREET_DECOR) : []),
    ...(holiday ? FESTIVE.filter((item) => !item.until || !parking) : []),
    ...(parking ? [PARKING_SIGN] : []),
  ];
  return items.filter((item) => !map.isBlocked(item.col, item.row)).map(base).filter(Boolean);
}

/** Покупатели и сотрудники обходят вещи на тротуаре; если рядом стоит оборудование — идут как раньше. */
export function streetTaken(map, col, row) {
  return col === 20 && (row === 3 || row === 6 || row === 11) && !map.isBlocked(21, row);
}
