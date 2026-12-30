// --- МАТЧ: сборка участников, игровой цикл, победа ---
import { COVER_MAX_HEALTH, DEFAULT_STATUS, DIFFICULTY, HULLS, HULL_IDS, PALETTE, TEAM_NAMES, paletteSlot } from "./config.js";
import { game, resetGameState } from "./state.js";
import { MAPS } from "./maps.js";
import { MODES, goalWord, modeWithGoals } from "./modes.js";
import { WEAPONS, WEAPON_IDS } from "./weapons.js";
import { MODULES, MODULE_IDS, updateGadgets, updateMines } from "./modules.js";
import { createBrain, updateBot } from "./ai.js";
import { applyControls, createPickups, placeActor, updateActorTimers, updateBullets, updateLogJams, updatePickups } from "./combat.js";
import { createGuardian, updateCompanion, updateDiamond, updateGuardian } from "./pve.js";
import { recordEvent, updateEffects } from "./effects.js";
import { playSound } from "./sound.js";
import { announce, setStatus, showResult, updateHud, renderScoreboard } from "./ui.js";
import { couchHumans, keepTogether, localControls, screenGroups } from "./couch.js";
import { leashSpan } from "./render.js";
import { TEXT } from "./texts.js";
import { cycleRecipient, issueOrder } from "./orders.js";
import { STRIKE_ORDER, callStrike } from "./support.js";
import { ARENA_IDS, updatePortals, versusMap } from "./arenas.js";
import { resetTeleports } from "./teleports.js";
import { updateCaves } from "./caves.js";
import { SURFACE, activeLayers, inLayer } from "./layers.js";
import { markBreakables } from "./breakables.js";

export const BOT_NAMES = [TEXT.match["BOT_NAMES[0]"], TEXT.cast.iskra, TEXT.match["BOT_NAMES[2]"], TEXT.match["BOT_NAMES[3]"], TEXT.match["BOT_NAMES[4]"], TEXT.match["BOT_NAMES[5]"], TEXT.match["BOT_NAMES[6]"], TEXT.match["BOT_NAMES[7]"], TEXT.match["BOT_NAMES[8]"], TEXT.match["BOT_NAMES[9]"], TEXT.match["BOT_NAMES[10]"], TEXT.match["BOT_NAMES[11]"],
  ...TEXT.match["BOT_NAMES.more"]];

const randomOf = (list) => list[Math.floor(Math.random() * list.length)];
// Пульт танка игрока, пока управление заблокировано (переход между сценами миссии)
const LOCKED_CONTROLS = { moveX: 0, moveY: 0, fire: false, module: false, reload: false };

export function createActor({ id, name, isBot, team, paletteIndex, hullId, weaponId, moduleId = null, difficulty, botIndex }) {
  const hull = HULLS[hullId] || HULLS.medium;
  const weapon = WEAPONS[weaponId] || WEAPONS.smoke;
  return {
    id, name, isBot, team,
    botIndex: botIndex || 0, // номер бота в команде: роли (сторож, охотник за наёмниками — js/skirmish.js)
    kind: "tank",
    palette: PALETTE[paletteIndex % PALETTE.length],
    hullId, weaponId,
    moduleId: MODULES[moduleId] ? moduleId : null,
    moduleCooldown: 0, dashTimer: 0, dashX: 0, dashY: 0, shieldTimer: 0, shieldHp: 0, repairTimer: 0,
    radius: hull.radius,
    scale: hull.radius / 20,
    maxHealth: hull.health,
    baseSpeed: hull.speed,
    x: 0, y: 0, velX: 0, velY: 0,
    health: hull.health,
    alive: true,
    respawnTimer: 0,
    invulnerable: 1,
    ammo: weapon.magazine,
    reloadTimer: 0,
    shotTimer: 0.6,
    chargeTimer: 0,
    barrelSide: 1,
    recoil: 0,
    aimX: 1, aimY: 0,
    controls: { moveX: 0, moveY: 0, aimX: 0, aimY: 0, fire: false, reload: false, module: false },
    carrying: null,
    hitFlash: 0,
    lastDamageAt: 0,
    regenTimer: 0,
    lastAttacker: null,
    kills: 0,
    deaths: 0,
    buffs: { speed: 0, damage: 0 },
    ai: isBot ? createBrain(difficulty, botIndex) : null,
    path: [], pathTarget: null, pathTimer: 0,
    hullAngle: 0, hullTarget: 0, trackPhase: 0, renderX: 0, renderY: 0, renderHealth: hull.health
  };
}

// Сменить снаряжение посреди боя (пауза → «Снаряжение»; гость — через хоста). Корпус: здоровье — та же доля
// от нового запаса. Пушка: магазин пустой и сразу перезарядка — смена не даёт полный магазин бесплатно
// (пулемёт перезарядки не знает — нагрев остаётся прежним).
// Модуль: ждёт отката, как будто его только что включили. Возвращает true, если что-то поменялось.
export function applyLoadout(actor, { hull, weapon, module } = {}) {
  if (!actor || actor.kind !== "tank") return false;
  let changed = false;
  if (HULLS[hull] && hull !== actor.hullId) {
    const spec = HULLS[hull];
    const share = actor.maxHealth > 0 ? actor.health / actor.maxHealth : 1;
    actor.hullId = hull;
    actor.radius = spec.radius;
    actor.scale = spec.radius / 20;
    actor.baseSpeed = spec.speed;
    actor.maxHealth = spec.health;
    actor.health = actor.alive ? Math.max(0.1, spec.health * share) : actor.health;
    actor.renderHealth = actor.health;
    changed = true;
  }
  if (WEAPONS[weapon] && weapon !== actor.weaponId) {
    actor.weaponId = weapon;
    // Пулемёт без ленты — сразу готов, но стволы стоят (раскрутка); остальные — с пустым магазином
    actor.ammo = WEAPONS[weapon].heat ? WEAPONS[weapon].magazine : 0;
    actor.reloadTimer = WEAPONS[weapon].reload;
    actor.spin = 0;
    actor.chargeTimer = 0;
    actor.shotTimer = Math.max(actor.shotTimer || 0, 0.3);
    changed = true;
  }
  if (MODULES[module] && module !== actor.moduleId) {
    actor.moduleId = module;
    actor.moduleCooldown = Math.max(actor.moduleCooldown || 0, MODULES[module].cooldown || 0);
    changed = true;
  }
  return changed;
}

// Номер бота внутри команды (игрок считается первым): по нему боты делят роли и точки.
function nextTeamBotIndex(counts, team) {
  const value = counts.has(team) ? counts.get(team) : team === 0 ? 1 : 0;
  counts.set(team, value + 1);
  return value;
}

// Сетевая игра: хост и друзья садятся на места своих команд вместо ботов.
// settings.netTeam — команда хоста, settings.netHumans — друзья ({ id, name, team, hull, weapon }).
// settings.locals — игроки у этого экрана ({ local, name, pad, team, hull, weapon, module }).
const MAX_TANKS = 20; // 10 на 10
function seatHumans(roster, settings, modeDef) {
  const humans = [...(settings.locals || []), ...(settings.netHumans || [])];
  if (!humans.length && settings.netTeam === undefined) return;
  const taken = new Set();
  const pick = (team) => {
    let index = roster.findIndex((slot, at) => !taken.has(at) && (!modeDef.teamBased || slot.team === team));
    // В составе не хватает мест (боты кончились) — добавляем место: в командах — в ту же команду,
    // «каждый за себя» — новый участник (только где карта знает, где его поставить).
    if (index < 0 && roster.length < MAX_TANKS && (modeDef.teamBased || modeDef.id === "ffa")) {
      roster.push({ team: modeDef.teamBased ? team : roster.length, isBot: true });
      index = roster.length - 1;
    }
    if (index < 0) index = roster.findIndex((slot, at) => !taken.has(at));
    if (index >= 0) taken.add(index);
    return index;
  };
  const unseated = [];
  const hostSlot = pick(settings.netTeam || 0);
  for (const slot of roster) slot.isBot = true;
  if (hostSlot >= 0) roster[hostSlot].isBot = false;
  for (const human of humans) {
    // Без команд в «каждый за себя» каждый сам по себе; в командах свои у экрана — где выбрали.
    const index = pick(human.team || 0);
    if (index < 0) {
      unseated.push(human); // мест в составе нет (например, «4 флага») — хост скажет другу
      continue;
    }
    roster[index].isBot = false;
    roster[index].human = human;
  }
  return unseated;
}

// Танк — свой у этого экрана или друга по сети: управление, номер геймпада.
export function markHuman(actor, human) {
  actor.human = true;
  if (human.local) {
    actor.local = human.local;
    actor.padIndex = human.pad === undefined ? null : human.pad;
  } else {
    actor.remote = human.id;
    if (human.sub) actor.remoteSub = human.sub;
  }
}

// Сетевой командный бой: в каждой команде — её игроки и боты, которых поставил хост.
function netTeamRoster(settings) {
  const counts = settings.teamBots.slice();
  if (settings.netTeam !== undefined && counts[settings.netTeam] !== undefined) counts[settings.netTeam] += 1;
  for (const human of [...(settings.locals || []), ...(settings.netHumans || [])]) if (counts[human.team] !== undefined) counts[human.team] += 1;
  const roster = [];
  counts.forEach((count, team) => {
    for (let index = 0; index < count; index += 1) roster.push({ team, isBot: true });
  });
  return roster;
}

// Корпус бота: у «Ветеранов» чаще лёгкие, у «Новичков» — потяжелее (js/config.js, DIFFICULTY)
function botHull(difficulty) {
  const weights = (DIFFICULTY[difficulty] || DIFFICULTY.normal).hulls;
  let roll = Math.random() * HULL_IDS.reduce((sum, id) => sum + weights[id], 0);
  return HULL_IDS.find((id) => (roll -= weights[id]) < 0) || "medium";
}

export function startMatch(settings) {
  resetGameState();
  game.demo = Boolean(settings.demo);
  // Условия победы (очки и время) — из меню; у гостя — те, что прислал хост.
  const modeDef = modeWithGoals(MODES[settings.mode] || MODES.ffa, settings.goals);
  game.settings = settings;
  game.modeDef = modeDef;
  // Карта, время года и суток — из меню (js/arenas.js); «своя для режима» — прежняя карта режима
  game.map = settings.mapDef || versusMap(modeDef, settings);
  // «Песочница» (карта «auto» свободного боя): поле маленькое, мини-карта не нужна (render.js)
  game.sandbox = !settings.mapDef && !ARENA_IDS.includes(settings.map);
  resetTeleports(game.map);
  if (settings.locals === undefined) settings.locals = couchHumans();
  if (settings.locals.length && settings.netTeam === undefined) settings.netTeam = 0;
  const roster = settings.teamBots && modeDef.teamBased ? netTeamRoster(settings) : modeDef.roster(settings.lineup);
  // «Каждый за себя»: свои у экрана — сверх выбранных ботов (в командах «N на N» они занимают места ботов).
  if (!modeDef.teamBased && !settings.netHumans) {
    const cap = modeDef.id === "ffa" ? MAX_TANKS : roster.length;
    for (let index = 0; index < settings.locals.length && roster.length < cap; index += 1) roster.push({ team: roster.length, isBot: true });
  }
  const teamCount = settings.teamBots && modeDef.teamBased
    ? settings.teamBots.length
    : Math.max(...roster.map((slot) => slot.team)) + 1;

  game.teams = Array.from({ length: teamCount }, (_, index) => ({
    index,
    name: modeDef.teamBased ? TEAM_NAMES[index] : "",
    palette: PALETTE[paletteSlot(index)]
  }));
  game.unseated = seatHumans(roster, settings, modeDef) || [];
  if (game.demo) for (const slot of roster) slot.isBot = true; // заставка меню: воюют одни боты
  const teamCountNow = Math.max(teamCount, ...roster.map((slot) => slot.team + 1));
  while (game.teams.length < teamCountNow) {
    const index = game.teams.length;
    game.teams.push({ index, name: modeDef.teamBased ? TEAM_NAMES[index] : "", palette: PALETTE[paletteSlot(index)] });
  }
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  let botIndex = 0;
  const teamBotCounts = new Map();
  game.actors = roster.map((slot, index) => {
    const isPlayer = !slot.isBot && !slot.human;
    const human = slot.human;
    const actor = createActor({
      id: isPlayer ? "player" : human ? (human.local ? "local-" + human.local : "net-" + human.id + (human.sub ? "-" + human.sub : "")) : "bot-" + index,
      name: isPlayer ? settings.name : human ? human.name : names[botIndex % names.length],
      isBot: slot.isBot,
      team: slot.team,
      paletteIndex: paletteSlot(slot.team),
      hullId: isPlayer ? settings.hull : human ? human.hull || "medium" : botHull(settings.difficulty),
      weaponId: isPlayer ? settings.weapon : human ? human.weapon || "smoke" : randomOf(WEAPON_IDS),
      moduleId: isPlayer ? settings.module : human ? human.module : randomOf(MODULE_IDS),
      difficulty: settings.difficulty,
      botIndex: slot.isBot ? nextTeamBotIndex(teamBotCounts, slot.team) : 0
    });
    if (slot.isBot) botIndex += 1;
    if (isPlayer) actor.human = true;
    if (human) markHuman(actor, human);
    return actor;
  });
  for (const team of game.teams) {
    // Без команд команда — это танк, и зовётся по нему; в «Флагах на четверых» по 2–3 танка — по цвету
    if (modeDef.teamBased) continue;
    const members = game.actors.filter((actor) => actor.team === team.index);
    team.name = members.length > 1 ? TEAM_NAMES[team.index] : members[0].name;
  }
  game.player = game.actors.find((actor) => !actor.isBot && !actor.remote && !actor.local) || null;
  game.locals = game.actors.filter((actor) => actor.local);
  game.scores = game.teams.map(() => 0);

  const map = game.map;
  const usedBases = modeDef.teamBased || modeDef.id === "flags4" ? map.bases.slice(0, game.teams.length) : map.bases;
  game.obstacles = [
    ...map.walls.map((wall) => ({ ...wall })),
    ...usedBases.flatMap((base) => base.walls.map((wall) => ({ ...wall }))),
    ...map.covers.map((cover, index) => ({ ...cover, id: "cover-" + index, health: COVER_MAX_HEALTH, destructible: true }))
  ];
  markBreakables(game.obstacles, map); // дома, деревья и ящики ломаются (js/breakables.js)
  game.obstacleVersion += 1;
  game.usedBases = usedBases;

  for (const actor of game.actors) placeActor(actor);
  modeDef.setup();
  createPickups();
  game.guardian = createGuardian();
  game.timeLeft = modeDef.timeLimit;
  game.phase = "running";
  renderScoreboard();
  setStatus("");
  announce(TEXT.match["startMatch.1"](modeDef.label, map.label, modeDef.scoreLimit, goalWord(modeDef.id, modeDef.scoreLimit)));
  updateHud();
}

let lastTickSecond = -1;

// Приказ или смена адресата из пульта игрока (одноразовые поля пульта сразу гасим)
export function handleOrders(actor, controls) {
  if (controls.orderPick) cycleRecipient(actor);
  if (controls.order === STRIKE_ORDER && controls.orderPoint) callStrike(actor, controls.orderPoint); // артудар (js/support.js)
  else if (controls.order && controls.orderPoint) issueOrder(actor, controls.order, controls.orderPoint);
  controls.order = null;
  controls.orderPick = false;
}

export function updateMatch(dt, playerControls) {
  if (game.phase !== "running" && !game.demo) return;
  // Пауза мира (финал «Завода»): ничего не движется, идёт только время самой паузы
  if (game.worldHold > 0) {
    game.worldHold = Math.max(0, game.worldHold - dt);
    return;
  }
  // Замедление (финал «Завода»): весь мир идёт медленнее
  if (game.timeScale > 0 && game.timeScale !== 1) dt *= game.timeScale;
  game.elapsed += dt;
  if (Number.isFinite(game.timeLeft)) {
    game.timeLeft = Math.max(0, game.timeLeft - dt);
    const second = Math.ceil(game.timeLeft);
    if (second <= 10 && second !== lastTickSecond && second > 0 && !game.demo) playSound("tick");
    lastTickSecond = second;
  }
  if (game.announceTimer > 0) {
    game.announceTimer -= dt;
    if (game.announceTimer <= 0) setStatus(DEFAULT_STATUS);
  }

  const { actors, modeDef } = game;
  if (game.player) Object.assign(game.player.controls, playerControls);
  for (const actor of game.locals) Object.assign(actor.controls, localControls(actor));
  // Приказы ботам от игроков у этого экрана (гостей — в netplay.js)
  if (game.modeDef.id !== "range" && !game.demo) {
    for (const actor of [game.player, ...game.locals]) if (actor) handleOrders(actor, actor.controls);
  }
  // Переход между сценами миссии: танки игроков стоят и не стреляют (campaign.js)
  if (game.controlsLocked) {
    for (const actor of actors) if (actor.human) Object.assign(actor.controls, LOCKED_CONTROLS);
  }
  // Режим может перехватить кнопки до того, как их прочтут танки (общий модуль «Оглушение» в кампании)
  if (modeDef.filterControls) modeDef.filterControls(actors);
  for (const actor of actors) updateActorTimers(actor, dt);
  // Карта с подземельем (js/layers.js): каждый слой считается сам по себе — со своими стенами, танками и снарядами
  const layers = activeLayers();
  for (const layer of layers) inLayer(layer, () => {
    for (const actor of game.actors) {
      // Дрон под глушилкой: висит и не стреляет
      if (actor.stunTimer > 0) {
        actor.stunTimer = Math.max(0, actor.stunTimer - dt);
        Object.assign(actor.controls, { moveX: 0, moveY: 0, fire: false });
        continue;
      }
      // Обучение в первом бою: враги ещё не замечают игрока (js/tutorial.js)
      if (actor.idling) {
        Object.assign(actor.controls, { moveX: 0, moveY: 0, fire: false });
        continue;
      }
      if (actor.controller) actor.controller(actor, dt);
      else if (actor.isBot) updateBot(actor, dt);
    }
  });
  // Несколько танков на одном экране — запоминаем, где были, чтобы не дать им разъехаться за кадр.
  // Разделённый экран (game.split) — у каждого своя часть экрана, поводок не нужен
  const groups = game.split ? [] : screenGroups().filter((group) => group.length > 1);
  const before = new Map();
  for (const group of groups) for (const actor of group) before.set(actor, { x: actor.x, y: actor.y });
  for (const layer of layers) inLayer(layer, () => {
    for (const actor of game.actors) {
      if (!actor.alive) continue;
      applyControls(actor, dt);
      // Флаги, базы — наверху
      if (layer === SURFACE) modeDef.onActorUpdate(actor);
    }
  });
  if (groups.length) keepTogether(groups, leashSpan(), before);
  updateCaves(dt);
  inLayer(SURFACE, () => {
    updatePortals(dt);
    updateGuardian(dt);
    updateDiamond();
    updateCompanion(dt);
  });
  for (const layer of layers) inLayer(layer, () => {
    updateBullets(dt);
    updateMines(dt);
    updateGadgets(dt);
    updatePickups(dt);
    // Очки, точки, флаги, наёмники — наверху
    if (layer === SURFACE) {
      updateLogJams(); // раскатанные брёвна убирают по времени (L2), поезда едут и закрывают переезд (P1)
      modeDef.update(dt);
    }
  });
  updateEffects(dt);
  if (modeDef.checkVictory) modeDef.checkVictory(dt);
  else checkVictory();
}

function checkVictory() {
  const { scores, modeDef } = game;
  const leader = scores.indexOf(Math.max(...scores));
  if (scores[leader] >= modeDef.scoreLimit) {
    finishMatch(leader);
  } else if (game.timeLeft <= 0) {
    const best = Math.max(...scores);
    const leaders = scores.filter((score) => score === best).length;
    finishMatch(leaders === 1 ? leader : null);
  }
}

export function finishMatch(winnerTeam) {
  if (game.demo) {
    // Заставка меню: без итогов, demo.js начнёт следующий бой
    game.demoOver = true;
    game.winnerTeam = winnerTeam;
    return;
  }
  game.phase = "finished";
  game.winnerTeam = winnerTeam;
  recordEvent(["matchResult", { winnerTeam }]); // гостям сетевой игры
  const won = winnerTeam !== null && game.player && game.player.team === winnerTeam;
  playSound(won ? "victory" : "defeat");
  updateHud();
  showResult();
}

export function stepVisualsOnly(dt) {
  updateEffects(dt);
}
