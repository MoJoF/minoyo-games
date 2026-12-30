// --- СВОИ УРОВНИ: проверка, превращение в код и обратно ---
//
// Код уровня — строка вида «ARK-…». Внутри: версия формата, тема (мир), размер,
// название и карта блоков, сжатая повторами (одна клетка или серия до 8 одинаковых
// клеток — один байт). В конце контрольная сумма, всё перемешано ключевым потоком и
// записано в base64url. Это защита от случайной порчи и подглядывания, а не настоящее
// шифрование: ключ лежит в самой игре.
import { VALID_BRICK_CHARS, BRICK_LAYOUT } from './config.js';
import { WORLDS } from './levels/index.js';

export const CODE_PREFIX = 'ARK-';
export const EDITOR_COLS = [8, 10, 12, 14];
export const EDITOR_ROWS = BRICK_LAYOUT.maxRows;
export const MAX_NAME = 30;

const FORMAT_VERSION = 1;
const MAX_NAME_BYTES = 90;
// Порядок символов — часть формата: новые добавлять только в конец (до 32 штук).
const ALPHABET = ['.', '1', '2', '3', 'S', 'B', 'X', 'H', 'E', 'I', 'O', 'L', 'Q',
  'R', 'G', 'Y', 'U', 'W', 'M', 'D', 'P', 'C', 'N', 'A', 'T', 'V', 'J', 'Z', 'K'];
const INDEX = new Map(ALPHABET.map((ch, i) => [ch, i]));

// --- Проверка ---

const isRequiredChar = (ch) => ch !== '.' && ch !== 'S' && ch !== 'O';

// Клетки, до которых мяч может добраться снаружи сетки (вокруг сетки всегда есть
// проход шире мяча). blocked(ch) — через какие клетки пройти нельзя.
function reachable(grid, blocked) {
  const rows = grid.length;
  const cols = grid[0].length;
  const seen = grid.map(row => [...row].map(() => false));
  const stack = [];
  const push = (r, c) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols || seen[r][c]) return;
    seen[r][c] = true;
    if (!blocked(grid[r][c])) stack.push([r, c]);
  };
  for (let c = 0; c < cols; c++) { push(0, c); push(rows - 1, c); }
  for (let r = 0; r < rows; r++) { push(r, 0); push(r, cols - 1); }
  while (stack.length) {
    const [r, c] = stack.pop();
    push(r - 1, c); push(r + 1, c); push(r, c - 1); push(r, c + 1);
  }
  return seen;
}

// Список проблем уровня понятным языком. Пустой список — уровень можно играть.
export function validateGrid(grid) {
  const errors = [];
  if (!Array.isArray(grid) || !grid.length || grid.length > EDITOR_ROWS) {
    return ['Неверное число рядов'];
  }
  const cols = grid[0].length;
  if (cols < 4 || cols > BRICK_LAYOUT.maxCols || grid.some(row => row.length !== cols)) {
    return ['Неверная ширина уровня'];
  }
  const flat = grid.join('');
  if ([...flat].some(ch => !VALID_BRICK_CHARS.has(ch) || !INDEX.has(ch))) return ['Неизвестный блок'];

  if (![...flat].some(isRequiredChar)) {
    errors.push('Поставьте хотя бы один блок, который можно разбить (сталь и порталы не в счёт).');
  }
  const portals = (flat.match(/O/g) || []).length;
  if (portals % 2) errors.push(`Порталы работают парами, а сейчас их ${portals}. Добавьте или уберите один.`);
  if (flat.includes('L') && !flat.includes('Q')) errors.push('Замок 🔒 открывается ключом 🔑 — поставьте хотя бы один ключ.');

  grid.forEach((row, r) => {
    const movers = [...row].filter(ch => ch === 'H').length;
    if (movers > 1) errors.push(`Ряд ${r + 1}: движущийся блок ⇆ может быть только один в ряду.`);
    [...row].forEach((ch, c) => {
      if (ch === 'H' && row[c - 1] !== '.' && row[c + 1] !== '.') {
        errors.push(`Ряд ${r + 1}: движущемуся блоку ⇆ нужна пустая клетка рядом.`);
      }
    });
  });

  // Ключи должны быть доступны, пока замки закрыты; все блоки — когда открыты.
  if (flat.includes('L')) {
    const before = reachable(grid, ch => ch === 'S' || ch === 'L');
    const keyOk = grid.some((row, r) => [...row].some((ch, c) => ch === 'Q' && before[r][c]));
    if (flat.includes('Q') && !keyOk) errors.push('Все ключи 🔑 закрыты замками или сталью — до них не добраться.');
  }
  const after = reachable(grid, ch => ch === 'S');
  let walled = 0;
  grid.forEach((row, r) => [...row].forEach((ch, c) => { if (isRequiredChar(ch) && !after[r][c]) walled++; }));
  if (walled) errors.push(`Блоков, замурованных сталью со всех сторон: ${walled}. Мяч до них не долетит.`);

  return errors;
}

// Пустые ряды снизу не нужны; хотя бы один ряд остаётся.
export function trimGrid(grid) {
  const out = grid.slice();
  while (out.length > 1 && /^\.*$/.test(out[out.length - 1])) out.pop();
  return out;
}

// --- Кодирование ---

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function nameBytes(name) {
  let s = String(name || '').trim().slice(0, MAX_NAME);
  let bytes = encoder.encode(s);
  while (bytes.length > MAX_NAME_BYTES) {
    s = s.slice(0, -1);
    bytes = encoder.encode(s);
  }
  return bytes;
}

// Fletcher-16: ловит опечатки и обрезанные коды
function checksum(bytes) {
  let a = 0;
  let b = 0;
  for (const x of bytes) {
    a = (a + x) % 255;
    b = (b + a) % 255;
  }
  return [b, a];
}

// Ключевой поток (xorshift32): одинаковый при кодировании и раскодировании
function mix(bytes) {
  let s = 0x41524b31; // «ARK1»
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    out[i] = bytes[i] ^ (s & 0xff) ^ (i * 151 & 0xff);
  }
  return out;
}

function toBase64Url(bytes) {
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, ch => ch.charCodeAt(0));
}

// level: { name, theme, grid } → «ARK-…»
export function encodeLevel(level) {
  const grid = trimGrid(level.grid);
  const cols = grid[0].length;
  const name = nameBytes(level.name);
  const theme = Math.max(0, Math.min(WORLDS.length - 1, level.theme | 0));
  const bytes = [FORMAT_VERSION, theme, cols, grid.length, name.length, ...name];

  const cells = [...grid.join('')].map(ch => INDEX.get(ch));
  for (let i = 0; i < cells.length;) {
    let run = 1;
    while (run < 8 && cells[i + run] === cells[i]) run++;
    bytes.push(((run - 1) << 5) | cells[i]);
    i += run;
  }
  bytes.push(...checksum(bytes));
  return CODE_PREFIX + toBase64Url(mix(bytes));
}

// Достаёт код из строки: можно вставить и сам код, и ссылку, и сообщение с кодом.
export function extractCode(text) {
  const m = String(text || '').match(/ARK-[A-Za-z0-9_-]+/);
  return m ? m[0] : null;
}

// «ARK-…» → { name, theme, grid, code }. Ошибку объясняет текстом исключения.
export function decodeLevel(text) {
  const code = extractCode(text);
  if (!code) throw new Error('Это не код уровня: он начинается с «ARK-».');
  let bytes;
  try {
    bytes = mix(fromBase64Url(code.slice(CODE_PREFIX.length)));
  } catch {
    throw new Error('Код повреждён: в нём лишние символы.');
  }
  if (bytes.length < 8) throw new Error('Код слишком короткий — похоже, скопирован не целиком.');
  const body = bytes.slice(0, -2);
  const [c1, c2] = checksum(body);
  if (c1 !== bytes[bytes.length - 2] || c2 !== bytes[bytes.length - 1]) {
    throw new Error('Код повреждён или скопирован не целиком.');
  }
  const [version, theme, cols, rows, nameLen] = body;
  if (version !== FORMAT_VERSION) throw new Error('Код от другой версии игры. Обновите страницу.');
  if (theme >= WORLDS.length || cols < 4 || cols > BRICK_LAYOUT.maxCols || rows < 1 || rows > EDITOR_ROWS) {
    throw new Error('Код повреждён: неверный размер уровня.');
  }
  const name = decoder.decode(body.slice(5, 5 + nameLen)).trim();

  const cells = [];
  for (let i = 5 + nameLen; i < body.length; i++) {
    const run = (body[i] >> 5) + 1;
    const ch = ALPHABET[body[i] & 31];
    if (!ch) throw new Error('Код повреждён: неизвестный блок.');
    for (let k = 0; k < run; k++) cells.push(ch);
  }
  if (cells.length !== cols * rows) throw new Error('Код повреждён: карта уровня не сходится.');
  const grid = [];
  for (let r = 0; r < rows; r++) grid.push(cells.slice(r * cols, (r + 1) * cols).join(''));

  const errors = validateGrid(grid);
  if (errors.length) throw new Error(`Уровень в коде нельзя пройти: ${errors[0]}`);
  return { name: name || 'Без названия', theme, grid, code };
}

// Короткий отпечаток кода — для рекорда на конкретном уровне
export function codeId(code) {
  let h = 2166136261;
  for (let i = 0; i < code.length; i++) {
    h ^= code.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

// Конфиг уровня для игры
export function customLevelConfig(level) {
  const world = WORLDS[level.theme] || WORLDS[0];
  return {
    name: level.name,
    subtitle: `Уровень игрока · тема «${world.name}»`,
    accent: world.accent,
    grid: level.grid
  };
}
