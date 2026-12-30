// --- БОТЫ ---
// Бот, как и игрок, управляет танком через «пульт» (controls). Куда ехать — подсказывает режим
// (botGoal), а стрельбу, уклонение и поиск ремкомплекта бот решает сам.
import { DIFFICULTY } from "./config.js";
import { game } from "./state.js";
import { weaponOf } from "./weapons.js";
import { hasLineOfFire, isBlocked, pathWaypoint } from "./world.js";
import { botModule, hiddenBySmoke, hittableGadgets, incomingBullet } from "./modules.js";
import { avoidPresses } from "./factory.js";
import { menderPatients } from "./combat.js";
import { inSideView, sideSteer } from "./side.js";
import { orderGoal } from "./orders.js";
import { delveGoal, travelShortcut } from "./caves.js";
import { stormHere } from "./terrain.js";

// На какой дистанции бот держится от цели. Миномёту нужна дистанция больше мёртвой зоны (140).
const PREFERRED_RANGE = {
  smoke: 300, tweens: 200, railgun: 480,
  scatter: 140, mortar: 380, torch: 110, bouncer: 300, hornet: 400, tesla: 220, shredder: 320
};
const GUARDIAN_FLEE_DISTANCE = 125;
const FINISH_BONUS = 160;      // почти подбитый враг для «Ветерана» будто на столько ближе
const DODGE_LOOK = 340;        // с какого расстояния видно, что снаряд летит в нас
const DODGE_TIME = 0.28;       // сколько длится отскок
const DODGE_REST = 0.9;        // и пауза после него: от частого огня не уйти

export function createBrain(difficultyId, index) {
  const { label, bossRest, hulls, ...skill } = DIFFICULTY[difficultyId] || DIFFICULTY.normal;
  return {
    ...skill, // меткость, реакция, обзор… — js/config.js, DIFFICULTY
    // В команде базу сторожит один бот (номер 1), остальные — в атаке. Номера ботов в команде игрока
    // начинаются с 1, у соперников — с 0; раньше сторожил каждый второй, и у игрока в атаку шёл один из трёх.
    role: index === 1 ? "defend" : "attack",
    guardOffset: (index % 3 - 1) * 70,
    pointPreference: index,
    thinkTimer: Math.random() * 0.3,
    enemy: null,
    goal: null,
    aimJitter: 0,
    strafeDirection: Math.random() < 0.5 ? -1 : 1,
    strafeTimer: 0,
    stuckTimer: 0,
    nudge: null,
    patrol: null,
    noticed: null,    // на кого сейчас смотрит и сколько ещё целится до первого выстрела
    noticeTimer: 0,
    dodgeTimer: 0,    // уклонение: когда посмотреть на снаряды снова, от какого уже решил, уходить ли, и куда уходит
    dodgeBullet: null,
    dodgeMove: null
  };
}

// Во сколько раз дальше обычного бот замечает врага
export const sightOf = (actor) => (actor.ai ? actor.ai.sight : 1);

// Босс отдыхает между атаками дольше у «Новичков» и меньше у «Ветеранов»: таймер отдыха идёт с этой скоростью
export const bossPace = () => 1 / (DIFFICULTY[game.settings.difficulty] || DIFFICULTY.normal).bossRest;

// overWalls — миномёт: цель не обязательно видеть, мина летит над стенами.
// В песчаную бурю (game.storm) видно только ближних.
export const STORM_SIGHT = 380;
export const NIGHT_SIGHT = 600;
export const BLIND_SIGHT = 150; // турель в метели с blind (V2, «Перевал»)

function pickEnemy(actor, range, overWalls = false) {
  const sight = sightOf(actor);
  range *= sight;
  // В буре и в темноте «Ветераны» видят не дальше обычного: иначе стреляли бы оттуда, где их самих не видно
  const dim = Math.min(1, sight);
  let best = null;
  let bestScore = Infinity;
  // У воды оазиса (O2) пыль прибита — там буря не мешает видеть (stormHere)
  const storm = stormHere(actor.x, actor.y);
  if (storm > 0.4) range = Math.min(range, (STORM_SIGHT + (1 - storm) * 400) * dim);
  // Метель с метеостанции (V2): турели врага ослепли — видят только вплотную
  if (game.storm > 0.4 && actor.kind === "turret" && game.mission && game.mission.stormBlind) range = Math.min(range, BLIND_SIGHT);
  // Ночью (мир «Рождество», «Зимовье») враги не видят дальше света фар
  // На рассвете (game.dawn) видно всё дальше
  // Свободный бой ночью (js/arenas.js) — не видят дальше фар все боты
  // Под землёй (js/layers.js) темно всегда
  if (game.activeLayer === 1) range = Math.min(range, NIGHT_SIGHT * dim);
  if (game.map && game.map.theme.night && (actor.team === 1 || !game.mission)) range = Math.min(range, (NIGHT_SIGHT + (game.dawn || 0) * 1400) * dim);
  // Турели и приманки врага — тоже цели; приманка нарочно заметнее настоящего танка
  for (const other of [...game.actors, ...hittableGadgets(actor.team)]) {
    // Танки, которые только смотрят (зал «Горна», watch), — не цель
    if (!other.alive || other.team === actor.team || other.watching || other.frozen > 0) continue;
    const distance = Math.hypot(other.x - actor.x, other.y - actor.y);
    if (distance > range || hiddenBySmoke(other, actor)) continue;
    if (overWalls ? distance > range * 0.7 && !hasLineOfFire(actor, other) : !hasLineOfFire(actor, other)) continue;
    // Носителя флага и тех, кто стреляет в нас, бьём в первую очередь.
    const score = distance - (other.carrying ? 250 : 0) - (actor.lastAttacker === other ? 120 : 0) + (other.invulnerable > 0 ? 300 : 0) +
      (other.domed ? 600 : 0) - (other.type === "decoy" ? 180 : 0) + (other.type === "turret" ? 60 : 0) -
      (actor.ai.finish && other.maxHealth ? (1 - other.health / other.maxHealth) * FINISH_BONUS : 0) -
      (actor.siegeBonus && (other.kind === "turret" || other.kind === "keep") ? 400 : 0); // осадное орудие — по постройкам
    if (score < bestScore) {
      best = other;
      bestScore = score;
    }
  }
  return best;
}

function nearestRepair(actor, maxDistance) {
  let best = null;
  let bestDistance = maxDistance;
  for (const pickup of game.pickups) {
    if (!pickup.active || pickup.type !== "repair") continue;
    const distance = Math.hypot(pickup.x - actor.x, pickup.y - actor.y);
    if (distance < bestDistance) {
      best = pickup;
      bestDistance = distance;
    }
  }
  return best;
}

// Следующая точка патруля вокруг center; null — стоим на месте (пауза между переездами).
function patrolSpot(actor, center, radius, dt) {
  const ai = actor.ai;
  let patrol = ai.patrol;
  if (!patrol || Math.hypot(patrol.centerX - center.x, patrol.centerY - center.y) > 40) {
    // Новый пост: сначала доехать до него самого.
    patrol = ai.patrol = { centerX: center.x, centerY: center.y, x: center.x, y: center.y, wait: 0, travel: 0 };
  }
  if (patrol.wait > 0) {
    patrol.wait -= dt;
    if (patrol.wait > 0) return null;
    pickPatrolSpot(actor, patrol, radius);
  }
  patrol.travel += dt;
  if (Math.hypot(patrol.x - actor.x, patrol.y - actor.y) < 28 || patrol.travel > 7) {
    patrol.wait = 1.5 + Math.random() * 1.5;
    return null;
  }
  return patrol;
}

function pickPatrolSpot(actor, patrol, radius) {
  patrol.travel = 0;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const angle = Math.random() * Math.PI * 2;
    const distance = radius * (0.4 + Math.random() * 0.6);
    const x = patrol.centerX + Math.cos(angle) * distance;
    const y = patrol.centerY + Math.sin(angle) * distance;
    // Не дальше, чем просто проехать: точка не в стене и не почти на месте танка.
    if (!isBlocked(x, y, actor.radius + 8) && Math.hypot(x - actor.x, y - actor.y) > radius * 0.3) {
      patrol.x = x;
      patrol.y = y;
      return;
    }
  }
  patrol.x = patrol.centerX;
  patrol.y = patrol.centerY;
}

// Стрелять ли сейчас: у каждой пушки своё правило.
function wantsToFire(actor, weapon, target, distance) {
  if (weapon.lob) return distance > weapon.minRange && distance < (weapon.botRange || weapon.range) * 0.95;
  if (actor.chargeTimer > 0) return true;
  // Пулемёт: не доводим до перегрева — с 90% нагрева ждём, пока остынет до 35%
  if (weapon.heat) {
    if ((actor.heat || 0) >= 0.9) actor.ai.cooling = true;
    else if ((actor.heat || 0) <= 0.35) actor.ai.cooling = false;
    if (actor.ai.cooling) return false;
  }
  // Пулемёт: раскрученные стволы не бросаем, пока цель рядом и видна, — иначе заново ждать раскрутки
  if (weapon.spin && actor.spin > 0.5 && distance < weapon.range * 1.1) return hasLineOfFire(actor, target);
  const instant = weapon.chain || weapon.heals;
  const reach = weapon.flame ? 0.9 : weapon.pellets ? 0.8 : instant ? 1 : 0.95;
  return distance < weapon.range * reach + (instant ? target.radius || 0 : 0) && hasLineOfFire(actor, target);
}

function mostHurtAlly(actor, range, needSight = true) {
  let best = null;
  let bestRatio = 0.9;
  for (const other of menderPatients(actor)) {
    const ratio = other.health / other.maxHealth;
    if (ratio >= bestRatio || Math.hypot(other.x - actor.x, other.y - actor.y) > range + (other.radius || 20)) continue;
    if (needSight && !hasLineOfFire(actor, other)) continue;
    best = other;
    bestRatio = ratio;
  }
  return best;
}

const SIDE_BOT_MODULES = new Set(["shield", "repair", "smoke", "decoy", "turret", "emp", "mine", "overdrive"]);

export function updateBot(actor, dt) {
  steerBot(actor, dt);
  // Вид сбоку: свой разбор, куда ехать и когда прыгать (js/side.js); модули — только те, что не сбивают с полки
  if (inSideView(actor)) {
    sideSteer(actor, dt);
    if (actor.alive && SIDE_BOT_MODULES.has(actor.moduleId)) useModule(actor, actor.ai.shootTarget, weaponOf(actor));
    return;
  }
  if (actor.alive) useModule(actor, actor.ai.shootTarget, weaponOf(actor));
}

function steerBot(actor, dt) {
  const ai = actor.ai;
  const controls = actor.controls;
  controls.fire = false;
  controls.reload = false;
  controls.moveX = 0;
  controls.moveY = 0;
  if (!actor.alive) {
    ai.enemy = null;
    ai.goal = null;
    return;
  }
  const weapon = weaponOf(actor);

  ai.thinkTimer -= dt;
  if (ai.thinkTimer <= 0 || !ai.goal || (ai.goal.target && ai.goal.target.alive === false)) {
    ai.thinkTimer = ai.reaction * (0.7 + Math.random() * 0.6);
    ai.enemy = pickEnemy(actor, (weapon.botRange || weapon.range) + 120, Boolean(weapon.lob));
    ai.aimJitter = (Math.random() * 2 - 1) * ai.aimError;
    // Приказ игрока (js/orders.js) важнее того, что подсказывает режим
    ai.goal = orderGoal(actor) || game.modeDef.botGoal(actor);
    // Цель в другом слое (подземелье, js/layers.js) — едем к ближнему входу; далеко — может, короче под землёй или порталом
    ai.goal = travelShortcut(actor, delveGoal(actor, ai.goal, ai.enemy));
    // С ремонтным лучом: побитый свой рядом важнее — едем к нему (если враг не вплотную и ничего не несём)
    if (weapon.heals && !actor.carrying && !(ai.goal && ai.goal.rush)) {
      const patient = mostHurtAlly(actor, 900, false);
      const enemyNear = ai.enemy && ai.enemy.alive && Math.hypot(ai.enemy.x - actor.x, ai.enemy.y - actor.y) < 260;
      if (patient && !enemyNear) ai.goal = { target: patient, escort: true };
    }
  }

  // --- Прицел и огонь ---
  // Цель ушла в дым — бот теряет её сразу, а не только при следующем «раздумье»
  if (ai.enemy && hiddenBySmoke(ai.enemy, actor)) ai.enemy = null;
  let shootTarget = ai.enemy && ai.enemy.alive ? ai.enemy : null;
  const guardian = game.guardian;
  if (!shootTarget && guardian && guardian.alive &&
      Math.hypot(guardian.x - actor.x, guardian.y - actor.y) < 380 && hasLineOfFire(actor, guardian)) {
    shootTarget = guardian;
  }
  // Ремонтный луч: самого побитого своего рядом чиним, если враг не вплотную (или свой совсем плох).
  if (weapon.heals) {
    const patient = mostHurtAlly(actor, weapon.range);
    const enemyNear = shootTarget && Math.hypot(shootTarget.x - actor.x, shootTarget.y - actor.y) < 220;
    if (patient && (!enemyNear || patient.health / patient.maxHealth < 0.45)) shootTarget = patient;
  }
  ai.shootTarget = shootTarget;
  if (shootTarget) {
    let targetX = shootTarget.x;
    let targetY = shootTarget.y;
    const distance = Math.hypot(targetX - actor.x, targetY - actor.y);
    // Упреждение: снаряд летит distance / speed, мина — всегда flightTime (без навыка — только половина).
    const travel = weapon.lob ? weapon.flightTime * (ai.leadShots ? 1 : 0.5) : ai.leadShots && weapon.speed ? distance / weapon.speed : 0;
    if (travel && shootTarget.velX !== undefined) {
      targetX += shootTarget.velX * travel;
      targetY += shootTarget.velY * travel;
    }
    const aimDistance = Math.hypot(targetX - actor.x, targetY - actor.y);
    const angle = Math.atan2(targetY - actor.y, targetX - actor.x) + ai.aimJitter;
    controls.aimX = actor.x + Math.cos(angle) * aimDistance;
    controls.aimY = actor.y + Math.sin(angle) * aimDistance;
    // Только что заметил врага — сначала целится (своих лечит сразу)
    if (ai.noticed !== shootTarget) {
      ai.noticed = shootTarget;
      ai.noticeTimer = weapon.heals ? 0 : ai.notice * (0.7 + Math.random() * 0.6);
    }
    ai.noticeTimer -= dt;
    controls.fire = ai.noticeTimer <= 0 && wantsToFire(actor, weapon, shootTarget, distance);
  } else {
    ai.noticed = null;
    if (actor.ammo < weapon.magazine * ai.reloadAt) controls.reload = true;
    const heading = Math.hypot(actor.velX || 0, actor.velY || 0) > 5
      ? { x: actor.velX, y: actor.velY }
      : { x: actor.aimX, y: actor.aimY };
    controls.aimX = actor.x + heading.x * 100;
    controls.aimY = actor.y + heading.y * 100;
  }

  // --- Куда ехать ---
  const goal = ai.goal || {};
  let target = goal.target;
  if (guardian && guardian.alive && !goal.rush && !actor.carrying &&
      Math.hypot(actor.x - guardian.x, actor.y - guardian.y) < GUARDIAN_FLEE_DISTANCE) {
    controls.moveX = actor.x - guardian.x || 1;
    controls.moveY = actor.y - guardian.y;
    actor.path = [];
    return;
  }
  if (!goal.rush && actor.health <= actor.maxHealth * ai.repairAt) {
    const repair = nearestRepair(actor, 380);
    if (repair) target = repair;
  }
  if (!target) return;

  const targetDistance = Math.hypot(target.x - actor.x, target.y - actor.y);
  const preferred = PREFERRED_RANGE[actor.weaponId] || 300;
  const fighting = shootTarget && shootTarget === target && goal.engage;
  ai.strafeTimer -= dt;
  if (ai.strafeTimer <= 0) {
    ai.strafeTimer = 0.9 + Math.random() * 1.2;
    ai.strafeDirection *= -1;
  }

  if (fighting && targetDistance < preferred) {
    // Держим дистанцию и кружим вокруг цели, чтобы в нас было сложнее попасть.
    const awayX = (actor.x - target.x) / (targetDistance || 1);
    const awayY = (actor.y - target.y) / (targetDistance || 1);
    const backOff = targetDistance < preferred * 0.6 ? (weapon.lob ? 1.6 : 0.8) : 0;
    controls.moveX = -awayY * ai.strafeDirection + awayX * backOff;
    controls.moveY = awayX * ai.strafeDirection + awayY * backOff;
    if (ai.strafe < 1) slowDown(controls, ai.strafe);
  } else if (goal.hold && target === actor) {
    // Ждать на месте
    ai.patrol = null;
  } else if (goal.hold) {
    // Пост или точка: объезжаем окрестности — едем к точке рядом, стоим, едем к следующей.
    const spot = patrolSpot(actor, target, goal.patrol || 70, dt);
    if (spot) {
      const waypoint = pathWaypoint(actor, spot, dt);
      controls.moveX = waypoint.x - actor.x;
      controls.moveY = waypoint.y - actor.y;
    }
  } else if (goal.escort && targetDistance < 110) {
    controls.moveX = 0;
    controls.moveY = 0;
  } else {
    const waypoint = pathWaypoint(actor, target, dt);
    controls.moveX = waypoint.x - actor.x;
    controls.moveY = waypoint.y - actor.y;
  }

  // Не спеша (патруль, js/patrol.js): доля полной скорости
  if (goal.pace && !fighting) slowDown(controls, goal.pace);
  if (ai.dodge && !goal.rush) dodgeBullets(actor, dt);

  // Если упёрлись (например, в другого бота) — короткий рывок вбок и новый путь.
  const wantsToMove = Math.hypot(controls.moveX, controls.moveY) > 0.1;
  const moving = Math.hypot(actor.velX || 0, actor.velY || 0) > 20;
  ai.stuckTimer = wantsToMove && !moving ? ai.stuckTimer + dt : 0;
  if (ai.stuckTimer > 0.7) {
    ai.stuckTimer = 0;
    actor.path = [];
    actor.pathTimer = 0;
    const angle = Math.random() * Math.PI * 2;
    ai.nudge = { x: Math.cos(angle), y: Math.sin(angle), time: 0.4 };
  }
  if (ai.nudge && ai.nudge.time > 0) {
    ai.nudge.time -= dt;
    controls.moveX = ai.nudge.x;
    controls.moveY = ai.nudge.y;
  }
  // Завод: под пресс, который сейчас ударит, не лезем
  avoidPresses(actor, controls);
}

// Ехать туда же, но на доле полной скорости
function slowDown(controls, pace) {
  const length = Math.hypot(controls.moveX, controls.moveY);
  if (length < 0.001) return;
  controls.moveX = controls.moveX / length * pace;
  controls.moveY = controls.moveY / length * pace;
}

// «Ветераны»: снаряд летит прямо в нас — отскок поперёк его пути. От каждого снаряда решает один раз (шанс ai.dodge),
// после отскока — пауза. Кто на якоре, врос в землю или водит себя сам (боссы) — не отскакивает
function dodgeBullets(actor, dt) {
  const ai = actor.ai;
  if (actor.immovable || actor.controller || !actor.baseSpeed) return;
  const controls = actor.controls;
  ai.dodgeTimer -= dt;
  if (ai.dodgeMove) {
    controls.moveX = ai.dodgeMove.x;
    controls.moveY = ai.dodgeMove.y;
    if (ai.dodgeTimer <= 0) {
      ai.dodgeMove = null;
      ai.dodgeTimer = DODGE_REST;
    }
    return;
  }
  if (ai.dodgeTimer > 0) return;
  ai.dodgeTimer = 0.08;
  const bullet = incomingBullet(actor, DODGE_LOOK);
  if (!bullet || bullet === ai.dodgeBullet || Math.hypot(bullet.x - actor.x, bullet.y - actor.y) > DODGE_LOOK) return;
  ai.dodgeBullet = bullet;
  if (Math.random() > ai.dodge) return;
  const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
  // В ту сторону от линии полёта, где мы уже стоим; там стена — в другую
  const cross = bullet.vx * (actor.y - bullet.y) - bullet.vy * (actor.x - bullet.x);
  const side = cross >= 0 ? 1 : -1;
  for (const turn of [side, -side]) {
    const x = -bullet.vy / speed * turn;
    const y = bullet.vx / speed * turn;
    if (isBlocked(actor.x + x * 55, actor.y + y * 55, actor.radius)) continue;
    ai.dodgeMove = { x, y };
    ai.dodgeTimer = DODGE_TIME;
    return;
  }
}

// Модуль: решает modules.js (рывок, щит, мина, ремонт). Новички пользуются реже.
function useModule(actor, enemy, weapon) {
  if (!actor.moduleId) return;
  if (Math.random() > actor.ai.modules) return;
  const distance = enemy ? Math.hypot(enemy.x - actor.x, enemy.y - actor.y) : Infinity;
  botModule(actor, enemy, distance, weapon);
}
