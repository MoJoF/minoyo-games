// Всё плоское поверх сцены: текст, окна, облачка, меню, кнопки для пальцев. Рисует в те же точки, что и сцена.
import { LINE, wrap, width, write } from './font.js';
import { rgb } from './draw.js';

export const INK = rgb('#2a2433'), PAPER = rgb('#e9e0cb'), DIM = rgb('#9a8f86'), GOLD = rgb('#d3a552'), RUST = rgb('#b35f4b'), MINT = rgb('#7fae9a'), NIGHT = rgb('#2c2a3a');

export function rect(V, x, y, w, h, c) { x = Math.round(x); y = Math.round(y); for (let j = Math.max(0, y); j < Math.min(V.h, y + h); j++) V.col.fill(c, j * V.w + Math.max(0, Math.min(V.w, x)), j * V.w + Math.max(0, Math.min(V.w, x + w))); }
export function text(V, s, x, y, c, k = 1) { write(s, Math.round(x), Math.round(y), (i, j) => { if (i >= 0 && j >= 0 && i < V.w && j < V.h) V.col[j * V.w + i] = c; }, k); }
export const middle = (V, s, y, c, k = 1, x = V.w / 2) => text(V, s, x - (width(s) * k) / 2, y, c, k);
/** Текст с тёмной обводкой: читается на любом фоне. */
export function bright(V, s, x, y, c = PAPER) { for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1]]) text(V, s, x + a, y + b, INK); text(V, s, x, y, c); }
export function panel(V, x, y, w, h, fill = PAPER, edge = INK) { rect(V, x + 1, y, w - 2, h, edge); rect(V, x, y + 1, w, h - 2, edge); rect(V, x + 1, y + 1, w - 2, h - 2, fill); }
/** Затемнить всё: сквозь ровную сетку видно сцену. */
export function dusk(V, c = NIGHT) { for (let j = 0; j < V.h; j++) for (let i = 0; i < V.w; i++) { const k = j * V.w + i, q = V.col[k]; V.col[k] = (0xff000000 | (((q & 0xfefefe) >>> 1) + ((c & 0xfefefe) >>> 1))) >>> 0; } }
export function disc(V, cx, cy, r, c, edge = INK) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = i * i + j * j, x = Math.round(cx) + i, y = Math.round(cy) + j; if (d <= r * r + 1 && x >= 0 && y >= 0 && x < V.w && y < V.h) V.col[y * V.w + x] = d > (r - 1.5) ** 2 ? edge : c; } }

/** Облачко с хвостиком. x, y — куда показывает хвостик. o.who — подпись, o.think — мысли вслух, с неровным краем; o.keep — чего не закрывать сверху. Отдаёт занятое место. */
export function bubble(V, s, x, y, o = {}) {
  const max = Math.min(o.max || 128, V.w - 20), lines = wrap(s, max), w = Math.max(...lines.map(width), o.who ? width(o.who) + 4 : 0) + 11, h = lines.length * LINE + 8, top = (o.keep || 0) + (o.who ? 11 : 2), side = (v) => Math.round(Math.max(3, Math.min(V.w - w - 3, v))); let bx = side(x - w / 2), by = Math.round(Math.max(top, Math.min(V.h - h - 6, y - h - 6)));
  // занято — ищем место выше, потом сбоку; не нашлось — бормотание молчит, а разговор всё равно виден
  const head = o.who ? 10 : 0, free = (X, Y) => Y >= top && (o.taken || []).every((b) => X >= b.x + b.w + 1 || X + w + 1 <= b.x || Y - head >= b.y + b.h || Y + h <= b.y);
  if (!free(bx, by)) { const tries = []; for (const d of [0, -w * 0.4, w * 0.4, -w * 0.8, w * 0.8]) for (let up = 0; up < 5; up++) tries.push([side(x - w / 2 + d), by - up * 12]); const to = tries.find((q) => free(...q)); if (to) [bx, by] = to; else if (o.think) return { x: -9, y: -9, w: 0, h: 0 }; }
  panel(V, bx, by, w, h); if (o.think) for (const [dx, dy] of [[-1, 4], [-1, h - 8], [w - 1, 5], [w - 1, h - 7]]) rect(V, bx + dx, by + dy, 2, 3, INK);
  const tx = Math.round(Math.max(bx + 5, Math.min(bx + w - 8, x))); if (y > by + h - 2) for (let i = 0; i < 4; i++) { rect(V, tx - 1 + (i > 1 ? 1 : 0), by + h - 1 + i, 6 - i - (i > 1 ? 1 : 0), 1, INK); if (i < 3) rect(V, tx + (i > 1 ? 1 : 0), by + h - 1 + i, 4 - i - (i > 1 ? 1 : 0), 1, PAPER); }
  if (o.who) { rect(V, bx + 4, by - 9, width(o.who) + 6, 11, INK); text(V, o.who, bx + 7, by - 7, o.tone || GOLD); } lines.forEach((l, i) => text(V, l, bx + 6, by + 5 + i * LINE, INK)); return { x: bx, y: by - head, w, h: h + 4 + head };
}

/**
 * Меню. items: { text, value, act, side — { text, act } кнопка справа, off — недоступно, note — просто строка }.
 * Возвращает прямоугольники, чтобы попасть пальцем: { x, y, w, h, i, side }.
 */
export function menu(V, M, at, side = 0) {
  const w = Math.min(V.w - 12, M.wide || 196), head = M.title ? wrap(M.title, w - 20) : [], notes = (M.notes || []).flatMap((n) => wrap(n, w - 20)), row = V.h < 200 ? 14 : 17, need = head.length * LINE + notes.length * LINE + (head.length ? 7 : 0) + (notes.length ? 5 : 0) + 12;
  const fit = Math.max(2, Math.floor((V.h - 12 - need) / row)), from = Math.max(0, Math.min(M.items.length - fit, at - (fit >> 1))), shown = M.items.slice(from, from + fit), h = need + shown.length * row, x = Math.round(M.left ? Math.min(14, V.w * 0.04) : (V.w - w) / 2), y0 = Math.round(M.low ? Math.max(6, V.h - h - Math.max(8, V.h * 0.06)) : (V.h - h) / 2), hits = []; let y = y0 + 8;
  panel(V, x, y0, w, h); for (const l of head) { middle(V, l, y, RUST, 1, x + w / 2); y += LINE; } if (head.length) { rect(V, x + 10, y + 1, w - 20, 1, INK); y += 7; } for (const l of notes) { middle(V, l, y, INK, 1, x + w / 2); y += LINE; } if (notes.length) y += 5;
  shown.forEach((it, n) => {
    const i = n + from, on = i === at, sw = it.side ? width(it.side.text) + 10 : 0, full = w - 12, mw = full - (sw ? sw + 3 : 0); if (on && !(side && it.side)) rect(V, x + 6, y - 3, mw, row - 3, INK); if (it.side) { const q = on && side; rect(V, x + 6 + mw + 3, y - 3, sw, row - 3, q ? INK : rgb('#d2c6ad')); text(V, it.side.text, x + 6 + mw + 8, y, q ? PAPER : INK); hits.push({ x: x + 6 + mw + 1, y: y - 4, w: sw + 4, h: row, i, side: 1 }); }
    const c = on && !(side && it.side) ? PAPER : it.off ? DIM : INK; text(V, it.text, x + 12, y, c); if (it.value !== undefined) text(V, it.value, x + 6 + mw - 6 - width(it.value), y, c); hits.push({ x, y: y - 4, w: mw + 8, h: row, i, side: 0 }); y += row;
  });
  if (from > 0) text(V, '↑', x + w - 9, y0 + 5, DIM); if (from + fit < M.items.length) text(V, '↓', x + w - 9, y0 + h - 10, DIM); return hits;
}
/** Клавиши рояля вместо полоски: сколько белых ещё целых. */
export function tuneBar(V, x, y, part) { const n = 12; panel(V, x, y, n * 4 + 3, 11, INK); for (let i = 0; i < n; i++) { const ok = i < Math.round(part * n); rect(V, x + 2 + i * 4, y + 2 + (ok ? 0 : 2), 3, 7 - (ok ? 0 : 2), ok ? PAPER : RUST); if (![2, 6, 9].includes(i) && i < n - 1) rect(V, x + 4 + i * 4, y + 1, 2, 4, INK); } }
