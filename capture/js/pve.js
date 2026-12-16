// --- СТРАЖ, КРИСТАЛЛ И ПОМОЩНИК ---
// Страж бродит в центре «Перекрёстка» и таранит всех рядом. Кто его добьёт — получит кристалл,
// а кто подберёт кристалл — дрона-помощника на 30 секунд.
import {
  COMPANION_DAMAGE, COMPANION_LIFETIME, COMPANION_SHOT_COOLDOWN, DIAMOND_RADIUS, GUARDIAN_ATTACK_COOLDOWN,
  GUARDIAN_HEALTH, GUARDIAN_LEASH_RADIUS, GUARDIAN_PATROL_RADIUS, GUARDIAN_RADIUS, GUARDIAN_RESPAWN_DELAY,
  GUARDIAN_WAKE_RANGE
} from "./config.js";
import { game } from "./state.js";
import { followPath, hasLineOfFire, moveBody } from "./world.js";
import { damageActor } from "./combat.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { explosion, floatText, pickupBurst, shakeScreen } from "./effects.js";
import { hiddenBySmoke } from "./modules.js";
import { TEXT } from "./texts.js";

export function createGuardian() {
  const home = game.map.guardian;
  if (!home || !game.modeDef.usesGuardian) return null;
  return {
    x: home.x, y: home.y, home,
    radius: GUARDIAN_RADIUS,
    health: GUARDIAN_HEALTH,
    alive: true,
    respawnTimer: 0,
    speed: 145,
    attackCooldown: 0.6,
    hitFlash: 0,
    aimX: 1, aimY: 0,
    patrolIndex: 0,
    path: [], pathTarget: null, pathTimer: 0
  };
}

function leash(guardian) {
  const dx = guardian.x - guardian.home.x;
  const dy = guardian.y - guardian.home.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= GUARDIAN_LEASH_RADIUS) return;
  guardian.x = guardian.home.x + dx / distance * GUARDIAN_LEASH_RADIUS;
  guardian.y = guardian.home.y + dy / distance * GUARDIAN_LEASH_RADIUS;
}

export function damageGuardian(amount, attacker) {
  const guardian = game.guardian;
  if (!guardian || !guardian.alive || amount <= 0) return;
  guardian.health = Math.max(0, guardian.health - amount);
  guardian.hitFlash = 0.12;
  floatText(guardian.x, guardian.y - guardian.radius - 8, "-" + (Math.round(amount * 10) / 10), attacker === game.player ? "#fff6c8" : "#f0d7ff");
  if (guardian.health > 0) {
    playSound("hit", guardian);
    return;
  }
  guardian.alive = false;
  guardian.respawnTimer = GUARDIAN_RESPAWN_DELAY;
  game.diamond = { x: guardian.x, y: guardian.y, radius: DIAMOND_RADIUS };
  explosion(guardian.x, guardian.y, "#9c55d8", 1.5);
  shakeScreen(10, guardian);
  playSound("explosion", guardian);
  announce(TEXT.pve["damageGuardian.1"]);
}

export function updateGuardian(dt) {
  const guardian = game.guardian;
  if (!guardian) return;
  if (!guardian.alive) {
    guardian.respawnTimer -= dt;
    if (guardian.respawnTimer <= 0) game.guardian = createGuardian();
    return;
  }
  guardian.attackCooldown = Math.max(0, guardian.attackCooldown - dt);
  if (guardian.hitFlash > 0) guardian.hitFlash = Math.max(0, guardian.hitFlash - dt);

  let target = null;
  let targetDistance = GUARDIAN_WAKE_RANGE;
  for (const actor of game.actors) {
    if (!actor.alive || hiddenBySmoke(actor, guardian)) continue;
    const distance = Math.hypot(actor.x - guardian.x, actor.y - guardian.y);
    if (distance < targetDistance) {
      target = actor;
      targetDistance = distance;
    }
  }

  let goal = target;
  if (!target) {
    const angle = guardian.patrolIndex * Math.PI / 2 - Math.PI / 2;
    goal = { x: guardian.home.x + Math.cos(angle) * GUARDIAN_PATROL_RADIUS, y: guardian.home.y + Math.sin(angle) * GUARDIAN_PATROL_RADIUS };
    if (Math.hypot(goal.x - guardian.x, goal.y - guardian.y) < 18) guardian.patrolIndex = (guardian.patrolIndex + 1) % 4;
  }
  const dx = goal.x - guardian.x;
  const dy = goal.y - guardian.y;
  const distance = Math.hypot(dx, dy) || 1;
  guardian.aimX = dx / distance;
  guardian.aimY = dy / distance;

  if (target && distance <= guardian.radius + target.radius + 6) {
    if (guardian.attackCooldown === 0) {
      guardian.attackCooldown = GUARDIAN_ATTACK_COOLDOWN;
      damageActor(target, 1, null, { x: guardian.aimX, y: guardian.aimY }, 22);
      playSound("guardianStep", guardian);
      moveBody(guardian, -dx, -dy, 18);
      leash(guardian);
    }
    return;
  }
  followPath(guardian, goal, dt, guardian.speed, 0.4);
  leash(guardian);
}

export function updateDiamond() {
  const diamond = game.diamond;
  if (!diamond) return;
  for (const actor of game.actors) {
    if (!actor.alive || Math.hypot(actor.x - diamond.x, actor.y - diamond.y) > actor.radius + diamond.radius) continue;
    game.companion = {
      owner: actor, x: actor.x, y: actor.y - 24, radius: 8,
      lifetime: COMPANION_LIFETIME, shotCooldown: 0, phase: Math.random() * Math.PI * 2,
      aimX: actor.aimX, aimY: actor.aimY
    };
    game.diamond = null;
    pickupBurst(diamond.x, diamond.y, "#c38aff");
    playSound("pickup", diamond);
    announce(actor === game.player ? TEXT.pve["updateDiamond.1"] : TEXT.pve["updateDiamond.2"](actor.name));
    return;
  }
}

export function updateCompanion(dt) {
  const companion = game.companion;
  if (!companion) return;
  const owner = companion.owner;
  companion.lifetime -= dt;
  if (companion.lifetime <= 0 || !game.actors.includes(owner)) {
    game.companion = null;
    if (owner === game.player) announce(TEXT.pve["updateCompanion.1"]);
    return;
  }
  const orbit = game.elapsed * 2.8 + companion.phase;
  const follow = Math.min(1, dt * 8);
  companion.x += (owner.x + Math.cos(orbit) * 34 - companion.x) * follow;
  companion.y += (owner.y + Math.sin(orbit) * 25 - 20 - companion.y) * follow;
  companion.shotCooldown = Math.max(0, companion.shotCooldown - dt);
  if (!owner.alive || companion.shotCooldown > 0) return;

  let target = null;
  let targetDistance = 480;
  for (const actor of game.actors) {
    if (!actor.alive || actor.team === owner.team) continue;
    const distance = Math.hypot(actor.x - companion.x, actor.y - companion.y);
    if (distance < targetDistance && hasLineOfFire(companion, actor)) {
      target = actor;
      targetDistance = distance;
    }
  }
  if (!target) return;
  const dx = target.x - companion.x;
  const dy = target.y - companion.y;
  const length = Math.hypot(dx, dy) || 1;
  companion.aimX = dx / length;
  companion.aimY = dy / length;
  game.bullets.push({
    x: companion.x + companion.aimX * 12,
    y: companion.y + companion.aimY * 12,
    vx: companion.aimX * 600,
    vy: companion.aimY * 600,
    range: 500,
    damage: COMPANION_DAMAGE,
    coverDamage: 0.3,
    knockback: 2,
    radius: 3,
    owner,
    team: owner.team,
    palette: owner.palette
  });
  companion.shotCooldown = COMPANION_SHOT_COOLDOWN;
  playSound("tweensShot", companion);
}
