// --- БОТЫ ---
// Бот, как и игрок, управляет танком через «пульт» (controls). Куда ехать — подсказывает режим
// (botGoal), а стрельбу, уклонение и поиск ремкомплекта бот решает сам.
import { DIFFICULTY } from "./config.js";
import { game } from "./state.js";
import { weaponOf } from "./weapons.js";
import { hasLineOfFire, pathWaypoint } from "./world.js";

const PREFERRED_RANGE = { smoke: 300, tweens: 200, railgun: 480 };
const GUARDIAN_FLEE_DISTANCE = 125;

export function createBrain(difficultyId, index) {
  const difficulty = DIFFICULTY[difficultyId] || DIFFICULTY.normal;
  return {
    fireDelay: difficulty.fireDelay,
    aimError: difficulty.aimError,
    reaction: difficulty.reaction,
    leadShots: difficulty.leadShots,
    role: index % 2 === 1 ? "defend" : "attack",
    guardOffset: (index % 3 - 1) * 70,
    pointPreference: index,
    thinkTimer: Math.random() * 0.3,
    enemy: null,
    goal: null,
    aimJitter: 0,
    strafeDirection: Math.random() < 0.5 ? -1 : 1,
    strafeTimer: 0,
    stuckTimer: 0,
    nudge: null
  };
}

function pickEnemy(actor, range) {
  let best = null;
  let bestScore = Infinity;
  for (const other of game.actors) {
    if (!other.alive || other.team === actor.team) continue;
    const distance = Math.hypot(other.x - actor.x, other.y - actor.y);
    if (distance > range || !hasLineOfFire(actor, other)) continue;
    // Носителя флага и тех, кто стреляет в нас, бьём в первую очередь.
    const score = distance - (other.carrying ? 250 : 0) - (actor.lastAttacker === other ? 120 : 0) + (other.invulnerable > 0 ? 300 : 0);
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

export function updateBot(actor, dt) {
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
    ai.enemy = pickEnemy(actor, weapon.range + 120);
    ai.aimJitter = (Math.random() * 2 - 1) * ai.aimError;
    ai.goal = game.modeDef.botGoal(actor);
  }

  // --- Прицел и огонь ---
  let shootTarget = ai.enemy && ai.enemy.alive ? ai.enemy : null;
  const guardian = game.guardian;
  if (!shootTarget && guardian && guardian.alive &&
      Math.hypot(guardian.x - actor.x, guardian.y - actor.y) < 380 && hasLineOfFire(actor, guardian)) {
    shootTarget = guardian;
  }
  if (shootTarget) {
    let targetX = shootTarget.x;
    let targetY = shootTarget.y;
    const distance = Math.hypot(targetX - actor.x, targetY - actor.y);
    if (ai.leadShots && weapon.speed && shootTarget.velX !== undefined) {
      const travel = distance / weapon.speed;
      targetX += shootTarget.velX * travel;
      targetY += shootTarget.velY * travel;
    }
    const angle = Math.atan2(targetY - actor.y, targetX - actor.x) + ai.aimJitter;
    controls.aimX = actor.x + Math.cos(angle) * distance;
    controls.aimY = actor.y + Math.sin(angle) * distance;
    controls.fire = distance < weapon.range * 0.95 && (actor.chargeTimer > 0 || hasLineOfFire(actor, shootTarget));
  } else {
    if (actor.ammo < weapon.magazine / 2) controls.reload = true;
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
  if (!goal.rush && actor.health <= actor.maxHealth / 2) {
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
    const backOff = targetDistance < preferred * 0.6 ? 0.8 : 0;
    controls.moveX = -awayY * ai.strafeDirection + awayX * backOff;
    controls.moveY = awayX * ai.strafeDirection + awayY * backOff;
  } else if (goal.hold && targetDistance < 45) {
    // На точке/посту немного ёрзаем, а не стоим мишенью.
    controls.moveX = Math.cos(game.elapsed * 1.7 + ai.guardOffset) * 0.6;
    controls.moveY = Math.sin(game.elapsed * 1.3 + ai.guardOffset) * 0.6;
  } else if (goal.escort && targetDistance < 110) {
    controls.moveX = 0;
    controls.moveY = 0;
  } else {
    const waypoint = pathWaypoint(actor, target, dt);
    controls.moveX = waypoint.x - actor.x;
    controls.moveY = waypoint.y - actor.y;
  }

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
}
