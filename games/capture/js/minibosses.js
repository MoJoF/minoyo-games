// --- МИНИ-БОССЫ СВОБОДНОГО БОЯ (кроме наёмников — те в js/skirmish.js) ---
// • Ассасины: стая из пяти сверхлёгких танков в логове (map.den), у каждого своя пушка (PACK_WEAPONS). Пока ничьи — сторожат логово и видны всем.
//   Сбили всех пятерых — через миг стая встаёт в логове в цвете той команды, чей выстрел был последним, и едет
//   в атаку впятером: вожак ведёт, остальные держатся рядом и бьют ту же цель. Своя стая для врага невидима:
//   её видно, только пока ассасин стреляет и ещё PACK.reveal с после (вплотную — тоже). Своим — полупрозрачная.
//   Сбили всю стаю — логово через время снова занимают ничьи ассасины.
// • Осадные орудия (map.sieges): тяжёлые, медленные, с миномётом. Добили ничьё — оно встаёт за вашу команду и
//   ползёт к ближней турели или крепости врага, встаёт на дальнем выстреле и бьёт по постройкам с уроном ×SIEGE.bonus.
// • Хозяин глубин: босс подземелья (js/layers.js) в своём зале (map.under.bossHall). Победили — вся команда
//   починена и под щитом. Возвращается через DEEP.respawn с.
// Решает хост; гость видит их как обычных участников, невидимость — по списку `cl` холодного снимка.

import { game } from "./state.js";
import { pulseRing } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { TEXT } from "./texts.js";
import { NEUTRAL_PALETTE, NEUTRAL_TEAM, enemyTarget, freeSpot, makeUnit, playerTeam, teamName } from "./skirmish.js";

// Пушки стаи — у каждого ассасина своя: снайпер, дробовик, самонаводящиеся, рикошет, спарка
const PACK_WEAPONS = ["railgun", "scatter", "hornet", "bouncer", "tweens"];
const PACK = { size: 5, hull: "ultralight", health: 3, radius: 15, leash: 380, first: 35, respawn: 90, convert: 1.5, reveal: 3, spread: 48 };
const SIEGE = { hull: "heavy", weapon: "mortar", health: 24, radius: 30, speed: 72, leash: 300, first: 50, respawn: 100, convert: 1.5, bonus: 1.6, standoff: 540 };
const DEEP = { hull: "heavy", weapon: "torch", health: 40, radius: 38, speed: 95, first: 40, respawn: 120, shield: 25, shieldHp: 3 };

// Сейчас в бою только ассасины: осадные орудия и Хозяин глубин выключены. true — вернуть
const SIEGES_ON = false;
const DEEP_ON = false;

const alive = (unit) => Boolean(unit && unit.alive);
const ours = (team) => team === playerTeam();

// --- Расстановка ---
export function setupMinibosses(state) {
  const { width, height } = game.map;
  const den = game.map.den || { x: width / 2, y: height * 0.38 };
  const denSpot = freeSpot(den.x, den.y, PACK.radius + 30);
  state.den = { x: denSpot.x, y: denSpot.y, units: [], owner: null, timer: PACK.first, convertAt: null, convertTeam: null, lastTeam: null };
  state.sieges = (SIEGES_ON && game.map.sieges || []).map((spot) => {
    const free = freeSpot(spot.x, spot.y, SIEGE.radius + 6);
    return { x: free.x, y: free.y, unit: null, timer: SIEGE.first, convertAt: null, convertTeam: null };
  });
  state.deep = null;
  const under = game.map.under;
  if (DEEP_ON && under && under.halls.length) {
    const hall = under.bossHall || under.halls.reduce((best, item) => (item.r > best.r ? item : best));
    state.deep = { x: hall.x, y: hall.y, r: hall.r, unit: null, timer: DEEP.first };
  }
}

// --- Каждый кадр (хост) ---
export function updateMinibosses(state, dt) {
  updateDen(state.den, state, dt);
  for (const siege of state.sieges) updateSiege(siege, state, dt);
  if (state.deep && !alive(state.deep.unit)) {
    state.deep.timer -= dt;
    if (state.deep.timer <= 0) spawnDeep(state);
  }
}

function updateDen(den, state, dt) {
  if (den.convertAt !== null) {
    den.convertAt -= dt;
    if (den.convertAt <= 0) {
      den.convertAt = null;
      spawnPack(state, den.convertTeam);
      playSound(ours(den.convertTeam) ? "pointCaptured" : "pointLost", den);
      announce(ours(den.convertTeam) ? TEXT.skirmish.packOurs : TEXT.skirmish.packTheirs(teamName(den.convertTeam)));
    }
    return;
  }
  const living = den.units.filter(alive);
  if (!living.length) {
    den.timer -= dt;
    if (den.timer <= 0) {
      spawnPack(state, NEUTRAL_TEAM);
      announce(TEXT.skirmish.packOpen);
    }
    return;
  }
  // Невидимость стаи команды: прячется через PACK.reveal с после последнего выстрела
  for (const unit of living) {
    unit.cloaked = unit.team !== NEUTRAL_TEAM && game.elapsed - (unit.lastShotAt ?? -99) > PACK.reveal;
  }
}

function spawnPack(state, team) {
  const den = state.den;
  const neutral = team === NEUTRAL_TEAM;
  den.units = [];
  den.owner = neutral ? null : team;
  den.lastTeam = null;
  for (let index = 0; index < PACK.size; index += 1) {
    const angle = index / PACK.size * Math.PI * 2;
    const post = freeSpot(den.x + Math.cos(angle) * PACK.spread, den.y + Math.sin(angle) * PACK.spread, PACK.radius + 4);
    const unit = makeUnit(state, {
      name: TEXT.skirmish.assassin, team, paletteIndex: neutral ? NEUTRAL_PALETTE : team, hull: PACK.hull, weapon: PACK_WEAPONS[index % PACK_WEAPONS.length],
      health: PACK.health, radius: PACK.radius, kind: "tank", role: "assassin", post, camp: den
    });
    unit.packIndex = index;
    unit.invulnerable = neutral ? 0 : 1.2;
    den.units.push(unit);
  }
  pulseRing(den.x, den.y, 140, den.units[0].palette.color);
}

function updateSiege(siege, state, dt) {
  if (siege.convertAt !== null) {
    siege.convertAt -= dt;
    if (siege.convertAt <= 0) {
      siege.convertAt = null;
      spawnSiege(state, siege, siege.convertTeam);
      playSound(ours(siege.convertTeam) ? "pointCaptured" : "pointLost", siege);
      announce(ours(siege.convertTeam) ? TEXT.skirmish.siegeOurs : TEXT.skirmish.siegeTheirs(teamName(siege.convertTeam)));
    }
    return;
  }
  if (alive(siege.unit)) return;
  siege.timer -= dt;
  if (siege.timer > 0) return;
  spawnSiege(state, siege, NEUTRAL_TEAM);
  if (!state.announcedSiege) {
    state.announcedSiege = true;
    announce(TEXT.skirmish.siegeOpen);
  }
}

function spawnSiege(state, siege, team) {
  const neutral = team === NEUTRAL_TEAM;
  const unit = makeUnit(state, {
    name: TEXT.skirmish.siege, team, paletteIndex: neutral ? NEUTRAL_PALETTE : team, hull: SIEGE.hull, weapon: SIEGE.weapon,
    health: SIEGE.health, radius: SIEGE.radius, kind: "tank", role: "siege", post: { x: siege.x, y: siege.y }, camp: siege
  });
  unit.baseSpeed = SIEGE.speed;
  unit.siegeBonus = SIEGE.bonus; // урон по турелям и крепостям (js/combat.js)
  unit.invulnerable = neutral ? 0 : 1.2;
  siege.unit = unit;
  pulseRing(siege.x, siege.y, 120, unit.palette.color);
}

function spawnDeep(state) {
  const deep = state.deep;
  const unit = makeUnit(state, {
    name: TEXT.skirmish.deep, team: NEUTRAL_TEAM, paletteIndex: NEUTRAL_PALETTE, hull: DEEP.hull, weapon: DEEP.weapon,
    health: DEEP.health, radius: DEEP.radius, kind: "tank", role: "deep", post: { x: deep.x, y: deep.y }, camp: deep
  });
  unit.layer = 1;
  unit.baseSpeed = DEEP.speed;
  deep.unit = unit;
  announce(TEXT.skirmish.deepUp);
}

// --- Смерть мини-босса. true — это был он ---
export function minibossKill(killer, victim) {
  const role = victim.skirmish.role;
  const state = game.skirmish;
  const team = killer && killer.team >= 0 ? killer.team : null;
  if (role === "assassin") {
    const den = state.den;
    if (victim.team === NEUTRAL_TEAM) {
      if (team !== null) den.lastTeam = team;
      if (den.units.some((unit) => unit !== victim && alive(unit))) return true;
      // Стая сбита целиком: переходит к тем, чей выстрел был последним
      den.units = [];
      if (den.lastTeam !== null) {
        den.convertTeam = den.lastTeam;
        den.convertAt = PACK.convert;
      } else den.timer = PACK.respawn;
      return true;
    }
    if (den.units.some((unit) => unit !== victim && alive(unit))) return true;
    announce(ours(victim.team) ? TEXT.skirmish.packLost : TEXT.skirmish.packDown);
    den.units = [];
    den.owner = null;
    den.timer = PACK.respawn;
    return true;
  }
  if (role === "siege") {
    const siege = victim.skirmish.camp;
    siege.unit = null;
    if (victim.team === NEUTRAL_TEAM && team !== null) {
      siege.convertTeam = team;
      siege.convertAt = SIEGE.convert;
    } else {
      siege.timer = SIEGE.respawn;
      if (victim.team !== NEUTRAL_TEAM) announce(ours(victim.team) ? TEXT.skirmish.siegeLost : TEXT.skirmish.siegeDown);
    }
    return true;
  }
  if (role === "deep") {
    const deep = victim.skirmish.camp;
    deep.unit = null;
    deep.timer = DEEP.respawn;
    if (team === null) return true;
    // Награда: вся команда починена и под щитом
    for (const actor of game.actors) {
      if (!actor.alive || actor.team !== team || actor.kind !== "tank" || actor.skirmish) continue;
      actor.health = actor.maxHealth;
      actor.shieldTimer = DEEP.shield;
      actor.shieldHp = DEEP.shieldHp;
      pulseRing(actor.x, actor.y, 70, "#7ee0ff");
    }
    playSound(ours(team) ? "score" : "enemyScore", victim);
    announce(ours(team) ? TEXT.skirmish.deepOurs(DEEP.shield) : TEXT.skirmish.deepTheirs(teamName(team)));
    return true;
  }
  return false;
}

// --- Цели мини-боссов (null — не мини-босс) ---
export function minibossGoal(actor) {
  const { role, post, camp } = actor.skirmish;
  const enemy = actor.ai.enemy && actor.ai.enemy.alive ? actor.ai.enemy : null;
  if (role === "assassin") return actor.team === NEUTRAL_TEAM ? guard(actor, enemy, camp, PACK.leash) : packGoal(actor, enemy, camp);
  if (role === "siege") return actor.team === NEUTRAL_TEAM ? guard(actor, enemy, post, SIEGE.leash) : siegeGoal(actor, enemy);
  if (role === "deep") return guard(actor, enemy, post, camp.r + 120);
  return null;
}

// Ничей сторожит своё место: бьёт тех, кто подъехал, и возвращается
function guard(actor, enemy, center, leash) {
  if (enemy && Math.hypot(enemy.x - center.x, enemy.y - center.y) < leash) return { target: enemy, engage: true };
  const post = actor.skirmish.post;
  if (Math.hypot(actor.x - post.x, actor.y - post.y) > 40) return { target: post, rush: true };
  return { target: actor, hold: true };
}

// Стая: вожак (первый живой) идёт в атаку, остальные держатся рядом с ним и бьют ту же цель
function packGoal(actor, enemy, den) {
  const leader = den.units.find(alive);
  if (!leader || leader === actor) {
    if (enemy && Math.hypot(enemy.x - actor.x, enemy.y - actor.y) < 520) return { target: enemy, engage: true };
    return { target: enemyTarget(actor) };
  }
  const leaderGoal = leader.ai && leader.ai.goal;
  if (leaderGoal && leaderGoal.engage && leaderGoal.target && leaderGoal.target.alive) return { target: leaderGoal.target, engage: true };
  if (enemy && Math.hypot(enemy.x - actor.x, enemy.y - actor.y) < 260) return { target: enemy, engage: true };
  const angle = (actor.packIndex || 0) * 1.3 + Math.PI;
  const spot = { x: leader.x + Math.cos(angle) * PACK.spread, y: leader.y + Math.sin(angle) * PACK.spread };
  return { target: spot, rush: Math.hypot(spot.x - actor.x, spot.y - actor.y) > 160 };
}

// Осадное орудие команды: к ближней постройке врага (турель, крепость) — и бьёт её с дальнего выстрела
function siegeGoal(actor, enemy) {
  let best = null;
  let bestDistance = Infinity;
  for (const other of game.actors) {
    if (!other.alive || other.team === actor.team || other.team < 0 || (other.kind !== "turret" && other.kind !== "keep")) continue;
    const distance = Math.hypot(other.x - actor.x, other.y - actor.y);
    if (distance < bestDistance) {
      best = other;
      bestDistance = distance;
    }
  }
  if (best) return bestDistance > SIEGE.standoff ? { target: best } : { target: actor, hold: true };
  if (enemy && Math.hypot(enemy.x - actor.x, enemy.y - actor.y) < 420) return { target: enemy, engage: true };
  return { target: enemyTarget(actor) };
}

// Ничьи мини-боссы — цели для обычных ботов (js/skirmish.js, advantageGoal)
export function minibossTargets(state) {
  return [
    ...(state.den ? state.den.units : []),
    ...(state.sieges || []).map((siege) => siege.unit),
    ...(state.deep ? [state.deep.unit] : [])
  ].filter(alive);
}

// Логово и места орудий на поле и мини-карте (как лагеря наёмников)
export function minibossZones(state) {
  const zones = [];
  const den = state.den;
  if (den) {
    const living = den.units.filter(alive);
    if (living.length && living[0].team === NEUTRAL_TEAM) zones.push({ x: den.x, y: den.y, r: 130, color: "#b28cff", label: TEXT.skirmish.denNeutral });
    else if (living.length) zones.push({ x: den.x, y: den.y, r: 130, color: living[0].palette.color, label: TEXT.skirmish.denOwned(teamName(living[0].team)) });
    else zones.push({ x: den.x, y: den.y, r: 130, color: "rgba(178,140,255,.45)", label: TEXT.skirmish.denWait(den.convertAt !== null ? 0 : Math.max(0, Math.ceil(den.timer))) });
  }
  for (const siege of state.sieges || []) {
    const unit = alive(siege.unit) ? siege.unit : null;
    if (unit && unit.team === NEUTRAL_TEAM) zones.push({ x: siege.x, y: siege.y, r: 110, color: "#ff9b4f", label: TEXT.skirmish.siegeNeutral });
    else if (unit) zones.push({ x: siege.x, y: siege.y, r: 110, color: unit.palette.color, label: TEXT.skirmish.siegeOwned(teamName(unit.team)) });
    else zones.push({ x: siege.x, y: siege.y, r: 110, color: "rgba(255,155,79,.45)", label: TEXT.skirmish.siegeWait(siege.convertAt !== null ? 0 : Math.max(0, Math.ceil(siege.timer))) });
  }
  return zones;
}
