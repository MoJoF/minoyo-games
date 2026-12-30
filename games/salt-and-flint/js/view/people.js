// Люди и машины, груз в руках, павшие и флажки отрядов.
import { SUPPLY, UNITS } from '../data/rules.js';
import { ICON } from './looks.js';
import { SIDES, frameSize, makeCanvas } from './sprites.js';

const DARK = '#0b0a1a', LIGHT = '#b0f8ff';

/**
 * Кадр листа для человека или машины.
 * @param {object} u - Человек из состояния матча.
 * @param {number} time - Время картинки в миллисекундах.
 * @returns {number} Номер кадра. Люди: стоит 0–1, шаг 2–7, действие 8–11 (замах, удар, продолжение, возврат). Таран: стоит 0, едет 1–4, удар 5–7.
 * Требюше: стоит 0, едет 1–2, взвод 3–5, выстрел 6–8.
 */
export function frameOf(u, time) {
  if (u.kind === 'ram') {
    if (u.act === 'walk') return 1 + (Math.floor(time / 140 + u.id) % 4);
    if (u.act !== 'fight') return 0;
    const part = u.cool / UNITS.ram.cool; return part > 0.82 ? 6 : part > 0.66 ? 7 : part > 0 && part < 0.3 ? 5 : 0;
  }
  if (u.kind === 'trebuchet') {
    if (u.act === 'walk') return 1 + (Math.floor(time / 180 + u.id) % 2);
    if (u.act !== 'fight') return 0;
    const { setup, cool } = UNITS.trebuchet, part = u.cool / cool;
    if (part > 0.93) return 6; if (part > 0.86) return 7; if (part > 0.75) return 8;                    // только что выстрелил
    if (u.ready < setup) return 3 + Math.min(2, Math.floor((3 * u.ready) / setup));                   // первый взвод
    return part > 0.45 ? 0 : part > 0.3 ? 3 : part > 0.15 ? 4 : 5;                                     // перезарядка
  }
  const idle = Math.floor(time / 650 + u.id * 0.37) % 2;
  if (u.act === 'walk') return 2 + (Math.floor(time / (u.flee > 0 ? 60 : 95) + u.id * 0.7) % 6);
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

/**
 * Форма флажка: у каждой стороны своя, чтобы различать их без цвета.
 * @param {number} side - Чей отряд.
 * @param {number} me - Сторона игрока.
 * @returns {number} 0 — прямой (свой), 1 — с вырезом, 2 — треугольный, 3 — с двумя зубцами.
 */
export const bannerShape = (side, me) => (side === me ? 0 : side < me ? side + 1 : side);

/**
 * Ширина полотнища в одном ряду точек.
 * @param {number} shape - Форма из bannerShape.
 * @param {number} row - Ряд сверху.
 * @param {number} w - Ширина флажка.
 * @param {number} h - Высота флажка.
 * @returns {number} Сколько точек от древка занято тканью.
 */
export function bannerWidth(shape, row, w, h) {
  const off = Math.abs((2 * (row + 0.5)) / h - 1);                     // 0 в середине, 1 у краёв
  if (shape === 1) return w - Math.round(w * 0.4 * (1 - off));
  if (shape === 2) return Math.max(3, Math.round(w * (1 - off * 0.85)));
  if (shape === 3) return off < 0.36 ? Math.round(w * 0.55) : w;
  return w;
}

/** Груз в руках: рисунок микро-пикселями, игра увеличивает его вдвое. Буквы — цвета из INK, точка пустая. */
export const LOADS = {
  wood: ['.kkkk.....', 'ksSSrkkk..', 'kSkkrrRok.', 'krRRkSSsok', 'kRkRRSkSrk', 'kkrrsSSrrk', '.kkkrrrkk.', '....kkk...'],
  stone: ['..kkkkkk..', '.kGGGGGGk.', 'kGGGGGGGGk', 'kggggggggk', 'kgsggggsgk', 'kggggsgggk', 'kssssssssk', '.kkkkkkkk.'],
  iron: ['....kkkk..', '..kkoOOOk.', '.koOOOOok.', 'koooooorrk', 'kGGkoorrrk', 'kSSSkrrrk.', '.kssSkkk..', '..kkk.....'],
  salt: ['....k.....', '...kWk.k..', '.kkCWkkWk.', 'kWkCCkCWk.', 'kCkcCkcCkk', 'kckcCkcCCk', '.kckckkck.', '..k.k..k..'],
  grain: ['..kkkkkk..', '.kSSSSSSk.', '.kaAaEAak.', '.kEaAaaAk.', '.kaaEAaEk.', '.kAaaaAak.', '.kssssssk.', '..kkkkkk..'],
  flour: ['...kkkk...', '..kWWWWk..', '.kkpppPkk.', 'kWWWWWWWGk', 'kWWpppWWGk', 'kWWWWWWWGk', 'kGGGGGGGGk', '.kkkkkkkk.'],
  bread: ['.kkkkkkkk.', 'kYYYYYYYYk', 'kyyyyyyyyk', 'kkkkkkkkkk', 'kyyWWWWybk', 'kyyWkkWybk', 'kybWWWWbbk', '.kkkkkkkk.'],
  meat: ['.kkkkkkkk.', 'kSSSSSSSSk', 'kPpPPpPpsk', 'kppPpPppsk', 'kpPPpppPsk', 'kssssssssk', 'kskkkkkssk', '.kkkkkkkk.'],
  fish: ['.....kkk..', '.k.kkCCCk.', 'kCkCCCCkCk', 'kcCCCCCCCk', 'kckcccccck', '.k.kkccck.', '.....kkk..', '..........'],
  veg: ['..k..kk...', '.kAkkAAk..', 'kAEAAEAAk.', 'kaAAaAEAAk', 'kkkkkkkkkk', 'kSssssssSk', '.kSsssSSk.', '..kkkkkk..'],
};
const INK = { k: DARK, G: '#d6e6f5', g: '#9db3d0', s: '#43557f', S: '#6a80a8', W: '#f6fcff', C: '#16cdee', c: '#0d5f80', o: '#ff7431', O: '#ffc08a', r: '#653447', R: '#93504f', y: '#ffb52e', Y: '#ffeaa0', b: '#8c4f16', P: '#ffb4dc', p: '#ff3c9d', a: '#0f5a48', A: '#2fe08c', E: '#c2ffd9' };

/** Тень под машиной: половина ширины и высоты в пикселях. */
const SHADOW = { ram: [34, 13], trebuchet: [44, 18] };

/**
 * @param {object} sprites - Рисунки из loadSprites.
 * @param {object} relief - Рельеф из createRelief.
 * @param {object} eyes - Глаза игрока.
 */
export function createPeople(sprites, relief, eyes) {
  const loads = new Map(), flags = new Map(), spots = [];
  function load(stock) {
    let img = loads.get(stock); if (img) return img; const rows = LOADS[stock]; img = makeCanvas(rows[0].length, rows.length); const g = img.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') { g.fillStyle = INK[ch]; g.fillRect(x, y, 1, 1); } })); loads.set(stock, img); return img;
  }

  /** Полотнище с древком и значком войска; делается один раз для каждого вида. */
  function flag(side, kind, selected) {
    const shape = bannerShape(side, eyes.me), key = side * 100 + ICON[kind] * 2 + (selected ? 1 : 0); let img = flags.get(key); if (img) return img;
    const w = shape ? 19 : 24, h = shape ? 15 : 18, mark = shape ? 12 : 16, [dark, main, soft, light] = SIDES[side];
    img = makeCanvas(w + 4, h + 16); const g = img.getContext('2d'); g.imageSmoothingEnabled = false;
    g.fillStyle = DARK; g.fillRect(0, 0, 4, h + 16); for (let row = -1; row <= h; row++) g.fillRect(2, row + 2, bannerWidth(shape, Math.max(0, Math.min(h - 1, row)), w, h) + 2, 1);
    g.fillStyle = '#6a80a8'; g.fillRect(1, 2, 2, h + 13); g.fillStyle = '#ffb52e'; g.fillRect(1, 0, 2, 2);
    for (let row = 0; row < h; row++) { g.fillStyle = row === 0 ? (selected ? LIGHT : light) : row >= h - 2 ? dark : selected ? soft : main; g.fillRect(3, row + 2, bannerWidth(shape, row, w, h), 1); }
    g.drawImage(sprites.icons, ICON[kind] * 32, 0, 32, 32, 3, 2 + (h - mark) / 2, mark, mark);
    flags.set(key, img); return img;
  }

  return {
    /** Один человек или машина: o — { u, px, py, frame }. */
    draw(c, o, snap) {
      const { u } = o, { back, left } = facing(u.lx, u.ly), sheet = sprites.unit(u.kind, u.side)[left], { size, feet } = frameSize(u.kind), x = snap(o.px), y = snap(o.py), wide = SHADOW[u.kind];
      c.fillStyle = 'rgba(5,4,18,0.45)';
      if (wide) for (let k = -wide[1]; k < wide[1]; k += 2) { const w = 2 * Math.round((wide[0] * Math.sqrt(1 - ((k + 1) / wide[1]) ** 2)) / 2); c.fillRect(x - w, y - 2 + k, w * 2, 2); }
      else { c.fillRect(x - 12, y - 2, 24, 4); c.fillRect(x - 8, y - 4, 16, 8); }
      c.drawImage(sheet, o.frame * size, back * size, size, size, x - size / 2, y - feet, size, size);
      if (!u.load) return;
      if (LOADS[u.load.stock]) c.drawImage(load(u.load.stock), x - 10 + (left ? 8 : -8), y - 34, 20, 16);
    },
    /** Павшие и обломки машин: лежат на земле и тают. */
    fallen(c, list) {
      for (const f of list) {
        if (!eyes.shows(f)) continue; const [px, py] = relief.point(f.x, f.y), { size, feet, fallen } = frameSize(f.kind);
        c.globalAlpha = Math.min(1, f.left / 1500); c.drawImage(sprites.unit(f.kind, f.side)[0], fallen * size, 0, size, size, Math.round(px - size / 2), Math.round(py - feet + 4), size, size);
      }
      c.globalAlpha = 1;
    },
    /** Флажки над отрядами. Наехавшие друг на друга расходятся вверх. */
    banners(c, match, alpha, zoom, chosen, snap) {
      let count = 0; const scale = zoom < 1 ? 1.5 : 1;
      for (const q of match.state.squads) {
        let x = 0, y = 0, men = 0;
        for (const u of match.members(q.id)) if (eyes.shows(u)) { x += u.px + (u.x - u.px) * alpha; y += u.py + (u.y - u.py) * alpha; men++; }
        if (!men) continue; const [px, py] = relief.point(x / men, y / men), o = spots[count] ?? (spots[count] = {}); count++;
        o.q = q; o.img = flag(q.side, q.kind, chosen.has(q.id)); o.w = o.img.width * scale; o.h = o.img.height * scale; o.x = px; o.y = py - 74 - (UNITS[q.kind].machine ? 30 : 0);
      }
      spots.length = count; spots.sort((a, b) => b.y - a.y);
      for (let i = 0; i < count; i++) {
        const o = spots[i];
        for (let again = true, tries = 0; again && tries < 6; tries++) { again = false; for (let j = 0; j < i; j++) { const p = spots[j]; if (Math.abs(p.x - o.x) < (p.w + o.w) / 2 - 3 && Math.abs(p.y - o.y) < o.h - 9 * scale) { o.y = p.y - o.h + 9 * scale; again = true; } } }
        const x = snap(o.x) - 2 * scale, y = snap(o.y); c.drawImage(o.img, x, y, o.w, o.h);
        if (o.q.side === eyes.me && o.q.grit < SUPPLY.weak) { c.fillStyle = DARK; c.fillRect(x + o.w - 1, y - 2, 18 * scale, 18 * scale); c.drawImage(sprites.icons, ICON.grit * 32, 0, 32, 32, x + o.w - 1 + scale, y - 2 + scale, 16 * scale, 16 * scale); }
      }
    },
  };
}
