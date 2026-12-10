// --- НАСТРОЙКИ ИГРЫ ---

// Физика считается фиксированными шагами по 1/60 секунды, независимо от частоты экрана.
export const STEP_MS = 1000 / 60;
export const STEPS_PER_SECOND = 60;

// --- УРОВНИ СЛОЖНОСТИ ---
// Скорость зависит только от сложности (не от номера уровня).
export const DIFFICULTY_CONFIGS = {
  easy: {
    key: 'easy',
    name: 'Легкий',
    short: 'Легко',
    lives: 3,
    speedMult: 1.0,
    balls: 1,
    color: '#4ade80'
  },
  medium: {
    key: 'medium',
    name: 'Средний',
    short: 'Средне',
    lives: 2,
    speedMult: 1.5,
    balls: 1,
    color: '#facc15'
  },
  hard: {
    key: 'hard',
    name: 'Сложный',
    short: 'Сложно',
    lives: 1,
    speedMult: 2.0,
    balls: 1,
    color: '#f43f5e'
  },
  // Невозможный: скорость как у сложного, но сразу 2 мяча. Упал любой — проигрыш.
  impossible: {
    key: 'impossible',
    name: 'Невозможный',
    short: 'Невозм.',
    lives: 1,
    speedMult: 2.0,
    balls: 2,
    strict: true,
    color: '#c084fc'
  }
};

export const DIFFICULTY_ORDER = ['easy', 'medium', 'hard', 'impossible'];

// «Невозможный» открывается после стольких пройденных уровней на «Сложном».
export const IMPOSSIBLE_UNLOCK_HARD_LEVELS = 10;

export function getDifficulty(key) {
  return DIFFICULTY_CONFIGS[key] || DIFFICULTY_CONFIGS.easy;
}

// --- МЯЧ И ПЛАТФОРМА ---
export const BALL = {
  radius: 8,
  baseSpeed: 6.2,   // пикселей за шаг на «Легком»
  maxSpeed: 15.5,
  rampPerHit: 0.01, // ускорение внутри уровня за каждый отбой платформой
  rampMax: 0.12,    // не больше +12%; сбрасывается при новом уровне и потере жизни
  slowFactor: 0.7,  // бонус «Замедление»
  maxBalls: 12
};

// Прицел подачи: угол от вертикали, предел и скорость поворота с клавиатуры
export const AIM = {
  max: 1.15,               // ~66°
  keyStep: 0.035,          // рад за шаг при зажатой Q / E
  default: 0.45,
  spread: 0.1,             // расхождение двух мячей на «Невозможном»
  touchZone: 110           // тач выше платформы на столько единиц поля — это прицел
};

export const PADDLE = {
  width: 120,
  wideWidth: 180,
  narrowWidth: 80,
  height: 14,
  bottomGap: 35,           // от нижнего края поля до платформы
  keySpeed: 8
};

export const STEEL_RETURN_STEPS = 10 * STEPS_PER_SECOND; // «10 секунд только сталь»
export const MAX_LIVES = 5;
export const COMBO_STEP = 5;      // каждые 5 блоков подряд без касания платформы — +1 к множителю
export const COMBO_MAX_MULT = 5;
export const LEVEL_CLEAR_STEPS = 150; // сколько висит баннер «Уровень пройден»
export const LIVES_BONUS = 100;       // очков за каждую сохранённую жизнь в конце уровня

// Цвета обычных блоков ('1') по номеру ряда.
// Цвета игроков в онлайне (по номеру места в комнате)
export const PLAYER_COLORS = ['#38bdf8', '#f472b6', '#a3e635', '#fbbf24'];

export const ROW_COLORS = [
  '#f43f5e', // Розово-красный
  '#fb923c', // Оранжевый
  '#facc15', // Желтый
  '#4ade80', // Зеленый
  '#38bdf8', // Голубой
  '#a855f7', // Фиолетовый
  '#ec4899', // Неоновый розовый
  '#06b6d4'  // Бирюзовый
];

// --- ТИПЫ БЛОКОВ ---
// Символы карты уровней:
// '.' - пусто
// '1' - обычный блок (1 HP, цвет ряда)
// '2' - укреплённый блок (2 HP, трескается)
// '3' - тяжёлый бронированный блок (3 HP)
// 'S' - сталь (неразрушима)
// 'B' - бомба (взрывает соседей по цепочке)
// 'X' - мультимяч: при разрушении появляется ещё один мяч
// 'H' - движущийся блок (ездит по пустым клеткам своего ряда)
// 'E' - живой блок (2 HP, сам залечивает трещины)
// 'I' - невидимый блок (2 HP, проявляется после удара)
// 'O' - портал (неразрушим, переносит мяч в парный портал: 1-й ↔ 2-й, 3-й ↔ 4-й…)
// 'L' - замок (неуязвим, пока не разбит ключ)
// 'Q' - ключ (открывает все замки уровня)
// Цветные блоки по 1 HP: R G Y U W M D P C N A T V J Z
// 'K' - обсидиановый блок (2 HP)
const BRICK_TYPES = {
  '2': { maxHp: 2, points: 50, color: '#38bdf8' },
  '3': { maxHp: 3, points: 100, color: '#f59e0b' },
  'S': { maxHp: 999, points: 0, color: '#64748b', isSteel: true },
  'B': { maxHp: 1, points: 80, color: '#ef4444', isBomb: true },
  'X': { maxHp: 1, points: 60, color: '#e879f9', isMulti: true },
  'H': { maxHp: 1, points: 40, color: '#2dd4bf', isMoving: true },
  'E': { maxHp: 2, points: 70, color: '#34d399', isRegen: true },
  'I': { maxHp: 2, points: 60, color: '#cbd5e1', isInvisible: true },
  'O': { maxHp: 999, points: 0, color: '#8b5cf6', isPortal: true },
  'L': { maxHp: 1, points: 50, color: '#b45309', isLock: true },
  'Q': { maxHp: 1, points: 50, color: '#fde047', isKey: true },
  'R': { maxHp: 1, points: 25, color: '#ea4335' },
  'G': { maxHp: 1, points: 25, color: '#34a853' },
  'Y': { maxHp: 1, points: 25, color: '#fbbc05' },
  'U': { maxHp: 1, points: 25, color: '#4285f4' },
  'W': { maxHp: 1, points: 25, color: '#f8fafc' },
  'M': { maxHp: 1, points: 25, color: '#c026d3' },
  'D': { maxHp: 1, points: 25, color: '#475569' },
  'P': { maxHp: 1, points: 25, color: '#f9a8d4' },
  'C': { maxHp: 1, points: 25, color: '#22d3ee' },
  'N': { maxHp: 1, points: 25, color: '#a16207' },
  'A': { maxHp: 1, points: 25, color: '#f97316' },
  'T': { maxHp: 1, points: 25, color: '#fed7aa' },
  'V': { maxHp: 1, points: 25, color: '#7c3aed' },
  'J': { maxHp: 1, points: 25, color: '#a3e635' },
  'Z': { maxHp: 1, points: 25, color: '#1e40af' },
  'K': { maxHp: 2, points: 60, color: '#334155' }
};

export const VALID_BRICK_CHARS = new Set(['.', '1', ...Object.keys(BRICK_TYPES)]);

// Свойства блока по символу карты и номеру ряда.
export function getBrickProps(char, row) {
  const rowColor = ROW_COLORS[row % ROW_COLORS.length];
  const base = {
    maxHp: 1, points: 20, color: rowColor,
    isSteel: false, isBomb: false, isMulti: false, isMoving: false, isRegen: false,
    isInvisible: false, isPortal: false, isLock: false, isKey: false
  };
  if (char === '1') {
    return { ...base, points: 20 + row * 5 };
  }
  return { ...base, ...(BRICK_TYPES[char] || {}) };
}

// Цвет символа (для пиксельных спрайтов боссов).
export function getCharColor(char) {
  if (char === '1') return ROW_COLORS[0];
  return (BRICK_TYPES[char] && BRICK_TYPES[char].color) || null;
}

// --- ПАРАМЕТРЫ СЕТКИ БЛОКОВ ---
export const BRICK_LAYOUT = {
  padding: 8,
  height: 22,
  sideMargin: 70, // суммарный отступ слева и справа
  offsetTop: 50,
  maxRows: 9,
  maxCols: 14
};

export const REGEN_STEPS = 4 * STEPS_PER_SECOND;   // живой блок лечит 1 HP за 4 секунды
export const BOMB_CHAIN_DELAY_STEPS = 5;           // ≈ 80 мс между взрывами в цепочке

// --- БОНУСЫ (капсулы) ---
export const POWERUP_DROP_CHANCE = 0.12;
export const POWERUPS = {
  wide:   { label: 'Ш',  name: 'Широкая платформа', color: '#38bdf8', steps: 15 * 60, weight: 12 },
  shrink: { label: 'У',  name: 'Узкая платформа',   color: '#94a3b8', steps: 12 * 60, weight: 8, bad: true },
  laser:  { label: 'Л',  name: 'Лазеры',            color: '#f43f5e', steps: 10 * 60, weight: 8 },
  catch:  { label: 'К',  name: 'Клейкая платформа', color: '#a3e635', steps: 15 * 60, weight: 8 },
  slow:   { label: 'З',  name: 'Замедление',        color: '#60a5fa', steps: 10 * 60, weight: 10 },
  fire:   { label: 'О',  name: 'Огненный мяч',      color: '#fb923c', steps: 8 * 60,  weight: 6 },
  multi:  { label: 'М',  name: 'Мультимяч',         color: '#e879f9', weight: 8, notStrict: true },
  life:   { label: '+1', name: 'Жизнь',             color: '#f472b6', weight: 3, notStrict: true }
};
