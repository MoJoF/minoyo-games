// --- МАТЧ: сборка участников, игровой цикл, победа ---
import { COVER_MAX_HEALTH, DEFAULT_STATUS, HULLS, HULL_IDS, PALETTE, TEAM_NAMES } from "./config.js";
import { game, resetGameState } from "./state.js";
import { MAPS } from "./maps.js";
import { MODES, goalWord, modeWithGoals } from "./modes.js";
import { WEAPONS, WEAPON_IDS } from "./weapons.js";
import { MODULES, MODULE_IDS, updateGadgets, updateMines } from "./modules.js";
import { createBrain, updateBot } from "./ai.js";
import { applyControls, createPickups, placeActor, updateActorTimers, updateBullets, updatePickups } from "./combat.js";
import { createGuardian, updateCompanion, updateDiamond, updateGuardian } from "./pve.js";
import { recordEvent, updateEffects } from "./effects.js";
import { playSound } from "./sound.js";
import { announce, setStatus, showResult, updateHud, renderScoreboard } from "./ui.js";
import { couchHumans, keepTogether, localControls, screenGroups } from "./couch.js";
import { leashSpan } from "./render.js";

export const BOT_NAMES = ["Гром", "Искра", "Бульдог", "Комета", "Ёжик", "Шторм", "Пиксель", "Тайфун", "Барсик", "Ракета", "Сова", "Кнопка"];

const randomOf = (list) => list[Math.floor(Math.random() * list.length)];

export function createActor({ id, name, isBot, team, paletteIndex, hullId, weaponId, moduleId = null, difficulty, botIndex }) {
  const hull = HULLS[hullId] || HULLS.medium;
  const weapon = WEAPONS[weaponId] || WEAPONS.smoke;
  return {
    id, name, isBot, team,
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

// Номер бота внутри команды (игрок считается первым): по нему боты делят роли и точки.
function nextTeamBotIndex(counts, team) {
  const value = counts.has(team) ? counts.get(team) : team === 0 ? 1 : 0;
  counts.set(team, value + 1);
  return value;
}

// Сетевая игра: хост и друзья садятся на места своих команд вместо ботов.
// settings.netTeam — команда хоста, settings.netHumans — друзья ({ id, name, team, hull, weapon }).
// settings.locals — игроки у этого экрана ({ local, name, pad, team, hull, weapon, module }).
const MAX_TANKS = 8;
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

export function startMatch(settings) {
  resetGameState();
  game.demo = Boolean(settings.demo);
  // Условия победы (очки и время) — из меню; у гостя — те, что прислал хост.
  const modeDef = modeWithGoals(MODES[settings.mode] || MODES.ffa, settings.goals);
  game.settings = settings;
  game.modeDef = modeDef;
  game.map = MAPS[modeDef.mapId];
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
    palette: PALETTE[index % PALETTE.length]
  }));
  game.unseated = seatHumans(roster, settings, modeDef) || [];
  if (game.demo) for (const slot of roster) slot.isBot = true; // заставка меню: воюют одни боты
  const teamCountNow = Math.max(teamCount, ...roster.map((slot) => slot.team + 1));
  while (game.teams.length < teamCountNow) {
    const index = game.teams.length;
    game.teams.push({ index, name: modeDef.teamBased ? TEAM_NAMES[index] : "", palette: PALETTE[index % PALETTE.length] });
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
      paletteIndex: slot.team,
      hullId: isPlayer ? settings.hull : human ? human.hull || "medium" : randomOf(HULL_IDS),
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
    if (!modeDef.teamBased) team.name = game.actors.find((actor) => actor.team === team.index).name;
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
  announce(modeDef.label + " · " + map.label + " · до " + modeDef.scoreLimit + " " + goalWord(modeDef.id, modeDef.scoreLimit));
  updateHud();
}

let lastTickSecond = -1;

export function updateMatch(dt, playerControls) {
  if (game.phase !== "running" && !game.demo) return;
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
  for (const actor of actors) updateActorTimers(actor, dt);
  for (const actor of actors) {
    // Дрон под глушилкой: висит и не стреляет
    if (actor.stunTimer > 0) {
      actor.stunTimer = Math.max(0, actor.stunTimer - dt);
      Object.assign(actor.controls, { moveX: 0, moveY: 0, fire: false });
      continue;
    }
    if (actor.controller) actor.controller(actor, dt);
    else if (actor.isBot) updateBot(actor, dt);
  }
  // Несколько танков на одном экране — запоминаем, где были, чтобы не дать им разъехаться за кадр.
  const groups = screenGroups().filter((group) => group.length > 1);
  const before = new Map();
  for (const group of groups) for (const actor of group) before.set(actor, { x: actor.x, y: actor.y });
  for (const actor of actors) {
    if (!actor.alive) continue;
    applyControls(actor, dt);
    modeDef.onActorUpdate(actor);
  }
  if (groups.length) keepTogether(groups, leashSpan(), before);
  updateGuardian(dt);
  updateDiamond();
  updateCompanion(dt);
  updateBullets(dt);
  updateMines(dt);
  updateGadgets(dt);
  updatePickups(dt);
  modeDef.update(dt);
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

function finishMatch(winnerTeam) {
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
