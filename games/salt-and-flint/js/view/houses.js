// Здания: рисунок, цоколь у склона, флаги и крылья, дым, стройка и проход ворот.
import { BUILDINGS } from '../data/rules.js';
import { CHIMNEYS, FLAGS, SAILS } from './looks.js';
import { HALF_H, HALF_W, toScreen } from './iso.js';
import { LIFT } from './relief.js';
import { footOf } from './pick.js';
import { SECTIONS } from './sprites.js';

const DARK = '#1d1a26', POLE = '#91583a', LIT = '#d19a4e', ROPE = '#c4b9a0';

/**
 * Какую секцию стены или частокола ставить на клетку: соседи по сторонам получают разные.
 * @param {string} kind - Что строим.
 * @param {number} x - Клетка x.
 * @param {number} y - Клетка y.
 * @returns {number} Номер секции, у остальных зданий 0.
 */
export const sectionAt = (kind, x, y) => (SECTIONS[kind] ? (((x + 2 * y) % SECTIONS[kind]) + SECTIONS[kind]) % SECTIONS[kind] : 0);

/**
 * Щель между нижними краями здания и землёй, уходящей вниз.
 * @param {object} relief - Рельеф из createRelief.
 * @param {number} x - Верхняя клетка здания x.
 * @param {number} y - Верхняя клетка здания y.
 * @param {number} size - Сторона здания.
 * @returns {number[][][]|null} Левая и правая грани: точки [пиксель x, край здания y, земля y]; null, если щели нет.
 */
export function plinthEdges(relief, x, y, size) {
  const base = relief.high[y * relief.n + x] * LIFT, far = size - 0.001; let gap = 0;
  const edge = (at) => Array.from({ length: size * 2 + 1 }, (_, k) => {
    const [wx, wy] = at(k / 2), [px, py] = toScreen(wx, wy), drop = Math.max(0, base - relief.lift(x + Math.min(far, wx - x), y + Math.min(far, wy - y))); gap = Math.max(gap, drop);
    return [px, py - base, py - base + drop];
  });
  const faces = [edge((k) => [x + k, y + size]), edge((k) => [x + size, y + size - k])];
  return gap >= 0.5 ? faces : null;
}

/**
 * Какую часть рисунка уже построили: полоса над передними краями ромба, растущая вверх.
 * @param {number} w - Ширина рисунка.
 * @param {number} h - Высота рисунка.
 * @param {number} tall - Высота самого здания на рисунке.
 * @param {number} part - Доля сделанного от 0 до 1.
 * @returns {number[][]} Точки многоугольника в пикселях рисунка.
 */
export function builtShape(w, h, tall, part) {
  const up = Math.round(tall * Math.max(0, Math.min(1, part)));
  return [[0, h - w / 4 - up], [w / 2, h - up], [w, h - w / 4 - up], [w, h], [0, h]];
}

/** Проход в рисунке ворот вдоль оси x: то, что видно сквозь арку. Для другой оси отражается. */
const ARCH = [[72, 173], [72, 128], [80, 115], [92, 108], [104, 106], [114, 113], [114, 153]];

/**
 * @param {object} relief - Рельеф из createRelief.
 * @param {object} sprites - Рисунки из loadSprites.
 * @param {object} effects - Украшения: туда уходит дым.
 */
export function createHouses(relief, sprites, effects) {
  const heights = new Map(), plinths = new Map();
  /** Высота здания на рисунке: пустой верх холста не в счёт. */
  function tall(kind) {
    let v = heights.get(kind); if (v !== undefined) return v; const m = sprites.mask(kind); v = m.h;
    rows: for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.at(x, y)) { v = m.h - y; break rows; }
    heights.set(kind, v); return v;
  }
  function plinth(x, y, size) {
    const key = (y * relief.n + x) * 8 + size; let kept = plinths.get(key); if (kept !== undefined) return kept;
    const faces = plinthEdges(relief, x, y, size);
    kept = faces && faces.map((points) => { const path = new Path2D(); points.forEach(([px, top], i) => (i ? path.lineTo(px, top - 1) : path.moveTo(px, top - 1))); for (let i = points.length - 1; i >= 0; i--) path.lineTo(points[i][0], points[i][2] + 1); path.closePath(); return path; });
    plinths.set(key, kept); return kept;
  }

  function post(c, x, y, h) { c.fillStyle = DARK; c.fillRect(x - 2, y - h - 1, 4, h + 2); c.fillStyle = POLE; c.fillRect(x - 1, y - h, 2, h); c.fillStyle = LIT; c.fillRect(x - 1, y - h, 1, h); }
  function line(c, color, width, ...xy) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(xy[0], xy[1]); for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]); c.stroke(); }

  /** Стройка: площадка с кольями, растущий снизу рисунок и невысокие леса у уровня кладки. */
  function site(c, o) {
    const { img, left, top, px, py, size, h } = o, w = img.width, half = size * HALF_W, part = h.work / BUILDINGS[h.kind].work, full = tall(h.kind), north = py - size * HALF_H * 2, side = py - size * HALF_H;
    c.fillStyle = 'rgba(95,58,46,0.6)'; c.beginPath(); c.moveTo(px, north); c.lineTo(px + half, side); c.lineTo(px, py); c.lineTo(px - half, side); c.fill();
    line(c, ROPE, 1, px - half, side - 7, px, north - 7, px + half, side - 7); post(c, px, north, 9);
    const shape = builtShape(w, img.height, full, part);
    c.save(); c.beginPath(); shape.forEach(([x, y], i) => (i ? c.lineTo(left + x, top + y) : c.moveTo(left + x, top + y))); c.closePath(); c.clip(); c.drawImage(img, left, top); c.restore();
    // Леса идут по двум передним краям и поднимаются вместе с кладкой
    const deck = Math.max(6, Math.round((full - size * HALF_H) * part)), in1 = half - 4, mid = py - deck - 2, edge = side - deck;
    line(c, DARK, 4, px - in1, edge, px, mid, px + in1, edge); line(c, LIT, 2, px - in1, edge, px, mid, px + in1, edge);
    for (const dx of size > 2 ? [-in1, -in1 / 2, 0, in1 / 2, in1] : size > 1 ? [-in1, 0, in1] : [-in1, in1]) post(c, Math.round(px + dx), Math.round(py - 2 - (Math.abs(dx) / in1) * (size * HALF_H - 2)), deck + 9);
    post(c, px - half, side, 9); post(c, px + half, side, 9); line(c, ROPE, 1, px - half, side - 7, px, py - 7, px + half, side - 7);
  }

  return {
    tall,
    /** Всё о месте здания на рисунке: считается при смене списка построек, а не в каждом кадре. */
    record(h, o) {
      const { size } = BUILDINGS[h.kind], [px, py] = footOf(h, size, relief), img = sprites.building(h.kind, h.side, sectionAt(h.kind, h.x, h.y));
      o.h = h; o.d = h.x + h.y + size; o.size = size; o.px = px; o.py = py; o.img = img; o.left = px - img.width / 2; o.top = py - img.height; o.riders = BUILDINGS[h.kind].gate ? o.riders ?? [] : null; return o;
    },
    /** Здание целиком. spin и wave — номера кадров крыльев и полотнища. */
    draw(c, o, spin, wave) {
      const { h, img, left, top } = o, faces = plinth(h.x, h.y, o.size);
      if (faces) { c.fillStyle = '#7a4a32'; c.fill(faces[0]); c.fillStyle = '#4a2f2a'; c.fill(faces[1]); }
      if (!h.done) { site(c, o); return; }
      c.drawImage(img, left, top);
      const flag = FLAGS[h.kind]; if (flag) c.drawImage(sprites.flag(h.side), (h.old ? 0 : wave) * 40, 0, 40, 32, left + flag[0], top + flag[1], 40, 32);
      if (h.kind === 'mill') c.drawImage(sprites.sails, (h.old ? 0 : spin) * 96, 0, 96, 96, left + SAILS[0], top + SAILS[1], 96, 96);
    },
    /** Дым из труб и над разбитым: только у готовых и видимых сейчас. */
    smoke(o) {
      const { h } = o; if (!h.done || h.old) return; const part = h.hp / BUILDINGS[h.kind].hp, vent = CHIMNEYS[h.kind];
      if (part < 0.6) { if (Math.random() < 0.18) effects.smoke(o.px, o.py - tall(h.kind) * 0.6, part < 0.3, o.size * 24); }
      else if (vent && Math.random() < 0.035) effects.smoke(o.left + vent[0], o.top + vent[1], false, 3);
    },
    /** Обрезает дальнейшее рисование проходом ворот. Зовётся между save и restore. */
    clipArch(c, o) {
      const mirror = o.h.kind === 'gatey'; c.beginPath(); ARCH.forEach(([x, y], i) => { const ax = o.left + (mirror ? o.img.width - x : x); if (i) c.lineTo(ax, o.top + y); else c.moveTo(ax, o.top + y); }); c.closePath(); c.clip();
    },
  };
}
