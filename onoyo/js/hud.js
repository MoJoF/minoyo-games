// Интерфейс символами: полосы, метки над врагами, меню, заголовок.
import { HEROES, HERO_IDS } from './heroes.js';
import { drawTitle } from './title.js';
import { clamp } from './math.js';
import { touchLayout } from './input.js';

const INK = [232, 222, 206], DIM = [140, 134, 142], RED = [240, 70, 84], GOLD = [250, 200, 96], BLUE = [130, 205, 255], PINK = [255, 150, 190];
const bar = (v, n) => { const k = Math.round(clamp(v, 0, 1) * n); return '#'.repeat(k) + '.'.repeat(n - k); };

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
    const bw = Math.min(W - 4, 88), y = H < 34 ? 0 : Math.floor(H * 0.1), yy = y + drawTitle(ui, Math.floor((W - bw) / 2), y, bw, g.titleT);
    if (Math.sin(g.time * 4) > -0.5) mid(Math.max(H - 13, yy + 1), g.touch ? '>>  коснись экрана — начать  <<' : '>>  ENTER, клик или A — начать  <<', GOLD, 0.7);
    help(mid, Math.max(H - 10, yy + 3), g);
    return;
  }
  if (g.mode === 'select') { drawSelect(ui, g, { W, H, ux, uy, mid, box, at }); return; }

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

/** Выбор героини: четверо стоят в ряд, внизу — карточка выбранной. */
function drawSelect(ui, g, { W, H, ux, uy, mid, box, at }) {
  const h = HEROES[HERO_IDS[g.pick]], bw = Math.min(W - 2, 60), bh = 11, x = Math.floor((W - bw) / 2), y = H - bh - (H < 34 ? 0 : 2);
  mid(H < 34 ? 0 : 2, '- - =  ВЫБЕРИ ГЕРОИНЮ  = - -', GOLD, 0.6);
  for (const e of g.world.ents) {
    const i = e.player, p = at([e.rx, 2.3, e.rz]), f = at([e.rx, 0, e.rz]); if (!p || !f) continue;
    p[1] = Math.max(p[1], H < 34 ? 1 : 4); const s = HEROES[e.kind].name, on = i === g.pick;
    ui.text(p[0] - (s.length + (on ? 4 : 0)) / 2, p[1], on ? `> ${s} <` : s, on ? HEROES[e.kind].color : DIM, 0.5);
    const half = Math.max(5, 44 / 2 / ux); g.taps.push({ x: (p[0] - half) * ux, y: p[1] * uy, w: half * 2 * ux, h: Math.max(20, (Math.min(f[1], y) - p[1]) * uy), key: 'Pick' + i });
  }
  box(x, y, bw, bh, 0.85);
  const L = x + 3, line = (k, a, b, c = INK) => { ui.text(L, y + k, a, DIM); ui.text(L + 8, y + k, b.slice(0, bw - 13), c); };
  ui.text(L, y, ` ${h.name.toUpperCase()} — ${h.role} `, h.color);
  ui.text(L, y + 1, `«${h.motto}»`, DIM);
  ['сила', 'стойк.', 'скор.', 'дальн.'].forEach((s, i) => { const X = L + (i % 2) * Math.floor((bw - 6) / 2), Y = y + 2 + (i >> 1); ui.text(X, Y, s, DIM); ui.text(X + 8, Y, '#'.repeat(h.stats[i]) + '.'.repeat(5 - h.stats[i]), h.color); });
  const fit = (s) => (s.length <= bw - 13 ? s : s.split(' — ')[0]);
  line(5, 'приём', fit(`${h.skillName.toLowerCase()} — ${h.skillText}`).length < 14 ? h.skillText : `${h.skillName.toLowerCase()} — ${h.skillText}`); line(6, 'ульта', fit(h.ultText)); line(7, 'дар', h.trait);
  mid(y + 9, g.touch ? '[    в бой    ]' : g.pad ? 'влево / вправо — выбор    A — в бой' : 'A / D или клик — выбор    ENTER — в бой', GOLD);
  g.taps.push({ x: x * ux, y: y * uy, w: bw * ux, h: bh * uy, key: 'Enter' });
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
