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
  // Чёрный — танки «Чёрных» Колибри (DLC «Защитница Пустошей»); командам не достаётся (paletteSlot)
  { name: TEXT.config["PALETTE[8].name"], color: "#3b3f4a", light: "#8a90a0", dark: "#1e2027", flag: "#6c7386", zone: "rgba(60,64,74,.10)" },
  // «Каждый за себя» на 20 танков: у каждого свой цвет
  { name: TEXT.config["PALETTE[9].name"], color: "#a3cf3a", light: "#d9f28f", dark: "#74971f", flag: "#b6e24a", zone: "rgba(163,207,58,.09)" },
  { name: TEXT.config["PALETTE[10].name"], color: "#a8714a", light: "#dcb394", dark: "#7a4d2e", flag: "#c0855a", zone: "rgba(168,113,74,.09)" },
  { name: TEXT.config["PALETTE[11].name"], color: "#4a63e0", light: "#aab7ff", dark: "#2f43a8", flag: "#6078f5", zone: "rgba(74,99,224,.09)" },
  { name: TEXT.config["PALETTE[12].name"], color: "#e8edf2", light: "#ffffff", dark: "#a9b4c0", flag: "#ffffff", zone: "rgba(232,237,242,.09)" },
  { name: TEXT.config["PALETTE[13].name"], color: "#a33a5c", light: "#dd8fa8", dark: "#702340", flag: "#bd4a70", zone: "rgba(163,58,92,.09)" },
  { name: TEXT.config["PALETTE[14].name"], color: "#1f8f7a", light: "#7fd3c3", dark: "#12604f", flag: "#2ba890", zone: "rgba(31,143,122,.09)" },
  { name: TEXT.config["PALETTE[15].name"], color: "#c455d8", light: "#eab0f4", dark: "#8c33a0", flag: "#d96cec", zone: "rgba(196,85,216,.09)" },
  { name: TEXT.config["PALETTE[16].name"], color: "#8a93a3", light: "#c6cdd8", dark: "#5d6675", flag: "#a0a9b9", zone: "rgba(138,147,163,.09)" },
  { name: TEXT.config["PALETTE[17].name"], color: "#ffad8a", light: "#ffdccd", dark: "#cc7a56", flag: "#ffbf9f", zone: "rgba(255,173,138,.09)" },
  { name: TEXT.config["PALETTE[18].name"], color: "#8f8f2f", light: "#cfcf80", dark: "#62621b", flag: "#a8a83c", zone: "rgba(143,143,47,.09)" },
  { name: TEXT.config["PALETTE[19].name"], color: "#7fe0b8", light: "#c9f7e4", dark: "#4ba884", flag: "#97f0cb", zone: "rgba(127,224,184,.09)" },
  { name: TEXT.config["PALETTE[20].name"], color: "#7a4fd0", light: "#b99cf5", dark: "#52319a", flag: "#8f63e6", zone: "rgba(122,79,208,.09)" }
];
// Цвет команды (или танка, когда каждый сам за себя): чёрный пропускаем
export const paletteSlot = (team) => (team < 8 ? team : team + 1) % PALETTE.length;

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

// Сложность — это мастерство врага. Прочность и урон у всех уровней одинаковые (просьба автора, 23.12.2026): растёт
// только то, чему может научиться и сам игрок, — меткость, реакция, внимательность, умение уходить от снарядов.
// «Бывалые» — точка отсчёта: под них настроены миссии.
//   aimError   — разброс прицела, радианы            fireDelay — пауза между выстрелами, с
//   reaction   — как часто бот передумывает, с       notice    — сколько целится, заметив врага, до первого выстрела, с
//   leadShots  — стреляет с упреждением              sight     — во сколько раз дальше замечает (посты, патрули, цель)
//   strafe     — как быстро кружит в бою (доля хода) dodge     — шанс отскочить от летящего в него снаряда
//   finish     — добивает раненых                    reloadAt  — без врагов заряжается, если снарядов меньше этой доли
//   repairAt   — при какой доле прочности едет за ремонтом           modules — как охотно включает модуль
//   bossRest   — во сколько раз длиннее отдых босса между атаками (замах и предупреждения у всех одинаковые)
//   hulls      — на чём чаще ездят боты свободного боя: чем выше сложность, тем больше лёгких (в кампании —
//                js/campaign.js, LINEUP). Лёгкий танк слабее, но попасть в него труднее
export const DIFFICULTY = {
  easy: {
    label: TEXT.config["DIFFICULTY.easy.label"], aimError: 0.18, fireDelay: 0.6, reaction: 0.6, notice: 0.5, leadShots: false, sight: 0.8,
    strafe: 0.55, dodge: 0, finish: false, reloadAt: 0, repairAt: 0.35, modules: 0.5, bossRest: 1.35,
    hulls: { ultralight: 0.3, light: 0.7, medium: 1.5, heavy: 1.5 }
  },
  normal: {
    label: TEXT.config["DIFFICULTY.normal.label"], aimError: 0.08, fireDelay: 0.25, reaction: 0.35, notice: 0, leadShots: false, sight: 1,
    strafe: 1, dodge: 0, finish: false, reloadAt: 0.5, repairAt: 0.5, modules: 1, bossRest: 1,
    hulls: { ultralight: 1.1, light: 1.1, medium: 1, heavy: 0.8 }
  },
  hard: {
    label: TEXT.config["DIFFICULTY.hard.label"], aimError: 0.03, fireDelay: 0.06, reaction: 0.16, notice: 0, leadShots: true, sight: 1.25,
    strafe: 1, dodge: 0.45, finish: true, reloadAt: 0.8, repairAt: 0.6, modules: 1, bossRest: 0.8,
    hulls: { ultralight: 1.8, light: 1.5, medium: 0.6, heavy: 0.3 }
  }
};

// Олени («Санный путь», C2): в стаде выбегают друг за другом через столько секунд (campaign.js, render.js)
export const DEER_STAGGER = 0.3;
