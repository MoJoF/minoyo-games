// Метки поверх мира: выбор, зоны снабжения, дальность, призрак стройки, снаряды, полоски, значки, надписи, рамка и прицел.
import { BUILDINGS, UNITS } from '../data/rules.js';
import { highBonus } from '../sim/battle.js';
import { HALF_H, HALF_W, toScreen } from './iso.js';
import { ICON } from './looks.js';
import { LIFT } from './relief.js';
import { footOf } from './pick.js';
import { SIDES } from './sprites.js';

const GOOD = '#2fe08c', BAD = '#ff4a5c', LIGHT = '#b0f8ff', DARK = '#0b0a1a', OCHRE = '#ffb52e';
/** Высота полоски здоровья над ногами. */
const HEAD = { ram: 54, trebuchet: 94 };

/**
 * Точки круга на карте.
 * @param {number} x - Середина x.
 * @param {number} y - Середина y.
 * @param {number} r - Радиус в клетках.
 * @param {number} n - Сторона карты.
 * @returns {([number, number]|null)[]} Точки по кругу; null там, где круг вышел за карту и линия прерывается.
 */
export function circlePoints(x, y, r, n) {
  const count = Math.max(24, Math.ceil(r * 12));
  return Array.from({ length: count + 1 }, (_, i) => {
    const a = (i / count) * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; return px >= 0 && py >= 0 && px <= n && py <= n ? [px, py] : null;
  });
}

/**
 * Где сейчас снаряд.
 * @param {object} a - Снаряд из состояния матча.
 * @param {number} alpha - Доля шага.
 * @returns {number} Доля пути от 0 до 1.
 */
export const flight = (a, alpha) => Math.max(0, Math.min(1, 1 - (a.left - alpha) / a.time));

/**
 * @param {object} match - Матч.
 * @param {object} relief - Рельеф.
 * @param {object} eyes - Глаза игрока.
 * @param {object} sprites - Рисунки.
 * @param {object} camera - Камера.
 */
export function createMarks(match, relief, eyes, sprites, camera) {
  const n = relief.n, zonePaths = new WeakMap(), rangePaths = new Map();

  function circle(x, y, r) {
    const path = new Path2D(); let down = false;
    for (const p of circlePoints(x, y, r, n)) { if (!p) { down = false; continue; } const [px, py] = relief.point(p[0], p[1]); if (down) path.lineTo(px, py); else path.moveTo(px, py); down = true; }
    return path;
  }
  function dashed(c, path, color, zoom) {
    const k = zoom < 1 ? 1 / zoom : 1; c.setLineDash([7 * k, 6 * k]); c.lineWidth = 3 * k; c.strokeStyle = 'rgba(5,4,18,0.55)'; c.stroke(path); c.lineWidth = 1.5 * k; c.strokeStyle = color; c.stroke(path); c.setLineDash([]);
  }
  /** Угол клетки в пикселях рисунка по высотам самой клетки; за краем карты земля ровная. */
  function corner(c, x, y, i, j, first) {
    const [px, py] = toScreen(x + i, y + j), up = x >= 0 && y >= 0 && x < n && y < n ? relief.corners[(y * n + x) * 4 + j * 2 + i] * LIFT : 0;
    if (first) c.moveTo(px, py - up); else c.lineTo(px, py - up);
  }
  function cell(c, x, y) { c.beginPath(); corner(c, x, y, 0, 0, true); corner(c, x, y, 1, 0); corner(c, x, y, 1, 1); corner(c, x, y, 0, 1); c.closePath(); }
  function ring(c, px, py, color, w) { c.strokeStyle = color; c.lineWidth = 2; c.beginPath(); c.ellipse(px, py, w, w / 2, 0, 0, Math.PI * 2); c.stroke(); }
  const even = (v) => 2 * Math.round(v / 2);
  /** Сгусток плазмы: тёмный край, цвет, светлая середина. */
  function ball(c, x, y, r, rim, body, core) { c.fillStyle = rim; c.fillRect(x - r, y - r + 2, r * 2, r * 2 - 4); c.fillRect(x - r + 2, y - r, r * 2 - 4, r * 2); c.fillStyle = body; c.fillRect(x - r + 2, y - r + 2, r * 2 - 4, r * 2 - 4); c.fillStyle = core; c.fillRect(x - 2, y - 2, r > 4 ? 4 : 2, r > 4 ? 4 : 2); }
  function bar(c, px, py, part, own, w, snap) { const x = snap(px - w / 2), y = snap(py); c.fillStyle = DARK; c.fillRect(x - 1, y - 1, w + 2, 5); c.fillStyle = own ? GOOD : BAD; c.fillRect(x, y, Math.max(1, Math.round(w * part)), 3); }
  const icon = (c, name, x, y, s) => c.drawImage(sprites.icons, ICON[name] * 32, 0, 32, 32, x, y, s, s);

  return {
    /** Круги снабжения: пока выбран отряд, штаб или полевой склад, или ставится склад. */
    zones(c, scene, picked, zoom) {
      if (!(scene.squads.size || (picked && BUILDINGS[picked.kind].supply) || scene.plan?.kind === 'depot')) return;
      for (const z of match.zones(eyes.me)) { let path = zonePaths.get(z); if (!path) zonePaths.set(z, (path = circle(z.x, z.y, z.r))); dashed(c, path, OCHRE, zoom); }
    },
    /** Дальность стрельбы выбранной башни или штаба и обводка самой постройки. */
    picked(c, b, zoom) {
      const { size, shoot } = BUILDINGS[b.kind], [px, py] = footOf(b, size, relief), w = size * HALF_W + 6, h = size * HALF_H + 3, mid = py - size * HALF_H;
      if (shoot && b.done) {
        const key = `${b.x},${b.y},${b.kind}`; let path = rangePaths.get(key);
        if (!path) rangePaths.set(key, (path = circle(b.x + size / 2, b.y + size / 2, shoot.range + highBonus(relief.high[b.y * n + b.x]))));
        dashed(c, path, LIGHT, zoom);
      }
      c.beginPath(); c.moveTo(px, mid - h); c.lineTo(px + w, mid); c.lineTo(px, mid + h); c.lineTo(px - w, mid); c.closePath(); c.fillStyle = 'rgba(176,248,255,0.16)'; c.fill(); c.strokeStyle = DARK; c.lineWidth = 4; c.stroke(); c.strokeStyle = LIGHT; c.lineWidth = 2; c.stroke();
    },
    /** Круг под выбранным бойцом или целью; под машиной шире. */
    select(c, o, chosen, snap) { ring(c, snap(o.px), snap(o.py), chosen ? LIGHT : BAD, UNITS[o.u.kind].machine ? 36 : 15); },
    /** Дорога, которую ещё не проложили. */
    roadSite(c, x, y) { cell(c, x, y); c.fillStyle = OCHRE; c.globalAlpha = 0.45; c.fill(); c.globalAlpha = 1; },
    /** Болты бластеров цвета своей стороны, сгустки плазмы и заряды мортиры. */
    shots(c, list, alpha) {
      for (const a of list) {
        const k = flight(a, alpha), x = a.x + (a.tx - a.x) * k, y = a.y + (a.ty - a.y) * k; if (!eyes.sees(x, y)) continue;
        const [px, py] = toScreen(x, y), from = relief.lift(a.x, a.y), level = from + (relief.lift(a.tx, a.ty) - from) * k;
        if (a.splash > 0) {
          const far = Math.hypot(a.tx - a.x, a.ty - a.y), high = Math.sin(k * Math.PI) * (20 + far * 9), up = level + 34 * (1 - k) + high, ground = py - relief.lift(x, y), wide = 2 * Math.round(5 - Math.min(2, high / 60));
          c.fillStyle = 'rgba(255,60,157,0.35)'; c.fillRect(px - wide, ground - 2, wide * 2, 4); c.fillRect(px - wide + 4, ground - 4, wide * 2 - 8, 8);
          ball(c, even(px), even(py - up), 6, '#7d1c66', '#ff3c9d', '#ffb4dc'); continue;
        }
        const up = level + 22, ex = (a.tx - a.x - (a.ty - a.y)) * HALF_W, ey = (a.tx - a.x + (a.ty - a.y)) * HALF_H, len = Math.hypot(ex, ey) || 1;
        if (a.heavy) { for (let i = 3; i > 0; i--) { c.fillStyle = i > 1 ? '#93301f' : '#ff7431'; c.fillRect(even(px - (ex / len) * i * 6), even(py - up - (ey / len) * i * 6), 4 - (i >> 1) * 2 || 2, 2); } ball(c, even(px), even(py - up), 4, '#ff7431', '#ffb52e', '#ffeaa0'); continue; }
        const [, , soft, pale] = SIDES[a.side]; for (let i = 0; i < 7; i++) { const bx = even(px - (ex / len) * i * 2), by = even(py - up - (ey / len) * i * 2); c.fillStyle = soft; c.fillRect(bx, by - (Math.abs(ex) > Math.abs(ey) ? 2 : 0), Math.abs(ex) > Math.abs(ey) ? 2 : 4, Math.abs(ex) > Math.abs(ey) ? 4 : 2); }
        for (let i = 0; i < 6; i++) { c.fillStyle = i < 3 ? '#f6fcff' : pale; c.fillRect(even(px - (ex / len) * i * 2), even(py - up - (ey / len) * i * 2), 2, 2); }
      }
    },
    /** Здоровье людей: у раненых и у выбранных бойцов. */
    unitBar(c, o, chosen, snap) { const { u } = o, full = UNITS[u.kind].hp; if (u.hp < full || (u.kind !== 'villager' && chosen.has(u.squad))) bar(c, o.px, o.py - (HEAD[u.kind] ?? 46), u.hp / full, eyes.friend(u.side), UNITS[u.kind].machine ? 40 : 20, snap); },
    /** Здоровье здания и значки починки и закрытия. tall — высота здания на рисунке. */
    houseBar(c, o, tall, chosen, zoom, snap) {
      const { h, size, px, py } = o, rule = BUILDINGS[h.kind], y = py - tall - 8, hurt = (h.done && h.hp < rule.hp) || h.id === chosen;
      if (hurt && !rule.flat) bar(c, px, y, h.hp / rule.hp, eyes.friend(h.side), size * 24, snap);
      if (h.side !== eyes.me || h.old) return;
      const s = zoom < 1 ? 32 : 16, many = (h.mend ? 1 : 0) + (h.duty === 0 ? 1 : 0); if (!many) return; let x = snap(px - (many * (s + 4) - 4) / 2);
      for (const [on, name] of [[h.mend, 'mend'], [h.duty === 0, 'stop']]) { if (!on) continue; c.fillStyle = DARK; c.fillRect(x - 2, snap(y - s - 6), s + 4, s + 4); icon(c, name, x, snap(y - s - 4), s); x += s + 4; }
    },
    /** Призрак стройки: ромбы по земле и полупрозрачный рисунок. image(kind, x, y) даёт рисунок клетки. */
    plan(c, plan, image) {
      const { size } = BUILDINGS[plan.kind];
      for (const spot of plan.cells) {
        const color = spot.why ? BAD : GOOD; c.fillStyle = color; c.strokeStyle = color; c.lineWidth = 2;
        for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { cell(c, spot.x + i, spot.y + j); c.globalAlpha = 0.4; c.fill(); c.globalAlpha = 1; c.stroke(); }
      }
      if (plan.kind !== 'road') for (const spot of [...plan.cells].sort((a, b) => a.x + a.y - b.x - b.y)) {
        if (spot.x < 0 || spot.y < 0 || spot.x >= n || spot.y >= n) continue;
        const img = image(plan.kind, spot.x, spot.y), [px, py] = footOf(spot, size, relief); c.globalAlpha = 0.65; c.drawImage(img, px - img.width / 2, py - img.height); c.globalAlpha = 1;
      }
      for (const spot of plan.cells) if (spot.why && spot.x >= 0 && spot.y >= 0 && spot.x < n && spot.y < n) {
        const [px, py] = footOf(spot, size, relief), w = size * HALF_W * 0.5, h = size * HALF_H * 0.5, mid = py - size * HALF_H;
        for (const [width, color] of [[6, DARK], [3, BAD]]) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(px - w, mid - h); c.lineTo(px + w, mid + h); c.moveTo(px + w, mid - h); c.lineTo(px - w, mid + h); c.stroke(); }
      }
    },
    /** Метки отданных приказов и приказ пальцем, который ждёт подтверждения. */
    orders(c, marks, wish, time) {
      for (const m of marks) { const [px, py] = relief.point(m.x, m.y); ring(c, px, py, m.kind === 'attack' ? BAD : GOOD, 8 + (m.left / 600) * 20); if (m.kind === 'attack') { c.fillStyle = BAD; c.fillRect(px - 6, py - 1, 13, 2); c.fillRect(px - 1, py - 4, 2, 9); } }
      if (wish) { const [px, py] = relief.point(wish.x, wish.y), beat = 18 + Math.sin(time / 160) * 4; ring(c, px, py, wish.kind === 'attack' ? BAD : GOOD, beat); ring(c, px, py, LIGHT, beat - 7); }
    },
    /** Надписи, рамка и прицел в точках экрана, чтобы текст был чётким. */
    screen(c, notes, box, cursor) {
      c.setTransform(1, 0, 0, 1, 0, 0); const ratio = camera.ratio, font = Math.round(13 * ratio); c.font = `bold ${font}px ui-monospace, Menlo, Consolas, monospace`; c.textAlign = 'left'; c.textBaseline = 'middle';
      for (const o of notes) { const [x, y] = camera.toView(o.px, o.py - 52 - (1100 - o.left) / 30), s = Math.round(20 * ratio); c.globalAlpha = Math.min(1, o.left / 400); icon(c, o.icon, Math.round(x - s), Math.round(y - s / 2), s); c.lineWidth = 3 * ratio; c.strokeStyle = DARK; c.strokeText(o.text, x + 2, y); c.fillStyle = LIGHT; c.fillText(o.text, x + 2, y); } c.globalAlpha = 1;
      if (box) { const [x0, y0, x1, y1] = box; c.lineWidth = Math.max(1, ratio); c.strokeStyle = LIGHT; c.fillStyle = 'rgba(176,248,255,0.12)'; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.strokeRect(x0, y0, x1 - x0, y1 - y0); }
      if (cursor) {
        const [x, y] = cursor, k = Math.max(2, Math.round(2 * ratio));
        for (const [grow, color] of [[2, DARK], [0, LIGHT]]) { c.fillStyle = color; for (const [i, j, w, h] of [[-7, -1, 5, 2], [2, -1, 5, 2], [-1, -7, 2, 5], [-1, 2, 2, 5]]) c.fillRect(x + i * k - grow, y + j * k - grow, w * k + grow * 2, h * k + grow * 2); }
      }
    },
  };
}
