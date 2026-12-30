// Деревья, скалы и мелочи на земле. Что где растёт, решается один раз по клетке; есть ли оно сейчас, видно по карте матча.
import { MAPS } from '../data/maps.js';
import { BUILDINGS } from '../data/rules.js';
import { BLOCK } from '../sim/grid.js';
import { GROUND, LAND, softNoise } from '../sim/terrain.js';
import { cellNoise } from '../sim/random.js';
import { HALF_H, HALF_W } from './iso.js';
import { footOf } from './pick.js';
import { SIGHT } from './eyes.js';

const DRY = 0.975, GROVE = 0.6, EDGE_MIX = 0.3;          // доля сухих деревьев, порог берёзово-дубовой рощи, доля лиственных на опушке
const SNAG = 14, REEDS = 15, PAPYRUS = 14, SEDGE = 15;    // последние два кадра decor.png и wild.png растут только у воды
const DUNES = [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 12, 13];   // что лежит на песке: повтор делает кадр чаще
const PRAIRIE = [3, 4, 11, 11, 11, 12, 12, 12, 9, 5];                    // что растёт в сухой степи

/** Размер кадра и низ предмета в нём. */
export const SHEETS = { spruce: [64, 96, 88], oak: [64, 96, 88], palm: [64, 96, 88], rock: [64, 64, 48], sandrock: [64, 64, 48], ironrock: [64, 64, 48], decor: [32, 32, 28], wild: [32, 32, 28], crag: [128, 160, 160] };

/**
 * Какое дерево стоит на клетке.
 * @param {number} land - Край из LAND.
 * @param {number} x - Клетка x.
 * @param {number} y - Клетка y.
 * @param {boolean} edge - Опушка: рядом есть клетка без леса.
 * @param {boolean} [hot] - Карта пустынная: в оазисах вместо елей и берёз растут пальмы и дубы.
 * @returns {{ sheet: string, frame: number }} Лист и кадр.
 */
export function treeAt(land, x, y, edge, hot = false) {
  const r = cellNoise(x, y, 21), pick = cellNoise(x, y, 22), dry = r > DRY;
  if (land === LAND.sand || (hot && land === LAND.grass && softNoise(x, y, 23, 5) > 0.4)) return { sheet: 'palm', frame: dry ? 3 : Math.floor(pick * 3) };
  if (land === LAND.steppe || hot) return { sheet: 'oak', frame: dry ? 3 : Math.floor(pick * 2) };
  const grove = softNoise(x, y, 23, 5);
  if (grove > GROVE || (edge && cellNoise(x, y, 24) < EDGE_MIX)) return { sheet: 'oak', frame: softNoise(x, y, 25, 4) > 0.5 ? 2 : Math.floor(pick * 2) };
  return { sheet: 'spruce', frame: dry ? 3 : Math.floor(pick * 3) };
}

/**
 * Скала на клетке.
 * @param {number} ground - Тип земли из GROUND.
 * @param {number} land - Край из LAND.
 * @param {number} noise - Случайное число клетки от 0 до 1.
 * @returns {{ sheet: string, frame: number }|null} Лист и кадр или null, если скалы нет.
 */
export function rockAt(ground, land, noise) {
  if (ground !== GROUND.rock && ground !== GROUND.iron) return null;
  return { sheet: ground === GROUND.iron ? 'ironrock' : land === LAND.sand ? 'sandrock' : 'rock', frame: Math.floor(noise * 2) };
}

/**
 * Мелочь на клетке.
 * @param {number} ground - Тип земли из GROUND.
 * @param {number} land - Край из LAND.
 * @param {boolean} shore - Рядом вода.
 * @param {number} noise - Случайное число клетки от 0 до 1: есть ли тут что-нибудь.
 * @param {number} pick - Второе число: что именно.
 * @returns {{ sheet: string, frame: number }|null} Лист и кадр или null, если клетка пустая.
 */
export function decorAt(ground, land, shore, noise, pick) {
  const bare = ground === GROUND.dirt || ground === GROUND.cracked;
  if (!bare && ground !== GROUND.grass && ground !== GROUND.flowers) return null;
  const sheet = land === LAND.grass ? 'decor' : 'wild';
  if (shore) return noise < 0.3 ? { sheet, frame: sheet === 'decor' ? (pick < 0.15 ? SNAG : REEDS) : pick < 0.5 ? PAPYRUS : SEDGE } : null;
  if (noise >= (land === LAND.sand ? 0.045 : 0.065) * (bare ? 0.5 : 1)) return null;
  if (land === LAND.grass) return { sheet, frame: Math.floor(pick * SNAG) };
  const list = land === LAND.sand ? DUNES : PRAIRIE;
  return { sheet, frame: list[Math.floor(pick * list.length)] };
}

/**
 * Клетки, по которым идёт отрисовка: диагональ k = x + y и отрезок x на ней.
 * @param {number} n - Сторона карты.
 * @param {number[]} view - Видимые границы в пикселях рисунка: лево, верх, право, низ.
 * @param {number} most - Самая большая высота карты в пикселях.
 * @returns {number[]} Первая и последняя диагональ, наименьшая и наибольшая разность x − y.
 */
export function visibleRange(n, [l, t, r, b], most) {
  return [Math.max(0, Math.floor((t - 20) / HALF_H) - 1), Math.min(2 * n - 2, Math.ceil((b + 90 + most) / HALF_H)), Math.floor((l - 42) / HALF_W), Math.ceil((r + 42) / HALF_W)];
}

/**
 * @param {object} match - Матч из createMatch.
 * @param {object} relief - Рельеф из createRelief.
 * @param {object} eyes - Глаза игрока.
 * @param {object} sprites - Рисунки из loadSprites.
 */
export function createScenery(match, relief, eyes, sprites) {
  const hot = MAPS[match.state.map].base === 'sand';
  const { grid, terrain } = match, n = grid.n, wood = new Set(terrain.trees), trees = new Array(n * n), still = new Array(n * n), covered = new Uint8Array(n * n); let seenList = null;
  const wet = (i) => [i % n ? i - 1 : i, i % n < n - 1 ? i + 1 : i, i - n, i + n].some((k) => terrain.ground[k] === GROUND.water);
  const thing = ({ sheet, frame }, px, py) => ({ img: sprites[sheet], sx: frame * SHEETS[sheet][0], w: SHEETS[sheet][0], h: SHEETS[sheet][1], x: Math.round(px - SHEETS[sheet][0] / 2), y: Math.round(py - SHEETS[sheet][2]) });

  for (let i = 0; i < n * n; i++) {
    const x = i % n, y = (i - x) / n, land = terrain.land[i], r = cellNoise(x, y, 31), [px, py] = relief.point(x + 0.5, y + 0.5), jitter = Math.round(cellNoise(x, y, 33) * 12 - 6);
    if (wood.has(i)) trees[i] = thing(treeAt(land, x, y, [i - 1, i + 1, i - n, i + n].some((k) => !wood.has(k)), hot), px + jitter, py);
    const rock = rockAt(terrain.ground[i], land, r);
    if (rock) { still[i] = thing(rock, px, py); still[i].rock = true; continue; }
    const c = relief.corners, flat = Math.max(c[i * 4], c[i * 4 + 1], c[i * 4 + 2], c[i * 4 + 3]) - Math.min(c[i * 4], c[i * 4 + 1], c[i * 4 + 2], c[i * 4 + 3]) < 0.75;
    const small = flat && !wood.has(i) ? decorAt(terrain.ground[i], land, wet(i), r, cellNoise(x, y, 32)) : null;
    if (small) still[i] = thing(small, px + jitter * 1.6, py + Math.round(cellNoise(x, y, 34) * 6 - 3));
  }

  /** Большие скалы 2×2: стоят в общем порядке со зданиями. */
  const crags = terrain.crags.map((c) => {
    const x = c % n, y = (c - x) / n, [px, py] = footOf({ x, y }, 2, relief);
    return { d: x + y + 2, cells: [c, c + 1, c + n, c + n + 1], crag: thing({ sheet: 'crag', frame: (terrain.land[c] === LAND.sand ? 2 : 0) + Math.floor(cellNoise(x, y, 35) * 2) }, px, py) };
  });

  /** Под постройками мелочей нет. Считается заново, когда поменялся список построек. */
  function cover() {
    seenList = eyes.buildings; covered.fill(0);
    for (const b of seenList) { const { size } = BUILDINGS[b.kind]; for (let j = 0; j < size; j++) covered.fill(1, (b.y + j) * n + b.x, (b.y + j) * n + b.x + size); }
  }

  function put(c, item) { c.drawImage(item.img, item.sx, 0, item.w, item.h, item.x, item.y, item.w, item.h); }

  return {
    crags,
    /** Зовётся перед кадром: прячет мелочи под постройками. */
    cover() { if (seenList !== eyes.buildings) cover(); },
    /** Рисует то, что стоит на клетках диагонали k с разностью x − y от u0 до u1. */
    diagonal(c, k, u0, u1) {
      const from = Math.max(0, k - n + 1, Math.ceil((k + u0) / 2)), to = Math.min(n - 1, k, Math.floor((k + u1) / 2));
      for (let x = from; x <= to; x++) {
        const i = (k - x) * n + x; if (eyes.levels[i] === SIGHT.never) continue;
        if (trees[i] && grid.block[i] === BLOCK.tree) put(c, trees[i]);
        else { const item = still[i]; if (item && (item.rock || (!covered[i] && !grid.road[i]))) put(c, item); }
      }
    },
    crag(c, item) { put(c, item.crag); },
    seenCrag: (item) => item.cells.some((i) => eyes.levels[i] !== SIGHT.never),
  };
}
