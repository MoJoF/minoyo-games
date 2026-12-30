// --- «ГОРН»: ядро завода, босс мира «Завод» (миссия factory-6) ---
// Стоит в центре зала, как форт «Наковальня». Три фазы по прочности:
// 1) заслонки закрыты (урон не проходит) — с конвейеров выезжают танки; потом заслонки открываются на 5 с,
//    ядро бьёт веером и навесом. Бить, пока открыто.
// 2) (2/3 прочности) перегрев: кольца шлака с просветом (уезжать в просвет или за укрытие), прессовые снаряды
//    по меткам под танками, заслонки чаще. Танки с лент — тяжелее.
// 3) (40%) Кронверк открывает заслонки насовсем: урон по ядру ×1.5, но ядро бьёт очередями трассеров
//    и ракетами, а трубы затягивают зал дымом.
// Считает всё хост; гостю уходят mode, заслонки (domed) и фаза в холодном снимке (cold.boss).
import { game } from "./state.js";
import { bossPace } from "./ai.js";
import { spawnBullet, spawnShell } from "./combat.js";
import { shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { TEXT } from "./texts.js";

// Доп. задание «Насосы шлака» (награда bossDisarm, spec.disarm = "slag"): колец шлака больше нет
const noSlag = () => Boolean(game.mission && game.mission.bossDisarm === "slag");

const PHASES = [0.66, 0.4]; // доля прочности, ниже которой начинается фаза 2 и 3 (третья длиннее: урон по ядру в ней ×1.5)
const SHUT = [7, 5.5]; // сколько заслонки закрыты в фазе 1 и 2
const OPEN = [5.5, 4.5]; // сколько открыты
const SUMMONS = [["trooper", "runner"], ["shotgun", "wasp"], ["heavy", "rammer"], ["berserk", "repairer"]];
const LATE_SUMMONS = [["heavy", "repairer"], ["rammer", "gunner"], ["jammer", "berserk"]];
const SMOKE_EVERY = 24;
const SMOKE_TIME = 10;

let helpers = null;

// spawn — spawnEnemy, target — bossTarget, alive — enemiesAlive из campaign.js (чтобы не было кольца импортов).
export function setupGorn(gorn, spec, tools) {
  helpers = tools;
  Object.assign(gorn, {
    kind: "forge", immovable: true, noRegen: true, baseSpeed: 0, scale: gorn.radius / 20,
    controller: gornController, invulnerable: 0, domed: true
  });
  gorn.mouths = spec.mouths || [
    { x: spec.x - 900, y: spec.y - 300 }, { x: spec.x + 900, y: spec.y - 300 },
    { x: spec.x - 1000, y: spec.y + 600 }, { x: spec.x + 1000, y: spec.y + 600 }
  ];
  gorn.bossState = {
    mode: "idle", phase: 1, timer: 2.5, shots: 0, shotTimer: 0, cycle: 0, sweep: 0,
    shutTimer: 4, opened: 0, summonIndex: 0, lateTimer: 18, smokeTimer: 6
  };
  game.boss = gorn;
  const half = gorn.radius * 0.72;
  game.obstacles.push({ x: spec.x - half, y: spec.y - half, w: half * 2, h: half * 2, kind: "forge", id: "gorn-wall", owner: gorn });
  game.obstacleVersion += 1;
  gorn.x = spec.x;
  gorn.y = spec.y;
  // Спящий «Горн» (подъезд в новом финале): стоит под закрытыми заслонками и ничего не делает
  if (spec.dormant) gorn.controller = dormantController;
}

function dormantController(gorn) {
  Object.assign(gorn.controls, { fire: false, reload: false, moveX: 0, moveY: 0 });
}

function summon(gorn, late) {
  const state = gorn.bossState;
  if (helpers.alive() >= (late ? 6 : 8)) return;
  const count = state.summonIndex;
  const start = (count * 2) % gorn.mouths.length;
  state.summonIndex += 1;
  // Ранние пары попроще, во второй фазе — тяжелее, в третьей — свой список
  const types = late ? LATE_SUMMONS[count % LATE_SUMMONS.length] : SUMMONS[count % 2 + (state.phase >= 2 ? 2 : 0)];
  types.forEach((type, index) => {
    const mouth = gorn.mouths[(start + index) % gorn.mouths.length];
    helpers.spawn({ type, x: mouth.x, y: mouth.y, order: "hunt" });
    sparks(mouth.x, mouth.y, "#ffb347", 8, 200);
  });
  announce(state.summonIndex === 1 ? TEXT.gorn["summon.1"] : TEXT.gorn["summon.2"]);
}

function setShutters(gorn, open) {
  const state = gorn.bossState;
  gorn.domed = !open;
  if (open) {
    state.opened += 1;
    state.shutTimer = OPEN[state.phase - 1] || 5;
    playSound("shieldBreak", gorn);
    shakeScreen(6, gorn);
    if (state.opened <= 2 || state.phase === 2 && state.opened % 3 === 0) announce(TEXT.gorn["setShutters.1"]);
  } else {
    state.shutTimer = SHUT[state.phase - 1] || 6;
    playSound("shieldUp", gorn);
    summon(gorn, false);
  }
}

function enterPhase(gorn, phase) {
  const state = gorn.bossState;
  const mission = game.mission;
  state.phase = phase;
  state.mode = "idle";
  state.timer = 2;
  shakeScreen(14, gorn);
  playSound("shieldBreak", gorn);
  sparks(gorn.x, gorn.y, "#ff7a2e", 24, 320);
  if (phase === 2) {
    setShutters(gorn, false);
    announce(TEXT.gorn["enterPhase.1"]);
    // Насосы шлака взорваны — колец не будет, и реплики про них не нужны
    if (noSlag()) queueSay(mission, 1.5, TEXT.gorn["enterPhase.2#noSlag"]);
    else {
      queueSay(mission, 1.5, TEXT.gorn["enterPhase.2"]);
      queueSay(mission, 4, TEXT.gorn["enterPhase.3"]);
    }
    queueSay(mission, 11, TEXT.gorn["enterPhase.4"]);
  } else {
    gorn.domed = false;
    gorn.damageScale = 1.5;
    if (mission) mission.blizzardUntil = mission.time + SMOKE_TIME;
    state.smokeTimer = SMOKE_EVERY;
    announce(TEXT.gorn["enterPhase.5"]);
    queueSay(mission, 6, TEXT.gorn["enterPhase.6"]);
    queueSay(mission, 12, TEXT.gorn["enterPhase.7"]);
  }
}

// Реплика через несколько секунд (очередь в mission.gornSay, разбирается в контроллере).
function queueSay(mission, delay, text) {
  if (!mission) return;
  mission.gornSay = mission.gornSay || [];
  mission.gornSay.push({ at: mission.time + delay, text });
}

function flushSay(mission) {
  if (!mission || !mission.gornSay || !mission.gornSay.length) return;
  const due = mission.gornSay.filter((entry) => mission.time >= entry.at);
  if (!due.length) return;
  mission.gornSay = mission.gornSay.filter((entry) => mission.time < entry.at);
  for (const entry of due) announce(entry.text);
}

function victims(gorn) {
  return game.actors.filter((actor) => actor.alive && actor.team !== gorn.team && actor.kind === "tank" &&
    Math.hypot(actor.x - gorn.x, actor.y - gorn.y) < 1500);
}

// Кольцо шлака: count капель по кругу, просвет из gap капель подряд в случайном месте.
function slagRing(gorn, count, gap) {
  const offset = Math.random() * Math.PI * 2;
  const hole = Math.floor(Math.random() * count);
  for (let index = 0; index < count; index += 1) {
    if ((index - hole + count) % count < gap) continue;
    spawnBullet(gorn, offset + index * Math.PI * 2 / count,
      { speed: 185, damage: 1, range: 1300, radius: 13, coverDamage: 1, knockback: 14 }, { kind: "slag" });
  }
  playSound("flame", gorn);
  shakeScreen(5, gorn);
}

function pickAttack(state) {
  state.cycle += 1;
  if (state.phase === 1) {
    if (state.cycle % 2) {
      state.mode = "salvo";
      state.shots = 3;
      state.shotTimer = 0.2;
    } else {
      state.mode = "barrage";
      state.shots = 3;
      state.shotTimer = 0.2;
    }
  } else if (state.phase === 2) {
    const pick = state.cycle % 3;
    if (pick === 1) {
      state.mode = "ringCharge";
      state.timer = 1;
    } else if (pick === 2) {
      state.mode = "presses";
      state.shots = 3;
      state.shotTimer = 0.2;
    } else {
      state.mode = "salvo";
      state.shots = 3;
      state.shotTimer = 0.2;
    }
  } else {
    const pick = state.cycle % 3;
    if (pick === 1) {
      state.mode = "sweep";
      state.shots = 26;
      state.shotTimer = 0.4;
      state.sweep = -1;
    } else if (pick === 2) {
      state.mode = "rockets";
      state.shots = 2;
      state.shotTimer = 0.3;
    } else {
      state.mode = "ringCharge";
      state.timer = 0.9;
    }
  }
  // Насосы шлака взорваны — вместо кольца: во второй фазе болванки, в третьей — очередь трассеров
  if (state.mode === "ringCharge" && noSlag()) {
    if (state.phase === 2) {
      state.mode = "presses";
      state.shots = 3;
      state.shotTimer = 0.2;
    } else {
      state.mode = "sweep";
      state.shots = 26;
      state.shotTimer = 0.4;
      state.sweep = -1;
    }
  }
  if (state.mode === "ringCharge") playSound("railCharge", game.boss);
}

function gornController(gorn, dt) {
  const controls = gorn.controls;
  controls.fire = false;
  controls.reload = false;
  controls.moveX = 0;
  controls.moveY = 0;
  if (!gorn.alive) return;
  const state = gorn.bossState;
  const mission = game.mission;
  flushSay(mission);
  const share = gorn.health / gorn.maxHealth;
  if (state.phase === 1 && share <= PHASES[0]) enterPhase(gorn, 2);
  if (state.phase === 2 && share <= PHASES[1]) enterPhase(gorn, 3);

  // Заслонки (фазы 1–2)
  if (state.phase < 3) {
    state.shutTimer -= dt;
    if (state.shutTimer <= 0) setShutters(gorn, gorn.domed);
  } else {
    // Третья фаза: подмога реже, дым из труб волнами
    state.lateTimer -= dt;
    if (state.lateTimer <= 0) {
      state.lateTimer = 20;
      summon(gorn, true);
    }
    state.smokeTimer -= dt;
    if (state.smokeTimer <= 0 && mission) {
      state.smokeTimer = SMOKE_EVERY;
      mission.blizzardUntil = mission.time + SMOKE_TIME;
    }
  }

  const target = helpers.target(gorn);
  if (!target) return;
  const dx = target.x - gorn.x;
  const dy = target.y - gorn.y;
  const distance = Math.hypot(dx, dy) || 1;
  controls.aimX = target.x;
  controls.aimY = target.y;
  if (distance > 1600) return;
  const base = Math.atan2(dy, dx);
  state.timer -= state.mode === "idle" ? dt * bossPace() : dt;
  if (state.mode === "idle") {
    // В первой фазе ядро стреляет, только пока заслонки открыты
    if (state.timer > 0 || state.phase === 1 && gorn.domed) return;
    pickAttack(state);
  } else if (state.mode === "salvo") {
    state.shotTimer -= dt;
    if (state.shotTimer > 0) return;
    state.shotTimer = 0.5;
    state.shots -= 1;
    const count = state.phase === 1 ? 5 : 7;
    const spread = 0.75;
    const tilt = state.shots % 2 ? 0.05 : -0.05;
    for (let index = 0; index < count; index += 1) {
      spawnBullet(gorn, base + tilt - spread / 2 + spread * index / (count - 1), { speed: 430, damage: 1, range: 1200, radius: 8, coverDamage: 1, knockback: 8 });
    }
    gorn.recoil = 1;
    playSound("smokeShot", gorn);
    if (state.shots <= 0) finish(state);
  } else if (state.mode === "barrage" || state.mode === "presses") {
    // Навесом: «barrage» — обычные снаряды, «presses» — тяжёлые болванки с большой меткой и долгим полётом
    state.shotTimer -= dt;
    if (state.shotTimer > 0) return;
    const heavy = state.mode === "presses";
    state.shotTimer = heavy ? 0.7 : 0.45;
    state.shots -= 1;
    for (const victim of victims(gorn).slice(0, 4)) {
      const lead = heavy ? 0.5 : 0.9;
      const scatter = state.shots % 2 ? 0 : 110 * Math.random();
      const angle = Math.random() * Math.PI * 2;
      spawnShell(gorn, victim.x + (victim.velX || 0) * lead + Math.cos(angle) * scatter, victim.y + (victim.velY || 0) * lead + Math.sin(angle) * scatter,
        heavy ? { damage: 2.5, splashEdge: 1, splash: 100, flight: 1.7, coverDamage: 3, knockback: 30 }
          : { damage: 2, splashEdge: 0.8, splash: 80, flight: 1.3, coverDamage: 2 });
    }
    gorn.recoil = 1;
    playSound(heavy ? "pressSlam" : "mortarShot", gorn);
    if (state.shots <= 0) finish(state);
  } else if (state.mode === "ringCharge") {
    if (state.timer > 0) return;
    state.mode = "ring";
    state.shots = state.phase === 3 ? 2 : 1 + (state.cycle % 2);
    state.shotTimer = 0;
  } else if (state.mode === "ring") {
    state.shotTimer -= dt;
    if (state.shotTimer > 0) return;
    state.shotTimer = 1.1;
    state.shots -= 1;
    slagRing(gorn, state.phase === 3 ? 30 : 26, state.phase === 3 ? 4 : 5);
    if (state.shots <= 0) finish(state);
  } else if (state.mode === "sweep") {
    // Очередь трассеров, которая проходит веером через цель (как у «Пулемётчика», только шире)
    state.shotTimer -= dt;
    if (state.shotTimer > 0) return;
    state.shotTimer = 0.07;
    state.shots -= 1;
    state.sweep = Math.min(1, state.sweep + 2 / 26);
    for (const side of [-1, 1]) {
      const angle = base + state.sweep * 0.6 * side + (Math.random() - 0.5) * 0.04;
      spawnBullet(gorn, angle, { speed: 720, damage: 0.5, range: 1100, radius: 4, coverDamage: 0.5, knockback: 3 }, { kind: "tracer" });
    }
    if (state.shots % 3 === 0) playSound("shredderShot", gorn);
    gorn.recoil = 0.6;
    if (state.shots <= 0) finish(state);
  } else if (state.mode === "rockets") {
    state.shotTimer -= dt;
    if (state.shotTimer > 0) return;
    state.shotTimer = 0.6;
    state.shots -= 1;
    for (let index = 0; index < 4; index += 1) {
      const angle = base + (index - 1.5) * 0.45;
      spawnBullet(gorn, angle, { speed: 240, damage: 1.5, range: 1100, radius: 5.5, coverDamage: 1, knockback: 8 }, {
        kind: "rocket", homing: true, age: 0, seekDelay: 0.4, seekCone: 0.8, turnRate: 1.9, maxSpeed: 480, acceleration: 380, seekTarget: null
      });
    }
    playSound("rocketShot", gorn);
    if (state.shots <= 0) finish(state);
  }
}

function finish(state) {
  state.mode = "idle";
  state.timer = state.phase === 3 ? 1.6 : state.phase === 2 ? 2 : 1.4;
}
