// --- БОЙ: движение танков, стрельба, снаряды, урон, гибель, возрождение, бонусы ---
import { BEAM_SECTOR, BEND_ANGLE, CROSS_SECTOR, bendAngle, inSector } from "./aim-assist.js";
import { markHurt } from "./alerts.js";
import {
  BUFF_DURATION, INVULNERABLE_AFTER_RESPAWN, PALETTE, PICKUPS, PICKUP_IDS, PICKUP_RADIUS, PICKUP_RESPAWN,
  REGEN_DELAY, REGEN_INTERVAL, FAST_REGEN_DELAY
} from "./config.js";
import { game } from "./state.js";
import { weaponOf } from "./weapons.js";
import { cliffHit, settleTier, shotReaches, shotTier, tierOf, upperOf } from "./heights.js";
import { castRay, findPath, hasLineOfFire, isBlocked, isShotBlocked, getObstacleCollision, moveBody, removeObstacle } from "./world.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { explosion, flameBurst, floatText, healBeam, muzzleFlash, pickupBurst, recordEvent, shakeScreen, sparks, teslaArc } from "./effects.js";
import { dropFlag } from "./modes.js";
import { damageGuardian } from "./pve.js";
import { buddyOf, isViewer, rumbleFor } from "./couch.js";
import {
  absorbDamage, airborne, clearModuleState, damageGadget, fireRate, hiddenBySmoke, hittableGadgets, reachBonus, resetModule,
  speedBonus, updateModule
} from "./modules.js";
import { driveTank, rememberSlide } from "./terrain.js";
import { heldInAir, inSideView, leaveSide, sideDrive } from "./side.js";
import { TEXT } from "./texts.js";
import { leaveDebris } from "./breakables.js";
import { rideHook } from "./hooks.js";
import { onSled } from "./pass.js";

// Цвет щепок у разрушаемых (js/breakables.js): попадание и обломки
const BREAK_COLORS = {
  house: ["#c9b79a", "#8d6b4c"], tree: ["#7cc05a", "#5a3a22"], palm: ["#8fd06a", "#7a5a32"], crate: ["#e0b070", "#8a5a2e"],
  barrel: ["#d9503f", "#4a2a20"],
  logPile: ["#c48a52", "#6a4424"],
  fireworks: ["#e0453a", "#ffd15f"],
  rubble: ["#d9a86a", "#8a5a36"],
  barricade: ["#c48a52", "#6a4424"]
};

// --- Движение и прицел по «пульту» (controls): одинаково для игрока, ботов и будущих сетевых игроков ---
export function applyControls(actor, dt) {
  if (!actor.alive) return;
  const controls = actor.controls;
  const weapon = weaponOf(actor);
  let speed = actor.baseSpeed;
  if (actor.buffs.speed > 0) speed *= 1.35;
  if (actor.chargeTimer > 0) speed *= weapon.chargeMoveMultiplier || 1;
  if (weapon.spin && actor.spin > 0) speed *= 1 - (1 - weapon.spinMoveMultiplier) * actor.spin;
  if (actor.slowTimer > 0) speed *= 1 - (actor.slowAmount || 0);
  speed *= speedBonus(actor);
  const moveLength = Math.hypot(controls.moveX, controls.moveY);
  const beforeX = actor.x;
  const beforeY = actor.y;
  settleTier(actor);
  // Босс «Сбой» поменял оси: у игроков движение наоборот (копия — пульт по сети приходит не каждый кадр)
  const drive = game.inverted > 0 && actor.human ? { ...controls, moveX: -controls.moveX, moveY: -controls.moveY } : controls;
  if (heldInAir(actor)) {
    // Отряд завис в воздухе (финал «Завода», фаза 3): стоит на месте, только целится и стреляет
    actor.fallVel = 0;
    actor.grounded = false;
    actor.onLift = null;
  } else if (actor.rail && rideHook(actor)) {
    // Висит на крюке ленты (финал «Завода», js/hooks.js): едет с крюком, только целится и стреляет
  } else if (onSled(actor)) {
    // Перевал «Рождества» (js/pass.js): танк на своих санках — вперёд-назад по своей колее, модули работают
    // (рывок — по горизонтали). Колею, высоту и края полосы держит цель сцены
    if (!updateModule(actor, dt)) actor.x += drive.moveX * speed * dt;
    actor.fallVel = 0;
    actor.grounded = true;
    actor.onLift = null;
  } else if (inSideView(actor)) {
    // Вид сбоку (DLC «Сбой»): гравитация и прыжок (js/side.js); модули — те же, только по горизонтали
    updateModule(actor, dt);
    if (actor.dashTimer > 0 || actor.hookPull) {
      // Рывок и гарпун несут танк, гравитация на это время отпускает
      actor.fallVel = 0;
      actor.grounded = false;
      actor.onLift = null;
    } else sideDrive(actor, actor.anchored ? { ...drive, moveX: 0 } : drive, speed, dt);
  } else {
    leaveSide(actor);
    const dashing = updateModule(actor, dt);
    // Лёд несёт, снег тормозит (js/terrain.js); на обычной земле — как раньше.
    if (!dashing) driveTank(actor, drive.moveX, drive.moveY, speed, dt);
  }
  actor.velX = (actor.x - beforeX) / Math.max(dt, 0.001);
  actor.velY = (actor.y - beforeY) / Math.max(dt, 0.001);
  rememberSlide(actor, actor.velX, actor.velY);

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
  if (weapon.heat) return; // пулемёт не перезаряжается — он остывает
  if (actor.reloadTimer > 0 || actor.chargeTimer > 0 || actor.ammo >= weapon.magazine) return;
  actor.reloadTimer = weapon.reload;
  if (isViewer(actor)) playSound("reload");
}

function updateWeapon(actor, dt) {
  const weapon = weaponOf(actor);
  const controls = actor.controls;
  // Форсаж: время пушки идёт вдвое быстрее; после него пушка остывает
  const gunDt = dt * fireRate(actor);
  if (actor.shotTimer > 0) actor.shotTimer = Math.max(0, actor.shotTimer - gunDt);
  // Форсаж: перезарядка мгновенная — магазин полон, как только опустел (или нажата перезарядка)
  if (actor.overdriveTimer > 0 && (actor.reloadTimer > 0 || actor.ammo <= 0)) {
    actor.reloadTimer = 0;
    actor.ammo = weapon.magazine;
  }
  if (actor.reloadTimer > 0) {
    actor.reloadTimer = Math.max(0, actor.reloadTimer - gunDt);
    if (actor.reloadTimer === 0) {
      actor.ammo = weapon.magazine;
      if (isViewer(actor)) playSound("reloaded");
    }
  }
  if (actor.chargeTimer > 0) {
    actor.chargeTimer = Math.max(0, actor.chargeTimer - dt);
    if (actor.chargeTimer === 0) fireBeam(actor);
    return;
  }
  if (controls.reload) startReload(actor);
  // Ракетница у игрока: огонь — своим порядком (короткое нажатие — ракета при отпускании, удержание — лазер)
  if (weapon.lockOn && !actor.isBot) {
    updateLockOn(actor, weapon, dt);
    if (actor.ammo === 0) startReload(actor);
    return;
  }
  if (weapon.spin) updateSpin(actor, weapon, dt);
  if (weapon.heat) coolBarrels(actor, weapon.heat, dt);
  if (controls.fire && actor.shotTimer === 0 && actor.reloadTimer === 0 && actor.ammo > 0 && !(actor.overheatTimer > 0) &&
      !(weapon.spin && actor.spin < weapon.spinFire)) {
    if (weapon.beam) {
      actor.chargeTimer = weapon.charge;
      playSound("railCharge", actor);
    } else if (weapon.flame) {
      fireFlame(actor);
    } else if (weapon.heals) {
      fireMender(actor);
    } else if (weapon.chain) {
      fireTesla(actor);
    } else {
      fireProjectile(actor);
    }
  }
  if (actor.ammo === 0) startReload(actor);
}

// --- Ракетница у игрока: лазер наведения (weapon.lockOn) ---
// Короткое нажатие (отпустил раньше lock.hold) — одна ракета в момент отпускания; не готова пушка — ракета
// уйдёт, как только будет готова (нажатие помнится TAP_BUFFER с). Удержание — ракет нет, только лазер.
const TAP_BUFFER = 0.45;
function updateLockOn(actor, weapon, dt) {
  const lock = weapon.lockOn;
  const ready = actor.shotTimer === 0 && actor.reloadTimer === 0 && actor.ammo > 0 && !(actor.overheatTimer > 0);
  if (!actor.controls.fire) {
    // Отпустили: короткое нажатие без лазера — ракета
    if (actor.fireHeld > 0 && actor.fireHeld < lock.hold && !actor.laserUsed) actor.tapAt = game.elapsed;
    actor.fireHeld = 0;
    actor.laserUsed = false;
    clearLock(actor);
    if (actor.tapAt !== undefined && ready && game.elapsed - actor.tapAt <= TAP_BUFFER) {
      actor.tapAt = undefined;
      fireProjectile(actor);
    }
    return;
  }
  actor.fireHeld = (actor.fireHeld || 0) + dt;
  if (actor.fireHeld < lock.hold || !ready) {
    clearLock(actor);
    return;
  }
  actor.tapAt = undefined;
  if (!actor.lockActive) {
    actor.lockActive = true;
    actor.laserUsed = true; // отпустишь — ракеты не будет
    if (isViewer(actor)) playSound("railCharge", actor);
  }
  const target = laserTarget(actor, lock.range);
  if (target !== actor.lockTarget) {
    // Луч ушёл с цели — наведение заново
    actor.lockTarget = target;
    actor.lockProgress = 0;
    if (target && isViewer(target) && game.elapsed - (target.lockWarnAt || -9) > 4) {
      target.lockWarnAt = game.elapsed;
      playSound("lockOn");
      announce(TEXT.combat["lockOn.warn"], target);
    }
  } else if (target) {
    actor.lockProgress = Math.min(1, (actor.lockProgress || 0) + dt / lock.time);
    if (actor.lockProgress >= 1) {
      fireSwarm(actor, weapon, target);
      clearLock(actor);
    }
  }
}

function clearLock(actor) {
  actor.lockActive = false;
  actor.lockTarget = null;
  actor.lockProgress = 0;
}

// Кого держит лазер: первый враг на линии прицела до стены (в дыму — не видно). Нужна и рендеру, и гостю.
export function laserTarget(actor, range) {
  const tip = actor.radius + 14 * actor.scale;
  const originX = actor.x + actor.aimX * tip;
  const originY = actor.y + actor.aimY * tip;
  const reach = castRay(originX, originY, actor.aimX, actor.aimY, range, tierOf(actor)).distance;
  let best = null;
  let bestAlong = Infinity;
  for (const other of game.actors) {
    if (!other.alive || other.team === actor.team || other === actor || other.kind === "mine" || hiddenBySmoke(other, actor)) continue;
    const dx = other.x - originX;
    const dy = other.y - originY;
    const along = dx * actor.aimX + dy * actor.aimY;
    if (along < 0 || along > reach + other.radius) continue;
    const across = Math.abs(dx * actor.aimY - dy * actor.aimX);
    if (across < other.radius + 6 && along < bestAlong) {
      best = other;
      bestAlong = along;
    }
  }
  return best;
}

// Залп по захваченной цели: все оставшиеся ракеты веером, каждая уже наведена на цель.
function fireSwarm(actor, weapon, target) {
  const lock = weapon.lockOn;
  const count = actor.ammo;
  const base = Math.atan2(actor.aimY, actor.aimX);
  const tip = actor.radius + 14 * actor.scale;
  const x = actor.x + actor.aimX * tip;
  const y = actor.y + actor.aimY * tip;
  const multiplier = damageMultiplier(actor);
  for (let index = 0; index < count; index += 1) {
    const angle = base + (count > 1 ? (index / (count - 1) - 0.5) * lock.spread : 0);
    game.bullets.push({
      damage: weapon.damage * multiplier, coverDamage: weapon.coverDamage * multiplier, knockback: weapon.knockback,
      radius: weapon.radius, owner: actor, team: actor.team, palette: actor.palette, boosted: multiplier > 1,
      x, y, vx: Math.cos(angle) * weapon.speed, vy: Math.sin(angle) * weapon.speed,
      range: lock.range * lock.reach, maxRange: lock.range * lock.reach,
      kind: "rocket", homing: true, locked: true, age: 0, seekDelay: lock.seekDelay, seekCone: Math.PI,
      turnRate: lock.turnRate, maxSpeed: lock.maxSpeed, acceleration: lock.acceleration, seekTarget: target
    });
  }
  muzzleFlash(x, y, base, 1.4);
  afterShot(actor);
  actor.ammo = 0;
  playSound(weapon.sound, actor);
  if (isViewer(target)) playSound("lockOn");
  if (isViewer(actor)) shakeScreen(5);
}

// Пулемёт Гатлинга: пока держишь огонь, стволы раскручиваются; отпустил или меняешь ленту — останавливаются.
function updateSpin(actor, weapon, dt) {
  const want = actor.controls.fire && actor.reloadTimer === 0 && actor.ammo > 0;
  const before = actor.spin || 0;
  actor.spin = Math.max(0, Math.min(1, before + (want ? dt / weapon.spinUp : -dt / weapon.spinDown)));
  if (want && before < 0.05) playSound("shredderSpin", actor);
}

// Пулемёт остывает, когда не стреляет (после короткой паузы).
function coolBarrels(actor, heat, dt) {
  if (actor.heatDelay > 0) {
    actor.heatDelay = Math.max(0, actor.heatDelay - dt);
    return;
  }
  actor.heat = Math.max(0, (actor.heat || 0) - heat.cool * dt);
  if (actor.heat < 0.7) actor.overheatWarned = false;
}

// Выстрел греет пулемёт; раскалённый (100%) — каждый выстрел бьёт по своему танку.
function heatBarrels(actor, heat) {
  const before = actor.heat || 0;
  actor.heat = Math.min(1, before + heat.perShot);
  actor.heatDelay = heat.coolDelay;
  if (actor.heat < 1) return;
  if (!actor.overheatWarned) {
    actor.overheatWarned = true;
    playSound("overheat", actor);
    if (isViewer(actor)) announce(TEXT.combat["heatBarrels.1"], actor);
  }
  damageActor(actor, heat.damage, null, null, 0, true);
  actor.hitFlash = 0; // без белой вспышки на каждый выстрел
}

// Пауза между выстрелами: у пулемёта зависит от раскрутки стволов.
function shotInterval(weapon, actor) {
  if (!weapon.spin) return weapon.interval;
  const k = Math.max(0, Math.min(1, (actor.spin - weapon.spinFire) / (1 - weapon.spinFire)));
  return weapon.interval + (weapon.fastInterval - weapon.interval) * k;
}

function damageMultiplier(actor) {
  if (actor.mirage) return 0; // мираж (DLC «Защитница Пустошей»): стреляет, но не ранит
  return actor.buffs.quad > 0 ? 4 : actor.buffs.damage > 0 ? 2 : 1;
}

// Выпадение «Урон ×4» (DLC «Защитница Пустошей»): бонус лежит на месте подбитого врага life секунд (последние
// BLINK — мигает), взять его может только отряд; действует time секунд
export const QUAD = { chance: 0.12, time: 6, life: 10, blink: 3 };
export function dropQuad(x, y, layer = 0) {
  game.pickups.push({ x, y, type: "quad", active: true, timer: 0, radius: PICKUP_RADIUS, layer, drop: true, expires: game.elapsed + QUAD.life });
  pickupBurst(x, y, PICKUPS.quad.color);
}

function afterShot(actor) {
  const weapon = weaponOf(actor);
  actor.lastShotAt = game.elapsed; // невидимка (ассасин, js/minibosses.js) после выстрела виден ещё 3 с
  if (weapon.heat) heatBarrels(actor, weapon.heat);
  else actor.ammo -= 1;
  // Задержка бота нужна, чтобы он не стрелял идеально; пулемёту хватит её малой доли, иначе он не раскрутится.
  const botDelay = actor.isBot ? actor.ai.fireDelay * (0.5 + Math.random()) * (weapon.spin ? 0.12 : 1) : 0;
  actor.shotTimer = shotInterval(weapon, actor) + botDelay;
  actor.recoil = 1;
  if (actor.invulnerable > 0) actor.invulnerable = 0;
}

// Враги, к которым можно довернуть снаряд: в пределах дальности, на виду и не в дыму
function assistTargets(actor, range) {
  return [...game.actors.filter((target) => target.team !== actor.team && target.kind !== "mine" && !airborne(target) &&
    !(target.bossState && ["hidden", "dying"].includes(target.bossState.mode))), ...liveGuardian(), ...hittableGadgets(actor.team)]
    .filter((target) => target.alive !== false && Math.hypot(target.x - actor.x, target.y - actor.y) <= range + (target.radius || 0) &&
      !hiddenBySmoke(target, actor) && hasLineOfFire(actor, target));
}

// Куда летит снаряд: ботам — точно по башне, человеку — с лёгким доворотом (js/aim-assist.js). Навесные мины
// бьют в точку, а самонаводящиеся ракеты доворачивают сами.
function shotAngle(actor, weapon) {
  const angle = Math.atan2(actor.aimY, actor.aimX);
  if (!actor.human || weapon.lob || weapon.homing) return angle;
  // У луча «Рельсотрона» нет скорости полёта — он бьёт сразу, без упреждения
  return bendAngle(angle, actor, assistTargets(actor, weapon.range * reachBonus(actor)), weapon.speed || Infinity, BEND_ANGLE);
}

function fireProjectile(actor) {
  const weapon = weaponOf(actor);
  const baseAngle = shotAngle(actor, weapon) + (Math.random() * 2 - 1) * weapon.spread;
  let side = 0;
  if (weapon.twin) {
    actor.barrelSide = actor.barrelSide === 1 ? -1 : 1;
    side = actor.barrelSide * 6 * actor.scale;
  }
  const tip = actor.radius + 14 * actor.scale;
  const x = actor.x + actor.aimX * tip - actor.aimY * side;
  const y = actor.y + actor.aimY * tip + actor.aimX * side;
  if (!weapon.lob && isShotBlocked(x, y, 1)) {
    afterShot(actor);
    sparks(x, y, "#ffe3a0", 3);
    // Стрелял в упор — ствол уже внутри: снаряд попадает в то, во что уткнулся (ящик, чужая постройка)
    const target = weapon.snow ? null : getObstacleCollision(x, y, 1, true);
    if (target) damageCover(target, weapon.coverDamage * (weapon.pellets || 1) * damageMultiplier(actor), x, y, actor, actor.team);
    return;
  }
  const multiplier = damageMultiplier(actor);
  const common = {
    damage: weapon.damage * multiplier,
    coverDamage: weapon.coverDamage * multiplier,
    knockback: weapon.knockback,
    radius: weapon.radius,
    owner: actor,
    team: actor.team,
    palette: actor.palette,
    boosted: multiplier > 1
  };
  if (weapon.lob) {
    // Миномёт: летит навесом в точку прицела (не ближе minRange и не дальше range), стены не мешают.
    const aimDistance = Math.hypot(actor.controls.aimX - actor.x, actor.controls.aimY - actor.y);
    const reach = weapon.range * reachBonus(actor);
    const distance = Math.max(weapon.minRange, Math.min(reach, aimDistance || reach));
    const targetX = actor.x + Math.cos(baseAngle) * distance;
    const targetY = actor.y + Math.sin(baseAngle) * distance;
    game.bullets.push({
      ...common, kind: "shell", lob: true, x, y, startX: x, startY: y, targetX, targetY, age: 0, flight: weapon.flightTime,
      vx: (targetX - x) / weapon.flightTime, vy: (targetY - y) / weapon.flightTime, range: Infinity,
      splash: weapon.splash, splashEdge: weapon.splashEdge * multiplier
    });
  } else {
    const count = weapon.pellets || 1;
    for (let index = 0; index < count; index += 1) {
      const fan = count > 1 ? (index / (count - 1) * 2 - 1) * weapon.pelletSpread + (Math.random() * 2 - 1) * 0.03 : 0;
      const angle = baseAngle + fan;
      // Танк едет вперёд за снарядом — снаряд летит на столько же дальше: от танка дальность та же, что стоя
      const forward = Math.max(0, (actor.velX || 0) * Math.cos(angle) + (actor.velY || 0) * Math.sin(angle));
      // за время полёта танк проезжает forward / speed доли пути снаряда: R' − R'·v/s = R
      const reach = weapon.range * reachBonus(actor) / (1 - Math.min(0.5, forward / weapon.speed));
      const bullet = {
        ...common, x, y,
        vx: Math.cos(angle) * weapon.speed,
        vy: Math.sin(angle) * weapon.speed,
        range: reach,
        maxRange: reach
      };
      if (weapon.pellets) bullet.kind = "pellet";
      if (weapon.tracer) bullet.kind = "tracer";
      if (weapon.snow) bullet.kind = "snow"; // снежок (уровень «Снежки»): белый комок, рассыпается при попадании
      if (weapon.falloff) bullet.falloff = weapon.falloff;
      if (weapon.bounces) Object.assign(bullet, {
        kind: "bouncer", bounces: weapon.bounces, bounceBonus: weapon.bounceBonus * multiplier, selfDamage: weapon.selfDamage
      });
      if (weapon.homing) Object.assign(bullet, {
        kind: "rocket", homing: true, age: 0, seekDelay: weapon.seekDelay, seekCone: weapon.seekCone,
        turnRate: weapon.turnRate, maxSpeed: weapon.maxSpeed, acceleration: weapon.acceleration, seekTarget: null
      });
      game.bullets.push(bullet);
    }
  }
  muzzleFlash(x, y, baseAngle, weapon.twin ? 0.7 : weapon.tracer ? 0.55 : weapon.pellets ? 1.4 : 1);
  afterShot(actor);
  playSound(weapon.sound, actor);
  if (isViewer(actor)) shakeScreen(weapon.twin ? 1.5 : weapon.tracer ? 0.8 : weapon.pellets || weapon.lob ? 5 : 3);
}

// --- Огнемёт: каждый тик бьёт всех врагов в конусе, кого видно, и поджигает ---
function fireFlame(actor) {
  const weapon = weaponOf(actor);
  const multiplier = damageMultiplier(actor);
  const angle = Math.atan2(actor.aimY, actor.aimX);
  const tip = actor.radius + 14 * actor.scale;
  const originX = actor.x + actor.aimX * tip;
  const originY = actor.y + actor.aimY * tip;
  // До стены огонь не дальше, чем видно по оси конуса
  const range = weapon.range * reachBonus(actor);
  const ray = castRay(originX, originY, actor.aimX, actor.aimY, range, tierOf(actor));
  if (ray.obstacle && ray.obstacle.destructible) {
    damageCover(ray.obstacle, weapon.coverDamage * multiplier, originX + actor.aimX * ray.distance, originY + actor.aimY * ray.distance,
      actor, actor.team, true);
  }
  for (const target of [...game.actors, ...hittableGadgets(actor.team), ...liveGuardian()]) {
    if (!target.alive || target.team === actor.team || airborne(target)) continue;
    const dx = target.x - originX;
    const dy = target.y - originY;
    const distance = Math.hypot(dx, dy);
    if (distance > range + target.radius) continue;
    const width = distance > target.radius ? Math.asin(target.radius / distance) : Math.PI;
    const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - angle), Math.cos(Math.atan2(dy, dx) - angle)));
    if (diff > weapon.cone + width) continue;
    if (!hasLineOfFire(actor, target)) continue;
    if (target.gadget) {
      damageGadget(target, weapon.damage * multiplier);
      continue;
    }
    if (target === game.guardian) {
      damageGuardian(weapon.damage * multiplier, actor);
      continue;
    }
    damageActor(target, weapon.damage * multiplier, actor, null, 0, true);
    target.burnTimer = weapon.burnTime;
    target.burnDps = weapon.burnDps * multiplier;
    target.burnSource = actor;
  }
  // Языки пламени — только картинка
  const reach = Math.min(range, ray.distance + 20);
  flameBurst(originX, originY, angle, reach, weapon.cone, actor.velX || 0, actor.velY || 0);
  afterShot(actor);
  actor.recoil = 0.25;
  playSound(weapon.sound, actor);
}

// Страж свободного боя — не танк (game.guardian), его надо добавлять в цели отдельно.
const liveGuardian = () => (game.guardian && game.guardian.alive ? [game.guardian] : []);

// --- Тесла: мгновенный разряд в ближайшего врага и перескок ещё на двоих ---
// sector — половина угла перед башней, где луч берёт врага; своих («Медик» чинит) берёт с любой стороны
function teslaTarget(from, candidates, range, aimAngle, sector = BEAM_SECTOR) {
  let best = null;
  let bestScore = Infinity;
  for (const target of candidates) {
    const distance = Math.hypot(target.x - from.x, target.y - from.y);
    if (distance > range + target.radius) continue;
    const friend = target.team === from.team && !target.gadget;
    if (aimAngle !== undefined && !friend && !inSector(from, target, aimAngle, sector)) continue;
    if (!hasLineOfFire(from, target)) continue;
    // Первая цель — ближайшая к линии прицела, дальше — просто ближайшая
    let score = distance;
    if (aimAngle !== undefined) {
      const angle = Math.atan2(target.y - from.y, target.x - from.x);
      score += Math.abs(Math.atan2(Math.sin(angle - aimAngle), Math.cos(angle - aimAngle))) * 260;
    }
    if (score < bestScore) {
      best = target;
      bestScore = score;
    }
  }
  return best;
}

// Ремонтный луч: одна цель у линии прицела. Свой — чиним, чужой — бьём, никого — луч в пустоту.
// Кого лечит луч: свои танки, турели, здания и грузовики. Боссов, их генераторы, дронов и цели доп. заданий — нет.
const UNHEALABLE = new Set(["drone", "boss", "fort", "queen", "sleigh", "wagon", "forge", "generator", "pillar"]);
export function menderPatients(actor) {
  return game.actors.filter((target) => target.alive && target !== actor && target.team === actor.team && !target.gadget &&
    target.maxHealth > 0 && target.health < target.maxHealth && !UNHEALABLE.has(target.kind) && !target.side && target !== game.boss);
}

function fireMender(actor) {
  const weapon = weaponOf(actor);
  const tip = actor.radius + 14 * actor.scale;
  const originX = actor.x + actor.aimX * tip;
  const originY = actor.y + actor.aimY * tip;
  const reach = weapon.range * reachBonus(actor);
  const enemies = [...game.actors.filter((target) => target.alive && target.team !== actor.team), ...hittableGadgets(actor.team), ...liveGuardian()];
  const target = teslaTarget(actor, [...menderPatients(actor), ...enemies], reach, Math.atan2(actor.aimY, actor.aimX));
  if (target && target.team === actor.team && !target.gadget) {
    const amount = weapon.heal * (actor.buffs.damage > 0 ? 1.5 : 1);
    target.health = Math.min(target.maxHealth, target.health + amount);
    healBeam(originX, originY, target.x, target.y, "#7dffb0");
    floatText(target.x, target.y - (target.radius || 20) - 12, "+" + amount, "#7dffb0");
    sparks(target.x, target.y, "#b8ffd6", 5, 120);
    playSound("droneHeal", actor);
  } else if (target) {
    const damage = weapon.damage * damageMultiplier(actor);
    const length = Math.hypot(target.x - actor.x, target.y - actor.y) || 1;
    healBeam(originX, originY, target.x, target.y, "#ff8f7a");
    if (target.gadget) damageGadget(target, damage);
    else if (target === game.guardian) damageGuardian(damage, actor);
    else damageActor(target, damage, actor, { x: (target.x - actor.x) / length, y: (target.y - actor.y) / length }, weapon.knockback);
    sparks(target.x, target.y, "#ffc2b5", 5, 150);
    playSound("teslaZap", actor);
    // Луч тянет силу из врага: свой танк немного чинится (не от дронов и приманок; с усилением урона — в 1.5 раза)
    if (!target.gadget && actor.alive && actor.health < actor.maxHealth) {
      const leech = weapon.leech * (actor.buffs.damage > 0 ? 1.5 : 1);
      actor.health = Math.min(actor.maxHealth, actor.health + leech);
      floatText(actor.x, actor.y - (actor.radius || 20) - 12, "+" + Math.round(leech * 10) / 10, "#7dffb0");
    }
  } else {
    // Никого — луч в пустоту; упёрся в укрытие или объект (бочку, дом, дерево) — жжёт его
    const ray = castRay(originX, originY, actor.aimX, actor.aimY, reach, tierOf(actor));
    const distance = ray.obstacle ? ray.distance : Math.min(ray.distance, reach * 0.6);
    const endX = originX + actor.aimX * distance;
    const endY = originY + actor.aimY * distance;
    healBeam(originX, originY, endX, endY, ray.obstacle ? "#ff8f7a" : "#9fdcb8");
    if (ray.obstacle) damageCover(ray.obstacle, weapon.coverDamage * damageMultiplier(actor), endX, endY, actor, actor.team);
    else playSound("teslaFizzle", actor);
  }
  muzzleFlash(originX, originY, Math.atan2(actor.aimY, actor.aimX), 0.5);
  afterShot(actor);
}

// «Крестовик» (weapon.cross, DLC «Защитница Пустошей»): тот же разряд сразу в четыре стороны — крестом от прицела
function fireTesla(actor) {
  const weapon = weaponOf(actor);
  if (!weapon.cross) {
    teslaDischarge(actor, weapon, actor.aimX, actor.aimY);
    return;
  }
  let hits = 0;
  for (let index = 0; index < 4; index += 1) {
    const angle = Math.atan2(actor.aimY, actor.aimX) + index * Math.PI / 2;
    hits += teslaDischarge(actor, weapon, Math.cos(angle), Math.sin(angle), true);
  }
  afterShot(actor);
  playSound(hits ? weapon.sound : "teslaFizzle", actor);
  if (isViewer(actor)) shakeScreen(hits ? 4 : 1);
}

// Один разряд по направлению (aimX, aimY); вернёт, скольких задел. inBurst — часть залпа «Крестовика» (звук и
// отдача — один раз на залп)
function teslaDischarge(actor, weapon, aimX, aimY, inBurst = false) {
  const multiplier = damageMultiplier(actor);
  const tip = actor.radius + 14 * actor.scale;
  const originX = actor.x + aimX * tip;
  const originY = actor.y + aimY * tip;
  const enemies = [...game.actors.filter((target) => target.alive && target.team !== actor.team), ...hittableGadgets(actor.team), ...liveGuardian()];
  const hit = [];
  let from = actor;
  let target = teslaTarget(actor, enemies, weapon.range * reachBonus(actor), Math.atan2(aimY, aimX),
    weapon.cross ? CROSS_SECTOR : BEAM_SECTOR);
  let startX = originX;
  let startY = originY;
  while (target && hit.length < weapon.chainDamage.length) {
    hit.push(target);
    const damage = weapon.chainDamage[hit.length - 1] * multiplier;
    const direction = { x: (target.x - from.x) / (Math.hypot(target.x - from.x, target.y - from.y) || 1),
      y: (target.y - from.y) / (Math.hypot(target.x - from.x, target.y - from.y) || 1) };
    teslaArc(startX, startY, target.x, target.y, actor.palette);
    if (target.gadget) damageGadget(target, damage);
    else if (target === game.guardian) damageGuardian(damage, actor);
    else {
      damageActor(target, damage, actor, direction, weapon.knockback);
      target.slowTimer = weapon.slowTime;
      target.slowAmount = weapon.slow;
    }
    sparks(target.x, target.y, "#bff4ff", 6, 180);
    from = target;
    startX = target.x;
    startY = target.y;
    target = teslaTarget(from, enemies.filter((candidate) => !hit.includes(candidate)), weapon.jump);
  }
  if (!hit.length) {
    // Никого рядом — разряд в пустоту (заряд всё равно тратится); упёрся в укрытие или объект — бьёт в него
    const reach = weapon.range * reachBonus(actor);
    const ray = castRay(originX, originY, aimX, aimY, reach, tierOf(actor));
    const distance = ray.obstacle ? ray.distance : Math.min(ray.distance, reach * 0.6);
    const endX = originX + aimX * distance;
    const endY = originY + aimY * distance;
    teslaArc(originX, originY, endX, endY, actor.palette, ray.obstacle ? 0.18 : 0.12);
    sparks(endX, endY, "#bff4ff", 4, 120);
    if (ray.obstacle) damageCover(ray.obstacle, weapon.coverDamage * multiplier, endX, endY, actor, actor.team);
  }
  muzzleFlash(originX, originY, Math.atan2(aimY, aimX), 0.8);
  if (inBurst) return hit.length;
  afterShot(actor);
  playSound(hit.length ? weapon.sound : "teslaFizzle", actor);
  if (isViewer(actor)) shakeScreen(hit.length ? 3 : 1);
  return hit.length;
}

// Мина навесом в точку: для босса кампании (у игроков — миномёт в fireProjectile).
export function spawnShell(actor, targetX, targetY, { damage = 2, splashEdge = 0.8, splash = 70, flight = 1.2, coverDamage = 2, knockback = 12, firework = false } = {}) {
  const x = actor.x;
  const y = actor.y;
  game.bullets.push({
    kind: "shell", lob: true, x, y, startX: x, startY: y, targetX, targetY, age: 0, flight,
    vx: (targetX - x) / flight, vy: (targetY - y) / flight, range: Infinity,
    damage, splashEdge, splash, coverDamage, knockback, radius: 8, firework,
    owner: actor, team: actor.team, palette: actor.palette, boosted: false
  });
}

// Снаряд с произвольными параметрами: для босса и особых врагов кампании.
// extra — дополнительные поля снаряда (kind: "tracer" | "rocket" | "slag", параметры наведения ракеты).
export function spawnBullet(actor, angle, { speed = 420, damage = 1, range = 700, radius = 6, coverDamage = 1, knockback = 6 } = {}, extra = null) {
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
    boosted: false,
    ...(extra || {})
  });
  muzzleFlash(x, y, angle, radius / 5);
}

function damageCover(obstacle, amount, x, y, attacker, team, quiet = false) {
  // Стена здания: урон идёт самому зданию, если оно чужое.
  if (obstacle.owner) {
    if (obstacle.owner.team !== team) damageActor(obstacle.owner, amount, attacker, null, 0, quiet);
    else if (!quiet) sparks(x, y, "#d9e2e0", 2, 100);
    return;
  }
  if (!obstacle.destructible) {
    if (!quiet) sparks(x, y, "#d9e2e0", 3, 120);
    return;
  }
  if (obstacle.fell) {
    damageFell(obstacle, amount, x, y, quiet);
    return;
  }
  // Рубильник прессов (F1): прессы группы стоят BREAKER.time секунд; снова — через BREAKER.cooldown после запуска
  if (obstacle.kind === "breaker") {
    if (!quiet) sparks(x, y, "#d9e2e0", 3, 120);
    const now = game.elapsed;
    const pause = game.pressPause;
    if (pause && now < pause.until + BREAKER.cooldown) return;
    game.pressPause = { group: obstacle.group, at: now, until: now + BREAKER.time, before: pause ? pause.before + (pause.until - pause.at) : 0 };
    sparks(x, y, "#8fd8ff", 14, 220);
    playSound("pressStop", { x, y });
    if (game.mission) game.mission.events.add("breaker");
    return;
  }
  // Рычаг стрелки (D2): попадание переводит стрелку — один раз, сам рычаг остаётся (прочность не тратится: у гостя
  // он в списке укрытий снимка, covers)
  if (obstacle.kind === "railSwitch") {
    if (!quiet) sparks(x, y, "#d9e2e0", 3, 120);
    if (!game.railSwitch) {
      game.railSwitch = { thrownAt: game.elapsed, usedAt: null };
      sparks(x, y, "#ffd36b", 10, 180);
      playSound("gateOpen", { x, y });
      if (game.mission) game.mission.events.add("switchThrown");
    }
    return;
  }
  // Вагонетка (G2): попадание толкает её по рельсам
  if (obstacle.cart) {
    removeObstacle(obstacle);
    startCart(obstacle.cart, attacker);
    return;
  }
  obstacle.health = Math.max(0, obstacle.health - amount);
  obstacle.hitAt = game.elapsed; // дом или дерево вздрагивает (render.js)
  const colors = BREAK_COLORS[obstacle.kind];
  if (!quiet) sparks(x, y, colors ? colors[0] : "#d9825f", 4, 140);
  if (obstacle.health <= 0) {
    removeObstacle(obstacle);
    leaveDebris(obstacle);
    const cx = obstacle.x + obstacle.w / 2;
    const cy = obstacle.y + obstacle.h / 2;
    const big = obstacle.kind === "house";
    sparks(cx, cy, colors ? colors[1] : "#a4543d", big ? 26 : 14, big ? 280 : 220);
    if (colors) sparks(cx, cy, colors[0], big ? 18 : 10, big ? 240 : 180);
    if (big) shakeScreen(6, { x: cx, y: cy });
    playSound("coverBreak", { x, y });
    // Бочка с топливом (UPDATE.md, U1) — взрывается по площади
    // Ларёк с фейерверками (Y1) — тот же взрыв, только разноцветный салют
    if (obstacle.explosive) (obstacle.kind === "fireworks" ? fireworkBlast : fuelBlast)(cx, cy, attacker);
    // Штабель брёвен (UPDATE.md, L2) — брёвна раскатываются поперёк дороги
    if (obstacle.roll) rollLogs(obstacle, attacker);
    // Снежный козырёк (V1, «Перевал») — сходит лавиной
    if (obstacle.avalanche) startAvalanche(obstacle, attacker);
    // Завал (T3) разбит — событие миссии
    if (obstacle.event && game.mission) game.mission.events.add(obstacle.event);
  } else if (!quiet) {
    playSound("coverHit", { x, y });
  }
}

function fireBeam(actor) {
  const weapon = weaponOf(actor);
  if (!actor.alive || actor.ammo <= 0) return;
  const angle = shotAngle(actor, weapon);
  const directionX = Math.cos(angle);
  const directionY = Math.sin(angle);
  const tip = actor.radius + 14 * actor.scale;
  const originX = actor.x + directionX * tip;
  const originY = actor.y + directionY * tip;
  const ray = castRay(originX, originY, directionX, directionY, weapon.range * reachBonus(actor), tierOf(actor));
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
    // Ярусы (js/heights.js): луч с моста не задевает тех, кто под ним
    if (upperOf() && !hasLineOfFire(actor, target)) return;
    if (hitDistance <= ray.distance) hits.push({ target, kind, distance: hitDistance });
  };
  for (const target of game.actors) {
    if (target !== actor && target.alive && target.team !== actor.team) consider(target, "actor");
  }
  if (game.guardian && game.guardian.alive) consider(game.guardian, "guardian");
  for (const gadget of hittableGadgets(actor.team)) consider(gadget, "gadget");
  hits.sort((left, right) => left.distance - right.distance);
  hits.slice(0, weapon.pierce).forEach((hit, index) => {
    const damage = weapon.damage * multiplier * (index === 0 ? 1 : 0.5);
    const direction = { x: directionX, y: directionY };
    if (hit.kind === "actor") damageActor(hit.target, damage, actor, direction, weapon.knockback);
    else if (hit.kind === "gadget") damageGadget(hit.target, damage);
    else damageGuardian(damage, actor);
  });

  game.beams.push({ startX: originX, startY: originY, endX, endY, life: 0.18, maxLife: 0.18, palette: actor.palette });
  recordEvent(["beam", Math.round(originX), Math.round(originY), Math.round(endX), Math.round(endY), PALETTE.indexOf(actor.palette)]);
  sparks(endX, endY, "#c8faff", 8, 200);
  muzzleFlash(originX, originY, Math.atan2(directionY, directionX), 1.4);
  afterShot(actor);
  playSound("railFire", actor);
  shakeScreen(isViewer(actor) ? 7 : 4, actor);
}

// Взрыв по площади (мина миномёта, мина-модуль): в центре damage, на краю edge, ящики в радиусе ломаются.
export function blastDamage(x, y, { splash, damage, edge, owner, team, knockback = 0, coverDamage = 1 }) {
  for (const gadget of hittableGadgets(team)) {
    if (Math.hypot(gadget.x - x, gadget.y - y) - gadget.radius <= splash) damageGadget(gadget, damage);
  }
  for (const target of game.actors) {
    if (!target.alive || target.team === team || airborne(target)) continue;
    const distance = Math.max(0, Math.hypot(target.x - x, target.y - y) - target.radius);
    if (distance > splash) continue;
    const t = distance / splash;
    const length = Math.hypot(target.x - x, target.y - y) || 1;
    damageActor(target, damage + (edge - damage) * t, owner, { x: (target.x - x) / length, y: (target.y - y) / length }, knockback * (1 - t));
  }
  const guardian = game.guardian;
  if (guardian && guardian.alive && Math.hypot(guardian.x - x, guardian.y - y) < splash + guardian.radius) {
    damageGuardian(edge, owner);
  }
  for (const obstacle of game.obstacles.slice()) {
    if (!obstacle.destructible && !obstacle.owner) continue;
    const nearestX = Math.max(obstacle.x, Math.min(x, obstacle.x + obstacle.w));
    const nearestY = Math.max(obstacle.y, Math.min(y, obstacle.y + obstacle.h));
    if (Math.hypot(nearestX - x, nearestY - y) <= splash * 0.8) damageCover(obstacle, coverDamage, nearestX, nearestY, owner, team);
  }
}

// Взрыв бочки с топливом на карте или цистерны из доп. задания «диверсия» (UPDATE.md, U1).
// Бьёт только врагов отряда (как будто взрыв — свой, team 0): ловушку можно обратить против врага, но не против себя,
// кто бы ни попал в бочку. Укрытия рядом ломаются, соседние бочки взрываются цепочкой. Сбитые взрывом враги
// засчитываются тому из отряда, кто поджёг (иначе — никому).
export const FUEL_BLAST = { splash: 130, damage: 6, edge: 2, knockback: 40, coverDamage: 2 };
export function fuelBlast(x, y, attacker, scale = 1) {
  explosion(x, y, "#ff8a3d", 1.25 * scale);
  shakeScreen(6 * scale, { x, y });
  playSound("barrelBlast", { x, y });
  const owner = attacker && attacker.team === 0 && game.actors.includes(attacker) ? attacker : null;
  blastDamage(x, y, { ...FUEL_BLAST, splash: FUEL_BLAST.splash * scale, owner, team: 0 });
}

// Штабель брёвен (UPDATE.md, L2): кто бы ни сбил крепление, брёвна катятся полосой в сторону roll { dx, dy }
// (одно из четырёх направлений) на length пикселей. Врагов на полосе бьют и отбрасывают, своих только
// выталкивают с полосы. Потом брёвна time секунд лежат поперёк дороги (препятствие logJam) — враги ищут объезд.
export const BREAKER = { time: 10, cooldown: 3 };
export const LOG_ROLL = { damage: 5, knockback: 70, band: 64 };
export function rollLogs(pile, attacker) {
  const { dx, dy, length = 200, time = 20 } = pile.roll;
  const cx = pile.x + pile.w / 2;
  const cy = pile.y + pile.h / 2;
  const half = LOG_ROLL.band / 2;
  // Полоса начинается от задней стенки штабеля — место самого штабеля тоже закрыто, щели нет
  const startX = cx - dx * pile.w / 2;
  const startY = cy - dy * pile.h / 2;
  const span = length + (dx ? pile.w : pile.h);
  const endX = startX + dx * span;
  const endY = startY + dy * span;
  const jam = dx
    ? { x: Math.min(startX, endX), y: cy - half, w: span, h: LOG_ROLL.band }
    : { x: cx - half, y: Math.min(startY, endY), w: LOG_ROLL.band, h: span };
  Object.assign(jam, { kind: "logJam", temp: true, id: "jam-" + pile.id, dx, dy, rolledAt: game.elapsed, until: game.elapsed + time });
  const owner = attacker && attacker.team === 0 && game.actors.includes(attacker) ? attacker : null;
  for (const actor of game.actors) {
    if (!actor.alive || airborne(actor)) continue;
    const r = actor.radius || 18;
    if (actor.x < jam.x - r || actor.x > jam.x + jam.w + r || actor.y < jam.y - r || actor.y > jam.y + jam.h + r) continue;
    if (actor.team !== 0) damageActor(actor, LOG_ROLL.damage, owner, { x: dx, y: dy }, LOG_ROLL.knockback);
    // С полосы — к ближнему длинному краю, чтобы никто не застрял в брёвнах (склад и турели не двигаются)
    if (actor.immovable) continue;
    if (dx) actor.y = actor.y < cy ? jam.y - r - 2 : jam.y + jam.h + r + 2;
    else actor.x = actor.x < cx ? jam.x - r - 2 : jam.x + jam.w + r + 2;
  }
  game.obstacles.push(jam);
  game.obstacleVersion += 1;
  for (let index = 0; index <= 4; index += 1) {
    sparks(startX + dx * span * index / 4, startY + dy * span * index / 4, "#8a5a2e", 8, 220);
  }
  shakeScreen(5, { x: cx, y: cy });
  playSound("logRoll", { x: cx, y: cy });
}

// Лавина (UPDATE.md, V1): сбитый снежный козырёк (kind "cornice") сходит вниз за AVALANCHE.time с полосой — от
// ширины w0 у козырька (y0) до w2 внизу (y2). Враги, которых накрыл фронт, получают урон, отлетают вниз и стоят
// оглушённые; своих лавина не трогает — это помощь, а не угроза. Потом на её месте сугроб pile (js/terrain.js).
// game.avalanches — у гостя из снимка (netplay.js, av; форма — из козырька карты)
export const AVALANCHE = { time: 1.2, damage: 4, stun: 2.5, knockback: 90 };
export function avalancheFront(avalanche, time) {
  const t = Math.max(0, Math.min(1, (time - avalanche.at) / AVALANCHE.time));
  return avalanche.y0 + (avalanche.y2 - avalanche.y0) * (1 - (1 - t) ** 2);
}
export function avalancheHalf(avalanche, y) {
  const t = Math.max(0, Math.min(1, (y - avalanche.y0) / (avalanche.y2 - avalanche.y0)));
  return (avalanche.w0 + (avalanche.w2 - avalanche.w0) * t) / 2;
}
export function startAvalanche(cornice, attacker) {
  if (game.avalanches.some((avalanche) => avalanche.id === cornice.id)) return;
  const owner = attacker && attacker.team === 0 && game.actors.includes(attacker) ? attacker : null;
  const avalanche = { id: cornice.id, at: game.elapsed, ...cornice.avalanche, owner, hit: new Set() };
  game.avalanches.push(avalanche);
  shakeScreen(9, { x: avalanche.cx, y: avalanche.y0 });
  playSound("avalanche", { x: avalanche.cx, y: (avalanche.y0 + avalanche.y2) / 2 });
  sparks(avalanche.cx, avalanche.y0, "#ffffff", 30, 260);
  if (game.mission) game.mission.events.add("avalanche");
}

function updateAvalanches() {
  for (const avalanche of game.avalanches) {
    const age = game.elapsed - avalanche.at;
    if (!avalanche.hit || age > AVALANCHE.time + AVALANCHE.stun + 1) continue;
    // Оглушение кончилось — звёздочки гаснут
    for (const actor of avalanche.hit) if (actor.avalancheStunned && !(actor.stunTimer > 0)) {
      actor.avalancheStunned = false;
      actor.stunned = false;
    }
    if (age > AVALANCHE.time) continue;
    const front = avalancheFront(avalanche, game.elapsed);
    for (const actor of game.actors) {
      if (!actor.alive || actor.team !== 1 || airborne(actor) || avalanche.hit.has(actor)) continue;
      if (actor.y > front + actor.radius || actor.y < avalanche.y0 - 40) continue;
      if (Math.abs(actor.x - avalanche.cx) > avalancheHalf(avalanche, actor.y) + actor.radius) continue;
      avalanche.hit.add(actor);
      sparks(actor.x, actor.y, "#ffffff", 14, 220);
      damageActor(actor, AVALANCHE.damage, avalanche.owner, { x: 0, y: 1 }, AVALANCHE.knockback);
      if (!actor.alive) continue;
      actor.stunTimer = Math.max(actor.stunTimer || 0, AVALANCHE.stun);
      actor.stunned = true;
      actor.avalancheStunned = true;
    }
  }
}

// Раскатанные брёвна лежат своё время, потом их «растаскивают» — дорога снова открыта (только у хоста)
export function updateLogJams() {
  const done = game.obstacles.filter((obstacle) => obstacle.kind === "logJam" && game.elapsed >= obstacle.until);
  for (const jam of done) {
    removeObstacle(jam);
    sparks(jam.x + jam.w / 2, jam.y + jam.h / 2, "#8a5a2e", 12, 200);
  }
  updateTrains();
  if (game.avalanches.length) updateAvalanches();
  if (game.fellTrees.length) landFells();
  if (game.carts.length) updateCarts();
  // Оглушённые аркой (W2) приходят в себя — звёздочки гаснут
  if (game.archFalls.length || game.fellTrees.length) {
    for (const actor of game.actors) if (actor.archStunned && !(actor.stunTimer > 0)) {
      actor.archStunned = false;
      actor.stunned = false;
    }
  }
}

// Стальной заслон (UPDATE.md, K2, «Заводоуправление»): Кронверк опускает его на въезд во двор. Препятствие
// shutter — временное (temp: у гостя из снимка lj), пули не пропускает и не ломается — смять его может только
// таран врага с разгона (factory-foes.js: таран оглушён надолго). Кто стоял под заслоном — выталкивает в сторону
export const SHUTTER = { drop: 0.5, ramStun: 5 };
export function dropShutter({ id, x, y, w, h }) {
  const shutter = { kind: "shutter", temp: true, id: "shutter-" + id, x, y, w, h, dx: 0, dy: 0, rolledAt: game.elapsed, until: Infinity };
  clearStrip(shutter, w >= h, 0, null, null);
  game.obstacles.push(shutter);
  game.obstacleVersion += 1;
  shakeScreen(5, { x: x + w / 2, y: y + h / 2 });
  playSound("shutterDrop", { x: x + w / 2, y: y + h / 2 });
}

// Каменная арка (UPDATE.md, W2, «Каньон Ветров»): ветер валит арку над ущельем (действие волны arch). Арка — из
// карты (map.arches: { id, x1, y1, x2, y2 } — концы лежат на скалах); падая, она ложится цепочкой глыб от конца до
// конца и перекрывает ущелье. Врагов под ней бьёт и оглушает, своих только отталкивает. Глыбы — временные препятствия
// (у гостя — из снимка lj), их можно расстрелять (прочность ARCH.health). cut { x, y, r } — где ждёт отрезанная засада:
// враги в этом круге за линией арки засыпаны (иначе они стояли бы за глыбами и отвлекали ботов и игрока).
// game.archFalls — у гостя из снимка (af)
export const ARCH = { fall: 0.8, damage: 3, stun: 2, health: 5, step: 55, size: 110 };
export function dropArch(id) {
  const arch = (game.map.arches || []).find((candidate) => candidate.id === id);
  if (!arch || game.archFalls.some((fall) => fall.id === id)) return;
  game.archFalls.push({ id, at: game.elapsed });
  const dx = arch.x2 - arch.x1;
  const dy = arch.y2 - arch.y1;
  const length = Math.hypot(dx, dy);
  const nx = -dy / length;
  const ny = dx / length;
  const count = Math.ceil(length / ARCH.step);
  const half = ARCH.size / 2;
  for (let index = 0; index <= count; index += 1) {
    const cx = arch.x1 + dx * index / count;
    const cy = arch.y1 + dy * index / count;
    game.obstacles.push({ kind: "rubble", temp: true, id: "arch-" + id + "-" + index, x: cx - half, y: cy - half, w: ARCH.size, h: ARCH.size,
      dx: 0, dy: 0, rolledAt: game.elapsed, until: Infinity, destructible: true, health: ARCH.health, maxHealth: ARCH.health });
  }
  // Кого накрыло — в сторону от линии арки (враги ещё и оглушены)
  for (const actor of game.actors) {
    if (!actor.alive || airborne(actor) || actor.immovable) continue;
    const along = ((actor.x - arch.x1) * dx + (actor.y - arch.y1) * dy) / length;
    const across = (actor.x - arch.x1) * nx + (actor.y - arch.y1) * ny;
    const reach = half * 1.42 + (actor.radius || 18) + 4;
    if (along < -half || along > length + half || Math.abs(across) > reach) continue;
    const side = across < 0 ? -1 : 1;
    actor.x += nx * (side * reach - across);
    actor.y += ny * (side * reach - across);
    if (actor.team !== 1) continue;
    damageActor(actor, ARCH.damage, null, { x: nx * side, y: ny * side }, 60);
    if (!actor.alive) continue;
    actor.stunTimer = Math.max(actor.stunTimer || 0, ARCH.stun);
    actor.stunned = true;
    actor.archStunned = true;
  }
  if (arch.cut) {
    const cutSide = Math.sign((arch.cut.x - arch.x1) * nx + (arch.cut.y - arch.y1) * ny);
    for (const actor of game.actors) {
      if (!actor.alive || actor.team !== 1 || Math.hypot(actor.x - arch.cut.x, actor.y - arch.cut.y) > arch.cut.r) continue;
      if (Math.sign((actor.x - arch.x1) * nx + (actor.y - arch.y1) * ny) !== cutSide) continue;
      sparks(actor.x, actor.y, "#d9a86a", 22, 240);
      killActor(actor, null);
    }
  }
  game.obstacleVersion += 1;
  for (let index = 0; index <= 6; index += 1) sparks(arch.x1 + dx * index / 6, arch.y1 + dy * index / 6, "#d9a86a", 12, 260);
  shakeScreen(12, { x: arch.x1 + dx / 2, y: arch.y1 + dy / 2 });
  playSound("archFall", { x: arch.x1 + dx / 2, y: arch.y1 + dy / 2 });
  if (game.mission) game.mission.events.add("arch");
}

// Завал из брёвен (UPDATE.md, T3, «Крепость на холме»): враг бросает брёвна поперёк моста (действие волны barricade).
// Временное препятствие barricade (у гостя — из снимка lj), ломается за health попаданий; разбили — событие event.
// Кто стоял на месте завала — выталкивает в сторону
export function placeBarricade({ id, x, y, w, h, health = 8, event }) {
  const jam = { kind: "barricade", temp: true, id: "barricade-" + id, x, y, w, h, dx: 0, dy: 0, rolledAt: game.elapsed, until: Infinity,
    destructible: true, health, maxHealth: health, event };
  clearStrip(jam, w >= h, 0, null, null);
  game.obstacles.push(jam);
  game.obstacleVersion += 1;
  const long = w >= h;
  for (let index = 0; index <= 3; index += 1) {
    sparks(long ? x + w * index / 3 : x + w / 2, long ? y + h / 2 : y + h * index / 3, "#8a5a2e", 10, 220);
  }
  shakeScreen(5, { x: x + w / 2, y: y + h / 2 });
  playSound("logRoll", { x: x + w / 2, y: y + h / 2 });
}

// Таран с разгона врезался в заслон — заслон смят (обломки — искры), событие миссии shutterBroken
export function breakShutter(shutter) {
  removeObstacle(shutter);
  const cx = shutter.x + shutter.w / 2;
  const cy = shutter.y + shutter.h / 2;
  for (let index = 0; index < 4; index += 1) sparks(cx, shutter.y + shutter.h * (index + 0.5) / 4, "#c9ced6", 10, 260);
  sparks(cx, cy, "#ffd36b", 18, 300);
  shakeScreen(10, { x: cx, y: cy });
  playSound("shutterBreak", { x: cx, y: cy });
  if (game.mission) game.mission.events.add("shutterBroken");
}

// Поваленное дерево (UPDATE.md, B1, «Обоз»): враг валит дерево карты поперёк дороги (действие волны fell).
// map.fells: { id, x, y — комель, angle — куда падает, length }. Ствол ложится цепочкой временных препятствий
// fellTree (у гостя — из снимка lj); прочность одна на всё дерево (game.fellTrees[].health, снимок fl): попадание
// в любой кусок бьёт всё дерево. Грузовик перед завалом стоит (campaign.js, fellBlocks). Кого накрыло — в сторону,
// врагам ещё урон и оглушение. Разбили — событие миссии fellCleared
export const FELL = { fall: 0.9, health: 6, step: 44, size: 54, damage: 3, stun: 2 };
export function fellTree(id) {
  const spec = (game.map.fells || []).find((candidate) => candidate.id === id);
  if (!spec || game.fellTrees.some((tree) => tree.id === id)) return;
  game.fellTrees.push({ id, at: game.elapsed, health: FELL.health, hitAt: -10 });
  const dx = Math.cos(spec.angle);
  const dy = Math.sin(spec.angle);
  const half = FELL.size / 2;
  const count = Math.ceil((spec.length - 30) / FELL.step);
  for (let index = 0; index <= count; index += 1) {
    const along = 30 + (spec.length - 30) * index / count;
    const cx = spec.x + dx * along;
    const cy = spec.y + dy * along;
    game.obstacles.push({ kind: "fellTree", temp: true, fell: id, id: "fell-" + id + "-" + index, x: cx - half, y: cy - half,
      w: FELL.size, h: FELL.size, dx: 0, dy: 0, rolledAt: game.elapsed, until: Infinity, destructible: true, health: FELL.health, maxHealth: FELL.health });
  }
  const nx = -dy;
  const ny = dx;
  for (const actor of game.actors) {
    if (!actor.alive || airborne(actor) || actor.immovable) continue;
    const along = (actor.x - spec.x) * dx + (actor.y - spec.y) * dy;
    const across = (actor.x - spec.x) * nx + (actor.y - spec.y) * ny;
    const reach = half * 1.42 + (actor.radius || 18) + 4;
    if (along < 0 || along > spec.length + half || Math.abs(across) > reach) continue;
    const side = across < 0 ? -1 : 1;
    actor.x += nx * (side * reach - across);
    actor.y += ny * (side * reach - across);
    if (actor.team !== 1) continue;
    damageActor(actor, FELL.damage, null, { x: nx * side, y: ny * side }, 60);
    if (!actor.alive) continue;
    actor.stunTimer = Math.max(actor.stunTimer || 0, FELL.stun);
    actor.stunned = true;
    actor.archStunned = true;
  }
  game.obstacleVersion += 1;
  const tipX = spec.x + dx * spec.length;
  const tipY = spec.y + dy * spec.length;
  playSound("treeFall", { x: tipX, y: tipY });
}

// Дерево упало (через FELL.fall после начала) — удар оземь: листья, пыль, тряска. Зовёт updateLogJams у хоста
function landFells() {
  for (const tree of game.fellTrees) {
    if (tree.landed || game.elapsed - tree.at < FELL.fall) continue;
    tree.landed = true;
    const spec = (game.map.fells || []).find((candidate) => candidate.id === tree.id);
    if (!spec) continue;
    for (let index = 1; index <= 5; index += 1) {
      const along = spec.length * index / 5;
      const x = spec.x + Math.cos(spec.angle) * along;
      const y = spec.y + Math.sin(spec.angle) * along;
      sparks(x, y, index > 2 ? "#4f9e63" : "#b9925f", 12, 230);
    }
    shakeScreen(9, { x: spec.x + Math.cos(spec.angle) * spec.length * 0.6, y: spec.y + Math.sin(spec.angle) * spec.length * 0.6 });
  }
}

// Попадание в поваленное дерево — урон всему дереву; прочность кончилась — убираются все куски ствола
function damageFell(obstacle, amount, x, y, quiet) {
  const tree = game.fellTrees.find((candidate) => candidate.id === obstacle.fell);
  if (!tree || tree.health <= 0) return;
  tree.health = Math.max(0, tree.health - amount);
  tree.hitAt = game.elapsed;
  if (!quiet) sparks(x, y, BREAK_COLORS.logPile[0], 5, 150);
  if (tree.health > 0) {
    if (!quiet) playSound("coverHit", { x, y });
    return;
  }
  const chunks = game.obstacles.filter((candidate) => candidate.fell === tree.id);
  game.obstacles = game.obstacles.filter((candidate) => candidate.fell !== tree.id);
  game.obstacleVersion += 1;
  for (const [index, chunk] of chunks.entries()) {
    const cx = chunk.x + chunk.w / 2;
    const cy = chunk.y + chunk.h / 2;
    sparks(cx, cy, BREAK_COLORS.logPile[1], 10, 220);
    sparks(cx, cy, index > chunks.length / 2 ? "#4f9e63" : BREAK_COLORS.logPile[0], 8, 200);
  }
  shakeScreen(5, { x, y });
  playSound("coverBreak", { x, y });
  if (game.mission) game.mission.events.add("fellCleared");
}

// Вагонетка (UPDATE.md, G2, «Рудник Глубокий»): map.carts [{ id, path }] — стоит в начале пути (временное препятствие
// cart, ставит действие волны cart); выстрел толкает её: разгоняется по рельсам (путь — точки path), сбивает врагов
// на пути (своих только отталкивает), в конце сходит с рельсов и взрывается (бьёт только врагов). Движение считается
// по времени от толчка — у гостя так же (game.carts, снимок ct). Событие миссии cartCrash
export const CART = { v0: 70, accel: 240, vmax: 540, radius: 46, damage: 8, w: 56, h: 40 };
export function placeCart(id) {
  const spec = (game.map.carts || []).find((candidate) => candidate.id === id);
  if (!spec || game.obstacles.some((obstacle) => obstacle.cart === id)) return;
  const [start] = spec.path;
  game.obstacles.push({ kind: "cart", temp: true, cart: id, id: "cart-" + id, x: start.x - CART.w / 2, y: start.y - CART.h / 2, w: CART.w, h: CART.h,
    dx: 0, dy: 0, rolledAt: game.elapsed, until: Infinity, destructible: true, health: 1, maxHealth: 1 });
  game.obstacleVersion += 1;
}
export function cartDistance(age) {
  const rampTime = (CART.vmax - CART.v0) / CART.accel;
  if (age <= rampTime) return CART.v0 * age + CART.accel * age * age / 2;
  return CART.v0 * rampTime + CART.accel * rampTime * rampTime / 2 + CART.vmax * (age - rampTime);
}
export function pointAlong(path, distance) {
  let left = distance;
  for (let index = 1; index < path.length; index += 1) {
    const a = path[index - 1];
    const b = path[index];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= length || index === path.length - 1) {
      const t = Math.min(1, left / (length || 1));
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x), end: left >= length && index === path.length - 1 };
    }
    left -= length;
  }
  return { ...path[0], angle: 0, end: true };
}
function startCart(id, attacker) {
  if (game.carts.some((cart) => cart.id === id)) return;
  const owner = attacker && attacker.team === 0 && game.actors.includes(attacker) ? attacker : null;
  game.carts.push({ id, at: game.elapsed, owner, hit: new Set(), crashed: false });
  const spec = (game.map.carts || []).find((candidate) => candidate.id === id);
  if (spec) playSound("cartRoll", spec.path[0]);
}
function updateCarts() {
  for (const cart of game.carts) {
    if (cart.crashed) continue;
    const spec = (game.map.carts || []).find((candidate) => candidate.id === cart.id);
    if (!spec) continue;
    const spot = pointAlong(spec.path, cartDistance(game.elapsed - cart.at));
    for (const actor of game.actors) {
      if (!actor.alive || airborne(actor) || cart.hit.has(actor) || Math.hypot(actor.x - spot.x, actor.y - spot.y) > CART.radius + (actor.radius || 18)) continue;
      cart.hit.add(actor);
      const side = Math.sign((actor.x - spot.x) * -Math.sin(spot.angle) + (actor.y - spot.y) * Math.cos(spot.angle)) || 1;
      const push = { x: -Math.sin(spot.angle) * side, y: Math.cos(spot.angle) * side };
      if (actor.team === 1) {
        damageActor(actor, CART.damage, cart.owner, push, 90);
        sparks(actor.x, actor.y, "#ffd27a", 14, 240);
        shakeScreen(5, actor);
      } else if (!actor.immovable) {
        actor.x += push.x * 40;
        actor.y += push.y * 40;
      }
    }
    if (spot.end) {
      cart.crashed = true;
      cart.crashedAt = game.elapsed;
      sparks(spot.x, spot.y, "#b9925f", 26, 280);
      fuelBlast(spot.x, spot.y, cart.owner, 1.2);
      if (game.mission) game.mission.events.add("cartCrash");
    }
  }
}

// Дредноут валит лес (L1, «Лесной Дредноут»): деревья вплотную к машине по ходу движения ложатся — пень и
// листва на месте (leaveDebris, гостю — снимок bx), ствол падает от машины, чуть в сторону (topple, вид "tree").
// Зовёт bossController: при выезде из логова и на таране
export function plowTrees(actor, dirX, dirY, reach = 16) {
  let felled = 0;
  for (const obstacle of [...game.obstacles]) {
    if (obstacle.kind !== "tree" || !obstacle.breakable) continue;
    const nearX = Math.max(obstacle.x, Math.min(actor.x, obstacle.x + obstacle.w));
    const nearY = Math.max(obstacle.y, Math.min(actor.y, obstacle.y + obstacle.h));
    if (Math.hypot(nearX - actor.x, nearY - actor.y) > actor.radius + reach) continue;
    const cx = obstacle.x + obstacle.w / 2;
    const cy = obstacle.y + obstacle.h / 2;
    // Впереди машины — не валим то, что осталось сзади или сбоку
    if ((cx - actor.x) * dirX + (cy - actor.y) * dirY < -obstacle.w / 2) continue;
    removeObstacle(obstacle);
    leaveDebris(obstacle);
    const side = (cx - actor.x) * -dirY + (cy - actor.y) * dirX;
    topple(cx, cy, Math.atan2(dirY, dirX) + (side < 0 ? -0.7 : 0.7), "tree");
    sparks(cx, cy, BREAK_COLORS.tree[0], 12, 220);
    sparks(cx, cy, BREAK_COLORS.tree[1], 6, 160);
    felled += 1;
  }
  if (felled) shakeScreen(4, actor);
  return felled;
}

// Купол станции (L2, «Метель»): лепестки расходятся за open с, «Метель» поднимается из шахты между rise[0] и
// rise[1] с от начала (game.domeOpenAt; рисует render.js, гостю — снимок dm)
export const DOME = { open: 2.4, rise: [1.4, 3.8] };

// Буровая вышка валится (G3, «Рудник Глубокий»): game.derricks [{ x, y, angle, at }] — ферма ложится набок
// (рисует render.js, гостю — снимок dk). Зовёт campaign.js, когда буровая взорвана
export function topple(x, y, angle, kind = "drill") {
  game.derricks.push({ x, y, angle, at: game.elapsed, kind });
  // Лес валится пачкой (L1) — один треск на несколько деревьев сразу
  if (kind !== "tree" || game.derricks.filter((tower) => tower.kind === "tree" && game.elapsed - tower.at < 0.3).length <= 1) playSound("treeFall", { x, y });
  if (kind === "mast") playSound("teslaZap", { x, y });
}

// Всех, кто попал в прямоугольник (брёвна, поезд), — к ближнему длинному краю; врагам ещё и урон
function clearStrip(rect, alongX, damage, owner, push) {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  for (const actor of game.actors) {
    if (!actor.alive || airborne(actor)) continue;
    const r = actor.radius || 18;
    if (actor.x < rect.x - r || actor.x > rect.x + rect.w + r || actor.y < rect.y - r || actor.y > rect.y + rect.h + r) continue;
    if (actor.team !== 0 && damage) damageActor(actor, damage, owner, push, 0);
    if (actor.immovable) continue;
    if (alongX) actor.y = actor.y < cy ? rect.y - r - 2 : rect.y + rect.h + r + 2;
    else actor.x = actor.x < cx ? rect.x - r - 2 : rect.x + rect.w + r + 2;
  }
}

// Поезд (UPDATE.md, P1): состав из cars вагонов по carLength пикс. идёт по путям x с севера на юг со скоростью
// speed. Пока он на переезде (crossing { y1, y2 }), там стоит препятствие trainBlock: ни проехать, ни прострелить.
// Кто стоял на путях, когда состав подошёл, — выталкивает в сторону (врагам 4 урона). В конце — уходит за край карты.
export const TRAIN = { width: 56, damage: 4 };
export function startTrain({ x, speed = 200, cars = 7, carLength = 100, crossing }) {
  const train = { id: "train-" + game.elapsed.toFixed(2), x, front: 0, speed, cars, carLength, at: game.elapsed, crossing };
  game.trains.push(train);
  playSound("trainHorn", { x, y: crossing ? crossing.y1 : 0 });
  return train;
}

function updateTrains() {
  if (!game.trains.length) return;
  for (const train of game.trains) {
    train.front += train.speed * (game.elapsed - train.at);
    train.at = game.elapsed;
    const tail = train.front - train.cars * train.carLength;
    const crossing = train.crossing;
    if (!crossing) continue;
    const blockId = train.id + "-block";
    const block = game.obstacles.find((obstacle) => obstacle.id === blockId);
    const onCrossing = train.front >= crossing.y1 && tail <= crossing.y2;
    if (onCrossing && !block) {
      const rect = { x: train.x - TRAIN.width / 2, y: crossing.y1, w: TRAIN.width, h: crossing.y2 - crossing.y1 };
      clearStrip(rect, false, TRAIN.damage, null, { x: 0, y: 1 });
      game.obstacles.push({ ...rect, kind: "trainBlock", temp: true, until: Infinity, id: blockId });
      game.obstacleVersion += 1;
      playSound("trainPass", { x: train.x, y: (crossing.y1 + crossing.y2) / 2 });
      shakeScreen(3, { x: train.x, y: crossing.y1 });
    } else if (!onCrossing && block) {
      removeObstacle(block);
    }
  }
  const height = game.map ? game.map.height : 0;
  game.trains = game.trains.filter((train) => train.front - train.cars * train.carLength < height + 40);
}

// Салют из ларька (UPDATE.md, Y1): урон как у бочки (FUEL_BLAST, только врагам), но вместо огня — вспышки
// разных цветов (палитра салютных снарядов FIREWORK_COLORS) и треск ракет
export function fireworkBlast(x, y, attacker) {
  explosion(x, y, "#ffd15f", 1);
  for (let index = 0; index < FIREWORK_COLORS.length; index += 1) {
    const angle = index / FIREWORK_COLORS.length * Math.PI * 2;
    sparks(x + Math.cos(angle) * 40, y + Math.sin(angle) * 40, FIREWORK_COLORS[index], 14, 320);
  }
  shakeScreen(5, { x, y });
  playSound("fireworks", { x, y });
  const owner = attacker && attacker.team === 0 && game.actors.includes(attacker) ? attacker : null;
  blastDamage(x, y, { ...FUEL_BLAST, owner, team: 0 });
}

// Миномётная мина упала.
export const FIREWORK_COLORS = ["#ff5d6c", "#ffd15f", "#6ee59f", "#69c5ff", "#d2a2ff"];

function explodeShell(bullet) {
  const x = bullet.targetX;
  const y = bullet.targetY;
  blastDamage(x, y, {
    splash: bullet.splash, damage: bullet.damage, edge: bullet.splashEdge, owner: bullet.owner, team: bullet.team,
    knockback: bullet.knockback, coverDamage: bullet.coverDamage
  });
  explosion(x, y, "#9b7b52", 0.8);
  // Чужие мины в радиусе взрыва — взрываются (без урона: мина просто уничтожена)
  for (const mine of game.mines) {
    if (mine.team === bullet.team || mine.life <= 0 || Math.hypot(mine.x - x, mine.y - y) > bullet.splash + 10) continue;
    mine.life = 0;
    explosion(mine.x, mine.y, "#d9822b", 0.5);
  }
  // Салют «Бубенчика»: разноцветные искры поверх взрыва
  if (bullet.firework) for (const color of FIREWORK_COLORS) sparks(x, y, color, 7, 300);
  playSound("explosion", { x, y });
  shakeScreen(7, { x, y });
}

// Ракета: после пуска ищет врага в конусе впереди и доворачивает к нему не круче turnRate.
function steerRocket(bullet, dt) {
  bullet.age += dt;
  let speed = Math.hypot(bullet.vx, bullet.vy);
  speed = Math.min(bullet.maxSpeed, speed + bullet.acceleration * dt);
  let heading = Math.atan2(bullet.vy, bullet.vx);
  if (bullet.age >= bullet.seekDelay) {
    let target = bullet.seekTarget;
    // Танк ушёл в дым — ракета его теряет
    if (target && target.alive && !target.gadget && hiddenBySmoke(target, bullet)) target = null;
    if (!target || !target.alive) {
      bullet.seekTarget = null;
      let bestDistance = 520;
      for (const candidate of [...game.actors, ...hittableGadgets(bullet.team)]) {
        if (!candidate.alive || candidate.team === bullet.team || hiddenBySmoke(candidate, bullet)) continue;
        // Приманка для ракеты заметнее настоящего танка
        const distance = Math.hypot(candidate.x - bullet.x, candidate.y - bullet.y) - (candidate.type === "decoy" ? 200 : 0);
        const angle = Math.atan2(candidate.y - bullet.y, candidate.x - bullet.x);
        const diff = Math.abs(Math.atan2(Math.sin(angle - heading), Math.cos(angle - heading)));
        if (diff <= bullet.seekCone && distance < bestDistance) {
          bullet.seekTarget = candidate;
          bestDistance = distance;
        }
      }
      if (isViewer(bullet.seekTarget)) playSound("lockOn"); // цель слышит захват
    } else {
      const angle = Math.atan2(target.y - bullet.y, target.x - bullet.x);
      const diff = Math.atan2(Math.sin(angle - heading), Math.cos(angle - heading));
      // Цель ушла за спину ракеты — захват сорван (кроме залпа по лазеру: тот разворачивается за целью)
      if (Math.abs(diff) > Math.PI * 0.6 && !bullet.locked) bullet.seekTarget = null;
      else heading += Math.max(-bullet.turnRate * dt, Math.min(bullet.turnRate * dt, diff));
    }
  }
  bullet.vx = Math.cos(heading) * speed;
  bullet.vy = Math.sin(heading) * speed;
}

// Рикошет: отражаем по той оси, по которой снаряд вошёл в препятствие.
function bounceBullet(bullet, previousX, previousY, obstacle) {
  const wasOutsideX = previousX < obstacle.x || previousX > obstacle.x + obstacle.w;
  const wasOutsideY = previousY < obstacle.y || previousY > obstacle.y + obstacle.h;
  if (wasOutsideX && !wasOutsideY) bullet.vx = -bullet.vx;
  else if (wasOutsideY && !wasOutsideX) bullet.vy = -bullet.vy;
  else {
    bullet.vx = -bullet.vx;
    bullet.vy = -bullet.vy;
  }
  bullet.x = previousX;
  bullet.y = previousY;
  afterBounce(bullet);
}

function afterBounce(bullet) {
  bullet.bounces -= 1;
  bullet.bounced = true;
  bullet.damage += bullet.bounceBonus;
  sparks(bullet.x, bullet.y, "#ffe08a", 4, 120);
  playSound("bounce", bullet);
}

// Рикошет от скалы плато: отражаем от её круглой стены
function bounceOffCliff(bullet, previousX, previousY, plateau) {
  if (plateau) {
    const length = Math.hypot(bullet.x - plateau.x, bullet.y - plateau.y) || 1;
    const nx = (bullet.x - plateau.x) / length;
    const ny = (bullet.y - plateau.y) / length;
    const along = bullet.vx * nx + bullet.vy * ny;
    bullet.vx -= 2 * along * nx;
    bullet.vy -= 2 * along * ny;
  }
  bullet.x = previousX;
  bullet.y = previousY;
  afterBounce(bullet);
}

export function updateBullets(dt) {
  const survivors = [];
  const upper = upperOf();
  for (const bullet of game.bullets) {
    if (bullet.lob) {
      bullet.age += dt;
      const t = Math.min(1, bullet.age / bullet.flight);
      bullet.x = bullet.startX + (bullet.targetX - bullet.startX) * t;
      bullet.y = bullet.startY + (bullet.targetY - bullet.startY) * t;
      if (t >= 1) explodeShell(bullet);
      else survivors.push(bullet);
      continue;
    }
    if (bullet.homing) steerRocket(bullet, dt);
    const speed = Math.hypot(bullet.vx, bullet.vy);
    const steps = Math.max(1, Math.ceil(speed * dt / 5));
    const stepTime = dt / steps;
    let hit = false;
    // Ярусы карты (js/heights.js): снаряд летит на ярусе стрелка, у края плато меняет его
    if (upper && bullet.high === undefined) {
      // Стреляли не из танка (турель на поле, помощник) — ярус по месту
      const near = bullet.owner && Math.hypot(bullet.owner.x - bullet.x, bullet.owner.y - bullet.y) < 130;
      bullet.high = tierOf(near ? bullet.owner : bullet);
      bullet.flown = 0;
    }
    for (let step = 0; step < steps && !hit; step += 1) {
      const previousX = bullet.x;
      const previousY = bullet.y;
      bullet.x += bullet.vx * stepTime;
      bullet.y += bullet.vy * stepTime;
      bullet.range -= speed * stepTime;
      if (bullet.range <= 0) {
        hit = true;
        break;
      }
      const map = game.map;
      if (bullet.x < 0 || bullet.y < 0 || bullet.x > map.width || bullet.y > map.height) {
        if (bullet.bounces > 0) {
          if (bullet.x < 0 || bullet.x > map.width) bullet.vx = -bullet.vx;
          if (bullet.y < 0 || bullet.y > map.height) bullet.vy = -bullet.vy;
          bullet.x = previousX;
          bullet.y = previousY;
          afterBounce(bullet);
          continue;
        }
        hit = true;
        break;
      }
      if (upper) {
        bullet.flown += speed * stepTime;
        const tier = shotTier(bullet.high, bullet.x, bullet.y, bullet.flown);
        if (tier === "cliff") {
          if (bullet.bounces > 0) {
            bounceOffCliff(bullet, previousX, previousY, cliffHit(bullet.x, bullet.y).plateau);
            continue;
          }
          sparks(bullet.x, bullet.y, "#cbb79a", 4, 130);
          hit = true;
          break;
        }
        bullet.high = tier;
      }
      const obstacle = getObstacleCollision(bullet.x, bullet.y, 2, true, bullet.high);
      if (obstacle) {
        // Снежок укрытия не ломает и не трясёт — просто рассыпается о них
        if (bullet.kind !== "snow") damageCover(obstacle, bullet.coverDamage, bullet.x, bullet.y, bullet.owner, bullet.team);
        if (bullet.bounces > 0 && game.obstacles.includes(obstacle)) {
          bounceBullet(bullet, previousX, previousY, obstacle);
          continue;
        }
        hit = true;
        break;
      }
      for (const target of game.actors) {
        if (!target.alive || airborne(target)) continue;
        // Замёрзший танк (уровень «Снежки») снаряды пролетают насквозь
        if (target.frozen > 0) continue;
        // Отскочивший рикошет задевает и самого стрелка — вполсилы.
        const self = bullet.bounced && target === bullet.owner;
        if (target.team === bullet.team && !self) continue;
        if (upper && !shotReaches(bullet.high, target)) continue; // мост: снаряд прошёл над или под целью
        if (Math.hypot(target.x - bullet.x, target.y - bullet.y) < target.radius + bullet.radius) {
          let damage = bullet.damage;
          if (bullet.falloff) damage *= 1 - (1 - bullet.falloff) * Math.min(1, 1 - bullet.range / bullet.maxRange);
          if (self) damage *= bullet.selfDamage;
          damageActor(target, damage, bullet.owner, { x: bullet.vx / speed, y: bullet.vy / speed }, bullet.knockback);
          hit = true;
          break;
        }
      }
      if (!hit && game.gadgets.length) {
        for (const gadget of hittableGadgets(bullet.team)) {
          if (Math.hypot(gadget.x - bullet.x, gadget.y - bullet.y) < gadget.radius + bullet.radius) {
            damageGadget(gadget, bullet.damage);
            hit = true;
            break;
          }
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
    else if (bullet.kind === "snow") snowPuff(bullet.x, bullet.y);
  }
  game.bullets = survivors;
  for (const beam of game.beams) beam.life -= dt;
  game.beams = game.beams.filter((beam) => beam.life > 0);
}

// --- Урон и гибель ---
// quiet — частый мелкий урон (огонь, горение): цифру показываем, когда наберётся 0.5, без звона на каждый тик.
export function damageActor(victim, amount, attacker, direction, knockback = 0, quiet = false) {
  if (!victim.alive || amount <= 0) return;
  // Замёрзший танк (уровень «Снежки») не трогают, пока не оттает
  if (victim.frozen > 0) return;
  // Купол босса (его держат генераторы): урон не проходит.
  if (victim.domed) {
    if (!quiet) {
      sparks(victim.x + (Math.random() - 0.5) * victim.radius, victim.y + (Math.random() - 0.5) * victim.radius, "#9fe3ff", 4, 160);
      if (Math.random() < 0.3) playSound("shieldHit", victim);
    }
    if (attacker && attacker !== victim) victim.lastAttacker = attacker;
    return;
  }
  if (victim.damageScale) amount *= victim.damageScale;
  // Осадное орудие (js/minibosses.js) бьёт турели и крепости сильнее
  if (attacker && attacker.siegeBonus && (victim.kind === "turret" || victim.kind === "keep")) amount *= attacker.siegeBonus;
  // Управление заблокировано сценой (кат-сцена, переход) — танки игроков не теряют броню
  if (victim.invulnerable > 0 || (game.controlsLocked && victim.human)) {
    if (!quiet) sparks(victim.x, victim.y, "#ffffff", 3);
    return;
  }
  // Щит модуля забирает урон на себя; попадание прерывает ремонт.
  amount = absorbDamage(victim, amount);
  if (amount <= 0) {
    victim.lastDamageAt = game.elapsed;
    if (attacker && attacker !== victim) victim.lastAttacker = attacker;
    return;
  }
  amount = Math.min(amount, victim.health);
  // Ниже minHealth не опускается (последняя консоль финала «Завода» ждёт последнего выстрела)
  if (victim.minHealth) {
    amount = Math.min(amount, Math.max(0, victim.health - victim.minHealth));
    if (amount <= 0) {
      if (!quiet) sparks(victim.x, victim.y, "#ffffff", 3);
      return;
    }
  }
  victim.health = Math.max(0, victim.health - amount);
  victim.lastDamageAt = game.elapsed;
  victim.regenTimer = 0;
  victim.hitFlash = 0.12;
  markHurt(victim, attacker, direction); // дуга «откуда попали» (js/alerts.js)
  if (attacker && attacker !== victim) victim.lastAttacker = attacker;
  if (game.modeDef.onDamage) game.modeDef.onDamage(victim, amount, attacker);
  const textColor = isViewer(attacker) ? "#fff6c8" : "#ffffff";
  if (quiet) {
    victim.quietDamage = (victim.quietDamage || 0) + amount;
    if (victim.quietDamage >= 0.5 || victim.health <= 0) {
      floatText(victim.x, victim.y - victim.radius - 8, "-" + formatDamage(Math.round(victim.quietDamage * 10) / 10), textColor);
      victim.quietDamage = 0;
      if (isViewer(victim)) playSound("hurt");
    }
  } else {
    floatText(victim.x, victim.y - victim.radius - 8, "-" + formatDamage(Math.round(amount * 10) / 10), textColor);
    sparks(victim.x, victim.y, victim.palette.light, 5);
  }
  if (direction && knockback && !victim.immovable && !victim.anchored) {
    // Вид сбоку: попадание сверху не вдавливает стоящий танк в полку — иначе он провалится сквозь неё
    const standing = victim.grounded && inSideView(victim) && direction.y > 0;
    moveBody(victim, direction.x, standing ? 0 : direction.y, knockback);
  }
  if (quiet) {
    // без звона и тряски на каждый тик
  } else if (isViewer(victim)) {
    playSound("hurt");
    shakeScreen(5);
    rumbleFor(victim, 0.35 + Math.min(0.5, amount * 0.15));
  } else {
    playSound("hit", victim);
  }
  if (victim.carrying && game.modeDef.dropFlagOnHit) dropFlag(victim);
  // Режим может не дать танку погибнуть (снежки: вместо гибели — заморозка, js/campaign.js)
  if (victim.health <= 0 && game.modeDef.onLethal && game.modeDef.onLethal(victim, attacker)) return;
  if (victim.health <= 0) killActor(victim, attacker);
}

// Снежок рассыпался: белые крошки и хруст
function snowPuff(x, y) {
  sparks(x, y, "#ffffff", 7, 130);
  sparks(x, y, "#cfe8ff", 4, 80);
  playSound("snowHit", { x, y });
}

function formatDamage(amount) {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(1).replace(/\.0$/, "");
}

export function killActor(victim, attacker) {
  victim.alive = false;
  victim.health = 0;
  victim.chargeTimer = 0;
  victim.spin = 0;
  clearModuleState(victim);
  victim.deaths += 1;
  if (victim.carrying) dropFlag(victim);
  const killer = attacker && game.actors.includes(attacker) && attacker !== victim && attacker.team !== victim.team
    ? attacker
    : null;
  if (killer) killer.kills += 1;
  victim.respawnTimer = game.modeDef.respawnTime(victim);
  // Утонул в полынье (I2, «Ледяное озеро») — без взрыва, только брызги
  if (victim.sunk) {
    sparks(victim.x, victim.y, "#bfe6ff", 12, 140);
  } else {
    explosion(victim.x, victim.y, victim.palette.color);
    playSound("explosion", victim);
    shakeScreen(isViewer(victim) ? 12 : 8, victim);
  }
  if (isViewer(victim)) rumbleFor(victim, 1, 300);
  game.modeDef.onKill(killer, victim);
  if (isViewer(killer)) {
    playSound("kill");
    floatText(victim.x, victim.y - 40, "+1", "#fff6c8");
  }
  if (isViewer(victim) || victim.remote) {
    if (Number.isFinite(victim.respawnTimer)) {
      announce(TEXT.combat["killActor.1"](killer ? TEXT.combat["killActor.1#2"](killer.name) : TEXT.combat["killActor.2"], Math.ceil(victim.respawnTimer)), victim);
    }
  } else if (killer && !game.modeDef.quietKills) {
    announce(killer.name + " → " + victim.name);
  }
}

// --- Возрождение: точка подальше от врагов ---
// Место занято другим живым танком (несколько игроков подбиты разом — не ставим их друг в друга).
function occupied(actor, x, y) {
  return game.actors.some((other) => other !== actor && other.alive && other.kind !== "drone" &&
    Math.hypot(other.x - x, other.y - y) < actor.radius + other.radius + 4);
}

function freeSpot(actor, x, y) {
  return x > 30 && y > 30 && x < game.map.width - 30 && y < game.map.height - 30 && !isBlocked(x, y, actor.radius + 2) && !occupied(actor, x, y);
}

function spotNear(actor, buddy) {
  for (let ring = 1; ring <= 8; ring += 1) {
    for (let step = 0; step < 8; step += 1) {
      const angle = step * Math.PI / 4 + ring;
      const x = buddy.x + Math.cos(angle) * (40 + ring * 22);
      const y = buddy.y + Math.sin(angle) * (40 + ring * 22);
      if (freeSpot(actor, x, y)) return { x, y };
    }
  }
  return null;
}

// «Каждый за себя», где танков больше, чем точек появления на карте: к точкам карты добавляем ещё — подальше друг
// от друга, не в стенах и там, куда есть дорога. Считаем один раз на карту.
let wideMap = null;
let wideList = null;
const WIDE_STEP = 90;
function wideSpawns(map) {
  if (wideMap === map && wideList) return wideList;
  const list = map.freeSpawns.slice();
  const spots = [];
  for (let y = WIDE_STEP; y < map.height - 60; y += WIDE_STEP) {
    for (let x = WIDE_STEP; x < map.width - 60; x += WIDE_STEP) if (!isBlocked(x, y, 34)) spots.push({ x, y, gap: Infinity });
  }
  const measure = (from) => { for (const spot of spots) spot.gap = Math.min(spot.gap, Math.hypot(spot.x - from.x, spot.y - from.y)); };
  list.forEach(measure);
  while (list.length < 24 && spots.length) {
    let best = 0;
    for (let index = 1; index < spots.length; index += 1) if (spots[index].gap > spots[best].gap) best = index;
    const [spot] = spots.splice(best, 1);
    if (!findPath(map.freeSpawns[0].x, map.freeSpawns[0].y, spot.x, spot.y, 26).length) continue;
    list.push({ x: spot.x, y: spot.y });
    measure(spot);
  }
  wideMap = map;
  wideList = list;
  return list;
}

function chooseSpawn(actor) {
  const map = game.map;
  const candidates = game.modeDef.spawnPoints
    ? game.modeDef.spawnPoints(actor)
    : game.modeDef.teamBased || game.modeDef.id === "flags4"
      ? map.bases[actor.team].spawns
      : game.modeDef.id === "ffa" && game.teams.length > map.freeSpawns.length ? wideSpawns(map) : map.freeSpawns;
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
  // Свой у общего экрана (кампания): возвращается к живому товарищу, а не на точку за кадром.
  const buddy = buddyOf(actor);
  let spawn = (buddy && spotNear(actor, buddy)) || chooseSpawn(actor);
  // Точка занята другим танком или на ней ящик — рядом с ней
  if (occupied(actor, spawn.x, spawn.y) || isBlocked(spawn.x, spawn.y, actor.radius)) spawn = spotNear(actor, spawn) || spawn;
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
  actor.high = false;
  settleTier(actor);
}

export function respawnActor(actor) {
  const weapon = weaponOf(actor);
  actor.layer = 0; // возвращается наверх, на свою базу (подземелье — js/layers.js)
  placeActor(actor);
  actor.alive = true;
  actor.health = actor.maxHealth;
  actor.ammo = weapon.magazine;
  actor.reloadTimer = 0;
  actor.chargeTimer = 0;
  actor.spin = 0;
  actor.heat = 0;
  actor.shotTimer = 0.5;
  actor.invulnerable = INVULNERABLE_AFTER_RESPAWN;
  actor.lastDamageAt = game.elapsed;
  actor.regenTimer = 0;
  actor.buffs.speed = 0;
  actor.buffs.damage = 0;
  actor.buffs.quad = 0;
  actor.path = [];
  actor.pathTarget = null;
  actor.lastAttacker = null;
  actor.burnTimer = 0;
  actor.slowTimer = 0;
  actor.quietDamage = 0;
  resetModule(actor);
  if (isViewer(actor)) playSound("respawn");
  if (isViewer(actor) || actor.remote) announce(TEXT.combat["respawnActor.1"], actor);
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
  if (actor.buffs.quad > 0) actor.buffs.quad = Math.max(0, actor.buffs.quad - dt);
  if (actor.slowTimer > 0) actor.slowTimer = Math.max(0, actor.slowTimer - dt);
  if (actor.burnTimer > 0) {
    // Горит: урон каждую секунду понемногу, огонёк над танком рисует render.js
    actor.burnTimer = Math.max(0, actor.burnTimer - dt);
    damageActor(actor, actor.burnDps * dt, actor.burnSource, null, 0, true);
    if (!actor.alive) return;
  }
  // Доп. задание с наградой «regen» (кампания): танки отряда начинают чиниться раньше
  const regenDelay = game.mission && game.mission.fastRegen && actor.team === 0 && actor.kind === "tank" ? FAST_REGEN_DELAY : REGEN_DELAY;
  if (!actor.noRegen && actor.health < actor.maxHealth && game.elapsed - actor.lastDamageAt >= regenDelay) {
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
  // Бонусы подземелья (js/layers.js) — есть в любом режиме: ради них туда и спускаются
  for (const spot of (game.map.under && game.map.under.pickups) || []) {
    game.pickups.push({ x: spot.x, y: spot.y, type: randomPickup(), active: true, timer: 0, radius: PICKUP_RADIUS, layer: 1 });
  }
}

function randomPickup() {
  return PICKUP_IDS[Math.floor(Math.random() * PICKUP_IDS.length)];
}

export function updatePickups(dt) {
  // Выпавшие бонусы (dropQuad): взятые и пролежавшие своё — пропадают
  if (game.pickups.some((pickup) => pickup.drop && (!pickup.active || game.elapsed > pickup.expires))) {
    game.pickups = game.pickups.filter((pickup) => !pickup.drop || (pickup.active && game.elapsed <= pickup.expires));
  }
  for (const pickup of game.pickups) {
    if (pickup.skirmish) continue; // знамя решает js/skirmish.js
    if (!pickup.active) {
      pickup.timer -= dt;
      if (pickup.timer <= 0) {
        pickup.active = true;
        pickup.type = randomPickup();
      }
      continue;
    }
    for (const actor of game.actors) {
      // Мини-боссы и турели (js/skirmish.js) бонусы не берут
      if (!actor.alive || actor.kind !== "tank" || actor.skirmish) continue;
      if (pickup.drop && actor.team !== 0) continue; // выпавшее — только отряду
      if (Math.hypot(actor.x - pickup.x, actor.y - pickup.y) > actor.radius + pickup.radius) continue;
      if (pickup.type === "repair" && actor.health >= actor.maxHealth) continue;
      if (pickup.type === "repair") actor.health = Math.min(actor.maxHealth, actor.health + 2);
      else actor.buffs[pickup.type] = pickup.type === "quad" ? QUAD.time : BUFF_DURATION;
      pickup.active = false;
      pickup.timer = PICKUP_RESPAWN;
      pickupBurst(pickup.x, pickup.y, PICKUPS[pickup.type].color);
      playSound("pickup", pickup);
      if (isViewer(actor) || actor.remote) announce(PICKUPS[pickup.type].label + "!", actor);
      break;
    }
  }
}
