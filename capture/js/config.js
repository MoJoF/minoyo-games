// --- ОБЩИЕ НАСТРОЙКИ ИГРЫ ---

// Логический размер экрана на компьютере. Карта может быть больше: тогда камера едет за игроком.
import { TEXT } from "./texts.js";

export const VIEW_WIDTH = 1200;
export const VIEW_HEIGHT = 1000;
// Сколько карты видно (площадь, единиц²) — одинаково на телефоне, планшете и компьютере любого размера,
// чтобы никто не видел дальше других. Форма кадра — как у экрана: на широком видно шире, но ниже.
// Карта с viewHeight (кампания: камера ближе) — площадь меньше во столько же раз.
export const VIEW_AREA = 1100000;

export const TOON_OUTLINE = "#151722";
export const DEFAULT_STATUS = TEXT.config.DEFAULT_STATUS;
// Названия команд по цветам PALETTE
export const TEAM_NAMES = [TEXT.config["TEAM_NAMES[0]"], TEXT.config["TEAM_NAMES[1]"], TEXT.config["TEAM_NAMES[2]"], TEXT.config["TEAM_NAMES[3]"]];

export const INVULNERABLE_AFTER_RESPAWN = 1.6;
export const REGEN_DELAY = 8;
export const REGEN_INTERVAL = 2;
// Награда доп. задания «regen»: ремонт отряда начинается через столько секунд после попадания (вместо REGEN_DELAY)
export const FAST_REGEN_DELAY = 3;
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
  repair: { label: TEXT.config["PICKUPS.repair.label"], short: "+", color: "#6ee59f" },
  speed: { label: TEXT.config["PICKUPS.speed.label"], short: "»", color: "#62e5ed" },
  damage: { label: TEXT.config["PICKUPS.damage.label"], short: "×2", color: "#ff8a5c" },
  // Знамя (js/skirmish.js): всей команде двойной урон и скорость; само по полю не разбрасывается
  rally: { label: TEXT.config["PICKUPS.rally.label"], short: "⚑", color: "#ffd15f", team: true },
  // Урон ×4 (DLC «Защитница Пустошей»): только выпадает из подбитых врагов (dropQuad, js/combat.js)
  quad: { label: TEXT.config["PICKUPS.quad.label"], short: "×4", color: "#ff4fd8", drop: true }
};
export const PICKUP_IDS = Object.keys(PICKUPS).filter((id) => !PICKUPS[id].team && !PICKUPS[id].drop);

export const NAV_STEP = 25;

export const TOUCH_AIM_ASSIST_ANGLE = 0.2;
export const TOUCH_AIM_ASSIST_RANGE = 520;

// Цвета участников. В командных режимах: 0 — синие, 1 — красные. «Каждый за себя» берёт по цвету на танк.
export const PALETTE = [
  { name: TEXT.config["PALETTE[0].name"], color: "#4ca9e9", light: "#9fd8ff", dark: "#2f7fb8", flag: "#55b8ff", zone: "rgba(61,158,222,.10)" },
  { name: TEXT.config["PALETTE[1].name"], color: "#e65362", light: "#ffa3ab", dark: "#b33443", flag: "#ff6874", zone: "rgba(228,87,99,.09)" },
  { name: TEXT.config["PALETTE[2].name"], color: "#54c79a", light: "#a6f0cf", dark: "#2f9670", flag: "#5ee1a8", zone: "rgba(75,197,143,.09)" },
  { name: TEXT.config["PALETTE[3].name"], color: "#f0bf4c", light: "#ffe7a3", dark: "#c18e23", flag: "#ffd15f", zone: "rgba(232,184,79,.09)" },
  { name: TEXT.config["PALETTE[4].name"], color: "#9a72ea", light: "#d2bfff", dark: "#6c48bd", flag: "#b28cff", zone: "rgba(154,114,234,.09)" },
  { name: TEXT.config["PALETTE[5].name"], color: "#f08a3c", light: "#ffc79b", dark: "#bf5e1c", flag: "#ff9b4f", zone: "rgba(240,138,60,.09)" },
  { name: TEXT.config["PALETTE[6].name"], color: "#3cc7cf", light: "#a3f1f5", dark: "#24949b", flag: "#58e0e8", zone: "rgba(60,199,207,.09)" },
  { name: TEXT.config["PALETTE[7].name"], color: "#ec6fb4", light: "#ffbde0", dark: "#b8478a", flag: "#ff86c8", zone: "rgba(236,111,180,.09)" },
  // Чёрный — танки «Чёрных» Колибри (DLC «Защитница Пустошей»); командам не достаётся (их не больше восьми)
  { name: TEXT.config["PALETTE[8].name"], color: "#3b3f4a", light: "#8a90a0", dark: "#1e2027", flag: "#6c7386", zone: "rgba(60,64,74,.10)" }
];

// Корпуса: здоровье, скорость, размер.
export const HULLS = {
  ultralight: {
    label: TEXT.config["HULLS.ultralight.label"],
    description: TEXT.config["HULLS.ultralight.description"],
    health: 2,
    speed: 285,
    radius: 15
  },
  light: {
    label: TEXT.config["HULLS.light.label"],
    description: TEXT.config["HULLS.light.description"],
    health: 3,
    speed: 240,
    radius: 18
  },
  medium: {
    label: TEXT.config["HULLS.medium.label"],
    description: TEXT.config["HULLS.medium.description"],
    health: 4,
    speed: 205,
    radius: 20
  },
  heavy: {
    label: TEXT.config["HULLS.heavy.label"],
    description: TEXT.config["HULLS.heavy.description"],
    health: 6,
    speed: 168,
    radius: 23
  }
};
export const HULL_IDS = Object.keys(HULLS);

// Сложность ботов: разброс прицела, задержка между очередями, время реакции.
export const DIFFICULTY = {
  easy: { label: TEXT.config["DIFFICULTY.easy.label"], aimError: 0.16, fireDelay: 0.55, reaction: 0.6, leadShots: false },
  normal: { label: TEXT.config["DIFFICULTY.normal.label"], aimError: 0.08, fireDelay: 0.25, reaction: 0.35, leadShots: false },
  hard: { label: TEXT.config["DIFFICULTY.hard.label"], aimError: 0.035, fireDelay: 0.08, reaction: 0.18, leadShots: true }
};

// Олени («Санный путь», C2): в стаде выбегают друг за другом через столько секунд (campaign.js, render.js)
export const DEER_STAGGER = 0.3;
