// --- ПОЛИГОН: проверка пушек (?debug=weapons) ---
// Отдельная карта с мишенями: тир на 300/500/700, толпа, мишени за стеной, коридор для рикошета,
// бегающие мишени и ящики. Пушку меняют клавишами 1–0 (Q/E — соседняя) или кнопками на панели.
// Мишени не стреляют и через 1.5 с встают на место. Счётчик показывает урон в секунду за последние 10 с.
import { COVER_MAX_HEALTH, PALETTE } from "./config.js";
import { game, resetGameState } from "./state.js";
import { createActor } from "./match.js";
import { placeActor, respawnActor } from "./combat.js";
import { MODULES, MODULE_IDS, resetModule } from "./modules.js";
import { ALL_WEAPON_IDS, WEAPONS } from "./weapons.js";
import { announce, renderScoreboard, setStatus, updateHud } from "./ui.js";
import { playSound } from "./sound.js";

const RESPAWN = 1.5;
const DPS_WINDOW = 10;
const PLAYER_START = { x: 300, y: 760 };

const RANGE_MAP = {
  id: "range",
  label: "Полигон",
  width: 2400,
  height: 1500,
  theme: { ground: "#26352b", tileLight: "rgba(220,235,190,.035)", tileDark: "rgba(0,0,0,.04)", border: "rgba(220,235,190,.16)" },
  bases: [],
  freeSpawns: [PLAYER_START],
  walls: [
    // За стеной: мишени не видно — только миномёт и рикошет
    { x: 1300, y: 140, w: 26, h: 480 },
    // Коридор с поворотом вниз — рикошетом за угол
    { x: 1200, y: 990, w: 824, h: 26 },
    { x: 1200, y: 1250, w: 600, h: 26 },
    { x: 2000, y: 990, w: 26, h: 470 },
    { x: 1776, y: 1250, w: 26, h: 210 }
  ],
  covers: [
    // Ящики у толпы и стенка из ящиков перед мишенью — для огнемёта и миномёта
    { x: 690, y: 640, w: 40, h: 40 }, { x: 690, y: 850, w: 40, h: 40 },
    { x: 1560, y: 700, w: 60, h: 30 }, { x: 1630, y: 700, w: 60, h: 30 }, { x: 1700, y: 700, w: 60, h: 30 },
    { x: 1770, y: 700, w: 60, h: 30 }
  ],
  pickups: []
};

// Мишени: где стоят и как двигаются (patrol — туда-обратно по x).
const TARGETS = [
  { name: "Тир 300", x: 600, y: 330 },
  { name: "Тир 500", x: 800, y: 330 },
  { name: "Тир 700", x: 1000, y: 330 },
  { name: "Толпа", x: 830, y: 760 },
  { name: "Толпа", x: 880, y: 715 },
  { name: "Толпа", x: 880, y: 805 },
  { name: "Толпа", x: 930, y: 760 },
  { name: "За стеной", x: 1460, y: 290 },
  { name: "За стеной", x: 1460, y: 470 },
  { name: "За ящиками", x: 1695, y: 800 },
  { name: "За углом", x: 1890, y: 1380 },
  { name: "Бегун", x: 500, y: 1150, hull: "light", patrol: [380, 1050] },
  { name: "Бегун", x: 900, y: 1350, hull: "medium", patrol: [300, 1100] }
];

const SIGNS = [
  { label: "ТИР", x: 300, y: 240 },
  { label: "ТОЛПА", x: 880, y: 600 },
  { label: "ЗА СТЕНОЙ", x: 1460, y: 160 },
  { label: "ЯЩИКИ", x: 1695, y: 640 },
  { label: "РИКОШЕТ ЗА УГОЛ", x: 1600, y: 1130 },
  { label: "БЕГУНЫ", x: 700, y: 1060 }
];

const range = {
  active: false,
  weaponIndex: 0,
  moduleId: null,
  hits: [], // [{ t, amount }] урон игрока
  total: 0,
  kills: 0,
  panel: null
};

export function isRangeActive() {
  return range.active;
}

function patrolController(actor) {
  const [left, right] = actor.patrol;
  if (actor.x <= left + 5) actor.patrolDirection = 1;
  if (actor.x >= right - 5) actor.patrolDirection = -1;
  actor.controls.moveX = actor.patrolDirection || 1;
  actor.controls.moveY = 0;
  actor.controls.aimX = actor.x + actor.controls.moveX * 100;
  actor.controls.aimY = actor.y;
  actor.controls.fire = false;
}

function idleController(actor) {
  actor.controls.moveX = 0;
  actor.controls.moveY = 0;
  actor.controls.fire = false;
}

const RANGE_MODE = {
  id: "range",
  label: "Полигон",
  teamBased: false,
  dropFlagOnHit: false,
  usesGuardian: false,
  usesPickups: false,
  quietKills: true,
  scoreLimit: Infinity,
  timeLimit: Infinity,
  scoreUnit: "",
  setup() {},
  update() {
    // Мишени после возвращения не прячутся за щитом — сразу стреляй
    for (const actor of game.actors) if (actor !== game.player) actor.invulnerable = 0;
  },
  onActorUpdate() {},
  checkVictory() {},
  respawnTime: () => RESPAWN,
  spawnPoints: (actor) => [actor.home || PLAYER_START],
  onKill(killer) {
    if (killer === game.player) range.kills += 1;
  },
  onDamage(victim, amount, attacker) {
    if (attacker !== game.player || victim === game.player) return;
    range.hits.push({ t: game.elapsed, amount });
    range.total += amount;
  },
  hudChips() {
    const weapon = WEAPONS[ALL_WEAPON_IDS[range.weaponIndex]];
    const now = game.elapsed;
    range.hits = range.hits.filter((hit) => now - hit.t <= DPS_WINDOW);
    const recent = range.hits.reduce((sum, hit) => sum + hit.amount, 0);
    // Пока стреляем меньше 10 с — делим на время с первого попадания (не меньше секунды)
    const span = range.hits.length ? Math.max(1, Math.min(DPS_WINDOW, now - range.hits[0].t)) : DPS_WINDOW;
    return [
      { text: (range.weaponIndex + 1) + " · " + weapon.label + (weapon.experimental ? " (прототип)" : ""), color: "#ffd15f" },
      { text: "Урон/с: " + (recent / span).toFixed(2), color: "#ff8a5c" },
      { text: "Всего: " + range.total.toFixed(1) + " · подбито " + range.kills, color: "#6ee59f" }
    ];
  }
};

function buildObstacles() {
  game.obstacles = [
    ...RANGE_MAP.walls.map((wall) => ({ ...wall })),
    ...RANGE_MAP.covers.map((cover, index) => ({ ...cover, id: "cover-" + index, health: COVER_MAX_HEALTH, destructible: true }))
  ];
  game.obstacleVersion += 1;
}

export function startRange(settings) {
  resetGameState();
  range.active = true;
  game.settings = settings;
  game.modeDef = RANGE_MODE;
  game.map = RANGE_MAP;
  game.teams = [
    { index: 0, name: settings.name, palette: PALETTE[0] },
    { index: 1, name: "Мишени", palette: PALETTE[1] }
  ];
  game.scores = [0, 0];
  const player = createActor({
    id: "player", name: settings.name, isBot: false, team: 0, paletteIndex: 0,
    hullId: settings.hull, weaponId: ALL_WEAPON_IDS[range.weaponIndex], moduleId: range.moduleId || settings.module,
    difficulty: "normal", botIndex: 0
  });
  range.moduleId = player.moduleId;
  player.human = true;
  player.home = PLAYER_START;
  const targets = TARGETS.map((spec, index) => {
    const actor = createActor({
      id: "target-" + index, name: spec.name, isBot: false, team: 1, paletteIndex: 1,
      hullId: spec.hull || "medium", weaponId: "smoke", difficulty: "normal", botIndex: 0
    });
    actor.home = { x: spec.x, y: spec.y };
    if (spec.patrol) {
      actor.patrol = spec.patrol;
      actor.controller = patrolController;
    } else {
      actor.controller = idleController;
    }
    return actor;
  });
  game.actors = [player, ...targets];
  game.player = player;
  buildObstacles();
  game.usedBases = [];
  game.pickups = [];
  game.guardian = null;
  game.zones = SIGNS.map((sign) => ({ x: sign.x, y: sign.y, r: 0, color: "rgba(0,0,0,0)", label: sign.label }));
  for (const actor of game.actors) {
    placeActor(actor);
    actor.invulnerable = 0;
  }
  game.timeLeft = Infinity;
  game.phase = "running";
  resetStats();
  showPanel();
  renderScoreboard();
  setStatus("");
  announce("Полигон: стреляй по мишеням, пушки — 1–0");
  updateHud();
}

export function stopRange() {
  range.active = false;
  if (range.panel) range.panel.hidden = true;
}

function resetStats() {
  range.hits = [];
  range.total = 0;
  range.kills = 0;
}

function selectWeapon(index) {
  const count = ALL_WEAPON_IDS.length;
  range.weaponIndex = ((index % count) + count) % count;
  const player = game.player;
  if (player) {
    const weapon = WEAPONS[ALL_WEAPON_IDS[range.weaponIndex]];
    Object.assign(player, {
      weaponId: ALL_WEAPON_IDS[range.weaponIndex], ammo: weapon.magazine, reloadTimer: 0, chargeTimer: 0, shotTimer: 0.15
    });
  }
  resetStats();
  playSound("reloaded");
  renderPanel();
  updateHud();
}

// Модуль на полигоне меняется кнопками панели, перезарядка сразу сбрасывается.
function selectModule(id) {
  range.moduleId = id;
  const player = game.player;
  if (player) {
    player.moduleId = id;
    resetModule(player);
  }
  playSound("reloaded");
  renderPanel();
}

// Мишени и ящики — как в начале.
function resetTargets() {
  for (const actor of game.actors) {
    if (actor === game.player) continue;
    respawnActor(actor);
    actor.invulnerable = 0;
  }
  buildObstacles();
  game.bullets = [];
  resetStats();
  announce("Мишени и ящики восстановлены");
}

// --- Панель пушек ---
function showPanel() {
  if (!range.panel) {
    const panel = document.createElement("div");
    panel.className = "range-panel";
    document.querySelector(".canvas-wrap").appendChild(panel);
    range.panel = panel;
    window.addEventListener("keydown", onKey);
  }
  range.panel.hidden = false;
  renderPanel();
}

function renderPanel() {
  const panel = range.panel;
  if (!panel) return;
  const title = document.createElement("div");
  title.className = "range-title";
  title.textContent = "Полигон · пушки";
  const list = document.createElement("div");
  list.className = "range-weapons";
  ALL_WEAPON_IDS.forEach((id, index) => {
    const weapon = WEAPONS[id];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "range-weapon" + (index === range.weaponIndex ? " active" : "") + (weapon.experimental ? " new" : "");
    button.textContent = (index + 1) + " " + weapon.label;
    button.title = weapon.description;
    button.addEventListener("click", (event) => {
      event.currentTarget.blur();
      selectWeapon(index);
    });
    list.appendChild(button);
  });
  const modules = document.createElement("div");
  modules.className = "range-weapons range-modules";
  for (const id of MODULE_IDS) {
    const module = MODULES[id];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "range-weapon" + (id === range.moduleId ? " active" : "");
    button.textContent = module.icon + " " + module.label;
    button.title = module.description + " Пробел — включить.";
    button.addEventListener("click", (event) => {
      event.currentTarget.blur();
      selectModule(id);
    });
    modules.appendChild(button);
  }
  const weapon = WEAPONS[ALL_WEAPON_IDS[range.weaponIndex]];
  const about = document.createElement("p");
  about.className = "range-about";
  about.textContent = weapon.description;
  const tools = document.createElement("div");
  tools.className = "range-tools";
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "range-weapon";
  reset.textContent = "↺ Мишени (T)";
  reset.addEventListener("click", (event) => {
    event.currentTarget.blur();
    resetTargets();
  });
  const hint = document.createElement("span");
  hint.className = "range-hint";
  hint.textContent = "1–0 — пушка · Q/E — соседняя · Пробел — модуль · Esc — выход";
  tools.append(reset, hint);
  panel.replaceChildren(title, list, modules, about, tools);
}

// Геймпад на полигоне: Y — следующая пушка, B — мишени на место.
export function rangeAction(action) {
  if (!range.active || game.phase !== "running") return;
  if (action === "next") selectWeapon(range.weaponIndex + 1);
  else if (action === "back") resetTargets();
}

function onKey(event) {
  if (!range.active || game.phase !== "running") return;
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) return;
  const key = event.key.toLowerCase();
  // 1–0 — первые девять пушек, 0 — десятая
  const slot = key === "0" ? 10 : Number(key);
  if (/^[0-9]$/.test(key) && slot <= ALL_WEAPON_IDS.length) selectWeapon(slot - 1);
  else if (key === "q" || key === "й") selectWeapon(range.weaponIndex - 1);
  else if (key === "e" || key === "у") selectWeapon(range.weaponIndex + 1);
  else if (key === "t" || key === "е") resetTargets();
}
