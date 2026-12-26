/* ============================================================================
   МОНОПОЛИЯ — обмен между игроками: улицы и деньги с обеих сторон
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD } from './data.js';
import { drawButton, ellipsis, fillRR, fitSize, mw, rrPath, txt } from './engine.js';
import { addLog } from './rules.js';
import { choose } from './turn.js';
import { controlsSeat, netSend } from './net.js';
import { achUnlock } from './achv.js';
import { fxToast } from './fx.js';
import { invalidate, updateUI } from './state.js';

/* ---------------------------- состояние обмена ---------------------------- */
export function tradeable(p, c) {
  return !!(p && c && c.owner === p.id && (c.type === 'prop' ? c.houses === 0 : true) && !p.bankrupt);
}

export function openTrade() {
  const me = players[current];
  if (!me || busy || gameOver || phase === 'setup' || phase === 'over' || activeModal) return;
  if (!controlsSeat(me.id)) return;               /* за чужое место обмен не открыть */
  openTradeWith(me.id, null);
}

/* открыть обмен от конкретного игрока (используется и из окна нехватки денег:
   партнёром по умолчанию становится кредитор, но переключиться можно на любого) */
export function openTradeWith(fromId, toId) {
  const me = players[fromId];
  if (!me || me.bankrupt || gameOver || phase === 'setup' || phase === 'over') return;
  const others = players.filter(q => q.id !== me.id && !q.bankrupt);
  if (!others.length) return;
  const partner = (toId != null && players[toId] && !players[toId].bankrupt) ? players[toId] : others[0];
  trade = {
    from: me.id, to: partner.id,
    give: { money: 0, cells: [] },
    get: { money: 0, cells: [] },
  };
  activeModal = { type: 'trade', local: true };
  invalidate();
}

/* после обмена возвращаемся в окно нехватки денег, если оно ещё открыто */
function backToDebt() {
  if (debt && !activeModal) { activeModal = { type: 'debt' }; invalidate(); }
}

export function closeTrade() {
  trade = null;
  activeModal = null;
  invalidate();
  backToDebt();
}

function toggleCell(side, idx) {
  const t = trade;
  if (!t) return;
  const arr = t[side].cells;
  const at = arr.indexOf(idx);
  if (at >= 0) arr.splice(at, 1);
  else arr.push(idx);
  invalidate();
}

/* ---------------------------- действия ---------------------------- */
export function tradeAct(v) {
  const t = trade;
  if (!t) return;
  const me = players[t.from], partner = players[t.to];
  if (v === 'cancel') { closeTrade(); return; }
  if (v === 'send') { proposeTrade(); return; }
  if (v.startsWith('partner:')) {
    t.to = +v.slice(8);
    t.get = { money: 0, cells: [] };
    invalidate();
    return;
  }
  if (v.startsWith('give:')) {
    const rest = v.slice(5);
    if (rest === 'money-') t.give.money = Math.max(0, t.give.money - 50);
    else if (rest === 'money+') t.give.money = Math.min(me ? me.money : 0, t.give.money + 50);
    else toggleCell('give', +rest);
    invalidate();
    return;
  }
  if (v.startsWith('get:')) {
    const rest = v.slice(4);
    if (rest === 'money-') t.get.money = Math.max(0, t.get.money - 50);
    else if (rest === 'money+') t.get.money = Math.min(partner ? partner.money : 0, t.get.money + 50);
    else toggleCell('get', +rest);
    invalidate();
    return;
  }
}

/* ---------------------------- предложение и применение ---------------------------- */
export function tradeOffer() {
  const t = trade;
  if (!t) return null;
  return { from: t.from, to: t.to, give: { money: t.give.money, cells: t.give.cells.slice() }, get: { money: t.get.money, cells: t.get.cells.slice() } };
}

export function offerLines(o) {
  const from = players[o.from], to = players[o.to];
  const cellNames = ids => ids.length ? ids.map(i => BOARD[i].name).join(', ') : '—';
  return [
    { t: `${from.name} предлагает обмен игроку ${to.name}:`, color: '#fde68a' },
    { t: `Отдаёт: ${cellNames(o.give.cells)}${o.give.money ? ' + ' + o.give.money + ' $' : ''}`, color: '#e2e8f0' },
    { t: `Получает: ${cellNames(o.get.cells)}${o.get.money ? ' + ' + o.get.money + ' $' : ''}`, color: '#e2e8f0' },
    { t: 'Принять предложение?', color: '#93c5fd' },
  ];
}

export async function proposeTrade() {
  const o = tradeOffer();
  if (!o) return;
  if (!o.give.cells.length && !o.get.cells.length && !o.give.money && !o.get.money) {
    const m = activeModal;
    if (m && m.type === 'trade') { m.errText = 'Выберите, что обмениваете'; invalidate(); }
    return;
  }
  /* гость отправляет предложение хосту — торги ведёт хост */
  if (net.role === 'guest') {
    netSend({ t: 'intent', k: 'trade', v: o });
    closeTrade();
    addLog('Предложение обмена отправлено.', '#93c5fd');
    return;
  }
  await tradeOfferFlow(o);
}

/* ход обмена: окно ответа партнёра (работает и в hot-seat, и на хосте) */
export async function tradeOfferFlow(o) {
  trade = null;
  activeModal = null;
  invalidate();
  const side = s => ({ money: s.money, cells: s.cells.map(i => ({ name: BOARD[i].name, color: BOARD[i].color, price: BOARD[i].price })) });
  const v = await choose({
    view: { kind: 'trade', from: o.from, to: o.to, give: side(o.give), get: side(o.get) },
    title: 'ОБМЕН', titleColor: '#0f766e', titleTextColor: '#ffffff',
    askSeat: o.to,
    lines: offerLines(o),
    lineSize: 26, lineH: 36, btnH: 86,
    botInfo: { kind: 'trade', offer: o },
    buttons: [
      { label: 'Принять', value: 'trade-yes', fill: '#16a34a', color: '#ffffff' },
      { label: 'Отклонить', value: 'trade-no', fill: '#334155', color: '#e2e8f0' },
    ],
  });
  if (v === 'trade-yes') tradeApply(o);
  else addLog('Обмен не состоялся.', '#94a3b8');
  updateUI();
  backToDebt();
}

export function tradeApply(o) {
  const from = players[o.from], to = players[o.to];
  if (!from || !to || from.bankrupt || to.bankrupt) return false;
  /* проверка: улицы всё ещё принадлежат владельцам и без домов */
  for (const i of o.give.cells) if (!tradeable(from, BOARD[i])) return false;
  for (const i of o.get.cells) if (!tradeable(to, BOARD[i])) return false;
  if (from.money < o.give.money || to.money < o.get.money) return false;
  for (const i of o.give.cells) BOARD[i].owner = to.id;
  for (const i of o.get.cells) BOARD[i].owner = from.id;
  from.money += o.get.money - o.give.money;
  to.money += o.give.money - o.get.money;
  const g = o.give.cells.map(i => BOARD[i].name).join(', ') || '—';
  const gt = o.get.cells.map(i => BOARD[i].name).join(', ') || '—';
  addLog(`Обмен: ${from.name} ↔ ${to.name}. Отдано: ${g}${o.give.money ? ' +' + o.give.money + ' $' : ''}; получено: ${gt}${o.get.money ? ' +' + o.get.money + ' $' : ''}.`, '#86efac');
  fxToast('Обмен совершён', '#86efac');
  if (!from.bot && !to.bot) achUnlock('trader');
  updateUI();
  return true;
}

/* ---------------------------- редактор обмена (рисовка) ---------------------------- */
export function drawTradeModal(c) {
  const t = trade;
  if (!t) { closeTrade(); return; }
  const me = players[t.from], partner = players[t.to];
  const mwCard = L.kind === 'land' ? Math.min(860, VW - 80) : 880;
  const cx = VW / 2, x = cx - mwCard / 2, pad = 40, innerW = mwCard - pad * 2;
  const titleH = 88, partnerH = 66, colTitleH = 40, chipsRowH = 44, moneyH = 64, btnH = 82;
  const others = players.filter(q => q.id !== t.from && !q.bankrupt);
  const chipCols = 2;
  const colW = (innerW - 20) / 2;
  const chipW = (colW - 10) / chipCols;
  const giveCells = BOARD.map((cc, i) => ({ cc, i })).filter(o2 => tradeable(me, o2.cc));
  const getCells = BOARD.map((cc, i) => ({ cc, i })).filter(o2 => tradeable(partner, o2.cc));
  const giveRows = Math.ceil(giveCells.length / chipCols) || 1;
  const getRows = Math.ceil(getCells.length / chipCols) || 1;
  const colBodyH = Math.max(giveRows, getRows) * chipsRowH + 8 + moneyH;
  const totalH = titleH + 16 + partnerH + 14 + colTitleH + colBodyH + 16 + btnH + 26;
  const y = Math.max(6, VH / 2 - totalH / 2);

  c.save();
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 36; c.shadowOffsetY = 16;
  rrPath(c, x, y, mwCard, totalH, 28); c.fillStyle = '#14213b'; c.fill();
  c.restore();
  rrPath(c, x, y, mwCard, totalH, 28); c.strokeStyle = '#38507a'; c.lineWidth = 2; c.stroke();

  c.save();
  rrPath(c, x, y, mwCard, titleH, 28); c.fillStyle = '#0f766e'; c.fill();
  c.fillStyle = '#0f766e'; c.fillRect(x, y + titleH - 30, mwCard, 30);
  c.restore();
  fillRR(c, x + 24, y + 4, mwCard - 48, 4, 2, 'rgba(255,255,255,0.22)');
  txt(c, 'ОБМЕН', cx, y + titleH / 2, fitSize(c, 'ОБМЕН', 40, 900, mwCard - 140), 900, '#ffffff');
  if (activeModal && activeModal.errText) {
    txt(c, activeModal.errText, cx, y + titleH - 12, 20, 700, '#fca5a5');
  }

  let cy = y + titleH + 16;
  /* выбор партнёра */
  txt(c, 'Обмен с:', x + pad, cy + partnerH / 2, 24, 700, '#93c5fd', 'start');
  const pbw = (innerW - 130 - (others.length - 1) * 8) / Math.max(1, others.length);
  others.forEach((q, k) => {
    drawButton(c, {
      x: x + pad + 130 + k * (pbw + 8), y: cy, w: pbw, h: partnerH,
      label: ellipsis(c, q.name, 24, 700, pbw - 44), act: 'tradeAct', value: 'partner:' + q.id,
      fill: q.id === t.to ? 'grad:gold' : '#24324d', color: q.id === t.to ? '#1f2937' : '#e2e8f0', fontSize: 24,
      stroke: q.id === t.to ? '#ffffff' : 'rgba(255,255,255,0.12)',
    });
  });
  cy += partnerH + 14;

  /* заголовки колонок */
  txt(c, 'Вы отдаёте', x + pad + colW / 2, cy + colTitleH / 2, 26, 800, '#fca5a5');
  txt(c, 'Вы получаете', x + pad + colW + 20 + colW / 2, cy + colTitleH / 2, 26, 800, '#86efac');
  cy += colTitleH;

  /* колонки чипов улиц */
  const drawCol = (items, side, cx0, sel) => {
    let yy = cy;
    if (!items.length) {
      txt(c, 'нет свободных улиц', cx0 + colW / 2, yy + 24, 20, 600, '#5b7099');
    }
    items.forEach((o2, k) => {
      const on = sel.indexOf(o2.i) >= 0;
      const xx = cx0 + (k % chipCols) * (chipW + 10), y2 = yy + ((k / chipCols) | 0) * chipsRowH;
      fillRR(c, xx, y2, chipW, chipsRowH - 8, 10, on ? '#14532d' : '#1b2a45', on ? '#4ade80' : '#38507a', 2);
      txt(c, ellipsis(c, o2.cc.name, 19, 700, chipW - 12), xx + chipW / 2, y2 + (chipsRowH - 8) / 2, 19, 700, on ? '#dcfce7' : '#cbd5e1');
      hitAreas.push({ x: xx, y: y2, w: chipW, h: chipsRowH - 8, act: 'tradeAct', value: side + ':' + o2.i });
    });
    yy += Math.max(1, Math.ceil(items.length / chipCols)) * chipsRowH + 8;
    /* деньги */
    const mon = side === 'give' ? t.give.money : t.get.money;
    drawButton(c, { x: cx0, y: yy, w: 56, h: moneyH - 12, label: '−', act: 'tradeAct', value: side + ':money-', fill: '#24324d', color: '#e2e8f0', fontSize: 30 });
    drawButton(c, { x: cx0 + colW - 56, y: yy, w: 56, h: moneyH - 12, label: '+', act: 'tradeAct', value: side + ':money+', fill: '#24324d', color: '#e2e8f0', fontSize: 30 });
    txt(c, mon ? mon + ' $' : '0 $', cx0 + colW / 2, yy + (moneyH - 12) / 2, fitSize(c, (mon || 0) + ' $', 28, 900, colW - 130), 900, '#ffd166');
  };
  drawCol(giveCells, 'give', x + pad, t.give.cells);
  drawCol(getCells, 'get', x + pad + colW + 20, t.get.cells);
  cy += colBodyH + 16;

  /* кнопки */
  const empty = !t.give.cells.length && !t.get.cells.length && !t.give.money && !t.get.money;
  drawButton(c, {
    x: x + pad, y: cy, w: (innerW - 14) / 2, h: btnH, label: 'Предложить обмен', act: 'tradeAct', value: 'send',
    fill: empty ? '#25334f' : 'grad:gold', color: empty ? '#64748b' : '#1f2937', disabled: empty, fontSize: 28,
    stroke: 'rgba(255,255,255,0.3)',
  });
  drawButton(c, {
    x: x + pad + (innerW - 14) / 2 + 14, y: cy, w: (innerW - 14) / 2, h: btnH, label: 'Отмена', act: 'tradeAct', value: 'cancel',
    fill: '#334155', color: '#e2e8f0', fontSize: 28,
  });
}
