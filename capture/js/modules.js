// --- МОДУЛИ: одна дополнительная способность у танка на отдельной кнопке ---
// Пробел или Shift на клавиатуре, A или LT на геймпаде, круглая кнопка над стиком огня на телефоне.
// Модуль срабатывает по «пульту» (controls.module), поэтому одинаково работает у игрока, ботов и гостей по сети.
import { game } from "./state.js";
import { moveBody } from "./world.js";
import { blastDamage } from "./combat.js";
import { playSound } from "./sound.js";
import { explosion, floatText, sparks } from "./effects.js";

export const MODULES = {
  dash: {
    label: "Рывок",
    icon: "»",
    description: "Резкий рывок на 170 пикс. туда, куда едешь. Сбивает захват ракет. Перезарядка 5 с.",
    cooldown: 5,
    distance: 170,
    time: 0.18
  },
  shield: {
    label: "Щит",
    icon: "◈",
    description: "Купол на 3 с: забирает на себя до 3 урона. Перезарядка 12 с.",
    cooldown: 12,
    duration: 3,
    absorb: 3
  },
  mine: {
    label: "Мина",
    icon: "✷",
    description: "Ставит мину позади танка. Через 1 с она взводится и взрывается рядом с врагом: 3 урона в центре. До 3 мин, перезарядка 6 с.",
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
    label: "Ремонт",
    icon: "✚",
    description: "Чинит 2 прочности за 2 с. Попадание прерывает ремонт. Перезарядка 14 с.",
    cooldown: 14,
    heal: 2,
    duration: 2
  }
};

export const MODULE_IDS = Object.keys(MODULES);

export function moduleOf(actor) {
  return MODULES[actor.moduleId] || null;
}

// Сброс при появлении и возрождении.
export function resetModule(actor, cooldown = 0) {
  actor.moduleCooldown = cooldown;
  actor.dashTimer = 0;
  actor.shieldTimer = 0;
  actor.shieldHp = 0;
  actor.repairTimer = 0;
}

function activate(actor, module) {
  actor.moduleCooldown = module.cooldown;
  if (actor.moduleId === "dash") {
    // Куда едем; стоим — вперёд по прицелу.
    let dx = actor.controls.moveX;
    let dy = actor.controls.moveY;
    if (Math.hypot(dx, dy) < 0.1) {
      dx = actor.aimX;
      dy = actor.aimY;
    }
    const length = Math.hypot(dx, dy) || 1;
    actor.dashX = dx / length;
    actor.dashY = dy / length;
    actor.dashTimer = module.time;
    // Ракеты, нацеленные на нас, теряют захват
    for (const bullet of game.bullets) if (bullet.seekTarget === actor) bullet.seekTarget = null;
    playSound("dash", actor);
  } else if (actor.moduleId === "shield") {
    actor.shieldTimer = module.duration;
    actor.shieldHp = module.absorb;
    playSound("shieldUp", actor);
  } else if (actor.moduleId === "repair") {
    if (actor.health >= actor.maxHealth) {
      actor.moduleCooldown = 0; // чинить нечего — не тратим
      return;
    }
    actor.repairTimer = module.duration;
    playSound("repair", actor);
  } else if (actor.moduleId === "mine") {
    placeMine(actor);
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
  const back = (actor.radius + 16) / (Math.hypot(bx, by) || 1);
  const mine = {
    x: actor.x - bx * back,
    y: actor.y - by * back,
    team: actor.team,
    owner: actor,
    palette: actor.palette,
    arm: module.arm,
    life: module.life
  };
  game.mines.push(mine);
  const mine0 = game.mines.filter((item) => item.owner === actor);
  if (mine0.length > limit) game.mines.splice(game.mines.indexOf(mine0[0]), 1);
  playSound("minePlace", actor);
}

// Каждый кадр до движения. Возвращает true, если танк сейчас в рывке (обычное движение пропускаем).
export function updateModule(actor, dt) {
  const module = moduleOf(actor);
  const controls = actor.controls;
  const wants = controls.module;
  controls.module = false;
  if (!module) return false;
  if (actor.moduleCooldown > 0) actor.moduleCooldown = Math.max(0, actor.moduleCooldown - dt);
  if (wants && actor.moduleCooldown === 0) activate(actor, module);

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
  if (actor.dashTimer > 0) {
    const step = Math.min(actor.dashTimer, dt);
    actor.dashTimer -= step;
    dashMove(actor, step);
    return true;
  }
  return false;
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
    if (mine.arm <= 0 && game.actors.some((actor) => actor.alive && actor.team !== mine.team && actor.kind !== "depot" &&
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
// ремонт — когда враги не видят, мина — когда враг рядом или бот стоит на посту.
export function botModule(actor, enemy, enemyDistance, weapon) {
  const module = moduleOf(actor);
  if (!module || actor.moduleCooldown > 0 || !actor.alive) return;
  const ai = actor.ai;
  ai.moduleThink = (ai.moduleThink || 0) - 1;
  if (ai.moduleThink > 0) return;
  ai.moduleThink = 6 + Math.floor(Math.random() * 6); // примерно раз в 0.1–0.2 с при 60 кадрах
  const hurtRecently = game.elapsed - actor.lastDamageAt < 0.6;
  const controls = actor.controls;
  if (actor.moduleId === "dash") {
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
  } else if (actor.moduleId === "shield") {
    if (hurtRecently && enemy && enemyDistance < 500) controls.module = true;
  } else if (actor.moduleId === "repair") {
    if (actor.health <= actor.maxHealth - 2 && !enemy && game.elapsed - actor.lastDamageAt > 1.2) controls.module = true;
  } else if (actor.moduleId === "mine") {
    const mine = MODULES.mine;
    const nearbyMines = game.mines.filter((item) => item.owner === actor && Math.hypot(item.x - actor.x, item.y - actor.y) < 140).length;
    if (nearbyMines) return;
    if (enemy && enemyDistance < 260) controls.module = true;
    else if (ai.goal && ai.goal.hold && !enemy && Math.random() < 0.05 &&
        game.mines.filter((item) => item.owner === actor).length < mine.max) controls.module = true;
  }
}
