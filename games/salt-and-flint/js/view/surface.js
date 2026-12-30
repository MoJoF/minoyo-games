// Из чего сделана точка земли: луг, степь, песок, пятно или дорога, и как на неё падает свет. Только расчёты.
import { GROUND, LAND } from '../sim/terrain.js';
import { cellNoise } from '../sim/random.js';

/** Материал точки. Первые три номера совпадают с LAND. */
export const MAT = { grass: 0, steppe: 1, sand: 2, flowers: 3, dirt: 4, rock: 5, iron: 6, salt: 7, cracked: 8, road: 9, count: 10 };
const PATCH = { [GROUND.rock]: MAT.rock, [GROUND.dirt]: MAT.dirt, [GROUND.iron]: MAT.iron, [GROUND.salt]: MAT.salt, [GROUND.cracked]: MAT.cracked };
/** Номера плиток общего атласа: первые 32 из ground.png, дальше 16 из sands.png. */
export const TILE = { grass: 0, water: 8, shallow: 12, rock: 14, stump: 15, road: 16, dirt: 19, flowers: 22, pebbles: 23, salt: 24, iron: 27, sand: 32, steppe: 40, cracked: 44, limestone: 46, sandstone: 47 };
const ROAD_HALF = 0.45;                                    // половина ширины дороги в клетках

/**
 * Пятно, которое даёт клетка этого типа.
 * @param {number} ground - Тип земли из GROUND.
 * @returns {number} Материал из MAT или 0, если клетка выглядит как земля своего края.
 */
export const patchOf = (ground) => PATCH[ground] ?? 0;

/**
 * Плитка дороги: колеи идут туда, где есть соседняя дорога.
 * @param {boolean} alongX - Дорога продолжается по оси x карты (на экране вниз-вправо).
 * @param {boolean} alongY - Дорога продолжается по оси y (на экране вниз-влево).
 * @returns {number} Номер плитки; на поворотах и перекрёстках плитка без колей.
 */
export const roadTile = (alongX, alongY) => TILE.road + (alongX === alongY ? 2 : alongX ? 0 : 1);

/**
 * Какой плиткой рисовать материал в клетке. Дорога здесь не выбирается: её плитка зависит от соседей.
 * @param {number} mat - Материал из MAT, кроме road.
 * @param {number} noise - Случайное число клетки от 0 до 1.
 * @param {boolean} sandy - Клетка в песках: там скала из песчаника.
 * @returns {number} Номер плитки атласа.
 */
export function tileOf(mat, noise, sandy) {
  const pick = Math.floor(noise * 997), vary = (first, count) => first + pick % count;
  switch (mat) {
    case MAT.grass: return noise > 0.95 ? TILE.pebbles : vary(TILE.grass, 8);
    case MAT.steppe: return vary(TILE.steppe, 4);
    case MAT.sand: return noise > 0.95 ? TILE.sand + 6 : noise > 0.92 ? TILE.sand + 7 : vary(TILE.sand, 6);
    case MAT.flowers: return TILE.flowers;
    case MAT.dirt: return vary(TILE.dirt, 3);
    case MAT.rock: return sandy ? TILE.sandstone : pick % 3 ? TILE.limestone : TILE.rock;
    case MAT.iron: return TILE.iron;
    case MAT.salt: return vary(TILE.salt, 3);
    default: return vary(TILE.cracked, 2);
  }
}

// Случайные числа заготовлены таблицей: шум нужен в каждой паре пикселей и должен считаться быстро
const LATTICE = 256, DICE = new Float32Array(LATTICE * LATTICE).map((_, i) => cellNoise(i % LATTICE, Math.floor(i / LATTICE), 17));

/**
 * Плавный шум из таблицы: то же, что softNoise, но без счёта случайных чисел на ходу.
 * @param {number} x - Точка карты x.
 * @param {number} y - Точка карты y.
 * @param {number} seed - Зерно: от него зависит, из какого места таблицы берутся числа.
 * @param {number} size - Размер пятен в клетках.
 * @returns {number} От 0 до 1.
 */
export function grain(x, y, seed, size) {
  const gx = x / size, gy = y / size, i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j, a = (i + seed * 37) & 255, b = ((j + seed * 59) & 255) << 8, c = (a + 1) & 255, d = (b + 256) & 65280;
  return (DICE[b | a] * (1 - u) + DICE[b | c] * u) * (1 - v) + (DICE[d | a] * (1 - u) + DICE[d | c] * u) * v;
}

/**
 * Неровность границ: на сколько клеток сдвинуть точку перед тем, как спросить, что в ней.
 * @param {number} x - Точка карты x.
 * @param {number} y - Точка карты y.
 * @param {number} seed - Зерно: разные границы изгибаются по-разному.
 * @returns {number} Сдвиг от -0.45 до 0.45.
 */
export const wobble = (x, y, seed) => (grain(x, y, seed, 0.4) - 0.5) * 0.6 + (grain(x, y, seed + 1, 0.13) - 0.5) * 0.3;

const weights = new Float64Array(MAT.count);
/** Доли значений четырёх ближних к точке клеток, как в shore.smooth. Возвращает общий массив. */
function around(at, x, y) {
  const i = Math.floor(x - 0.5), j = Math.floor(y - 0.5), u = x - 0.5 - i, v = y - 0.5 - j;
  weights.fill(0); weights[at(i, j)] += (1 - u) * (1 - v); weights[at(i + 1, j)] += u * (1 - v); weights[at(i, j + 1)] += (1 - u) * v; weights[at(i + 1, j + 1)] += u * v;
  return weights;
}

/**
 * Край земли в точке: граница идёт между серединами клеток, между песком и лугом лежит полоса степи.
 * @param {(x: number, y: number) => number} at - LAND клетки.
 * @param {number} x - Точка карты x, уже со сдвигом wobble.
 * @param {number} y - Точка карты y.
 * @param {number} speck - Плавный шум от 0 до 1: где он велик, у границы лежат островки соседнего края.
 * @returns {number} LAND.
 */
export function landAt(at, x, y, speck) {
  const w = around(at, x, y), g = w[LAND.grass], t = w[LAND.steppe], s = w[LAND.sand];
  if (g > 0.22 && s > 0.22) return LAND.steppe;
  const best = g >= t && g >= s ? 0 : t >= s ? 1 : 2; let second = -1;
  for (let k = 0; k < 3; k++) if (k !== best && w[k] > 0.12 && (second < 0 || w[k] > w[second])) second = k;
  return speck > 0.78 && second >= 0 ? second : best;
}

/**
 * Пятно земли, скалы или соли в точке.
 * @param {(x: number, y: number) => number} at - patchOf клетки.
 * @param {number} x - Точка карты x, уже со сдвигом wobble.
 * @param {number} y - Точка карты y.
 * @returns {number} Материал из MAT или 0, если пятна здесь нет.
 */
export function patchAt(at, x, y) {
  const w = around(at, x, y); let best = 0;
  for (let k = 1; k < MAT.count; k++) if (w[k] > 0 && (!best || w[k] > w[best])) best = k;
  return best && 1 - w[0] > 0.44 ? best : 0;
}

/**
 * Какая клетка дороги накрывает точку. Дорога идёт лентой через середины соседних клеток, в том числе наискось.
 * @param {(x: number, y: number) => boolean} isRoad - Есть ли дорога в клетке.
 * @param {number} x - Точка карты x.
 * @param {number} y - Точка карты y.
 * @returns {[number, number] | null} Ближняя клетка дороги или null.
 */
export function roadAt(isRoad, x, y) {
  const cx = Math.floor(x), cy = Math.floor(y); let best = ROAD_HALF * ROAD_HALF, found = null;
  for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
    if (!isRoad(i, j)) continue; const px = x - i - 0.5, py = y - j - 0.5;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      if ((dx || dy) && (!isRoad(i + dx, j + dy) || (dx && dy && (isRoad(i + dx, j) || isRoad(i, j + dy))))) continue;
      const len = dx * dx + dy * dy, k = len ? Math.max(0, Math.min(0.5, (px * dx + py * dy) / len)) : 0, d = (px - dx * k) ** 2 + (py - dy * k) ** 2;
      if (d < best) { best = d; found = [i, j]; }
    }
  }
  return found;
}

/** Осыпь на непроходимом склоне: камень там, где screeNoise меньше этого, — это около двух третей площади. */
export const SCREE = 0.565;

/**
 * Шум осыпи: пятна камня вытянуты вниз по склону.
 * @param {number} x - Точка карты x.
 * @param {number} y - Точка карты y.
 * @param {number} gx - Наклон по x: на сколько ступеней земля поднимается за клетку.
 * @param {number} gy - То же по y.
 * @returns {number} От 0 до 1.
 */
export function screeNoise(x, y, gx, gy) {
  const alongX = (gx * gx + 0.01) / (gx * gx + gy * gy + 0.02);   // насколько склон смотрит вдоль оси x
  const streak = grain(x * 0.35, y, 95, 0.32) * alongX + grain(x, y * 0.35, 97, 0.32) * (1 - alongX);
  return streak * 0.75 + grain(x, y, 99, 0.11) * 0.25;
}

/**
 * Свет на склоне ступенями. Свет сверху слева.
 * @param {number} gx - На сколько ступеней земля поднимается за клетку по x.
 * @param {number} gy - То же по y.
 * @returns {number} 0 глубокая тень, 1 тень, 2 ровное место, 3 свет, 4 яркий свет.
 */
export function slopeLight(gx, gy) {
  const light = (gx > 0 ? gx * 0.9 : gx * 1.6) + (gy > 0 ? gy * 0.6 : -gy * 0.4);
  return light < -1.7 ? 0 : light < -0.25 ? 1 : light < 0.25 ? 2 : light < 0.95 ? 3 : 4;
}
