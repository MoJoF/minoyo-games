// Интерфейс символами: полосы, метки над врагами, меню, заголовок.
import { IAI } from './sim.js';
import { clamp } from './math.js';
import { touchLayout } from './input.js';

const INK = [232, 222, 206], DIM = [140, 134, 142], RED = [240, 70, 84], GOLD = [250, 200, 96], BLUE = [130, 205, 255], PINK = [255, 150, 190];
const bar = (v, n) => { const k = Math.round(clamp(v, 0, 1) * n); return '#'.repeat(k) + '.'.repeat(n - k); };

/** Крупная надпись из символов: рисуем слово на холсте и читаем точки. */
const banners = new Map();
function banner(text, wide) {
  const key = text + wide;
  if (banners.has(key)) return banners.get(key);
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), H = 11, font = '900 60px Arial, sans-serif';
  x.font = font; const tw = x.measureText(text).width; c.width = wide; c.height = H;
  x.font = font; x.setTransform(wide / tw, 0, 0, H / 46, 0, 0); x.textBaseline = 'alphabetic'; x.fillText(text, 0, 45);
  const d = x.getImageData(0, 0, wide, H).data, rows = [];
  for (let y = 0; y < H; y++) { let s = ''; for (let i = 0; i < wide; i++) { const a = d[(y * wide + i) * 4 + 3]; s += a > 170 ? '#' : a > 90 ? '+' : a > 40 ? '.' : ' '; } rows.push(s); }
  banners.set(key, rows);
  return rows;
}

export function drawHud(R, g) {
  const { ui, size } = R, W = size.uc, H = size.ur, w = g.world;
  ui.clear(); g.taps = [];
  const ux = size.uw / size.dpr, uy = size.uh / size.dpr;   // размер знака в пикселях страницы
  const T = g.touch ? touchLayout(W * ux, size.h / size.dpr) : null;
  const X0 = 1 + (T ? Math.ceil(T.left / ux) : 0), Y0 = 1 + (T ? Math.ceil(T.top / uy) : 0), narrow = W < 62;
  const mid = (y, s, c = INK, bg = 0) => ui.text((W - s.length) / 2, y, s, c, bg);
  const box = (x, y, bw, bh, bg = 0.75) => {
    for (let i = 0; i < bh; i++) ui.text(x, y + i, i === 0 || i === bh - 1 ? '+' + '-'.repeat(bw - 2) + '+' : '|' + ' '.repeat(bw - 2) + '|', [150, 60, 72], bg);
  };
  const at = (p, dy = 0) => { const s = g.project(p); return s && [s[0] * W, s[1] * H + dy]; };

  if (g.mode === 'title') {
    const bw = Math.min(W - 6, 84), x = (W - bw) / 2, y = H < 34 ? 1 : Math.floor(H * 0.12);
    banner('ONOYO', bw).forEach((s, i) => { ui.text(x + 1, y + i + 1, s, [60, 8, 18]); [...s].forEach((c, k) => { if (c !== ' ') ui.text(x + k, y + i, c, i < 6 ? [255, 96, 106] : [225, 50, 70], 0.75); }); });
    mid(y + 13, '~ Яоми, клинок рассвета ~', PINK, 0.5);
    if (Math.sin(g.time * 4) > -0.5) mid(Math.max(H - 13, y + 15), g.touch ? '>>  коснись экрана — начать  <<' : '>>  ENTER, клик или A — начать  <<', GOLD, 0.6);
    help(mid, Math.max(H - 10, y + 18), g);
    return;
  }

  // враги: полоса здоровья и знак замаха
  for (const e of w.ents) {
    if (e.player !== undefined || e.hp <= 0) continue;
    const p = at([e.rx, 2.25, e.rz]); if (!p) continue;
    if (e.hp < e.maxHp) ui.text(p[0] - 4, p[1], '[' + bar(e.hp / e.maxHp, 6) + ']', e.st === 'stagger' ? GOLD : RED, 0.5);
    if (e.st === 'wind') ui.text(p[0] - 1, p[1] - 1, '!!!', e.t % 0.16 < 0.08 ? GOLD : RED);
    if (e.st === 'stagger') ui.text(p[0] - 3, p[1] - 1, '* * *', GOLD);
  }
  for (const n of g.numbers) { const p = at([n.x, 1.7 + n.age * 1.8, n.z]); if (p) ui.text(p[0] - n.s.length / 2, p[1], n.s, n.age > 0.5 ? DIM : n.c); }

  const h = w.ents.find((e) => e.player === 0), hp = h.hp / h.maxHp;
  const X = X0, Y = Y0; box(X, Y, 36, 5);
  ui.text(X + 2, Y, ' ЯОМИ ', PINK); ui.text(X + 2, Y + 1, 'ЖИЗНЬ', DIM); ui.text(X + 8, Y + 1, '[' + bar(hp, 20) + ']', hp < 0.3 && g.time % 0.5 < 0.25 ? GOLD : RED); ui.text(X + 31, Y + 1, String(h.hp).padStart(3), INK);
  const full = h.ult >= 100;
  ui.text(X + 2, Y + 2, 'УЛЬТА', DIM); ui.text(X + 8, Y + 2, '[' + bar(h.ult / 100, 20) + ']', full && g.time % 0.4 < 0.2 ? INK : GOLD); if (full) ui.text(X + 31, Y + 2, g.touch ? '***' : g.pad ? '[Y]' : '[R]', GOLD);
  ui.text(X + 2, Y + 3, 'ИАЙДО', DIM); ui.text(X + 8, Y + 3, '[' + bar(1 - h.cd / IAI.cd, 20) + ']', BLUE); ui.text(X + 31, Y + 3, h.cd > 0 ? h.cd.toFixed(1).padStart(3) : g.touch ? '***' : g.pad ? '[B]' : '[F]', h.cd > 0 ? DIM : BLUE);

  const info = [`ВОЛНА ${w.wave}`, `повержено ${w.kills}`, `рекорд: волна ${g.best}`];
  if (g.showFps) info.push(`${g.fps} FPS`);
  const edge = W - 2 - (T ? Math.ceil((T.right + 58) / ux) : 0);   // справа сверху — кнопка паузы
  info.forEach((s, i) => ui.text(narrow ? X + 1 : edge - s.length, (narrow ? Y + 5 : Y) + i, s, i ? DIM : GOLD, 0.5));
  if (T && g.mode === 'play' && !w.over) drawTouch(ui, T, g, h, ux, uy);
  if (g.waveMsg > 0 && w.wave) mid(Math.floor(H * 0.24), `- - =  ВОЛНА ${w.wave}  = - -`, GOLD, 0.55);
  if (g.hint > 0 && g.mode === 'play') help(mid, g.touch ? Math.floor(H * 0.3) : H - 7, g);

  if (g.mode === 'pause') {
    // строки меню нажимаются пальцем и мышью: зоны собираются в g.taps
    const rows = [['Escape', 'ESC', 'продолжить'], ['Enter', 'ENTER', 'начать заново'], ['KeyG', 'G', `размер символов: ${g.detailName}`], ['KeyM', 'M', `звук: ${g.muted ? 'выкл' : 'вкл'}`], ['KeyV', 'V', `счётчик кадров: ${g.showFps ? 'вкл' : 'выкл'}`]];
    if (g.canFull) rows.push(['Full', 'O', `на весь экран: ${g.full ? 'да' : 'нет'}`]);
    rows.push(['Backspace', 'BACKSPACE', 'к списку игр']);
    const gap = T && H >= rows.length * 3 + 6 ? 3 : 2, bh = rows.length * gap + 5, x = Math.floor((W - 46) / 2), y = Math.max(0, Math.floor((H - bh) / 2));
    box(x, y, 46, bh, 0.88); mid(y + 1, 'ПАУЗА', GOLD);
    rows.forEach(([key, name, s], i) => {
      const yy = y + 4 + i * gap; mid(yy, T ? `[  ${s}  ]` : `${name} — ${s}`, key === 'Backspace' ? DIM : INK);
      g.taps.push({ x: x * ux, y: (yy + 0.5 - gap / 2) * uy, w: 46 * ux, h: gap * uy, key });
    });
  }
  if (w.over && w.overT > 1) {
    const y = Math.floor(H / 2) - 5; box((W - 46) / 2, y, 46, 9, 0.85);
    mid(y + 2, 'ПУТЬ ПРЕРВАН', RED); mid(y + 4, `волна ${w.wave}, повержено врагов: ${w.kills}`, INK);
    mid(y + 6, g.touch ? 'коснись — ещё раз' : g.pad ? 'START — ещё раз' : 'ENTER или клик — ещё раз', GOLD);
  }
}

/** Кольцо из символов с подписью; fill — насколько темнее фон внутри. */
function ring(ui, x, y, r, label, color, ux, uy, fill, sub = '') {
  for (let j = Math.floor((y - r) / uy); j <= Math.ceil((y + r) / uy); j++) for (let i = Math.floor((x - r) / ux); i <= Math.ceil((x + r) / ux); i++) {
    const d = Math.hypot((i + 0.5) * ux - x, (j + 0.5) * uy - y);
    if (Math.abs(d - r + uy * 0.3) < uy * 0.42) ui.text(i, j, '*', color, fill); else if (d < r) ui.text(i, j, ' ', color, fill);
  }
  if (label) ui.text(x / ux - label.length / 2, y / uy - 0.5 - (sub ? 0.5 : 0), label, color, fill);
  if (sub) ui.text(x / ux - sub.length / 2, y / uy + 0.5, sub, color, fill);
}
function drawTouch(ui, T, g, h, ux, uy) {
  const s = g.stick, b = s || T.stick;
  ring(ui, b.x, b.y, 54, '', s ? INK : [105, 100, 112], ux, uy, 0.2);
  ring(ui, b.x + (s ? s.dx * 40 : 0), b.y + (s ? s.dy * 40 : 0), 21, '', s ? PINK : DIM, ux, uy, 0.6);
  for (const k of T.buttons) {
    let c = INK, sub = '';
    if (k.id === 'atk') c = RED;
    if (k.id === 'skill') { c = h.cd > 0 ? DIM : BLUE; if (h.cd > 0) sub = h.cd.toFixed(1); }
    if (k.id === 'ult') { c = h.ult >= 100 ? (g.time % 0.4 < 0.2 ? INK : GOLD) : DIM; if (h.ult < 100) sub = Math.floor(h.ult) + '%'; }
    if (k.id === 'pause') c = DIM;
    ring(ui, k.x, k.y, k.r, k.label, g.held.has(k.id) ? GOLD : c, ux, uy, g.held.has(k.id) ? 0.85 : 0.5, sub);
  }
}

function help(mid, y, { pad, touch }) {
  const rows = touch ? ['левый палец — шаг и бег, правый — приёмы', 'провести справа — повернуть камеру'] : pad
    ? ['стик — шаг и бег    X — удар    A — уворот    LB — блок', 'B — иайдо    Y — ульта    правый стик — камера    START — пауза']
    : ['WASD — шаг   SHIFT — бег   ЛКМ — удар   ПКМ — блок', 'ПРОБЕЛ — уворот   F — иайдо   R — ульта', 'Q / E — камера   колесо — масштаб   ESC — пауза'];
  rows.push('блок в последний миг — парирование: враг открыт');
  rows.forEach((s, i) => mid(y + i, ' ' + s + ' ', i === rows.length - 1 ? PINK : INK, 0.6));
}
