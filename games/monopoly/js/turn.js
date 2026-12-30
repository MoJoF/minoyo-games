/* ============================================================================
   МОНОПОЛИЯ — ход партии: выкладка, бросок, карточки, окна, инфо клетки
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD, GROUPS_IDX } from './data.js';
import { fmt, sleep, sp } from './engine.js';
import { titleBg, titleFg } from './modals.js';
import { Sfx } from './audio.js';
import { addLog, bankrupt, calcRent, canBuild, canMortgage, canSell, canUnmortgage, cellOwner, checkMonopoly, countProps, cur, drawCard, houseCost, mortgageValue, ownsGroup, pay, sendToJail, taxAmount, unmortgageCost, walkForward } from './rules.js';
import { achGameEnd, achUnlock } from './achv.js';
import { fxConfettiBurst, fxFloat, fxToast } from './fx.js';
import { touchTimer } from './bots.js';
import { startAuction } from './auction.js';
import { openTrade } from './trade.js';
import { openSetup } from './setup.js';
import { controlsSeat, netSend } from './net.js';
import { invalidate, updateUI } from './state.js';
import { cellView, deedView } from './popups.js';
/* ---------------------------- landing ---------------------------- */
export function rentLines(c) {
  if (c.type === 'prop') {
    const r = c.rents;
    return [
      { t: `Цена: ${c.price} $ · Дом: ${c.house} $`, color: '#fde68a' },
      { t: `Аренда: ${r[0]} $`, color: '#e2e8f0' },
      { t: `С 1 домом: ${r[1]} $`, color: '#e2e8f0' },
      { t: `С 2 домами: ${r[2]} $`, color: '#e2e8f0' },
      { t: `С 3 домами: ${r[3]} $`, color: '#e2e8f0' },
      { t: `С 4 домами: ${r[4]} $`, color: '#e2e8f0' },
      { t: `С отелем: ${r[5]} $`, color: '#e2e8f0' },
    ];
  }
  if (c.type === 'rail') {
    return [
      { t: 'Цена: 200 $', color: '#fde68a' },
      { t: 'Аренда: 25 $ — 1 аэропорт', color: '#e2e8f0' },
      { t: '50 $ — 2 аэропорта', color: '#e2e8f0' },
      { t: '100 $ — 3 аэропорта', color: '#e2e8f0' },
      { t: '200 $ — 4 аэропорта', color: '#e2e8f0' },
    ];
  }
  return [
    { t: 'Цена: 150 $', color: '#fde68a' },
    { t: 'Аренда: 4 × сумма кубиков', color: '#e2e8f0' },
    { t: 'Если оба предприятия у одного владельца — 10 × сумма кубиков', color: '#e2e8f0' },
  ];
}

export function buySpec(c, p) {
  return {
    title: c.name, titleColor: titleBg(c), titleTextColor: titleFg(c),
    lines: rentLines(c), lineSize: 30, lineH: 40, btnH: 92,
    botInfo: { kind: 'buy', price: c.price, group: c.group },
    view: deedView(BOARD.indexOf(c), p),
    buttons: [
      { label: `Купить за ${c.price} $`, value: 'buy', fill: '#16a34a', color: '#ffffff' },
      { label: 'Пропустить', value: 'pass', fill: '#334155', color: '#e2e8f0' },
    ],
  };
}

export async function landOnProperty(p, c, opts) {
  const owner = cellOwner(c);
  if (!owner) {
    addLog(`${p.name} попадает на «${c.name}» (цена ${c.price} $).`, '#cbd5e1');
    let v = null;
    if (p.money >= c.price) {
      v = await choose(buySpec(c, p));
      if (v === 'buy' && p.money >= c.price) {
        p.money -= c.price;
        c.owner = p.id;
        addLog(`${p.name} покупает «${c.name}» за ${c.price} $.`, '#86efac');
        if (tokenVisual[p.id]) fxFloat('-' + c.price + ' $', tokenVisual[p.id].x, tokenVisual[p.id].y - 28, '#fcd34d');
        checkMonopoly(p);
        return;
      }
    } else {
      addLog(`У ${p.name} не хватает денег на покупку «${c.name}».`, '#fcd34d');
    }
    /* отказ или нет денег — объект уходит с аукциона */
    if (!p.bankrupt && !gameOver) {
      addLog(`${p.name} ${v === 'buy' ? 'передумал' : 'не покупает'} «${c.name}» — начинаются торги.`, '#94a3b8');
      await startAuction(c, 'decline');
    }
  } else if (owner.id === p.id) {
    addLog(`${p.name} останавливается на своей собственности «${c.name}».`, '#cbd5e1');
  } else if (c.mort) {
    addLog(`«${c.name}» в ипотеке — аренда не платится.`, '#94a3b8');
  } else {
    const rent = calcRent(c, opts.diceSum !== undefined ? opts.diceSum : (dice[0] + dice[1]), Object.assign({ payer: p }, opts));
    addLog(`${p.name} платит аренду ${rent} $ (${owner.name}) за «${c.name}».`, '#fca5a5');
    await pay(p, rent, owner);
  }
}

export async function resolveCell(p, opts = {}) {
  const c = BOARD[p.pos];
  switch (c.type) {
    case 'go': addLog(`${p.name} останавливается на «Старте».`, '#cbd5e1'); break;
    case 'jail': addLog(`${p.name} просто посещает тюрьму.`, '#cbd5e1'); break;
    case 'parking': addLog(`${p.name} отдыхает на бесплатной стоянке.`, '#cbd5e1'); break;
    case 'gotojail':
      addLog(`${p.name} отправляется в тюрьму!`, '#f87171');
      await sendToJail(p);
      break;
    case 'tax':
      addLog(`${p.name} платит налог «${c.name}»: ${taxAmount(c)} $.`, '#fca5a5');
      await pay(p, taxAmount(c), null);
      break;
    case 'chance': await drawCard(p, 'chance'); break;
    case 'chest': await drawCard(p, 'chest'); break;
    case 'prop': case 'rail': case 'util': await landOnProperty(p, c, opts); break;
  }
  updateUI();
}

export async function movePlayer(p, steps) {
  const passed = p.pos + steps >= BOARD.length;
  await walkForward(p, steps);
  if (passed) {
    p.money += goBonus;
    addLog(`${p.name} проходит «Старт» и получает ${goBonus} $.`, '#86efac');
    if (tokenVisual[p.id]) fxFloat('+' + goBonus + ' $', tokenVisual[p.id].x, tokenVisual[p.id].y - 28, '#86efac');
    updateUI();
    await sleep(220 * sp());
  }
  await resolveCell(p, { diceSum: dice[0] + dice[1] });
}

/* ---------------------------- turn flow ---------------------------- */
export async function rollDiceAnim() {
  Sfx.dice();
  diceAnim.active = true;
  for (let i = 0; i < 12; i++) {
    diceAnim.a = 1 + Math.floor(Math.random() * 6);
    diceAnim.b = 1 + Math.floor(Math.random() * 6);
    diceAnim.rot = Math.random() * 26 - 13;
    invalidate();
    await sleep(55 * sp());
  }
  diceAnim.active = false;
  invalidate();
}

export async function doRoll() {
  const p = cur();
  if (!p || phase !== 'roll' || p.bankrupt) return;
  const inJailStart = p.jail;
  jailedThisTurn = false;

  const d1 = (testDice ? testDice[0] : 1 + Math.floor(Math.random() * 6));
  const d2 = (testDice ? testDice[1] : 1 + Math.floor(Math.random() * 6));
  testDice = null;
  await rollDiceAnim();
  dice = [d1, d2];
  const sum = d1 + d2, isDbl = d1 === d2;
  addLog(`${p.name} бросает кубы: ${d1} + ${d2} = ${sum}${isDbl ? ' — дубль!' : ''}`, '#e2e8f0');
  updateUI();
  await sleep(280 * sp());

  if (inJailStart) {
    if (isDbl) {
      p.jail = false; p.jailTurns = 0;
      addLog(`${p.name} выбрасывает дубль и выходит из тюрьмы!`, '#86efac');
      await movePlayer(p, sum);
    } else {
      p.jailTurns++;
      if (p.jailTurns >= 3) {
        addLog(`${p.name} третий раз не выбрасывает дубль и обязан заплатить штраф 50 $.`, '#fca5a5');
        const ok = await pay(p, 50, null);
        if (ok && !p.bankrupt) {
          p.jail = false; p.jailTurns = 0;
          await movePlayer(p, sum);
        }
      } else {
        addLog(`${p.name} остаётся в тюрьме (попытка ${p.jailTurns} из 3).`, '#fcd34d');
      }
    }
    phase = 'end';
    updateUI();
    return;
  }

  if (isDbl) {
    doublesCount++;
    if (doublesCount >= 3) {
      addLog(`Три дубля подряд! ${p.name} отправляется в тюрьму.`, '#f87171');
      if (!p.bot) achUnlock('doubles');
      await sendToJail(p);
      phase = 'end';
      updateUI();
      return;
    }
    /* безумный режим: дубль приносит бонус */
    if (gameMode === 'crazy') {
      p.money += 50;
      addLog(`${p.name} получает бонус за дубль: 50 $.`, '#86efac');
    }
  } else {
    doublesCount = 0;
  }

  await movePlayer(p, sum);
  if (p.bankrupt || gameOver) { updateUI(); return; }
  if (isDbl && !jailedThisTurn) phase = 'roll';
  else { phase = 'end'; if (jailedThisTurn) doublesCount = 0; }
  updateUI();
}

export function advanceTurn() {
  if (gameOver) return;
  let n = current;
  for (let k = 0; k < players.length; k++) {
    n = (n + 1) % players.length;
    if (!players[n].bankrupt) { current = n; break; }
  }
  doublesCount = 0; jailedThisTurn = false; dice = [0, 0]; phase = 'roll';
  turnCount++;
  /* безумный режим: каждые полный круг +25 % к арендам */
  if (gameMode === 'crazy' && players.length && turnCount % players.length === 0) {
    crazyMult = Math.round((crazyMult + 0.25) * 100) / 100;
    addLog(`Инфляция! Аренды выросли ещё на 25 % (сейчас ×${crazyMult}).`, '#f472b6');
    fxToast(`Инфляция: аренды ×${crazyMult}`, '#f472b6');
  }
  /* быстрый режим: победа по сумме (2 500 $) или по итогам 12 кругов */
  if (gameMode === 'quick' && !gameOver) {
    const rich = players.some(q => !q.bankrupt && q.money >= 2500);
    const long = players.length && turnCount >= players.length * 12;
    if (rich || long) {
      gameOver = true; phase = 'over';
      addLog(rich ? 'Кто-то набрал 2 500 $ — быстрая партия окончена!' : 'Прошло 12 кругов — считаем состояния!', '#fde68a');
    }
  }
  addLog(`Ход игрока: ${players[current].name}`, '#fde68a');
  touchTimer();
  updateUI();
}

export async function doEndTurn() {
  if (phase !== 'end') return;
  advanceTurn();
}

export async function doPayFine() {
  const p = cur();
  if (!p || !p.jail || phase !== 'roll') return;
  const ok = await pay(p, 50, null);
  if (ok && !p.bankrupt) {
    p.jail = false; p.jailTurns = 0;
    addLog(`${p.name} платит штраф 50 $ и выходит из тюрьмы.`, '#86efac');
  }
  updateUI();
}

export async function doUseCard() {
  const p = cur();
  if (!p || !p.jail || phase !== 'roll' || p.outCards <= 0) return;
  p.outCards--; p.jail = false; p.jailTurns = 0;
  addLog(`${p.name} использует карту «Выход из тюрьмы бесплатно».`, '#c4b5fd');
  updateUI();
}

/* ---------------------------- modals flow ---------------------------- */
export function choose(spec) {
  return new Promise(resolve => {
    activeModal = { type: 'choice', spec, resolve, id: ++modalSeq, local: !!spec.local, askSeat: spec.askSeat != null ? spec.askSeat : null, t0: 0 };
    invalidate();
  });
}
export function resolveModal(v) {
  if (!activeModal || activeModal.type !== 'choice') return;
  const m = activeModal;
  if (m.remote) {
    /* сетевой гость: ответ уходит хосту, окно закроет его снимок состояния */
    netSend({ t: 'intent', k: 'modal', v: { id: m.id, value: v } });
    return;
  }
  activeModal = null;
  invalidate();
  if (m.resolve) m.resolve(v);
}
export function closeModal() { activeModal = null; invalidate(); }

export async function handleGameOver() {
  gameOver = true; phase = 'over'; busy = true;
  updateUI();
  await sleep(420 * sp());
  fxConfettiBurst();
  const alive = players.filter(q => !q.bankrupt);
  /* победитель — богатейший из оставшихся (в быстром режиме — по состоянию) */
  let w = alive.slice().sort((a, b) => b.money - a.money)[0] || players[0];
  if (teams && w) {
    /* командная победа: лучший игрок выигравшей команды */
    const mates = players.filter(q => q.team === w.team);
    w = mates.slice().sort((a, b) => b.money - a.money)[0] || w;
  }
  const props = w ? countProps(w) : 0;
  achGameEnd(w, { mode: gameMode, teams, anyBankrupt: players.some(q => q.bankrupt) });
  const title = teams ? (w ? `КОМАНДА ${w.team + 1} ПОБЕДИЛА!` : 'ПОБЕДА!') : 'ПОБЕДА!';
  const buttons = [{ label: 'Новая игра', value: 'ok', fill: 'grad:gold', color: '#1f2937', stroke: 'rgba(255,255,255,.4)' }];
  if (net.role === 'host' && net.started) buttons.push({ label: 'Реванш с теми же игроками', value: 'rematch', fill: '#0f766e', color: '#ffffff', stroke: 'rgba(255,255,255,.3)' });
  /* таблица итогов: победитель, затем по деньгам, банкроты в конце */
  const rows = players.slice()
    .sort((a, b) => (b === w) - (a === w) || a.bankrupt - b.bankrupt || b.money - a.money)
    .map(q => ({ id: q.id, money: q.money, props: countProps(q), bankrupt: !!q.bankrupt }));
  const v = await choose({
    view: w ? { kind: 'gameover', winner: w.id, rows } : null,
    title, titleColor: '#f59e0b', titleTextColor: '#1f2937', stars: true, starColor: '#1f2937',
    lines: [
      { t: `Победитель — ${w ? w.name : '—'}!`, color: '#f8fafc' },
      { t: `Баланс: ${w ? fmt(w.money) : '—'}`, color: '#ffd166' },
      { t: `Объектов в собственности: ${props}`, color: '#cbd5e1' },
    ],
    lineSize: 34, lineH: 46, btnH: 96,
    buttons, hostOnly: true,
  });
  if (v === 'rematch' && net.role === 'host' && net.started) {
    busy = false;
    netSend({ t: 'start', names: players.map(p => p.name) });
    return;
  }
  openSetup();
}

export function run(fn) {
  if (net.role === 'guest') return;            /* гость не считает партию локально */
  if (busy || gameOver || phase === 'setup' || phase === 'over') return;
  busy = true;
  updateUI();
  Promise.resolve().then(fn).catch(err => console.error(err)).finally(async () => {
    if (gameOver) { await handleGameOver(); return; }
    if (phase === 'setup' || phase === 'over') { busy = false; updateUI(); return; }
    if (players[current] && players[current].bankrupt) {
      busy = false;
      advanceTurn();
      return;
    }
    busy = false;
    touchTimer();
    updateUI();
  });
}

export function onAction(v) {
  if (net.role === 'guest') { netSend({ t: 'intent', k: 'action', v }); return; }
  if (v === 'roll') run(doRoll);
  else if (v === 'end') run(doEndTurn);
  else if (v === 'payfine') run(doPayFine);
  else if (v === 'usecard') run(doUseCard);
  else if (v === 'trade') openTrade();
}

/* ---------------------------- cell info modal ---------------------------- */
export function infoSpec(i, forTap) {
  const c = BOARD[i];
  const owner = cellOwner(c);
  const lines = [], btns = [];
  let hint = null;
  if (c.type === 'prop' || c.type === 'rail' || c.type === 'util') {
    lines.push.apply(lines, rentLines(c));
    if (c.mort) lines.push({ t: 'В ИПОТЕКЕ — аренда не платится', color: '#f472b6' });
    lines.push({ t: 'Владелец: ' + (owner ? owner.name : 'нет'), color: owner ? '#f8fafc' : '#94a3b8' });
    if (c.type === 'prop') {
      const ids = GROUPS_IDX[c.group];
      const own = owner ? ids.filter(j => BOARD[j].owner === owner.id).length : 0;
      const full = own === ids.length && ids.length > 1;
      lines.push({ t: `Улиц группы: ${own} из ${ids.length}${full && c.houses === 0 && !c.mort ? ' · аренда ×2' : ''}`, color: full ? '#86efac' : '#94a3b8' });
      if (c.houses > 0) lines.push({ t: c.houses === 5 ? 'Построен отель' : 'Построено домов: ' + c.houses, color: '#86efac' });
      if (forTap && owner && owner.id === current && controlsSeat(owner.id) && !owner.bankrupt && !gameOver) {
        const p = owner;
        if (ownsGroup(p, c.group) && c.houses < 5 && !c.mort && !canBuild(p, c)) {
          if (p.money < houseCost(c)) hint = { t: c.houses === 4 ? 'Не хватает денег на отель' : 'Не хватает денег на дом', color: '#fca5a5' };
          else hint = { t: 'Дома строятся равномерно', color: '#fcd34d' };
          lines.push(hint);
        }
        if (canBuild(p, c)) btns.push({ label: `${c.houses === 4 ? 'Построить отель' : 'Построить дом'} · ${houseCost(c)} $`, value: 'build', fill: '#16a34a', color: '#ffffff' });
        if (canSell(p, c)) btns.push({ label: `${c.houses === 5 ? 'Продать отель' : 'Продать дом'} · +${Math.floor(c.house / 2)} $`, value: 'sell', fill: '#b45309', color: '#ffffff' });
        if (canMortgage(p, c)) btns.push({ label: `Взять ипотеку · +${mortgageValue(c)} $`, value: 'mort', fill: '#7c3aed', color: '#ffffff' });
        if (c.mort && owner.id === current && controlsSeat(owner.id)) {
          btns.push({
            label: canUnmortgage(p, c) ? `Выкупить из ипотеки · ${unmortgageCost(c)} $` : `Выкуп из ипотеки · ${unmortgageCost(c)} $`,
            value: 'unmort', fill: canUnmortgage(p, c) ? '#0ea5e9' : '#25334f', color: canUnmortgage(p, c) ? '#ffffff' : '#64748b', disabled: !canUnmortgage(p, c),
          });
        }
      }
    } else if (c.type === 'rail') {
      const ids = GROUPS_IDX.rail, own = owner ? ids.filter(j => BOARD[j].owner === owner.id).length : 0;
      lines.push({ t: `Аэропортов у владельца: ${own} из ${ids.length}`, color: '#94a3b8' });
    } else {
      const ids = GROUPS_IDX.util, own = owner ? ids.filter(j => BOARD[j].owner === owner.id).length : 0;
      lines.push({ t: `Предприятий у владельца: ${own} из ${ids.length}`, color: '#94a3b8' });
    }
  } else {
    const infos = {
      go: [`Получайте ${goBonus} $ каждый раз, когда проходите «Старт».`],
      jail: ['Если вы не арестованы, клетка не действует.', 'В тюрьме бросайте кубы: дубль освобождает. Штраф — 50 $. После трёх неудачных попыток штраф обязателен.'],
      parking: ['Место отдыха. Здесь ничего не происходит.'],
      gotojail: ['Отправляйтесь в тюрьму. Ход заканчивается.'],
      chance: ['Возьмите карту «Шанс» и выполните указание.'],
      chest: ['Возьмите карту «Казна» и выполните указание.'],
      tax: [`Заплатите налог в банк: ${taxAmount(c)} $.`],
    };
    for (const t of (infos[c.type] || [])) lines.push({ t, color: '#cbd5e1' });
  }
  btns.push({ label: 'Закрыть', value: 'close', fill: '#334155', color: '#e2e8f0' });
  const view = c.price ? Object.assign(deedView(i), { hint }) : cellView(i);
  /* local: окно просмотра клетки не участвует в сетевой синхронизации */
  return { title: c.name, titleColor: titleBg(c), titleTextColor: titleFg(c), lines, buttons: btns, lineSize: 29, lineH: 38, local: true, view };
}

export async function openCellInfo(i) {
  if (activeModal || busy || gameOver || phase === 'setup' || phase === 'over' || diceAnim.active) return;
  while (true) {
    const p = cur(), c = BOARD[i];
    const v = await choose(infoSpec(i, true));
    if (v === 'build' && p && !p.bankrupt && canBuild(p, c)) {
      if (net.role === 'guest') { netSend({ t: 'intent', k: 'build', v: { cell: i } }); break; }
      p.money -= houseCost(c); c.houses++;
      addLog(`${p.name} строит ${c.houses === 5 ? 'отель' : 'дом'} на «${c.name}» (${houseCost(c)} $).`, '#86efac');
      if (c.houses >= 5) achUnlock('hotel');
      checkMonopoly(p);
      updateUI();
      continue;
    }
    if (v === 'sell' && p && !p.bankrupt && canSell(p, c)) {
      if (net.role === 'guest') { netSend({ t: 'intent', k: 'sell', v: { cell: i } }); break; }
      const wasHotel = c.houses === 5;
      c.houses--;
      const back = Math.floor(c.house / 2);
      p.money += back;
      addLog(`${p.name} продаёт ${wasHotel ? 'отель' : 'дом'} на «${c.name}» (+${back} $).`, '#fcd34d');
      updateUI();
      continue;
    }
    if (v === 'mort' && p && !p.bankrupt && canMortgage(p, c)) {
      if (net.role === 'guest') { netSend({ t: 'intent', k: 'mort', v: { cell: i } }); break; }
      c.mort = true;
      const got = mortgageValue(c);
      p.money += got;
      addLog(`${p.name} берёт ипотеку под «${c.name}» (+${got} $).`, '#c084fc');
      updateUI();
      continue;
    }
    if (v === 'unmort' && p && !p.bankrupt && canUnmortgage(p, c)) {
      if (net.role === 'guest') { netSend({ t: 'intent', k: 'unmort', v: { cell: i } }); break; }
      const cost = unmortgageCost(c);
      p.money -= cost;
      c.mort = false;
      addLog(`${p.name} выкупает «${c.name}» из ипотеки (${cost} $).`, '#86efac');
      updateUI();
      continue;
    }
    break;
  }
}

