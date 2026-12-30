// --- ГЕНЕРАТОР СЛУЧАЙНЫХ УРОВНЕЙ (бесконечный режим и испытание дня) ---
// Уровень зависит только от зерна, поэтому испытание дня у всех одинаковое.

// Быстрый детерминированный генератор псевдослучайных чисел.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dailySeed(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

const COLOR_SETS = [
  ['R', 'A', 'Y'], ['U', 'C', 'W'], ['G', 'J', 'Y'], ['M', 'P', 'V'],
  ['Z', 'U', 'C'], ['N', 'A', 'T'], ['V', 'M', 'C'], ['R', 'W', 'U']
];
const ACCENTS = ['#38bdf8', '#f59e0b', '#ec4899', '#22c55e', '#a855f7', '#06b6d4', '#ef4444', '#eab308'];
const ADJECTIVES = ['Неоновый', 'Хрустальный', 'Огненный', 'Ледяной', 'Звёздный', 'Тайный', 'Грозовой', 'Пиксельный', 'Древний', 'Летучий'];
const NOUNS = ['лабиринт', 'бастион', 'улей', 'каскад', 'вихрь', 'архипелаг', 'монолит', 'калейдоскоп', 'узор', 'купол'];

const pick = (rng, list) => list[Math.floor(rng() * list.length)];

// n — номер уровня в серии: чем больше, тем плотнее и опаснее.
export function generateLevel(seed, n) {
  const rng = mulberry32(seed);
  const cols = 12;
  const half = cols / 2;
  const rows = Math.min(9, 6 + Math.floor(n / 4));
  const density = Math.min(0.85, 0.5 + n * 0.025);
  const colors = pick(rng, COLOR_SETS);

  // Веса типов блоков растут с номером уровня
  const weights = [
    ['color', 60],
    ['2', 10 + n * 1.5],
    ['3', 3 + n],
    ['B', 4],
    ['S', n >= 3 ? 4 + n * 0.3 : 0],
    ['X', 2],
    ['E', n >= 4 ? 3 : 0],
    ['I', n >= 6 ? 3 : 0]
  ];
  const total = weights.reduce((s, [, w]) => s + w, 0);
  const pickType = () => {
    let roll = rng() * total;
    for (const [t, w] of weights) {
      roll -= w;
      if (roll <= 0) return t === 'color' ? pick(rng, colors) : t;
    }
    return colors[0];
  };

  const grid = [];
  let breakable = 0;
  for (let r = 0; r < rows; r++) {
    const row = new Array(cols).fill('.');
    for (let c = 0; c < half; c++) {
      if (rng() >= density) continue;
      const t = pickType();
      row[c] = t;
      row[cols - 1 - c] = t; // зеркальная симметрия
      if (t !== 'S') breakable += 2;
    }
    // Не даём стальной стене перекрыть весь ряд
    if (row.every(ch => ch === 'S' || ch === '.') && row.includes('S')) {
      row[half - 1] = colors[0];
      row[half] = colors[0];
    }
    grid.push(row.join(''));
  }

  // Минимум блоков, чтобы уровень не был пустым
  if (breakable < 16) {
    grid[1] = '.' + colors[1].repeat(cols - 2) + '.';
    grid[2] = '.' + colors[2].repeat(cols - 2) + '.';
  }

  return {
    name: `${pick(rng, ADJECTIVES)} ${pick(rng, NOUNS)}`,
    subtitle: 'Случайный уровень',
    accent: pick(rng, ACCENTS),
    grid
  };
}
