/* ============================================================================
   МОНОПОЛИЯ — корневая отрисовка, ввод, resize и цикл кадров
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { canvas, cellGeo, computeLayout, ctx } from './engine.js';
import { drawLiveBoard, getBoardCache } from './board.js';
import { drawPanel } from './panel.js';
import { drawModalCard } from './modals.js';
import { Sfx, ensureMusic, toggleMusic } from './audio.js';
import { onAction, openCellInfo, resolveModal } from './turn.js';
import { confirmRestart, startGame } from './setup.js';
import { openField } from './field.js';
import { netAction, netOwnName, netRename, openNetModal, saveNetName } from './net.js';
import { openTrade, tradeAct } from './trade.js';
import { debtAct } from './debt.js';
import { achSave, skinsUnlocked } from './achv.js';
import { drawFxBoard, drawFxOverlay, fxTick } from './fx.js';
import { invalidate } from './state.js';
import { BOARD } from './data.js';
/* ---------------------------- root draw ---------------------------- */
export function draw() {
  const c = ctx;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const bg = c.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0b1322'); bg.addColorStop(0.5, '#15243f'); bg.addColorStop(1, '#0b1322');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);

  c.setTransform(DPR * scale, 0, 0, DPR * scale, DPR * offX, DPR * offY);
  hitAreas = [];

  const cache = getBoardCache();
  c.drawImage(cache, 0, 0, 1000, 1000);
  drawLiveBoard(c);
  for (let i = 0; i < BOARD.length; i++) {
    const g = cellGeo(i);
    hitAreas.push({ x: g.x, y: g.y, w: g.w, h: g.h, act: 'cell', value: i });
  }
  drawPanel(c);

  if (activeModal) {
    c.fillStyle = 'rgba(4,9,20,0.66)';
    c.fillRect(-offX / scale - 20, -offY / scale - 20, W / scale + 40, H / scale + 40);
    hitAreas.push({ x: -1e5, y: -1e5, w: 2e5, h: 2e5, act: 'modalBg', value: '' });
    drawModalCard(c);
  }
  /* эффекты: тосты и суммы над сценой, конфетти — поверх всего */
  drawFxBoard(c);
  drawFxOverlay(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
}

/* ---------------------------- input ---------------------------- */
export function flushDraw() { if (needsDraw) { draw(); needsDraw = false; } }
export function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left - offX) / scale, y: (e.clientY - r.top - offY) / scale };
}
export function findHit(p) {
  for (let i = hitAreas.length - 1; i >= 0; i--) {
    const h = hitAreas[i];
    if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) return h;
  }
  return null;
}
export function handleHit(h) {
  Sfx.click();
  switch (h.act) {
    case 'cell': openCellInfo(h.value); break;
    case 'action': onAction(h.value); break;
    case 'modalValue': resolveModal(h.value); break;
    case 'setupCount':
      if (activeModal && activeModal.type === 'setup') { ensureMusic(); activeModal.count = +h.value; invalidate(); }
      break;
    case 'setupMode':
      if (activeModal && activeModal.type === 'setup') { gameMode = h.value; invalidate(); }
      break;
    case 'setupTeams':
      if (activeModal && activeModal.type === 'setup') { teams = !teams; invalidate(); }
      break;
    case 'setupBot':
      if (activeModal && activeModal.type === 'setup') { setupBots[+h.value] = !setupBots[+h.value]; invalidate(); }
      break;
    case 'setupSkin':
      if (activeModal && activeModal.type === 'setup') {
        const sk = skinsUnlocked();
        setupSkins[+h.value] = ((setupSkins[+h.value] | 0) + 1) % sk;
        invalidate();
      }
      break;
    case 'achvOpen':
      if (activeModal && (activeModal.type === 'setup' || activeModal.type === 'achv')) {
        if (activeModal.type !== 'achv') activeModal = { type: 'achv', back: activeModal };
        invalidate();
      }
      break;
    case 'achvClose':
      if (activeModal && activeModal.type === 'achv') {
        activeModal = activeModal.back || { type: 'setup', count: lastCount };
        invalidate();
      }
      break;
    case 'skinCycle': {
      const sk = skinsUnlocked();
      for (let i = 0; i < setupSkins.length; i++) setupSkins[i] = ((setupSkins[i] | 0) + 1) % sk;
      invalidate();
      break;
    }
    case 'cardSkin':
      cardSkin = cardSkin ? 0 : 1;
      achSave();
      invalidate();
      break;
    case 'tradeAct':
      tradeAct(h.value);
      break;
    case 'debtAct':
      debtAct(h.value);
      break;
    case 'trade':
      openTrade();
      break;
    case 'setupStart':
      if (activeModal && activeModal.type === 'setup') { ensureMusic(); startGame(activeModal.count); }
      break;
    case 'setupName':
      if (activeModal && activeModal.type === 'setup') {
        ensureMusic();
        const idx = +h.value;
        openField(h, setupNames[idx] || '', {
          max: 16,
          onInput: v => { setupNames[idx] = v; invalidate(); },
          onClose: v => { setupNames[idx] = (v || '').trim() || ('Игрок ' + (idx + 1)); invalidate(); },
        });
      }
      break;
    case 'netOpen': openNetModal(); break;
    case 'net': netAction(h.value); break;
    case 'netCode':
      openField(h, net.joinCode, { max: 6, upper: true, onInput: v => { net.joinCode = v; invalidate(); } });
      break;
    case 'netName':
      openField(h, net.name, {
        max: 16,
        onInput: v => { net.name = v; invalidate(); },
        onClose: v => {
          const name = (v || '').trim();
          if (name) saveNetName(name); else net.name = 'Игрок';
          invalidate();
        },
      });
      break;
    case 'netRename':
      openField({ x: h.x, y: h.y, w: h.w, h: Math.min(h.h, 60) }, netOwnName(), { max: 16, onClose: netRename });
      break;
    case 'restart': confirmRestart(); break;
    case 'music': toggleMusic(); break;
    default: break;
  }
}
canvas.addEventListener('click', e => {
  flushDraw();
  const h = findHit(toLogical(e));
  if (h) handleHit(h);
});
canvas.addEventListener('mousemove', e => {
  flushDraw();
  const h = findHit(toLogical(e));
  canvas.style.cursor = h && h.act !== 'modalBg' ? 'pointer' : 'default';
});
canvas.addEventListener('contextmenu', e => e.preventDefault());

/* ---------------------------- resize / render loop ---------------------------- */
export function resize() {
  const r = canvas.getBoundingClientRect();
  W = Math.max(1, r.width || window.innerWidth || 800);
  H = Math.max(1, r.height || window.innerHeight || 600);
  DPR = Math.min(window.devicePixelRatio || 1, 3);
  const pw = Math.max(1, Math.round(W * DPR)), ph = Math.max(1, Math.round(H * DPR));
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  computeLayout();
  boardCacheKey = '';
  invalidate();
}
export function renderLoop() {
  fxTick();
  if (needsDraw) { draw(); needsDraw = false; }
  requestAnimationFrame(renderLoop);
}

