// Земля с рельефом: рисуется попиксельно заранее, кусками 8×8 клеток. Перерисовываются только куски, где что-то поменялось.
import { CLIMB, GROUND, LAND } from '../sim/terrain.js';
import { cellNoise } from '../sim/random.js';
import { FACE, pack, paintWall, wallOf } from './cliffs.js';
import { HALF_H, HALF_W, toScreen } from './iso.js';
import { LIFT } from './relief.js';
import { SHADES, SHORE, shoreTile, smooth } from './shore.js';
import { makeCanvas } from './sprites.js';
import { MAT, SCREE, TILE, grain, landAt, patchAt, patchOf, roadAt, roadTile, screeNoise, slopeLight, tileOf, wobble } from './surface.js';

export { roadTile };

const SIDE = 8, EDGE = 28, WIDE = SIDE * HALF_W * 2;      // клеток в куске; толщина края карты; ширина куска в пикселях
const KEEP = 14e6, BUDGET = 10;                            // сколько пикселей кусков держать в памяти; миллисекунд в кадр на новые куски
const TEXELS = HALF_W * HALF_H * 4, STRIP = 64;            // пикселей в плитке атласа; строк в таблице света на одну высоту
/** Яркость по ступеням света из slopeLight: тень холоднее, свет теплее. */
const LIGHT = [[0.68, 0.73, 0.89], [0.85, 0.86, 0.93], [1, 1, 1], [1.07, 1.06, 1.01], [1.13, 1.11, 1.03]];
const HEIGHTS = 8, FLAT = 2, PEBBLE = [pack(154, 147, 140), pack(87, 82, 95), pack(196, 185, 160)], PALE_PEBBLE = [pack(216, 160, 108), pack(125, 74, 58), pack(230, 200, 142)];
/** Приглушённые цвета пёстрой степной травы: рыжие точки спорят с предметами. */
const CALM = [[0xa8703f, 0xa58a52], [0xefc978, 0xc9bb72], [0x86a557, 0x93a061], [0xa0b562, 0xa8ad6a], [0x3f6d46, 0x71804c], [0x6a9250, 0x86965a]];
const PLACEHOLDER = ['#507c48', '#ab8d58', '#d6b377'];
/** Заготовки света: на каждую ступень яркости и высоту по таблице на три цвета. Выше земля чуть светлее. */
const SHADE = (() => {
  const out = new Uint8ClampedArray(LIGHT.length * HEIGHTS * 3 * 256);
  for (let level = 0; level < LIGHT.length; level++) for (let high = 0; high < HEIGHTS; high++) for (let k = 0; k < 3; k++) for (let v = 0; v < 256; v++) out[((level * HEIGHTS + high) * 3 + k) * 256 + v] = v * LIGHT[level][k] * (1 + high * (k === 2 ? 0.02 : 0.03));
  return out;
})();
const shaded = (c, level, high) => { const at = (level * HEIGHTS + high) * 768; return (255 << 24 | SHADE[at + 512 + (c >> 16 & 255)] << 16 | SHADE[at + 256 + (c >> 8 & 255)] << 8 | SHADE[at + (c & 255)]) >>> 0; };

/** Пиксели картинки числами, в порядке байтов ImageData. */
function readPixels(img) { const c = makeCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); return new Uint32Array(g.getImageData(0, 0, c.width, c.height).data.buffer); }
/** Приближает пиксели плитки к их среднему цвету: пестрота стихает. */
function soften(tile, part) {
  const mean = [0, 8, 16].map((shift) => tile.reduce((sum, c) => sum + (c >> shift & 255), 0) / tile.length);
  for (let i = 0; i < tile.length; i++) tile[i] = pack(...mean.map((m, k) => (tile[i] >> k * 8 & 255) * (1 - part) + m * part));
}
/** Плитки двух листов подряд. Пустые углы ромба заполняются ближним пикселем той же строки. */
function atlas(ground, sands) {
  const out = new Uint32Array(48 * TEXELS), calm = new Map(CALM.map(([from, to]) => [pack(from >> 16, from >> 8 & 255, from & 255), pack(to >> 16, to >> 8 & 255, to & 255)]));
  for (let tile = 0; tile < 48; tile++) {
    const sheet = tile < TILE.sand ? ground : sands, k = tile % TILE.sand, x0 = (k % 8) * 64, y0 = Math.floor(k / 8) * 32, muted = tile >= TILE.steppe && tile < TILE.cracked;
    for (let j = 0; j < 32; j++) for (let i = 0; i < 64; i++) {
      const edge = 2 * Math.min(j, 31 - j), at = Math.max(30 - edge, Math.min(33 + edge, i)); let c = sheet[(y0 + j) * 512 + x0 + at];
      if (muted) c = calm.get(c) ?? c;
      out[tile * TEXELS + j * 64 + i] = c;
    }
    if (muted) soften(out.subarray(tile * TEXELS, (tile + 1) * TEXELS), 0.4);
  }
  return out;
}

export function createGround(match, sprites, relief, eyes) {
  const { grid, terrain } = match, n = grid.n, wide = Math.ceil(n / SIDE), corners = relief.corners, wasTree = new Set(terrain.trees), tex = atlas(readPixels(sprites.ground), readPixels(sprites.sands)), rock = readPixels(sprites.cliff);
  const codes = new Uint8Array(n * n), kept = new Map(), shores = new Map(); let version = -1, stamp = -1, started = false, used = 0;

  const clamp = (v) => (v < 0 ? 0 : v >= n ? n - 1 : v), cellOf = (x, y) => clamp(y) * n + clamp(x);   // за краем карты то же, что у края
  const landOf = (x, y) => terrain.land[cellOf(x, y)], patch = (x, y) => patchOf(terrain.ground[cellOf(x, y)]);
  const level = (x, y) => { const c = terrain.ground[cellOf(x, y)]; return c === GROUND.water ? 2 : c === GROUND.shallow ? 1 : 0; };
  const wet = (x, y) => (level(x, y) ? 1 : 0), deep = (x, y) => (level(x, y) === 2 ? 1 : 0);
  const steep = (x, y) => (terrain.ground[cellOf(x, y)] === GROUND.cliff ? 1 : 0);
  const isRoad = (x, y) => x >= 0 && y >= 0 && x < n && y < n && eyes.roads[y * n + x] > 0;
  const roadOf = (x, y) => roadTile(isRoad(x - 1, y) || isRoad(x + 1, y), isRoad(x, y - 1) || isRoad(x, y + 1));
  /** Средняя высота клетки и наклон по x и по y. */
  const means = new Float32Array(n * n), slopes = new Float32Array(n * n * 2);
  for (let c = 0; c < n * n; c++) {
    const [a, b, d, e] = [0, 1, 2, 3].map((k) => corners[c * 4 + k]);
    means[c] = (a + b + d + e) / 4; slopes[c * 2] = (b - a + e - d) / 2; slopes[c * 2 + 1] = (d - a + e - b) / 2;
  }

  /** Отмечает куски, рядом с которыми поменялись дороги или пни. */
  function refresh() {
    version = grid.version; stamp = eyes.roadStamp;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, code = (eyes.roads[i] ? roadOf(x, y) : 0) | (wasTree.has(i) && !match.state.trees[i] && !grid.at[i] ? 64 : 0); if (codes[i] === code) continue;
      codes[i] = code;
      for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const chunk = kept.get(Math.floor(clamp(y + j) / SIDE) * wide + Math.floor(clamp(x + k) / SIDE)); if (chunk) chunk.dirty = true; }
    }
  }

  /** Раскладка берега клетки считается один раз: вода не меняется. */
  function shoreOf(x, y) {
    const key = y * n + x; let map = shores.get(key);
    if (map === undefined) { const own = level(x, y); let mixed = false; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) if (level(x + i, y + j) !== own) mixed = true; map = mixed ? shoreTile(wet, deep, x, y) : null; shores.set(key, map); }
    return map;
  }
  const near = new Float32Array(18);                        // наклоны клетки и восьми соседей; через обрыв берётся наклон самой клетки
  function gather(x, y) {
    const cell = y * n + x;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const c = cellOf(x + i - 1, y + j - 1), from = Math.abs(means[c] - means[cell]) > CLIMB * 1.6 ? cell : c, at = (j * 3 + i) * 2;
      near[at] = slopes[from * 2]; near[at + 1] = slopes[from * 2 + 1];
    }
  }

  // Рабочие массивы одного куска: не создаются заново на каждый пиксель
  const rows = new Int32Array(40), colors = [new Uint32Array(40), new Uint32Array(40)], marks = [new Int32Array(40), new Int32Array(40)], tiles = new Int16Array(MAT.count);
  let scratch = new Int32Array(0);

  /** Клетка: поверхность по столбцам, стены под передними рёбрами, срез на краю карты. */
  function paintCell(out, x, y, left, top) {
    const { buf, mark, w, h } = out, cell = y * n + x, ground = terrain.ground[cell], land = terrain.land[cell], sandy = land === LAND.sand, noise = cellNoise(x, y, 3);
    const c0 = corners[cell * 4], c1 = corners[cell * 4 + 1], c2 = corners[cell * 4 + 2], c3 = corners[cell * 4 + 3], water = level(x, y), coast = shoreOf(x, y), stump = codes[cell] & 64;
    // Что вокруг: по этому видно, какие расчёты на пиксель нужны
    let lands = false, patches = !!patchOf(ground), roads = false, slopy = false, scree = false, foot = false;
    for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) {
      const c = cellOf(i, j); if (terrain.land[c] !== land) lands = true; if (patchOf(terrain.ground[c])) patches = true; if (isRoad(i, j)) roads = true; if (slopes[c * 2] || slopes[c * 2 + 1]) slopy = true;
      if (terrain.ground[c] === GROUND.cliff) { scree = true; if (ground !== GROUND.cliff && means[c] > means[cell]) foot = true; }
    }
    // Стены, стоящие над этой клеткой: их тень, камешки и камень у кромки
    const west = wallOf(corners, n, x - 1, y, FACE.east), north = wallOf(corners, n, x, y - 1, FACE.south), east = wallOf(corners, n, x, y, FACE.east), south = wallOf(corners, n, x, y, FACE.south);
    const brink = ground === GROUND.cliff, flower = ground === GROUND.flowers && land === LAND.grass, own = patchOf(ground);
    const simple = !lands && !patches && !roads && !scree;
    if (slopy || scree) gather(x, y);
    tiles.fill(-1);
    const tileFor = (mat) => (tiles[mat] < 0 ? (tiles[mat] = tileOf(mat === MAT.grass && flower ? MAT.flowers : mat, noise, sandy)) : tiles[mat]);

    // Ровная сухая клетка одного материала без соседних неожиданностей: плитка переносится целиком
    const even = c0 === c1 && c0 === c2 && c0 === c3;
    if (even && simple && !slopy && !coast && !water && !stump && !brink && !west && !north) flat(out, left, Math.round(top - c0 * LIFT), tileFor(own || land) * TEXELS, Math.min(HEIGHTS - 1, Math.round(c0)));
    else for (let p = 0; p < 32; p++) {
      const i = p * 2, k = Math.min(i, 63 - i) >> 1, first = 15 - k, count = 2 * k + 2;
      for (let s = 0; s < count; s++) {
        const j = first + s, u0 = (j + 0.5) / 32 + (i + 1 - 32) / 64, v0 = (j + 0.5) / 32 - (i + 1 - 32) / 64, u = u0 < 0 ? 0 : u0 > 1 ? 1 : u0, v = v0 < 0 ? 0 : v0 > 1 ? 1 : v0, px = x + u0, py = y + v0;
        let kind = 0;
        if (coast) kind = coast[j * 64 + i]; else if (water) kind = water === 2 ? SHORE.deep : SHORE.shallow;
        const high = kind > SHORE.dry ? 0 : (c0 * (1 - u) + c1 * u) * (1 - v) + (c2 * (1 - u) + c3 * u) * v;
        rows[s] = Math.round(top + j - high * LIFT);
        if (kind === SHORE.shallow || kind === SHORE.deep) {
          const phase = Math.floor(cellNoise(x, y, 9) * 4);
          for (let side = 0; side < 2; side++) {
            const texel = j * 64 + i + side;
            colors[side][s] = kind === SHORE.deep ? tex[(TILE.water + phase) * TEXELS + texel] : tex[(TILE.shallow + Math.floor(noise * 997) % 2) * TEXELS + texel];
            marks[side][s] = kind === SHORE.deep ? 1 + phase * TEXELS + texel : 0;
          }
          continue;
        }
        if (kind >= SHORE.bank) {
          const [r, g, b] = SHADES[land][kind - SHORE.bank]; colors[0][s] = colors[1][s] = pack(r, g, b); marks[0][s] = marks[1][s] = 0; continue;
        }
        // Материал точки
        let mat = land, road = null, outline = false, loose = false;
        if (!simple) {
          const wx = px + wobble(px, py, 71), wy = py + wobble(px, py, 73);
          if (lands) mat = landAt(landOf, wx, wy, grain(px, py, 75, 0.3));
          if (patches) mat = patchAt(patch, wx, wy) || mat;
          if (roads) { road = roadAt(isRoad, px + (wx - px) * 0.35, py + (wy - py) * 0.35); if (road) mat = MAT.road; }
        }
        // Непроходимый склон — осыпь с прожилками земли своего края, у кромки стены камень сплошной
        if (scree && mat < MAT.road) {
          const inside = smooth(steep, px + wobble(px, py, 79) * 0.7, py + wobble(px, py, 81) * 0.7);
          if (inside > 0.45) {
            const stone = screeNoise(px, py, slopyAt(u, v, 0), slopyAt(u, v, 1)), edge = brink ? Math.min(east ? 1 - u : 9, south ? 1 - v : 9, west ? u + 0.2 : 9, north ? v + 0.2 : 9) : 9;
            if (stone < SCREE || edge < grain(px, py, 79, 0.45) * 0.6) { mat = MAT.rock; outline = stone > SCREE - 0.03; }
          }
          loose = mat !== MAT.rock && (foot ? inside > 0.08 : inside > 0.3);
        }
        // Тень и камешки у подножия
        let dim = 0, contact = false, pebble = 0;
        if (west) {
          const drop = west[0] - west[2] + (west[1] - west[3] - west[0] + west[2]) * (1 - v);   // левый конец грани — у v = 1
          if (drop > 0) { if (u < 0.08) contact = true; else if (u < drop * 0.13 + wobble(px, py, 83) * 0.2) dim = 1; if (u < 0.3 && drop > 1) pebble = 1; }
        }
        if (north) {
          const drop = north[0] - north[2] + (north[1] - north[3] - north[0] + north[2]) * u;
          if (drop > 0) { if (v < 0.07) contact = true; if (v < 0.3 && drop > 1) pebble = 1; }
        }
        let light = FLAT;
        if (slopy) {
          const gx = slopyAt(u, v, 0), gy = slopyAt(u, v, 1); light = slopeLight(gx + wobble(px, py, 85) * 0.12, gy + wobble(px, py, 87) * 0.12);
        }
        if (mat === MAT.rock && scree && sandy) light = outline ? 0 : 1; else if (outline && light > 0) light--;   // камни с тенью по краю; осыпь песчаника темнее песка
        if (dim && light > 1) light = 1; if (contact) light = 0;
        const step = Math.min(HEIGHTS - 1, Math.round(high));
        if (pebble || loose) { const chip = cellNoise(Math.floor(px * 13), Math.floor(py * 13), 89); pebble = chip > (loose ? 0.84 : 0.9) ? (sandy ? PALE_PEBBLE : PEBBLE)[Math.floor(chip * 997) % 3] : 0; }
        for (let side = 0; side < 2; side++) {
          let texel = j * 64 + i + side; const tile = road ? roadOf(road[0], road[1]) : mat === MAT.rock && scree && !sandy ? TILE.rock : tileFor(mat);
          if (mat >= MAT.dirt && mat < MAT.road && (cellNoise(x, y, 15) > 0.5)) texel = j * 64 + 63 - i - side;   // отражение прячет повтор
          let c = tex[tile * TEXELS + texel];
          if (stump && !road && !own) { const s0 = tex[TILE.stump * TEXELS + j * 64 + i + side]; if (mat === MAT.grass) c = s0; else if ((s0 & 255) > (s0 >> 8 & 255)) c = s0; }
          colors[side][s] = pebble || shaded(c, light, step); marks[side][s] = 0;
        }
      }
      for (let side = 0; side < 2; side++) {
        const cx = left + i + side; if (cx < 0 || cx >= w) continue;
        for (let s = 0; s < count; s++) {
          const from = rows[s], to = s + 1 < count && rows[s + 1] > from + 1 ? rows[s + 1] : from + 1, color = colors[side][s], water = marks[side][s];
          for (let row = Math.max(0, from); row < to && row < h; row++) { buf[row * w + cx] = color; mark[row * w + cx] = water; }
        }
      }
    }
    if (south) paintWall(out, rock, south, FACE.south, left, top, x, sandy);
    if (east) paintWall(out, rock, east, FACE.east, left, top, n - 1 - y, sandy);
    if (y === n - 1) rim(out, left, top, c2, c3, true);
    if (x === n - 1) rim(out, left, top, c3, c1, false);
  }

  /** Наклон в точке клетки: между серединами четырёх ближних клеток, после gather. */
  function slopyAt(u, v, axis) {
    const ax = u + 0.5, ay = v + 0.5, ni = ax < 1 ? 0 : 1, nj = ay < 1 ? 0 : 1, fu = ax - ni, fv = ay - nj, at = (nj * 3 + ni) * 2 + axis;
    return (near[at] * (1 - fu) + near[at + 2] * fu) * (1 - fv) + (near[at + 6] * (1 - fu) + near[at + 8] * fu) * fv;
  }

  /** Плитка на ровном месте: ромб с повтором нижней строки столбца, чтобы не было щелей. */
  function flat({ buf, mark, w, h }, left, top, tile, high) {
    for (let i = 0; i < 64; i++) {
      const k = Math.min(i, 63 - i) >> 1, x = left + i; if (x < 0 || x >= w) continue;
      for (let j = 15 - k; j <= 17 + k; j++) { const row = top + j; if (row < 0 || row >= h) continue; buf[row * w + x] = shaded(tex[tile + Math.min(j, 16 + k) * 64 + i], FLAT, high); mark[row * w + x] = 0; }
    }
  }

  /** Срез земли на ближних краях карты: идёт от высоты крайней клетки до общего низа. */
  function rim(out, left, top, from, to, west) {
    const { buf, mark, w, h } = out, shades = west ? [0x7a4a32, 0x5f3a2e, 0x4a2f2a, 0x6f6a74] : [0x5f3a2e, 0x4a2f2a, 0x36232a, 0x57525f];
    const [soil, deeper, deepest, stone] = shades.map((c) => pack(c >> 16, c >> 8 & 255, c & 255));
    for (let k = 0; k < 32; k++) {
      const i = west ? k : 32 + k, x = left + i, flat = top + 17 + ((west ? i : 63 - i) >> 1), y0 = Math.round(flat - (from + (to - from) * (k + 0.5) / 32) * LIFT), bump = ((k >> 1) * 5) % 3; if (x < 0 || x >= w) continue;
      for (let y = y0; y < flat + EDGE - 1 && y < h; y++) {
        const d = y - y0, at = y * w + x;
        buf[at] = d > 12 + bump && d < 16 + bump && (k >> 2) % 7 === 3 ? stone : d < 9 + bump ? soil : d < 17 + bump ? deeper : deepest; mark[at] = 0;
      }
    }
  }

  /** Рисует кусок; frames — сколько кадров воды нужно. */
  function paint(cx, cy, frames) {
    const x0 = cx * SIDE, y0 = cy * SIDE, x1 = Math.min(n, x0 + SIDE), y1 = Math.min(n, y0 + SIDE);
    let most = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let k = 0; k < 4; k++) most = Math.max(most, corners[(y * n + x) * 4 + k]);
    const head = Math.ceil(most * LIFT) + 2, w = WIDE, h = head + SIDE * HALF_H * 2 + (x1 === n || y1 === n ? EDGE : 1);
    if (scratch.length < w * h) scratch = new Int32Array(w * h); else scratch.fill(0, 0, w * h);
    const image = new ImageData(w, h), out = { buf: new Uint32Array(image.data.buffer), mark: scratch, w, h };
    for (let d = 0; d <= x1 - x0 + y1 - y0 - 2; d++) for (let y = y0; y < y1; y++) {   // от дальних клеток к ближним
      const x = x0 + d - (y - y0); if (x < x0 || x >= x1) continue;
      paintCell(out, x, y, (x - x0 - (y - y0)) * HALF_W + WIDE / 2 - HALF_W, head + (x - x0 + y - y0) * HALF_H);
    }
    const waves = []; for (let k = 0; k < w * h; k++) if (scratch[k]) waves.push(k);
    const canvases = [], count = waves.length ? frames : 1;
    for (let f = 0; f < count; f++) {
      if (f) for (const k of waves) { const code = scratch[k] - 1, phase = Math.floor(code / TEXELS); out.buf[k] = tex[(TILE.water + (phase + f) % 4) * TEXELS + code % TEXELS]; }
      const canvas = makeCanvas(w, h); canvas.getContext('2d').putImageData(image, 0, 0); canvases.push(canvas);
    }
    return { canvases, head, frames: waves.length ? count : 4, pixels: w * h * count, dirty: false, seen: 0 };   // сухому куску хватает одного кадра при любой крупности
  }

  /** Куски, попадающие в окно, от дальних к ближним. */
  function visible([l, t, r, b]) {
    const out = [];
    for (let d = 0; d <= wide * 2 - 2; d++) for (let cy = Math.max(0, d - wide + 1); cy <= Math.min(d, wide - 1); cy++) {
      const cx = d - cy, [px, py] = toScreen(cx * SIDE, cy * SIDE), left = px - WIDE / 2; if (left > r || left + WIDE < l || py - relief.most > b || py + SIDE * HALF_H * 2 + EDGE < t) continue;
      out.push({ cx, cy, key: cy * wide + cx, left, py });
    }
    return out;
  }
  const lacking = (c, frames) => { const have = kept.get(c.key); return !have || have.dirty || have.frames < frames; };
  function build(c, frames) { const old = kept.get(c.key); if (old) used -= old.pixels; const chunk = paint(c.cx, c.cy, frames); used += chunk.pixels; kept.set(c.key, chunk); }
  /** Выбрасывает давно не нужные куски, пока память не уложится в предел. Видимые не трогает. */
  function trim(showing) {
    for (const [key, chunk] of kept) { if (used <= KEEP) break; if (!showing.has(key)) { used -= chunk.pixels; kept.delete(key); } }
  }
  const sync = () => { if (version !== grid.version || stamp !== eyes.roadStamp) refresh(); };
  const framesAt = (zoom) => (zoom >= 1 ? 4 : 1);   // издалека вода стоит, чтобы не держать в памяти все её кадры

  return {
    /** Дорисовывает все куски окна сразу. */
    settle(view, zoom) { sync(); const frames = framesAt(zoom); for (const c of visible(view)) if (lacking(c, frames)) build(c, frames); started = true; },
    /** Рисует видимые куски. view — границы в пикселях рисунка. Новые куски дорисовываются порциями, в первый раз все сразу. */
    draw(g, view, time, zoom) {
      sync(); const frames = framesAt(zoom), list = visible(view), [l, t, r, b] = view, mx = (l + r) / 2, my = (t + b) / 2;
      const far = (c) => Math.hypot(c.left + WIDE / 2 - mx, c.py + SIDE * HALF_H - my), todo = list.filter((c) => lacking(c, frames)).sort((p, q) => far(p) - far(q)), start = performance.now();
      for (const c of todo) { build(c, frames); if (started && performance.now() - start > BUDGET) break; }
      started = true;
      const frame = zoom >= 1 ? Math.floor(time / 420) % 4 : 0;
      for (const { key, cx, cy, left, py } of list) {
        const chunk = kept.get(key);
        if (chunk) { kept.delete(key); kept.set(key, chunk); g.drawImage(chunk.canvases[frame % chunk.canvases.length], left, py - chunk.head); continue; }   // последним в списке — самый нужный
        const half = WIDE / 2, mid = left + half; g.fillStyle = PLACEHOLDER[terrain.land[cellOf(cx * SIDE + 4, cy * SIDE + 4)]];
        g.beginPath(); g.moveTo(mid, py); g.lineTo(left + WIDE, py + half / 2); g.lineTo(mid, py + half); g.lineTo(left, py + half / 2); g.fill();
      }
      trim(new Set(list.map((c) => c.key)));
    },
  };
}
