// Рисует лист client/assets/sprites/world.png: пекарня, кафе, парковка и зимняя площадь. Печатает места спрайтов
// для rendering/sprite-catalog.js.
//
//   node supermarket/tools/draw-world.mjs
//
// Цвета — из атласа. Спрайт рисуется фигурами на своём холсте, контур добавляет outline().

import { fileURLToPath } from 'node:url';
import { writePng } from './png.mjs';

const OUT = fileURLToPath(new URL('../client/assets/sprites/world.png', import.meta.url));
const SHEET_W = 256;

const C = {
  ink: '595b7d', line: '7d7390', steel: '8b8fb0', blue: '97abd4', sky: 'a6c7e7', ice: 'd3e4f4',
  white: 'fff7f0', pale: 'e6e1f2', grey: 'cbbfcf', dim: 'ada3b9',
  mint: 'c8dcbe', green: '97c4aa', teal: '87afbb', aqua: 'a0cac2', fir: '76a58c', firDark: '5c8a7c', firDeep: '4b7070',
  cream: 'ffe5ba', gold: 'f6d28c', ochre: 'd9ab6b', peach: 'ffcabb', orange: 'f5b183',
  rose: 'f0abab', red: 'e08a92', wine: 'c0707f', pink: 'ffd9f4', mauve: 'ebaebc', plum: 'ad80a6',
  violet: 'caaff5', lilac: 'b5a5d3', tan: 'd9b38c', brown: 'a36637', bark: '815534',
};

// ---------- холст ----------

class Sprite {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }

  dot(x, y, c) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
    return this;
  }

  get(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : null;
  }

  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) this.dot(x + i, y + j, c);
    return this;
  }

  /** Прямоугольник без уголков. */
  round(x, y, w, h, c) {
    this.rect(x + 1, y, w - 2, h, c);
    return this.rect(x, y + 1, w, h - 2, c);
  }

  /** Рамка в один пиксель. */
  frame(x, y, w, h, c) {
    this.rect(x, y, w, 1, c).rect(x, y + h - 1, w, 1, c);
    return this.rect(x, y, 1, h, c).rect(x + w - 1, y, 1, h, c);
  }

  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y += 1) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x += 1) {
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.dot(x, y, c);
      }
    }
    return this;
  }

  /** Узор строками: символ — цвет из ключа. */
  art(x, y, rows, key) {
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (key[ch]) this.dot(x + i, y + j, key[ch]); }));
    return this;
  }

  /** Контур снаружи фигуры: справа и снизу темнее. */
  outline(dark = C.ink, light = C.line) {
    const shape = [...this.px];
    const at = (x, y) => (x >= 0 && y >= 0 && x < this.w && y < this.h ? shape[y * this.w + x] : null);
    for (let y = 0; y < this.h; y += 1) {
      for (let x = 0; x < this.w; x += 1) {
        if (at(x, y)) continue;
        if (at(x, y - 1) || at(x - 1, y)) this.dot(x, y, dark);
        else if (at(x + 1, y) || at(x, y + 1)) this.dot(x, y, light);
      }
    }
    return this;
  }
}

/** Повторяемое «случайное» 0…1 для крапинок. */
const noise = (x, y, salt = 0) => {
  let h = Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 7, 0x85ebca6b) ^ Math.imul(salt + 3, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 12)) >>> 0) / 4294967296;
};

// ---------- пекарня ----------

/** Витрина: три полки в ширину, два ряда, сверху навес с полосками. Линии полок — в SHELF_LAYOUTS. */
function bakeryCase() {
  const s = new Sprite(48, 36);
  s.rect(1, 7, 46, 26, C.line).rect(2, 8, 44, 21, C.white);
  s.rect(2, 8, 44, 1, C.pale).rect(2, 9, 44, 1, C.pale);
  for (const y of [18, 28]) s.rect(2, y, 44, 1, C.tan).rect(2, y + 1, 44, 1, C.brown);
  for (const x of [16, 31]) s.rect(x, 8, 1, 20, C.pale);
  s.rect(1, 30, 46, 3, C.tan).rect(1, 30, 46, 1, C.cream).rect(1, 32, 46, 1, C.brown);
  // Навес.
  for (let i = 0; i < 12; i += 1) s.rect(i * 4, 0, 4, 6, i % 2 ? C.white : C.rose).rect(i * 4 + (i === 0 ? 1 : 0), 6, 3, 1, i % 2 ? C.pale : C.red);
  s.rect(0, 0, 48, 1, C.wine).rect(0, 1, 1, 5, C.wine).rect(47, 1, 1, 5, C.wine);
  s.rect(0, 33, 48, 1, C.line).rect(1, 34, 46, 1, C.steel).rect(2, 35, 44, 1, C.blue);
  return s;
}

/** Печь из кирпича с окошком: пустая, горит, готово (дверца открыта — видна коробка на противне). */
function oven(state) {
  const s = new Sprite(32, 42);
  // Труба и свод.
  s.rect(12, 0, 8, 7, C.dim).rect(12, 0, 8, 1, C.pale).rect(19, 1, 1, 6, C.steel).rect(11, 6, 10, 1, C.line);
  s.rect(3, 7, 26, 1, C.line).rect(1, 8, 30, 31, C.line);
  s.rect(2, 8, 28, 30, C.peach);
  for (let y = 8; y < 38; y += 4) {
    s.rect(2, y + 3, 28, 1, C.mauve);
    for (let x = (y / 4) % 2 ? 6 : 10; x < 30; x += 8) s.rect(x, y, 1, 3, C.mauve);
  }
  s.rect(2, 8, 28, 1, C.white).rect(29, 9, 1, 29, C.mauve);
  // Окошко.
  s.rect(5, 14, 22, 14, C.ink).rect(6, 13, 20, 1, C.ink);
  s.rect(6, 14, 20, 13, state === 'on' ? C.wine : '474a68');
  if (state === 'on') {
    s.rect(7, 18, 18, 9, C.red).rect(8, 21, 16, 6, C.orange).rect(10, 24, 12, 3, C.gold).rect(13, 25, 6, 2, C.white);
    for (const [x, y] of [[9, 20], [14, 19], [19, 20], [23, 19]]) s.dot(x, y, C.gold);
    s.rect(6, 22, 20, 1, C.ink);
  } else {
    s.rect(6, 22, 20, 1, C.steel);
    if (state === 'idle') s.art(8, 15, ['..##.#', '.##.##', '##.##.'], { '#': '5f6285' });
  }
  // Полка под дверцей и ручки.
  s.rect(4, 28, 24, 2, C.dim).rect(4, 28, 24, 1, C.pale);
  for (const [i, x] of [8, 13, 18, 23].entries()) s.rect(x, 33, 2, 2, i === 0 && state === 'on' ? C.red : C.ink).dot(x, 33, C.white);
  s.rect(1, 38, 30, 1, C.line).rect(0, 39, 32, 1, C.line).rect(1, 40, 30, 1, C.steel).rect(2, 41, 28, 1, C.blue);
  return s;
}

/** Стол с мукой и скалкой — декор пекарни. */
function flourTable() {
  const s = new Sprite(32, 24);
  s.rect(1, 8, 30, 6, C.cream).rect(1, 8, 30, 1, C.white).rect(1, 14, 30, 2, C.tan).rect(1, 16, 30, 1, C.brown);
  for (const x of [3, 26]) s.rect(x, 17, 3, 6, C.tan).rect(x + 2, 17, 1, 6, C.brown);
  s.ellipse(10, 9, 6, 2.5, C.white).ellipse(9, 7, 3.5, 2.5, C.cream).rect(7, 5, 3, 1, C.white);
  s.rect(17, 9, 10, 2, C.tan).rect(17, 9, 10, 1, C.ochre).rect(15, 10, 2, 1, C.bark).rect(27, 10, 2, 1, C.bark);
  return s.outline();
}

function flourSack() {
  const s = new Sprite(16, 20);
  s.round(2, 5, 12, 14, C.white).rect(12, 7, 2, 11, C.grey).round(4, 1, 8, 5, C.pale).rect(4, 5, 8, 1, C.dim);
  s.art(4, 9, ['..#..', '.#Y#.', '#YYY#', '.#Y#.', '..#..'], { '#': C.ochre, Y: C.gold });
  return s.outline();
}

// ---------- кафе ----------

function cafeCounter() {
  const s = new Sprite(64, 40);
  // Стойка.
  s.rect(0, 18, 64, 20, C.line).rect(1, 19, 62, 4, C.cream).rect(1, 19, 62, 1, C.white).rect(1, 23, 62, 1, C.ochre);
  s.rect(1, 24, 62, 12, C.aqua);
  for (let x = 4; x < 60; x += 14) s.frame(x, 26, 12, 8, C.teal).rect(x + 1, 27, 10, 1, C.mint);
  s.rect(1, 36, 62, 1, C.teal).rect(1, 38, 62, 1, C.steel).rect(2, 39, 60, 1, C.blue);
  // Кофемашина.
  s.rect(5, 3, 18, 16, C.line).rect(6, 4, 16, 14, C.grey).rect(6, 4, 16, 3, C.rose).rect(6, 4, 16, 1, C.white);
  s.rect(8, 9, 12, 5, C.ink).rect(10, 9, 2, 2, C.pale).rect(16, 9, 2, 2, C.pale).rect(9, 12, 4, 2, C.white).rect(15, 12, 4, 2, C.white);
  s.rect(6, 15, 16, 2, C.dim).dot(8, 8, C.red).dot(10, 8, C.green);
  s.rect(7, 1, 5, 2, C.white).rect(14, 1, 5, 2, C.white).rect(11, 1, 1, 2, C.grey).rect(18, 1, 1, 2, C.grey);
  // Купол с десертами.
  for (let y = 7; y < 17; y += 1) for (let x = 29; x < 46; x += 1) if ((x + 0.5 - 37.5) ** 2 + (y + 0.5 - 16) ** 2 < 72) s.dot(x, y, C.ice);
  s.rect(29, 16, 17, 2, C.white).rect(28, 18, 19, 1, C.dim).rect(36, 6, 2, 2, C.line);
  s.rect(31, 15, 5, 3, C.tan).rect(31, 14, 5, 1, C.pink).rect(38, 15, 5, 3, C.ochre).rect(38, 14, 5, 1, C.white).dot(33, 13, C.red).dot(40, 13, C.red);
  s.rect(32, 10, 1, 3, C.white).dot(33, 9, C.white);
  // Касса и цветок.
  s.rect(51, 10, 9, 9, C.line).rect(52, 11, 7, 4, C.mint).rect(52, 16, 7, 2, C.pale);
  return s;
}

function cafeTable() {
  const s = new Sprite(18, 20);
  s.rect(8, 9, 2, 8, C.brown).rect(5, 17, 8, 1, C.bark);
  s.ellipse(9, 7, 8, 4.5, C.ochre).ellipse(9, 6, 8, 4.5, C.cream).ellipse(9, 6, 5.5, 2.8, C.white);
  return s.outline();
}

/** Стул боком: спинка слева. */
function cafeChair() {
  const s = new Sprite(12, 20);
  s.rect(1, 1, 2, 17, C.brown).rect(1, 1, 2, 1, C.tan).rect(3, 9, 7, 3, C.rose).rect(3, 9, 7, 1, C.peach).rect(3, 12, 7, 1, C.bark);
  s.rect(8, 13, 2, 5, C.brown);
  return s.outline();
}

function coffeeCup() {
  const s = new Sprite(8, 7);
  s.rect(1, 1, 4, 1, C.brown).rect(1, 2, 4, 2, C.white).rect(2, 4, 2, 1, C.grey).dot(5, 2, C.white).dot(6, 3, C.white);
  return s.outline();
}

// ---------- площадь ----------

/** Утоптанный снег: блок 2×2 клетки. */
function snowTile() {
  const s = new Sprite(32, 32).rect(0, 0, 32, 32, 'f1f2fb');
  for (let y = 0; y < 32; y += 1) {
    for (let x = 0; x < 32; x += 1) {
      const n = noise(x, y, 1);
      if (n < 0.02) s.dot(x, y, 'e6eaf8');
      else if (n > 0.985) s.dot(x, y, 'ffffff');
    }
  }
  // Следы ветра.
  for (const [x, y, w] of [[4, 6, 5], [18, 3, 3], [23, 13, 5], [9, 19, 4], [25, 24, 4], [3, 28, 3]]) s.rect(x, y, w, 1, 'e6eaf8').rect(x + 1, y + 1, w - 1, 1, 'ffffff');
  return s;
}

/** Асфальт парковки: расчищен, местами снег. */
function lotTile() {
  const s = new Sprite(32, 32).rect(0, 0, 32, 32, '6c6e90');
  for (let y = 0; y < 32; y += 1) for (let x = 0; x < 32; x += 1) if (noise(x, y, 5) < 0.05) s.dot(x, y, noise(x, y, 6) < 0.5 ? C.steel : C.ink);
  for (const [x, y, w] of [[3, 5, 4], [20, 14, 5], [9, 25, 3], [27, 28, 3]]) s.rect(x, y, w, 1, 'dfe4f5').rect(x + 1, y + 1, w - 2, 1, 'f1f2fb');
  return s;
}

/** Край снега у дороги: сугробик, повторяется по высоте. */
function snowEdge() {
  const s = new Sprite(6, 32);
  for (let y = 0; y < 32; y += 1) {
    const w = 3 + Math.round(1.4 * Math.sin((y / 32) * Math.PI * 4) + noise(0, y, 9));
    s.rect(6 - w, y, w, 1, 'f1f2fb').dot(6 - w, y, 'c3cbe8');
  }
  return s;
}

const FIR = { W: 'ffffff', w: 'dfe4f5' };

/** Ель: ярусы с зубчатым краем и снегом. */
function fir(w, h, tiers, { snow = true } = {}) {
  const s = new Sprite(w, h);
  const cx = Math.floor(w / 2);
  const trunk = Math.max(3, Math.round(w / 9));
  s.rect(cx - Math.floor(trunk / 2), h - Math.round(h / 9) - 2, trunk, Math.round(h / 9) + 1, C.brown);
  s.rect(cx + Math.floor(trunk / 2), h - Math.round(h / 9) - 2, 1, Math.round(h / 9) + 1, C.bark);
  const top = 1;
  const bottom = h - Math.round(h / 9) - 2;
  const step = (bottom - top) / tiers;
  for (let t = tiers - 1; t >= 0; t -= 1) {
    const y0 = Math.round(top + t * step - (t > 0 ? step * 0.55 : 0));
    const y1 = Math.round(top + (t + 1) * step);
    const half0 = t === 0 ? 0 : ((t + 0.1) / tiers) * (cx - 2) * 0.55;
    const half1 = ((t + 1) / tiers) * (cx - 2);
    for (let y = y0; y <= y1; y += 1) {
      const k = (y - y0) / (y1 - y0);
      let half = Math.round(half0 + (half1 - half0) * k);
      if (y === y1) half -= 1;
      for (let x = -half; x <= half; x += 1) {
        // Нижний край яруса — зубцы.
        if (y >= y1 - 1 && (x + t * 2) % 4 === 0 && Math.abs(x) < half) continue;
        const n = noise(x + 50, y, t);
        const side = x / (half + 1);
        let c = side < -0.35 ? C.green : side > 0.4 ? C.firDark : C.fir;
        if (n < 0.16) c = side > 0.2 ? C.firDeep : C.firDark;
        if (k < 0.18 && t > 0) c = C.firDeep;
        s.dot(cx + x, y, c);
      }
      if (snow && k > 0.72) {
        for (const dir of [-1, 1]) {
          const len = dir < 0 ? 0.42 : 0.3;
          for (let i = 0; i < half * len; i += 1) if (noise(i, y, t + 20) < 0.75) s.dot(cx + dir * (half - i), y, y === y1 ? FIR.w : FIR.W);
        }
      }
    }
  }
  return s;
}

/** Огоньки и шары на большой ели: места общие, каждый второй огонёк горит в своём кадре. */
const TREE = { w: 64, h: 92, tiers: 6 };

function bigFir() {
  const s = fir(TREE.w, TREE.h, TREE.tiers);
  const shape = [...s.px];
  const inside = (x, y) => Boolean(shape[y * s.w + x]);
  // Гирлянда — волнами через каждый ярус; шары — между ними.
  for (let t = 1; t < TREE.tiers; t += 1) {
    const y = Math.round(12 + t * 11.4);
    for (let x = 0; x < s.w; x += 1) {
      const yy = Math.round(y + ((x - 32) ** 2) / 170);
      if (inside(x, yy)) s.dot(x, yy, C.gold);
    }
  }
  const balls = [[30, 21, 'red'], [36, 31, 'sky'], [25, 34, 'gold'], [41, 43, 'rose'], [30, 46, 'violet'], [21, 48, 'red'], [47, 56, 'gold'], [36, 58, 'red'], [24, 60, 'sky'], [15, 62, 'rose'], [51, 70, 'violet'], [41, 71, 'sky'], [30, 73, 'gold'], [19, 73, 'red'], [11, 74, 'sky']];
  for (const [x, y, c] of balls) {
    s.round(x, y, 4, 4, C[c]).dot(x + 1, y + 1, C.white).dot(x + 1, y - 1, C.ochre);
    s.rect(x + 1, y + 3, 2, 1, C.ink);
  }
  s.outline(C.ink, C.firDeep);
  return s;
}

function treeLights(frame) {
  const s = new Sprite(TREE.w, TREE.h);
  const colors = ['fff3c4', 'ff9aa2', '9fe0ff', 'b9f7c0', 'ffd0f5'];
  const tree = fir(TREE.w, TREE.h, TREE.tiers);
  let n = 0;
  for (let t = 1; t < TREE.tiers; t += 1) {
    const y = Math.round(12 + t * 11.4);
    for (let x = 4; x < TREE.w; x += 4) {
      const yy = Math.round(y + ((x - 32) ** 2) / 170);
      if (!tree.get(x, yy) || !tree.get(x + 1, yy)) continue;
      n += 1;
      if (n % 2 !== frame) continue;
      s.rect(x, yy, 2, 2, colors[n % colors.length]).dot(x, yy, 'ffffff');
    }
  }
  return s;
}

function treeStar() {
  const s = new Sprite(15, 15);
  s.art(1, 1, [
    '......#......',
    '......#......',
    '.....###.....',
    '.....#W#.....',
    '#####WW######',
    '.###WWWWW###.',
    '...#WWWW#....',
    '...##WW##....',
    '..###.####...',
    '..##....##...',
    '..#......#...',
  ], { '#': C.gold, W: 'fff3c4' });
  return s.outline(C.brown, C.ochre);
}

function smallFir() {
  return fir(26, 38, 4).outline(C.ink, C.firDeep);
}

function snowman() {
  const s = new Sprite(24, 36);
  s.ellipse(12, 27, 8.5, 7.5, 'ffffff').ellipse(12, 16, 6.5, 5.5, 'ffffff').ellipse(12, 9, 5, 4.6, 'ffffff');
  // Тень справа и снизу.
  for (let y = 0; y < s.h; y += 1) for (let x = 0; x < s.w; x += 1) if (s.get(x, y) && (!s.get(x + 2, y + 1) || !s.get(x + 1, y + 2))) s.dot(x, y, 'd5dcf2');
  // Ведро, лицо, шарф, пуговицы, руки.
  s.rect(8, 1, 8, 5, C.blue).rect(8, 1, 8, 1, C.ice).rect(14, 2, 2, 4, '7b8ac6').rect(7, 6, 10, 1, C.ink);
  s.dot(10, 9, C.ink).dot(14, 9, C.ink).rect(12, 10, 4, 1, C.orange).dot(15, 10, 'dd9368').rect(11, 12, 3, 1, C.ink);
  s.rect(7, 13, 10, 2, C.red).rect(14, 15, 3, 5, C.red).rect(14, 19, 3, 1, C.white).rect(7, 14, 10, 1, C.wine);
  for (const y of [18, 23, 27]) s.dot(12, y, C.ink);
  for (const [x, y] of [[4, 16], [3, 15], [2, 14], [2, 13], [1, 14], [19, 16], [20, 15], [21, 14], [22, 13], [22, 15]]) s.dot(x, y, C.brown);
  return s.outline(C.steel, 'b9c3e4');
}

function drift(w, h, salt) {
  const s = new Sprite(w, h);
  for (let x = 1; x < w - 1; x += 1) {
    const k = Math.sin((x / (w - 1)) * Math.PI);
    const height = Math.max(1, Math.round((h - 2) * k ** 0.6 * (0.86 + 0.14 * Math.sin(x * 0.42 + salt))));
    for (let i = 0; i < height; i += 1) {
      const y = h - 2 - i;
      s.dot(x, y, i === height - 1 ? 'ffffff' : i < 2 || x > w * 0.75 ? 'd5dcf2' : 'f1f2fb');
    }
  }
  return s.outline('a9b4da', 'c3cbe8');
}

function gifts() {
  const s = new Sprite(30, 22);
  const box = (x, y, w, h, c, dark, ribbon) => {
    s.rect(x, y, w, h, c).rect(x + w - 2, y, 2, h, dark).rect(x, y, w, 2, C.white).rect(x + Math.floor(w / 2) - 1, y, 2, h, ribbon);
    s.rect(x + Math.floor(w / 2) - 3, y - 2, 2, 2, ribbon).rect(x + Math.floor(w / 2) + 1, y - 2, 2, 2, ribbon);
    s.frame(x - 1, y - 1, w + 2, h + 2, C.ink);
    s.rect(x + Math.floor(w / 2) - 1, y - 1, 2, 1, ribbon);
  };
  box(10, 5, 11, 9, C.sky, C.blue, C.white);
  box(2, 11, 11, 9, C.red, C.wine, C.gold);
  box(16, 12, 12, 8, C.green, C.fir, C.red);
  return s;
}

function bench() {
  const s = new Sprite(32, 18);
  s.rect(2, 2, 28, 3, C.tan).rect(2, 6, 28, 3, C.tan).rect(2, 4, 28, 1, C.brown).rect(2, 8, 28, 1, C.brown);
  s.rect(1, 10, 30, 3, C.ochre).rect(1, 12, 30, 1, C.bark);
  for (const x of [4, 26]) s.rect(x, 2, 2, 15, C.ink);
  // Снег на спинке и сиденье.
  s.rect(3, 1, 11, 1, 'ffffff').rect(17, 1, 12, 1, 'ffffff').rect(8, 10, 9, 1, 'ffffff').rect(9, 9, 6, 1, 'ffffff');
  return s.outline();
}

/** Щит с поздравлением: текст пишет игра. */
function board() {
  const s = new Sprite(76, 32);
  for (const x of [8, 66]) s.rect(x, 18, 3, 13, C.brown).rect(x + 2, 18, 1, 13, C.bark);
  s.rect(2, 4, 72, 16, C.wine).rect(3, 5, 70, 14, C.red).rect(3, 5, 70, 1, C.rose).frame(4, 6, 68, 12, C.gold);
  for (let x = 2; x < 74; x += 1) {
    const h = 1 + Math.round(1.2 + 1.2 * Math.sin(x * 0.45) + noise(x, 0, 4));
    s.rect(x, 4 - Math.min(3, h), 1, Math.min(3, h) + 1, 'ffffff');
  }
  return s.outline();
}

/** Гирлянда между столбами: провод провисает, лампочки горят через одну. */
function garland(frame) {
  const w = 64;
  const s = new Sprite(w, 14);
  const y = (x) => Math.round(1 + 7 * Math.sin((x / (w - 1)) * Math.PI));
  if (frame < 0) for (let x = 0; x < w; x += 1) s.dot(x, y(x), C.ink);
  const on = ['fff3c4', 'ff9aa2', '9fe0ff', 'b9f7c0'];
  const off = [C.ochre, C.wine, '7b8ac6', C.firDark];
  for (let i = 0; i < 10; i += 1) {
    const x = 3 + i * 6;
    if (frame < 0) s.rect(x, y(x) + 1, 2, 3, off[i % 4]);
    else if (i % 2 === frame) s.rect(x, y(x) + 1, 2, 3, on[i % 4]).dot(x, y(x) + 1, 'ffffff');
  }
  return s;
}

function bulbs(lit) {
  const s = new Sprite(20, 5);
  const on = ['fff3c4', 'ff9aa2', '9fe0ff', 'b9f7c0'];
  const off = [C.ochre, C.wine, '7b8ac6', C.firDark];
  for (let i = 0; i < 4; i += 1) {
    const c = lit ? on[i] : off[i];
    s.rect(i * 5 + 1, 0, 2, 4, c).rect(i * 5, 1, 4, 2, c).dot(i * 5 + 1, 1, lit ? 'ffffff' : C.pale);
  }
  return s;
}

function wreath() {
  const s = new Sprite(18, 20);
  s.ellipse(9, 9, 7.5, 7.5, C.fir);
  for (let y = 0; y < 18; y += 1) for (let x = 0; x < 18; x += 1) if (s.get(x, y) && noise(x, y, 31) < 0.35) s.dot(x, y, noise(x, y, 32) < 0.5 ? C.green : C.firDark);
  for (let y = 5; y < 13; y += 1) for (let x = 5; x < 13; x += 1) if ((x + 0.5 - 9) ** 2 + (y + 0.5 - 9) ** 2 <= 12.5) s.dot(x, y, null);
  for (const [x, y] of [[4, 4], [12, 3], [2, 9], [14, 9], [5, 13]]) s.rect(x, y, 2, 2, C.red).dot(x, y, C.rose);
  s.rect(5, 14, 3, 3, C.red).rect(10, 14, 3, 3, C.red).rect(8, 14, 2, 2, C.wine).rect(6, 17, 2, 2, C.red).rect(10, 17, 2, 2, C.red);
  return s.outline(C.ink, C.firDeep);
}

function candyCane() {
  const s = new Sprite(12, 24);
  for (let y = 5; y < 23; y += 1) s.rect(2, y, 3, 1, 'ffffff');
  s.rect(3, 2, 5, 3, 'ffffff').rect(2, 3, 3, 3, 'ffffff').rect(7, 3, 3, 5, 'ffffff').rect(4, 1, 4, 1, 'ffffff');
  for (let y = 0; y < 24; y += 1) for (let x = 0; x < 12; x += 1) if (s.get(x, y) && (x + y) % 6 < 3) s.dot(x, y, C.red);
  return s.outline(C.wine, C.wine);
}

// ---------- парковка ----------

/** Машина боком, носом влево; на крыше снег. */
function car(body, dark, light) {
  const s = new Sprite(46, 24);
  // Крыша и стёкла.
  s.rect(14, 2, 18, 1, body).rect(12, 3, 22, 7, body).rect(11, 5, 24, 5, body).rect(10, 7, 27, 3, body);
  s.rect(13, 4, 9, 5, C.ice).rect(12, 6, 10, 3, C.ice).rect(24, 4, 9, 5, C.ice).rect(24, 6, 11, 3, C.ice);
  s.rect(14, 5, 3, 3, C.sky).rect(26, 5, 3, 3, C.sky).rect(33, 7, 2, 2, C.sky);
  // Кузов.
  s.rect(2, 10, 42, 8, body).rect(1, 12, 44, 5, body).rect(2, 10, 42, 1, light).rect(1, 16, 44, 2, dark).rect(22, 10, 1, 7, dark).rect(18, 12, 3, 1, dark).rect(30, 12, 3, 1, dark);
  s.rect(1, 12, 3, 2, C.cream).rect(42, 12, 3, 2, C.wine).rect(1, 15, 4, 1, C.pale).rect(41, 15, 4, 1, C.pale);
  // Колёса.
  for (const x of [10, 35]) s.ellipse(x + 0.5, 18, 4.5, 4.5, C.ink).ellipse(x + 0.5, 18, 2, 2, C.grey);
  // Снег.
  s.rect(13, 1, 20, 2, 'ffffff').rect(15, 0, 14, 1, 'ffffff').rect(16, 3, 3, 1, 'ffffff').rect(28, 3, 4, 1, 'ffffff').rect(4, 9, 6, 1, 'ffffff').rect(38, 9, 5, 1, 'ffffff');
  return s.outline();
}

/** Знак парковки на столбе. */
function parkingSign() {
  const s = new Sprite(16, 34);
  s.rect(7, 14, 2, 19, C.steel).rect(8, 14, 1, 19, C.line);
  s.round(1, 1, 14, 14, '7b8ac6').frame(2, 2, 12, 12, C.white);
  s.art(5, 4, ['####..', '##.##.', '##.##.', '####..', '##....', '##....', '##....', '##....'], { '#': C.white });
  s.rect(3, 0, 9, 1, 'ffffff').rect(4, 32, 8, 2, 'f1f2fb');
  return s.outline();
}

// ---------- лист ----------

const SPRITES = {
  'bakery-case': bakeryCase(),
  oven: oven('idle'),
  'oven-on': oven('on'),
  'oven-ready': oven('ready'),
  'flour-table': flourTable(),
  'flour-sack': flourSack(),
  'cafe-counter': cafeCounter(),
  'cafe-table': cafeTable(),
  'cafe-chair': cafeChair(),
  'coffee-cup': coffeeCup(),
  snow: snowTile(),
  lot: lotTile(),
  'snow-edge': snowEdge(),
  'fir-big': bigFir(),
  'fir-lights-0': treeLights(0),
  'fir-lights-1': treeLights(1),
  'fir-star': treeStar(),
  'fir-small': smallFir(),
  snowman: snowman(),
  'drift-1': drift(34, 13, 1),
  'drift-2': drift(22, 9, 4),
  gifts: gifts(),
  bench: bench(),
  board: board(),
  garland: garland(-1),
  'garland-0': garland(0),
  'garland-1': garland(1),
  'bulbs-off': bulbs(false),
  'bulbs-on': bulbs(true),
  wreath: wreath(),
  'candy-cane': candyCane(),
  'car-1': car(C.red, C.wine, C.rose),
  'car-2': car(C.sky, C.blue, C.ice),
  'car-3': car(C.gold, C.ochre, C.cream),
  'car-4': car(C.lilac, '9a82bd', C.pale),
  'parking-sign': parkingSign(),
};

// Раскладка: сначала высокие.
const placed = {};
let x = 0;
let y = 0;
let line = 0;
for (const [id, s] of Object.entries(SPRITES).sort((a, b) => b[1].h - a[1].h)) {
  if (x + s.w > SHEET_W) [x, y, line] = [0, y + line + 1, 0];
  placed[id] = [x, y, s.w, s.h];
  x += s.w + 1;
  line = Math.max(line, s.h);
}
const SHEET_H = y + line;
const pixels = Buffer.alloc(SHEET_W * SHEET_H * 4);
for (const [id, s] of Object.entries(SPRITES)) {
  const [x0, y0] = placed[id];
  s.px.forEach((c, i) => {
    if (!c) return;
    const rgb = [0, 2, 4].map((k) => parseInt(c.slice(k, k + 2), 16));
    pixels.set([...rgb, 255], ((y0 + Math.floor(i / s.w)) * SHEET_W + x0 + (i % s.w)) * 4);
  });
}
writePng(OUT, SHEET_W, SHEET_H, pixels);

console.log(`// world.png ${SHEET_W}×${SHEET_H}`);
for (const id of Object.keys(SPRITES)) console.log(`  ${id.includes('-') ? `'${id}'` : id}: [${placed[id].join(', ')}],`);
