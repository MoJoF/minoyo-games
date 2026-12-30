/* ============================================================================
   МОНОПОЛИЯ — правила: аренда, постройка, оплата, банкротство, анимации и ходьба
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD, CHANCE, CHEST, GROUPS_IDX } from './data.js';
import { clamp, sp, tokenXY } from './engine.js';
import { Sfx } from './audio.js';
import { choose, resolveCell } from './turn.js';
import { openDebtModal } from './debt.js';
import { fxFloat, fxToast } from './fx.js';
import { achUnlock } from './achv.js';
import { invalidate, updateUI } from './state.js';
/* ---------------------------- rules helpers ---------------------------- */
export const cur = () => players[current];
export function cellOwner(c) { return (c.owner === null || c.owner === undefined) ? null : (players[c.owner] || null); }
export function ownsGroup(p, group) { return (GROUPS_IDX[group] || []).every(i => BOARD[i].owner === p.id); }
export function countProps(p) { let n = 0; for (const c of BOARD) if (c.owner === p.id) n++; return n; }

/* «Магнат»: игрок собрал все улицы группы */
export function checkMonopoly(p) {
  if (!p || p.bankrupt) return;
  for (const g of Object.keys(GROUPS_IDX)) {
    const ids = GROUPS_IDX[g];
    if (ids.length > 1 && ids.every(i => BOARD[i].owner === p.id)) {
      if (!p.bot) achUnlock('monopoly');
      return;
    }
  }
}

/* стоимость дома с учётом сезонной скидки (весна: −25 $) */
export const houseCost = c => Math.max(10, c.house - (seasonFx && seasonFx.id === 'spring' ? 25 : 0));
/* налог клетки с учётом режима и сезона */
export function taxAmount(c) {
  let a = c.amount;
  if (gameMode === 'crazy') a *= 2;
  if (seasonFx && seasonFx.id === 'autumn') a = Math.round(a * 0.75);
  return a;
}

export function calcRent(c, sum, opts = {}) {
  /* ипотека: пока объект в залоге, аренда не платится */
  if (c.mort) return 0;
  /* командная игра: внутри команды аренда не платится */
  if (teams && c.owner != null && opts.payer && players[c.owner] && players[c.owner].team === opts.payer.team) return 0;
  let r = 0;
  if (c.type === 'prop') {
    if (c.houses > 0) r = c.rents[c.houses];
    else {
      r = c.rents[0];
      if (ownsGroup(players[c.owner], c.group)) r *= 2;
    }
    /* лето: высокий сезон на жёлтых и зелёных улицах */
    if (seasonFx && seasonFx.id === 'summer' && (c.group === 'yellow' || c.group === 'green')) r = Math.round(r * 1.5);
  } else if (c.type === 'rail') {
    const cnt = (GROUPS_IDX.rail || []).filter(i => BOARD[i].owner === c.owner).length;
    r = 25 * Math.pow(2, cnt - 1);
    if (opts.doubleRent) r *= 2;
  } else if (c.type === 'util') {
    const cnt = (GROUPS_IDX.util || []).filter(i => BOARD[i].owner === c.owner).length;
    const mult = opts.utilTen ? 10 : (cnt >= 2 ? 10 : 4);
    r = sum * mult;
  }
  /* безумный режим: аренда растёт с течением партии */
  if (gameMode === 'crazy') r = Math.round(r * crazyMult);
  return r;
}

export function canBuild(p, c) {
  if (!p || !c || c.type !== 'prop' || c.owner !== p.id || p.bankrupt) return false;
  if (!ownsGroup(p, c.group)) return false;
  if (c.houses >= 5) return false;
  /* пока хотя бы одна улица группы в ипотеке — строить нельзя */
  if (GROUPS_IDX[c.group].some(i => BOARD[i].mort)) return false;
  const hs = GROUPS_IDX[c.group].map(i => BOARD[i].houses);
  if (c.houses !== Math.min.apply(null, hs)) return false;
  if (p.money < houseCost(c)) return false;
  return true;
}
export function canSell(p, c) {
  if (!p || !c || c.type !== 'prop' || c.owner !== p.id || c.houses <= 0) return false;
  const hs = GROUPS_IDX[c.group].map(i => BOARD[i].houses);
  return c.houses === Math.max.apply(null, hs);
}

/* ---------------------------- ипотека ---------------------------- */
export const mortgageValue = c => Math.floor(c.price / 2);
export const unmortgageCost = c => Math.ceil(mortgageValue(c) * 1.15);
export function canMortgage(p, c) {
  if (!p || !c || c.type !== 'prop' || c.owner !== p.id || p.bankrupt || c.mort) return false;
  /* под залог идёт только улица без домов; дома в группе сначала продаются */
  return GROUPS_IDX[c.group].every(i => BOARD[i].houses === 0);
}
export function canUnmortgage(p, c) {
  return !!(p && c && c.type === 'prop' && c.owner === p.id && c.mort && !p.bankrupt && p.money >= unmortgageCost(c));
}

export function autoLiquidate(p, need) {
  let guard = 0;
  while (p.money < need && guard++ < 200) {
    let best = null;
    for (const c of BOARD) {
      if (c.type === 'prop' && c.owner === p.id && c.houses > 0) {
        if (!best || c.houses > best.houses) best = c;
      }
    }
    if (!best) break;
    best.houses--;
    const back = Math.floor(best.house / 2);
    p.money += back;
    addLog(`${p.name}: дом на «${best.name}» продан банку (+${back} $).`, '#fcd34d');
  }
  /* домов не хватило — закладываем улицы (под залог уходит только свободная от домов) */
  while (p.money < need && guard++ < 200) {
    let best = null;
    for (const c of BOARD) {
      if (c.type === 'prop' && c.owner === p.id && !c.mort && canMortgage(p, c)) {
        if (!best || c.price > best.price) best = c;
      }
    }
    if (!best) break;
    best.mort = true;
    const got = mortgageValue(best);
    p.money += got;
    addLog(`${p.name} закладывает «${best.name}» (+${got} $).`, '#fcd34d');
  }
}

export async function pay(from, amount, to) {
  if (from.money < amount) {
    /* деньги кончились: для игрока открывается окно, где он сам выбирает, что
       продать (или предлагает обмен). Автопродажа осталась для ботов и для
       случая, когда игрок не успел ответить до конца таймера хода. */
    if (!from.bot && !gameOver && players.length > 1) {
      const v = await openDebtModal(from, amount, to);
      if (v !== 'pay') {
        await bankrupt(from, to);
        updateUI();
        return false;
      }
    } else {
      autoLiquidate(from, amount);
    }
  }
  if (from.money >= amount) {
    from.money -= amount;
    if (to && !to.bankrupt) to.money += amount;
    /* всплывающие суммы над фишками */
    if (tokenVisual[from.id]) fxFloat('-' + amount + ' $', tokenVisual[from.id].x, tokenVisual[from.id].y - 28, '#fca5a5');
    if (to && tokenVisual[to.id]) fxFloat('+' + amount + ' $', tokenVisual[to.id].x, tokenVisual[to.id].y - 28, '#86efac');
    updateUI();
    return true;
  }
  await bankrupt(from, to);
  updateUI();
  return false;
}

export async function bankrupt(p, creditor) {
  p.bankrupt = true;
  const rest = p.money;
  p.money = 0;
  p.jail = false; p.jailTurns = 0; p.outCards = 0;
  if (creditor && !creditor.bankrupt && creditor.id !== p.id) creditor.money += rest;
  const lost = [];
  for (const c of BOARD) {
    if (c.owner === p.id) {
      lost.push({ c, houses: c.houses, mort: c.mort });
      c.owner = null; c.houses = 0; c.mort = false;
    }
  }
  addLog(`${p.name} обанкротился и выбывает из игры!`, '#f87171');
  const alive = players.filter(q => !q.bankrupt);
  if (teams) {
    const teamAlive = new Set(alive.map(q => q.team));
    if (teamAlive.size <= 1) { gameOver = true; phase = 'over'; }
  } else if (alive.length <= 1) { gameOver = true; phase = 'over'; }
  invalidate();
  /* имущество банкрота не пропадает: каждая улица уходит с аукциона */
  if (!gameOver && lost.length) {
    addLog(`Имущество ${p.name} выставляется на аукцион.`, '#fcd34d');
    for (const item of lost) {
      if (gameOver) break;
      const { startAuction } = await import('./auction.js');
      await startAuction(item.c, 'bankrupt');
    }
  }
}

/* ---------------------------- log ---------------------------- */
export function addLog(text, color) {
  logLines.push({ t: text, c: color || '#cbd5e1' });
  if (logLines.length > 80) logLines.shift();
  invalidate();
}

/* ---------------------------- token animations ---------------------------- */
export const tokenAnimGen = [];   /* поколение анимации каждой фишки (для перехвата) */
export function animToken(pi, fromCell, toCell, ms, arc, fromPt) {
  const a = fromPt || tokenXY(pi, fromCell), b = tokenXY(pi, toCell);
  const gen = (tokenAnimGen[pi] = (tokenAnimGen[pi] || 0) + 1);
  return new Promise(res => {
    let done = false, rafId = 0, timerId = 0;
    const stop = () => {
      done = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    };
    const finish = () => {
      if (done) return;
      stop();
      if (tokenAnimGen[pi] === gen) { tokenVisual[pi] = { x: b.x, y: b.y }; invalidate(); }
      res();
    };
    const t0 = performance.now();
    function frame(t) {
      if (done) return;
      if (tokenAnimGen[pi] !== gen) { stop(); res(); return; }   /* вытеснена новой анимацией */
      const k = clamp((t - t0) / ms, 0, 1);
      const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      tokenVisual[pi] = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - Math.sin(Math.PI * k) * arc };
      invalidate();
      if (k < 1) rafId = requestAnimationFrame(frame); else finish();
    }
    rafId = requestAnimationFrame(frame);
    /* safety net: if animation frames are throttled, never hang the turn */
    timerId = setTimeout(finish, ms + Math.max(350, ms * 0.75));
  });
}
/* шаг по клетке: звук + прыжок на следующую клетку */
export const hop = (pi, fromCell, toCell, ms) => {
  Sfx.step();
  return animToken(pi, fromCell, toCell, ms, 14);
};
export const jump = (pi, fromCell, toCell, ms) => animToken(pi, fromCell, toCell, ms, 95);

export function syncTokens() {
  tokenVisual = players.map((p, i) => tokenXY(i, p.pos));
  invalidate();
}

/* ---------------------------- movement & cards ---------------------------- */
export async function walkForward(p, steps) {
  for (let s = 0; s < steps; s++) {
    const nxt = (p.pos + 1) % BOARD.length;
    await hop(p.id, p.pos, nxt, 165 * sp());
    p.pos = nxt;
  }
}

export async function sendToJail(p) {
  const old = p.pos;
  p.jail = true; p.jailTurns = 0; jailedThisTurn = true; doublesCount = 0;
  if (old !== 10) await jump(p.id, old, 10, 520 * sp());
  p.pos = 10;
  tokenVisual[p.id] = tokenXY(p.id, 10);
  updateUI();
}

export async function teleport(p, dest, opts = {}) {
  const old = p.pos;
  const passed = !!opts.collectGo && dest <= old;
  if (dest !== old) await jump(p.id, old, dest, 560 * sp());
  p.pos = dest;
  tokenVisual[p.id] = tokenXY(p.id, dest);
  if (passed) {
    p.money += goBonus;
    addLog(`${p.name} проходит «Старт» и получает ${goBonus} $.`, '#86efac');
    updateUI();
  }
  await resolveCell(p, opts.resolve || {});
}

export async function drawCard(p, kind) {
  const deck = kind === 'chance' ? CHANCE : CHEST;
  let idx = Math.floor(Math.random() * deck.length);
  if (deck.length > 1 && idx === lastCard[kind]) idx = (idx + 1) % deck.length;
  lastCard[kind] = idx;
  const card = deck[idx];
  addLog(`${kind === 'chance' ? 'Шанс' : 'Казна'}: ${card.t}`, kind === 'chance' ? '#fcd34d' : '#93c5fd');
  /* оформление карточки зависит от выбранного скина (классика / неон) */
  const neon = cardSkin === 1;
  await choose({
    view: { kind: 'card', deck: kind, text: card.t, fx: card.fx, player: p.id, neon },
    title: kind === 'chance' ? 'ШАНС' : 'КАЗНА',
    titleColor: neon ? (kind === 'chance' ? '#0f766e' : '#6d28d9') : (kind === 'chance' ? '#b45309' : '#1d4ed8'),
    lines: [{ t: card.t, color: '#f8fafc' }], lineSize: 34, lineH: 47, btnH: 96,
    buttons: [{ label: 'Понятно', value: 'ok', fill: neon ? (kind === 'chance' ? '#14b8a6' : '#8b5cf6') : (kind === 'chance' ? '#f59e0b' : '#3b82f6'), color: neon ? '#ffffff' : (kind === 'chance' ? '#1f2937' : '#ffffff') }],
  });
  if (p.bankrupt || gameOver) return;
  await applyCardEffect(p, card.fx);
  updateUI();
}

export async function applyCardEffect(p, fx) {
  switch (fx.type) {
    case 'money':
      if (fx.amount >= 0) {
        p.money += fx.amount;
        addLog(`${p.name} получает ${fx.amount} $.`, '#86efac');
      } else {
        addLog(`${p.name} платит ${-fx.amount} $.`, '#fca5a5');
        await pay(p, -fx.amount, null);
      }
      break;
    case 'jail':
      addLog(`${p.name} отправляется в тюрьму!`, '#f87171');
      await sendToJail(p);
      break;
    case 'back': {
      for (let s = 0; s < fx.n; s++) {
        const nxt = (p.pos + BOARD.length - 1) % BOARD.length;
        await hop(p.id, p.pos, nxt, 150 * sp());
        p.pos = nxt;
      }
      addLog(`${p.name} возвращается на ${fx.n} клетки назад — «${BOARD[p.pos].name}».`, '#cbd5e1');
      updateUI();
      if (!p.bankrupt && !gameOver) await resolveCell(p, { diceSum: (dice[0] || 0) + (dice[1] || 0) });
      break;
    }
    case 'move': {
      addLog(`${p.name} перемещается на «${BOARD[fx.to].name}».`, '#cbd5e1');
      await teleport(p, fx.to, { collectGo: true });
      break;
    }
    case 'rail':
    case 'util': {
      const type = fx.type === 'rail' ? 'rail' : 'util';
      let steps = 1;
      while (BOARD[(p.pos + steps) % BOARD.length].type !== type) steps++;
      const dest = (p.pos + steps) % BOARD.length;
      addLog(`${p.name} перемещается на «${BOARD[dest].name}».`, '#cbd5e1');
      const sum = (dice[0] || 0) + (dice[1] || 0);
      await teleport(p, dest, { collectGo: true, resolve: type === 'rail' ? { doubleRent: true, diceSum: sum } : { utilTen: true, diceSum: sum } });
      break;
    }
    case 'outcard':
      p.outCards++;
      addLog(`${p.name} получает карту «Выход из тюрьмы бесплатно».`, '#c4b5fd');
      break;
    case 'collectEach': {
      let got = 0;
      for (const q of players) {
        if (q.id !== p.id && !q.bankrupt) {
          const before = p.money;
          await pay(q, fx.amount, p);
          if (p.money > before) got += p.money - before;
        }
      }
      addLog(`${p.name} получает по ${fx.amount} $ с каждого игрока (всего ${got} $).`, '#86efac');
      break;
    }
    case 'payEach': {
      let paid = 0;
      for (const q of players) {
        if (q.id !== p.id && !q.bankrupt) {
          const before = q.money;
          await pay(p, fx.amount, q);
          if (q.money > before) paid += q.money - before;
        }
      }
      addLog(`${p.name} платит по ${fx.amount} $ каждому игроку (всего ${paid} $).`, '#fca5a5');
      break;
    }
    case 'minigame': {
      const stake = fx.stake || 50;
      const guess = await choose({
        view: { kind: 'bet', stake, pay: { lo: stake * 2, seven: stake * 3, hi: stake * 2 } },
        title: fx.title || 'СТАВКА', titleColor: '#7c3aed', titleTextColor: '#ffffff',
        lines: [
          { t: 'Угадайте сумму двух кубиков.', color: '#e2e8f0' },
          { t: `Ставка: ${stake} $. «Ровно 7» платит ×3, остальное — ×2.`, color: '#fde68a' },
        ],
        lineSize: 28, lineH: 38, btnH: 86,
        buttons: [
          { label: 'Больше 7', value: 'hi', fill: '#16a34a', color: '#ffffff' },
          { label: 'Ровно 7', value: 'seven', fill: '#f59e0b', color: '#1f2937' },
          { label: 'Меньше 7', value: 'lo', fill: '#3b82f6', color: '#ffffff' },
        ],
      });
      if (!guess || p.bankrupt || gameOver) break;
      const d1 = 1 + Math.floor(Math.random() * 6), d2 = 1 + Math.floor(Math.random() * 6);
      const sum = d1 + d2;
      const win = (guess === 'seven' && sum === 7) || (guess === 'hi' && sum > 7) || (guess === 'lo' && sum < 7);
      const mult = guess === 'seven' ? 3 : 2;
      const delta = win ? stake * mult : -stake;
      addLog(`${p.name}: бросок ${d1} + ${d2} = ${sum} — ${win ? `ставка сыграла (+${delta} $)` : `ставка проиграна (${delta} $)`}.`, win ? '#86efac' : '#fca5a5');
      if (win) {
        p.money += delta;
        achUnlock('gambler');
        fxToast(`Ставка сыграла: +${delta} $`, '#86efac');
      } else {
        await pay(p, stake, null);
      }
      await choose({
        view: { kind: 'result', d1, d2, win, delta, guess },
        title: win ? 'ВЫ ВЫИГРАЛИ!' : 'НЕ ПОВЕЗЛО', titleColor: win ? '#16a34a' : '#7c3aed', titleTextColor: '#ffffff',
        lines: [
          { t: `Кубы: ${d1} + ${d2} = ${sum}`, color: '#f8fafc' },
          { t: win ? `Выплата: ${delta} $` : `Ставка ${stake} $ осталась у банка.`, color: win ? '#86efac' : '#fca5a5' },
        ],
        lineSize: 30, lineH: 40, btnH: 90,
        buttons: [{ label: 'Понятно', value: 'ok', fill: win ? 'grad:gold' : '#334155', color: win ? '#1f2937' : '#ffffff' }],
      });
      break;
    }
    case 'repairs': {
      let houses = 0, hotels = 0;
      for (const c of BOARD) {
        if (c.type === 'prop' && c.owner === p.id) {
          if (c.houses === 5) hotels++; else houses += c.houses;
        }
      }
      const total = houses * fx.house + hotels * fx.hotel;
      if (total > 0) {
        addLog(`${p.name} платит за ремонт: ${houses} домов и ${hotels} отелей — ${total} $.`, '#fca5a5');
        await pay(p, total, null);
      } else addLog(`${p.name}: ремонт не требуется — домов нет.`, '#cbd5e1');
      break;
    }
  }
}

