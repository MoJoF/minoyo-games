// --- ОБЩИЕ НАСТРОЙКИ ИГРЫ ---

// Логический размер экрана на компьютере. Карта может быть больше: тогда камера едет за игроком.
export const VIEW_WIDTH = 1200;
export const VIEW_HEIGHT = 1000;
// Телефон боком: приближение, чтобы танки были крупнее.
export const MOBILE_ZOOM = 1.77;

export const TOON_OUTLINE = "#151722";
export const DEFAULT_STATUS = "Вперёд!";
// Названия команд по цветам PALETTE
export const TEAM_NAMES = ["Синие", "Красные", "Зелёные", "Жёлтые"];

export const INVULNERABLE_AFTER_RESPAWN = 1.6;
export const REGEN_DELAY = 8;
export const REGEN_INTERVAL = 2;
export const COVER_MAX_HEALTH = 3;

// Страж в центре «Перекрёстка» и его кристалл с помощником.
export const GUARDIAN_HEALTH = 12;
export const GUARDIAN_RADIUS = 25;
export const GUARDIAN_WAKE_RANGE = 320;
export const GUARDIAN_LEASH_RADIUS = 190;
export const GUARDIAN_PATROL_RADIUS = 90;
export const GUARDIAN_ATTACK_COOLDOWN = 1.15;
export const GUARDIAN_RESPAWN_DELAY = 60;
export const DIAMOND_RADIUS = 16;
export const COMPANION_LIFETIME = 30;
export const COMPANION_DAMAGE = 0.4;
export const COMPANION_SHOT_COOLDOWN = 0.6;

// Бонусы на карте.
export const PICKUP_RADIUS = 18;
export const PICKUP_RESPAWN = 15;
export const BUFF_DURATION = 8;
export const PICKUPS = {
  repair: { label: "Ремкомплект", short: "+", color: "#6ee59f" },
  speed: { label: "Ускорение", short: "»", color: "#62e5ed" },
  damage: { label: "Двойной урон", short: "×2", color: "#ff8a5c" }
};
export const PICKUP_IDS = Object.keys(PICKUPS);

export const NAV_STEP = 25;

export const TOUCH_AIM_ASSIST_ANGLE = 0.2;
export const TOUCH_AIM_ASSIST_RANGE = 520;

// Цвета участников. В командных режимах: 0 — синие, 1 — красные. «Каждый за себя» берёт по цвету на танк.
export const PALETTE = [
  { name: "Синий", color: "#4ca9e9", light: "#9fd8ff", dark: "#2f7fb8", flag: "#55b8ff", zone: "rgba(61,158,222,.10)" },
  { name: "Красный", color: "#e65362", light: "#ffa3ab", dark: "#b33443", flag: "#ff6874", zone: "rgba(228,87,99,.09)" },
  { name: "Зелёный", color: "#54c79a", light: "#a6f0cf", dark: "#2f9670", flag: "#5ee1a8", zone: "rgba(75,197,143,.09)" },
  { name: "Жёлтый", color: "#f0bf4c", light: "#ffe7a3", dark: "#c18e23", flag: "#ffd15f", zone: "rgba(232,184,79,.09)" },
  { name: "Фиолетовый", color: "#9a72ea", light: "#d2bfff", dark: "#6c48bd", flag: "#b28cff", zone: "rgba(154,114,234,.09)" },
  { name: "Оранжевый", color: "#f08a3c", light: "#ffc79b", dark: "#bf5e1c", flag: "#ff9b4f", zone: "rgba(240,138,60,.09)" },
  { name: "Бирюзовый", color: "#3cc7cf", light: "#a3f1f5", dark: "#24949b", flag: "#58e0e8", zone: "rgba(60,199,207,.09)" },
  { name: "Розовый", color: "#ec6fb4", light: "#ffbde0", dark: "#b8478a", flag: "#ff86c8", zone: "rgba(236,111,180,.09)" }
];

// Корпуса: здоровье, скорость, размер.
export const HULLS = {
  ultralight: {
    label: "Сверхлёгкий",
    description: "Самый маленький и самый быстрый: всего 2 прочности, зато в него трудно попасть. Для налётов и разведки.",
    health: 2,
    speed: 285,
    radius: 15
  },
  light: {
    label: "Лёгкий",
    description: "Быстрый и вёрткий, но всего 3 прочности. Для захвата флагов и точек.",
    health: 3,
    speed: 240,
    radius: 18
  },
  medium: {
    label: "Средний",
    description: "Золотая середина: 4 прочности и обычная скорость.",
    health: 4,
    speed: 205,
    radius: 20
  },
  heavy: {
    label: "Тяжёлый",
    description: "6 прочности, но медленный и крупный — в него проще попасть.",
    health: 6,
    speed: 168,
    radius: 23
  }
};
export const HULL_IDS = Object.keys(HULLS);

// Сложность ботов: разброс прицела, задержка между очередями, время реакции.
export const DIFFICULTY = {
  easy: { label: "Новички", aimError: 0.16, fireDelay: 0.55, reaction: 0.6, leadShots: false },
  normal: { label: "Бывалые", aimError: 0.08, fireDelay: 0.25, reaction: 0.35, leadShots: false },
  hard: { label: "Ветераны", aimError: 0.035, fireDelay: 0.08, reaction: 0.18, leadShots: true }
};
