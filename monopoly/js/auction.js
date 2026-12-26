/* ============================================================================
   МОНОПОЛИЯ — аукцион: торги за недвижимость (отказ от покупки, имущество банкрота)
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD } from './data.js';
import { fmt } from './engine.js';
import { addLog } from './rules.js';
import { choose } from './turn.js';
import { achUnlock } from './achv.js';
import { fxToast } from './fx.js';
import { invalidate, updateUI } from './state.js';

/* шаг ставки зависит от цены объекта */
export const bidStep = price => (price <= 100 ? 10 : price <= 220 ? 20 : 50);

/* Аукцион за клетку cell. Участники — все живые игроки, торги идут по кругу:
   каждый либо повышает ставку, либо выбывает. Последний участник покупает. */
export async function startAuction(cell, reason) {
  const alive = players.filter(q => !q.bankrupt);
  if (alive.length < 2) return null;
  const price = cell.price;
  const step = bidStep(price);
  const order = alive.map(p => p.id);
  const out = new Set();
  auction = { cell: BOARD.indexOf(cell), price, highBid: 0, highBy: null, order, out: [], reason };
  addLog(`Аукцион: «${cell.name}» — стартовая цена ${price} $.`, '#fde68a');
  fxToast('Аукцион: ' + cell.name, '#fde68a');
  invalidate();

  let guard = 0;
  while (guard++ < 200) {
    const nextId = order.find(id => !out.has(id) && id !== auction.highBy);
    if (nextId === undefined) break;                  // торговцы кончились
    const p = players[nextId];
    const minBid = Math.max(auction.highBid + step, Math.ceil(price / 10));
    const canBid = p.money >= minBid;
    const v = await choose({
      title: 'АУКЦИОН', titleColor: '#b45309', titleTextColor: '#ffffff',
      askSeat: nextId,
      view: {
        kind: 'auction', lot: cell.name, color: cell.color, price, highBid: auction.highBid, highBy: auction.highBy,
        asked: nextId, minBid, canBid, order: order.slice(), out: [...out],
      },
      lines: [
        { t: cell.name + ' — цена ' + fmt(price), color: '#fde68a' },
        { t: auction.highBy === null ? 'Ставок пока нет.' : `Лидер: ${players[auction.highBy].name} — ${fmt(auction.highBid)}.`, color: '#e2e8f0' },
        { t: `${p.name}, ваша ставка: ${canBid ? fmt(minBid) : 'не хватает денег'}`, color: canBid ? '#86efac' : '#fca5a5' },
      ],
      lineSize: 28, lineH: 38, btnH: 88,
      botInfo: { kind: 'auction', price, highBid: auction.highBid, minBid },
      buttons: [
        { label: canBid ? `Ставка ${fmt(minBid)}` : 'Ставка недоступна', value: 'bid', fill: canBid ? '#16a34a' : '#25334f', color: '#ffffff', disabled: !canBid },
        { label: 'Пас', value: 'pass', fill: '#334155', color: '#e2e8f0' },
      ],
    });
    if (gameOver) break;
    if (v === 'bid' && p.money >= minBid) {
      auction.highBid = minBid;
      auction.highBy = nextId;
      addLog(`${p.name} ставит ${fmt(minBid)} за «${cell.name}».`, '#93c5fd');
    } else {
      out.add(nextId);
      addLog(`${p.name} пасует.`, '#94a3b8');
    }
    invalidate();
  }

  const winId = auction.highBy;
  const bid = auction.highBid;
  auction = null;
  const winner = winId !== null ? players[winId] : null;
  if (winner && !winner.bankrupt && bid > 0) {
    winner.money -= bid;
    cell.owner = winner.id;
    addLog(`${winner.name} выигрывает торги за «${cell.name}» (${fmt(bid)}).`, '#86efac');
    fxToast(`${winner.name}: «${cell.name}»`, winner.color);
    if (!winner.bot) achUnlock('auction');
    updateUI();
    return winner;
  }
  addLog(`Никто не купил «${cell.name}» — объект остаётся у банка.`, '#94a3b8');
  updateUI();
  return null;
}
