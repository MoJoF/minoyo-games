/* ============================================================================
   МОНОПОЛИЯ — боты-соперники и таймер хода
   Боты играют за своих игроков: бросают кубы, покупают, торгуются, строят.
   Таймер хода гасит долгие раздумья (включается в сети, с ботами, в быстрой партии).
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD, GROUPS_IDX } from './data.js';
import { addLog, canBuild, houseCost } from './rules.js';
import { debtTimeout } from './debt.js';
import { doEndTurn, doPayFine, doRoll, onAction, resolveModal, run } from './turn.js';
import { invalidate, updateUI } from './state.js';

export const TURN_MS = 45000;      // время на решение (быстрая партия живёт быстрее)
let botPause = 0;                  // пауза между действиями бота, мс

/* ---------------------------- таймер хода ---------------------------- */
export function touchTimer() {
  turnDeadline = timerOn ? performance.now() + (gameMode === 'quick' ? 30000 : TURN_MS) : 0;
  invalidate();
}

/* авто-действие: человек не успел — игра идёт дальше */
function autoAct() {
  turnDeadline = 0;
  if (activeModal && activeModal.type === 'choice') {
    const btns = activeModal.spec.buttons || [];
    const pri = ['pass', 'trade-no', 'no', 'ok', 'close'];
    let pick = null;
    for (const v of pri) { const b = btns.find(x => x.value === v && !x.disabled); if (b) { pick = b.value; break; } }
    if (pick === null) { const b = btns.filter(x => !x.disabled).pop(); pick = b ? b.value : 'ok'; }
    addLog('Время вышло — выбрано действие по умолчанию.', '#fcd34d');
    resolveModal(pick);
    return;
  }
  /* окно нехватки денег: время вышло — имущество распродано автоматически */
  if (debt && !debt.remote) { debtTimeout(); return; }
  if (busy || diceAnim.active || activeModal) return;
  const p = players[current];
  if (!p || p.bankrupt) return;
  if (phase === 'roll') run(doRoll);
  else if (phase === 'end') run(doEndTurn);
}

/* ---------------------------- решения бота ---------------------------- */
function botAnswer(p, spec) {
  const info = spec.botInfo || {};
  const btns = spec.buttons || [];
  const has = v => btns.some(b => b.value === v && !b.disabled);

  if (info.kind === 'auction') {
    /* ценность объекта: цена + бонус за завершение группы */
    let value = info.price * (p.money > 900 ? 1.3 : 0.9);
    if (info.group && GROUPS_IDX[info.group]) {
      const own = GROUPS_IDX[info.group].filter(i => BOARD[i].owner === p.id).length;
      if (own >= (GROUPS_IDX[info.group].length - 1)) value *= 1.35;
    }
    return (has('bid') && info.minBid <= value && p.money - info.minBid >= 120) ? 'bid' : 'pass';
  }

  if (info.kind === 'trade') {
    const o = info.offer || { give: { money: 0, cells: [] }, get: { money: 0, cells: [] } };
    const val = ids => (ids || []).reduce((s, i) => s + (BOARD[i] ? BOARD[i].price : 0), 0);
    /* отвечает партнёр (to): он получает give и отдаёт get */
    const gain = val(o.give.cells) + o.give.money, lose = val(o.get.cells) + o.get.money;
    return (has('trade-yes') && gain - lose >= 60) ? 'trade-yes' : 'trade-no';
  }

  if (info.kind === 'buy') {
    if (!has('buy')) return has('pass') ? 'pass' : 'ok';
    const price = info.price || 100;
    let want = price * (p.money > 700 ? 1.45 : 0.95);
    if (info.group && GROUPS_IDX[info.group]) {
      const own = GROUPS_IDX[info.group].filter(i => BOARD[i].owner === p.id).length;
      if (own >= (GROUPS_IDX[info.group].length - 1)) want *= 1.6;   /* закрыть группу */
    }
    return (p.money - price >= 120 && price <= want) ? 'buy' : 'pass';
  }

  if (info.kind === 'minigame') {
    const r = Math.random();
    const pick = r < 0.45 ? 'hi' : r < 0.9 ? 'lo' : 'seven';
    return has(pick) ? pick : (has('hi') ? 'hi' : 'ok');
  }

  /* обычные окна: «Понятно», выход из тюрьмы и т.п. */
  for (const v of ['ok', 'payfine', 'close', 'no']) if (has(v)) return v;
  const b = btns.find(x => !x.disabled);
  return b ? b.value : 'ok';
}

/* постройка перед завершением хода: один дом за раз, с резервом денег */
function botTryBuild(p) {
  for (const c of BOARD) {
    if (canBuild(p, c) && p.money >= houseCost(c) + 280) {
      p.money -= houseCost(c);
      c.houses++;
      addLog(`${p.name} строит ${c.houses === 5 ? 'отель' : 'дом'} на «${c.name}» (${houseCost(c)} $).`, '#86efac');
      updateUI();
      return true;
    }
  }
  return false;
}

/* ---------------------------- watchdog ---------------------------- */
export function botTick() {
  if (net.role === 'guest') return;                 /* партию ведёт хост */
  const now = performance.now();

  if (timerOn && turnDeadline && now > turnDeadline && !gameOver && phase !== 'setup' && phase !== 'over') {
    autoAct();
    return;
  }
  if (gameOver || phase === 'setup' || phase === 'over') return;

  /* окно, которое ждёт ответа бота */
  if (activeModal && activeModal.type === 'choice') {
    const target = activeModal.askSeat != null ? activeModal.askSeat : current;
    const p = players[target];
    if (p && p.bot) {
      if (!activeModal.t0) activeModal.t0 = now;
      if (now - activeModal.t0 > 850) {
        activeModal.t0 = Infinity;
        const v = botAnswer(p, activeModal.spec);
        if (!gameOver) resolveModal(v);
      }
    }
    return;
  }
  if (activeModal || busy || diceAnim.active) return;

  const p = players[current];
  if (!p || !p.bot || p.bankrupt) return;
  if (now < botPause) return;

  if (phase === 'roll') {
    botPause = now + 950;
    if (p.jail) {
      /* из тюрьмы: платим штраф при запасе денег, иначе пробуем дубль */
      run(p.money > 550 ? doPayFine : doRoll);
    } else {
      run(doRoll);
    }
  } else if (phase === 'end') {
    if (botTryBuild(p)) { botPause = now + 750; return; }
    botPause = now + 700;
    run(doEndTurn);
  }
}

/* боты стартуют сами: вызывается из main.js по таймеру */
export function startBotWatch() {
  setInterval(botTick, 450);
}
