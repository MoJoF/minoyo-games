// Окна поверх места: реплики, подпись предмета, кнопки для пальцев, меню, кодовый замок. Цвета берутся у мира, в котором сейчас Юна.
import { LINE, width, wrap } from './font.js';
import { face } from './kit.js';

const HAND = ['   ##      ', '  #..#     ', '  #..#     ', '  #..###   ', '  #..#..## ', ' ##..#..#.#', '#.#.......#', '#.........#', ' #........#', '  #......# ', '   ######  '], CUPS = ['   #####   ', '  #     #  ', ' #       # ', ' #       # ', '###     ###', '#.#     #.#', '#.#     #.#', '###     ###'], BARS = ['#########', '', '', '#########', '', '', '#########'], GROW = ['###   ###', '#       #', '', '', '', '#       #', '###   ###'], SHRINK = ['  #   #  ', '###   ###', '', '', '', '###   ###', '  #   #  '], WAVE = ['   #  ', ' #  # ', '  # # ', '  # # ', ' #  # ', '   #  '];
export function createUi(s) {
  const u = { hits: [] }, ink = () => (s.day ? 0 : 1), paper = () => (s.day ? 1 : 0);
  const icon = (rows, cx, cy, v) => { const w = Math.max(...rows.map((r) => r.length)), x = Math.round(cx - w / 2), y = Math.round(cy - rows.length / 2); rows.forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') s.set(x + i, y + j, v); })); };
  /** Кнопка: запоминаем, где она, чтобы попасть по ней пальцем или мышью. */
  const hit = (x, y, w, h, act) => u.hits.push({ x, y, w, h, act });
  u.tap = (x, y) => { for (let i = u.hits.length - 1; i >= 0; i--) { const b = u.hits[i]; if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) { b.act(); return true; } } return false; };
  const round = (cx, cy, r, line, fill) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j); if (d <= r + 0.3) s.set(cx + i, cy + j, d > r - 1 ? line : fill); } };

  /** Кнопки для пальцев, значок меню и рядом полный экран: full — { on, act }, null — браузер так не умеет. */
  u.buttons = ({ touch, use, phones, on, act, full }) => {
    const { t, r, b } = s.safe, mx = s.W - r - 14, my = t + 13; s.box(mx - 8, my - 7, 17, 15, ink(), paper()); icon(BARS, mx, my, ink()); hit(mx - 10, my - 14, 28, 32, () => act('menu'));
    if (full) { const x = mx - 20; s.box(x - 8, my - 7, 17, 15, ink(), paper()); icon(full.on ? SHRINK : GROW, x, my, ink()); hit(x - 14, my - 14, 24, 32, full.act); }
    if (!touch) return;
    const y = s.H - b - 22, x = s.W - r - 22; round(x, y, 15, ink(), use ? ink() : paper()); icon(HAND, x, y, use ? paper() : ink()); hit(x - 18, y - 18, 40, 40, () => act('use')); if (phones) { round(x - 38, y, 15, ink(), on ? ink() : paper()); icon(CUPS, x - 38, y, on ? paper() : ink()); hit(x - 56, y - 18, 36, 40, () => act('phones')); }
  };
  /** Сколько места снизу занимают кнопки для пальцев. */
  u.foot = (touch) => s.safe.b + (touch && s.W < 330 ? 44 : 6);

  /** Реплика: who — подпись, n — сколько букв уже показано, voice — голос из наушников. */
  u.talk = ({ who, text, n, voice, full, touch }, next) => {
    const w = Math.min(s.W - s.safe.l - s.safe.r - 12, touch && s.W >= 330 ? s.W - 180 : 256), rows = wrap(text, w - 18), h = Math.max(2, rows.length) * LINE + 13, x = Math.round((s.W - w) / 2), y = s.H - u.foot(touch) - h, tab = width(who) + (voice ? 20 : 10); s.box(x, y, w, h, ink(), paper());
    if (voice) for (let i = x + 3; i < x + w - 3; i += 4) { s.set(i, y, paper()); s.set(i, y + h - 1, paper()); }
    s.box(x + 6, y - 7, tab, 13, ink(), ink()); s.text(who, x + 11, y - 4, paper()); if (voice) icon(WAVE, x + tab - 1, y - 1, paper()); let at = 0; rows.forEach((r, i) => { s.text(r.slice(0, Math.max(0, n - at)), x + 9, y + 9 + i * LINE, ink()); at += r.length; if (/\s/.test(text[at])) at++; });
    if (full && (performance.now() % 900) < 600) s.text('▶', x + w - 10, y + h - 11, ink()); hit(x, y - 8, w, h + 8, next); return h + 14;
  };
  /** Ответ на вопрос: кнопки рядком над репликой. h — сколько места снизу она занимает, at — выбранная. */
  u.choice = (list, at, h, touch, pick) => {
    const wide = Math.max(...list.map((t) => width(t))) + 18, tall = touch ? 22 : 17, row = wide * list.length + 6 * (list.length - 1) <= s.W - s.safe.l - s.safe.r - 12, w = row ? wide * list.length + 6 * (list.length - 1) : wide, y0 = s.H - u.foot(touch) - h - (row ? tall : (tall + 4) * list.length - 4) - 4;
    list.forEach((t, i) => { const x = Math.round((s.W - w) / 2) + (row ? i * (wide + 6) : 0), y = y0 + (row ? 0 : i * (tall + 4)), me = i === at; s.box(x - 1, y - 1, wide + 2, tall + 2, paper(), paper()); s.box(x, y, wide, tall, ink(), me ? ink() : paper()); s.text(t, x + ((wide - width(t)) >> 1), y + ((tall - 7) >> 1), me ? paper() : ink()); hit(x - 2, y - 2, wide + 4, tall + 4, () => pick(i)); });
  };
  /** Подпись у предмета: кнопка и что она сделает. */
  u.prompt = (key, text, X, Y, act, low) => {
    const k = key ? width(key) + 6 : 0, w = k + width(text) + (key ? 11 : 10), h = 15, x = Math.max(s.safe.l + 3, Math.min(s.W - s.safe.r - w - 3, Math.round(X - w / 2))), y = Math.max(s.safe.t + 24, Math.min(low - h, Math.round(Y - h - 4 + Math.sin(performance.now() / 260)))); s.box(x, y, w, h, ink(), paper());
    if (key) { s.rect(x + 3, y + 3, k, 9, ink()); s.text(key, x + 6, y + 4, paper()); } s.text(text, x + (key ? k + 7 : 5), y + 4, ink()); const c = Math.max(x + 5, Math.min(x + w - 6, Math.round(X))); for (let i = 0; i < 4; i++) for (let j = -3 + i; j <= 3 - i; j++) s.set(c + j, y + h - 1 + i, Math.abs(j) === 3 - i ? ink() : paper()); hit(x - 4, y - 6, w + 8, h + 14, act);
  };
  /** Слева вверху: часы, рядом с ними первые секунды название места, под ними — песня и батарейка наушников: power — сколько в ней осталось, 1 — полная. Буквы обведены фоном, чтобы не терялись на рисунке. */
  u.clock = (time, name, song, power) => { const x = s.left, y = s.safe.t + 9, w = width(time), put = (t, X, Y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) s.text(t, X + i, Y + j, paper()); s.text(t, X, Y, ink()); }; put(time, x, y); if (name) put(name, x + w + 8, y); if (song) put(song, x, y + 13); let wide = song ? width(song) : 0;
    if (power !== undefined) { const X = x + (wide ? wide + 7 : 0), Y = y + 13; s.box(X - 1, Y - 1, 14, 9, paper(), paper()); s.box(X, Y, 11, 7, ink(), paper()); s.rect(X + 11, Y + 2, 1, 3, ink()); if (power > 0.2 || performance.now() % 900 < 550) s.rect(X + 2, Y + 2, power > 0 ? Math.max(1, Math.round(power * 7)) : 0, 3, ink()); wide = X + 12 - x; } u.left = x + Math.max(w + (name ? 8 + width(name) : 0), wide); };
  u.left = 0;   // докуда вправо тянутся часы и песня
  u.hint = (text) => { const rows = wrap(text, Math.min(230, s.W - 90)), w = Math.max(...rows.map((r) => width(r))) + 12, x = Math.round((s.W - w) / 2), y = s.safe.t + (s.W < 330 || x < u.left + 6 ? 34 : 6); s.box(x, y, w, rows.length * LINE + 7, ink(), ink()); rows.forEach((r, i) => s.text(r, x + 6, y + 5 + i * LINE, paper())); };
  u.stick = (st) => { const [x, y] = s.at(st.x, st.y).map(Math.round), [cx, cy] = s.at(st.cx, st.cy), l = Math.hypot(cx - x, cy - y), k = Math.min(1, 12 / (l || 1)); for (let i = 0; i < 40; i += 2) { const a = i / 40 * Math.PI * 2; s.set(Math.round(x + Math.cos(a) * 16), Math.round(y + Math.sin(a) * 16), ink()); } round(Math.round(x + (cx - x) * k), Math.round(y + (cy - y) * k), 6, ink(), paper()); };

  /** Список: items — { text, value, act }, at — выбранная строка. two — в строке две кнопки, название и value; side — какая выбрана. play — песня: перед названием значок, part — сколько уже прозвучало, −1 — молчит. */
  u.list = (title, items, at, touch, pick, extra, side = 0) => {
    const row = Math.min(touch ? 22 : 15, Math.floor((s.H - s.safe.t - s.safe.b - 42) / items.length)), wide = Math.max(width(title) * 2, ...items.map((i) => width(i.text) + (i.play !== undefined ? 9 : 0) + (i.value ? width(i.value) + 24 : 0))), w = Math.min(s.W - 12, Math.max(150, wide + 26)), h = items.length * row + 34, x = Math.round((s.W - w) / 2), y = Math.max(s.safe.t + 4, Math.round((s.H - h) / 2)); s.box(x, y, w, h, ink(), paper()); s.box(x + 2, y + 2, w - 4, h - 4, ink(), paper()); s.text(title, x + 11, y + 9, ink(), 2);
    items.forEach((it, i) => { const Y = y + 28 + i * row, me = i === at, ty = Y + ((row - 7) >> 1), right = x + w - 12 - (it.value ? width(it.value) : 0), cut = right - 7, L = me && !(it.two && side) ? paper() : ink(), R = me && (!it.two || side) ? paper() : ink();
      if (me && !it.two) s.rect(x + 5, Y, w - 10, row, ink()); else if (me) s.rect(side ? cut : x + 5, Y, side ? x + w - 5 - cut : cut - x - 5, row, ink()); let X = x + 11; if (it.play !== undefined) { if (it.play < 0) s.text('▶', X, ty, L); else { s.rect(X, ty + 1, 5, 5, L); s.rect(x + 7, Y + row - 2, Math.round((cut - x - 9) * it.play), 1, L); } X += 9; }
      s.text(it.text, X, ty, L); if (it.value) s.text(it.value, right, ty, R); if (it.two) { hit(x + 3, Y, cut - x - 3, row, () => pick(i, 0)); hit(cut, Y, x + w - 3 - cut, row, () => pick(i, 1)); } else hit(x + 3, Y, w - 6, row, () => pick(i)); }); extra?.(x, y, w, h);
  };
  /** Страничка с несколькими строками и одной кнопкой под ними. */
  u.page = (title, rows, back, touch, close) => {
    const row = touch ? 22 : 15, w = Math.min(s.W - 12, Math.max(150, ...rows.map((r) => width(r) + 30))), h = 46 + rows.length * LINE + row, x = Math.round((s.W - w) / 2), y = Math.max(s.safe.t + 4, Math.round((s.H - h) / 2)), Y = y + h - 6 - row; s.box(x, y, w, h, ink(), paper()); s.box(x + 2, y + 2, w - 4, h - 4, ink(), paper());
    s.text(title, x + 11, y + 9, ink(), 2); rows.forEach((r, i) => s.text(r, x + 11, y + 32 + i * LINE, ink())); s.rect(x + 5, Y, w - 10, row, ink()); s.text(back, x + 11, Y + ((row - 7) >> 1), paper()); hit(x + 3, Y, w - 6, row, close);
  };
  /** Пояснение к списку: под ним, а если не влезает — над ним. */
  u.note = (text, y, h) => { const rows = wrap(text, Math.min(270, s.W - 26)), w = Math.max(...rows.map((r) => width(r))) + 12, H = rows.length * LINE + 5, x = Math.round((s.W - w) / 2), Y = y + h + 5 + H <= s.H - s.safe.b ? y + h + 5 : y - H - 5; if (Y < s.safe.t) return; s.box(x, Y, w, H, ink(), ink()); rows.forEach((r, i) => s.text(r, x + 6, Y + 4 + i * LINE, paper())); };
  /** Кодовый замок. */
  u.pad = (title, code, at, bad, press, close) => {
    const w = 92, h = 126, x = Math.round((s.W - w) / 2), y = Math.max(s.safe.t + 4, Math.round((s.H - h) / 2)); hit(0, 0, s.W, s.H, close); s.box(x, y, w, h, ink(), paper()); s.box(x + 2, y + 2, w - 4, h - 4, ink(), paper()); hit(x, y, w, h, () => {}); s.text(title, x + ((w - width(title)) >> 1), y + 8, ink());
    s.box(x + 20, y + 20, w - 40, 17, ink(), ink()); for (let i = 0; i < 3; i++) s.text(code[i] ?? '–', x + 31 + i * 12, y + 25, bad && performance.now() % 240 < 120 ? ink() : paper());
    u.keys.forEach((k, i) => { if (!k) return; const X = x + 13 + (i % 3) * 23, Y = y + 42 + Math.floor(i / 3) * 19, me = i === at; s.box(X, Y, 20, 17, ink(), me ? ink() : paper()); s.text(k, X + ((21 - width(k)) >> 1), Y + 5, me ? paper() : ink()); hit(X - 1, Y - 1, 23, 19, () => press(i)); });
  };
  /** Часы, которым подводят стрелки: m — минуты от двенадцати, turn(±1) — крутить, ok — готово. */
  u.dial = (T, m, turn, ok, close) => {
    const R = 81, w = 128, h = 140, x = Math.round((s.W - w) / 2), y = Math.max(s.safe.t + 4, Math.round((s.H - h) / 2)), X = x + ((w - R) >> 1), Y = y + 21, dial = face(R, Math.floor(m / 60), m % 60), mid = R / 2; hit(0, 0, s.W, s.H, close); s.box(x, y, w, h, ink(), paper()); s.box(x + 2, y + 2, w - 4, h - 4, ink(), paper()); hit(x, y, w, h, () => {}); s.text(T.dial, x + ((w - width(T.dial)) >> 1), y + 8, ink());
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const u = i + 0.5, v = R - j - 0.5; if (Math.hypot(u - mid, v - mid) <= mid) s.set(X + i, Y + j, dial(u, v) ? paper() : ink()); }
    for (let n = 1; n <= 12; n++) { const a = n / 12 * Math.PI * 2, r = mid - 8, t = String(n); if (n % 3) { const p = mid - 4; s.rect(Math.round(X + mid + Math.sin(a) * p - 1), Math.round(Y + mid - Math.cos(a) * p - 1), 2, 2, ink()); } else s.text(t, Math.round(X + mid + Math.sin(a) * r - width(t) / 2), Math.round(Y + mid - Math.cos(a) * r - 3.5), ink()); }
    const by = y + h - 30, one = (bx, bw, t, act, dark) => { s.box(bx, by, bw, 19, ink(), dark ? ink() : paper()); s.text(t, bx + Math.round((bw - width(t)) / 2), by + 6, dark ? paper() : ink()); hit(bx - 2, by - 4, bw + 4, 30, act); }; one(x + 10, 24, '◀', () => turn(-1)); one(x + w - 34, 24, '▶', () => turn(1)); one(x + 38, w - 76, T.dialDone, ok, true);
  };
  u.keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '←', '0', '×'];
  return u;
}
