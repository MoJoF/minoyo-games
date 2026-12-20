/* ============================================================================
   МОНОПОЛИЯ — окно «не хватает денег»: игрок сам решает, что продать
   Если денег не хватает на оплату (аренда, налог, карта), имущество больше не
   распродаётся автоматически: открывается окно со всеми филиалами и домами,
   где игрок выбирает, что продать, может предложить обмен (кредитору или
   любому игроку) или сдаться. Для ботов и по истечении таймера хода осталась
   автораспродажа — см. autoLiquidate в rules.js.
   ============================================================================ */

import { BOARD } from './data.js';
import { drawButton, ellipsis, fillRR, fitSize, fmt, rrPath, txt } from './engine.js';
import { addLog, autoLiquidate, canMortgage, canSell, mortgageValue } from './rules.js';
import { openTradeWith } from './trade.js';
import { touchTimer } from './bots.js';
import { controlsSeat, netSend } from './net.js';
import { invalidate, updateUI } from './state.js';

/* ---------------------------- состояние ---------------------------- */
/* debt = {payer, amount, creditor, page, remote, resolve} — см. state.js */
export function openDebtModal(payer, amount, creditor) {
  return new Promise(resolve => {
    debt = {
      payer: payer.id,
      amount: Math.max(0, Math.round(amount)),
      creditor: creditor && creditor.id !== payer.id ? creditor.id : null,
      page: 0,
      remote: false,
      resolve,
    };
    activeModal = { type: 'debt' };
    addLog(`${payer.name}: не хватает денег на оплату — решает, что продать.`, '#fcd34d');
    touchTimer();
    invalidate();
  });
}

export function resolveDebt(v) {
  const d = debt;
  if (!d || d.remote) return false;
  debt = null;
  if (activeModal && activeModal.type === 'debt') activeModal = null;
  invalidate();
  if (d.resolve) d.resolve(v);
  return true;
}

/* окно восстанавливается после вложенных окон (обмен) — см. backToDebt в trade.js */

/* ---------------------------- имущество игрока ---------------------------- */
/* сначала улицы с домами (что продавать в первую очередь), потом остальные */
function debtAssets(p) {
  const rows = [];
  for (let i = 0; i < BOARD.length; i++) {
    const cc = BOARD[i];
    if (cc.owner !== p.id) continue;
    rows.push({
      i,
      cc,
      sell: cc.type === 'prop' && canSell(p, cc),
      mort: canMortgage(p, cc),
    });
  }
  rows.sort((a, b) => ((b.cc.houses > 0) - (a.cc.houses > 0)) || (a.i - b.i));
  return rows;
}

function cellStatus(row) {
  const cc = row.cc;
  if (cc.type === 'rail') return 'Аэропорт · ипотека недоступна';
  if (cc.type === 'util') return 'Предприятие · ипотека недоступна';
  let st;
  if (cc.mort) st = 'В ипотеке';
  else if (cc.houses === 5) st = 'Отель';
  else if (cc.houses > 0) st = 'Домов: ' + cc.houses;
  else st = 'Без построек';
  if (cc.houses > 0 && !row.sell) st += ' · дома продаются равномерно';
  return st;
}

/* ---------------------------- действия ---------------------------- */
export function debtAct(v) {
  const d = debt;
  if (!d || typeof v !== 'string') return;
  if (v === 'page-' || v === 'page+') {
    const p = players[d.payer];
    const pages = p ? Math.max(1, Math.ceil(debtAssets(p).length / DEBT_PER_PAGE)) : 1;
    d.page = v === 'page-'
      ? Math.max(0, (d.page || 0) - 1)
      : Math.min(pages - 1, (d.page || 0) + 1);
    invalidate();
    return;
  }
  if (!controlsSeat(d.payer)) return;
  if (net.role === 'guest') {
    /* гость действует через намерения, хост применяет их к общей партии */
    if (v === 'trade') { openTradeWith(d.payer, d.creditor); return; }
    netSend({ t: 'intent', k: 'debt', v: { op: v } });
    return;
  }
  debtApply(v);
}

/* хост: применить действие игрока в окне (своё или по намерению гостя) */
export function debtApply(v) {
  const d = debt;
  if (!d || d.remote || typeof v !== 'string') return;
  const p = players[d.payer];
  if (!p || p.bankrupt) return;
  if (v.startsWith('sell:')) {
    const cc = BOARD[+v.slice(5)];
    if (!cc || !canSell(p, cc)) return;
    const wasHotel = cc.houses === 5;
    cc.houses--;
    const back = Math.floor(cc.house / 2);
    p.money += back;
    addLog(`${p.name} продаёт ${wasHotel ? 'отель' : 'дом'} на «${cc.name}» (+${back} $).`, '#fcd34d');
    updateUI();
    return;
  }
  if (v.startsWith('mort:')) {
    const cc = BOARD[+v.slice(5)];
    if (!cc || !canMortgage(p, cc)) return;
    cc.mort = true;
    const got = mortgageValue(cc);
    p.money += got;
    addLog(`${p.name} закладывает «${cc.name}» (+${got} $).`, '#c084fc');
    updateUI();
    return;
  }
  if (v === 'pay') {
    if (p.money < d.amount) return;
    resolveDebt('pay');
    return;
  }
  if (v === 'bankrupt') { resolveDebt('bankrupt'); return; }
  if (v === 'trade') { openTradeWith(d.payer, d.creditor); }
}

/* гость прислал намерение — применяем к общей партии */
export function debtIntent(from, v) {
  const d = debt;
  if (!d || d.remote || !v || typeof v !== 'object') return;
  if (from !== d.payer) return;
  debtApply(typeof v.op === 'string' ? v.op : '');
}

/* таймер хода истёк: старое поведение — распродать имущество автоматически */
export function debtTimeout() {
  const d = debt;
  if (!d || d.remote) return;
  const p = players[d.payer];
  if (!p) { resolveDebt('bankrupt'); return; }
  addLog(`${p.name}: время вышло — имущество распродано автоматически.`, '#fcd34d');
  autoLiquidate(p, d.amount);
  resolveDebt(p.money >= d.amount ? 'pay' : 'bankrupt');
  updateUI();
}

/* ---------------------------- рисовка окна ---------------------------- */
export const DEBT_PER_PAGE = 7;

export function drawDebtModal(c) {
  const d = debt;
  if (!d || !players[d.payer]) {
    if (activeModal && activeModal.type === 'debt') activeModal = null;
    invalidate();
    return;
  }
  const payer = players[d.payer];
  const cred = d.creditor != null ? players[d.creditor] : null;
  const canAct = controlsSeat(d.payer) && !payer.bankrupt;

  const land = L.kind === 'land';
  const mwCard = land ? Math.min(940, VW - 80) : Math.min(780, VW - 80);
  const pad = land ? 40 : 32;
  const innerW = mwCard - pad * 2;
  const cx = VW / 2, x = cx - mwCard / 2;

  const titleH = 92, sumH = 112, rowH = 68, hintH = 30, btnH = 88, pagerH = 54;
  const rows = debtAssets(payer);
  const pages = Math.max(1, Math.ceil(rows.length / DEBT_PER_PAGE));
  if (!(d.page >= 0) || d.page > pages - 1) d.page = Math.max(0, Math.min(d.page || 0, pages - 1));
  const shown = rows.slice(d.page * DEBT_PER_PAGE, d.page * DEBT_PER_PAGE + DEBT_PER_PAGE);
  const listH = Math.max(1, shown.length) * rowH + 6;
  const totalH = titleH + 16 + sumH + 12 + listH + (pages > 1 ? 6 + pagerH : 0) + 12 + hintH + 14 + btnH + 26;
  const y = Math.max(6, VH / 2 - totalH / 2);

  /* карточка */
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 36; c.shadowOffsetY = 16;
  rrPath(c, x, y, mwCard, totalH, 28); c.fillStyle = '#14213b'; c.fill();
  c.restore();
  rrPath(c, x, y, mwCard, totalH, 28); c.strokeStyle = '#38507a'; c.lineWidth = 2; c.stroke();

  /* шапка */
  c.save();
  rrPath(c, x, y, mwCard, titleH, 28); c.fillStyle = '#be123c'; c.fill();
  c.fillStyle = '#be123c'; c.fillRect(x, y + titleH - 30, mwCard, 30);
  c.restore();
  fillRR(c, x + 24, y + 4, mwCard - 48, 4, 2, 'rgba(255,255,255,0.22)');
  txt(c, 'НЕ ХВАТАЕТ ДЕНЕГ', cx, y + titleH / 2, fitSize(c, 'НЕ ХВАТАЕТ ДЕНЕГ', 40, 900, mwCard - 140), 900, '#ffffff');

  /* сводка: сколько нужно и сколько есть */
  const sumY = y + titleH + 16;
  fillRR(c, x + pad, sumY, innerW, sumH, 16, '#0f1d33', '#2b4166', 1.5);
  const l1 = `Нужно заплатить ${cred ? 'игроку «' + cred.name + '»' : 'в банк'}: ${fmt(d.amount)}`;
  txt(c, l1, cx, sumY + 32, fitSize(c, l1, 26, 700, innerW - 24), 700, '#f8fafc');
  const need = Math.max(0, d.amount - payer.money);
  const l2 = 'У вас: ' + fmt(payer.money);
  const l3 = need > 0 ? 'Не хватает: ' + fmt(need) : 'Можно оплатить';
  txt(c, l2, cx - innerW / 4, sumY + 80, fitSize(c, l2, 24, 900, innerW / 2 - 20), 900, '#ffd166');
  txt(c, l3, cx + innerW / 4, sumY + 80, fitSize(c, l3, 24, 900, innerW / 2 - 20), 900, need > 0 ? '#fca5a5' : '#86efac');

  /* список имущества */
  const listY = sumY + sumH + 12;
  if (!rows.length) {
    txt(c, 'Имущества нет — оплатить нечем.', cx, listY + listH / 2, 24, 700, '#94a3b8');
  }
  const actW = land ? 208 : 182;
  const nameW = innerW - 34 - actW * 2 - 24;
  shown.forEach((row, k) => {
    const y2 = listY + k * rowH;
    fillRR(c, x + pad, y2, innerW, rowH - 10, 14, '#1b2a45', row.sell || row.mort ? '#2b4166' : '#22314e', 1.5);
    fillRR(c, x + pad + 12, y2 + 12, 9, rowH - 34, 4, row.cc.color);
    const nameX = x + pad + 34;
    txt(c, ellipsis(c, row.cc.name, 22, 700, nameW), nameX, y2 + 24, 22, 700, '#f1f5f9', 'start');
    txt(c, ellipsis(c, cellStatus(row), 16, 600, nameW), nameX, y2 + 48, 16, 600, row.sell || row.mort ? '#8fa3c7' : '#64748b', 'start');
    /* слот ипотеки, справа — слот продажи дома */
    const sellX = x + pad + innerW - actW - 10;
    const mortX = sellX - actW - 10;
    const by = y2 + (rowH - 10 - 46) / 2;
    if (row.mort) {
      drawButton(c, {
        x: mortX, y: by, w: actW, h: 46, label: `Ипотека +${mortgageValue(row.cc)} $`, act: 'debtAct', value: 'mort:' + row.i,
        fill: canAct ? '#7c3aed' : '#25334f', color: canAct ? '#ffffff' : '#64748b', disabled: !canAct, fontSize: 19,
      });
    }
    if (row.sell) {
      const back = Math.floor(row.cc.house / 2);
      drawButton(c, {
        x: sellX, y: by, w: actW, h: 46, label: `${row.cc.houses === 5 ? 'Продать отель' : 'Продать дом'} +${back} $`, act: 'debtAct', value: 'sell:' + row.i,
        fill: canAct ? '#b45309' : '#25334f', color: canAct ? '#ffffff' : '#64748b', disabled: !canAct, fontSize: 19,
      });
    }
  });

  /* листание списка */
  let cy = listY + listH + 6;
  if (pages > 1) {
    txt(c, `Имущество: ${rows.length}`, x + pad + 4, cy + pagerH / 2, 21, 700, '#93c5fd', 'start');
    const bw = 58, gapP = 12;
    const rightX = x + pad + innerW - bw;
    const leftX = rightX - bw - gapP - 110;
    drawButton(c, { x: leftX, y: cy + (pagerH - 44) / 2, w: bw, h: 44, label: '◀', act: 'debtAct', value: 'page-', fill: d.page > 0 ? '#24324d' : '#1b2740', color: d.page > 0 ? '#e2e8f0' : '#475e85', disabled: d.page <= 0, fontSize: 22 });
    txt(c, `${d.page + 1} / ${pages}`, leftX + bw + gapP + 55, cy + pagerH / 2, 21, 800, '#e2e8f0');
    drawButton(c, { x: rightX, y: cy + (pagerH - 44) / 2, w: bw, h: 44, label: '▶', act: 'debtAct', value: 'page+', fill: d.page < pages - 1 ? '#24324d' : '#1b2740', color: d.page < pages - 1 ? '#e2e8f0' : '#475e85', disabled: d.page >= pages - 1, fontSize: 22 });
    cy += pagerH + 6;
  }

  /* подсказка */
  const hint = canAct
    ? 'Продажа дома и ипотека — половина цены. Обмен — договориться с игроком.'
    : `Ждём, пока ${payer.name} решит, что продать…`;
  txt(c, ellipsis(c, hint, 18, 600, innerW), cx, cy + hintH / 2, 18, 600, canAct ? '#93c5fd' : '#fcd34d');
  cy += hintH + 14;

  /* кнопки решения */
  const gap = 12;
  const wPay = (innerW - 2 * gap) * 0.5;
  const wOther = (innerW - 2 * gap) * 0.25;
  const canPay = canAct && payer.money >= d.amount;
  drawButton(c, {
    x: x + pad, y: cy, w: wPay, h: btnH, label: `Заплатить ${fmt(d.amount)}`, act: 'debtAct', value: 'pay',
    fill: canPay ? 'grad:gold' : '#25334f', color: canPay ? '#1f2937' : '#64748b', disabled: !canPay, fontSize: 30,
    stroke: canPay ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.06)',
  });
  drawButton(c, {
    x: x + pad + wPay + gap, y: cy, w: wOther, h: btnH, label: 'Обмен', act: 'debtAct', value: 'trade',
    fill: canAct ? '#0f766e' : '#25334f', color: canAct ? '#ffffff' : '#64748b', disabled: !canAct, fontSize: 27,
  });
  drawButton(c, {
    x: x + pad + wPay + gap + wOther + gap, y: cy, w: wOther, h: btnH, label: 'Сдаться', act: 'debtAct', value: 'bankrupt',
    fill: canAct ? '#b91c1c' : '#25334f', color: canAct ? '#ffffff' : '#64748b', disabled: !canAct, fontSize: 27,
  });
}
