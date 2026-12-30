// Холст, PNG и воксели в изометрию 2:1.
import { deflateSync, inflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
export const P = {
  ink: '#0b0a1a', night: '#16132c', dusk: '#221c42', plum: '#372a60', haze: '#57428c', mist: '#8a6fbe',
  st0: '#1c2440', st1: '#2b375c', st2: '#43557f', st3: '#6a80a8', st4: '#9db3d0', st5: '#d6e6f5', white: '#f6fcff',
  cyD: '#0d5f80', cy: '#16cdee', cyL: '#b0f8ff', mgD: '#7d1c66', mg: '#ff3c9d', mgL: '#ffb4dc',
  yeD: '#8c4f16', ye: '#ffb52e', yeL: '#ffeaa0', gnD: '#0f5a48', gn: '#2fe08c', gnL: '#c2ffd9', orD: '#93301f', or: '#ff7431', orL: '#ffc08a',
  sk0: '#8f4f4a', sk1: '#d58a6c', sk2: '#ffc6a0', ru0: '#3d2236', ru1: '#653447', ru2: '#93504f', ru3: '#bf7a5c',
  a0: '#14307a', a1: '#2160e8', a2: '#3fa9ff', a3: '#bfe9ff',            // цвет стороны
};
const hex = (c) => { if (Array.isArray(c)) return c; const v = P[c] ?? c; return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16), v.length > 7 ? parseInt(v.slice(7, 9), 16) : 255]; };
export class Pic {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (!this.in(x, y) || c == null) return this; this.d.set(hex(c), (y * this.w + x) * 4); return this; }
  clear(x, y) { if (this.in(x, y)) this.d.fill(0, (y * this.w + x) * 4, (y * this.w + x) * 4 + 4); }
  get(x, y) { if (!this.in(x, y)) return null; const i = (y * this.w + x) * 4; return this.d[i + 3] ? [...this.d.slice(i, i + 4)] : null; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  line(x0, y0, x1, y1, c) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let k = 0; k <= n; k++) this.set(x0 + (x1 - x0) * (n ? k / n : 0), y0 + (y1 - y0) * (n ? k / n : 0), c); return this; }
  disc(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, typeof c === 'function' ? c(x, y) : c); return this; }
  rows(x, y, rows, leg) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && ch !== ' ') { if (!(ch in leg)) throw new Error(`нет цвета ${ch}`); this.set(x + i, y + j, leg[ch]); } })); return this; }
  put(p, x, y, { flip = false } = {}) { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const c = p.get(flip ? p.w - 1 - i : i, j); if (c) this.set(x + i, y + j, c); } return this; }
  /** Контур снаружи силуэта. */
  outline(c = 'ink', { only = null, corners = false } = {}) { const add = []; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { if (this.get(x, y)) continue; const near = [[1, 0], [-1, 0], [0, 1], [0, -1], ...(corners ? [[1, 1], [-1, -1], [1, -1], [-1, 1]] : [])]; if (near.some(([i, j]) => this.get(x + i, y + j)) && (!only || only(x, y))) add.push([x, y]); } for (const [x, y] of add) this.set(x, y, c); return this; }
  scale(k) { const o = new Pic(this.w * k, this.h * k); for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const c = this.get(Math.floor(x / k), Math.floor(y / k)); if (c) o.set(x, y, c); } return o; }
  on(c) { const o = new Pic(this.w, this.h).rect(0, 0, this.w, this.h, c); return o.put(this, 0, 0); }
  save(file) {
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h); for (let y = 0; y < this.h; y++) Buffer.from(this.d.buffer, y * this.w * 4, this.w * 4).copy(raw, y * (this.w * 4 + 1) + 1);
    const chunk = (t, b) => { const o = Buffer.alloc(b.length + 12); o.writeUInt32BE(b.length); o.write(t, 4, 'latin1'); b.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + b.length)), 8 + b.length); return o; };
    const head = Buffer.alloc(13); head.writeUInt32BE(this.w); head.writeUInt32BE(this.h, 4); head[8] = 8; head[9] = 6;
    writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])); return this;
  }
  static load(file) {
    const b = readFileSync(file); let at = 8, w, h, type, idat = [], pal, trns, depth; while (at < b.length) { const n = b.readUInt32BE(at), t = b.toString('latin1', at + 4, at + 8), v = b.subarray(at + 8, at + 8 + n); if (t === 'IHDR') { w = v.readUInt32BE(0); h = v.readUInt32BE(4); depth = v[8]; type = v[9]; } if (t === 'PLTE') pal = v; if (t === 'tRNS') trns = v; if (t === 'IDAT') idat.push(v); at += n + 12; }
    const ch = { 6: 4, 2: 3, 3: 1, 0: 1 }[type], raw = inflateSync(Buffer.concat(idat)), bpp = Math.max(1, (ch * depth) >> 3), row = Math.ceil((w * ch * depth) / 8), o = new Pic(w, h); let prev = Buffer.alloc(row);
    for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)], cur = Buffer.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1))); for (let i = 0; i < row; i++) { const a = i >= bpp ? cur[i - bpp] : 0, u = prev[i], c = i >= bpp ? prev[i - bpp] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; } cur[i] = (cur[i] + p) & 255; } prev = cur;
      for (let x = 0; x < w; x++) { let c; if (type === 3) { const k = depth === 8 ? cur[x] : (cur[(x * depth) >> 3] >> (8 - depth - ((x * depth) & 7))) & ((1 << depth) - 1); c = [pal[k * 3], pal[k * 3 + 1], pal[k * 3 + 2], trns?.[k] ?? 255]; } else c = ch === 4 ? [...cur.subarray(x * 4, x * 4 + 4)] : [...cur.subarray(x * 3, x * 3 + 3), 255]; if (c[3]) o.d.set(c, (y * w + x) * 4); } }
    return o;
  }
}
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };

/** Случайность с зерном. */
export const rnd = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const hash = (...a) => { let h = 7; for (const v of a) h = Math.imul(h ^ (v + 0x9e37), 0x5bd1e995) ^ (h >>> 13); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

/** Материал: верх, левая стена (на свету), правая стена (в тени), блик на верхнем ребре. tex(face, a, z, x, y) подменяет цвет: face T/L/R, a вдоль стены. */
export const mat = (top, left, right, edge = null, tex = null) => ({ top, left, right, edge, tex });
export class Vox {
  constructor(w, d, h) { this.w = w; this.d = d; this.h = h; this.v = new Array(w * d * h).fill(null); }
  at(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.d && z < this.h ? this.v[(z * this.d + y) * this.w + x] : null; }
  put(x, y, z, m) { x = Math.round(x); y = Math.round(y); z = Math.round(z); if (x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.d && z < this.h) this.v[(z * this.d + y) * this.w + x] = m; return this; }
  box(x, y, z, w, d, h, m) { for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, z + k, m); return this; }
  /** Коробка со срезанными вертикальными рёбрами. */
  chamf(x, y, z, w, d, h, c, m) { for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const a = Math.min(i, w - 1 - i), b = Math.min(j, d - 1 - j); if (a + b >= c) this.put(x + i, y + j, z + k, m); } return this; }
  cyl(cx, cy, z, r, h, m, r2 = r) { for (let k = 0; k < h; k++) { const q = r + ((r2 - r) * k) / Math.max(1, h - 1); for (let j = Math.floor(cy - q); j <= cy + q; j++) for (let i = Math.floor(cx - q); i <= cx + q; i++) if ((i - cx) ** 2 + (j - cy) ** 2 <= q * q + 0.3) this.put(i, j, z + k, m); } return this; }
  ball(cx, cy, cz, r, m, from = -Infinity) { for (let k = Math.floor(cz - r); k <= cz + r; k++) for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if (k >= from && (i - cx) ** 2 + (j - cy) ** 2 + (k - cz) ** 2 <= r * r + 0.3) this.put(i, j, k, m); return this; }
  line(a, b, m, r = 0) { const n = Math.ceil(Math.max(...a.map((v, i) => Math.abs(v - b[i])))) || 1; for (let k = 0; k <= n; k++) { const p = a.map((v, i) => v + ((b[i] - v) * k) / n); if (r) this.ball(...p, r, m); else this.put(...p, m); } return this; }
  /** В картинку w×h; (ox, oy) — где на ней верхний угол ромба основания. */
  render(w, h, ox = w / 2, oy = h - (this.w + this.d) / 2) {
    const o = new Pic(w, h);
    for (let z = 0; z < this.h; z++) for (let y = 0; y < this.d; y++) for (let x = 0; x < this.w; x++) {
      const m = this.at(x, y, z); if (!m) continue; const up = !this.at(x, y, z + 1), lf = !this.at(x, y + 1, z), rt = !this.at(x + 1, y, z); if (!up && !lf && !rt) continue;
      const cr = ox + x - y, cl = cr - 1, r = Math.floor(oy) + ((x + y) >> 1) - z; const c = (f, a) => m.tex?.(f, a, z, x, y) ?? (f === 'T' ? m.top : f === 'L' ? m.left : m.right);
      if (up) { const rim = m.edge && (lf || rt); const t = rim ? m.tex?.('T', 0, z, x, y) ?? m.edge : c('T', 0); o.set(cl, r, t); o.set(cr, r, t); }
      if (lf) o.set(cl, r + 1, c('L', x)); if (rt) o.set(cr, r + 1, c('R', y));
    }
    return o;
  }
}
/** Лист из кадров. */
export function sheet(list, cols, w = list[0].w, h = list[0].h) { const o = new Pic(cols * w, Math.ceil(list.length / cols) * h); list.forEach((p, i) => p && o.put(p, (i % cols) * w, Math.floor(i / cols) * h)); return o; }
/** Для просмотра: всё на одном полотне. */
export function wall(list, width, bg = '#1a2338', gap = 6) { let x = gap, y = gap, tall = 0; const at = []; for (const p of list) { if (x + p.w + gap > width) { x = gap; y += tall + gap; tall = 0; } at.push([p, x, y]); x += p.w + gap; tall = Math.max(tall, p.h); } const o = new Pic(width, y + tall + gap).rect(0, 0, width, y + tall + gap, bg); for (const [p, i, j] of at) o.put(p, i, j); return o; }
