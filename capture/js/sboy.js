// --- «СБОЙ»: глитчи пола и босс DLC «Сбой» (миссии glitch-6 «Отладка» и glitch-7 «Сбой») ---
// Глитч-плитки: квадрат пола сначала мигает меткой (warn), потом «проваливается» (life): кто на нём — теряет броню
// и вязнет. Считает хост; гостю плитки уходят в холодном снимке (cold.gt).
// Босс «Сбой» — копия «Горна» в «Тренажёре»: висит в центре арены, три фазы по прочности:
// 1) сверху: веера пиксельных снарядов, кольцо с просветом, плитки под танками; копии машин из углов;
// 2) (2/3) ПЕРЕВОРОТ: арена становится видом сбоку (map.side) — ударные волны по полу (прыгай), дождь сверху, дроны;
// 3) (1/3) арена обратно сверху, всё сыпется: плитки чаще, «перестановка осей» (управление наоборот на 3 с,
//    с предупреждением), ложные копии танка игрока.
// Гайка — союзник весь бой (с первой секунды): чинит, латает плитки рядом с собой; подбитую — пересобирает (обычное
// возвращение союзника). В 3-й фазе она «держит пол» — латает шире.
import { game } from "./state.js";
import { damageActor, spawnBullet } from "./combat.js";
import { pulseRing, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";

// --- Глитч-плитки ---
export const TILE_SIZE = 120;
const TILE_DAMAGE = 1.6; // в секунду

export function resetGlitchTiles() {
  game.glitchTiles = [];
  game.inverted = 0;
  game.invertWarn = 0;
}

export function spawnGlitchTile(x, y, { size = TILE_SIZE, warn = 1.3, life = 3.5 } = {}) {
  const map = game.map;
  // Ровно по сетке пола — так видно, какая клетка пропадёт
  const cx = Math.max(size / 2, Math.min(map.width - size / 2, Math.floor(x / size) * size + size / 2));
  const cy = Math.max(size / 2, Math.min(map.height - size / 2, Math.floor(y / size) * size + size / 2));
  if (game.glitchTiles.some((tile) => tile.x === cx && tile.y === cy)) return;
  game.glitchTiles.push({ x: cx, y: cy, size, warn, life });
}

function onTile(actor, tile) {
  return Math.abs(actor.x - tile.x) < tile.size / 2 && Math.abs(actor.y - tile.y) < tile.size / 2;
}

export function updateGlitchTiles(dt) {
  if (!game.glitchTiles.length) return;
  for (const tile of game.glitchTiles) {
    if (tile.warn > 0) {
      tile.warn -= dt;
      continue;
    }
    tile.life -= dt;
    for (const actor of game.actors) {
      if (!actor.alive || actor.kind !== "tank" || actor.drone || actor.flying || actor.immovable || !onTile(actor, tile)) continue;
      damageActor(actor, TILE_DAMAGE * dt, null, null, 0, true);
      actor.slowTimer = Math.max(actor.slowTimer || 0, 0.25);
      actor.slowAmount = Math.max(actor.slowAmount || 0, 0.3);
    }
  }
  game.glitchTiles = game.glitchTiles.filter((tile) => tile.warn > 0 || tile.life > 0);
}

// Сбои пола по расписанию миссии: spec = { from, every: [в начале, в конце], count: [в начале, в конце], ramp }.
// Плитки падают у живых игроков (рядом, не обязательно под ними) и в случайных местах.
export function updateGlitchFloor(dt, spec, mission) {
  if (!spec || mission.time < spec.from || mission.ending) return;
  const share = Math.min(1, (mission.time - spec.from) / (spec.ramp || 120));
  const every = spec.every[0] + (spec.every[1] - spec.every[0]) * share;
  mission.glitchTimer = (mission.glitchTimer ?? 1) - dt;
  if (mission.glitchTimer > 0) return;
  mission.glitchTimer = every;
  const count = Math.round(spec.count[0] + (spec.count[1] - spec.count[0]) * share);
  const humans = game.actors.filter((actor) => actor.human && actor.alive);
  for (let index = 0; index < count; index += 1) {
    const near = humans.length && index % 2 === 0 ? humans[index % humans.length] : null;
    const angle = Math.random() * Math.PI * 2;
    const distance = near ? 60 + Math.random() * 260 : 0;
    const x = near ? near.x + Math.cos(angle) * distance : 200 + Math.random() * (game.map.width - 400);
    const y = near ? near.y + Math.sin(angle) * distance : 200 + Math.random() * (game.map.height - 400);
    spawnGlitchTile(x, y);
  }
  playSound("teslaFizzle", humans[0] || null);
}

// Управление наоборот (только у живых игроков): moveX, moveY меняют знак.
export function invertControls(actor, controls) {
  if (!(game.inverted > 0) || !actor.human) return;
  controls.moveX = -controls.moveX;
  controls.moveY = -controls.moveY;
}

// --- Босс ---
const PHASES = [0.66, 0.33];
let helpers = null;

// tools: spawn — spawnEnemy, target — bossTarget, alive — enemiesAlive, ally — spawnSideAlly (campaign.js).
export function setupSboy(boss, spec, tools) {
  helpers = tools;
  Object.assign(boss, {
    kind: "sboy", immovable: true, noRegen: true, baseSpeed: 0, scale: boss.radius / 20,
    controller: sboyController, invulnerable: 0, flying: true
  });
  boss.home = { x: spec.x, y: spec.y };
  boss.floor = spec.floor; // верх пола арены — для ударных волн в виде сбоку
  boss.corners = spec.corners;
  boss.bossState = { mode: "idle", phase: 1, timer: 3, shots: 0, shotTimer: 0, cycle: 0, summonTimer: 14, summonIndex: 0,
    invertTimer: 12, copyTimer: 6, patchTimer: 0 };
  game.boss = boss;
  game.map.side = false;
  const half = boss.radius * 0.7;
  game.obstacles.push({ x: spec.x - half, y: spec.y - half, w: half * 2, h: half * 2, kind: "sboy", id: "sboy-wall", owner: boss });
  game.obstacleVersion += 1;
  boss.x = spec.x;
  boss.y = spec.y;
  spawnGaika(boss);
}

function spawnGaika(boss) {
  if (game.actors.some((actor) => actor.team === 0 && actor.name === "Гайка")) return;
  const gaika = helpers.ally({ id: "gaika", name: "Гайка", hull: "light", weapon: "mender", module: "repair", palette: 2, x: boss.home.x - 300, y: boss.floor - 200 });
  // Она в «Тренажёре» своя — код её бережёт: урон по ней втрое меньше
  if (gaika) gaika.damageScale = 0.35;
  say("Гайка: Я с тобой, Искра! Чиню броню и латаю пол, где стою, — держись ближе ко мне!", 2);
}

function say(text, delay = 0) {
  const mission = game.mission;
  if (!mission) return;
  mission.sboySay = mission.sboySay || [];
  mission.sboySay.push({ at: mission.time + delay, text });
}

function flushSay() {
  const mission = game.mission;
  if (!mission || !mission.sboySay || !mission.sboySay.length) return;
  const due = mission.sboySay.filter((entry) => mission.time >= entry.at);
  if (!due.length) return;
  mission.sboySay = mission.sboySay.filter((entry) => mission.time < entry.at);
  for (const entry of due) announce(entry.text);
}

function humans() {
  return game.actors.filter((actor) => actor.human && actor.alive);
}

function summon(boss) {
  const state = boss.bossState;
  if (helpers.alive() >= 7) return;
  state.summonIndex += 1;
  const lists = state.phase === 1 ? [["trooper", "runner"], ["scout", "shotgun"]] : state.phase === 2 ? [["drone", "drone"], ["drone", "wasp"]] : [["heavy", "runner"], ["lancer", "jumper"]];
  const types = lists[state.summonIndex % lists.length];
  types.forEach((type, index) => {
    const corner = boss.corners[(state.summonIndex * 2 + index) % boss.corners.length];
    helpers.spawn({ type, x: corner.x, y: corner.y, order: "hunt" });
    sparks(corner.x, corner.y, "#ff6ad5", 10, 220);
  });
}

// Ложные копии: враги, раскрашенные и названные как танк игрока
function falseCopies(boss) {
  const player = game.player || humans()[0];
  if (!player || helpers.alive() >= 8) return;
  for (let index = 0; index < 2; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    helpers.spawn({
      type: "trooper", x: boss.x + Math.cos(angle) * 360, y: boss.y + Math.sin(angle) * 360, order: "hunt",
      disguise: { name: player.name, palette: player.paletteIndex || 0, hull: player.hullId, weapon: player.weaponId }
    });
  }
  pulseRing(boss.x, boss.y, 300, "#ff6ad5");
  announce("Сбой: КОПИЯ… КОПИЯ… КТО ИЗ НИХ ТЫ?");
}

function enterPhase(boss, phase) {
  const state = boss.bossState;
  state.phase = phase;
  state.mode = "idle";
  state.timer = 3;
  boss.invulnerable = 2.5;
  shakeScreen(16, boss);
  playSound("shieldBreak", boss);
  sparks(boss.x, boss.y, "#ff6ad5", 30, 340);
  game.glitchTiles = [];
  if (phase === 2) {
    game.map.side = true;
    announce("Сбой: ПЕРЕВОРОТ. ПРАВИЛА — МОИ.");
    say("Гайка: Искра, он перевернул арену! Волны идут по полу — прыгай через них!", 2);
    say("Кронверк: Полки над полом держатся. С них удобно бить по ядру", 8);
  } else {
    game.map.side = false;
    boss.damageScale = 1.3;
    for (const actor of game.actors) if (actor.alive && actor.fallVel) actor.fallVel = 0;
    announce("Сбой: ОШИБКА. ОШИБКА. ВСЁ — ОШИБКА.");
    say("Гайка: Он ломает всё подряд! Я держу пол шире — не отходи от меня!", 2);
    state.invertTimer = 10;
    state.copyTimer = 5;
  }
}

function pickAttack(boss) {
  const state = boss.bossState;
  state.cycle += 1;
  const pick = state.cycle % 3;
  if (state.phase === 2) {
    state.mode = pick === 1 ? "wave" : pick === 2 ? "rain" : "fan";
    state.shots = state.mode === "wave" ? 3 : state.mode === "rain" ? 6 : 3;
  } else if (state.phase === 1) {
    state.mode = pick === 1 ? "fan" : pick === 2 ? "tiles" : "ring";
    state.shots = state.mode === "fan" ? 3 : state.mode === "tiles" ? 2 : 1;
  } else {
    state.mode = pick === 1 ? "ring" : pick === 2 ? "tiles" : "fan";
    state.shots = state.mode === "fan" ? 4 : state.mode === "tiles" ? 3 : 2;
  }
  state.shotTimer = 0.3;
}

function pixelShot(boss, angle, speed = 360, damage = 0.6) {
  spawnBullet(boss, angle, { speed, damage, range: 1500, radius: 9, coverDamage: 1, knockback: 8 }, { kind: "slag" });
}

function sboyController(boss, dt) {
  const controls = boss.controls;
  controls.fire = false;
  controls.reload = false;
  controls.moveX = 0;
  controls.moveY = 0;
  if (!boss.alive) return;
  const state = boss.bossState;
  flushSay();
  // Висит на месте, чуть «дрожит» (рисунок); в виде сбоку не падает (flying)
  boss.x = boss.home.x;
  boss.y = boss.home.y;
  const share = boss.health / boss.maxHealth;
  if (state.phase === 1 && share <= PHASES[0]) enterPhase(boss, 2);
  if (state.phase === 2 && share <= PHASES[1]) enterPhase(boss, 3);

  // Управление наоборот: предупреждение 2 с, потом 3 с наоборот
  if (game.invertWarn > 0) {
    game.invertWarn -= dt;
    if (game.invertWarn <= 0) {
      game.inverted = 3;
      playSound("teslaZap", null);
    }
  } else if (game.inverted > 0) {
    game.inverted = Math.max(0, game.inverted - dt);
    if (game.inverted === 0) announce("Оси на месте");
  }

  // Гайка латает пол вокруг себя (весь бой; в 3-й фазе — шире)
  state.patchTimer -= dt;
  const gaika = game.actors.find((actor) => actor.alive && actor.team === 0 && actor.name === "Гайка");
  if (gaika && state.patchTimer <= 0) {
    state.patchTimer = 0.5;
    const reach = state.phase === 3 ? 230 : 170;
    const before = game.glitchTiles.length;
    game.glitchTiles = game.glitchTiles.filter((tile) => Math.hypot(tile.x - gaika.x, tile.y - gaika.y) > reach);
    if (game.glitchTiles.length < before) sparks(gaika.x, gaika.y, "#7dffcf", 8, 160);
  }

  state.summonTimer -= dt;
  if (state.summonTimer <= 0) {
    state.summonTimer = state.phase === 3 ? 22 : 18;
    summon(boss);
  }
  if (state.phase === 3) {
    state.invertTimer -= dt;
    if (state.invertTimer <= 0) {
      state.invertTimer = 26;
      game.invertWarn = 2;
      announce("Сбой: ПЕРЕСТАНОВКА ОСЕЙ ЧЕРЕЗ 2… 1…");
    }
    state.copyTimer -= dt;
    if (state.copyTimer <= 0) {
      state.copyTimer = 30;
      falseCopies(boss);
    }
    // Пол сыплется сам
    state.rainTiles = (state.rainTiles ?? 2) - dt;
    if (state.rainTiles <= 0) {
      state.rainTiles = 2.2;
      for (let index = 0; index < 3; index += 1) {
        spawnGlitchTile(200 + Math.random() * (game.map.width - 400), 200 + Math.random() * (game.floorTop || game.map.height - 400));
      }
    }
  }

  const target = helpers.target(boss);
  if (!target) return;
  const dx = target.x - boss.x;
  const dy = target.y - boss.y;
  controls.aimX = target.x;
  controls.aimY = target.y;
  const base = Math.atan2(dy, dx);
  state.timer -= dt;
  if (state.mode === "idle") {
    if (state.timer > 0) return;
    pickAttack(boss);
    return;
  }
  state.shotTimer -= dt;
  if (state.shotTimer > 0) return;
  state.shots -= 1;
  if (state.mode === "fan") {
    state.shotTimer = 0.55;
    const count = state.phase === 3 ? 7 : 5;
    const spread = 0.9;
    for (let index = 0; index < count; index += 1) pixelShot(boss, base - spread / 2 + spread * index / (count - 1) + (state.shots % 2 ? 0.05 : -0.05), 400);
    playSound("smokeShot", boss);
  } else if (state.mode === "ring") {
    state.shotTimer = 1;
    const count = 28;
    const hole = Math.floor(Math.random() * count);
    const offset = Math.random() * Math.PI * 2;
    for (let index = 0; index < count; index += 1) {
      if ((index - hole + count) % count < 5) continue;
      pixelShot(boss, offset + index * Math.PI * 2 / count, 200, 0.8);
    }
    playSound("flame", boss);
    shakeScreen(5, boss);
  } else if (state.mode === "tiles") {
    state.shotTimer = 0.8;
    for (const victim of humans()) {
      spawnGlitchTile(victim.x, victim.y, { warn: 1.1 });
      spawnGlitchTile(victim.x + (victim.velX || 0) * 0.8, victim.y + (victim.velY || 0) * 0.8, { warn: 1.3 });
    }
    playSound("teslaFizzle", boss);
  } else if (state.mode === "wave") {
    // Ударная волна по полу в обе стороны: низкий снаряд у самого пола — перепрыгнуть
    state.shotTimer = 0.9;
    const y = boss.floor - 16;
    for (const direction of [-1, 1]) {
      spawnBullet(boss, direction > 0 ? 0 : Math.PI, { speed: 330, damage: 1.2, range: 2600, radius: 15, coverDamage: 0, knockback: 20 },
        { kind: "slag", x: boss.x + direction * (boss.radius + 20), y });
    }
    shakeScreen(7, boss);
    playSound("pressSlam", boss);
  } else if (state.mode === "rain") {
    // Пиксельный дождь сверху с просветами
    state.shotTimer = 0.45;
    const width = game.map.width;
    const gap = Math.floor(Math.random() * 6);
    for (let column = 0; column < 12; column += 1) {
      if (column === gap || column === gap + 6) continue;
      const x = (column + 0.5) * width / 12 + (Math.random() - 0.5) * 60;
      spawnBullet(boss, Math.PI / 2, { speed: 300, damage: 0.7, range: 1800, radius: 8, coverDamage: 0, knockback: 6 }, { kind: "slag", x, y: 60 });
    }
  }
  if (state.shots <= 0) {
    state.mode = "idle";
    state.timer = state.phase === 3 ? 1.4 : 1.8;
  }
}
