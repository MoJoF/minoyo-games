// --- СВОБОДНЫЙ БОЙ КОМАНДА НА КОМАНДУ: турели, лагеря наёмников, знамя ---
// Режимы «Команды», «Захват флага», «Царь горы» (2 команды) и «Защита крепости» (2–4 команды), не кампания:
// • Турели баз — по две у выезда каждой базы. Бьют врагов рядом; сбитая не возвращается.
// • Лагеря наёмников — нейтральный мини-босс сторожит свой лагерь и бьёт всех, кто подъедет. Чья команда его добьёт —
//   к той он и переходит: через миг встаёт в лагере в её цвете и сам едет на базу врага (в «Царе горы» — на точки),
//   по пути бьёт турели и танки. Сбили его — лагерь через время снова занимает нейтральный наёмник.
// • Знамя — время от времени появляется на своём месте карты; кто первым доедет, тому вся команда получает
//   двойной урон и скорость.
// • Ещё мини-боссы — ассасины, осадные орудия, Хозяин глубин в подземелье (js/minibosses.js).
// Боты этим пользуются (skirmishGoal): «охотники» команды зачищают лагеря, ближний к знамени — едет за ним,
// побитого наёмника добивают все, кто рядом. Решает хост; гость видит всё как обычных участников боя.

import { game } from "./state.js";
import { createActor } from "./match.js";
import { isBlocked } from "./world.js";
import { pickupBurst, pulseRing } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { PICKUPS } from "./config.js";
import { TEXT } from "./texts.js";
import { minibossGoal, minibossKill, minibossTargets, minibossZones, setupMinibosses, updateMinibosses } from "./minibosses.js";

export const NEUTRAL_TEAM = -1;
export const NEUTRAL_PALETTE = 4;

const TURRET = { hull: "heavy", weapon: "smoke", health: 12, radius: 24, ahead: 300, spread: 120 };
const MERC = { hull: "heavy", weapon: "shredder", health: 28, radius: 32, speed: 105, leash: 330, first: 25, respawn: 75, convert: 1.5 };
const RALLY = { first: 45, every: 75, duration: 20, radius: 30 };
// Лагеря наёмников выключены: из мини-боссов в бою только ассасины (js/minibosses.js). true — вернуть
const MERCS_ON = false;
const HUNT_HEALTH = 0.55; // охотник идёт в лагерь, если брони у него не меньше этой доли

// Скирмиш нужен в командных режимах на двоих и в «Защите крепости» (там команд 2–4)
export function skirmishWanted(modeDef, teams) {
  return Boolean(modeDef && modeDef.teamBased && (teams === 2 || modeDef.id === "fortress") && !game.mission && !game.demo);
}

export function setupSkirmish() {
  game.skirmish = null;
  if (!skirmishWanted(game.modeDef, game.teams.length)) return;
  const state = { camps: [], rally: null };
  game.skirmish = state;
  for (const team of game.teams) createTurrets(state, team.index);
  if (MERCS_ON) for (const spot of campSpots()) state.camps.push({ x: spot.x, y: spot.y, merc: null, owner: null, timer: MERC.first, convertAt: null });
  const rally = game.map.rally || game.map.guardian || { x: game.map.width / 2, y: game.map.height / 2 + 200 };
  const spot = freeSpot(rally.x, rally.y, RALLY.radius + 6);
  state.rally = { x: spot.x, y: spot.y, timer: RALLY.first, pickup: null };
  setupMinibosses(state);
  refreshZones(state);
}

// --- Участники: турели, наёмники, мини-боссы, крепости — обычные боты (game.actors), но со своей ролью actor.skirmish ---
let unitCount = 0;
export function makeUnit(state, { name, team, paletteIndex, hull, weapon, health, radius, kind, role, post, camp }) {
  unitCount += 1;
  const actor = createActor({
    id: "sk-" + unitCount, name, isBot: true, team, paletteIndex, hullId: hull, weaponId: weapon, moduleId: null,
    difficulty: game.settings.difficulty, botIndex: 9
  });
  actor.maxHealth = actor.health = actor.renderHealth = health;
  actor.radius = radius;
  actor.scale = radius / 20;
  actor.kind = kind;
  actor.invulnerable = 0;
  actor.skirmish = { role, post, camp };
  actor.x = actor.renderX = post.x;
  actor.y = actor.renderY = post.y;
  game.actors.push(actor);
  return actor;
}

function createTurrets(state, team) {
  const base = game.map.bases[team];
  const home = base.home;
  const cx = game.map.width / 2;
  const cy = game.map.height / 2;
  const length = Math.hypot(cx - home.x, cy - home.y) || 1;
  const dx = (cx - home.x) / length;
  const dy = (cy - home.y) / length;
  for (const side of [-1, 1]) {
    const x = home.x + dx * TURRET.ahead - dy * TURRET.spread * side;
    const y = home.y + dy * TURRET.ahead + dx * TURRET.spread * side;
    const post = freeSpot(x, y, TURRET.radius + 4);
    const turret = makeUnit(state, {
      name: TEXT.skirmish.turret, team, paletteIndex: team, hull: TURRET.hull, weapon: TURRET.weapon, health: TURRET.health,
      radius: TURRET.radius, kind: "turret", role: "turret", post
    });
    turret.immovable = true;
    turret.baseSpeed = 0;
    turret.aimX = dx;
    turret.aimY = dy;
  }
}

// Места лагерей: со своей карты (js/arenas.js) или посередине между базами, сверху и снизу
function campSpots() {
  if (game.map.camps) return game.map.camps.map((spot) => freeSpot(spot.x, spot.y, MERC.radius + 6));
  const { width, height } = game.map;
  return [freeSpot(width / 2, height * 0.2, MERC.radius + 6), freeSpot(width / 2, height * 0.8, MERC.radius + 6)];
}

// Свободное место рядом (по спирали)
export function freeSpot(x, y, radius) {
  for (let step = 0; step < 80; step += 1) {
    const angle = step * 2.4;
    const distance = step * 10;
    const spot = { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance };
    if (spot.x < radius || spot.y < radius || spot.x > game.map.width - radius || spot.y > game.map.height - radius) continue;
    if (!isBlocked(spot.x, spot.y, radius)) return spot;
  }
  return { x, y };
}

function spawnMerc(state, camp, team) {
  const neutral = team === NEUTRAL_TEAM;
  const merc = makeUnit(state, {
    name: TEXT.skirmish.merc, team, paletteIndex: neutral ? NEUTRAL_PALETTE : team, hull: MERC.hull, weapon: MERC.weapon,
    health: MERC.health, radius: MERC.radius, kind: "tank", role: neutral ? "camp" : "push", post: { x: camp.x, y: camp.y }, camp
  });
  merc.baseSpeed = MERC.speed;
  merc.invulnerable = neutral ? 0 : 1.2;
  camp.merc = merc;
  camp.owner = neutral ? null : team;
  pulseRing(camp.x, camp.y, 120, merc.palette.color);
  return merc;
}

// --- Каждый кадр (хост) ---
export function updateSkirmish(dt) {
  const state = game.skirmish;
  if (!state) return;
  for (const camp of state.camps) {
    if (camp.convertAt !== null) {
      camp.convertAt -= dt;
      if (camp.convertAt <= 0) {
        const team = camp.convertTeam;
        camp.convertAt = null;
        spawnMerc(state, camp, team);
        playSound(team === playerTeam() ? "pointCaptured" : "pointLost", camp);
        announce(team === playerTeam() ? TEXT.skirmish.mercOurs : TEXT.skirmish.mercTheirs(teamName(team)));
      }
      continue;
    }
    if (camp.merc && camp.merc.alive) continue;
    camp.timer -= dt;
    if (camp.timer <= 0) {
      spawnMerc(state, camp, NEUTRAL_TEAM);
      if (!state.announcedCamps) {
        state.announcedCamps = true;
        announce(TEXT.skirmish.campsOpen);
      }
    }
  }
  updateRally(state, dt);
  updateMinibosses(state, dt);
  // Убитые турели и наёмники больше не нужны
  if (game.actors.some((actor) => actor.skirmish && !actor.alive)) {
    game.actors = game.actors.filter((actor) => !actor.skirmish || actor.alive);
  }
  refreshZones(state);
}

function updateRally(state, dt) {
  const rally = state.rally;
  if (!rally) return;
  if (!rally.pickup) {
    rally.timer -= dt;
    if (rally.timer > 0) return;
    rally.pickup = { x: rally.x, y: rally.y, type: "rally", active: true, timer: 0, radius: RALLY.radius, skirmish: true };
    game.pickups.push(rally.pickup);
    pulseRing(rally.x, rally.y, 140, PICKUPS.rally.color);
    playSound("pointCaptured", rally);
    announce(TEXT.skirmish.rallyUp);
    return;
  }
  for (const actor of game.actors) {
    if (!actor.alive || actor.kind !== "tank" || actor.skirmish || actor.layer || actor.team < 0) continue;
    if (Math.hypot(actor.x - rally.x, actor.y - rally.y) > actor.radius + RALLY.radius) continue;
    for (const ally of game.actors) {
      if (!ally.alive || ally.team !== actor.team || !ally.buffs) continue;
      ally.buffs.damage = RALLY.duration;
      ally.buffs.speed = RALLY.duration;
    }
    game.pickups = game.pickups.filter((pickup) => pickup !== rally.pickup);
    rally.pickup = null;
    rally.timer = RALLY.every;
    pickupBurst(rally.x, rally.y, PICKUPS.rally.color);
    pulseRing(rally.x, rally.y, 220, actor.palette.color);
    playSound(actor.team === playerTeam() ? "score" : "enemyScore", rally);
    announce(actor.team === playerTeam() ? TEXT.skirmish.rallyOurs(actor.name, RALLY.duration) : TEXT.skirmish.rallyTheirs(teamName(actor.team), RALLY.duration));
    return;
  }
}

// Лагеря на поле и мини-карте — зоны (их видит и гость): кто держит и когда вернётся наёмник
let zoneKey = "";
function refreshZones(state) {
  const zones = state.camps.map((camp) => {
    const merc = camp.merc && camp.merc.alive ? camp.merc : null;
    if (merc && merc.team === NEUTRAL_TEAM) return { x: camp.x, y: camp.y, r: 150, color: "#b28cff", label: TEXT.skirmish.campNeutral };
    if (merc) return { x: camp.x, y: camp.y, r: 150, color: merc.palette.color, label: TEXT.skirmish.campOwned(teamName(merc.team)) };
    const wait = camp.convertAt !== null ? 0 : Math.max(0, Math.ceil(camp.timer));
    return { x: camp.x, y: camp.y, r: 150, color: "rgba(178,140,255,.45)", label: TEXT.skirmish.campWait(wait) };
  });
  zones.push(...minibossZones(state));
  const key = zones.map((zone) => zone.label + zone.color).join("|");
  if (key === zoneKey && game.zones.length === zones.length) return;
  zoneKey = key;
  game.zones = zones;
}

export const playerTeam = () => (game.player ? game.player.team : 0);
export const teamName = (team) => (game.teams[team] ? game.teams[team].name : "");

// --- Смерть турели или наёмника: очков за них нет. Возвращает true, если это был участник скирмиша ---
export function skirmishKill(killer, victim) {
  const state = game.skirmish;
  if (!state || !victim.skirmish) return false;
  const role = victim.skirmish.role;
  if (minibossKill(killer, victim)) return true;
  if (role === "turret") {
    announce(victim.team === playerTeam() ? TEXT.skirmish.turretLost : TEXT.skirmish.turretDown);
    return true;
  }
  const camp = victim.skirmish.camp;
  camp.merc = null;
  if (role === "camp" && killer && killer.team >= 0) {
    // Добили нейтрального — он переходит к ним
    camp.convertTeam = killer.team;
    camp.convertAt = MERC.convert;
  } else {
    camp.owner = null;
    camp.timer = MERC.respawn;
    if (role === "push") announce(victim.team === playerTeam() ? TEXT.skirmish.mercLost : TEXT.skirmish.mercDown);
  }
  return true;
}

// Танки команд считают очки за танки; турели и наёмники — нет
export function countsForScore(killer, victim) {
  return Boolean(killer && killer.team >= 0 && !victim.skirmish);
}

// --- Цели ботов ---
export function skirmishGoal(base) {
  return (actor) => {
    if (actor.skirmish) return unitGoal(actor);
    return (game.skirmish && advantageGoal(actor)) || base(actor);
  };
}

function unitGoal(actor) {
  const { role, post } = actor.skirmish;
  const enemy = actor.ai.enemy && actor.ai.enemy.alive ? actor.ai.enemy : null;
  if (role === "turret" || role === "keep") return { target: actor, hold: true };
  const special = minibossGoal(actor);
  if (special) return special;
  if (role === "camp") {
    // Сторожит лагерь: бьёт тех, кто въехал в его круг, и возвращается
    if (enemy && Math.hypot(enemy.x - post.x, enemy.y - post.y) < MERC.leash) return { target: enemy, engage: true };
    if (Math.hypot(actor.x - post.x, actor.y - post.y) > 50) return { target: post, rush: true };
    return { target: actor, hold: true };
  }
  // Перешёл к команде: на базу врага (в «Царе горы» — на чужие точки), по пути бьёт всех
  if (enemy && Math.hypot(enemy.x - actor.x, enemy.y - actor.y) < 520) return { target: enemy, engage: true };
  if (game.points.length) {
    const point = game.points
      .filter((candidate) => candidate.owner !== actor.team || candidate.contested)
      .sort((a, b) => Math.hypot(a.x - actor.x, a.y - actor.y) - Math.hypot(b.x - actor.x, b.y - actor.y))[0];
    if (point) return { target: { x: point.x, y: point.y }, hold: true, point };
  }
  return { target: enemyTarget(actor) };
}

// Куда идти в атаку: к ближней живой крепости врага («Защита крепости», js/fortress.js), иначе — к ближней чужой базе
export function enemyTarget(actor) {
  const near = (list) => list.sort((a, b) => Math.hypot(a.x - actor.x, a.y - actor.y) - Math.hypot(b.x - actor.x, b.y - actor.y))[0];
  const keeps = game.fortress ? game.fortress.keeps.filter((keep) => keep.alive && keep.team !== actor.team) : [];
  if (keeps.length) return near(keeps);
  const homes = game.teams
    .filter((team) => team.index !== actor.team && !(game.fortress && game.fortress.out.has(team.index)))
    .map((team) => game.map.bases[team.index].home);
  return near(homes) || { x: game.map.width / 2, y: game.map.height / 2 };
}

// Обычный бот: знамя, лагерь, добить побитого наёмника. null — делаем то, что велит режим
function advantageGoal(actor) {
  if (actor.carrying || actor.team < 0) return null;
  const state = game.skirmish;
  const ai = actor.ai;
  // Знамя: едет ближний из своей команды (если оно не на другом краю карты)
  const rally = state.rally;
  if (rally && rally.pickup) {
    const mine = Math.hypot(rally.x - actor.x, rally.y - actor.y);
    const closer = game.actors.some((other) => other !== actor && other.alive && other.isBot && !other.skirmish && other.team === actor.team &&
      Math.hypot(rally.x - other.x, rally.y - other.y) < mine);
    if (!closer && mine < 1600) return { target: { x: rally.x, y: rally.y }, rush: true };
  }
  if (ai && ai.role === "defend") return null;
  const healthy = actor.health >= actor.maxHealth * HUNT_HEALTH;
  // Все нейтральные мини-боссы: наёмники лагерей, ассасины, осадные орудия, Хозяин глубин
  const neutrals = [...state.camps.map((camp) => camp.merc), ...minibossTargets(state)];
  for (const merc of neutrals) {
    if (!merc || !merc.alive || merc.team !== NEUTRAL_TEAM) continue;
    const distance = Math.hypot(merc.x - actor.x, merc.y - actor.y);
    // Наёмник побит — добить, пока не перехватили
    if (merc.health < merc.maxHealth * 0.5 && distance < 1100) return { target: merc, engage: true };
    // Свои уже бьют наёмника — помочь
    const allyThere = game.actors.some((other) => other !== actor && other.alive && other.team === actor.team && !other.skirmish &&
      (other.layer || 0) === (merc.layer || 0) && Math.hypot(other.x - merc.x, other.y - merc.y) < MERC.leash + 80);
    if (allyThere && healthy && distance < 1000) return { target: merc, engage: true };
    // Охотник команды — сам идёт зачищать лагерь
    if (isHunter(actor) && healthy && distance < 1800) return { target: merc, engage: true };
  }
  return null;
}

// Охотники: в каждой команде бот с номером 2 (и 3, если ботов много)
function isHunter(actor) {
  const index = actor.botIndex || 0;
  return actor.isBot && (index === 2 || index === 3);
}
