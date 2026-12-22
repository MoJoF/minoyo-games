// Интерфейс символами: полосы, метки над врагами, меню, заголовок.
import { IAI } from './sim.js';
import { clamp } from './math.js';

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
  ui.clear();
  const mid = (y, s, c = INK, bg = 0) => ui.text((W - s.length) / 2, y, s, c, bg);
  const box = (x, y, bw, bh, bg = 0.75) => {
    for (let i = 0; i < bh; i++) ui.text(x, y + i, i === 0 || i === bh - 1 ? '+' + '-'.repeat(bw - 2) + '+' : '|' + ' '.repeat(bw - 2) + '|', [150, 60, 72], bg);
  };
  const at = (p, dy = 0) => { const s = g.project(p); return s && [s[0] * W, s[1] * H + dy]; };

  if (g.mode === 'title') {
    const bw = Math.min(W - 6, 84), x = (W - bw) / 2, y = Math.max(1, Math.floor(H * 0.12));
    banner('СЭНГОКУ', bw).forEach((s, i) => { ui.text(x + 1, y + i + 1, s, [60, 8, 18]); [...s].forEach((c, k) => { if (c !== ' ') ui.text(x + k, y + i, c, i < 6 ? [255, 96, 106] : [225, 50, 70], 0.75); }); });
    mid(y + 13, '~ прототип: Яоми, клинок рассвета ~', PINK, 0.5);
    if (Math.sin(g.time * 4) > -0.5) mid(H - 13, '>>  ENTER, клик или A — начать  <<', GOLD, 0.6);
    help(mid, H - 10, g.pad);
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
  box(1, 1, 36, 5);
  ui.text(3, 1, ' ЯОМИ ', PINK); ui.text(3, 2, 'ЖИЗНЬ', DIM); ui.text(9, 2, '[' + bar(hp, 20) + ']', hp < 0.3 && g.time % 0.5 < 0.25 ? GOLD : RED); ui.text(32, 2, String(h.hp).padStart(3), INK);
  const full = h.ult >= 100;
  ui.text(3, 3, 'УЛЬТА', DIM); ui.text(9, 3, '[' + bar(h.ult / 100, 20) + ']', full && g.time % 0.4 < 0.2 ? INK : GOLD); if (full) ui.text(32, 3, g.pad ? '[Y]' : '[R]', GOLD);
  ui.text(3, 4, 'ИАЙДО', DIM); ui.text(9, 4, '[' + bar(1 - h.cd / IAI.cd, 20) + ']', BLUE); ui.text(32, 4, h.cd > 0 ? h.cd.toFixed(1).padStart(3) : g.pad ? '[B]' : '[F]', h.cd > 0 ? DIM : BLUE);

  const info = [`ВОЛНА ${w.wave}`, `повержено ${w.kills}`, `рекорд: волна ${g.best}`];
  info.forEach((s, i) => ui.text(W - 2 - s.length, 1 + i, s, i ? DIM : GOLD, 0.5));
  if (g.showFps) { const s = `${g.fps} FPS`; ui.text(W - 2 - s.length, 5, s, DIM, 0.5); }
  if (g.waveMsg > 0 && w.wave) mid(Math.floor(H * 0.24), `- - =  ВОЛНА ${w.wave}  = - -`, GOLD, 0.55);
  if (g.hint > 0 && g.mode === 'play') help(mid, H - 7, g.pad);

  if (g.mode === 'pause') {
    const y = Math.floor(H / 2) - 7, x = Math.floor((W - 46) / 2);
    box(x, y, 46, 14, 0.85); mid(y + 2, 'ПАУЗА', GOLD);
    mid(y + 4, 'ESC — продолжить      ENTER — заново', INK);
    mid(y + 6, `G — размер символов: ${g.detailName}`, INK); mid(y + 7, `M — звук: ${g.muted ? 'выкл' : 'вкл'}`, INK); mid(y + 8, `V — счётчик кадров: ${g.showFps ? 'вкл' : 'выкл'}`, INK);
    mid(y + 10, 'Backspace — к списку игр', DIM);
  }
  if (w.over && w.overT > 1) {
    const y = Math.floor(H / 2) - 5; box((W - 46) / 2, y, 46, 9, 0.85);
    mid(y + 2, 'ПУТЬ ПРЕРВАН', RED); mid(y + 4, `волна ${w.wave}, повержено врагов: ${w.kills}`, INK);
    mid(y + 6, g.pad ? 'START — ещё раз' : 'ENTER — ещё раз', GOLD);
  }
}

function help(mid, y, pad) {
  const rows = pad
    ? ['стик — шаг и бег    X — удар    A — уворот    LB — блок', 'B — иайдо    Y — ульта    правый стик — камера    START — пауза']
    : ['WASD — шаг   SHIFT — бег   ЛКМ — удар   ПКМ — блок', 'ПРОБЕЛ — уворот   F — иайдо   R — ульта', 'Q / E — камера   колесо — масштаб   ESC — пауза'];
  rows.push('блок в последний миг — парирование: враг открыт');
  rows.forEach((s, i) => mid(y + i, ' ' + s + ' ', i === rows.length - 1 ? PINK : INK, 0.6));
}
