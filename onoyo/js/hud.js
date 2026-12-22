// Интерфейс символами: полосы, метки над врагами, меню, заголовок.
import { HEROES, HERO_IDS } from './heroes.js';
import { drawTitle } from './title.js';
import { clamp } from './math.js';
import { touchLayout } from './input.js';

const INK = [232, 222, 206], DIM = [140, 134, 142], RED = [240, 70, 84], GOLD = [250, 200, 96], BLUE = [130, 205, 255], PINK = [255, 150, 190];
const bar = (v, n) => { const k = Math.round(clamp(v, 0, 1) * n); return '#'.repeat(k) + '.'.repeat(n - k); };

const EJECT = window.self !== window.top ? 38 : 0;   // в консоли на главной слева вверху кнопка «извлечь картридж»

export function drawHud(R, g) {
  const { ui, size } = R, W = size.uc, H = size.ur, w = g.world;
  ui.clear(); g.taps = [];
  const ux = size.uw / size.dpr, uy = size.uh / size.dpr;   // размер знака в пикселях страницы
  const T = g.touch ? touchLayout(W * ux, size.h / size.dpr) : null;
  const X0 = 1 + Math.ceil(((T ? T.left : 0) + EJECT) / ux), Y0 = 1 + (T ? Math.ceil(T.top / uy) : 0), narrow = W < 62;
  const mid = (y, s, c = INK, bg = 0) => ui.text((W - s.length) / 2, y, s, c, bg);
  const box = (x, y, bw, bh, bg = 0.75) => {
    for (let i = 0; i < bh; i++) ui.text(x, y + i, i === 0 || i === bh - 1 ? '+' + '-'.repeat(bw - 2) + '+' : '|' + ' '.repeat(bw - 2) + '|', [150, 60, 72], bg);
  };
  const at = (p, dy = 0) => { const s = g.project(p); return s && [s[0] * W, s[1] * H + dy]; };

  if (g.mode === 'title') {
    const bw = Math.min(W - 4, 88), y = H < 34 ? 0 : Math.floor(H * 0.1), yy = y + drawTitle(ui, Math.floor((W - bw) / 2), y, bw, g.titleT);
    if (Math.sin(g.time * 4) > -0.5) mid(Math.max(H - 13, yy + 1), g.touch ? '>>  коснись экрана — начать  <<' : '>>  ENTER, клик или A — начать  <<', GOLD, 0.7);
    help(mid, Math.max(H - 10, yy + 3), g);
    return;
  }
  if (g.mode === 'select') { drawSelect(ui, g, { W, H, ux, uy, mid, box, at }); return; }

  if (g.cine && g.mode === 'play') {   // сцена ульты: только её название
    const s = g.cine.name, n = Math.floor(clamp((g.cine.t - 0.12) * 40, 0, s.length)); if (s) mid(Math.floor(H * 0.905) - 2, `- = ${s.slice(0, n).padEnd(s.length)} = -`, g.cine.color.map((v) => 120 + v * 135), 0.7);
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

  const h = w.ents.find((e) => e.player === 0), hp = h.hp / h.maxHp, hero = HEROES[h.kind];
  const X = X0, Y = Y0; box(X, Y, 36, 5);
  ui.text(X + 2, Y, ` ${hero.name.toUpperCase()} `, hero.color); ui.text(X + 2, Y + 1, 'ЖИЗНЬ', DIM); ui.text(X + 8, Y + 1, '[' + bar(hp, 20) + ']', hp < 0.3 && g.time % 0.5 < 0.25 ? GOLD : RED); ui.text(X + 31, Y + 1, String(h.hp).padStart(3), INK);
  const full = h.ult >= 100;
  ui.text(X + 2, Y + 2, 'УЛЬТА', DIM); ui.text(X + 8, Y + 2, '[' + bar(h.ult / 100, 20) + ']', full && g.time % 0.4 < 0.2 ? INK : GOLD); if (full) ui.text(X + 31, Y + 2, g.touch ? '***' : g.pad ? '[Y]' : '[R]', GOLD);
  ui.text(X + 2, Y + 3, hero.skillName, DIM); ui.text(X + 8, Y + 3, '[' + bar(1 - h.cd / hero.skillCd, 20) + ']', BLUE); ui.text(X + 31, Y + 3, h.cd > 0 ? h.cd.toFixed(1).padStart(3) : g.touch ? '***' : g.pad ? '[B]' : '[F]', h.cd > 0 ? DIM : BLUE);

  const info = [`ВОЛНА ${w.wave}`, `повержено ${w.kills}`, `рекорд: волна ${g.best}`];
  if (g.showFps) info.push(`${g.fps} FPS`);
  const edge = W - 2 - (T ? Math.ceil((T.right + 58) / ux) : 0);   // справа сверху — кнопка паузы
  info.forEach((s, i) => ui.text(narrow ? X + 1 : edge - s.length, (narrow ? Y + 5 : Y) + i, s, i ? DIM : GOLD, 0.5));
  if (T && g.mode === 'play' && !w.over) drawTouch(ui, T, g, h, ux, uy);
  if (g.waveMsg > 0 && w.wave) mid(Math.floor(H * 0.24), `- - =  ВОЛНА ${w.wave}  = - -`, GOLD, 0.55);
  if (g.hint > 0 && g.mode === 'play') help(mid, g.touch ? Math.floor(H * 0.3) : H - 7, g);

  if (g.mode === 'pause') {
    // строки меню нажимаются пальцем и мышью: зоны собираются в g.taps
    const rows = [['Escape', 'ESC', 'продолжить'], ['Enter', 'ENTER', 'начать заново'], ['KeyH', 'H', 'сменить героиню'], ['KeyG', 'G', `размер символов: ${g.detailName}`], ['KeyM', 'M', `звук: ${g.muted ? 'выкл' : 'вкл'}`], ['KeyV', 'V', `счётчик кадров: ${g.showFps ? 'вкл' : 'выкл'}`]];
    if (g.canFull) rows.push(['Full', 'O', `на весь экран: ${g.full ? 'да' : 'нет'}`]);
    rows.push(['Backspace', 'BACKSPACE', 'к списку игр']);
    const gap = T && H >= rows.length * 3 + 5 ? 3 : 2, bh = rows.length * gap + 5, x = Math.floor((W - 46) / 2), y = Math.max(0, Math.floor((H - bh) / 2));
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

/** Разбивка на строки не длиннее n. */
function wrap(s, n) { const out = ['']; for (const w of s.split(' ')) { const l = out[out.length - 1]; if (l && l.length + w.length + 1 > n) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; } return out; }
/** Выбор героини: она во весь рост, рядом карточка, сверху вкладки с именами. */
function drawSelect(ui, g, { W, H, ux, uy, box }) {
  const h = HEROES[HERO_IDS[g.pick]], side = W * ux > H * uy * 1.2, bw = side ? Math.min(54, Math.floor(W * 0.5)) : Math.min(W - 2, 60), L0 = side ? W - bw - (W > 110 ? 4 : 1) : Math.floor((W - bw) / 2), L = L0 + 3;
  const rows = [], add = (a, b) => wrap(b, bw - 13).forEach((s, i) => rows.push([i ? '' : a, s]));
  add('приём', `${h.skillName.toLowerCase()} — ${h.skillText}`); add('ульта', h.ultText); add('дар', h.trait);
  const tabH = Math.max(3, Math.ceil(40 / uy)), bh = rows.length + 8, y = side ? Math.max(tabH, Math.floor((H - bh + tabH) / 2)) : H - bh - 2;
  g.card = side ? { x: (W - L0) / W, y: 0 } : { x: 0, y: (H - y) / H };
  // вкладки: над карточкой или вверху экрана
  const ty = side ? y - tabH : 1, tw = bw / 4;
  HERO_IDS.forEach((id, i) => {
    const s = HEROES[id].name, on = i === g.pick, x = L0 + tw * i;
    ui.text(Math.floor(x + (tw - s.length - 4) / 2), ty + Math.floor(tabH / 2), on ? `[ ${s} ]` : `  ${s}  `, on ? HEROES[id].color : DIM, 0.75);
    g.taps.push({ x: x * ux, y: ty * uy, w: tw * ux, h: tabH * uy, key: 'Pick' + i });
  });
  box(L0, y, bw, bh, 0.85);
  ui.text(L, y, ` ${h.name.toUpperCase()} — ${h.role} `, h.color); ui.text(L, y + 1, `«${h.motto}»`, DIM);
  ['сила', 'стойк.', 'скор.', 'дальн.'].forEach((s, i) => { const X = L + (i % 2) * Math.floor((bw - 6) / 2), Y = y + 2 + (i >> 1); ui.text(X, Y, s, DIM); ui.text(X + 8, Y, '#'.repeat(h.stats[i]) + '.'.repeat(5 - h.stats[i]), h.color); });
  rows.forEach(([a, b], i) => { ui.text(L, y + 5 + i, a, DIM); ui.text(L + 8, y + 5 + i, b, INK); });
  const go = g.touch ? '[    в бой    ]' : g.pad ? '< > выбор    A — в бой' : 'A / D — выбор    ENTER — в бой';
  ui.text(L0 + Math.floor((bw - go.length) / 2), y + bh - 2, go, GOLD);
  g.taps.push({ x: L0 * ux, y: y * uy, w: bw * ux, h: bh * uy, key: 'Enter' });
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
    ring(ui, k.x, k.y, k.r, k.id === 'skill' ? HEROES[h.kind].skillName : k.label, g.held.has(k.id) ? GOLD : c, ux, uy, g.held.has(k.id) ? 0.85 : 0.5, sub);
  }
}

function help(mid, y, { pad, touch }) {
  const rows = touch ? ['левый палец — шаг и бег, правый — приёмы', 'провести справа — повернуть камеру'] : pad
    ? ['стик — шаг и бег    X — удар    A — уворот    LB — блок', 'B — приём    Y — ульта    правый стик — камера    START — пауза']
    : ['WASD — шаг   SHIFT — бег   ЛКМ — удар   ПКМ — блок', 'ПРОБЕЛ — уворот   F — приём   R — ульта', 'Q / E — камера   колесо — масштаб   ESC — пауза'];
  rows.push('блок в последний миг — парирование: враг открыт');
  rows.forEach((s, i) => mid(y + i, ' ' + s + ' ', i === rows.length - 1 ? PINK : INK, 0.6));
}
