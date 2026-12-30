/* ============================================================================
   МОНОПОЛИЯ — панель: активный игрок, кубы, кнопки, список игроков, лог
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD, DIE_PIPS } from './data.js';
import { drawButton, drawIcon, ellipsis, fillRR, fitSize, fmt, mw, rrPath, spaced, txt, wrap } from './engine.js';
import { tokenTexture } from './board.js';
import { bankrupt } from './rules.js';
import { canControlTurn } from './net.js';
export function playerStatus(p) {
  if (p.bankrupt) return { text: 'Выбыл', color: '#94a3b8', lock: false };
  if (p.jail) return { text: 'В тюрьме', color: '#fca5a5', lock: true };
  const cnt = BOARD.filter(c => c.owner === p.id).length;
  const team = teams && p.team != null ? 'К' + (p.team + 1) + ' · ' : '';
  return { text: team + (p.bot ? 'Бот · ' : '') + 'Собств.: ' + cnt + (p.outCards > 0 ? ' · Карт: ' + p.outCards : ''), color: '#8fa3c7', lock: false };
}
/* своя карточка в сетевой партии: карандаш у имени, нажатие меняет имя */
function drawRename(c, i, card, nameX, nameY, nameW) {
  if (!canRename(i)) return;
  drawIcon(c, 'pencil', nameX + nameW + 14, nameY, 18, '#93c5fd');
  hitAreas.push({ ...card, act: 'netRename', value: i });
}
const canRename = i => net.started && net.seat === i;
export const isActivePlayer = (p, i) => i === current && !p.bankrupt && phase !== 'setup' && !gameOver;

/* кольцо таймера хода вокруг фишки активного игрока */
function drawTimerRing(c, cx, cy, r) {
  if (!timerOn || !turnDeadline || gameOver || phase === 'setup') return;
  const left = Math.max(0, turnDeadline - performance.now());
  const total = gameMode === 'quick' ? 30000 : 45000;
  const frac = Math.min(1, left / total);
  c.save();
  c.beginPath();
  c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
  c.strokeStyle = left < 10000 ? '#f87171' : '#38bdf8';
  c.lineWidth = 4;
  c.lineCap = 'round';
  c.stroke();
  if (left < 10000 && left > 0) {
    txt(c, String(Math.ceil(left / 1000)), cx, cy + r + 18, 19, 800, '#f87171');
  }
  c.restore();
}

/* ---------------------------- active player card ---------------------------- */
export function drawActive(c) {
  const { ax, ay, aw, ah } = L;
  c.save();
  if (!players.length) {
    fillRR(c, ax, ay, aw, ah, 22, '#1a2b49', '#2b4166', 2);
    txt(c, 'МОНОПОЛИЯ', ax + aw / 2, ay + ah / 2 - 16, fitSize(c, 'МОНОПОЛИЯ', 30, 900, aw - 24), 900, '#ffd166');
    txt(c, 'Города мира · 2–6 игроков', ax + aw / 2, ay + ah / 2 + 24, 20, 600, '#8fa3c7');
    c.restore();
    return;
  }
  const p = players[current];
  if (!p) { c.restore(); return; }
  fillRR(c, ax, ay, aw, ah, 22, '#1a2b49', p.color, 2.5);

  const compact = L.panelMode === 'column';
  const bsz = compact ? 40 : 44;
  const by = ay + (compact ? 9 : 10);
  const rbX = ax + aw - bsz - 10, mbX = rbX - bsz - 6, tbX = mbX - bsz - 6;

  drawButton(c, {
    x: tbX, y: by, w: bsz, h: bsz, act: 'trade', value: 'trade', label: '⇄',
    fill: 'rgba(255,255,255,0.08)', stroke: 'rgba(255,255,255,0.10)',
    fontSize: compact ? 24 : 27, color: '#cbd5e1',
  });
  drawButton(c, {
    x: mbX, y: by, w: bsz, h: bsz, act: 'music', value: 'music', label: '',
    fill: musicOn ? 'rgba(255,209,102,0.16)' : 'rgba(255,255,255,0.08)',
    stroke: musicOn ? 'rgba(255,209,102,0.6)' : 'rgba(255,255,255,0.10)',
    icon: 'music', iconSize: compact ? 23 : 26, iconColor: musicOn ? '#ffd166' : '#94a3b8',
  });
  if (!musicOn) {
    c.save(); c.strokeStyle = '#f87171'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(mbX + bsz * 0.26, by + bsz * 0.26); c.lineTo(mbX + bsz * 0.74, by + bsz * 0.74); c.stroke();
    c.restore();
  }
  drawButton(c, {
    x: rbX, y: by, w: bsz, h: bsz, act: 'restart', value: 'restart', label: '',
    fill: 'rgba(255,255,255,0.08)', stroke: 'rgba(255,255,255,0.10)',
    icon: 'refresh', iconSize: compact ? 22 : 25, iconColor: '#cbd5e1',
  });

  if (!compact) {
    spaced(c, 'ХОД ИГРОКА', ax + 24, ay + 28, 19, 800, '#8fa3c7', 1.5, 'start');
    c.beginPath(); c.arc(ax + 46, ay + 76, 25, 0, Math.PI * 2);
    c.fillStyle = p.color; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#ffffff'; c.stroke();
    tokenTexture(c, p.id, ax + 46, ay + 76, 23);
    drawTimerRing(c, ax + 46, ay + 76, 31);
    txt(c, ellipsis(c, p.bot ? '🤖 ' + p.name : p.name, 33, 800, aw - 84 - 62), ax + 84, ay + 76, 33, 800, '#f8fafc', 'start');
    txt(c, 'Баланс', ax + 24, ay + 122, 20, 600, '#8fa3c7', 'start');
    txt(c, fmt(p.money), ax + 24, ay + 164, fitSize(c, fmt(p.money), 46, 900, aw - 44), 900, '#ffd166', 'start');
  } else {
    spaced(c, 'ХОД ИГРОКА', ax + 22, ay + 20, 17, 800, '#8fa3c7', 1.5, 'start');
    c.beginPath(); c.arc(ax + 42, ay + 68, 24, 0, Math.PI * 2);
    c.fillStyle = p.color; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#ffffff'; c.stroke();
    tokenTexture(c, p.id, ax + 42, ay + 68, 22);
    drawTimerRing(c, ax + 42, ay + 68, 30);
    const nameMax = aw - 78 - 112;
    txt(c, ellipsis(c, p.bot ? '🤖 ' + p.name : p.name, 30, 800, nameMax), ax + 78, ay + 58, 30, 800, '#f8fafc', 'start');
    txt(c, fmt(p.money), ax + 78, ay + 94, fitSize(c, fmt(p.money), 33, 900, aw - 78 - 110), 900, '#ffd166', 'start');
  }
  c.restore();
}

/* ---------------------------- dice ---------------------------- */
export function drawDie(c, x, y, s, val, rot, rolling) {
  c.save();
  c.translate(x + s / 2, y + s / 2);
  if (rot) c.rotate(rot * Math.PI / 180);
  if (!val) {
    rrPath(c, -s / 2, -s / 2, s, s, s * 0.2);
    c.fillStyle = 'rgba(255,255,255,0.045)'; c.fill();
    c.setLineDash([8, 7]); c.lineWidth = 2.5; c.strokeStyle = '#33496d'; c.stroke();
    c.setLineDash([]);
    txt(c, '?', 0, 1, s * 0.46, 800, '#475e85');
  } else {
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = 10; c.shadowOffsetY = 4;
    rrPath(c, -s / 2, -s / 2, s, s, s * 0.2);
    const g = c.createLinearGradient(0, -s / 2, 0, s / 2);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#dbe3ee');
    c.fillStyle = g; c.fill();
    c.restore();
    rrPath(c, -s / 2, -s / 2, s, s, s * 0.2);
    c.lineWidth = 2.5; c.strokeStyle = '#94a3b8'; c.stroke();
    for (const q of (DIE_PIPS[val] || [])) {
      c.beginPath();
      c.arc((q[0] - 0.5) * s, (q[1] - 0.5) * s, s * 0.082, 0, Math.PI * 2);
      c.fillStyle = (val === 1 && !rolling) ? '#dc2626' : '#0f172a';
      c.fill();
    }
  }
  c.restore();
}

export function drawDiceBox(c) {
  fillRR(c, L.dx, L.dy, L.dw, L.dh, 20, 'rgba(255,255,255,0.04)', 'rgba(255,255,255,0.06)', 1.5);
  const s = L.dice.s;
  let a, b, rot = 0, rolling = false;
  if (diceAnim.active) { a = diceAnim.a; b = diceAnim.b; rot = diceAnim.rot; rolling = true; }
  else { a = dice[0] || 0; b = dice[1] || 0; }
  drawDie(c, L.dice.x1, L.dice.y, s, a, rot, rolling);
  drawDie(c, L.dice.x2, L.dice.y, s, b, -rot * 0.6, rolling);
  let status, col;
  if (rolling) { status = '...'; col = '#8fa3c7'; }
  else if (net.started && net.role === 'guest' && net.seat !== current) { status = 'Ход: ' + (players[current] ? players[current].name : '…'); col = '#93c5fd'; }
  else if (a) { status = 'Сумма: ' + (a + b); col = '#f8fafc'; }
  else { status = (players[current] && players[current].jail) ? 'В тюрьме' : 'Бросьте кубы'; col = '#8fa3c7'; }
  txt(c, status, L.dice.cx, L.dice.sy, L.dice.fs, 800, col);
}

/* ---------------------------- action buttons ---------------------------- */
export function actionList() {
  const list = [];
  const p = players[current];
  if (!p || phase === 'setup' || gameOver) return list;
  if (p.jail && phase === 'roll') {
    list.push({ label: 'Бросить кубы', value: 'roll', fill: busy ? '#25334f' : 'grad:gold', color: busy ? '#64748b' : '#1f2937', disabled: busy, stroke: busy ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.4)' });
    list.push({ label: 'Заплатить 50 $', value: 'payfine', fill: busy ? '#25334f' : '#e11d48', color: busy ? '#64748b' : '#ffffff', disabled: busy, stroke: busy ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.25)' });
    if (p.outCards > 0) list.push({ label: 'Карта выхода', value: 'usecard', fill: busy ? '#25334f' : '#7c3aed', color: busy ? '#64748b' : '#ffffff', disabled: busy, stroke: busy ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.25)' });
  } else if (p.jail && phase === 'end') {
    list.push({ label: 'Завершить ход', value: 'end', fill: busy ? '#25334f' : '#3b82f6', color: busy ? '#64748b' : '#ffffff', disabled: busy, stroke: busy ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.35)' });
  } else {
    const canRoll = phase === 'roll' && !busy && !p.bankrupt;
    list.push({
      label: (phase === 'roll' && doublesCount > 0) ? 'Бросить ещё раз' : 'Бросить кубы', value: 'roll',
      fill: canRoll ? 'grad:gold' : '#25334f', color: canRoll ? '#1f2937' : '#64748b', disabled: !canRoll,
      stroke: canRoll ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.06)',
    });
    const canEnd = phase === 'end' && !busy && !p.bankrupt;
    list.push({
      label: 'Завершить ход', value: 'end',
      fill: canEnd ? '#3b82f6' : '#25334f', color: canEnd ? '#ffffff' : '#64748b', disabled: !canEnd,
      stroke: canEnd ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.06)',
    });
  }
  /* сетевая игра: кнопки нажимает только тот, чей сейчас ход (или хост вместо отключившегося) */
  if (!canControlTurn() || (p && p.bot)) {
    for (const b of list) {
      b.disabled = true; b.fill = '#25334f'; b.color = '#64748b'; b.stroke = 'rgba(255,255,255,.06)';
    }
  }
  return list;
}

export function drawButtons(c) {
  const list = actionList();
  if (!list.length) return;
  const n = list.length;
  const gap = L.panelMode === 'column' ? 8 : 10;
  const maxH = L.panelMode === 'column' ? 84 : 92;
  const h = Math.min(maxH, (L.bh - gap * (n - 1)) / n);
  const total = n * h + gap * (n - 1);
  let y = L.by + (L.bh - total) / 2;
  const fs = h >= 86 ? 31 : h >= 76 ? 29 : 27;
  for (const b of list) {
    drawButton(c, { x: L.bx, y, w: L.bw, h, label: b.label, act: 'action', value: b.value, fill: b.fill, color: b.color, disabled: b.disabled, fontSize: fs, stroke: b.stroke });
    y += h + gap;
  }
}

/* ---------------------------- players list ---------------------------- */
export function drawPlayers(c) {
  const n = players.length, area = L.players;
  const stack = L.panelMode === 'stack';
  if (!n) {
    txt(c, 'Здесь появятся игроки', area.x + area.w / 2, stack ? area.y + area.h / 2 : area.y + (area.areaH || area.h) / 2, stack ? 26 : 22, 600, '#5b7099');
    return;
  }
  if (stack) {
    const gap = area.gap, w = (area.w - gap * (n - 1)) / n, h = area.h, y = area.y;
    /* при 5–6 игроках карточка уже — круг и шрифты компактнее */
    const tight = n >= 5;
    const dotR = tight ? 17 : 22, tx = tight ? 54 : 66;
    const nameFs = tight ? 21 : 26, moneyFs = tight ? 25 : 30, stFs = tight ? 17 : 20;
    const maxW = w - tx - 8;
    players.forEach((p, i) => {
      const x = area.x + i * (w + gap), act = isActivePlayer(p, i);
      c.save();
      if (p.bankrupt) c.globalAlpha *= 0.4;
      fillRR(c, x, y, w, h, 18, '#1a2b49', act ? p.color : '#2b4166', act ? 2.5 : 1.5);
      c.beginPath(); c.arc(x + dotR + 12, y + 62, dotR, 0, Math.PI * 2);
      c.fillStyle = p.color; c.fill(); c.lineWidth = 2.2; c.strokeStyle = '#ffffff'; c.stroke();
      tokenTexture(c, p.id, x + dotR + 12, y + 62, dotR - 2);
      const nm = ellipsis(c, p.bot ? '🤖 ' + p.name : p.name, nameFs, 800, maxW - (canRename(i) ? 20 : 0));
      txt(c, nm, x + tx, y + 33, nameFs, 800, '#f1f5f9', 'start');
      drawRename(c, i, { x, y, w, h }, x + tx, y + 33, mw(c, nm, nameFs, 800));
      txt(c, fmt(p.money), x + tx, y + 68, fitSize(c, fmt(p.money), moneyFs, 900, maxW), 900, '#ffd166', 'start');
      const st = playerStatus(p);
      if (st.lock) {
        drawIcon(c, 'lock', x + tx + 9, y + 102, stFs - 1, st.color);
        txt(c, st.text, x + tx + stFs + 4, y + 102, stFs, 600, st.color, 'start');
      } else {
        txt(c, ellipsis(c, st.text, stFs, 600, maxW), x + tx, y + 102, stFs, 600, st.color, 'start');
      }
      c.restore();
    });
  } else {
    const gap = area.gap, h = area.h;
    /* при 5–6 игроках список в два столбца — иначе не влезает в высоту панели */
    const cols = n > 4 ? 2 : 1, rows = Math.ceil(n / cols);
    const w = cols === 1 ? area.w : (area.w - gap) / 2;
    const totalH = rows * h + (rows - 1) * gap;
    const yStart = area.y + Math.max(0, ((area.areaH || totalH) - totalH) / 2);
    players.forEach((p, i) => {
      const x = area.x + (i % cols) * (w + gap), y = yStart + ((i / cols) | 0) * (h + gap), act = isActivePlayer(p, i);
      /* в два столбца карточка уже — шрифты компактнее, эмодзи не рисуем (бот в статусе) */
      const tight = cols > 1;
      const nameFs = tight ? 21 : 25, moneyFs = tight ? 23 : 28;
      c.save();
      if (p.bankrupt) c.globalAlpha *= 0.4;
      fillRR(c, x, y, w, h, 18, '#1a2b49', act ? p.color : '#2b4166', act ? 2.5 : 1.5);
      c.beginPath(); c.arc(x + 32, y + h / 2, 18, 0, Math.PI * 2);
      c.fillStyle = p.color; c.fill(); c.lineWidth = 2; c.strokeStyle = '#ffffff'; c.stroke();
      tokenTexture(c, p.id, x + 32, y + h / 2, 16.5);
      const moneyW = mw(c, fmt(p.money), moneyFs, 900);
      const statusMax = Math.max(60, w - 60 - 16 - moneyW - 14 - 60);
      const nm = ellipsis(c, p.name, nameFs, 800, statusMax + 40 - (canRename(i) ? 20 : 0));
      txt(c, nm, x + 60, y + 21, nameFs, 800, '#f1f5f9', 'start');
      drawRename(c, i, { x, y, w, h }, x + 60, y + 21, mw(c, nm, nameFs, 800));
      const st = playerStatus(p);
      if (st.lock) {
        drawIcon(c, 'lock', x + 60 + 8.5, y + 46, 17, st.color);
        txt(c, st.text, x + 60 + 22, y + 46, 18, 600, st.color, 'start');
      } else {
        txt(c, ellipsis(c, st.text, 18, 600, statusMax), x + 60, y + 46, 18, 600, st.color, 'start');
      }
      txt(c, fmt(p.money), x + w - 16, y + h / 2 + 1, fitSize(c, fmt(p.money), moneyFs, 900, w * 0.42), 900, '#ffd166', 'end');
      c.restore();
    });
  }
}

/* ---------------------------- log ---------------------------- */
export function drawLog(c) {
  const m = L.log;
  fillRR(c, m.x, m.y, m.w, m.h, 20, 'rgba(3,8,20,0.35)', 'rgba(255,255,255,0.05)', 1.5);
  spaced(c, 'ХОД ИГРЫ', m.headX, m.headY, L.panelMode === 'column' ? 18 : 21, 800, '#7f93b8', 2, 'start');
  const lines = [];
  for (const e of logLines) for (const w of wrap(c, e.t, m.fs, m.tw, 500)) lines.push({ t: w, c: e.c });
  const maxL = Math.max(1, Math.floor((m.bottom - m.top) / m.lh));
  const show = lines.slice(-maxL);
  c.save();
  c.beginPath(); c.rect(m.x + 8, m.y + 42, m.w - 16, m.h - 50); c.clip();
  let cy = m.top;
  for (const ln of show) {
    txt(c, ln.t, m.tx, cy + m.lh / 2, fitSize(c, ln.t, m.fs, 500, m.tw), 500, ln.c, 'start');
    cy += m.lh;
  }
  c.restore();
}

export function drawPanel(c) {
  const { px, py, pw, ph } = L;
  c.save();
  c.shadowColor = 'rgba(0,0,0,0.45)'; c.shadowBlur = 28; c.shadowOffsetY = 14;
  rrPath(c, px, py, pw, ph, 26); c.fillStyle = '#13203a'; c.fill();
  c.restore();
  rrPath(c, px, py, pw, ph, 26); c.strokeStyle = '#2b4166'; c.lineWidth = 2; c.stroke();
  drawActive(c);
  drawDiceBox(c);
  drawButtons(c);
  drawPlayers(c);
  drawLog(c);
}

