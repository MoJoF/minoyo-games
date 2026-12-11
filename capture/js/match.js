// --- МАТЧ: сборка участников, игровой цикл, победа ---
import { COVER_MAX_HEALTH, DEFAULT_STATUS, HULLS, HULL_IDS, PALETTE, TEAM_NAMES } from "./config.js";
import { game, resetGameState } from "./state.js";
import { MAPS } from "./maps.js";
import { MODES, goalWord, modeWithGoals } from "./modes.js";
import { WEAPONS, WEAPON_IDS } from "./weapons.js";
import { MODULES, MODULE_IDS, updateMines } from "./modules.js";
import { createBrain, updateBot } from "./ai.js";
import { applyControls, createPickups, placeActor, updateActorTimers, updateBullets, updatePickups } from "./combat.js";
import { createGuardian, updateCompanion, updateDiamond, updateGuardian } from "./pve.js";
import { recordEvent, updateEffects } from "./effects.js";
import { playSound } from "./sound.js";
import { announce, setStatus, showResult, updateHud, renderScoreboard } from "./ui.js";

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
function seatHumans(roster, settings, modeDef) {
  const humans = settings.netHumans || [];
  if (!humans.length && settings.netTeam === undefined) return;
  const taken = new Set();
  const pick = (team) => {
    let index = roster.findIndex((slot, at) => !taken.has(at) && (!modeDef.teamBased || slot.team === team));
    if (index < 0) index = roster.findIndex((slot, at) => !taken.has(at));
    if (index >= 0) taken.add(index);
    return index;
  };
  const hostSlot = pick(settings.netTeam || 0);
  for (const slot of roster) slot.isBot = true;
  if (hostSlot >= 0) roster[hostSlot].isBot = false;
  for (const human of humans) {
    const index = pick(human.team || 0);
    if (index < 0) break;
    roster[index].isBot = false;
    roster[index].human = human;
  }
}

// Сетевой командный бой: в каждой команде — её игроки и боты, которых поставил хост.
function netTeamRoster(settings) {
  const counts = settings.teamBots.slice();
  if (settings.netTeam !== undefined && counts[settings.netTeam] !== undefined) counts[settings.netTeam] += 1;
  for (const human of settings.netHumans || []) if (counts[human.team] !== undefined) counts[human.team] += 1;
  const roster = [];
  counts.forEach((count, team) => {
    for (let index = 0; index < count; index += 1) roster.push({ team, isBot: true });
  });
  return roster;
}

export function startMatch(settings) {
  resetGameState();
  // Условия победы (очки и время) — из меню; у гостя — те, что прислал хост.
  const modeDef = modeWithGoals(MODES[settings.mode] || MODES.ffa, settings.goals);
  game.settings = settings;
  game.modeDef = modeDef;
  game.map = MAPS[modeDef.mapId];
  const roster = settings.teamBots && modeDef.teamBased ? netTeamRoster(settings) : modeDef.roster(settings.lineup);
  const teamCount = settings.teamBots && modeDef.teamBased
    ? settings.teamBots.length
    : Math.max(...roster.map((slot) => slot.team)) + 1;

  game.teams = Array.from({ length: teamCount }, (_, index) => ({
    index,
    name: modeDef.teamBased ? TEAM_NAMES[index] : "",
    palette: PALETTE[index % PALETTE.length]
  }));
  seatHumans(roster, settings, modeDef);
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  let botIndex = 0;
  const teamBotCounts = new Map();
  game.actors = roster.map((slot, index) => {
    const isPlayer = !slot.isBot && !slot.human;
    const human = slot.human;
    const actor = createActor({
      id: isPlayer ? "player" : human ? "net-" + human.id : "bot-" + index,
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
    if (isPlayer || human) actor.human = true;
    if (human) actor.remote = human.id;
    return actor;
  });
  for (const team of game.teams) {
    if (!modeDef.teamBased) team.name = game.actors.find((actor) => actor.team === team.index).name;
  }
  game.player = game.actors.find((actor) => !actor.isBot && !actor.remote);
  game.scores = game.teams.map(() => 0);

  const map = game.map;
  const usedBases = modeDef.teamBased || modeDef.id === "flags4" ? map.bases.slice(0, teamCount) : map.bases;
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
  if (game.phase !== "running") return;
  game.elapsed += dt;
  if (Number.isFinite(game.timeLeft)) {
    game.timeLeft = Math.max(0, game.timeLeft - dt);
    const second = Math.ceil(game.timeLeft);
    if (second <= 10 && second !== lastTickSecond && second > 0) playSound("tick");
    lastTickSecond = second;
  }
  if (game.announceTimer > 0) {
    game.announceTimer -= dt;
    if (game.announceTimer <= 0) setStatus(DEFAULT_STATUS);
  }

  const { actors, modeDef } = game;
  if (game.player) Object.assign(game.player.controls, playerControls);
  for (const actor of actors) updateActorTimers(actor, dt);
  for (const actor of actors) {
    if (actor.controller) actor.controller(actor, dt);
    else if (actor.isBot) updateBot(actor, dt);
  }
  for (const actor of actors) {
    if (!actor.alive) continue;
    applyControls(actor, dt);
    modeDef.onActorUpdate(actor);
  }
  updateGuardian(dt);
  updateDiamond();
  updateCompanion(dt);
  updateBullets(dt);
  updateMines(dt);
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
