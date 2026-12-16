// --- ДРОНЫ-ПОМОЩНИКИ: награда за доп. задание кампании ---
// Задание с наградой droneMedic или droneGunner даёт дрона КАЖДОМУ игроку отряда (и тем, кто зайдёт позже);
// дрон летает вокруг своего танка до конца миссии. Дронов может быть несколько — за каждое такое задание.
//   «Светлячок» (medic) — чинит хозяина, а если тот цел — ближайший подбитый танк отряда рядом;
//   «Оса» (gunner)      — сам стреляет по ближайшему врагу, которого видит;
//   «Сыч» (scout)       — летит вперёд по прицелу хозяина и подсвечивает врагов вокруг себя: в буре и ночью
//                          они видны (метки поверх мглы, на мини-карте), ночью вокруг него светло;
//   «Сбиватель» (interceptor) — сбивает вражеские ракеты, снаряды навесом и мины рядом с хозяином;
//   «Щитоносец» (shield) — вешает на хозяина щит на одно попадание.
// Дрон неуязвим и летает над всем. Хозяин подбит — дрон ждёт на месте и вернётся к нему после возрождения.
// Сеть: хост считает всё; гостям уходит только список [номер танка хозяина, вид] в холодном снимке,
// летают дроны у каждого сами (круг вокруг хозяина), выстрелы — обычные снаряды, лечение — событие «heal».
import { game } from "./state.js";
import { playSound } from "./sound.js";
import { explosion, floatText, healBeam, sparks } from "./effects.js";
import { hasLineOfFire } from "./world.js";
import { TEXT } from "./texts.js";

export const HELP_DRONES = {
  medic: { name: TEXT.helpdrones["HELP_DRONES.medic.name"], color: "#7dffb0", every: 2.5, heal: 0.5, reach: 230 },
  gunner: { name: TEXT.helpdrones["HELP_DRONES.gunner.name"], color: "#ffb347", every: 0.6, damage: 0.5, range: 360, speed: 700 },
  scout: { name: TEXT.helpdrones["HELP_DRONES.scout.name"], color: "#c9a2ff", ahead: 320, reveal: 380 },
  interceptor: { name: TEXT.helpdrones["HELP_DRONES.interceptor.name"], color: "#ff7a6b", every: 2.5, guard: 150 },
  shield: { name: TEXT.helpdrones["HELP_DRONES.shield.name"], color: "#9fe3ff", every: 8, absorb: 1.5 }
};

const ORBIT = 48; // радиус круга вокруг хозяина
const ORBIT_SPEED = 1.4; // рад/с
const FOLLOW = 6; // как быстро догоняет своё место на круге

// Награда за задание: запомнить вид и сразу выдать всем игрокам отряда.
export function grantHelpDrone(mission, kind) {
  if (!HELP_DRONES[kind]) return;
  mission.helpDrones = [...(mission.helpDrones || []), kind];
  syncHelpDrones(mission);
}

// У каждого живого игрока отряда — по дрону за каждую награду; дроны ушедших игроков убираем.
export function syncHelpDrones(mission) {
  const kinds = mission.helpDrones || [];
  if (!kinds.length && !game.helpDrones.length) return;
  game.helpDrones = game.helpDrones.filter((drone) => game.actors.includes(drone.owner));
  for (const owner of game.actors) {
    if (!owner.human) continue;
    const mine = game.helpDrones.filter((drone) => drone.owner === owner);
    kinds.forEach((kind, index) => {
      if (mine.some((drone) => drone.slot === index)) return;
      game.helpDrones.push(newDrone(owner, kind, index));
    });
  }
}

function newDrone(owner, kind, slot) {
  return { owner, kind, slot, x: owner.x, y: owner.y, cooldown: 1 + slot * 0.3, aimX: 1, aimY: 0, blink: 0 };
}

// Полёт: и у хоста, и у гостя (на гостевой стороне дроны только летают).
export function moveHelpDrones(dt) {
  const time = game.elapsed;
  for (const drone of game.helpDrones) {
    const owner = drone.owner;
    // На круге — все дроны хозяина, кроме разведчика (он летает впереди)
    const ring = game.helpDrones.filter((other) => other.owner === owner && other.kind !== "scout");
    const count = ring.length || 1;
    const order = ring.indexOf(drone);
    if (owner.alive && drone.kind === "scout") {
      // Разведчик держится впереди по прицелу хозяина, не дальше края карты
      const spec = HELP_DRONES.scout;
      const map = game.map || { width: Infinity, height: Infinity };
      const targetX = Math.max(30, Math.min(map.width - 30, owner.x + (owner.aimX || 1) * spec.ahead));
      const targetY = Math.max(30, Math.min(map.height - 30, owner.y + (owner.aimY || 0) * spec.ahead));
      const k = Math.min(1, dt * 2.2);
      drone.x += (targetX - drone.x) * k;
      drone.y += (targetY - drone.y) * k;
    } else if (owner.alive) {
      const angle = time * ORBIT_SPEED + order * Math.PI * 2 / count;
      const targetX = owner.x + Math.cos(angle) * ORBIT;
      const targetY = owner.y + Math.sin(angle) * ORBIT * 0.8 - 10;
      const k = Math.min(1, dt * FOLLOW);
      drone.x += (targetX - drone.x) * k;
      drone.y += (targetY - drone.y) * k;
    }
    if (drone.blink > 0) drone.blink = Math.max(0, drone.blink - dt);
  }
}

// Дела дронов — только у хоста (или в одиночной игре).
export function updateHelpDrones(dt, mission) {
  syncHelpDrones(mission);
  moveHelpDrones(dt);
  for (const drone of game.helpDrones) {
    if (!drone.owner.alive) continue;
    drone.cooldown -= dt;
    if (drone.cooldown > 0) continue;
    if (drone.kind === "medic") medic(drone);
    else if (drone.kind === "gunner") gunner(drone);
    else if (drone.kind === "interceptor") interceptor(drone);
    else if (drone.kind === "shield") shield(drone);
    else drone.cooldown = Infinity; // разведчик только летает
  }
}

function medic(drone) {
  const spec = HELP_DRONES.medic;
  const owner = drone.owner;
  let patient = owner.health < owner.maxHealth ? owner : null;
  if (!patient) {
    let best = Infinity;
    for (const actor of game.actors) {
      if (!actor.alive || actor.team !== owner.team || actor.kind !== "tank" || actor.health >= actor.maxHealth) continue;
      const distance = Math.hypot(actor.x - drone.x, actor.y - drone.y);
      if (distance < spec.reach && distance < best) {
        best = distance;
        patient = actor;
      }
    }
  }
  if (!patient) {
    drone.cooldown = 0.4; // проверим ещё раз чуть позже
    return;
  }
  patient.health = Math.min(patient.maxHealth, patient.health + spec.heal);
  drone.cooldown = spec.every;
  drone.blink = 0.3;
  healBeam(drone.x, drone.y, patient.x, patient.y);
  floatText(patient.x, patient.y - 30, "+" + spec.heal, spec.color);
  playSound("droneHeal", patient);
}

function gunner(drone) {
  const spec = HELP_DRONES.gunner;
  const owner = drone.owner;
  const from = { x: drone.x, y: drone.y, radius: 4 };
  let target = null;
  let best = spec.range;
  for (const actor of game.actors) {
    if (!actor.alive || actor.team === owner.team || actor.invulnerable > 0) continue;
    const distance = Math.hypot(actor.x - drone.x, actor.y - drone.y) - (actor.radius || 0);
    if (distance < best && hasLineOfFire(from, actor)) {
      best = distance;
      target = actor;
    }
  }
  if (!target) {
    drone.cooldown = 0.25;
    return;
  }
  const dx = target.x - drone.x;
  const dy = target.y - drone.y;
  const length = Math.hypot(dx, dy) || 1;
  const angle = Math.atan2(dy, dx) + (Math.random() * 2 - 1) * 0.04;
  drone.aimX = dx / length;
  drone.aimY = dy / length;
  const boosted = owner.buffs && owner.buffs.damage > 0;
  game.bullets.push({
    x: drone.x + drone.aimX * 10, y: drone.y + drone.aimY * 10,
    vx: Math.cos(angle) * spec.speed, vy: Math.sin(angle) * spec.speed,
    range: spec.range + 40, maxRange: spec.range + 40, radius: 3, kind: "tracer",
    damage: spec.damage * (boosted ? 2 : 1), coverDamage: 0.2, knockback: 1,
    owner, team: owner.team, palette: owner.palette, boosted
  });
  drone.cooldown = spec.every;
  drone.blink = 0.12;
  playSound("droneShot", drone);
}

// Сбиватель: ближайшая к хозяину угроза — ракета, снаряд навесом (летит к нему или уже рядом) или мина.
function interceptor(drone) {
  const spec = HELP_DRONES.interceptor;
  const owner = drone.owner;
  const near = (x, y) => Math.hypot(x - owner.x, y - owner.y);
  let best = null;
  let bestDistance = Infinity;
  for (const bullet of game.bullets) {
    if (bullet.team === owner.team || !(bullet.kind === "rocket" || bullet.lob)) continue;
    const distance = Math.min(near(bullet.x, bullet.y), bullet.lob ? near(bullet.targetX, bullet.targetY) : Infinity);
    if (distance < spec.guard && distance < bestDistance) {
      best = { bullet };
      bestDistance = distance;
    }
  }
  for (const mine of game.mines) {
    if (mine.team === owner.team) continue;
    const distance = near(mine.x, mine.y);
    if (distance < spec.guard && distance < bestDistance) {
      best = { mine };
      bestDistance = distance;
    }
  }
  if (!best) {
    drone.cooldown = 0.1; // угрозы прилетают быстро — смотрим часто
    return;
  }
  const target = best.bullet || best.mine;
  healBeam(drone.x, drone.y, target.x, target.y, spec.color);
  if (best.bullet) game.bullets.splice(game.bullets.indexOf(best.bullet), 1);
  else game.mines.splice(game.mines.indexOf(best.mine), 1);
  explosion(target.x, target.y, "#ffb08a", 0.45);
  sparks(target.x, target.y, "#ffd2bd", 8, 180);
  playSound("droneIntercept", target);
  drone.cooldown = spec.every;
  drone.blink = 0.3;
}

// Щитоносец: если щита нет — новый на одно попадание (сильнее модульного не делаем, а слабее не заменяем).
function shield(drone) {
  const spec = HELP_DRONES.shield;
  const owner = drone.owner;
  if (owner.shieldTimer > 0 && owner.shieldHp > 0) {
    drone.cooldown = 0.5;
    return;
  }
  owner.shieldTimer = spec.every + 1;
  owner.shieldHp = spec.absorb;
  healBeam(drone.x, drone.y, owner.x, owner.y, spec.color);
  playSound("shieldUp", owner);
  drone.cooldown = spec.every;
  drone.blink = 0.3;
}

// Сыч: враги, которых видит хоть один разведчик отряда (для меток в буре и ночью и для мини-карты).
export function scoutedBy(team) {
  const scouts = game.helpDrones.filter((drone) => drone.kind === "scout" && drone.owner.alive && drone.owner.team === team);
  if (!scouts.length) return null;
  const reveal = HELP_DRONES.scout.reveal;
  return (actor) => scouts.some((drone) => Math.hypot(actor.x - drone.x, actor.y - drone.y) < reveal);
}

// --- Сеть ---
export function helpDroneList() {
  return game.helpDrones.map((drone) => [drone.owner.netId, drone.kind, drone.slot]);
}

// Гость: свой список по снимку хоста (места на круге считает сам).
export function applyHelpDroneList(list, byId) {
  const next = [];
  for (const [ownerId, kind, slot] of list || []) {
    const owner = byId.get(ownerId);
    if (!owner || !HELP_DRONES[kind]) continue;
    const old = game.helpDrones.find((drone) => drone.owner === owner && drone.slot === slot);
    next.push(old || newDrone(owner, kind, slot));
  }
  game.helpDrones = next;
}
