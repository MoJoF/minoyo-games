// Земля: рисуется заранее кусками 8×8 клеток. Перерисовываются только куски, где что-то поменялось.
import { GROUND } from '../sim/terrain.js';
import { cellNoise } from '../sim/random.js';
import { makeCanvas } from './sprites.js';
import { HALF_H, HALF_W, toScreen } from './iso.js';
import { SHADES, SHORE, shoreTile } from './shore.js';

const FRINGE = 6;                                         // на сколько пикселей трава заходит на землю и дорогу
const SIDE = 8, EDGE = 28, KEEP = 110;                    // клеток в куске; толщина края карты в пикселях; сколько кусков держать в памяти
const ROW = 8, TILE = { grass: 0, water: 8, shallow: 12, rock: 14, stump: 15, road: 16, dirt: 19, flowers: 22, pebbles: 23 };

/**
 * Плитка дороги: колеи идут туда, где есть соседняя дорога.
 * @param {boolean} alongX - Дорога продолжается по оси x карты (на экране вниз-вправо).
 * @param {boolean} alongY - Дорога продолжается по оси y (на экране вниз-влево).
 * @returns {number} Номер плитки; на поворотах и перекрёстках плитка без колей.
 */
export const roadTile = (alongX, alongY) => TILE.road + (alongX === alongY ? 2 : alongX ? 0 : 1);

/**
 * Какой плиткой рисовать клетку.
 * @param {number} ground - Тип земли из GROUND.
 * @param {number} road - Плитка дороги из roadTile или 0, если дороги нет.
 * @param {boolean} stump - Срублено ли здесь дерево.
 * @param {number} noise - Случайное число клетки от 0 до 1.
 * @returns {number} Номер плитки в ground.png; у воды первый из четырёх кадров.
 */
export function tileFor(ground, road, stump, noise) {
  const vary = (first, count) => first + Math.floor(noise * 997) % count;
  if (road) return road; if (stump) return TILE.stump;
  if (ground === GROUND.water) return TILE.water; if (ground === GROUND.shallow) return vary(TILE.shallow, 2); if (ground === GROUND.rock) return TILE.rock; if (ground === GROUND.dirt) return vary(TILE.dirt, 3); if (ground === GROUND.flowers) return TILE.flowers;
  return noise > 0.95 ? TILE.pebbles : vary(TILE.grass, 8);
}

function readPixels(img) { const c = makeCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height); }

export function createGround(match, img) {
  const { grid, terrain } = match, n = grid.n, wide = Math.ceil(n / SIDE), wasTree = new Set(terrain.trees), codes = new Uint8Array(n * n).fill(255), water = new Set(), painted = new Map(), shores = new Map(), pixels = readPixels(img); let version = 0;

  function refresh() {
    version = grid.version;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, road = grid.road[i] ? roadTile(isRoad(x - 1, y) || isRoad(x + 1, y), isRoad(x, y - 1) || isRoad(x, y + 1)) : 0, code = tileFor(terrain.ground[i], road, wasTree.has(i) && !match.state.trees[i] && !grid.at[i], cellNoise(x, y, 3)); if (codes[i] === code) continue;
      codes[i] = code; const chunk = Math.floor(y / SIDE) * wide + Math.floor(x / SIDE); for (let f = 0; f < 4; f++) painted.delete(chunk * 4 + f); if (code === TILE.water) water.add(chunk);
    }
  }
  const isRoad = (x, y) => x >= 0 && y >= 0 && x < n && y < n && grid.road[y * n + x] > 0;
  /** Голая ли там земля: за краем карты считаем, что да, чтобы у края не росла бахрома. */
  const isBare = (x, y) => x < 0 || y < 0 || x >= n || y >= n || (codes[y * n + x] >= TILE.road && codes[y * n + x] < TILE.flowers) || wet(x, y) > 0;
  const level = (x, y) => { const c = terrain.ground[Math.max(0, Math.min(n - 1, y)) * n + Math.max(0, Math.min(n - 1, x))]; return c === GROUND.water ? 2 : c === GROUND.shallow ? 1 : 0; };   // за краем карты то же, что у края
  const wet = (x, y) => (level(x, y) ? 1 : 0), deep = (x, y) => (level(x, y) === 2 ? 1 : 0);
  const flow = (x, y, frame) => TILE.water + ((frame + Math.floor(cellNoise(x, y, 9) * 4)) % 4), lawn = (x, y) => Math.floor(cellNoise(x, y, 5) * 8);

  function paint(cx, cy, frame) {
    const x0 = cx * SIDE, y0 = cy * SIDE, c = makeCanvas(SIDE * HALF_W * 2, SIDE * HALF_H * 2 + EDGE), g = c.getContext('2d'), [ox, oy] = toScreen(x0, y0);
    for (let y = y0; y < Math.min(n, y0 + SIDE); y++) for (let x = x0; x < Math.min(n, x0 + SIDE); x++) {
      const code = codes[y * n + x], [px, py] = toScreen(x, y), left = px - ox + SIDE * HALF_W - HALF_W, top = py - oy, tile = code === TILE.water ? flow(x, y, frame) : code;
      g.drawImage(img, (tile % ROW) * 64, Math.floor(tile / ROW) * 32, 64, 32, left, top, 64, 32);
    }
    shore(g, x0, y0, ox, oy, frame);
    for (let y = y0; y < Math.min(n, y0 + SIDE); y++) for (let x = x0; x < Math.min(n, x0 + SIDE); x++) {
      const code = codes[y * n + x], [px, py] = toScreen(x, y), left = px - ox + SIDE * HALF_W - HALF_W, top = py - oy;
      if (code >= TILE.road && code < TILE.flowers) fringe(g, left, top, x, y);
      if (y === n - 1) rim(g, left, top, true); if (x === n - 1) rim(g, left, top, false);
    }
    return c;
  }
  /** Трава неровно заходит на край дороги и голой земли, чтобы не было видно ромбов. */
  function fringe(g, left, top, x, y) {
    const grass = lawn(x, y), sx = (grass % ROW) * 64, sy = Math.floor(grass / ROW) * 32;
    for (const [side, bare] of [isBare(x - 1, y), isBare(x, y - 1), isBare(x, y + 1), isBare(x + 1, y)].entries()) if (!bare) for (let k = 0; k < 16; k++) {
      const deep = 2 + Math.floor(cellNoise(x * 16 + k, y * 4 + side, 77) * FRINGE), at = (side % 2 ? 32 : 0) + k * 2, from = [15 - k, k, 17 + k - deep, 32 - k - deep][side], y0 = Math.max(0, from), tall = Math.min(32, from + deep) - y0;
      if (tall > 0) g.drawImage(img, sx + at, sy + y0, 2, tall, left + at, top + y0, 2, tall);
    }
  }
  /** Раскладка берега в куске считается один раз: вода не меняется. */
  function shoreOf(x0, y0) {
    const key = y0 * n + x0; let list = shores.get(key); if (list) return list; list = [];
    for (let y = y0; y < Math.min(n, y0 + SIDE); y++) for (let x = x0; x < Math.min(n, x0 + SIDE); x++) { const own = level(x, y); let mixed = false; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (level(x + i, y + j) !== own) mixed = true; if (mixed) list.push({ x, y, map: shoreTile(wet, deep, x, y) }); }
    shores.set(key, list); return list;
  }
  /** Плавный берег поверх плиток куска. */
  function shore(g, x0, y0, ox, oy, frame) {
    const list = shoreOf(x0, y0); if (!list.length) return; const w = SIDE * HALF_W * 2, layer = makeCanvas(w, SIDE * HALF_H * 2), l = layer.getContext('2d'), out = l.createImageData(layer.width, layer.height);
    for (const { x, y, map } of list) {
      const [px, py] = toScreen(x, y), left = px - ox + SIDE * HALF_W - HALF_W, top = py - oy, code = codes[y * n + x], tiles = [0, level(x, y) ? lawn(x, y) : code, TILE.shallow, flow(x, y, frame)];
      for (let j = 0; j < 32; j++) for (let i = 0; i < 64; i++) {
        const kind = map[j * 64 + i], tile = kind < SHORE.bank ? tiles[kind] : TILE.grass, from = ((Math.floor(tile / ROW) * 32 + j) * pixels.width + (tile % ROW) * 64 + i) * 4; if (!pixels.data[from + 3]) continue;
        const to = ((top + j) * w + left + i) * 4, flat = kind >= SHORE.bank ? SHADES[kind - SHORE.bank] : null; for (let k = 0; k < 3; k++) out.data[to + k] = flat ? flat[k] : pixels.data[from + k]; out.data[to + 3] = 255;
      }
    }
    l.putImageData(out, 0, 0); g.drawImage(layer, 0, 0);
  }
  /** Срез земли на ближних краях карты: карта лежит как лист толстого картона. */
  function rim(g, left, top, west) {
    for (let k = 0; k < 16; k++) {
      const x = west ? left + k * 2 : left + 32 + k * 2, y = west ? top + 16 + k : top + 31 - k, bump = (k * 5) % 3;
      g.fillStyle = west ? '#7a4a32' : '#5f3a2e'; g.fillRect(x, y + 1, 2, 9 + bump); g.fillStyle = west ? '#5f3a2e' : '#4a2f2a'; g.fillRect(x, y + 10 + bump, 2, 8); g.fillStyle = west ? '#4a2f2a' : '#36232a'; g.fillRect(x, y + 18 + bump, 2, 9 - bump);
      if (k % 7 === 3) { g.fillStyle = '#6f6a74'; g.fillRect(x, y + 13 + bump, 4, 2); }
    }
  }

  return {
    /** Рисует видимые куски. view — границы в пикселях рисунка; издалека вода стоит, чтобы не держать в памяти все её кадры. */
    draw(g, [l, t, r, b], time, zoom) {
      if (version !== grid.version) refresh();
      for (let cy = 0; cy < wide; cy++) for (let cx = 0; cx < wide; cx++) {
        const [px, py] = toScreen(cx * SIDE, cy * SIDE), left = px - SIDE * HALF_W; if (left > r || left + SIDE * HALF_W * 2 < l || py > b || py + SIDE * HALF_H * 2 + EDGE < t) continue;
        const chunk = cy * wide + cx, key = chunk * 4 + (water.has(chunk) && zoom >= 1 ? Math.floor(time / 420) % 4 : 0), kept = painted.get(key) ?? paint(cx, cy, key % 4);
        painted.delete(key); painted.set(key, kept); g.drawImage(kept, left, py);   // последним в списке — самый нужный
      }
      while (painted.size > KEEP) painted.delete(painted.keys().next().value);
    },
  };
}
