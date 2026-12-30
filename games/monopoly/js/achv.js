/* ============================================================================
   МОНОПОЛИЯ — профиль и достижения (хранятся в localStorage)
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { ACHIEVEMENTS, SKIN_NAMES } from './data.js';
import { drawButton, drawIcon, ellipsis, fillRR, fitSize, mw, rrPath, spaced, txt } from './engine.js';
import { fxToast } from './fx.js';
import { invalidate } from './state.js';

/* ---------------------------- хранилище ---------------------------- */
const STORE_KEY = 'monopolyAchv';

export function achLoad() {
  if (achv) return achv;
  achv = { games: 0, wins: 0, bestMoney: 0, ach: {}, cardSkin: 0 };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) Object.assign(achv, JSON.parse(raw));
    if (!achv.ach || typeof achv.ach !== 'object') achv.ach = {};
  } catch (e) { /* приватный режим — играем без сохранений */ }
  cardSkin = achv.cardSkin ? 1 : 0;
  return achv;
}

export function achSave() {
  try {
    achv.cardSkin = cardSkin ? 1 : 0;
    localStorage.setItem(STORE_KEY, JSON.stringify(achv));
  } catch (e) { /* ignore */ }
}

export function achUnlock(id) {
  const a = achLoad();
  if (a.ach[id]) return false;
  const def = ACHIEVEMENTS.find(x => x.id === id);
  if (!def) return false;
  a.ach[id] = true;
  achSave();
  fxToast('Достижение: ' + def.name, '#fde68a');
  invalidate();
  return true;
}

/* итоги партии: победитель, режим, были ли банкротства */
export function achGameEnd(winner, opts = {}) {
  const a = achLoad();
  a.games++;
  if (winner && !winner.bot) {
    a.wins++;
    achUnlock('win');
    if (opts.mode === 'quick') achUnlock('quick');
    if (opts.teams) achUnlock('team');
    if (!opts.anyBankrupt) achUnlock('survivor');
  }
  if (winner && winner.money > a.bestMoney) a.bestMoney = winner.money;
  achUnlock('first');
  achSave();
}

/* сколько узоров фишек доступно (6 базовых + за достижения) */
export function skinsUnlocked() {
  const a = achLoad();
  if (a.ach.win) return 8;
  if (a.ach.hotel || a.ach.rich) return 7;
  return 6;
}

/* ---------------------------- окно профиля ---------------------------- */
export function drawAchvModal(c) {
  const mwCard = L.kind === 'land' ? Math.min(760, VW - 80) : 860;
  const cx = VW / 2, x = cx - mwCard / 2, pad = 44, innerW = mwCard - pad * 2;
  const titleH = 84, rowH = 44, gap = 6;
  const a = achLoad();
  const unlocked = Object.keys(a.ach).length;
  const rowsH = ACHIEVEMENTS.length * (rowH + gap);
  const statsH = 80, skinH = 66, closeH = 70;
  const totalH = titleH + 16 + statsH + 12 + rowsH + 12 + skinH + 14 + closeH + 20;
  const y = Math.max(6, VH / 2 - totalH / 2);

  c.save();
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 36; c.shadowOffsetY = 16;
  rrPath(c, x, y, mwCard, totalH, 28); c.fillStyle = '#14213b'; c.fill();
  c.restore();
  rrPath(c, x, y, mwCard, totalH, 28); c.strokeStyle = '#38507a'; c.lineWidth = 2; c.stroke();

  c.save();
  rrPath(c, x, y, mwCard, titleH, 28); c.fillStyle = '#7c3aed'; c.fill();
  c.fillStyle = '#7c3aed'; c.fillRect(x, y + titleH - 30, mwCard, 30);
  c.restore();
  fillRR(c, x + 24, y + 4, mwCard - 48, 4, 2, 'rgba(255,255,255,0.22)');
  drawIcon(c, 'star', cx - mw(c, 'ПРОФИЛЬ', 38, 900) / 2 - 40, y + titleH / 2, 30, '#fde68a');
  txt(c, 'ПРОФИЛЬ', cx, y + titleH / 2, fitSize(c, 'ПРОФИЛЬ', 38, 900, mwCard - 160), 900, '#ffffff');

  let cy = y + titleH + 16;
  /* статистика */
  fillRR(c, x + pad, cy, innerW, statsH, 16, '#1b2a45', '#38507a', 2);
  const stats = [
    ['Партий', String(a.games)],
    ['Побед', String(a.wins)],
    ['Рекорд', a.bestMoney ? Math.round(a.bestMoney).toLocaleString('ru-RU') + ' $' : '—'],
    ['Достижений', unlocked + ' / ' + ACHIEVEMENTS.length],
  ];
  stats.forEach((s, i) => {
    const sx = x + pad + (i + 0.5) * (innerW / stats.length);
    txt(c, s[0], sx, cy + 24, 18, 600, '#8fa3c7');
    txt(c, s[1], sx, cy + 55, fitSize(c, s[1], 26, 900, innerW / stats.length - 18), 900, '#ffd166');
  });
  cy += statsH + 12;

  /* достижения */
  for (const def of ACHIEVEMENTS) {
    const got = !!a.ach[def.id];
    fillRR(c, x + pad, cy, innerW, rowH, 12, got ? '#233252' : '#1a2438', got ? '#86efac' : '#2b4166', 1.6);
    drawIcon(c, got ? 'star' : 'lock', x + pad + 24, cy + rowH / 2, 20, got ? '#fde68a' : '#64748b');
    txt(c, def.name, x + pad + 46, cy + rowH / 2 - 9, 19, 800, got ? '#f1f5f9' : '#7f93b8', 'start');
    txt(c, ellipsis(c, def.text, 14, 500, innerW - 220), x + pad + 46 + mw(c, def.name, 19, 800) + 12, cy + rowH / 2 + 1, 14, 500, got ? '#9fb2d4' : '#5b7099', 'start');
    cy += rowH + gap;
  }

  /* скин фишек + оформление карточек */
  const sk = skinsUnlocked();
  drawButton(c, {
    x: x + pad, y: cy, w: (innerW - 14) / 2, h: skinH,
    label: 'Узор фишек: ' + SKIN_NAMES[(setupSkins[0] | 0) % sk], act: 'skinCycle', value: 0,
    fill: '#24324d', color: '#bfdbfe', fontSize: 22, stroke: 'rgba(147,197,253,0.35)',
  });
  drawButton(c, {
    x: x + pad + (innerW - 14) / 2 + 14, y: cy, w: (innerW - 14) / 2, h: skinH,
    label: 'Карточки: ' + (cardSkin ? 'неон' : 'классика'), act: 'cardSkin', value: cardSkin,
    fill: '#24324d', color: '#e9d5ff', fontSize: 22, stroke: 'rgba(192,132,252,0.35)',
  });
  cy += skinH + 14;

  drawButton(c, {
    x: x + pad, y: cy, w: innerW, h: closeH, label: 'Закрыть', act: 'achvClose', value: 'close',
    fill: '#334155', color: '#e2e8f0', fontSize: 28,
  });
}
