// Пшеница, трава и бурьян: пучки из двух скрещённых картинок, их рисует видеокарта, качая верхушки. Что где растёт — m.grow в map.js.
import { CELL } from './map.js';
import { CHUNK } from './mesh.js';
import { makeRng } from './math.js';
import { sheet } from './art/sheet.js';

/** Сколько пучков на клетку, их высота и ширина в метрах. Номер — вид в m.grow. */
const SORT = [null, { n: 2, h: 1.34, w: 0.72 }, { n: 1, h: 0.34, w: 0.8 }, { n: 1, h: 0.85, w: 0.8 }];
export const EACH = 7, LEAFS = SORT.length - 1;   // чисел на пучок: место (3), случайное, высота, ширина, вид

/** Пучки по квадратам карты; внутри квадрата они перемешаны, высокие — первыми: вдали рисуем только часть. */
export function plant(m) {
  const S = CHUNK, cw = Math.ceil(m.w / S), L = Array.from({ length: cw * Math.ceil(m.h / S) }, () => []), rng = makeRng(m.w * 31 + m.h);
  for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) { const c = j * m.w + i, q = SORT[m.grow[c]]; if (q) for (let k = 0; k < q.n; k++) L[Math.floor(j / S) * cw + Math.floor(i / S)].push([(i + rng()) * CELL, m.y[c], (j + rng()) * CELL, rng(), q.h * (0.8 + rng() * 0.36), q.w * (0.85 + rng() * 0.3), m.grow[c] - 1]); }
  const n = L.reduce((a, l) => a + l.length, 0), data = new Float32Array(n * EACH), chunks = []; let o = 0; L.forEach((l, k) => { if (!l.length) return; rng.mix(l); l.sort((a, b) => (a[6] === 1) - (b[6] === 1)); chunks.push({ x0: (k % cw) * S * CELL, z0: Math.floor(k / cw) * S * CELL, from: o, n: l.length }); for (const p of l) data.set(p, EACH * o++); }); return { data, chunks };
}
/** Пучок: две скрещённые картинки в три ряда по высоте, чтобы гнулся. [поперёк −1…1, вверх 0…1, которая из двух]. */
export function tuft() { const V = [], I = []; for (const q of [0, 1]) for (let r = 0; r < 4; r++) { const n = V.length / 3; V.push(-1, r / 3, q, 1, r / 3, q); if (r) I.push(n - 2, n - 1, n + 1, n - 2, n + 1, n); } return { V: new Float32Array(V), I: new Uint16Array(I) }; }

const blade = (g, x, y, h, lean, w, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x + lean * 0.3 - w * 0.6, y - h * 0.6, x + lean, y - h); g.quadraticCurveTo(x + lean * 0.3 + w * 0.6, y - h * 0.6, x + w, y); g.fill(); };
/** Рисунок пучка на прозрачном квадрате: низ — у земли. */
export function leaf(kind, size) {
  const c = sheet(size, size), g = c.getContext('2d', { willReadFrequently: true }), r = makeRng(kind * 97 + 11); g.scale(size / 512, size / 512);
  if (kind === 0) for (let k = 0; k < 30; k++) {
    const x = 60 + r() * 392, h = 300 + r() * 130, a = (r() - 0.5) * 90, tone = ['#b0924a', '#c4a55a', '#9c7f3c', '#d3b76c', '#87702f'][Math.floor(r() * 5)], top = [x + a, 512 - h]; blade(g, x, 512, h, a, 3.2, tone); if (r() < 0.5) blade(g, x, 512 - h * 0.3 * r(), h * 0.5, a + (r() - 0.5) * 120, 4, '#8f8040');
    g.save(); g.translate(...top); g.rotate(a / 260 + (r() - 0.5) * 0.3); for (let q = 0; q < 8; q++) for (const s of [-1, 1]) { g.fillStyle = q % 2 ? '#d9bc70' : '#bd9a4c'; g.beginPath(); g.ellipse(s * 5.4, -q * 9.4, 4.4, 8.4, s * 0.5, 0, 7); g.fill(); g.strokeStyle = 'rgba(232,212,150,0.9)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(s * 7, -q * 9.4 - 6); g.lineTo(s * 17, -q * 9.4 - 34); g.stroke(); } g.restore();
  } else if (kind === 1) for (let k = 0; k < 74; k++) blade(g, 20 + r() * 472, 512, 200 + r() * 290, (r() - 0.5) * 190, 4 + r() * 3.4, ['#5f7a3a', '#6f8a44', '#4c6430', '#86994f', '#3f5528', '#97994f'][Math.floor(r() * 6)]);
  else for (let k = 0; k < 22; k++) { const x = 80 + r() * 350, h = 260 + r() * 220, a = (r() - 0.5) * 150; blade(g, x, 512, h, a, 3.4, ['#7a7347', '#6a6a3c', '#8d8152', '#5a5c36'][k % 4]); for (let q = 0; q < 5; q++) { const t = 0.35 + q * 0.13; blade(g, x + a * t * t, 512 - h * t, 40 + r() * 30, (q % 2 ? 1 : -1) * (30 + r() * 30), 4, '#73703f'); } if (k % 3 === 0) { g.fillStyle = ['#b9aa7a', '#d8cfae', '#9a8fae'][k % 9 / 3]; for (let q = 0; q < 26; q++) { const t = r() * 6.28, d = r() * 22; g.beginPath(); g.arc(x + a + Math.cos(t) * d, 512 - h + Math.sin(t) * d * 0.6, 3.6, 0, 7); g.fill(); } } }
  // цвет под прозрачными точками берём у соседей: иначе по краям травинок была бы тёмная кайма
  const D = g.getImageData(0, 0, size, size), d = D.data; let R = 0, G = 0, B = 0, n = 0; for (let p = 0; p < d.length; p += 4) if (d[p + 3] > 200) { R += d[p]; G += d[p + 1]; B += d[p + 2]; n++; } R /= n; G /= n; B /= n; for (let p = 0; p < d.length; p += 4) if (d[p + 3] < 8) { d[p] = R; d[p + 1] = G; d[p + 2] = B; } return new Uint8Array(d.buffer);
}
