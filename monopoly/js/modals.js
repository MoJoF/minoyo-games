/* ============================================================================
   МОНОПОЛИЯ — модальные окна (choice/setup)
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { PCOLORS, SKIN_NAMES } from './data.js';
import { drawButton, drawIcon, ellipsis, fillRR, fitSize, mw, rrPath, spaced, txt, wrap } from './engine.js';
import { tokenTexture } from './board.js';
import { canAnswer, drawNetModal, modalSeat } from './net.js';
import { drawAchvModal, skinsUnlocked } from './achv.js';
import { drawTradeModal } from './trade.js';
import { drawDebtModal } from './debt.js';
import { drawPopup } from './popups.js';
import { T } from '../texts.js';
/* ---------------------------- modals ---------------------------- */
export function titleBg(cell) {
  switch (cell.type) {
    case 'go': return '#dc2626';
    case 'jail': return '#b45309';
    case 'parking': return '#0369a1';
    case 'gotojail': return '#b91c1c';
    case 'chance': return '#b45309';
    case 'chest': return '#1d4ed8';
    case 'tax': return '#be123c';
    default: return cell.color;
  }
}
export function titleFg(cell) {
  if (cell.type === 'prop' && (cell.group === 'yellow' || cell.group === 'lblue')) return '#111827';
  return '#ffffff';
}

export function drawChoiceModal(c, spec) {
  const mwCard = L.kind === 'land' ? Math.min(760, VW - 80) : 880;
  const cx = VW / 2, pad = L.kind === 'land' ? 40 : 44, innerW = mwCard - pad * 2;
  const titleH = spec.title ? 92 : 0;
  const fs = spec.lineSize || 29, lh = spec.lineH || 38;
  const wrapped = [];
  for (const ln of (spec.lines || [])) {
    const o = typeof ln === 'string' ? { t: ln } : ln;
    const weight = o.weight || 700;
    for (const w of wrap(c, o.t, fs, innerW, weight)) wrapped.push({ t: w, c: o.color || '#e2e8f0', weight });
  }
  const btns = spec.buttons || [];
  const bh = spec.btnH || 88, bgap = 14;
  const btnsH = btns.length ? btns.length * bh + (btns.length - 1) * bgap : 0;
  const totalH = titleH + (titleH ? 24 : 26) + wrapped.length * lh + (wrapped.length && btns.length ? 14 : 0) + btnsH + (btns.length ? 26 : 24);
  const y = Math.max(6, VH / 2 - totalH / 2);
  const x = cx - mwCard / 2;

  c.save();
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 36; c.shadowOffsetY = 16;
  rrPath(c, x, y, mwCard, totalH, 28); c.fillStyle = '#14213b'; c.fill();
  c.restore();
  rrPath(c, x, y, mwCard, totalH, 28); c.strokeStyle = '#38507a'; c.lineWidth = 2; c.stroke();

  if (spec.title) {
    const tc = spec.titleColor || '#1e3a8a', ttc = spec.titleTextColor || '#ffffff';
    c.save();
    rrPath(c, x, y, mwCard, titleH, 28); c.fillStyle = tc; c.fill();
    c.fillStyle = tc; c.fillRect(x, y + titleH - 30, mwCard, 30);
    c.restore();
    fillRR(c, x + 24, y + 4, mwCard - 48, 4, 2, 'rgba(255,255,255,0.22)');
    const tfs = fitSize(c, spec.title, spec.titleSize || 40, 900, mwCard - 140);
    txt(c, spec.title, cx, y + titleH / 2, tfs, 900, ttc);
    if (spec.stars) {
      const tw = mw(c, spec.title, tfs, 900);
      const sc = spec.starColor || ttc;
      drawIcon(c, 'star', cx - tw / 2 - 40, y + titleH / 2, 32, sc);
      drawIcon(c, 'star', cx + tw / 2 + 40, y + titleH / 2, 32, sc);
    }
  }
  let cy = y + titleH + (titleH ? 24 : 26);
  for (const w of wrapped) {
    txt(c, w.t, cx, cy + lh / 2, fitSize(c, w.t, fs, w.weight, innerW), w.weight, w.c);
    cy += lh;
  }
  if (wrapped.length && btns.length) cy += 14;
  for (const b of btns) {
    drawButton(c, {
      x: x + pad, y: cy, w: innerW, h: bh, label: b.label, act: 'modalValue', value: b.value,
      fill: b.fill || '#334155', color: b.color || '#ffffff', disabled: b.disabled, fontSize: spec.btnFont || 34, stroke: b.stroke,
    });
    cy += bh + bgap;
  }
}

export function drawSetupModal(c) {
  const mwCard = L.kind === 'land' ? Math.min(760, VW - 80) : 860;
  const cx = VW / 2, x = cx - mwCard / 2;
  const titleH = 112, labelH = 38, rowH = 92, modeH = 80, nameH = 66, hintH = 28, startH = 96, netH = 72;
  /* блок имён: при 5–6 игроках — сетка 3×2, чтобы поля не мельчали */
  const cnt0 = Math.max(2, Math.min(6, activeModal.count || 2));
  const nameCols = cnt0 > 4 ? 3 : cnt0;
  const nameRows = Math.ceil(cnt0 / nameCols);
  const namesBlockH = nameRows * nameH + (nameRows - 1) * 10;
  const teamsOn = cnt0 === 4 || cnt0 === 6;
  const teamsH = teamsOn ? 60 : 0;
  const totalH = titleH + 26 + labelH + 12 + rowH + 20 + labelH + 12 + modeH
    + (teamsOn ? 12 + teamsH : 0) + 20 + namesBlockH + 10 + hintH + 6 + hintH + 22 + startH + 14 + netH + 26;
  const y = Math.max(6, VH / 2 - totalH / 2);

  c.save();
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 36; c.shadowOffsetY = 16;
  rrPath(c, x, y, mwCard, totalH, 30); c.fillStyle = '#14213b'; c.fill();
  c.restore();
  rrPath(c, x, y, mwCard, totalH, 30); c.strokeStyle = '#38507a'; c.lineWidth = 2; c.stroke();

  c.save();
  rrPath(c, x, y, mwCard, titleH, 30); c.fillStyle = '#d63030'; c.fill();
  c.fillStyle = '#d63030'; c.fillRect(x, y + titleH - 30, mwCard, 30);
  c.restore();
  fillRR(c, x + 26, y + 5, mwCard - 52, 4, 2, 'rgba(255,255,255,0.25)');
  txt(c, 'МОНОПОЛИЯ', cx, y + 45, 48, 900, '#ffffff');
  spaced(c, 'ГОРОДА МИРА · 2–6 ИГРОКА', cx, y + 86, 20, 700, '#fde68a', 4, 'center');

  /* музыка и профиль в углу шапки */
  const mb = 44, mby = y + 16, mbx2 = x + mwCard - 60, mbx1 = mbx2 - mb - 10;
  c.save();
  for (const q of [{ bx: mbx1, icon: 'star', on: true }, { bx: mbx2, icon: 'music', on: musicOn }]) {
    c.beginPath(); c.arc(q.bx + mb / 2, mby + mb / 2, mb / 2, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.18)'; c.fill();
    drawIcon(c, q.icon, q.bx + mb / 2, mby + mb / 2, 24, '#ffffff');
    if (!q.on) {
      c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(q.bx + mb * 0.25, mby + mb * 0.25); c.lineTo(q.bx + mb * 0.75, mby + mb * 0.75); c.stroke();
    }
  }
  c.restore();
  hitAreas.push({ x: mbx1, y: mby, w: mb, h: mb, act: 'achvOpen', value: 'achv' });
  hitAreas.push({ x: mbx2, y: mby, w: mb, h: mb, act: 'music', value: 'music' });

  const innerW = mwCard - 88;
  let cy = y + titleH + 26;

  /* количество игроков */
  txt(c, 'Количество игроков', cx, cy + labelH / 2, 26, 700, '#e2e8f0');
  cy += labelH + 12;
  const cntBtns = 5, bgap = 14;
  const bw = (innerW - (cntBtns - 1) * bgap) / cntBtns;
  for (let k = 0; k < cntBtns; k++) {
    const cnt = k + 2, sel = activeModal.count === cnt;
    drawButton(c, {
      x: x + 44 + k * (bw + bgap), y: cy, w: bw, h: rowH, label: cnt + ' игрока', act: 'setupCount', value: cnt,
      fill: sel ? 'grad:gold' : '#24324d', color: sel ? '#1f2937' : '#e2e8f0', fontSize: 32,
      stroke: sel ? '#ffffff' : 'rgba(255,255,255,0.12)',
    });
  }
  cy += rowH + 20;

  /* режим партии */
  txt(c, 'Режим партии', cx, cy + labelH / 2, 26, 700, '#e2e8f0');
  cy += labelH + 12;
  const modes = [
    { v: 'normal', label: 'Классика' },
    { v: 'quick', label: 'Быстрая' },
    { v: 'crazy', label: 'Безумная' },
  ];
  const mw2 = (innerW - (modes.length - 1) * bgap) / modes.length;
  modes.forEach((md, k) => {
    const sel = gameMode === md.v;
    drawButton(c, {
      x: x + 44 + k * (mw2 + bgap), y: cy, w: mw2, h: modeH, label: md.label, act: 'setupMode', value: md.v,
      fill: sel ? 'grad:gold' : '#24324d', color: sel ? '#1f2937' : '#e2e8f0', fontSize: 28,
      stroke: sel ? '#ffffff' : 'rgba(255,255,255,0.12)',
    });
  });
  cy += modeH;

  /* командная игра — только для 4 и 6 игроков */
  if (teamsOn) {
    cy += 12;
    drawButton(c, {
      x: x + 44, y: cy, w: innerW, h: teamsH, label: 'Командная игра: ' + (teams ? 'включена (' + (cnt0 / 2) + '×' + (cnt0 / 2) + ')' : 'выключена'),
      act: 'setupTeams', value: 'teams',
      fill: teams ? '#0f766e' : '#24324d', color: teams ? '#ccfbf1' : '#94a3b8', fontSize: 24,
      stroke: teams ? 'rgba(45,212,191,0.5)' : 'rgba(255,255,255,0.12)',
    });
    cy += teamsH;
  }
  cy += 20;

  /* имена игроков: кружок — узор фишки, квадрат справа — бот */
  const cnt = activeModal.count;
  const nameCols2 = cnt > 4 ? 3 : cnt;
  const nameRows2 = Math.ceil(cnt / nameCols2);
  const ngap = 14;
  const nameW = (innerW - (nameCols2 - 1) * ngap) / nameCols2;
  for (let i = 0; i < cnt; i++) {
    const nx = x + 44 + (i % nameCols2) * (nameW + ngap);
    const ny = cy + ((i / nameCols2) | 0) * (nameH + 10);
    fillRR(c, nx, ny, nameW, nameH, 14, '#1b2a45', '#38507a', 2);
    c.beginPath(); c.arc(nx + 26, ny + nameH / 2, 13, 0, Math.PI * 2);
    c.fillStyle = PCOLORS[i]; c.fill(); c.lineWidth = 2; c.strokeStyle = '#ffffff'; c.stroke();
    tokenTextureIcon(c, i, nx + 26, ny + nameH / 2, 11);
    const nm = setupNames[i] || ('Игрок ' + (i + 1));
    txt(c, ellipsis(c, setupBots[i] ? '🤖 ' + nm : nm, 23, 700, nameW - 60 - 62), nx + 46, ny + nameH / 2 + 1, 23, 700, '#f1f5f9', 'start');
    /* чип «бот» */
    drawButton(c, {
      x: nx + nameW - 58, y: ny + (nameH - 34) / 2, w: 50, h: 34, label: 'БОТ', act: 'setupBot', value: i,
      fill: setupBots[i] ? '#7c3aed' : 'rgba(255,255,255,0.08)', color: setupBots[i] ? '#ffffff' : '#7f93b8', fontSize: 15,
      stroke: setupBots[i] ? 'rgba(192,132,252,0.6)' : 'rgba(255,255,255,0.12)',
    });
    hitAreas.push({ x: nx, y: ny, w: nameW - 62, h: nameH, act: 'setupName', value: i });
    hitAreas.push({ x: nx + 4, y: ny + 4, w: 48, h: nameH - 8, act: 'setupSkin', value: i });
  }
  cy += nameRows2 * nameH + (nameRows2 - 1) * 10 + 10;
  const nameHint = 'Имя — по полю, узор фишки — по кружку, бот — по кнопке.';
  txt(c, nameHint, cx, cy + hintH / 2, fitSize(c, nameHint, 21, 600, innerW), 600, '#93c5fd');
  cy += hintH + 6;
  const hint = gameMode === 'quick' ? 'Быстрая: короткая доска, старт 300 $, победа по сумме или времени.'
    : gameMode === 'crazy' ? 'Безумная: аренды растут каждый круг, налоги ×2, дубль = +50 $.'
    : 'Каждый начинает с 1 500 $. Побеждает последний в игре.';
  txt(c, hint, cx, cy + hintH / 2, fitSize(c, hint, 21, 600, innerW), 600, '#94a3b8');
  cy += hintH + 22;

  drawButton(c, {
    x: x + 44, y: cy, w: innerW, h: startH, label: 'Начать игру', act: 'setupStart', value: 'start',
    fill: 'grad:gold', color: '#1f2937', fontSize: 38, stroke: 'rgba(255,255,255,0.4)',
  });
  cy += startH + 14;
  drawButton(c, {
    x: x + 44, y: cy, w: innerW, h: netH, label: 'Сетевая игра', act: 'netOpen', value: 'net',
    fill: '#24324d', color: '#bfdbfe', fontSize: 30, stroke: 'rgba(147,197,253,0.35)',
    icon: 'globe', iconSize: 28, iconColor: '#93c5fd',
  });
}

/* маленькая иконка узора фишки в кружке сетапа (по индексу скина) */
function tokenTextureIcon(c, i, x, y, r) {
  /* tokenTexture из board.js берёт скин из players[i]; в меню игроков ещё нет —
     подсовываем индекс скина вместо индекса игрока */
  tokenTexture(c, setupSkins[i] | 0, x, y, r);
}

/* чужое окно показываем без кнопок: видно, что происходит, но решает другой */
function waitText(m) {
  if (canAnswer(m)) return null;
  const p = m.spec.hostOnly ? null : players[modalSeat(m)];
  return p ? T.wait(p.name) : T.waitHost;
}

/* игровые окна: своя вёрстка из popups.js, запасной вариант — общий список строк */
function drawGameModal(c) {
  const spec = activeModal.spec, wait = waitText(activeModal);
  if (drawPopup(c, spec, wait)) return;
  drawChoiceModal(c, wait ? Object.assign({}, spec, { buttons: [], lines: (spec.lines || []).concat({ t: wait, color: '#fcd34d' }) }) : spec);
}

export function drawModalCard(c) {
  if (!activeModal) return;
  if (activeModal.type === 'setup') drawSetupModal(c);
  else if (activeModal.type === 'net') drawNetModal(c);
  else if (activeModal.type === 'trade') drawTradeModal(c);
  else if (activeModal.type === 'debt') drawDebtModal(c);
  else if (activeModal.type === 'achv') drawAchvModal(c);
  else drawGameModal(c);
}

