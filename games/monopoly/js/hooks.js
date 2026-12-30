/* ============================================================================
   МОНОПОЛИЯ — отладочные хуки (window.__mono)
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD } from './data.js';
import { canvas } from './engine.js';
import { flushDraw } from './render.js';
import { Lofi, Sfx } from './audio.js';
import { addLog, bankrupt, canMortgage, mortgageValue, syncTokens } from './rules.js';
import { doRoll, resolveModal, run } from './turn.js';
import { startAuction } from './auction.js';
import { openTrade, tradeAct, tradeOffer } from './trade.js';
import { achLoad } from './achv.js';
import { netSend, serverUrl } from './net.js';
import { invalidate } from './state.js';
/* ---------------------------- debug / test hooks ---------------------------- */
window.__mono = {
  state: () => ({
    players: players.map(p => ({ id: p.id, name: p.name, money: p.money, pos: p.pos, jail: p.jail, jailTurns: p.jailTurns, outCards: p.outCards, bankrupt: p.bankrupt, bot: !!p.bot, skin: p.skin | 0, team: p.team })),
    current, phase, busy, gameOver, dice: dice.slice(), doublesCount,
    modal: activeModal ? (activeModal.type === 'choice' ? 'choice' : activeModal.type) : null,
    cells: BOARD.map(c => ({ owner: c.owner, houses: c.houses, mort: !!c.mort })),
    mode: gameMode, teams: !!teams, crazyMult, turnCount, goBonus,
    auction: auction ? { cell: auction.cell, highBid: auction.highBid, highBy: auction.highBy } : null,
    debt: debt ? { payer: debt.payer, amount: debt.amount, creditor: debt.creditor } : null,
    timer: turnDeadline ? Math.max(0, turnDeadline - performance.now()) : 0,
  }),
  layout: () => ({ vbW: VW, vbH: VH, kind: L.kind, panelMode: L.panelMode, scale, offX, offY, W, H }),
  log: () => logLines.map(l => l.t),
  audio: () => ({ musicOn, running: Lofi.isRunning(), state: Lofi.state(), step: Lofi.step() }),
  sfx: () => ({ ...Sfx.counts(), state: Sfx.state() }),
  names: () => setupNames.slice(),
  net: () => ({
    role: net.role, code: net.code, seat: net.seat, started: net.started, conn: net.conn, err: net.err,
    name: net.name, joinCode: net.joinCode, mode: activeModal && activeModal.type === 'net' ? activeModal.mode : null,
    url: serverUrl(), roster: net.roster.map(p => ({ seat: p.seat, name: p.name, connected: p.connected })),
  }),
  hits: () => { flushDraw(); return hitAreas.map(h => ({ act: h.act, value: h.value, x: h.x, y: h.y, w: h.w, h: h.h })); },
  acts: () => { flushDraw(); return hitAreas.filter(h => h.act === 'action').map(h => h.value); },
  modalValues: () => { flushDraw(); return hitAreas.filter(h => h.act === 'modalValue').map(h => h.value); },
  spec: () => {
    if (!activeModal) return null;
    if (activeModal.type === 'choice') return activeModal.spec;
    if (activeModal.type === 'net') return { type: 'net', mode: activeModal.mode, err: activeModal.errText || null };
    if (activeModal.type === 'trade') return { type: 'trade' };
    if (activeModal.type === 'debt') return { type: 'debt' };
    if (activeModal.type === 'achv') return { type: 'achv' };
    return { type: 'setup', count: activeModal.count };
  },
};
if (window.__MONO_TEST) {
  window.__mono.test = {
    player(i, patch) { Object.assign(players[i], patch); syncTokens(); },
    roll(d1, d2) {
      if (net.role === 'guest') { netSend({ t: 'intent', k: 'action', v: 'roll' }); return; }
      testDice = [d1, d2]; run(doRoll);
    },
    /* задать кубы для СЛЕДУЮЩЕГО броска (используется хостом в сетевом тесте) */
    fix(d1, d2) { testDice = [d1, d2]; },
    answer(v) { resolveModal(v); },
    name(i, v) { setupNames[i] = v; invalidate(); },
    setNet(k, v) { net[k] = v; invalidate(); },
    waitIdle() {
      const t0 = performance.now();
      return new Promise(res => {
        (function poll() {
          const idle = !busy && !diceAnim.active && (!activeModal || activeModal.type === 'setup');
          if (idle || performance.now() - t0 > 30000) return res(!idle);
          setTimeout(poll, 25);
        })();
      });
    },
    cell(i, patch) { Object.assign(BOARD[i], patch); invalidate(); },
    state(patch) {
      if ('current' in patch) current = patch.current;
      if ('phase' in patch) phase = patch.phase;
      if ('doublesCount' in patch) doublesCount = patch.doublesCount;
      if ('dice' in patch) dice = patch.dice;
      invalidate();
    },
    log(text, color) { addLog(text, color); },
    sync() { syncTokens(); },
    hit(act, value) {
      flushDraw();
      for (let i = hitAreas.length - 1; i >= 0; i--) {
        const h = hitAreas[i];
        if (h.act === act && (value === undefined || String(h.value) === String(value))) return h;
      }
      return null;
    },
    click(act, value) {
      const h = this.hit(act, value);
      if (!h) return false;
      const r = canvas.getBoundingClientRect();
      const cx = r.left + offX + (h.x + h.w / 2) * scale, cy = r.top + offY + (h.y + h.h / 2) * scale;
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: cx, clientY: cy, view: window }));
      return true;
    },
    coords(act, value) {
      const h = this.hit(act, value);
      if (!h) return null;
      const r = canvas.getBoundingClientRect();
      return { x: r.left + offX + (h.x + h.w / 2) * scale, y: r.top + offY + (h.y + h.h / 2) * scale };
    },
    /* режимы и боты */
    mode(m) { gameMode = m; invalidate(); },
    bot(i, v) { setupBots[i] = v !== false; invalidate(); },
    teamsOn(v) { teams = !!v; invalidate(); },
    skin(i, v) { setupSkins[i] = v | 0; invalidate(); },
    timerOff() { timerOn = false; turnDeadline = 0; invalidate(); },
    /* аукцион и обмен */
    auction(i) { return startAuction(BOARD[i], 'test'); },
    tradeOpen() { openTrade(); },
    tradeAct(v) { tradeAct(v); },
    tradeOffer() { return tradeOffer(); },
    tradePick(side, cell) { tradeAct(side + ':' + cell); },
    /* ипотека */
    mort(i) {
      const c = BOARD[i], p = players[current];
      if (c && p && canMortgage(p, c)) { c.mort = true; p.money += mortgageValue(c); invalidate(); return true; }
      return false;
    },
    /* профиль */
    achv() { return JSON.parse(JSON.stringify(achLoad())); },
  };
}

