// Рисует лист сенсорного управления client/assets/sprites/touch.png: джойстик и кнопки, обычные и нажатые.
//
//   node supermarket/tools/draw-touch.mjs
//
// Стиль — как у кнопки паузы: светлая пластина, лиловый контур, снизу толщина. У нажатой кнопки пластина
// опущена, толщины нет. Места спрайтов печатаются для client/styles/main.css (раздел «Сенсорное управление»).

import { fileURLToPath } from 'node:url';
import { writePng } from './png.mjs';

const OUT = fileURLToPath(new URL('../client/assets/sprites/touch.png', import.meta.url));

const LINE = '7d7390';
const INK = '5c5c7e';
/** Пластины: лицо, блик, тень на лице, белая кромка, бок. */
const FACES = {
  green: { face: 'c8dcbe', light: 'e2edd9', shade: 'a0cac2', edge: 'fff7f0', side: '8b8fb0' },
  yellow: { face: 'ffe5ba', light: 'fff2da', shade: 'f6d28c', edge: 'fff7f0', side: 'd9ab6b' },
  red: { face: 'f0abab', light: 'ffd9d4', shade: 'e08a92', edge: 'fff7f0', side: 'c0707f' },
  blue: { face: 'a6c7e7', light: 'd3e4f4', shade: '97abd4', edge: 'fff7f0', side: '7b8ac6' },
  white: { face: 'e6e1f2', light: 'fff7f0', shade: 'cbbfcf', edge: 'fff7f0', side: '8b8fb0' },
};

/** Рисунки. # — тёмная линия, остальное — цвета; контур вокруг цветных частей добавляется сам. */
const COLORS = { '#': INK, W: 'fff7f0', g: 'cbbfcf', k: 'd9b38c', K: 'a36637', y: 'ffe5ba' };
const HAND = [
  '......WW.......',
  '...WW#WW#WW....',
  '...WW#WW#WW#WW.',
  '...WW#WW#WW#WW.',
  '...WW#WW#WW#WW.',
  '...WW#WW#WW#WW.',
  '...WW#WW#WW#Wg.',
  '...WW#WW#WW#Wg.',
  'WW#WWWWWWWWWWg.',
  'WWWWWWWWWWWWWg.',
  '.WWWWWWWWWWWWg.',
  '.WWWWWWWWWWWgg.',
  '..WWWWWWWWWWg..',
  '..WWWWWWWWWgg..',
  '...WWWWWWWgg...',
  '....ggggggg....',
];
const TAKE = [
  '.....##.....',
  '.....##.....',
  '.....##.....',
  '..########..',
  '...######...',
  '....####....',
  'kk...##...kk',
  'kkkkkkkkkkkk',
  '.kkkkyykkkk.',
  '.kkkkyykkkk.',
  '.kkkkkkkkkk.',
  '.KKKKKKKKKK.',
];
const DROP = [
  '..kkkyykkk..',
  '..kkkyykkk..',
  '..kkkkkkkk..',
  '..kkkkkkkk..',
  '..KKKKKKKK..',
  '............',
  '.....##.....',
  '.....##.....',
  '..########..',
  '...######...',
  '....####....',
  '.....##.....',
];
const NEXT = [
  '##....',
  '###...',
  '.###..',
  '..###.',
  '...###',
  '...###',
  '..###.',
  '.###..',
  '###...',
  '##....',
];
const PREV = NEXT.map((row) => [...row].reverse().join(''));

const canvas = (w, h) => ({ w, h, px: Array.from({ length: h }, () => Array(w).fill(null)) });

/** Круг диаметром d с левым верхним углом (x, y): put(x, y) для каждой точки. */
function disc(d, x, y, put) {
  const r = d / 2;
  for (let j = 0; j < d; j += 1) {
    for (let i = 0; i < d; i += 1) if ((i + 0.5 - r) ** 2 + (j + 0.5 - r) ** 2 <= (r - 0.1) ** 2) put(x + i, y + j);
  }
}

/** Квадрат со срезанными углами. */
function plate(d, x, y, put) {
  for (let j = 0; j < d; j += 1) {
    for (let i = 0; i < d; i += 1) if (Math.min(i, d - 1 - i) + Math.min(j, d - 1 - j) >= 3) put(x + i, y + j);
  }
}

function drawIcon(target, rows, x0, y0) {
  const at = (x, y) => rows[y]?.[x] ?? '.';
  // Контур — только вокруг цветных частей: линии и стрелки и так тёмные.
  for (let j = -1; j <= rows.length; j += 1) {
    for (let i = -1; i <= rows[0].length; i += 1) {
      const c = at(i, j);
      if (c !== '.') target.px[y0 + j][x0 + i] = COLORS[c];
      else if ([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => !'.#'.includes(at(i + a, j + b)))) target.px[y0 + j][x0 + i] = INK;
    }
  }
}

/** Кнопка size×size: пластина, толщина depth снизу, рисунок по центру. */
function key(size, shape, colors, icon, { depth, pressed = false }) {
  const { face, light, shade, edge, side } = FACES[colors];
  const c = canvas(size, size);
  const d = size - depth;
  const x = depth / 2;
  const put = (color) => (i, j) => { c.px[j][i] = color; };
  const top = pressed ? depth : 0;
  // Бок и контур: пластина, протянутая вниз на толщину.
  for (let j = top; j <= depth; j += 1) shape(d, x, j, put(LINE));
  for (let j = top; j <= depth; j += 1) shape(d - 2, x + 1, j + 1, put(side));
  if (!pressed) shape(d - 2, x + 1, 2, put(edge));
  shape(d - 2, x + 1, top + 1, put(shade));
  shape(d - 4, x + 2, top + 1, put(light));
  shape(d - 4, x + 2, top + 2, put(pressed ? shade : face));
  if (icon) drawIcon(c, icon, Math.round((size - icon[0].length) / 2), top + Math.round((d - icon.length) / 2));
  return c;
}

/** Подложка джойстика: кольцо и полупрозрачная чаша, чтобы магазин был виден; по сторонам — стрелки. */
function joystickBase(size) {
  const c = canvas(size, size);
  const put = (color) => (i, j) => { c.px[j][i] = color; };
  const { face, light, shade, side } = FACES.green;
  disc(size, 0, 0, put(LINE));
  disc(size - 2, 1, 1, put(side));
  disc(size - 3, 1.5, 1, (i, j) => put(shade)(Math.floor(i), j));
  disc(size - 4, 2, 1, put(light));
  disc(size - 4, 2, 2, put(face));
  disc(size - 14, 7, 7, put(LINE));
  disc(size - 16, 8, 8, put(`${INK}80`));
  // Верх чаши темнее: она вдавлена.
  const kept = new Set();
  disc(size - 16, 8, 10, (i, j) => kept.add(`${i},${j}`));
  disc(size - 16, 8, 8, (i, j) => { if (!kept.has(`${i},${j}`)) put(`${INK}b0`)(i, j); });
  const mid = size / 2;
  for (let k = 0; k < 4; k += 1) {
    for (let i = -k - 1; i <= k; i += 1) {
      put('fff7f0b0')(mid + i, 11 + k);
      put('fff7f0b0')(mid + i, size - 12 - k);
      put('fff7f0b0')(11 + k, mid + i);
      put('fff7f0b0')(size - 12 - k, mid + i);
    }
  }
  return c;
}

/** Рукоятка с насечкой посередине. */
function joystickKnob(size, pressed) {
  const c = key(size, disc, 'yellow', null, { depth: 2, pressed });
  const cy = (pressed ? 2 : 0) + (size - 2) / 2;
  for (const dy of [-3, 0, 3]) for (let i = -4; i < 4; i += 1) c.px[cy + dy][size / 2 + i] = FACES.yellow.side;
  return c;
}

const both = (id, make) => [[id, make(false)], [`${id}-pressed`, make(true)]];
const sprites = [
  ['joystick', joystickBase(64)],
  ...both('knob', (pressed) => joystickKnob(24, pressed)),
  ...both('interact', (pressed) => key(44, disc, 'green', HAND, { depth: 4, pressed })),
  ...both('take', (pressed) => key(28, disc, 'blue', TAKE, { depth: 2, pressed })),
  ...both('drop', (pressed) => key(28, disc, 'red', DROP, { depth: 2, pressed })),
  ...both('prev', (pressed) => key(28, plate, 'white', PREV, { depth: 2, pressed })),
  ...both('next', (pressed) => key(28, plate, 'white', NEXT, { depth: 2, pressed })),
];

// Между спрайтами — 2 точки: при растягивании соседний не должен попасть на край кнопки.
const GAP = 2;
const SHEET_W = 128;
const placed = {};
let [x, y, line] = [0, 0, 0];
for (const [id, { w, h }] of sprites) {
  if (x + w > SHEET_W) [x, y, line] = [0, y + line + GAP, 0];
  placed[id] = [x, y, w, h];
  x += w + GAP;
  line = Math.max(line, h);
}
const SHEET_H = y + line;
const pixels = Buffer.alloc(SHEET_W * SHEET_H * 4);
for (const [id, { px }] of sprites) {
  const [x0, y0] = placed[id];
  px.forEach((row, j) => row.forEach((color, i) => {
    if (!color) return;
    const rgba = [0, 2, 4].map((k) => parseInt(color.slice(k, k + 2), 16));
    pixels.set([...rgba, color.length > 6 ? parseInt(color.slice(6), 16) : 255], ((y0 + j) * SHEET_W + x0 + i) * 4);
  }));
}
writePng(OUT, SHEET_W, SHEET_H, pixels);
console.log(`touch.png ${SHEET_W}×${SHEET_H}`);
for (const [id, [sx, sy, w]] of Object.entries(placed)) console.log(`  ${id}: --x: ${sx}; --y: ${sy}; --s: ${w};`);
