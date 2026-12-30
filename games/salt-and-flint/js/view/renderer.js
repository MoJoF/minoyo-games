// Картинка матча на Canvas 2D. Только читает состояние: правила матча о ней не знают.
import { BUILDINGS, UNITS } from '../data/rules.js';
import { BLOCK } from '../sim/grid.js';
import { GROUND } from '../sim/terrain.js';
import { cellNoise } from '../sim/random.js';
import { createGround } from './ground.js';
import { HALF_H, HALF_W, depthOf, toScreen } from './iso.js';
import { CHIMNEYS, FLAGS } from './looks.js';
import { PERSON, SIDES } from './sprites.js';

const GOOD = '#b9c46c', BAD = '#e0602f', LIGHT = '#e9dfc2', DARK = '#1d1a26', FEET = 43, FALLEN = 12, SNAG = 14;   // FEET — ряд ступней в кадре; SNAG — коряга в decor.png, за ней камыш, до неё мелочи для травы

/**
 * Кадр листа для человека.
 * @param {object} u - Человек из состояния матча.
 * @param {number} time - Время картинки в миллисекундах.
 * @returns {number} Номер кадра от 0 до 11: стоит 0–1, шаг 2–7, действие 8–11 (замах, удар, продолжение, возврат).
 */
export function frameOf(u, time) {
  const idle = Math.floor(time / 650 + u.id * 0.37) % 2;
  if (u.act === 'walk') return 2 + (Math.floor(time / 95 + u.id * 0.7) % 6);
  if (u.act === 'work') return [8, 8, 8, 9, 10, 10, 11, 11][Math.floor(time / 95 + u.id * 3) % 8];
  if (u.act === 'fight') { const part = u.cool / UNITS[u.kind].cool; return part > 0.86 ? 9 : part > 0.7 ? 10 : part > 0.55 ? 11 : part < 0.3 ? 8 : idle; }
  return idle;
}

/**
 * Куда повёрнут человек на экране.
 * @param {number} lx - Направление по x карты.
 * @param {number} ly - Направление по y карты.
 * @returns {{ back: number, left: number }} back 1 — спиной к зрителю, left 1 — смотрит влево.
 */
export const facing = (lx, ly) => ({ back: lx + ly < -0.15 ? 1 : 0, left: lx - ly < 0 ? 1 : 0 });

export function createRenderer(canvas, camera, match, sprites, effects) {
  const c = canvas.getContext('2d', { alpha: false }), ground = createGround(match, sprites.ground), { grid } = match, n = grid.n; let still = [], version = 0, now = 0;

  /** Деревья и скалы меняются редко: их список собирается заново, только когда изменилась карта. */
  function gather() {
    version = grid.version; still = [];
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = (i - x) / n, r = cellNoise(x, y, 21), [px, py] = toScreen(x + 0.5, y + 0.5), at = { d: depthOf(x + 0.5, y + 0.5), px, py };
      if (grid.block[i] === BLOCK.tree) still.push({ ...at, px: px + Math.round(r * 12 - 6), img: sprites.spruce, frame: r > 0.96 ? 3 : Math.floor(r * 61) % 3, w: 64, tall: 96, foot: 88 });
      else if (grid.ground[i] === GROUND.rock) still.push({ ...at, img: sprites.rock, frame: Math.floor(r * 2), w: 64, tall: 64, foot: 48 });
      else if (!grid.at[i] && (grid.ground[i] === GROUND.grass || grid.ground[i] === GROUND.flowers)) {   // мелочи на траве: у воды камыш
        const shore = [i - 1, i + 1, i - n, i + n].some((k) => grid.ground[k] === GROUND.water); if (r < (shore ? 0.3 : 0.075)) still.push({ ...at, px: px + Math.floor(r * 900) % 21 - 10, img: sprites.decor, frame: shore ? r < 0.05 ? SNAG : SNAG + 1 : Math.floor(r * 5000) % SNAG, w: 32, tall: 32, foot: 28 });
      }
    }
  }
  const snap = (v) => Math.round(v * camera.zoom) / camera.zoom;
  /** Ромб клеток: сплошной или с крестом, чтобы запрет был виден не только цветом. */
  function diamond(x, y, size, color, cross) {
    const [ax, ay] = toScreen(x, y), w = size * HALF_W, h = size * HALF_H; c.fillStyle = color; c.globalAlpha = 0.45;
    c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + w, ay + h); c.lineTo(ax, ay + 2 * h); c.lineTo(ax - w, ay + h); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = color; c.lineWidth = 2; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + w, ay + h); c.lineTo(ax, ay + 2 * h); c.lineTo(ax - w, ay + h); c.closePath(); if (cross) { c.moveTo(ax - w / 2, ay + h / 2); c.lineTo(ax + w / 2, ay + h * 1.5); c.moveTo(ax + w / 2, ay + h / 2); c.lineTo(ax - w / 2, ay + h * 1.5); } c.stroke();
  }
  function ring(px, py, color, w = 15) { c.strokeStyle = color; c.lineWidth = 2; c.beginPath(); c.ellipse(px, py, w, w / 2, 0, 0, Math.PI * 2); c.stroke(); }
  function bar(px, py, part, own, wide) { const w = wide, x = snap(px - w / 2), y = snap(py); c.fillStyle = DARK; c.fillRect(x - 1, y - 1, w + 2, 5); c.fillStyle = own ? GOOD : BAD; c.fillRect(x, y, Math.max(1, Math.round(w * part)), 3); }

  function building(b, ghost) {
    const img = sprites.buildings[b.kind]?.[b.side]; if (!img) return;
    const size = BUILDINGS[b.kind].size, [px, py] = toScreen(b.x + size, b.y + size), left = px - img.width / 2, top = py - img.height;
    if (ghost) { c.globalAlpha = 0.75; c.drawImage(img, left, top); c.globalAlpha = 1; return; }
    if (b.done) { c.drawImage(img, left, top); const flag = FLAGS[b.kind]; if (flag) c.drawImage(sprites.flags[b.side], (Math.floor(now / 170) % 4) * 40, 0, 40, 32, left + flag[0], top + flag[1], 40, 32); return; }
    const part = Math.min(1, b.work / BUILDINGS[b.kind].work), rows = Math.round(img.height * part);   // стройка растёт снизу вверх
    c.globalAlpha = 0.3; c.drawImage(img, left, top); c.globalAlpha = 1; if (rows) c.drawImage(img, 0, img.height - rows, img.width, rows, left, top + img.height - rows, img.width, rows);
  }
  function person(o) {
    const { u, px, py } = o, { back, left } = facing(u.lx, u.ly), sheet = sprites.units[u.kind][u.side][left], x = snap(px), y = snap(py);
    c.fillStyle = 'rgba(29,26,38,0.35)'; c.fillRect(x - 11, y - 2, 22, 4); c.fillRect(x - 8, y - 4, 16, 8);
    c.drawImage(sheet, o.frame * PERSON, back * PERSON, PERSON, PERSON, x - PERSON / 2, y - FEET, PERSON, PERSON);
    if (u.load?.stock === 'wood') for (let i = 0; i < 2; i++) { const ly = y - 25 + i * 5, lx = x - 13 + i * 2; c.fillStyle = DARK; c.fillRect(lx - 1, ly - 1, 26, 7); c.fillStyle = '#7a4a32'; c.fillRect(lx, ly, 24, 5); c.fillStyle = '#a8703f'; c.fillRect(lx, ly, 24, 2); c.fillStyle = '#91583a'; c.fillRect(lx + 6, ly + 3, 5, 1); c.fillRect(lx + 14, ly + 2, 4, 1); c.fillStyle = '#efc978'; c.fillRect(left ? lx : lx + 20, ly, 4, 5); c.fillStyle = '#bd8545'; c.fillRect((left ? lx : lx + 20) + 1, ly + 1, 2, 3); }
    else if (u.load) { c.fillStyle = DARK; c.fillRect(x - 9, y - 23, 18, 12); c.fillStyle = '#91583a'; c.fillRect(x - 8, y - 17, 16, 5); c.fillStyle = '#d19a4e'; c.fillRect(x - 8, y - 17, 16, 1); c.fillRect(x - 4, y - 16, 1, 4); c.fillRect(x + 3, y - 16, 1, 4); for (const [i, color] of ['#86a557', '#e0602f', '#a0b562', '#e0602f'].entries()) { c.fillStyle = color; c.fillRect(x - 8 + i * 4, y - 22 + (i % 2), 4, 5 - (i % 2)); } }
  }
  /** Флажок отряда: у своих прямой, у чужих с вырезом, поэтому стороны видны и без цвета. */
  function banner(px, py, squad, selected) {
    const own = squad.side === 0, x = snap(px), y = snap(py) - 72, [dark, main, soft, light] = SIDES[squad.side];
    c.fillStyle = DARK; c.fillRect(x - 3, y - 4, 4, 30); c.fillRect(x, y - 1, 24, 18); c.fillStyle = '#a8703f'; c.fillRect(x - 2, y - 2, 2, 27); c.fillStyle = '#ffc94a'; c.fillRect(x - 2, y - 3, 2, 2);
    c.fillStyle = selected ? soft : main; c.fillRect(x + 1, y, 22, 16); c.fillStyle = selected ? LIGHT : light; c.fillRect(x + 1, y, 22, 1); c.fillStyle = dark; c.fillRect(x + 1, y + 14, 22, 2);
    if (!own) { c.fillStyle = DARK; for (let i = 0; i < 6; i++) c.fillRect(x + 23 - i, y + 3 + i, i + 2, 10 - i * 2 > 0 ? 10 - i * 2 : 1); }
    c.drawImage(sprites.icons, (squad.kind === 'archer' ? 7 : 6) * 32, 0, 32, 32, x + (own ? 4 : 2), y, 16, 16);
  }

  return {
    /** alpha — доля шага матча, прошедшая с последнего расчёта; scene — выделение, призрак стройки, рамка. */
    draw(alpha, time, scene) {
      const { state } = match, view = camera.view(), [l, t, r, b] = view, z = camera.zoom; now = time;
      c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = z < 1; c.fillStyle = DARK; c.fillRect(0, 0, camera.w, camera.h);
      c.setTransform(z, 0, 0, z, Math.round(camera.w / 2 - camera.x * z), Math.round(camera.h / 2 - camera.y * z));
      ground.draw(c, view, time, z); if (version !== grid.version) gather();

      const list = still.filter((o) => o.px > l - 42 && o.px < r + 42 && o.py > t - 20 && o.py < b + 90), people = [];
      for (const h of state.buildings) {
        const { size, flat, open } = BUILDINGS[h.kind], [px, py] = toScreen(h.x + size, h.y + size); if (px + size * HALF_W < l || px - size * HALF_W > r || py < t || py - size * 32 - 150 > b) continue;
        if (flat) { if (!h.done) diamond(h.x, h.y, 1, '#d19a4e', false); continue; }
        if (open) building(h); else list.push({ d: depthOf(h.x, h.y, size), h });
        if (h.done && scene.playing) {
          const vent = CHIMNEYS[h.kind], img = sprites.buildings[h.kind][h.side], part = h.hp / BUILDINGS[h.kind].hp;
          if (part < 0.6) { if (Math.random() < 0.18) effects.smoke(px, py - size * 32 - 20, part < 0.3 || Math.random() < 0.3, 40); } else if (vent && Math.random() < 0.035) effects.smoke(px - img.width / 2 + vent[0], py - img.height + vent[1], false, 3);
        }
      }
      for (const f of effects.fallen) { const [px, py] = toScreen(f.x, f.y); c.globalAlpha = Math.min(1, f.left / 1500); c.drawImage(sprites.units[f.kind][f.side][0], FALLEN * PERSON, 0, PERSON, PERSON, px - PERSON / 2, py - FEET + 4, PERSON, PERSON); } c.globalAlpha = 1;
      for (const u of state.units) {
        const x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha, [px, py] = toScreen(x, y); if (px < l - 28 || px > r + 28 || py < t - 8 || py > b + 60) continue;
        const o = { d: depthOf(x, y), u, px, py, frame: frameOf(u, time) }; list.push(o); people.push(o);
      }
      for (const o of people) if (scene.squads.has(o.u.squad)) ring(snap(o.px), snap(o.py), LIGHT); else if (scene.focus && o.u.squad === scene.focus) ring(snap(o.px), snap(o.py), BAD);
      const picked = state.buildings.find((h) => h.id === scene.building); if (picked) diamond(picked.x, picked.y, BUILDINGS[picked.kind].size, LIGHT, false);

      list.sort((p, q) => p.d - q.d);
      for (const o of list) {
        if (o.u) person(o); else if (o.h) building(o.h);
        else c.drawImage(o.img, o.frame * o.w, 0, o.w, o.tall, o.px - o.w / 2, o.py - o.foot, o.w, o.tall);
      }
      for (const a of state.shots) {
        const k = 1 - (a.left - alpha) / a.time, [px, py] = toScreen(a.x + (a.tx - a.x) * k, a.y + (a.ty - a.y) * k), up = 20 + Math.sin(k * Math.PI) * 28, [ex, ey] = toScreen(a.tx - a.x, a.ty - a.y), len = Math.sqrt(ex * ex + ey * ey) || 1;
        const bx = px - (ex / len) * 13, by = py - up - (ey / len) * 13 + Math.cos(k * Math.PI) * 6; c.lineWidth = 2; c.strokeStyle = '#efc978'; c.beginPath(); c.moveTo(px, py - up); c.lineTo(bx, by); c.stroke(); c.fillStyle = '#d3dde0'; c.fillRect(px - 1, py - up - 1, 3, 3); c.fillStyle = LIGHT; c.fillRect(bx - 1, by - 1, 3, 3);
      }
      for (const p of effects.bits) { c.fillStyle = p.color; c.fillRect(snap(p.x), snap(p.y), p.size ?? 2, p.size ?? 2); }
      for (const m of effects.marks) { const [px, py] = toScreen(m.x, m.y); ring(px, py, m.kind === 'attack' ? BAD : GOOD, 8 + (m.left / 600) * 20); if (m.kind === 'attack') { c.fillStyle = BAD; c.fillRect(px - 6, py - 1, 13, 2); c.fillRect(px - 1, py - 4, 2, 9); } }

      // Поверх всего: здоровье, флажки, призрак стройки
      for (const { u, px, py } of people) if (u.kind !== 'villager' ? u.hp < UNITS[u.kind].hp || scene.squads.has(u.squad) : u.hp < UNITS.villager.hp) bar(px, py - 46, u.hp / UNITS[u.kind].hp, u.side === 0, 20);
      for (const h of state.buildings) if (!BUILDINGS[h.kind].flat && ((h.done && h.hp < BUILDINGS[h.kind].hp) || h.id === scene.building)) { const { size, hp } = BUILDINGS[h.kind], [px, py] = toScreen(h.x + size, h.y + size); bar(px, py - size * 32 - 40, h.hp / hp, h.side === 0, size * 24); }
      for (const q of state.squads) { const men = match.members(q.id); if (!men.length) continue; const lead = men.reduce((a, u) => { a[0] += (u.px + (u.x - u.px) * alpha) / men.length; a[1] += (u.py + (u.y - u.py) * alpha) / men.length; return a; }, [0, 0]); banner(...toScreen(...lead), q, scene.squads.has(q.id)); }
      if (scene.plan) for (const cell of scene.plan.cells) { const size = BUILDINGS[scene.plan.kind].size; diamond(cell.x, cell.y, size, cell.why ? BAD : GOOD, !!cell.why); building({ kind: scene.plan.kind, side: 0, x: cell.x, y: cell.y }, true); }
      if (scene.wish) { const [px, py] = toScreen(scene.wish.x, scene.wish.y), beat = 18 + Math.sin(time / 160) * 4; ring(px, py, scene.wish.kind === 'attack' ? BAD : GOOD, beat); ring(px, py, LIGHT, beat - 7); }

      // Надписи и рамка — в точках экрана, чтобы текст был чётким
      c.setTransform(1, 0, 0, 1, 0, 0); const font = Math.round(13 * camera.ratio); c.font = `bold ${font}px ui-monospace, Menlo, Consolas, monospace`; c.textAlign = 'left'; c.textBaseline = 'middle';
      for (const o of effects.notes) { const [x, y] = camera.toView(o.px, o.py - 52 - (1100 - o.left) / 30), s = Math.round(20 * camera.ratio); c.globalAlpha = Math.min(1, o.left / 400); c.drawImage(sprites.icons, o.icon * 32, 0, 32, 32, Math.round(x - s), Math.round(y - s / 2), s, s); c.lineWidth = 3 * camera.ratio; c.strokeStyle = DARK; c.strokeText(o.text, x + 2, y); c.fillStyle = LIGHT; c.fillText(o.text, x + 2, y); } c.globalAlpha = 1;
      if (scene.box) { const [x0, y0, x1, y1] = scene.box; c.lineWidth = Math.max(1, camera.ratio); c.strokeStyle = LIGHT; c.fillStyle = 'rgba(233,223,194,0.14)'; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.strokeRect(x0, y0, x1 - x0, y1 - y0); }
      if (scene.cursor) { const [x, y] = scene.cursor, k = Math.max(2, Math.round(2 * camera.ratio)); for (const [i, j, w, h] of [[-7, -1, 5, 2], [2, -1, 5, 2], [-1, -7, 2, 5], [-1, 2, 2, 5]]) { c.fillStyle = DARK; c.fillRect(x + i * k - 2, y + j * k - 2, w * k + 4, h * k + 4); } for (const [i, j, w, h] of [[-7, -1, 5, 2], [2, -1, 5, 2], [-1, -7, 2, 5], [-1, 2, 2, 5]]) { c.fillStyle = LIGHT; c.fillRect(x + i * k, y + j * k, w * k, h * k); } }
    },
  };
}
