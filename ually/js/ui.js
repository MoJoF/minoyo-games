// Окна поверх места: реплики, подпись предмета, кнопки для пальцев, меню, кодовый замок. Цвета берутся у мира, в котором сейчас Юна.
import { LINE, width, wrap } from './font.js';

const HAND = ['   ##      ', '  #..#     ', '  #..#     ', '  #..###   ', '  #..#..## ', ' ##..#..#.#', '#.#.......#', '#.........#', ' #........#', '  #......# ', '   ######  '], CUPS = ['   #####   ', '  #     #  ', ' #       # ', ' #       # ', '###     ###', '#.#     #.#', '#.#     #.#', '###     ###'], BARS = ['#########', '', '', '#########', '', '', '#########'], WAVE = ['   #  ', ' #  # ', '  # # ', '  # # ', ' #  # ', '   #  '];
export function createUi(s) {
  const u = { hits: [] }, ink = () => (s.day ? 0 : 1), paper = () => (s.day ? 1 : 0);
  const icon = (rows, cx, cy, v) => { const w = Math.max(...rows.map((r) => r.length)), x = Math.round(cx - w / 2), y = Math.round(cy - rows.length / 2); rows.forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') s.set(x + i, y + j, v); })); };
  /** Кнопка: запоминаем, где она, чтобы попасть по ней пальцем или мышью. */
  const hit = (x, y, w, h, act) => u.hits.push({ x, y, w, h, act });
  u.tap = (x, y) => { for (let i = u.hits.length - 1; i >= 0; i--) { const b = u.hits[i]; if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) { b.act(); return true; } } return false; };
  const round = (cx, cy, r, line, fill) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j); if (d <= r + 0.3) s.set(cx + i, cy + j, d > r - 1 ? line : fill); } };

  /** Кнопки для пальцев и значок меню. */
  u.buttons = ({ touch, use, phones, on, act }) => {
    const { t, r, b } = s.safe, mx = s.W - r - 14, my = t + 13; s.box(mx - 8, my - 7, 17, 15, ink(), paper()); icon(BARS, mx, my, ink()); hit(mx - 16, my - 14, 34, 32, () => act('menu')); if (!touch) return;
    const y = s.H - b - 22, x = s.W - r - 22; round(x, y, 15, ink(), use ? ink() : paper()); icon(HAND, x, y, use ? paper() : ink()); hit(x - 18, y - 18, 40, 40, () => act('use')); if (phones) { round(x - 38, y, 15, ink(), on ? ink() : paper()); icon(CUPS, x - 38, y, on ? paper() : ink()); hit(x - 56, y - 18, 36, 40, () => act('phones')); }
  };
  /** Сколько места снизу занимают кнопки для пальцев. */
  u.foot = (touch) => s.safe.b + (touch && s.W < 330 ? 44 : 6);

  /** Реплика: who — подпись, n — сколько букв уже показано, voice — голос из наушников. */
  u.talk = ({ who, text, n, voice, full, touch }, next) => {
    const w = Math.min(s.W - s.safe.l - s.safe.r - 12, touch && s.W >= 330 ? s.W - 180 : 256), rows = wrap(text, w - 18), h = Math.max(2, rows.length) * LINE + 13, x = Math.round((s.W - w) / 2), y = s.H - u.foot(touch) - h, tab = width(who) + (voice ? 20 : 10); s.box(x, y, w, h, ink(), paper());
    if (voice) for (let i = x + 3; i < x + w - 3; i += 4) { s.set(i, y, paper()); s.set(i, y + h - 1, paper()); }
    s.box(x + 6, y - 7, tab, 13, ink(), ink()); s.text(who, x + 11, y - 4, paper()); if (voice) icon(WAVE, x + tab - 1, y - 1, paper()); let left = n; rows.forEach((r, i) => { s.text(r.slice(0, Math.max(0, left)), x + 9, y + 9 + i * LINE, ink()); left -= r.length + 1; });
    if (full && (performance.now() % 900) < 600) s.text('▶', x + w - 10, y + h - 11, ink()); hit(x, y - 8, w, h + 8, next); return h + 14;
  };
  /** Подпись у предмета: кнопка и что она сделает. */
  u.prompt = (key, text, X, Y, act, low) => {
    const k = key ? width(key) + 6 : 0, w = k + width(text) + (key ? 11 : 10), h = 15, x = Math.max(s.safe.l + 3, Math.min(s.W - s.safe.r - w - 3, Math.round(X - w / 2))), y = Math.max(s.safe.t + 24, Math.min(low - h, Math.round(Y - h - 4 + Math.sin(performance.now() / 260)))); s.box(x, y, w, h, ink(), paper());
    if (key) { s.rect(x + 3, y + 3, k, 9, ink()); s.text(key, x + 6, y + 4, paper()); } s.text(text, x + (key ? k + 7 : 5), y + 4, ink()); const c = Math.max(x + 5, Math.min(x + w - 6, Math.round(X))); for (let i = 0; i < 4; i++) for (let j = -3 + i; j <= 3 - i; j++) s.set(c + j, y + h - 1 + i, Math.abs(j) === 3 - i ? ink() : paper()); hit(x - 4, y - 6, w + 8, h + 14, act);
  };
  /** Часы слева вверху, название места — первые секунды. */
  u.clock = (time, ...rows) => { const x = s.safe.l + 8, y = s.safe.t + 9; s.text(time, x, y, ink()); rows.filter(Boolean).forEach((r, i) => s.text(r, x, y + 13 + i * 13, ink())); };
  u.hint = (text) => { const rows = wrap(text, Math.min(230, s.W - 90)), w = Math.max(...rows.map((r) => width(r))) + 12, x = Math.round((s.W - w) / 2), y = s.safe.t + (s.W < 330 ? 34 : 6); s.box(x, y, w, rows.length * LINE + 7, ink(), ink()); rows.forEach((r, i) => s.text(r, x + 6, y + 5 + i * LINE, paper())); };
  u.stick = (st) => { const [x, y] = s.at(st.x, st.y).map(Math.round), [cx, cy] = s.at(st.cx, st.cy), l = Math.hypot(cx - x, cy - y), k = Math.min(1, 12 / (l || 1)); for (let i = 0; i < 40; i += 2) { const a = i / 40 * Math.PI * 2; s.set(Math.round(x + Math.cos(a) * 16), Math.round(y + Math.sin(a) * 16), ink()); } round(Math.round(x + (cx - x) * k), Math.round(y + (cy - y) * k), 6, ink(), paper()); };

  /** Список: items — { text, value, act }, at — выбранная строка. */
  u.list = (title, items, at, touch, pick, extra) => {
    const row = Math.min(touch ? 22 : 15, Math.floor((s.H - s.safe.t - s.safe.b - 42) / items.length)), wide = Math.max(width(title) * 2, ...items.map((i) => width(i.text) + (i.value ? width(i.value) + 24 : 0))), w = Math.min(s.W - 12, Math.max(150, wide + 26)), h = items.length * row + 34, x = Math.round((s.W - w) / 2), y = Math.max(s.safe.t + 4, Math.round((s.H - h) / 2)); s.box(x, y, w, h, ink(), paper()); s.box(x + 2, y + 2, w - 4, h - 4, ink(), paper()); s.text(title, x + 11, y + 9, ink(), 2);
    items.forEach((it, i) => { const Y = y + 28 + i * row, me = i === at, v = me ? paper() : ink(); if (me) s.rect(x + 5, Y, w - 10, row, ink()); const ty = Y + ((row - 7) >> 1); s.text(it.text, x + 11, ty, v); if (it.value) s.text(it.value, x + w - 12 - width(it.value), ty, v); hit(x + 3, Y, w - 6, row, () => pick(i)); }); extra?.(x, y, w, h);
  };
  /** Пояснение к списку: под ним, а если не влезает — над ним. */
  u.note = (text, y, h) => { const rows = wrap(text, Math.min(270, s.W - 26)), w = Math.max(...rows.map((r) => width(r))) + 12, H = rows.length * LINE + 5, x = Math.round((s.W - w) / 2), Y = y + h + 5 + H <= s.H - s.safe.b ? y + h + 5 : y - H - 5; if (Y < s.safe.t) return; s.box(x, Y, w, H, ink(), ink()); rows.forEach((r, i) => s.text(r, x + 6, Y + 4 + i * LINE, paper())); };
  /** Кодовый замок. */
  u.pad = (title, code, at, bad, press, close) => {
    const w = 92, h = 126, x = Math.round((s.W - w) / 2), y = Math.max(s.safe.t + 4, Math.round((s.H - h) / 2)); hit(0, 0, s.W, s.H, close); s.box(x, y, w, h, ink(), paper()); s.box(x + 2, y + 2, w - 4, h - 4, ink(), paper()); hit(x, y, w, h, () => {}); s.text(title, x + ((w - width(title)) >> 1), y + 8, ink());
    s.box(x + 20, y + 20, w - 40, 17, ink(), ink()); for (let i = 0; i < 3; i++) s.text(code[i] ?? '–', x + 31 + i * 12, y + 25, bad && performance.now() % 240 < 120 ? ink() : paper());
    u.keys.forEach((k, i) => { if (!k) return; const X = x + 13 + (i % 3) * 23, Y = y + 42 + Math.floor(i / 3) * 19, me = i === at; s.box(X, Y, 20, 17, ink(), me ? ink() : paper()); s.text(k, X + ((21 - width(k)) >> 1), Y + 5, me ? paper() : ink()); hit(X - 1, Y - 1, 23, 19, () => press(i)); });
  };
  u.keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '←', '0', '×'];
  return u;
}
