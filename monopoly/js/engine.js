/* ============================================================================
   МОНОПОЛИЯ — движок: холст, хелперы, иконки, геометрия, компоновка, примитивы рисования
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD } from './data.js';
import { invalidate } from './state.js';
export const canvas = document.getElementById('game');
export const ctx = canvas.getContext('2d');
export const FONT = '"Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const sp = () => (window.__MONO_SPEED || 1);
export const fmt = n => Math.round(n).toLocaleString('ru-RU') + ' $';

/* ---------------------------- vector icons (SVG -> canvas) ---------------------------- */
export const iconImgs = {}, iconTint = new Map();
export let iconVersion = 0;

export function loadIcons() {
  const syms = document.querySelectorAll('#icon-defs symbol');
  syms.forEach(sym => {
    const name = sym.id.replace(/^ic-/, '');
    const vb = sym.getAttribute('viewBox') || '0 0 24 24';
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="160" height="160" color="#ffffff">' + sym.innerHTML + '</svg>';
    const img = new Image();
    img.onload = () => {
      iconImgs[name] = img;
      iconTint.clear();
      iconVersion++;
      boardCacheKey = '';
      invalidate();
    };
    img.onerror = () => console.warn('Не удалось загрузить иконку:', name);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

/* Draws an SVG icon (cached, tinted) on a 2d canvas. Returns false while the icon is still loading. */
export function drawIcon(c, name, cx, cy, size, color) {
  const img = iconImgs[name];
  if (!img) return false;
  const key = name + '|' + color;
  let t = iconTint.get(key);
  if (!t) {
    t = document.createElement('canvas');
    t.width = 160; t.height = 160;
    const x = t.getContext('2d');
    x.drawImage(img, 0, 0, 160, 160);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, 160, 160);
    iconTint.set(key, t);
  }
  c.drawImage(t, cx - size / 2, cy - size / 2, size, size);
  return true;
}

/* ---------------------------- geometry ---------------------------- */
/* Геометрия универсальна: 40 клеток (10 на сторону) и быстрая доска 20 (5 на сторону) */
export function cellGeo(i) {
  const per = BOARD.length / 4;                 // клеток на стороне с углами
  const cw = (1000 - 280) / (per - 1);          // ширина боковой клетки: 80 или 180
  const c1 = per, c2 = per * 2, c3 = per * 3;
  if (i === 0) return { x: 860, y: 860, w: 140, h: 140, corner: true };
  if (i < c1) return { x: 860 - i * cw, y: 860, w: cw, h: 140, side: 'bottom' };
  if (i === c1) return { x: 0, y: 860, w: 140, h: 140, corner: true };
  if (i < c2) return { x: 0, y: 860 - (i - c1) * cw, w: 140, h: cw, side: 'left' };
  if (i === c2) return { x: 0, y: 0, w: 140, h: 140, corner: true };
  if (i < c3) return { x: 140 + (i - c2 - 1) * cw, y: 0, w: cw, h: 140, side: 'top' };
  if (i === c3) return { x: 860, y: 0, w: 140, h: 140, corner: true };
  return { x: 860, y: 140 + (i - c3 - 1) * cw, w: 140, h: cw, side: 'right' };
}
export function bandRect(g) {
  const t = 26;
  switch (g.side) {
    case 'bottom': return { x: g.x, y: g.y, w: g.w, h: t };
    case 'top': return { x: g.x, y: g.y + g.h - t, w: g.w, h: t };
    case 'left': return { x: g.x + g.w - t, y: g.y, w: t, h: g.h };
    default: return { x: g.x, y: g.y, w: t, h: g.h };
  }
}
export function contentBox(g) {
  if (g.corner) return { x: g.x, y: g.y, w: g.w, h: g.h };
  const t = 26;
  switch (g.side) {
    case 'bottom': return { x: g.x, y: g.y + t, w: g.w, h: g.h - t };
    case 'top': return { x: g.x, y: g.y, w: g.w, h: g.h - t };
    case 'left': return { x: g.x, y: g.y, w: g.w - t, h: g.h };
    default: return { x: g.x + t, y: g.y, w: g.w - t, h: g.h };
  }
}
export function ownerDotPos(g) {
  switch (g.side) {
    case 'bottom': return { x: g.x + 10, y: g.y + g.h - 10 };
    case 'top': return { x: g.x + 10, y: g.y + 10 };
    case 'left': return { x: g.x + 10, y: g.y + g.h - 10 };
    default: return { x: g.x + g.w - 10, y: g.y + g.h - 10 };
  }
}
/* Смещения фишек на клетке: 2–4 игрока — квадрат 2×2, 5–6 — колонки 2×3.
   Расстояния подобраны под крупные фишки (см. drawTokens): соседи соприкасаются,
   но не наезжают друг на друга и не выходят за клетку. */
export const TOKEN_OFF = [[-18, -18], [18, -18], [-18, 18], [18, 18]];
export function tokenOff(pi) {
  if (players.length <= 4) return TOKEN_OFF[pi] || [0, 0];
  const col = pi & 1, row = (pi / 2) | 0;
  return [col ? 19 : -19, [-24, 0, 24][row] || 0];
}
export function tokenXY(pi, cell) {
  const g = cellGeo(cell), c = contentBox(g);
  const o = tokenOff(pi);
  const per = BOARD.length / 4;
  if (cell === 0) return { x: 930 + o[0] * 0.8, y: 956 + o[1] * 0.8 };
  if (cell === 2 * per) return { x: 70 + o[0] * 0.8, y: 108 + o[1] * 0.8 };
  if (cell === 3 * per) return { x: 930 + o[0] * 0.8, y: 108 + o[1] * 0.8 };
  return { x: c.x + c.w / 2 + o[0], y: c.y + c.h / 2 + o[1] };
}

/* ---------------------------- layout ---------------------------- */
export function computeLayout() {
  const aspect = W / Math.max(1, H);
  const l = {};
  if (aspect < 1.2) {
    l.kind = 'portrait';
    const ratio = clamp(H / W, 1.62, 2.7);
    VW = 1000; VH = 1000 * ratio;
    l.px = 16; l.py = 1016; l.pw = 968; l.ph = VH - 1032;
  } else {
    l.kind = 'land';
    VH = 1000; VW = clamp(1000 * W / H, 1456, 2400);
    l.px = 1012; l.py = 0; l.pw = VW - 1022; l.ph = 1000;
  }
  scale = Math.min(W / VW, H / VH);
  offX = (W - VW * scale) / 2;
  offY = (H - VH * scale) / 2;

  if (l.kind === 'portrait') {
    l.panelMode = 'stack';
    layoutStack(l);
  } else {
    l.panelMode = l.pw >= 900 ? 'stack' : 'column';
    if (l.panelMode === 'stack') layoutStack(l); else layoutColumn(l);
  }
  L = l;
}

export function layoutStack(l) {
  const p = 18, g = 12;
  const innerX = l.px + p, innerW = l.pw - 2 * p;
  const H1 = 210, H2 = 132;
  const aw = clamp(innerW * 0.31, 280, 360);
  const dw = clamp(innerW * 0.27, 240, 330);
  l.ax = innerX; l.ay = l.py + p; l.aw = aw; l.ah = H1;
  l.dx = l.ax + aw + g; l.dy = l.ay; l.dw = dw; l.dh = H1;
  l.bx = l.dx + dw + g; l.by = l.ay; l.bw = Math.max(240, innerX + innerW - l.bx); l.bh = H1;
  const dcx = l.dx + l.dw / 2;
  l.dice = { s: 92, x1: dcx - 101, x2: dcx + 9, y: l.dy + 24, sy: l.dy + 162, fs: 24, cx: dcx };
  const plY = l.ay + H1 + 14;
  l.players = { x: innerX, y: plY, w: innerW, h: H2, gap: 10 };
  const ly = plY + H2 + 14, lh = l.py + l.ph - p - ly;
  l.log = { x: innerX, y: ly, w: innerW, h: lh, tx: innerX + 22, top: ly + 58, tw: innerW - 44, bottom: ly + lh - 14, fs: 27, lh: 33, headX: innerX + 22, headY: ly + 30 };
}

export function layoutColumn(l) {
  const p = 16;
  const ix = l.px + p, iw = l.pw - 2 * p;
  l.ax = ix; l.ay = l.py + p; l.aw = iw; l.ah = 124;
  l.dx = ix; l.dy = l.ay + 124 + 10; l.dw = iw; l.dh = 132;
  const dcx = l.dx + l.dw / 2;
  l.dice = { s: 72, x1: dcx - 80, x2: dcx + 8, y: l.dy + 10, sy: l.dy + 110, fs: 23, cx: dcx };
  l.bx = ix; l.by = l.dy + 132 + 10; l.bw = iw; l.bh = 236;
  l.players = { x: ix, y: 532, w: iw, h: 66, gap: 6, areaH: 282 };
  const ly = l.py + l.ph - 176;
  l.log = { x: ix, y: ly, w: iw, h: 160, tx: ix + 18, top: ly + 40, tw: iw - 36, bottom: ly + 160 - 8, fs: 21, lh: 25, headX: ix + 18, headY: ly + 22 };
}

/* ---------------------------- draw primitives ---------------------------- */
export function rrPath(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
export function fillRR(c, x, y, w, h, r, fill, stroke, lw) {
  rrPath(c, x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1.5; c.stroke(); }
}
export function setFont(c, size, weight) { c.font = (weight || 600) + ' ' + size + 'px ' + FONT; }
export function txt(c, s, x, y, size, weight, color, align, baseline) {
  setFont(c, size, weight);
  c.fillStyle = color;
  c.textAlign = align === 'start' ? 'left' : align === 'end' ? 'right' : (align || 'center');
  c.textBaseline = baseline || 'middle';
  c.fillText(String(s), x, y);
}
export function mw(c, s, size, weight) { setFont(c, size, weight); return c.measureText(String(s)).width; }
export function wrap(c, s, size, maxW, weight) {
  const words = String(s).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (line && mw(c, t, size, weight) > maxW) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
export function fitSize(c, s, size, weight, maxW) {
  const w = mw(c, s, size, weight);
  return w > maxW ? size * maxW / w : size;
}
export function ellipsis(c, s, size, weight, maxW) {
  s = String(s);
  if (mw(c, s, size, weight) <= maxW) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (mw(c, s.slice(0, mid) + '…', size, weight) <= maxW) lo = mid; else hi = mid - 1;
  }
  return s.slice(0, lo).trimEnd() + '…';
}
export function spaced(c, s, x, y, size, weight, color, spacing, align) {
  setFont(c, size, weight);
  c.fillStyle = color; c.textBaseline = 'middle'; c.textAlign = 'left';
  const chars = Array.from(String(s));
  const ws = chars.map(ch => c.measureText(ch).width);
  let total = 0;
  for (const w of ws) total += w;
  total += spacing * Math.max(0, chars.length - 1);
  let cx = align === 'start' || align === 'left' ? x : align === 'end' || align === 'right' ? x - total : x - total / 2;
  for (let i = 0; i < chars.length; i++) { c.fillText(chars[i], cx, y); cx += ws[i] + spacing; }
  return total;
}

/* generic button (registers a hit-area unless disabled) */
export function drawButton(c, o) {
  if (!o.disabled && o.act) hitAreas.push({ x: o.x, y: o.y, w: o.w, h: o.h, act: o.act, value: o.value });
  c.save();
  if (o.disabled) c.globalAlpha *= 0.55;
  const r = Math.min(22, o.h * 0.28);
  rrPath(c, o.x, o.y, o.w, o.h, r);
  if (o.fill === 'grad:gold') {
    const g = c.createLinearGradient(o.x, o.y, o.x + o.w, o.y + o.h);
    g.addColorStop(0, '#fcd34d'); g.addColorStop(1, '#f59e0b');
    c.fillStyle = g;
  } else c.fillStyle = o.fill || '#334155';
  c.fill();
  c.lineWidth = 1.5;
  c.strokeStyle = o.stroke || 'rgba(255,255,255,0.14)';
  c.stroke();

  const fs = o.fontSize || 34;
  const cy = o.y + o.h / 2 + 1;
  if (o.icon) {
    setFont(c, fs, 800);
    const iw = o.iconSize || fs * 1.15;
    const tw = o.label ? c.measureText(o.label).width : 0;
    const gap = o.label ? fs * 0.35 : 0;
    const total = iw + tw + gap;
    const startX = o.x + o.w / 2 - total / 2;
    drawIcon(c, o.icon, startX + iw / 2, cy, iw, o.iconColor || o.color || '#ffffff');
    if (o.label) {
      txt(c, o.label, startX + iw + gap, cy, fs, 800, o.color || '#ffffff', 'start');
    }
  } else if (o.label) {
    let fsz = fs;
    const maxW = o.w - 20;
    setFont(c, fsz, 800);
    const w = c.measureText(o.label).width;
    if (w > maxW) fsz = fsz * maxW / w;
    txt(c, o.label, o.x + o.w / 2, cy, fsz, 800, o.color || '#ffffff');
  }
  c.restore();
}

