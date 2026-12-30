// Мини-карта: ромб, в котором клетка — около 2×1 точек. Свои и союзники показаны квадратиками, враги крестиками.
import { BUILDINGS } from '../data/rules.js';
import { BLOCK } from '../sim/grid.js';
import { GROUND, LAND } from '../sim/terrain.js';
import { SIGHT } from './eyes.js';
import { HALF_W, toScreen, toWorld } from './iso.js';
import { SIDES, makeCanvas } from './sprites.js';

export const WIDTH = 192, HEIGHT = 96;
const DARK = [29, 26, 38], LIGHT = '#e9dfc2', RIM = '#8a6a44', ROAD = [209, 154, 78], TREE = [31, 58, 50];
const MEADOW = { [LAND.grass]: [79, 127, 72], [LAND.steppe]: [150, 142, 78], [LAND.sand]: [217, 182, 121] };
const EARTH = {
  [GROUND.water]: [60, 115, 150], [GROUND.shallow]: [130, 186, 190], [GROUND.rock]: [154, 147, 140], [GROUND.crag]: [176, 166, 150], [GROUND.iron]: [168, 80, 62],
  [GROUND.salt]: [233, 223, 194], [GROUND.dirt]: [145, 88, 58], [GROUND.cracked]: [176, 138, 85], [GROUND.cliff]: [54, 35, 42],
};

/**
 * Точка карты в точки мини-карты.
 * @param {number} x - Клетка x.
 * @param {number} y - Клетка y.
 * @param {number} n - Сторона карты.
 * @returns {[number, number]} Точка мини-карты.
 */
export function miniSpot(x, y, n) { const k = WIDTH / 2 / n / HALF_W, [px, py] = toScreen(x, y); return [WIDTH / 2 + px * k, py * k]; }

/**
 * Точка мини-карты в клетки. Обратна miniSpot.
 * @param {number} fx - Доля ширины от 0 до 1.
 * @param {number} fy - Доля высоты от 0 до 1.
 * @param {number} n - Сторона карты.
 * @returns {[number, number]} Точка на карте в клетках.
 */
export function miniWorld(fx, fy, n) { const k = WIDTH / 2 / n / HALF_W; return toWorld((fx * WIDTH - WIDTH / 2) / k, (fy * HEIGHT) / k); }

/**
 * Цвет клетки мини-карты.
 * @param {object} cell - Что в клетке.
 * @param {number} cell.ground - Тип земли из GROUND.
 * @param {number} cell.land - Край из LAND.
 * @param {boolean} cell.tree - Растёт ли дерево.
 * @param {boolean} cell.road - Известна ли здесь дорога.
 * @param {number} cell.high - Высота в ступенях.
 * @param {number} cell.fall - На сколько ступеней сосед справа по x ниже: склон от света темнее, к свету светлее.
 * @param {number} cell.sight - Уровень из SIGHT.
 * @returns {number[]} Красный, зелёный, синий.
 */
export function cellColor({ ground, land, tree, road, high, fall, sight }) {
  if (sight === SIGHT.never) return DARK;
  const color = road ? ROAD : tree ? TREE : EARTH[ground] ?? MEADOW[land];
  const light = ground === GROUND.cliff ? 1 : (1 + high * 0.07) * (fall > 0 ? 0.72 : fall < 0 ? 1.12 : 1);
  return color.map((v, i) => { const lit = Math.min(255, v * light); return Math.round(sight === SIGHT.once ? (lit + DARK[i]) / 2 : lit); });
}

/**
 * @param {HTMLCanvasElement} canvas - Холст мини-карты.
 * @param {object} match - Матч из createMatch.
 * @param {object} camera - Камера из createCamera.
 * @param {object} relief - Рельеф из createRelief.
 * @param {object} eyes - Глаза игрока из createEyes.
 */
export function createMinimap(canvas, match, camera, relief, eyes) {
  const { grid } = match, n = grid.n, base = makeCanvas(WIDTH, HEIGHT), g = base.getContext('2d'), image = g.createImageData(WIDTH, HEIGHT), c = canvas.getContext('2d'); let painted = '';
  canvas.width = WIDTH; canvas.height = HEIGHT;

  // Какая клетка под каждой точкой, считается один раз
  const cells = new Int32Array(WIDTH * HEIGHT).fill(-1);
  for (let j = 0; j < HEIGHT; j++) for (let i = 0; i < WIDTH; i++) {
    const [x, y] = miniWorld((i + 0.5) / WIDTH, (j + 0.5) / HEIGHT, n);
    if (x >= 0 && y >= 0 && x < n && y < n) cells[j * WIDTH + i] = Math.floor(y) * n + Math.floor(x);
  }

  function paint() {
    const colors = Array.from({ length: n * n }, (_, i) => cellColor({
      ground: grid.ground[i], land: grid.land[i], tree: grid.block[i] === BLOCK.tree, road: eyes.roads[i] > 0,
      high: relief.high[i], fall: i % n < n - 1 ? relief.high[i] - relief.high[i + 1] : 0, sight: eyes.levels[i],
    }));
    for (let p = 0; p < cells.length; p++) if (cells[p] >= 0) { image.data.set(colors[cells[p]], p * 4); image.data[p * 4 + 3] = 255; }
    g.putImageData(image, 0, 0);
    g.strokeStyle = RIM; g.lineWidth = 1; g.beginPath(); g.moveTo(WIDTH / 2, 0.5); g.lineTo(WIDTH - 0.5, HEIGHT / 2); g.lineTo(WIDTH / 2, HEIGHT - 0.5); g.lineTo(0.5, HEIGHT / 2); g.closePath(); g.stroke();
  }

  /**
   * Квадратики своих и крестики чужих. Сначала все тёмные обводки, потом все цвета:
   * иначе в толпе обводка соседа закрашивает чужой цвет и остаётся тёмное пятно.
   */
  function marks(list) {
    for (const rim of [1, 0]) for (const [x, y, side, size] of list) {
      const [px, py] = miniSpot(x, y, n).map(Math.round), half = Math.floor(size / 2); c.fillStyle = rim ? `rgb(${DARK})` : SIDES[side][2];
      if (eyes.friend(side)) { c.fillRect(px - half - rim, py - half - rim, size + 2 * rim, size + 2 * rim); continue; }
      const thick = size > 6 ? 3 : size > 4 ? 2 : 1, reach = Math.max(2, half), edge = thick + 2 * rim, shift = (thick >> 1) + rim;
      for (let k = -reach; k <= reach; k++) for (const dy of [k, -k]) c.fillRect(px + k - shift, py + dy - shift, edge, edge);
    }
  }

  return {
    /** Основа перерисовывается, только когда поменялись карта или то, что о ней известно; отметки — каждый раз. */
    draw() {
      const state = `${grid.version} ${eyes.stamp} ${eyes.roadStamp}`; if (state !== painted) { painted = state; paint(); }
      c.clearRect(0, 0, WIDTH, HEIGHT); c.drawImage(base, 0, 0);
      const list = [], keeps = [];
      for (const b of eyes.buildings) {
        const { size, flat } = BUILDINGS[b.kind], half = size / 2; if (flat) continue;
        if (b.kind === 'keep') keeps.push([b.x + half, b.y + half, b.side, 9]); else list.push([b.x + half, b.y + half, b.side, size > 2 ? 5 : size > 1 ? 4 : 3]);
      }
      for (const u of match.state.units) if (u.kind !== 'villager' && eyes.shows(u)) list.push([u.x, u.y, u.side, 3]);
      // Штабы поверх всего и крупнее, со светлой серединой
      marks(list); marks(keeps); c.fillStyle = LIGHT;
      for (const [x, y] of keeps) { const [px, py] = miniSpot(x, y, n).map(Math.round); c.fillRect(px - 1, py - 1, 3, 3); }
      const [l, t, r, b] = camera.view(), k = WIDTH / 2 / n / HALF_W;
      c.strokeStyle = LIGHT; c.lineWidth = 1; c.strokeRect(Math.round(WIDTH / 2 + l * k) + 0.5, Math.round(t * k) + 0.5, Math.round((r - l) * k), Math.round((b - t) * k));
    },
    /** Точка мини-карты (доли от 0 до 1) в клетки. */
    at: (fx, fy) => miniWorld(fx, fy, n),
  };
}
