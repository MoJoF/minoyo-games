// Мебель и узоры, общие для всех мест. Узор — это (u, v) => светлота; линия — line(светлота).
import { line } from './iso.js';
import { glyphOf, riseOf } from './font.js';

const mod = (a, n) => ((a % n) + n) % n;
/** Доски вдоль u: ширина w, стыки через len. */
export const boards = (tone, w = 8, len = 46) => (u, v) => { const row = Math.floor(v / w); return mod(v, w) < 1 || (len && mod(u + row * 19, len) < 1) ? line(tone) : tone; };
/** Доски вдоль v. */
export const boardsV = (tone, w = 8, len = 46) => { const f = boards(tone, w, len); return (u, v) => f(v, u); };
/** Плитка. */
export const tiles = (tone, a = 10, b = a) => (u, v) => (mod(u, a) < 1 || mod(v, b) < 1 ? line(tone) : tone);
/** Кирпич: u вдоль стены, v вверх. */
export const bricks = (tone, a = 14, b = 6) => (u, v) => { const row = Math.floor(v / b); return mod(v, b) < 1 || mod(u + (row & 1 ? a / 2 : 0), a) < 1 ? line(tone) : tone; };
/** Рамка в n точек внутри прямоугольника w на h, внутри — inside. */
export const frame = (w, h, n, edge, inside) => (u, v) => (u < n || v < n || u >= w - n || v >= h - n ? edge : typeof inside === 'function' ? inside(u - n, v - n) : inside);
/** Рисунок на грани строками, как в art: верхняя строка — верх грани. Пробел — фон back. */
export const print = (rows, h, back, left = 0, down = 0, flip = false) => { const w = Math.max(...rows.map((r) => r.length)); return (u, v) => { const x = Math.floor(u) - left, c = rows[Math.floor(h - v) - down]?.[flip ? w - 1 - x : x]; return c === '#' ? 0 : c === '.' ? 1 : c === '-' ? line(typeof back === 'function' ? back(u, v) : back) : typeof back === 'function' ? back(u, v) : back; }; };
/** Светится само: видно белым и в темноте. */
export const GLOW = 14;
/** Слово на вывеске — тем же шрифтом, что и весь текст, вдвое крупнее; c — какой точкой писать. */
export function letters(word, c) { const rows = [], tall = [...word].some((l) => glyphOf(l)?.length === 9 && riseOf(l)) ? 9 : 7; for (let y = 0; y < tall; y++) { const r = [...word].map((l) => (glyphOf(l) || [])[y] || '').map((s, i) => [...s.padEnd(word[i] === ' ' ? 2 : 5, ' ')].map((p) => (p === '#' ? c + c : '  ')).join('')).join('  '); rows.push(r, r); } return rows; }
/** Светлое на рисунке горит само. */
export const shine = (f, on) => (on ? (u, v) => { const t = f(u, v); return t === 1 ? GLOW : t; } : f);

/** Циферблат: стрелки на час h и минуту m. */
export function face(size, h, m) {
  const c = size / 2, R = c - 1.2, hand = (a, len, thick) => { const x = Math.sin(a) * len, y = Math.cos(a) * len; return (u, v) => { const t = Math.max(0, Math.min(1, (u * x + v * y) / (len * len))); return Math.hypot(u - x * t, v - y * t) < thick; }; };
  const hour = hand(((h % 12) + m / 60) / 12 * Math.PI * 2, R * 0.55, 0.95), min = hand(m / 60 * Math.PI * 2, R * 0.86, 0.72);
  return (a, b) => { const u = a - c, v = b - c, d = Math.hypot(u, v); return d > c ? 0.3 : d > R ? 0 : hour(u, v) || min(u, v) ? 0 : 1; };
}

/** Стол или стул без спинки: крышка на четырёх ножках. */
export function table(k, [x, y, z], [w, d, h], o = {}) {
  const leg = o.leg || 3, top = o.top ?? 0.95, n = o.thick || 3, s = { tone: o.tone ?? 0.5 };
  for (const [a, b] of [[x + 1, y + 1], [x + w - leg - 1, y + 1], [x + 1, y + d - leg - 1], [x + w - leg - 1, y + d - leg - 1]]) k.box([a, b, z], [leg, leg, h - n], s);
  k.box([x, y, z + h - n], [w, d, n], { tone: o.tone ?? 0.6, top });
}
/** Стул спинкой к зрителю, сидят на нём лицом к правой стене: стол ставить туда же. */
export function chair(k, [x, y, z], [w, d, h], o = {}) {
  const n = o.back || 10; table(k, [x, y, z], [w, d, h], { leg: 2, thick: 2, tone: 0.5 }); const slat = (u, v) => (v > 2 && v < n - 3 && u > 1 && u < w - 2 && Math.floor(u) % 3 === 0 ? line(0.9) : 0.9);
  k.box([x, y + d - 2, z + h], [w, 2, n], { tone: 0.5, left: slat, top: 0.95, ghost: true });
}
/** Ряд книг вдоль x (или вдоль y, если along = 'y'); числа — высоты, минус — тёмная обложка, ноль — пустое место. */
export function books(k, [x, y, z], list, o = {}) {
  let at = 0; const deep = o.deep || 7;
  for (const b of list) { const t = Math.abs(b), w = o.thick || 3; if (t) { const s = { tone: b < 0 ? 0.12 : 0.95, ghost: true }; if (o.along === 'y') k.box([x, y + at, z], [deep, w, t], s); else k.box([x + at, y, z], [w, deep, t], s); } at += w; }
}
/** Стена вдоль оси с проёмами: holes — [от, до, снизу, сверху]. axis 'y' — левая стена (стоит вдоль y), 'x' — правая. */
export function wall(k, axis, [x, y, z], len, h, holes, o) {
  const n = o.thick || 4, name = o.join || 'wall' + axis, put = (a, b, lo, hi) => { if (b <= a || hi <= lo) return; const paint = typeof o.paint === 'function' ? (u, v) => o.paint(u + a, v + lo) : o.paint ?? 0.95, s = { ...o, join: name, top: o.cap ?? 0.95, tone: o.edge ?? 0.95 }; if (axis === 'y') k.box([x - n, y + a, z + lo], [n, b - a, hi - lo], { ...s, right: paint }); else k.box([x + a, y - n, z + lo], [b - a, n, hi - lo], { ...s, left: paint }); };
  let from = 0; for (const [a, b, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) { put(from, a, 0, h); put(a, b, 0, lo); put(a, b, hi, h); from = b; } put(from, len, 0, h);
}
