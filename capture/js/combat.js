// --- БОЙ: движение танков, стрельба, снаряды, урон, гибель, возрождение, бонусы ---
import {
  BUFF_DURATION, INVULNERABLE_AFTER_RESPAWN, PALETTE, PICKUPS, PICKUP_IDS, PICKUP_RADIUS, PICKUP_RESPAWN,
  REGEN_DELAY, REGEN_INTERVAL
} from "./config.js";
import { game } from "./state.js";
import { weaponOf } from "./weapons.js";
import { castRay, isBlocked, isShotBlocked, getObstacleCollision, moveBody, removeObstacle } from "./world.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { explosion, floatText, muzzleFlash, pickupBurst, recordEvent, shakeScreen, sparks } from "./effects.js";
import { dropFlag } from "./modes.js";
import { damageGuardian } from "./pve.js";

// --- Движение и прицел по «пульту» (controls): одинаково для игрока, ботов и будущих сетевых игроков ---
export function applyControls(actor, dt) {
  if (!actor.alive) return;
  const controls = actor.controls;
  const weapon = weaponOf(actor);
  let speed = actor.baseSpeed;
  if (actor.buffs.speed > 0) speed *= 1.35;
  if (actor.chargeTimer > 0) speed *= weapon.chargeMoveMultiplier || 1;
  const moveLength = Math.hypot(controls.moveX, controls.moveY);
  const beforeX = actor.x;
  const beforeY = actor.y;
  if (moveLength > 0.05) {
    moveBody(actor, controls.moveX, controls.moveY, speed * Math.min(1, moveLength) * dt);
  }
  actor.velX = (actor.x - beforeX) / Math.max(dt, 0.001);
  actor.velY = (actor.y - beforeY) / Math.max(dt, 0.001);

  const aimX = controls.aimX - actor.x;
  const aimY = controls.aimY - actor.y;
  const aimLength = Math.hypot(aimX, aimY);
  if (aimLength > 1) {
    actor.aimX = aimX / aimLength;
    actor.aimY = aimY / aimLength;
  }
  updateWeapon(actor, dt);
}

// --- Оружие ---
function startReload(actor) {
  const weapon = weaponOf(actor);
  if (actor.reloadTimer > 0 || actor.chargeTimer > 0 || actor.ammo >= weapon.magazine) return;
  actor.reloadTimer = weapon.reload;
  if (actor === game.player) playSound("reload");
}

function updateWeapon(actor, dt) {
  const weapon = weaponOf(actor);
  const controls = actor.controls;
  if (actor.shotTimer > 0) actor.shotTimer = Math.max(0, actor.shotTimer - dt);
  if (actor.reloadTimer > 0) {
    actor.reloadTimer = Math.max(0, actor.reloadTimer - dt);
    if (actor.reloadTimer === 0) {
      actor.ammo = weapon.magazine;
      if (actor === game.player) playSound("reloaded");
    }
  }
  if (actor.chargeTimer > 0) {
    actor.chargeTimer = Math.max(0, actor.chargeTimer - dt);
    if (actor.chargeTimer === 0) fireBeam(actor);
    return;
  }
  if (controls.reload) startReload(actor);
  if (controls.fire && actor.shotTimer === 0 && actor.reloadTimer === 0 && actor.ammo > 0) {
    if (weapon.beam) {
      actor.chargeTimer = weapon.charge;
      playSound("railCharge", actor);
    } else {
      fireProjectile(actor);
    }
  }
  if (actor.ammo === 0) startReload(actor);
}

function damageMultiplier(actor) {
  return actor.buffs.damage > 0 ? 2 : 1;
}

function afterShot(actor) {
  const weapon = weaponOf(actor);
  actor.ammo -= 1;
  actor.shotTimer = weapon.interval + (actor.isBot ? actor.ai.fireDelay * (0.5 + Math.random()) : 0);
  actor.recoil = 1;
  if (actor.invulnerable > 0) actor.invulnerable = 0;
}

function fireProjectile(actor) {
  const weapon = weaponOf(actor);
  const angle = Math.atan2(actor.aimY, actor.aimX) + (Math.random() * 2 - 1) * weapon.spread;
  const directionX = Math.cos(angle);
  const directionY = Math.sin(angle);
  let side = 0;
  if (weapon.twin) {
    actor.barrelSide = actor.barrelSide === 1 ? -1 : 1;
    side = actor.barrelSide * 6 * actor.scale;
  }
  const tip = actor.radius + 14 * actor.scale;
  const x = actor.x + actor.aimX * tip - actor.aimY * side;
  const y = actor.y + actor.aimY * tip + actor.aimX * side;
  if (isShotBlocked(x, y, 1)) {
    afterShot(actor);
    sparks(x, y, "#ffe3a0", 3);
    return;
  }
  const multiplier = damageMultiplier(actor);
  game.bullets.push({
    x, y,
    vx: directionX * weapon.speed,
    vy: directionY * weapon.speed,
    range: weapon.range,
    damage: weapon.damage * multiplier,
    coverDamage: weapon.coverDamage * multiplier,
    knockback: weapon.knockback,
    radius: weapon.radius,
    owner: actor,
    team: actor.team,
    palette: actor.palette,
    boosted: multiplier > 1
  });
  muzzleFlash(x, y, angle, weapon.twin ? 0.7 : 1);
  afterShot(actor);
  playSound(weapon.sound, actor);
  if (actor === game.player) shakeScreen(weapon.twin ? 1.5 : 3);
}

// Снаряд с произвольными параметрами: для босса и особых врагов кампании.
export function spawnBullet(actor, angle, { speed = 420, damage = 1, range = 700, radius = 6, coverDamage = 1, knockback = 6 } = {}) {
  const tip = actor.radius + 10;
  const x = actor.x + Math.cos(angle) * tip;
  const y = actor.y + Math.sin(angle) * tip;
  game.bullets.push({
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    range, damage, coverDamage, knockback, radius,
    owner: actor,
    team: actor.team,
    palette: actor.palette,
    boosted: false
  });
  muzzleFlash(x, y, angle, radius / 5);
}

function damageCover(obstacle, amount, x, y, attacker, team) {
  // Стена здания: урон идёт самому зданию, если оно чужое.
  if (obstacle.owner) {
    if (obstacle.owner.team !== team) damageActor(obstacle.owner, amount, attacker, null, 0);
    else sparks(x, y, "#d9e2e0", 2, 100);
    return;
  }
  if (!obstacle.destructible) {
    sparks(x, y, "#d9e2e0", 3, 120);
    return;
  }
  obstacle.health = Math.max(0, obstacle.health - amount);
  sparks(x, y, "#d9825f", 4, 140);
  if (obstacle.health <= 0) {
    removeObstacle(obstacle);
    sparks(obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2, "#a4543d", 14, 220);
    playSound("coverBreak", { x, y });
  } else {
    playSound("coverHit", { x, y });
  }
}

function fireBeam(actor) {
  const weapon = weaponOf(actor);
  if (!actor.alive || actor.ammo <= 0) return;
  const directionX = actor.aimX;
  const directionY = actor.aimY;
  const tip = actor.radius + 14 * actor.scale;
  const originX = actor.x + directionX * tip;
  const originY = actor.y + directionY * tip;
  const ray = castRay(originX, originY, directionX, directionY, weapon.range);
  const multiplier = damageMultiplier(actor);
  const endX = originX + directionX * ray.distance;
  const endY = originY + directionY * ray.distance;
  if (ray.obstacle) damageCover(ray.obstacle, weapon.coverDamage * multiplier, endX, endY, actor, actor.team);

  const hits = [];
  const consider = (target, kind) => {
    const dx = target.x - originX;
    const dy = target.y - originY;
    const along = dx * directionX + dy * directionY;
    const across = Math.abs(dx * directionY - dy * directionX);
    const hitRadius = target.radius + 2;
    if (along <= -hitRadius || across > hitRadius) return;
    const hitDistance = along - Math.sqrt(hitRadius * hitRadius - across * across);
    if (hitDistance <= ray.distance) hits.push({ target, kind, distance: hitDistance });
  };
  for (const target of game.actors) {
    if (target !== actor && target.alive && target.team !== actor.team) consider(target, "actor");
  }
  if (game.guardian && game.guardian.alive) consider(game.guardian, "guardian");
  hits.sort((left, right) => left.distance - right.distance);
  hits.slice(0, weapon.pierce).forEach((hit, index) => {
    const damage = weapon.damage * multiplier * (index === 0 ? 1 : 0.5);
    const direction = { x: directionX, y: directionY };
    if (hit.kind === "actor") damageActor(hit.target, damage, actor, direction, weapon.knockback);
    else damageGuardian(damage, actor);
  });

  game.beams.push({ startX: originX, startY: originY, endX, endY, life: 0.18, maxLife: 0.18, palette: actor.palette });
  recordEvent(["beam", Math.round(originX), Math.round(originY), Math.round(endX), Math.round(endY), PALETTE.indexOf(actor.palette)]);
  sparks(endX, endY, "#c8faff", 8, 200);
  muzzleFlash(originX, originY, Math.atan2(directionY, directionX), 1.4);
  afterShot(actor);
  playSound("railFire", actor);
  shakeScreen(actor === game.player ? 7 : 4, actor);
}

export function updateBullets(dt) {
  const survivors = [];
  for (const bullet of game.bullets) {
    const speed = Math.hypot(bullet.vx, bullet.vy);
    const steps = Math.max(1, Math.ceil(speed * dt / 5));
    const stepTime = dt / steps;
    let hit = false;
    for (let step = 0; step < steps && !hit; step += 1) {
      bullet.x += bullet.vx * stepTime;
      bullet.y += bullet.vy * stepTime;
      bullet.range -= speed * stepTime;
      if (bullet.range <= 0) {
        hit = true;
        break;
      }
      const map = game.map;
      if (bullet.x < 0 || bullet.y < 0 || bullet.x > map.width || bullet.y > map.height) {
        hit = true;
        break;
      }
      const obstacle = getObstacleCollision(bullet.x, bullet.y, 2, true);
      if (obstacle) {
        damageCover(obstacle, bullet.coverDamage, bullet.x, bullet.y, bullet.owner, bullet.team);
        hit = true;
        break;
      }
      for (const target of game.actors) {
        if (!target.alive || target.team === bullet.team) continue;
        if (Math.hypot(target.x - bullet.x, target.y - bullet.y) < target.radius + bullet.radius) {
          damageActor(target, bullet.damage, bullet.owner, { x: bullet.vx / speed, y: bullet.vy / speed }, bullet.knockback);
          hit = true;
          break;
        }
      }
      const guardian = game.guardian;
      if (!hit && guardian && guardian.alive &&
          Math.hypot(guardian.x - bullet.x, guardian.y - bullet.y) < guardian.radius + bullet.radius) {
        damageGuardian(bullet.damage, bullet.owner);
        sparks(bullet.x, bullet.y, "#d7b5ff", 4);
        hit = true;
      }
    }
    if (!hit) survivors.push(bullet);
  }
  game.bullets = survivors;
  for (const beam of game.beams) beam.life -= dt;
  game.beams = game.beams.filter((beam) => beam.life > 0);
}

// --- Урон и гибель ---
export function damageActor(victim, amount, attacker, direction, knockback = 0) {
  if (!victim.alive || amount <= 0) return;
  if (victim.damageScale) amount *= victim.damageScale;
  if (victim.invulnerable > 0) {
    sparks(victim.x, victim.y, "#ffffff", 3);
    return;
  }
  victim.health = Math.max(0, victim.health - amount);
  victim.lastDamageAt = game.elapsed;
  victim.regenTimer = 0;
  victim.hitFlash = 0.12;
  if (attacker && attacker !== victim) victim.lastAttacker = attacker;
  floatText(victim.x, victim.y - victim.radius - 8, "-" + formatDamage(amount), attacker === game.player ? "#fff6c8" : "#ffffff");
  sparks(victim.x, victim.y, victim.palette.light, 5);
  if (direction && knockback && !victim.immovable) moveBody(victim, direction.x, direction.y, knockback);
  if (victim === game.player) {
    playSound("hurt");
    shakeScreen(5);
  } else {
    playSound("hit", victim);
  }
  if (victim.carrying && game.modeDef.dropFlagOnHit) dropFlag(victim);
  if (victim.health <= 0) killActor(victim, attacker);
}

function formatDamage(amount) {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(1).replace(/\.0$/, "");
}

export function killActor(victim, attacker) {
  victim.alive = false;
  victim.health = 0;
  victim.chargeTimer = 0;
  victim.deaths += 1;
  if (victim.carrying) dropFlag(victim);
  const killer = attacker && game.actors.includes(attacker) && attacker !== victim && attacker.team !== victim.team
    ? attacker
    : null;
  if (killer) killer.kills += 1;
  victim.respawnTimer = game.modeDef.respawnTime(victim);
  explosion(victim.x, victim.y, victim.palette.color);
  playSound("explosion", victim);
  shakeScreen(victim === game.player ? 12 : 8, victim);
  game.modeDef.onKill(killer, victim);
  if (killer === game.player) {
    playSound("kill");
    floatText(victim.x, victim.y - 40, "+1", "#fff6c8");
  }
  if (victim === game.player || victim.remote) {
    if (Number.isFinite(victim.respawnTimer)) {
      announce((killer ? killer.name + " подбил тебя" : "Танк подбит") + " · возвращение через " + Math.ceil(victim.respawnTimer) + " с", victim);
    }
  } else if (killer && !game.modeDef.quietKills) {
    announce(killer.name + " → " + victim.name);
  }
}

// --- Возрождение: точка подальше от врагов ---
function chooseSpawn(actor) {
  const map = game.map;
  const candidates = game.modeDef.spawnPoints
    ? game.modeDef.spawnPoints(actor)
    : game.modeDef.teamBased || game.modeDef.id === "flags4"
      ? map.bases[actor.team].spawns
      : map.freeSpawns;
  let best = candidates[0];
  let bestScore = -Infinity;
  for (const spawn of candidates) {
    if (isBlocked(spawn.x, spawn.y, actor.radius)) continue;
    let nearest = Infinity;
    for (const other of game.actors) {
      if (other === actor || !other.alive) continue;
      const distance = Math.hypot(other.x - spawn.x, other.y - spawn.y);
      nearest = Math.min(nearest, other.team === actor.team ? distance + 300 : distance);
    }
    const score = Math.min(nearest, 2000) + Math.random() * 40;
    if (score > bestScore) {
      best = spawn;
      bestScore = score;
    }
  }
  return best;
}

export function placeActor(actor) {
  const spawn = chooseSpawn(actor);
  actor.x = spawn.x;
  actor.y = spawn.y;
  const toCenterX = game.map.width / 2 - actor.x;
  const toCenterY = game.map.height / 2 - actor.y;
  const length = Math.hypot(toCenterX, toCenterY) || 1;
  actor.aimX = toCenterX / length;
  actor.aimY = toCenterY / length;
  actor.hullAngle = Math.atan2(actor.aimY, actor.aimX);
  actor.hullTarget = actor.hullAngle;
  actor.renderX = actor.x;
  actor.renderY = actor.y;
}

export function respawnActor(actor) {
  const weapon = weaponOf(actor);
  placeActor(actor);
  actor.alive = true;
  actor.health = actor.maxHealth;
  actor.ammo = weapon.magazine;
  actor.reloadTimer = 0;
  actor.chargeTimer = 0;
  actor.shotTimer = 0.5;
  actor.invulnerable = INVULNERABLE_AFTER_RESPAWN;
  actor.lastDamageAt = game.elapsed;
  actor.regenTimer = 0;
  actor.buffs.speed = 0;
  actor.buffs.damage = 0;
  actor.path = [];
  actor.pathTarget = null;
  actor.lastAttacker = null;
  if (actor === game.player) playSound("respawn");
  if (actor === game.player || actor.remote) announce("Ты снова в бою", actor);
}

export function updateActorTimers(actor, dt) {
  if (!actor.alive) {
    actor.respawnTimer -= dt;
    if (actor.respawnTimer <= 0) respawnActor(actor);
    return;
  }
  if (actor.invulnerable > 0) actor.invulnerable = Math.max(0, actor.invulnerable - dt);
  if (actor.hitFlash > 0) actor.hitFlash = Math.max(0, actor.hitFlash - dt);
  if (actor.recoil > 0) actor.recoil = Math.max(0, actor.recoil - dt * 8);
  actor.buffs.speed = Math.max(0, actor.buffs.speed - dt);
  actor.buffs.damage = Math.max(0, actor.buffs.damage - dt);
  if (!actor.noRegen && actor.health < actor.maxHealth && game.elapsed - actor.lastDamageAt >= REGEN_DELAY) {
    actor.regenTimer += dt;
    if (actor.regenTimer >= REGEN_INTERVAL) {
      actor.regenTimer = 0;
      actor.health = Math.min(actor.maxHealth, actor.health + 1);
      floatText(actor.x, actor.y - actor.radius - 8, "+1", "#6ee59f");
    }
  } else {
    actor.regenTimer = 0;
  }
}

// --- Бонусы ---
export function createPickups() {
  game.pickups = game.modeDef.usesPickups
    ? game.map.pickups.map((spot) => ({ x: spot.x, y: spot.y, type: randomPickup(), active: true, timer: 0, radius: PICKUP_RADIUS }))
    : [];
}

function randomPickup() {
  return PICKUP_IDS[Math.floor(Math.random() * PICKUP_IDS.length)];
}

export function updatePickups(dt) {
  for (const pickup of game.pickups) {
    if (!pickup.active) {
      pickup.timer -= dt;
      if (pickup.timer <= 0) {
        pickup.active = true;
        pickup.type = randomPickup();
      }
      continue;
    }
    for (const actor of game.actors) {
      if (!actor.alive || actor.kind !== "tank") continue;
      if (Math.hypot(actor.x - pickup.x, actor.y - pickup.y) > actor.radius + pickup.radius) continue;
      if (pickup.type === "repair" && actor.health >= actor.maxHealth) continue;
      if (pickup.type === "repair") actor.health = Math.min(actor.maxHealth, actor.health + 2);
      else actor.buffs[pickup.type] = BUFF_DURATION;
      pickup.active = false;
      pickup.timer = PICKUP_RESPAWN;
      pickupBurst(pickup.x, pickup.y, PICKUPS[pickup.type].color);
      playSound("pickup", pickup);
      if (actor === game.player || actor.remote) announce(PICKUPS[pickup.type].label + "!", actor);
      break;
    }
  }
}
