// Туман войны поверх карты. Маска в половинном размере (пиксель маски — 2×2 пикселя рисунка) лежит кусками 8×8 клеток.
// Каждый пиксель рисунка принадлежит ровно одному куску, поэтому швов и двойного затемнения нет.
import { cellNoise } from '../sim/random.js';
import { SIGHT } from './eyes.js';
import { HALF_H, HALF_W } from './iso.js';
import { LIFT, heightIn } from './relief.js';
import { smooth } from './shore.js';
import { makeCanvas } from './sprites.js';

export const SIDE = 8;                       // клеток в стороне куска
const DROP = 34, LIP = 2;                    // на сколько пикселей накрывать срез под ближним краем карты и кромку дальнего
export const FULL = 240, STEP = 80;          // значение открытой клетки и один шаг появления
const PACE = 90;                             // миллисекунд на шаг появления
const LOW = 0.05, HIGH = 0.7, WAVE = 0.2;    // полоса перехода и неровность края
/** Порядок точек в узоре Байера 4×4. */
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const rgba = (r, g, b, a) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
/** Цвета маски: невиданное, две краски старой карты на нём, память, чистое. */
const PAINT = [rgba(29, 26, 38, 255), rgba(36, 33, 50, 255), rgba(46, 51, 80, 255)], MEMORY = rgba(29, 26, 38, 122);
/** Та же краска памяти для холста: ею темнеет запомненное здание над чёрным. */
export const DIM = 'rgba(29,26,38,0.478)';

/**
 * Порог пикселя: клетки со сглаженным значением ниже него в этом пикселе закрыты.
 * @param {number} x - Пиксель маски x.
 * @param {number} y - Пиксель маски y.
 * @param {number} ripple - Неровность края от -0.5 до 0.5.
 * @returns {number} Порог от 0 до FULL.
 */
export function limitAt(x, y, ripple) {
  const dot = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  return Math.max(1, Math.min(FULL, Math.round((HIGH - dot * (HIGH - LOW) - ripple * WAVE) * FULL)));
}

/**
 * Рисунок старой карты на невиданном: редкие волны вразбежку.
 * @param {number} x - Пиксель маски x.
 * @param {number} y - Пиксель маски y.
 * @returns {number} 0 — фон, 1 — волна, 2 — редкая яркая точка.
 */
export function chart(x, y) {
  const row = Math.floor(y / 12), shift = x + (row & 1) * 17, col = Math.floor(shift / 34), noise = cellNoise(col, row, 71);
  if (noise < 0.3) return 0;
  const i = shift - col * 34 - 6 - Math.floor(noise * 997) % 14, j = y - row * 12 - 4 - Math.floor(noise * 89) % 3;
  if (i < 0 || i > 9 || j !== [1, 0, 0, 1, 2, 1, 0, 0, 1, 2][i]) return 0;
  return noise > 0.9 && (i === 2 || i === 7) ? 2 : 1;
}

/**
 * Какие пиксели рисунка принадлежат куску и какую точку карты каждый из них показывает.
 * Клетки растеризуются столбиками от дальних к ближним, стены обрывов достаются верхней клетке.
 * @param {{ n: number, corners: Float32Array, most: number }} relief - Рельеф из createRelief.
 * @param {number} cx - Кусок x.
 * @param {number} cy - Кусок y.
 * @returns {{ left: number, top: number, w: number, h: number, quads: Int32Array, start: Int32Array, at: Int32Array, u: Uint8Array, v: Uint8Array, limit: Uint8Array, mark: Uint8Array }}
 * left и top — пиксели рисунка, w и h — размер маски. Пиксели сгруппированы по четвёркам клеток, между которыми они лежат: quads — первая клетка четвёрки в поле с рамкой (n + 2)²,
 * start — с какого номера идут её пиксели. У пикселя: at — место в маске, u и v — доли между клетками четвёрки в 1/64, limit — порог, mark — краска невиданного.
 */
export function chunkPixels({ n, corners, most }, cx, cy) {
  const x0 = cx * SIDE, y0 = cy * SIDE, x1 = Math.min(n, x0 + SIDE), y1 = Math.min(n, y0 + SIDE);
  const left = (x0 - y1) * HALF_W, top = Math.floor(((x0 + y0) * HALF_H - most - LIP) / 2) * 2, w = (x1 - y0 - x0 + y1) * HALF_W / 2, h = Math.ceil(((x1 + y1) * HALF_H + DROP - top) / 2);
  const own = new Uint8Array(w * h), wx = new Float32Array(w * h), wy = new Float32Array(w * h);
  const height = (x, y, u, v) => (x + u + y + v) * HALF_H - heightIn(corners, y * n + x, u, v) * LIFT;
  /** Столбик пикселей от from до to: точка карты идёт от (ax, ay) к (bx, by). */
  function column(i, from, to, ax, ay, bx, by, mine) {
    const end = Math.min(h, Math.ceil((to - top - 1) / 2));
    for (let j = Math.max(0, Math.ceil((from - top - 1) / 2)); j < end; j++) {
      const k = j * w + i, t = (top + 2 * j + 1 - from) / (to - from);
      own[k] = mine; wx[k] = ax + (bx - ax) * t; wy[k] = ay + (by - ay) * t;
    }
  }
  // Запас в 4 клетки: соседние куски должны одинаково решить, кто ближе
  const lowX = Math.max(0, x0 - 4), lowY = Math.max(0, y0 - 4), highX = Math.min(n, x1 + 4), highY = Math.min(n, y1 + 4);
  for (let d = lowX + lowY; d <= highX + highY - 2; d++) for (let x = Math.max(lowX, d - highY + 1); x < Math.min(highX, d - lowY + 1); x++) {
    const y = d - x, mine = x >= x0 && x < x1 && y >= y0 && y < y1 ? 1 : 0, first = ((x - y - 1) * HALF_W - left) / 2;
    for (let k = 0; k < HALF_W; k++) {
      const i = first + k; if (i < 0 || i >= w) continue;
      const west = k < HALF_W / 2, s = (2 * k + 1) / HALF_W - (west ? 0 : 1);
      const au = west ? 0 : s, av = west ? 1 - s : 0, bu = west ? s : 1, bv = west ? 1 : 1 - s;   // дальняя и ближняя кромки клетки
      const from = height(x, y, au, av), to = height(x, y, bu, bv);
      column(i, from, to, x + au, y + av, x + bu, y + bv, mine);
      if ((!x && west) || (!y && !west)) column(i, from - LIP, from, x + au, y + av, x + au, y + av, mine);
      const nx = west ? x : x + 1, ny = west ? y + 1 : y, inside = nx < n && ny < n;
      const down = inside ? height(nx, ny, west ? s : 0, west ? 0 : 1 - s) : (x + bu + y + bv) * HALF_H + DROP;
      if (down > to) { const sx = x + bu - (west ? 0 : 0.25), sy = y + bv - (west ? 0.25 : 0); column(i, to, down, sx, sy, sx, sy, mine); }
    }
  }
  // Пиксели складываются по четвёркам: перекрашивать потом только те, где клетки менялись
  const row = n + 2, quad = new Int32Array(w * h), sizes = new Map(); let count = 0;
  for (let k = 0; k < own.length; k++) {
    if (!own[k]) continue;
    quad[k] = Math.floor(wy[k] + 0.5) * row + Math.floor(wx[k] + 0.5); sizes.set(quad[k], (sizes.get(quad[k]) ?? 0) + 1); count++;
  }
  const quads = Int32Array.from(sizes.keys()), start = new Int32Array(quads.length + 1), next = new Map();
  quads.forEach((b, q) => { start[q + 1] = start[q] + sizes.get(b); next.set(b, start[q]); });
  const at = new Int32Array(count), u = new Uint8Array(count), v = new Uint8Array(count), limit = new Uint8Array(count), mark = new Uint8Array(count), noise = (i, j) => cellNoise(i, j, 67);
  for (let k = 0; k < own.length; k++) {
    if (!own[k]) continue;
    const m = next.get(quad[k]), px = left / 2 + (k % w), py = top / 2 + Math.floor(k / w); next.set(quad[k], m + 1);
    at[m] = k; u[m] = Math.round(((wx[k] + 0.5) % 1) * 64); v[m] = Math.round(((wy[k] + 0.5) % 1) * 64);
    limit[m] = limitAt(px, py, smooth(noise, wx[k] * 3, wy[k] * 3) - 0.5);
    // У края карты рисунок редеет, чтобы по нему не угадывались границы неразведанного
    const edge = Math.min(wx[k], wy[k], n - wx[k], n - wy[k]) / 3;
    mark[m] = edge > (BAYER[(py & 3) * 4 + (px & 3)] + 0.5) / 16 ? chart(px, py) : 0;
  }
  return { left, top, w, h, quads, start, at, u, v, limit, mark };
}

/**
 * Красит маску куска по значениям клеток.
 * @param {ReturnType<typeof chunkPixels>} chunk - Пиксели куска.
 * @param {Uint8Array} known - Разведанность клеток 0..FULL в поле с рамкой.
 * @param {Uint8Array} seen - Видимость клеток сейчас, так же.
 * @param {number} row - Ширина поля, n + 2.
 * @param {Uint32Array} out - Маска w × h, меняются только пиксели куска.
 * @param {?Uint32Array} [changed] - Номер перемены каждой клетки поля; без него красится всё.
 * @param {number} [since] - Четвёрки без перемен после этого номера не трогаются.
 */
export function paintMask({ quads, start, at, u, v, limit, mark }, known, seen, row, out, changed, since = 0) {
  for (let q = 0; q < quads.length; q++) {
    const b = quads[q], c = b + 1, d = b + row, e = d + 1;
    if (changed && changed[b] <= since && changed[c] <= since && changed[d] <= since && changed[e] <= since) continue;
    const k0 = known[b], k1 = known[c], k2 = known[d], k3 = known[e], s0 = seen[b], s1 = seen[c], s2 = seen[d], s3 = seen[e];
    const flatKnown = k0 === k1 && k0 === k2 && k0 === k3, flatSeen = s0 === s1 && s0 === s2 && s0 === s3, end = start[q + 1];
    for (let m = start[q]; m < end; m++) {
      const t = limit[m], x = u[m], y = v[m];
      const k = flatKnown ? k0 : ((k0 * (64 - x) + k1 * x) * (64 - y) + (k2 * (64 - x) + k3 * x) * y) >> 12;
      if (k < t) { out[at[m]] = PAINT[mark[m]]; continue; }
      const s = flatSeen ? s0 : ((s0 * (64 - x) + s1 * x) * (64 - y) + (s2 * (64 - x) + s3 * x) * y) >> 12;
      out[at[m]] = s < t ? MEMORY : 0;
    }
  }
}

/**
 * @param {object} relief - Рельеф из createRelief.
 * @param {object} eyes - Глаза игрока из createEyes.
 */
export function createFog(relief, eyes) {
  const n = relief.n, row = n + 2, wide = Math.ceil(n / SIDE), known = new Uint8Array(row * row), seen = new Uint8Array(row * row), chunks = [];
  const wantKnown = new Uint8Array(row * row), wantSeen = new Uint8Array(row * row), changed = new Uint32Array(row * row); let stamp = 0, moving = false, stepped = 0, turn = 1, version = 0;
  for (let cy = 0; cy < wide; cy++) for (let cx = 0; cx < wide; cx++) {
    const x1 = Math.min(n, (cx + 1) * SIDE), y1 = Math.min(n, (cy + 1) * SIDE);
    // Границы куска с запасом: по ним он отсекается, пока пиксели не посчитаны
    chunks.push({ cx, cy, left: (cx * SIDE - y1) * HALF_W, right: (x1 - cy * SIDE) * HALF_W, top: (cx + cy) * SIDE * HALF_H - relief.most - LIP - 2, bottom: (x1 + y1) * HALF_H + DROP + 2, stale: true, kind: 'dark', drawn: '', painted: 0, pixels: null, canvas: null, g: null, image: null });
  }

  /** Новые цели из обзора. Рамка повторяет крайние клетки, чтобы у края карты туман не светлел. */
  function aim() {
    const first = !stamp; stamp = eyes.stamp;
    for (let y = 0; y < row; y++) for (let x = 0; x < row; x++) {
      const level = eyes.levels[Math.max(0, Math.min(n - 1, y - 1)) * n + Math.max(0, Math.min(n - 1, x - 1))];
      wantKnown[y * row + x] = level === SIGHT.never ? 0 : FULL; wantSeen[y * row + x] = level === SIGHT.now ? FULL : 0;
    }
    moving = true;
    if (first) advance(FULL);
  }
  /** Подвигает клетки к цели не больше чем на by и помечает куски рядом. */
  function advance(by) {
    moving = false; turn++;
    for (let y = 0; y < row; y++) for (let x = 0; x < row; x++) {
      const c = y * row + x; if (known[c] === wantKnown[c] && seen[c] === wantSeen[c]) continue;
      known[c] += Math.max(-by, Math.min(by, wantKnown[c] - known[c])); seen[c] += Math.max(-by, Math.min(by, wantSeen[c] - seen[c]));
      if (known[c] !== wantKnown[c] || seen[c] !== wantSeen[c]) moving = true;
      changed[c] = turn;
      // Куску нужны его клетки и по одной вокруг
      for (let cy = Math.max(0, Math.ceil((y - SIDE - 1) / SIDE)); cy <= Math.min(wide - 1, Math.floor(y / SIDE)); cy++)
        for (let cx = Math.max(0, Math.ceil((x - SIDE - 1) / SIDE)); cx <= Math.min(wide - 1, Math.floor(x / SIDE)); cx++) chunks[cy * wide + cx].stale = true;
    }
  }
  /** Весь чёрный, весь чистый или смешанный: смотрим клетки куска и соседние. */
  function kindOf({ cx, cy }) {
    let dark = true, clear = true;
    for (let y = cy * SIDE; y <= Math.min(n, (cy + 1) * SIDE) + 1; y++) for (let x = cx * SIDE; x <= Math.min(n, (cx + 1) * SIDE) + 1; x++) {
      const c = y * row + x; if (known[c]) dark = false; if (seen[c] !== FULL) clear = false;
    }
    return dark ? 'dark' : clear ? 'clear' : 'mixed';
  }
  function repaint(chunk) {
    if (!chunk.pixels) {
      chunk.pixels = chunkPixels(relief, chunk.cx, chunk.cy); const { w, h } = chunk.pixels;
      chunk.canvas = makeCanvas(w, h); chunk.g = chunk.canvas.getContext('2d'); chunk.image = chunk.g.createImageData(w, h); chunk.out = new Uint32Array(chunk.image.data.buffer);
    }
    paintMask(chunk.pixels, known, seen, row, chunk.out, chunk.painted ? changed : null, chunk.painted); chunk.g.putImageData(chunk.image, 0, 0); chunk.drawn = chunk.kind; chunk.painted = turn; version++;
  }
  /** Накладывает готовые куски, которые попали в границы. */
  function lay(g, [l, t, r, b]) {
    for (const { pixels, canvas, kind, left, right, top, bottom } of chunks) if (pixels && kind !== 'clear' && left <= r && right >= l && top <= b && bottom >= t) g.drawImage(canvas, pixels.left, pixels.top, pixels.w * 2, pixels.h * 2);
  }

  return {
    /** Растёт, когда туман перекрашен. */
    get version() { return version; },
    /** Кладёт на холст только туман, без обновления: по нему видно, какая часть рисунка закрыта. */
    lay,
    /** Рисует туман в пикселях рисунка. view — видимые границы: лево, верх, право, низ. */
    draw(g, [l, t, r, b], zoom, time) {
      if (stamp !== eyes.stamp) aim();
      if (moving && (time - stepped >= PACE || time < stepped)) { stepped = time; advance(STEP); }
      const smoothing = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
      for (const chunk of chunks) {
        if (!chunk.stale || chunk.left > r || chunk.right < l || chunk.top > b || chunk.bottom < t) continue;
        const before = chunk.kind; chunk.stale = false; chunk.kind = kindOf(chunk); if (chunk.kind !== before) version++;
        if (chunk.kind === 'mixed' || (chunk.kind === 'dark' && chunk.drawn !== 'dark')) repaint(chunk);
      }
      lay(g, [l, t, r, b]);
      g.imageSmoothingEnabled = smoothing;
    },
  };
}
