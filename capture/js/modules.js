// --- МОДУЛИ: одна дополнительная способность у танка на отдельной кнопке ---
// Пробел или Shift на клавиатуре, правая кнопка мыши, A или LT на геймпаде, круглая кнопка над стиком огня на телефоне.
// Модуль срабатывает по «пульту» (controls.module), поэтому одинаково работает у игрока, ботов и гостей по сети.
// Устройства, которые модули оставляют на поле (дым, турель, приманка, гарпун), живут в game.gadgets:
// их считает хост, гостям уходит список в холодном снимке (gadgetList / applyGadgetList).
import { PALETTE } from "./config.js";
import { game } from "./state.js";
import { settleTier, tierOf } from "./heights.js";
import { hasLineOfFire, isBlocked, isShotBlocked, moveBody } from "./world.js";
import { blastDamage, damageActor } from "./combat.js";
import { inSideView, moduleJump, settleOnGround, sideHeading } from "./side.js";
import { playSound } from "./sound.js";
import { explosion, floatText, muzzleFlash, pulseRing, shakeScreen, sparks } from "./effects.js";
import { TEXT } from "./texts.js";

export const MODULES = {
  dash: {
    label: TEXT.modules["MODULES.dash.label"],
    icon: "»",
    description: TEXT.modules["MODULES.dash.description"],
    cooldown: 5,
    distance: 170,
    time: 0.18
  },
  shield: {
    label: TEXT.modules["MODULES.shield.label"],
    icon: "◈",
    description: TEXT.modules["MODULES.shield.description"],
    cooldown: 12,
    duration: 3,
    absorb: 3
  },
  mine: {
    label: TEXT.modules["MODULES.mine.label"],
    icon: "✷",
    description: TEXT.modules["MODULES.mine.description"],
    cooldown: 6,
    max: 3,
    arm: 1,
    life: 60,
    trigger: 40,
    splash: 80,
    damage: 3,
    edge: 1
  },
  repair: {
    label: TEXT.modules["MODULES.repair.label"],
    icon: "✚",
    description: TEXT.modules["MODULES.repair.description"],
    cooldown: 14,
    heal: 2,
    duration: 2
  },
  jump: {
    label: TEXT.modules["MODULES.jump.label"],
    icon: "⤴",
    description: TEXT.modules["MODULES.jump.description"],
    cooldown: 7,
    time: 0.6,
    speed: 330,
    splash: 60,
    damage: 1
  },
  hook: {
    label: TEXT.modules["MODULES.hook.label"],
    icon: "⚓",
    description: TEXT.modules["MODULES.hook.description"],
    cooldown: 8,
    range: 320,
    speed: 950,
    pull: 720,
    pullTime: 0.7,
    damage: 0.5
  },
  smoke: {
    label: TEXT.modules["MODULES.smoke.label"],
    icon: "☁",
    description: TEXT.modules["MODULES.smoke.description"],
    cooldown: 12,
    radius: 140,
    duration: 4
  },
  decoy: {
    label: TEXT.modules["MODULES.decoy.label"],
    icon: "◐",
    description: TEXT.modules["MODULES.decoy.description"],
    cooldown: 10,
    duration: 3
  },
  turret: {
    label: TEXT.modules["MODULES.turret.label"],
    icon: "⊕",
    description: TEXT.modules["MODULES.turret.description"],
    cooldown: 16,
    health: 3,
    life: 12,
    range: 300,
    every: 0.6,
    damage: 0.5,
    speed: 560
  },
  emp: {
    label: TEXT.modules["MODULES.emp.label"],
    icon: "ϟ",
    description: TEXT.modules["MODULES.emp.description"],
    cooldown: 14,
    radius: 180,
    delay: 3,
    stun: 2
  },
  anchor: {
    label: TEXT.modules["MODULES.anchor.label"],
    icon: "▼",
    description: TEXT.modules["MODULES.anchor.description"],
    cooldown: 3,
    armour: 0.6,
    reach: 1.25
  },
  overdrive: {
    label: TEXT.modules["MODULES.overdrive.label"],
    icon: "≫",
    description: TEXT.modules["MODULES.overdrive.description"],
    cooldown: 15,
    duration: 4,
    rate: 2,
    speed: 1.2,
    overheat: 2
  }
};

export const MODULE_IDS = Object.keys(MODULES);

// «Оглушение» — общий модуль финала «Завода» (campaign.js, цель gornCore). В меню его нет (добавлен после
// MODULE_IDS): Гайка ставит его всем игрокам перед третьей волной. Нажатие ловит цель миссии — сработает,
// когда нажали все; сам модуль ничего не делает. group — значок крупнее.
MODULES.groupStun = {
  label: TEXT.modules["MODULES.groupStun.label"],
  icon: "✺",
  description: TEXT.modules["MODULES.groupStun.description"],
  cooldown: 10, // столько заряжается, прежде чем его можно применить (значок заполняется)
  group: true
};

// «Колокольный звон» — общий модуль нового финала «Рождества» (js/depot.js, цель bellDepot). В меню его нет: Тихон
// даёт его всем игрокам в депо. Как «Оглушение»: нажатие ловит цель миссии — звон, когда нажали все; сам модуль ничего
// не делает. После звона снова заряжается.
MODULES.groupBell = {
  label: TEXT.modules["MODULES.groupBell.label"],
  icon: "🔔",
  description: TEXT.modules["MODULES.groupBell.description"],
  cooldown: 10,
  group: true
};

// «Крюк» — гарпуны Гайки в финале «Завода» (campaign.js, цель gornHooks; js/hooks.js). В меню его нет: ставится
// игрокам у подвесной ленты. Нажатие ловит цель миссии — танк цепляется за крюк над собой; сам модуль ничего не делает.
MODULES.railHook = {
  label: TEXT.modules["MODULES.railHook.label"],
  icon: "⚓",
  description: TEXT.modules["MODULES.railHook.description"],
  cooldown: 0,
  group: true
};

export function moduleOf(actor) {
  return MODULES[actor.moduleId] || null;
}

// Сброс при появлении, возрождении и гибели.
export function clearModuleState(actor) {
  actor.dashTimer = 0;
  actor.shieldTimer = 0;
  actor.shieldHp = 0;
  actor.repairTimer = 0;
  actor.jumpTimer = 0;
  actor.jumpLift = 0;
  actor.hookPull = false;
  actor.rail = null; // крюк ленты (js/hooks.js)
  actor.anchored = false;
  actor.overdriveTimer = 0;
  actor.overheatTimer = 0;
}

export function resetModule(actor, cooldown = 0) {
  actor.moduleCooldown = cooldown;
  clearModuleState(actor);
}

// Куда едем; стоим — куда целимся.
function heading(actor) {
  let dx = actor.controls.moveX;
  let dy = actor.controls.moveY;
  if (Math.hypot(dx, dy) < 0.1) {
    dx = actor.aimX;
    dy = actor.aimY;
  }
  const length = Math.hypot(dx, dy) || 1;
  return { x: dx / length, y: dy / length };
}

function activate(actor, module) {
  actor.moduleCooldown = module.cooldown;
  const id = actor.moduleId;
  const side = inSideView(actor); // вид сбоку (DLC «Сбой»): всё по горизонтали
  if (id === "dash") {
    const direction = side ? sideHeading(actor) : heading(actor);
    actor.dashX = direction.x;
    actor.dashY = direction.y;
    actor.dashTimer = module.time;
    // Ракеты, нацеленные на нас, теряют захват
    for (const bullet of game.bullets) if (bullet.seekTarget === actor) bullet.seekTarget = null;
    playSound("dash", actor);
  } else if (id === "shield") {
    actor.shieldTimer = module.duration;
    actor.shieldHp = module.absorb;
    playSound("shieldUp", actor);
  } else if (id === "repair") {
    if (actor.health >= actor.maxHealth) {
      actor.moduleCooldown = 0; // чинить нечего — не тратим
      return;
    }
    actor.repairTimer = module.duration;
    playSound("repair", actor);
  } else if (id === "mine") {
    placeMine(actor);
  } else if (id === "jump") {
    if (side) {
      moduleJump(actor);
      playSound("jump", actor);
    } else startJump(actor, module);
  } else if (id === "hook") {
    fireHook(actor, module);
  } else if (id === "smoke") {
    addGadget({ type: "smoke", x: actor.x, y: actor.y, radius: module.radius, life: module.duration, maxLife: module.duration }, actor);
    for (const bullet of game.bullets) if (bullet.seekTarget === actor) bullet.seekTarget = null;
    playSound("smokePuff", actor);
  } else if (id === "decoy") {
    launchDecoy(actor, module);
  } else if (id === "turret") {
    deployTurret(actor, module);
  } else if (id === "emp") {
    empPulse(actor, module);
  } else if (id === "anchor") {
    if (actor.anchored) {
      actor.anchored = false;
      playSound("anchorUp", actor);
    } else {
      actor.anchored = true;
      actor.moduleCooldown = 0.5; // снять можно почти сразу
      sparks(actor.x, actor.y, "#c9b48a", 8, 120);
      playSound("anchorDown", actor);
    }
  } else if (id === "overdrive") {
    actor.overdriveTimer = module.duration;
    actor.overheatTimer = 0;
    playSound("overdrive", actor);
  }
}

// Мина позади танка: против хода, а если стоим — против прицела. limit — сколько мин танк держит на поле
// (у Дредноута больше, чем у обычного танка).
export function placeMine(actor, limit = MODULES.mine.max) {
  const module = MODULES.mine;
  let bx = actor.controls.moveX;
  let by = actor.controls.moveY;
  if (Math.hypot(bx, by) < 0.1) {
    bx = actor.aimX;
    by = actor.aimY;
  }
  if (inSideView(actor)) {
    bx = sideHeading(actor).x;
    by = 0;
  }
  const back = (actor.radius + 16) / (Math.hypot(bx, by) || 1);
  const mine = {
    x: actor.x - bx * back,
    y: actor.y - by * back,
    team: actor.team,
    owner: actor,
    palette: actor.palette,
    arm: module.arm,
    life: module.life,
    high: tierOf(actor) // на мосту — на настиле (js/heights.js)
  };
  game.mines.push(mine);
  const mine0 = game.mines.filter((item) => item.owner === actor);
  if (mine0.length > limit) game.mines.splice(game.mines.indexOf(mine0[0]), 1);
  playSound("minePlace", actor);
}

// Каждый кадр до движения. Возвращает true, если обычное движение сейчас не работает
// (рывок, прыжок, гарпун тянет, стоим на якоре).
export function updateModule(actor, dt) {
  const module = moduleOf(actor);
  const controls = actor.controls;
  const wants = controls.module;
  controls.module = false;
  if (!module) return false;
  if (actor.moduleCooldown > 0) actor.moduleCooldown = Math.max(0, actor.moduleCooldown - dt);
  // В прыжке и пока тянет трос новый модуль не включается
  if (wants && actor.moduleCooldown === 0 && !(actor.jumpTimer > 0) && !actor.hookPull) activate(actor, module);

  if (actor.shieldTimer > 0) {
    actor.shieldTimer = Math.max(0, actor.shieldTimer - dt);
    if (actor.shieldTimer === 0) actor.shieldHp = 0;
  }
  if (actor.repairTimer > 0) {
    const step = Math.min(actor.repairTimer, dt);
    actor.repairTimer -= step;
    const before = actor.health;
    actor.health = Math.min(actor.maxHealth, actor.health + module.heal / module.duration * step);
    actor.repairGained = (actor.repairGained || 0) + actor.health - before;
    if (actor.repairGained >= 0.5 || (actor.repairTimer <= 0 && actor.repairGained > 0.05)) {
      floatText(actor.x, actor.y - actor.radius - 8, "+" + Math.round(actor.repairGained * 10) / 10, "#6ee59f");
      actor.repairGained = 0;
    }
    if (actor.health >= actor.maxHealth) actor.repairTimer = 0;
  }
  if (actor.overdriveTimer > 0) {
    actor.overdriveTimer = Math.max(0, actor.overdriveTimer - dt);
    if (actor.overdriveTimer === 0) {
      actor.overheatTimer = MODULES.overdrive.overheat;
      playSound("overheat", actor);
    }
  } else if (actor.overheatTimer > 0) {
    actor.overheatTimer = Math.max(0, actor.overheatTimer - dt);
  }
  if (actor.dashTimer > 0) {
    const step = Math.min(actor.dashTimer, dt);
    actor.dashTimer -= step;
    dashMove(actor, step);
    return true;
  }
  if (actor.jumpTimer > 0) {
    updateJump(actor, dt);
    return true;
  }
  return Boolean(actor.hookPull || actor.anchored);
}

// Рывок мелкими шагами: у стены танк доезжает до неё, а не встаёт целым кадром раньше.
export function dashMove(actor, dt) {
  let left = MODULES.dash.distance / MODULES.dash.time * dt;
  while (left > 0) {
    const part = Math.min(8, left);
    moveBody(actor, actor.dashX, actor.dashY, part);
    left -= part;
  }
}

// Урон по танку: сначала его забирает щит. Возвращает, сколько урона дошло до брони.
export function absorbDamage(victim, amount) {
  if (victim.repairTimer > 0) victim.repairTimer = 0; // попадание прерывает ремонт
  if (victim.anchored) amount *= MODULES.anchor.armour;
  if (!(victim.shieldTimer > 0) || !(victim.shieldHp > 0)) return amount;
  const taken = Math.min(victim.shieldHp, amount);
  victim.shieldHp -= taken;
  if (victim.shieldHp <= 0.001) {
    victim.shieldHp = 0;
    victim.shieldTimer = 0;
    sparks(victim.x, victim.y, "#9fe3ff", 12, 220);
    playSound("shieldBreak", victim);
  } else if (taken >= 0.3) {
    sparks(victim.x, victim.y, "#9fe3ff", 4, 140);
    playSound("shieldHit", victim);
  }
  return amount - taken;
}

// В прыжке: пули, огонь и взрывы проходят под танком, мины не срабатывают.
export function airborne(actor) {
  return actor.jumpTimer > 0;
}

// Якорь: пушка бьёт дальше.
export function reachBonus(actor) {
  return actor.anchored ? MODULES.anchor.reach : 1;
}

// Форсаж: перезарядка и паузы между выстрелами идут быстрее.
export function fireRate(actor) {
  return actor.overdriveTimer > 0 ? MODULES.overdrive.rate : 1;
}

export function speedBonus(actor) {
  return actor.overdriveTimer > 0 ? MODULES.overdrive.speed : 1;
}

// --- Прыжок ---
// local — гость предсказывает свой прыжок (без удара и звука: их пришлёт хост).
export function startJump(actor, module = MODULES.jump, local = false) {
  const direction = heading(actor);
  actor.jumpX = direction.x;
  actor.jumpY = direction.y;
  actor.jumpTimer = module.time;
  actor.jumpLift = 0;
  actor.jumpFromX = actor.x;
  actor.jumpFromY = actor.y;
  if (!local) playSound("jump", actor);
}

// Над чем танк пролетает: вода (низкое) и ящики (разрушаемое низкое). Стены, дома, деревья и край карты — нет.
function jumpBlocked(x, y, radius) {
  const map = game.map;
  if (x - radius < 0 || x + radius > map.width || y - radius < 0 || y + radius > map.height) return true;
  for (const obstacle of game.obstacles) {
    // Карусель (Y3) — низкая, но на кружащихся лошадок не приземлиться
    if ((obstacle.low && obstacle.kind !== "carousel") || (obstacle.destructible && !obstacle.tall)) continue;
    const nearestX = Math.max(obstacle.x, Math.min(x, obstacle.x + obstacle.w));
    const nearestY = Math.max(obstacle.y, Math.min(y, obstacle.y + obstacle.h));
    const dx = x - nearestX;
    const dy = y - nearestY;
    if (dx * dx + dy * dy < radius * radius) return true;
  }
  return false;
}

export function updateJump(actor, dt, local = false) {
  const module = MODULES.jump;
  const step = Math.min(actor.jumpTimer, dt);
  actor.jumpTimer -= step;
  let left = module.speed * step;
  while (left > 0) {
    const part = Math.min(8, left);
    const nextX = actor.x + actor.jumpX * part;
    const nextY = actor.y + actor.jumpY * part;
    if (!jumpBlocked(nextX, actor.y, actor.radius)) actor.x = nextX;
    if (!jumpBlocked(actor.x, nextY, actor.radius)) actor.y = nextY;
    left -= part;
  }
  settleTier(actor);
  actor.jumpLift = Math.sin(Math.PI * Math.min(1, 1 - actor.jumpTimer / module.time));
  if (actor.jumpTimer <= 0) land(actor, local);
}

function freeSpotNear(actor, x, y) {
  if (!isBlocked(x, y, actor.radius)) return { x, y };
  for (let ring = 1; ring <= 6; ring += 1) {
    for (let index = 0; index < 8; index += 1) {
      const angle = index * Math.PI / 4;
      const spotX = x + Math.cos(angle) * ring * 16;
      const spotY = y + Math.sin(angle) * ring * 16;
      if (!isBlocked(spotX, spotY, actor.radius)) return { x: spotX, y: spotY };
    }
  }
  return null;
}

function land(actor, local) {
  const module = MODULES.jump;
  actor.jumpTimer = 0;
  actor.jumpLift = 0;
  if (isBlocked(actor.x, actor.y, actor.radius, tierOf(actor))) {
    // Приземлились бы в ящик или в воду — долетаем дальше по ходу, иначе — на ближайшее свободное место.
    let spot = null;
    for (let distance = 8; distance <= 96 && !spot; distance += 8) {
      const x = actor.x + actor.jumpX * distance;
      const y = actor.y + actor.jumpY * distance;
      if (!isBlocked(x, y, actor.radius)) spot = { x, y };
    }
    spot = spot || freeSpotNear(actor, actor.x, actor.y) || { x: actor.jumpFromX ?? actor.x, y: actor.jumpFromY ?? actor.y };
    actor.x = spot.x;
    actor.y = spot.y;
  }
  if (local) return;
  blastDamage(actor.x, actor.y, {
    splash: module.splash, damage: module.damage, edge: module.damage * 0.4, owner: actor, team: actor.team, knockback: 40, coverDamage: 0.5
  });
  sparks(actor.x, actor.y, "#c9b48a", 12, 200);
  shakeScreen(4, actor);
  playSound("land", actor);
}

// --- Устройства на поле ---
let gadgetCounter = 1;

function addGadget(gadget, owner) {
  gadget.id = gadgetCounter;
  gadget.high = tierOf(owner);
  gadgetCounter = gadgetCounter >= 60000 ? 1 : gadgetCounter + 1;
  Object.assign(gadget, { gadget: true, alive: true, owner, team: owner.team, palette: owner.palette });
  game.gadgets.push(gadget);
  return gadget;
}

// Турель и приманку можно подбить; остальное — нет.
export function hittableGadgets(team) {
  if (!game.gadgets.length) return [];
  return game.gadgets.filter((gadget) => gadget.alive && gadget.team !== team && (gadget.type === "turret" || gadget.type === "decoy"));
}

export function damageGadget(gadget, amount) {
  if (!gadget.alive || amount <= 0) return;
  gadget.health -= amount;
  gadget.hitFlash = 0.12;
  if (gadget.health <= 0) destroyGadget(gadget);
  else sparks(gadget.x, gadget.y, "#d9e2e0", 4, 140);
}

function destroyGadget(gadget) {
  gadget.alive = false;
  if (gadget.type === "turret") {
    explosion(gadget.x, gadget.y, "#8a93a0", 0.6);
    playSound("explosion", gadget);
  } else if (gadget.type === "decoy") {
    sparks(gadget.x, gadget.y, "#bfe8ff", 14, 220);
    playSound("decoyPop", gadget);
  } else if (gadget.type === "hook") {
    endHook(gadget);
  }
}

// Дым: танк в облаке не видно тем, кто дальше 90 пикс.
export function inSmoke(x, y) {
  for (const gadget of game.gadgets) {
    if (gadget.type === "smoke" && Math.hypot(x - gadget.x, y - gadget.y) < gadget.radius) return true;
  }
  return false;
}

// Невидимка (ассасин команды, js/minibosses.js) тоже спрятан — его выдают выстрелы или если подъехать вплотную
const CLOAK_REVEAL = 60;
export function hiddenBySmoke(target, observer) {
  if (target.cloaked) return !observer || Math.hypot(target.x - observer.x, target.y - observer.y) > CLOAK_REVEAL;
  if (!game.gadgets.length || !inSmoke(target.x, target.y)) return false;
  return !observer || Math.hypot(target.x - observer.x, target.y - observer.y) > 90;
}

// --- Гарпун ---
function fireHook(actor, module) {
  const tip = actor.radius + 6;
  addGadget({
    type: "hook", state: "fly", x: actor.x + actor.aimX * tip, y: actor.y + actor.aimY * tip,
    vx: actor.aimX * module.speed, vy: actor.aimY * module.speed, travelled: 0, time: 0, target: null
  }, actor);
  playSound("hookFire", actor);
}

function endHook(hook) {
  hook.alive = false;
  if (hook.owner) hook.owner.hookPull = false;
}

function hookTarget(hook) {
  for (const actor of game.actors) {
    if (!actor.alive || actor.team === hook.team || airborne(actor) || actor.kind === "drone") continue;
    if (Math.hypot(actor.x - hook.x, actor.y - hook.y) < actor.radius + 6) return actor;
  }
  return null;
}

// Тянуть тело к точке мелкими шагами (стены останавливают). Возвращает пройденный путь.
function pullBody(body, toX, toY, distance) {
  const startX = body.x;
  const startY = body.y;
  let left = distance;
  while (left > 0) {
    const part = Math.min(8, left);
    moveBody(body, toX - body.x, toY - body.y, part);
    left -= part;
  }
  return Math.hypot(body.x - startX, body.y - startY);
}

function updateHook(hook, dt) {
  const module = MODULES.hook;
  const owner = hook.owner;
  if (!owner.alive) return endHook(hook);
  hook.time += dt;
  if (hook.state === "fly") {
    const steps = Math.max(1, Math.ceil(module.speed * dt / 6));
    for (let step = 0; step < steps; step += 1) {
      hook.x += hook.vx * dt / steps;
      hook.y += hook.vy * dt / steps;
      hook.travelled += module.speed * dt / steps;
      if (hook.travelled > module.range) {
        hook.state = "back";
        return;
      }
      const target = hookTarget(hook);
      if (target) {
        const length = Math.hypot(hook.vx, hook.vy) || 1;
        damageActor(target, module.damage, owner, { x: -hook.vx / length, y: -hook.vy / length }, 0);
        const light = target.kind === "tank" && (target.hullId === "light" || target.hullId === "ultralight") && !target.immovable && !target.anchored;
        hook.state = light ? "drag" : "reel";
        hook.target = target;
        hook.time = 0;
        sparks(hook.x, hook.y, "#e6edf5", 6, 160);
        playSound("hookHit", target);
        return;
      }
      const decoy = hittableGadgets(hook.team).find((gadget) => Math.hypot(gadget.x - hook.x, gadget.y - hook.y) < gadget.radius + 6);
      if (decoy) {
        damageGadget(decoy, 1);
        hook.state = "back";
        return;
      }
      if (isShotBlocked(hook.x, hook.y, 3)) {
        hook.state = "reel";
        hook.time = 0;
        sparks(hook.x, hook.y, "#e6edf5", 6, 160);
        playSound("hookHit", hook);
        return;
      }
    }
  } else if (hook.state === "reel") {
    // Тянет нас: к точке в стене или к тяжёлому танку
    const target = hook.target;
    if (target && !target.alive) return endHook(hook);
    if (target) {
      hook.x = target.x;
      hook.y = target.y;
    }
    owner.hookPull = true;
    const gap = target ? owner.radius + target.radius + 10 : owner.radius + 8;
    const distance = Math.hypot(hook.x - owner.x, hook.y - owner.y);
    const moved = distance > gap ? pullBody(owner, hook.x, hook.y, Math.min(module.pull * dt, distance - gap)) : 0;
    if (distance - moved <= gap + 1 || hook.time > module.pullTime || (hook.time > 0.08 && moved < 0.5)) endHook(hook);
  } else if (hook.state === "drag") {
    // Тянем лёгкий танк к себе
    const target = hook.target;
    if (!target.alive || target.anchored) return endHook(hook);
    hook.x = target.x;
    hook.y = target.y;
    const gap = owner.radius + target.radius + 14;
    const distance = Math.hypot(owner.x - target.x, owner.y - target.y);
    const moved = distance > gap ? pullBody(target, owner.x, owner.y, Math.min(module.pull * dt, distance - gap)) : 0;
    hook.x = target.x;
    hook.y = target.y;
    if (distance - moved <= gap + 1 || hook.time > module.pullTime || (hook.time > 0.08 && moved < 0.5)) endHook(hook);
  } else {
    // Промах: трос сматывается обратно
    const distance = Math.hypot(owner.x - hook.x, owner.y - hook.y);
    const step = module.speed * 1.3 * dt;
    if (distance <= step + owner.radius) return endHook(hook);
    hook.x += (owner.x - hook.x) / distance * step;
    hook.y += (owner.y - hook.y) / distance * step;
  }
}

// --- Приманка ---
function launchDecoy(actor, module) {
  const direction = inSideView(actor) ? sideHeading(actor) : heading(actor);
  const speed = actor.baseSpeed;
  const decoy = addGadget({
    type: "decoy", kind: "tank", x: actor.x, y: actor.y, vx: direction.x * speed, vy: direction.y * speed,
    life: module.duration, maxLife: module.duration, radius: actor.radius, scale: actor.scale,
    hullId: actor.hullId, weaponId: actor.weaponId, name: actor.name, health: 0.1, maxHealth: actor.maxHealth,
    aimX: actor.aimX, aimY: actor.aimY, velX: direction.x * speed, velY: direction.y * speed
  }, actor);
  decorateDecoy(decoy);
  for (const bullet of game.bullets) if (bullet.seekTarget === actor) bullet.seekTarget = decoy;
  playSound("decoy", actor);
}

// Поля, которые нужны рисованию танка (drawActor).
function decorateDecoy(decoy) {
  Object.assign(decoy, {
    hullAngle: Math.atan2(decoy.vy, decoy.vx), hullTarget: Math.atan2(decoy.vy, decoy.vx), trackPhase: 0,
    buffs: { speed: 0, damage: 0 }, hitFlash: 0, invulnerable: 0, slowTimer: 0, recoil: 0, burnTimer: 0,
    carrying: null, shieldTimer: 0, dashTimer: 0, repairTimer: 0, jumpLift: 0, barrelSide: 1
  });
}

function updateDecoy(decoy, dt) {
  const speed = Math.hypot(decoy.vx, decoy.vy);
  const beforeX = decoy.x;
  const beforeY = decoy.y;
  moveBody(decoy, decoy.vx, decoy.vy, speed * dt);
  if (Math.hypot(decoy.x - beforeX, decoy.y - beforeY) < speed * dt * 0.3) {
    // Упёрлась — поворачивает вбок, как живой танк
    const vx = decoy.vx;
    decoy.vx = -decoy.vy;
    decoy.vy = vx;
  }
  decoy.velX = decoy.vx;
  decoy.velY = decoy.vy;
  // Ствол смотрит на ближайшего врага — для правдоподобия
  const enemy = nearestEnemy(decoy, 500);
  if (enemy) {
    const length = Math.hypot(enemy.x - decoy.x, enemy.y - decoy.y) || 1;
    decoy.aimX = (enemy.x - decoy.x) / length;
    decoy.aimY = (enemy.y - decoy.y) / length;
  }
}

function nearestEnemy(from, range, needSight = false) {
  let best = null;
  let bestScore = range;
  for (const actor of game.actors) {
    if (!actor.alive || actor.team === from.team || actor.kind === "depot") continue;
    const distance = Math.hypot(actor.x - from.x, actor.y - from.y);
    if (distance >= bestScore) continue;
    if (needSight && (hiddenBySmoke(actor, from) || !hasLineOfFire(from, actor))) continue;
    best = actor;
    bestScore = distance;
  }
  if (needSight) {
    // Турель тоже ведётся на приманку
    for (const decoy of hittableGadgets(from.team)) {
      if (decoy.type !== "decoy") continue;
      const distance = Math.hypot(decoy.x - from.x, decoy.y - from.y) - 120;
      if (distance < bestScore && hasLineOfFire(from, decoy)) {
        best = decoy;
        bestScore = distance;
      }
    }
  }
  return best;
}

// --- Турель ---
function deployTurret(actor, module) {
  for (const old of game.gadgets) if (old.type === "turret" && old.owner === actor && old.alive) destroyGadget(old);
  const ahead = actor.radius + 30;
  const side = inSideView(actor);
  const ax = side ? sideHeading(actor).x : actor.aimX;
  const ay = side ? 0 : actor.aimY;
  const spots = [
    { x: actor.x + ax * ahead, y: actor.y + ay * ahead },
    { x: actor.x - ax * ahead, y: actor.y - ay * ahead },
    { x: actor.x, y: actor.y }
  ];
  const spot = spots.find((candidate) => !isBlocked(candidate.x, candidate.y, 16)) || spots[2];
  // Сбоку турель встаёт на пол или полку под собой
  if (side) {
    const body = { x: spot.x, y: spot.y, radius: 16 };
    settleOnGround(body, 600);
    spot.y = body.y;
  }
  addGadget({
    type: "turret", x: spot.x, y: spot.y, radius: 16, health: module.health, maxHealth: module.health,
    life: module.life, maxLife: module.life, fireTimer: 0.5, angle: Math.atan2(actor.aimY, actor.aimX), hitFlash: 0
  }, actor);
  sparks(spot.x, spot.y, "#d9e2e0", 8, 140);
  playSound("turretDeploy", spot);
}

function updateTurret(turret, dt) {
  const module = MODULES.turret;
  if (turret.hitFlash > 0) turret.hitFlash = Math.max(0, turret.hitFlash - dt);
  turret.fireTimer -= dt;
  const target = nearestEnemy(turret, module.range, true);
  if (!target) return;
  const want = Math.atan2(target.y - turret.y, target.x - turret.x);
  const diff = Math.atan2(Math.sin(want - turret.angle), Math.cos(want - turret.angle));
  turret.angle += Math.max(-6 * dt, Math.min(6 * dt, diff));
  if (turret.fireTimer > 0 || Math.abs(diff) > 0.3) return;
  turret.fireTimer = module.every;
  const tip = turret.radius + 8;
  const x = turret.x + Math.cos(turret.angle) * tip;
  const y = turret.y + Math.sin(turret.angle) * tip;
  game.bullets.push({
    x, y, vx: Math.cos(turret.angle) * module.speed, vy: Math.sin(turret.angle) * module.speed,
    range: module.range + 40, damage: module.damage, coverDamage: 0.5, knockback: 4, radius: 5,
    owner: turret.owner, team: turret.team, palette: turret.palette, boosted: false
  });
  muzzleFlash(x, y, turret.angle, 0.6);
  playSound("droneShot", turret);
}

// --- Глушилка ---
function empPulse(actor, module) {
  const radius = module.radius;
  const near = (body, extra = 0) => Math.hypot(body.x - actor.x, body.y - actor.y) < radius + extra;
  for (const target of game.actors) {
    if (!target.alive || target.team === actor.team || !near(target, target.radius)) continue;
    const other = moduleOf(target);
    if (other) target.moduleCooldown = Math.min(other.cooldown + module.delay, (target.moduleCooldown || 0) + module.delay);
    if (target.shieldTimer > 0) sparks(target.x, target.y, "#9fe3ff", 10, 200);
    target.shieldTimer = 0;
    target.shieldHp = 0;
    target.repairTimer = 0;
    target.overdriveTimer = 0;
    if (target.kind === "drone") target.stunTimer = module.stun;
    sparks(target.x, target.y, "#d2b8ff", 6, 160);
  }
  game.bullets = game.bullets.filter((bullet) => {
    if (bullet.team === actor.team || bullet.kind !== "rocket" || !near(bullet)) return true;
    sparks(bullet.x, bullet.y, "#d2b8ff", 6, 140);
    return false;
  });
  for (const gadget of game.gadgets) {
    if (gadget.alive && gadget.team !== actor.team && gadget.type !== "smoke" && near(gadget)) destroyGadget(gadget);
  }
  for (const drone of game.helpDrones) {
    if (drone.owner.team !== actor.team && near(drone)) drone.cooldown = Math.max(drone.cooldown, module.stun);
  }
  pulseRing(actor.x, actor.y, radius, "#b48cff");
  shakeScreen(3, actor);
  playSound("emp", actor);
}

// --- Каждый кадр у хоста: устройства на поле ---
export function updateGadgets(dt) {
  if (!game.gadgets.length) return;
  for (const gadget of game.gadgets) {
    if (!gadget.alive) continue;
    if (!game.actors.includes(gadget.owner)) {
      if (gadget.type === "hook") endHook(gadget);
      gadget.alive = false;
      continue;
    }
    if (gadget.type === "hook") {
      updateHook(gadget, dt);
      continue;
    }
    gadget.life -= dt;
    if (gadget.life <= 0) {
      if (gadget.type === "smoke") gadget.alive = false;
      else destroyGadget(gadget);
      continue;
    }
    if (gadget.type === "turret") updateTurret(gadget, dt);
    else if (gadget.type === "decoy") updateDecoy(gadget, dt);
  }
  game.gadgets = game.gadgets.filter((gadget) => gadget.alive);
}

// --- Сеть: [id, вид, x, y, команда, цвет, танк-хозяин, a, b, c, d] ---
const GADGET_TYPES = ["smoke", "turret", "decoy", "hook"];
const HOOK_STATES = ["fly", "reel", "drag", "back"];
const r2 = (value) => Math.round(value * 100) / 100;

export function gadgetList() {
  return game.gadgets.filter((gadget) => gadget.alive).map((gadget) => {
    const head = [gadget.id, GADGET_TYPES.indexOf(gadget.type), Math.round(gadget.x), Math.round(gadget.y), gadget.team,
      Math.max(0, PALETTE.indexOf(gadget.palette)) + (gadget.high ? 64 : 0), gadget.owner.netId || 0]; // 64 — верхний ярус (js/heights.js)
    if (gadget.type === "smoke") return [...head, gadget.radius, r2(gadget.life), gadget.maxLife];
    if (gadget.type === "turret") return [...head, r2(gadget.angle), r2(gadget.health), gadget.maxHealth, r2(gadget.life / gadget.maxLife)];
    if (gadget.type === "decoy") return [...head, Math.round(gadget.vx), Math.round(gadget.vy), r2(Math.atan2(gadget.aimY, gadget.aimX)), r2(gadget.life)];
    return [...head, HOOK_STATES.indexOf(gadget.state), Math.round(gadget.vx), Math.round(gadget.vy), gadget.target ? gadget.target.netId || 0 : 0];
  });
}

// Гость: список по снимку хоста. Старые объекты сохраняем — у них плавная картинка (rx, ry, гусеницы).
export function applyGadgetList(list, byId) {
  const old = new Map(game.gadgets.map((gadget) => [gadget.id, gadget]));
  const next = [];
  for (const [id, typeIndex, x, y, team, paletteIndex, ownerId, a, b, c, d] of list || []) {
    const type = GADGET_TYPES[typeIndex];
    const owner = byId.get(ownerId);
    if (!type || !owner) continue;
    const gadget = old.get(id) && old.get(id).type === type ? old.get(id) : { id, type, gadget: true, rx: x, ry: y };
    Object.assign(gadget, { x, y, team, palette: PALETTE[paletteIndex & 63] || PALETTE[0], high: paletteIndex >= 64, owner, alive: true });
    if (type === "smoke") Object.assign(gadget, { radius: a, life: b, maxLife: c });
    else if (type === "turret") {
      if (gadget.health !== undefined && b < gadget.health) gadget.hitFlash = 0.12;
      Object.assign(gadget, { angle: a, health: b, maxHealth: c, life: d * MODULES.turret.life, maxLife: MODULES.turret.life, radius: 16 });
    } else if (type === "decoy") {
      if (gadget.hullAngle === undefined) {
        Object.assign(gadget, { vx: a, vy: b });
        decorateDecoy(gadget);
      }
      Object.assign(gadget, {
        kind: "tank", vx: a, vy: b, velX: a, velY: b, aimX: Math.cos(c), aimY: Math.sin(c), life: d, maxLife: MODULES.decoy.duration,
        radius: owner.radius, scale: owner.scale, hullId: owner.hullId, weaponId: owner.weaponId, name: owner.name,
        maxHealth: owner.maxHealth, health: 0.1
      });
    } else {
      Object.assign(gadget, { state: HOOK_STATES[a] || "fly", vx: b, vy: c, target: byId.get(d) || null });
    }
    next.push(gadget);
  }
  game.gadgets = next;
}

// Гость между снимками: дым тает, приманка и летящий трос едут дальше.
export function moveGadgetsGuest(dt) {
  for (const gadget of game.gadgets) {
    if (gadget.type === "smoke") gadget.life = Math.max(0, gadget.life - dt);
    else if (gadget.type === "decoy") {
      gadget.x += gadget.vx * dt;
      gadget.y += gadget.vy * dt;
      gadget.life = Math.max(0, gadget.life - dt);
    } else if (gadget.type === "hook") {
      if (gadget.state === "fly") {
        gadget.x += gadget.vx * dt;
        gadget.y += gadget.vy * dt;
      } else if (gadget.target) {
        gadget.x = gadget.target.x;
        gadget.y = gadget.target.y;
      }
    } else if (gadget.type === "turret" && gadget.hitFlash > 0) {
      gadget.hitFlash = Math.max(0, gadget.hitFlash - dt);
    }
  }
}

// --- Мины ---
export function updateMines(dt) {
  if (!game.mines.length) return;
  const survivors = [];
  for (const mine of game.mines) {
    mine.life -= dt;
    if (mine.arm > 0) {
      mine.arm -= dt;
      if (mine.arm <= 0) playSound("mineArm", mine);
    }
    if (mine.life <= 0) continue;
    if (mine.arm <= 0 && game.actors.some((actor) => actor.alive && actor.team !== mine.team && actor.kind !== "depot" && !airborne(actor) && tierOf(actor) === tierOf(mine) &&
        Math.hypot(actor.x - mine.x, actor.y - mine.y) < actor.radius + MODULES.mine.trigger)) {
      const module = MODULES.mine;
      blastDamage(mine.x, mine.y, {
        splash: module.splash, damage: module.damage, edge: module.edge, owner: mine.owner, team: mine.team,
        knockback: 16, coverDamage: 1.5
      });
      explosion(mine.x, mine.y, "#d9822b", 0.9);
      playSound("explosion", mine);
      continue;
    }
    survivors.push(mine);
  }
  game.mines = survivors;
}

// --- Боты ---
// Простые правила: рывок — уйти из-под огня или догнать (у ближнего оружия), щит — когда по нам бьют,
// ремонт — когда враги не видят, мина — когда враг рядом или бот стоит на посту. Новые модули — ниже.

// Снаряд, который летит в нас: близко, навстречу и почти по линии (или ракета, наведённая на нас). Нет такого — null.
export function incomingBullet(actor, within) {
  for (const bullet of game.bullets) {
    if (bullet.team === actor.team || bullet.lob) continue;
    if (bullet.seekTarget === actor) return bullet;
    const dx = actor.x - bullet.x;
    const dy = actor.y - bullet.y;
    const distance = Math.hypot(dx, dy);
    if (distance > within) continue;
    const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
    const along = (dx * bullet.vx + dy * bullet.vy) / speed;
    const across = Math.abs(dx * bullet.vy - dy * bullet.vx) / speed;
    if (along > 0 && across < actor.radius + 10) return bullet;
  }
  return null;
}

export function botModule(actor, enemy, enemyDistance, weapon) {
  const module = moduleOf(actor);
  if (!module || actor.moduleCooldown > 0 || !actor.alive) return;
  const ai = actor.ai;
  ai.moduleThink = (ai.moduleThink || 0) - 1;
  if (ai.moduleThink > 0) return;
  ai.moduleThink = 6 + Math.floor(Math.random() * 6); // примерно раз в 0.1–0.2 с при 60 кадрах
  const hurtRecently = game.elapsed - actor.lastDamageAt < 0.6;
  const controls = actor.controls;
  const id = actor.moduleId;
  if (enemy) ai.enemySeenAt = game.elapsed;
  if (id === "dash") {
    if (hurtRecently && actor.health <= actor.maxHealth / 2 && actor.lastAttacker) {
      // В сторону, поперёк линии огня
      const dx = actor.x - actor.lastAttacker.x;
      const dy = actor.y - actor.lastAttacker.y;
      const side = Math.random() < 0.5 ? -1 : 1;
      controls.moveX = -dy * side + dx * 0.4;
      controls.moveY = dx * side + dy * 0.4;
      controls.module = true;
    } else if (enemy && weapon.range < 300 && enemyDistance > weapon.range * 0.9 && enemyDistance < weapon.range + 220) {
      controls.moveX = enemy.x - actor.x;
      controls.moveY = enemy.y - actor.y;
      controls.module = true;
    }
  } else if (id === "shield") {
    if (hurtRecently && enemy && enemyDistance < 500) controls.module = true;
  } else if (id === "repair") {
    if (actor.health <= actor.maxHealth - 2 && !enemy && game.elapsed - actor.lastDamageAt > 1.2) controls.module = true;
  } else if (id === "mine") {
    const mine = MODULES.mine;
    const nearbyMines = game.mines.filter((item) => item.owner === actor && Math.hypot(item.x - actor.x, item.y - actor.y) < 140).length;
    if (nearbyMines) return;
    if (enemy && enemyDistance < 260) controls.module = true;
    else if (ai.goal && ai.goal.hold && !enemy && Math.random() < 0.05 &&
        game.mines.filter((item) => item.owner === actor).length < mine.max) controls.module = true;
  } else if (id === "jump") {
    // Перепрыгнуть пулю или мину впереди
    const mineAhead = game.mines.some((item) => item.team !== actor.team && item.arm <= 0 &&
      Math.hypot(item.x - actor.x, item.y - actor.y) < actor.radius + 70);
    // …или уйти из-под огня; застряли у ящика — перепрыгнуть
    if (incomingBullet(actor, 260) || mineAhead || (hurtRecently && enemy && Math.random() < 0.3) || ai.stuckTimer > 0.4) controls.module = true;
  } else if (id === "hook") {
    if (!enemy || enemyDistance < 160 || enemyDistance > module.range - 10 || !hasLineOfFire(actor, enemy)) return;
    // Ближнему оружию — подтянуться к цели; дальнему — выдернуть лёгкий танк из-за угла
    if (weapon.range < 300 ? enemyDistance > weapon.range * 0.8 : (enemy.hullId === "light" || enemy.hullId === "ultralight") && Math.random() < 0.3) controls.module = true;
  } else if (id === "smoke") {
    const rocketOnMe = game.bullets.some((bullet) => bullet.seekTarget === actor);
    if (rocketOnMe || (hurtRecently && enemy && actor.health <= actor.maxHealth / 2)) controls.module = true;
  } else if (id === "decoy") {
    const rocketOnMe = game.bullets.some((bullet) => bullet.seekTarget === actor);
    if (rocketOnMe || (hurtRecently && enemy && enemyDistance < 450 && Math.random() < 0.5)) controls.module = true;
  } else if (id === "turret") {
    const mine = game.gadgets.some((gadget) => gadget.type === "turret" && gadget.owner === actor);
    if (mine) return;
    if (enemy && enemyDistance < 480) controls.module = true;
    else if (ai.goal && ai.goal.hold && !enemy && Math.random() < 0.03) controls.module = true;
  } else if (id === "emp") {
    const radius = module.radius;
    const near = (body) => Math.hypot(body.x - actor.x, body.y - actor.y) < radius;
    const enemies = game.actors.filter((other) => other.alive && other.team !== actor.team && near(other));
    if (!enemies.length && !hittableGadgets(actor.team).some(near)) return;
    const worth = enemies.length >= 1 || enemies.some((other) => other.shieldTimer > 0 || other.overdriveTimer > 0 || other.repairTimer > 0) ||
      game.bullets.some((bullet) => bullet.team !== actor.team && bullet.kind === "rocket" && near(bullet)) ||
      hittableGadgets(actor.team).some(near);
    if (worth) controls.module = true;
  } else if (id === "anchor") {
    const holding = ai.goal && ai.goal.hold;
    if (!actor.anchored) {
      const longGun = weapon.range >= 500 || holding;
      if (longGun && enemy && enemyDistance > 220 && enemyDistance < weapon.range * 1.2 && !actor.carrying &&
          !(hurtRecently && actor.health <= actor.maxHealth / 2)) controls.module = true;
    } else if ((!enemy && game.elapsed - (ai.enemySeenAt || 0) > 2) || (enemy && enemyDistance < 180) ||
        actor.health <= actor.maxHealth / 3 || actor.carrying) {
      controls.module = true;
    }
  } else if (id === "overdrive") {
    if (enemy && enemyDistance < weapon.range && actor.reloadTimer === 0 && actor.ammo >= weapon.magazine / 2 &&
        hasLineOfFire(actor, enemy)) controls.module = true;
  }
}
