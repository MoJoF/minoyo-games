/* ============================================================================
   МОНОПОЛИЯ — доска: статичный слой и живой слой (метки, фишки)
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD } from './data.js';
import { bandRect, canvas, cellGeo, contentBox, drawIcon, fillRR, fitSize, iconVersion, ownerDotPos, rrPath, setFont, spaced, tokenXY, txt, wrap } from './engine.js';
import { bankrupt } from './rules.js';
/* ---------------------------- static board (cached) ---------------------------- */
export function drawCellArt(c, i) {
  const g = cellGeo(i), cell = BOARD[i];
  const per = BOARD.length / 4;
  if (g.corner) {
    if (i === 0) {
      c.fillStyle = '#fff7e6'; c.fillRect(g.x, g.y, g.w, g.h);
      txt(c, 'СТАРТ', 930, 882, 31, 900, '#d62828');
      drawIcon(c, 'arrow', 889, 913, 26, '#b91c1c');
      txt(c, '200 $', 908, 913, 26, 800, '#b91c1c', 'start');
    } else if (i === per) {
      c.fillStyle = '#ffedd5'; c.fillRect(g.x, g.y, g.w, g.h);
      txt(c, 'ТЮРЬМА', 70, 880, 25, 900, '#9a3412');
      rrPath(c, 27, 893, 86, 64, 6);
      c.fillStyle = '#fed7aa'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#9a3412'; c.stroke();
      c.strokeStyle = '#9a3412'; c.lineWidth = 2.5; c.beginPath();
      for (let k = 0; k < 5; k++) { const x = 42 + k * 14; c.moveTo(x, 896); c.lineTo(x, 954); }
      c.stroke();
      txt(c, 'Просто посещение', 70, 974, 11, 700, '#9a3412');
    } else if (i === 2 * per) {
      c.fillStyle = '#e0f2fe'; c.fillRect(g.x, g.y, g.w, g.h);
      txt(c, 'БЕСПЛАТНАЯ', 70, 36, 19, 900, '#0c4a6e');
      txt(c, 'СТОЯНКА', 70, 58, 19, 900, '#0c4a6e');
      drawIcon(c, 'parking', 70, 102, 48, '#0ea5e9');
    } else if (i === 3 * per) {
      c.fillStyle = '#fee2e2'; c.fillRect(g.x, g.y, g.w, g.h);
      txt(c, 'ИДИ В', 930, 34, 21, 900, '#b91c1c');
      txt(c, 'ТЮРЬМУ', 930, 58, 21, 900, '#b91c1c');
      drawIcon(c, 'police', 930, 104, 48, '#b91c1c');
    }
    return;
  }
  const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
  if (cell.type === 'chance') {
    c.fillStyle = '#fef3c7'; c.fillRect(g.x, g.y, g.w, g.h);
    drawIcon(c, 'question', cx, cy - 9, 42, '#d97706');
    spaced(c, 'ШАНС', cx, cy + 26, 13, 800, '#92400e', 1.4, 'center');
    return;
  }
  if (cell.type === 'chest') {
    c.fillStyle = '#dbeafe'; c.fillRect(g.x, g.y, g.w, g.h);
    drawIcon(c, 'gift', cx, cy - 11, 33, '#2563eb');
    spaced(c, 'КАЗНА', cx, cy + 25, 13, 800, '#1e40af', 1.4, 'center');
    return;
  }
  if (cell.type === 'tax') {
    c.fillStyle = '#ffe4e6'; c.fillRect(g.x, g.y, g.w, g.h);
    drawIcon(c, 'dollar', cx, cy - 23, 27, '#be123c');
    txt(c, cell.name, cx, cy + 8, 15.5, 800, '#9f1239');
    txt(c, cell.amount + ' $', cx, cy + 29, 19, 900, '#be123c');
    return;
  }
  /* property / railroad / utility */
  c.fillStyle = '#fbf6e9'; c.fillRect(g.x, g.y, g.w, g.h);
  const b = bandRect(g);
  c.fillStyle = cell.color; c.fillRect(b.x, b.y, b.w, b.h);
  c.strokeStyle = '#1f2937'; c.lineWidth = 1.6; c.strokeRect(b.x + 0.8, b.y + 0.8, b.w - 1.6, b.h - 1.6);
  if (cell.type === 'rail' || cell.type === 'util') {
    drawIcon(c, cell.type === 'rail' ? 'train' : cell.icon, b.x + b.w / 2, b.y + b.h / 2, 18.5, '#ffffff');
  }
  const cb = contentBox(g), ccx = cb.x + cb.w / 2, ccy = cb.y + cb.h / 2;
  const horiz = g.side === 'bottom' || g.side === 'top';
  /* названия городов крупнее — читается и на десктопе */
  const nameFs = horiz ? 13 : 15, priceFs = horiz ? 13 : 15;
  const maxW = cb.w - 10;
  const lines = wrap(c, cell.name, nameFs, maxW, 800);
  const lineH = nameFs + 2.4, blockH = lines.length * lineH + 4 + priceFs;
  let ty = ccy - blockH / 2;
  for (const ln of lines) {
    txt(c, ln, ccx, ty + lineH / 2, fitSize(c, ln, nameFs, 800, maxW), 800, '#111827');
    ty += lineH;
  }
  ty += 4;
  txt(c, cell.price + ' $', ccx, ty + priceFs / 2, priceFs, 800, '#374151');
}

export function drawStaticBoard(c) {
  c.fillStyle = '#cfe6d4';
  c.fillRect(0, 0, 1000, 1000);
  /* centre */
  const cg = c.createRadialGradient(500, 470, 60, 500, 470, 560);
  cg.addColorStop(0, '#e9f5ec'); cg.addColorStop(1, '#c7e1cd');
  c.fillStyle = cg; c.fillRect(140, 140, 720, 720);
  rrPath(c, 168, 168, 664, 664, 26);
  c.strokeStyle = '#b3d4bd'; c.lineWidth = 2.5; c.stroke();

  /* logo */
  c.save();
  c.translate(500, 495);
  c.rotate(-27 * Math.PI / 180);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  setFont(c, 90, 900);
  let logoW = c.measureText('МОНОПОЛИЯ').width;
  const logoFs = 90 * Math.min(1, 700 / logoW);
  setFont(c, logoFs, 900);
  c.lineJoin = 'round'; c.lineWidth = 8; c.strokeStyle = '#ffffff';
  c.strokeText('МОНОПОЛИЯ', 0, -17);
  c.fillStyle = '#d62828';
  c.fillText('МОНОПОЛИЯ', 0, -17);
  spaced(c, 'ГОРОДА МИРА', 0, 47, 26, 800, '#1e3a5f', 6, 'center');
  c.strokeStyle = '#1e3a5f'; c.lineWidth = 4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-190, 47); c.lineTo(-134, 47); c.moveTo(134, 47); c.lineTo(190, 47); c.stroke();
  c.restore();

  /* cells */
  for (let i = 0; i < BOARD.length; i++) drawCellArt(c, i);
  c.strokeStyle = '#1f2937'; c.lineWidth = 2.5;
  for (let i = 0; i < BOARD.length; i++) {
    const g = cellGeo(i);
    c.strokeRect(g.x, g.y, g.w, g.h);
  }
}

export function getBoardCache() {
  const cs = Math.max(1, Math.min(3, Math.round(scale * DPR * 100) / 100));
  const key = cs + '|' + iconVersion + '|' + BOARD.length;
  if (boardCache && boardCacheKey === key) return boardCache;
  const size = Math.max(2, Math.ceil(1000 * cs));
  if (!boardCache) boardCache = document.createElement('canvas');
  if (boardCache.width !== size || boardCache.height !== size) { boardCache.width = size; boardCache.height = size; }
  const b = boardCache.getContext('2d');
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.clearRect(0, 0, size, size);
  b.setTransform(cs, 0, 0, cs, 0, 0);
  drawStaticBoard(b);
  boardCacheKey = key;
  return boardCache;
}

/* ---------------------------- live board layer (markers + tokens) ---------------------------- */
export function drawMarkers(c) {
  for (let i = 0; i < BOARD.length; i++) {
    const cell = BOARD[i], g = cellGeo(i);
    if (g.corner) continue;
    if (cell.owner !== null && cell.owner !== undefined) {
      const p = players[cell.owner];
      if (p) {
        const d = ownerDotPos(g);
        c.beginPath(); c.arc(d.x, d.y, 6.5, 0, Math.PI * 2);
        c.fillStyle = p.color; c.fill();
        c.lineWidth = 1.8; c.strokeStyle = '#ffffff'; c.stroke();
        if (cell.mort) {
          /* ипотека: крестик поверх метки владельца */
          c.strokeStyle = '#1f2937'; c.lineWidth = 2.2; c.lineCap = 'round';
          c.beginPath(); c.moveTo(d.x - 4, d.y - 4); c.lineTo(d.x + 4, d.y + 4); c.moveTo(d.x + 4, d.y - 4); c.lineTo(d.x - 4, d.y + 4); c.stroke();
        }
      }
    }
    if (cell.type === 'prop' && cell.houses > 0) {
      const b = bandRect(g);
      const horiz = g.side === 'bottom' || g.side === 'top';
      const bx = b.x + b.w / 2, by = b.y + b.h / 2;
      if (cell.houses >= 5) {
        if (horiz) fillRR(c, bx - 15, by - 6.5, 30, 13, 3, '#ef4444', '#ffffff', 1.4);
        else fillRR(c, bx - 6.5, by - 15, 13, 30, 3, '#ef4444', '#ffffff', 1.4);
      } else {
        const n = cell.houses, hs = 10.5, gap = 3.5, total = n * hs + (n - 1) * gap;
        for (let k = 0; k < n; k++) {
          if (horiz) fillRR(c, bx - total / 2 + k * (hs + gap), by - hs / 2, hs, hs, 2, '#22c55e', '#ffffff', 1.3);
          else fillRR(c, bx - hs / 2, by - total / 2 + k * (hs + gap), hs, hs, 2, '#22c55e', '#ffffff', 1.3);
        }
      }
    }
  }
}

/* Текстуры фишек: узор выбирается скином игрока (или номером игрока по умолчанию) */
export function tokenTexture(c, idx, x, y, r) {
  const p = players && players[idx | 0];
  const src = (p && p.skin != null) ? p.skin : (idx | 0);
  const k = (((src | 0) % 8) + 8) % 8;
  c.save();
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.clip();
  c.strokeStyle = 'rgba(255,255,255,0.92)';
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.lineJoin = 'round';
  if (k === 0) {
    /* диагональные полосы */
    const step = Math.max(3, r * 0.5);
    c.lineWidth = Math.max(1.2, r * 0.2);
    c.lineCap = 'butt';
    for (let o = -r * 2; o <= r * 2 + 1; o += step) {
      c.beginPath();
      c.moveTo(x + o - r, y + r);
      c.lineTo(x + o + r, y - r);
      c.stroke();
    }
  } else if (k === 1) {
    /* точки */
    const step = Math.max(3, r * 0.58), rad = Math.max(1.1, r * 0.15);
    for (let gy = -2; gy <= 2; gy++) {
      for (let gx = -2; gx <= 2; gx++) {
        const px = x + gx * step, py = y + gy * step;
        if (Math.sqrt((px - x) * (px - x) + (py - y) * (py - y)) > r * 0.8) continue;
        c.beginPath(); c.arc(px, py, rad, 0, Math.PI * 2); c.fill();
      }
    }
  } else if (k === 2) {
    /* шахматный узор */
    const step = Math.max(3.4, r * 0.56);
    for (let gy = -2; gy <= 2; gy++) {
      for (let gx = -2; gx <= 2; gx++) {
        if (((gx + gy) & 1) === 0) continue;
        const px = x + gx * step, py = y + gy * step;
        if (Math.sqrt((px - x) * (px - x) + (py - y) * (py - y)) > r * 0.84) continue;
        c.fillRect(px - step * 0.36, py - step * 0.36, step * 0.72, step * 0.72);
      }
    }
  } else if (k === 3) {
    /* концентрические кольца */
    c.lineWidth = Math.max(1.2, r * 0.17);
    c.beginPath(); c.arc(x, y, r * 0.9, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(x, y, r * 0.58, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(x, y, r * 0.28, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(x, y, Math.max(1.1, r * 0.12), 0, Math.PI * 2); c.fill();
  } else if (k === 4) {
    /* вертикальные полосы */
    const step = Math.max(3, r * 0.5);
    c.lineWidth = Math.max(1.2, r * 0.2);
    c.lineCap = 'butt';
    for (let o = -r; o <= r + 1; o += step) {
      c.beginPath();
      c.moveTo(x + o, y - r);
      c.lineTo(x + o, y + r);
      c.stroke();
    }
  } else if (k === 5) {
    /* сетка */
    const step = Math.max(3, r * 0.56);
    c.lineWidth = Math.max(1, r * 0.13);
    c.lineCap = 'butt';
    for (let o = -2; o <= 2; o++) {
      c.beginPath(); c.moveTo(x + o * step, y - r); c.lineTo(x + o * step, y + r); c.stroke();
      c.beginPath(); c.moveTo(x - r, y + o * step); c.lineTo(x + r, y + o * step); c.stroke();
    }
  } else if (k === 6) {
    /* волны */
    const step = Math.max(3, r * 0.52);
    c.lineWidth = Math.max(1.1, r * 0.16);
    c.lineCap = 'round';
    for (let o = -r * 1.2; o <= r * 1.2; o += step) {
      c.beginPath();
      for (let t = -r; t <= r; t += 2) {
        const wy = y + o + Math.sin((t / r) * Math.PI * 1.6) * step * 0.38;
        if (t === -r) c.moveTo(x + t, wy); else c.lineTo(x + t, wy);
      }
      c.stroke();
    }
  } else {
    /* звёзды */
    const step = Math.max(3.6, r * 0.72), rad = Math.max(1.4, r * 0.2);
    for (const q of [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]) {
      const px = x + q[0] * step, py = y + q[1] * step;
      if (Math.sqrt((px - x) * (px - x) + (py - y) * (py - y)) > r * 0.8) continue;
      c.beginPath();
      for (let s = 0; s < 5; s++) {
        const a = -Math.PI / 2 + s * Math.PI * 2 / 5;
        const sx = px + Math.cos(a) * rad, sy = py + Math.sin(a) * rad;
        if (s === 0) c.moveTo(sx, sy); else c.lineTo(sx, sy);
      }
      c.closePath(); c.fill();
    }
  }
  c.restore();
}

export function drawTokens(c) {
  players.forEach((p, i) => {
    if (p.bankrupt) return;
    const v = tokenVisual[i] || tokenXY(i, p.pos);
    const active = i === current && !gameOver && phase !== 'setup';
    /* фишки крупные: в 5–6 игроков на клетке тесно — там чуть меньше */
    const r = players.length > 4 ? 14 : 15.5;
    if (active) {
      c.beginPath(); c.arc(v.x, v.y, r + 6, 0, Math.PI * 2);
      c.strokeStyle = '#ffd166'; c.lineWidth = 3.5; c.stroke();
    }
    c.save();
    c.shadowColor = 'rgba(2,6,23,0.55)'; c.shadowBlur = 10; c.shadowOffsetY = 4;
    c.beginPath(); c.arc(v.x, v.y, r, 0, Math.PI * 2);
    c.fillStyle = p.color; c.fill();
    c.restore();
    /* тёмный контур под белым кольцом: фишка не сливается со светлым полем */
    c.beginPath(); c.arc(v.x, v.y, r + 2.6, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(2,6,23,0.55)'; c.lineWidth = 2.4; c.stroke();
    c.beginPath(); c.arc(v.x, v.y, r, 0, Math.PI * 2);
    c.strokeStyle = '#ffffff'; c.lineWidth = 3.2; c.stroke();
    tokenTexture(c, i, v.x, v.y, r - 2.6);
  });
}

export function drawLiveBoard(c) {
  drawMarkers(c);
  drawTokens(c);
}

