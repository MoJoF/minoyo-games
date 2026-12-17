// --- ВРАГИ ЗАВОДА: «Ремонтник» и «Таран» (мир «Завод», миссии 2–5) ---
// Ремонтник — лёгкий танк с мигалкой: держится за спинами своих и раз в 1.5 с чинит самого побитого рядом
// оранжевым лучом. Цель номер один: пока он жив, его друзья почти не умирают.
// Таран — погрузчик с вилами: подъезжает, встаёт и целится (красная полоса на земле), потом разгоняется
// по прямой. Кого задел — 2 урона и отбрасывает. Врезался в стену — оглушён 1.6 с и получает урон ×1.5.
// Считает всё хост; гостю уходят значок (поле состава badge) и полоса разгона (холодный снимок rams).
import { game } from "./state.js";
import { updateBot } from "./ai.js";
import { findPath, hasLineOfFire, moveBody } from "./world.js";
import { SHUTTER, breakShutter, damageActor } from "./combat.js";
import { floatText, healBeam, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { TEXT } from "./texts.js";

export const MEND = { every: 1.5, reach: 260, share: 0.1, min: 0.6, max: 2.5, color: "#ffb347" };
export const RAM = {
  near: 150, far: 420, aim: 0.9, charge: 0.8, speed: 520, damage: 2, knockback: 90,
  stunWall: 1.6, stunMiss: 0.6, cooldown: 4.5, wallScale: 1.5,
  shutterReach: 1500 // с какого расстояния таран идёт на заслон Кронверка (K2), а не в объезд
};

// --- Ремонтник ---
export function setupRepairer(actor) {
  actor.badge = "repair";
  actor.order = { ...(actor.order || {}), type: "mend" };
  actor.mendTimer = 1;
  actor.controller = repairerController;
}

function repairerController(actor, dt) {
  updateBot(actor, dt);
  if (!actor.alive) return;
  actor.mendTimer -= dt;
  if (actor.mendTimer > 0) return;
  actor.mendTimer = MEND.every;
  let best = null;
  let worst = 1;
  for (const other of game.actors) {
    if (!other.alive || other === actor || other.team !== actor.team || other.domed || other.health >= other.maxHealth) continue;
    if (Math.hypot(other.x - actor.x, other.y - actor.y) > MEND.reach + other.radius) continue;
    const share = other.health / other.maxHealth;
    if (share < worst) {
      best = other;
      worst = share;
    }
  }
  if (!best) return;
  const heal = Math.min(best.maxHealth - best.health, Math.min(MEND.max, Math.max(MEND.min, best.maxHealth * MEND.share)));
  best.health += heal;
  healBeam(actor.x, actor.y, best.x, best.y, MEND.color);
  floatText(best.x, best.y - best.radius - 8, "+" + Math.round(heal * 10) / 10, MEND.color);
  playSound("droneHeal", best);
}

// Куда едет ремонтник: к самому побитому своему (до 900 пикс.), иначе за ближайшим своим, иначе — в бой.
export function mendGoal(actor) {
  let patient = null;
  let worst = 1;
  let buddy = null;
  let buddyDistance = 900;
  for (const other of game.actors) {
    if (!other.alive || other === actor || other.team !== actor.team || other.kind === "drone" || other.badge === "repair") continue;
    const distance = Math.hypot(other.x - actor.x, other.y - actor.y);
    if (distance > 900) continue;
    const share = other.health / other.maxHealth;
    if (share < worst) {
      patient = other;
      worst = share;
    }
    if (distance < buddyDistance) {
      buddy = other;
      buddyDistance = distance;
    }
  }
  const friend = patient || buddy;
  if (friend) return { target: friend, escort: true };
  return null;
}

// --- Таран ---
export function setupRammer(actor) {
  actor.badge = "ram";
  actor.ram = { mode: "drive", timer: 0, cooldown: 2, hit: new Set(), wall: false };
  actor.controller = rammerController;
}

function stop(actor) {
  const controls = actor.controls;
  controls.moveX = 0;
  controls.moveY = 0;
  controls.fire = false;
}

// Заслон Кронверка (K2): таран, который подошёл к нему снаружи (заводоуправление по ту сторону), не объезжает
// заслон, а едет на рубеж разгона напротив и бьёт в него. Возвращает { goal } — куда ехать, или { aim } — пора бить
function shutterPlan(actor) {
  const depot = game.actors.find((other) => other.alive && other.kind === "depot");
  if (!depot) return null;
  for (const obstacle of game.obstacles) {
    if (obstacle.kind !== "shutter") continue;
    const tall = obstacle.h >= obstacle.w;
    const cx = obstacle.x + obstacle.w / 2;
    const cy = obstacle.y + obstacle.h / 2;
    const across = tall ? actor.x - cx : actor.y - cy;
    const along = tall ? actor.y - cy : actor.x - cx;
    const side = Math.sign(across);
    if (side === Math.sign(tall ? depot.x - cx : depot.y - cy) || Math.hypot(across, along) > RAM.shutterReach) continue;
    if (Math.abs(along) < (tall ? obstacle.h : obstacle.w) / 2 - 30 && Math.abs(across) > 40 && Math.abs(across) < RAM.far - 20) {
      return { aim: tall ? { x: -side, y: 0 } : { x: 0, y: -side } };
    }
    const back = RAM.far / 2 + 40;
    return { goal: tall ? { x: cx + side * back, y: cy } : { x: cx, y: cy + side * back } };
  }
  return null;
}

// Дорога к рубежу разгона: свой путь (не путь бота — тот ведёт в обход заслона), пересчёт раз в полсекунды
function driveTo(actor, goal, dt) {
  actor.shutterPathTimer = (actor.shutterPathTimer || 0) - dt;
  if (actor.shutterPathTimer <= 0) {
    actor.shutterPath = findPath(actor.x, actor.y, goal.x, goal.y, actor.radius);
    actor.shutterPathTimer = 0.5;
  }
  const path = actor.shutterPath || [];
  while (path.length && Math.hypot(path[0].x - actor.x, path[0].y - actor.y) < 20) path.shift();
  const point = path.length ? path[0] : goal;
  const distance = Math.hypot(point.x - actor.x, point.y - actor.y) || 1;
  actor.controls.moveX = (point.x - actor.x) / distance;
  actor.controls.moveY = (point.y - actor.y) / distance;
}

function rammerController(actor, dt) {
  const ram = actor.ram;
  if (!actor.alive) {
    ram.mode = "drive";
    actor.ramAim = null;
    actor.damageScale = undefined;
    return;
  }
  ram.cooldown -= dt;
  if (ram.mode === "drive") {
    updateBot(actor, dt);
    const plan = shutterPlan(actor);
    if (plan && plan.goal) {
      driveTo(actor, plan.goal, dt);
      return;
    }
    if (plan && ram.cooldown <= 0) {
      ram.mode = "aim";
      ram.timer = RAM.aim;
      actor.ramAim = { ...plan.aim, charging: false };
      playSound("anchorDown", actor);
      return;
    }
    if (plan) return;
    const target = actor.ai.shootTarget;
    if (!target || target.gadget || ram.cooldown > 0 || target.kind === "drone") return;
    const distance = Math.hypot(target.x - actor.x, target.y - actor.y);
    if (distance < RAM.near || distance > RAM.far || !hasLineOfFire(actor, target)) return;
    ram.mode = "aim";
    ram.timer = RAM.aim;
    actor.ramAim = { x: (target.x - actor.x) / distance, y: (target.y - actor.y) / distance, charging: false };
    playSound("anchorDown", actor);
    return;
  }
  stop(actor);
  const aim = actor.ramAim;
  if (aim) {
    actor.controls.aimX = actor.x + aim.x * 100;
    actor.controls.aimY = actor.y + aim.y * 100;
  }
  ram.timer -= dt;
  if (ram.mode === "aim") {
    if (ram.timer <= 0) {
      ram.mode = "charge";
      ram.timer = RAM.charge;
      ram.hit = new Set();
      aim.charging = true;
      playSound("dash", actor);
    }
  } else if (ram.mode === "charge") {
    const want = RAM.speed * dt;
    const startX = actor.x;
    const startY = actor.y;
    let left = want;
    while (left > 0) {
      const part = Math.min(8, left);
      moveBody(actor, aim.x, aim.y, part);
      left -= part;
    }
    const moved = Math.hypot(actor.x - startX, actor.y - startY);
    for (const other of game.actors) {
      if (!other.alive || other.team === actor.team || ram.hit.has(other) || other.kind === "drone") continue;
      if (Math.hypot(other.x - actor.x, other.y - actor.y) > actor.radius + other.radius + 4) continue;
      ram.hit.add(other);
      damageActor(other, RAM.damage, actor, { x: aim.x, y: aim.y }, RAM.knockback);
      sparks(other.x, other.y, "#ffd36b", 10, 220);
      shakeScreen(6, other);
    }
    const wall = moved < want * 0.3;
    if (wall || ram.timer <= 0) {
      ram.mode = "stunned";
      ram.wall = wall;
      ram.timer = wall ? RAM.stunWall : RAM.stunMiss;
      actor.ramAim = null;
      if (wall) {
        // Врезался: оглушён и уязвим — момент бить. В заслон Кронверка (K2) — смял его, но оглушён дольше
        const tipX = actor.x + aim.x * (actor.radius + 14);
        const tipY = actor.y + aim.y * (actor.radius + 14);
        const shutter = game.obstacles.find((obstacle) => obstacle.kind === "shutter" &&
          tipX > obstacle.x - 10 && tipX < obstacle.x + obstacle.w + 10 && tipY > obstacle.y - 10 && tipY < obstacle.y + obstacle.h + 10);
        if (shutter) {
          breakShutter(shutter);
          ram.timer = SHUTTER.ramStun;
        }
        actor.damageScale = RAM.wallScale;
        sparks(actor.x + aim.x * actor.radius, actor.y + aim.y * actor.radius, "#ffd36b", 14, 260);
        shakeScreen(8, actor);
        playSound("land", actor);
        floatText(actor.x, actor.y - actor.radius - 14, TEXT["factory-foes"]["rammerController.1"], "#ffd36b");
      }
    }
  } else if (ram.mode === "stunned") {
    if (ram.timer <= 0) {
      ram.mode = "drive";
      ram.cooldown = RAM.cooldown;
      actor.damageScale = undefined;
    }
  }
}

// --- Сеть: полосы разгона для гостей ---
export function ramList() {
  return game.actors.filter((actor) => actor.alive && actor.ramAim)
    .map((actor) => [actor.netId, Math.round(actor.ramAim.x * 100), Math.round(actor.ramAim.y * 100), actor.ramAim.charging ? 1 : 0]);
}

export function applyRamList(list, byId) {
  for (const actor of game.actors) actor.ramAim = null;
  for (const [netId, x, y, charging] of list || []) {
    const actor = byId.get(netId);
    if (actor) actor.ramAim = { x: x / 100, y: y / 100, charging: Boolean(charging) };
  }
}
