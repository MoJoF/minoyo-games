// --- «ЛЕСНОЙ ДРЕДНОУТ» (forest-6): СЦЕНЫ 2 И 3 ---
// Сцена 1 — бой у логова (bossController, campaign.js) до leave.at прочности: Дредноут уходит (bossRetreat, js/boss-common.js).
// Сцена 2 (rideGoal) — вид сбоку: Дредноут цепляет свой состав лесовозов и несётся на Берёзовку, отряд — на крышах.
//   Разбить дизели (map.ride.diesels): каждый открывает заслон дальше, последний — двигатель самого Дредноута.
//   Мешают: ветки над крышами (sweeps), брёвна, которые он катит навстречу (враг rollLog), пилы (map.saws), огонь из
//   труб (map.vents), разрывы между платформами (pitWatch).
// Сцена 3 (lairGoal) — вид сверху, овраг: Дредноут прячется в чаще (mode "hidden") и таранит из засады через всю поляну.
//   Встань так, чтобы за тобой был камень, — врежется, броня треснет, можно бить. Камень разбивается (game.bossFx.gone).
import { game } from "./state.js";
import { bossPace } from "./ai.js";
import { damageActor, plowTrees, spawnBullet, spawnShell } from "./combat.js";
import { explosion, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { isBlocked } from "./world.js";
import {
  aliveHumans, bossChips, bossClock, bossMarkers, checkpointWatch, finale, hazardHit, nearestTank, patchUp, pitWatch, still, syncBossWalls, wounded
} from "./boss-common.js";

// --- Состав лесовозов ---
export const BRANCH = { warn: 1.5, speed: 820, ahead: 1500, half: 46 }; // ветка: предупреждение, скорость, откуда летит, полуширина
export const LOG_RADIUS = 24;
const STOP_TIME = 2.2; // состав тормозит, когда разбит последний дизель

// Сколько проехали: скорость меняется рывками, поэтому [сколько было, с какого момента, скорость]
export function rideDistance(fx, time = bossClock()) {
  if (!fx || !fx.roll) return 0;
  const [base, since, speed] = fx.roll;
  if (fx.stop == null) return base + speed * (time - since);
  const slow = Math.min(STOP_TIME, Math.max(0, time - fx.stop));
  return base + speed * (fx.stop - since) + speed * (slow - slow * slow / (2 * STOP_TIME));
}

// Где сейчас ветка: x середины или null — ещё летит издалека
export function branchX([at, , , from], time = bossClock()) {
  return from - BRANCH.speed * (time - at - BRANCH.warn);
}

// Пила ездит туда-сюда по прорези в палубе
export function sawX(saw, time = bossClock()) {
  const t = (((time + (saw.offset || 0)) / saw.period) % 1 + 1) % 1;
  const k = t < 0.5 ? t * 2 : 2 - t * 2;
  return saw.x1 + (saw.x2 - saw.x1) * (k * k * (3 - 2 * k));
}

// Огонь из трубы: 0 — тихо, 0…1 — разгорается (предупреждение), 1 — жжёт
export function ventPower(vent, time = bossClock()) {
  const t = ((time + (vent.offset || 0)) % vent.period + vent.period) % vent.period;
  if (t < vent.on) return 1;
  const left = vent.period - t;
  return left < vent.warn ? 0.35 * (1 - left / vent.warn) : 0;
}

// Ловушки карты с видом сбоку: пилы и огонь
export function updateTraps() {
  const time = bossClock();
  for (const saw of game.map.saws || []) {
    const x = sawX(saw, time);
    for (const actor of aliveHumans()) {
      if (Math.hypot(actor.x - x, actor.y - saw.y) > saw.r + actor.radius - 6) continue;
      if (hazardHit(actor, 1, Math.sign(actor.x - x) || -1, 0, 50)) {
        sparks(x, actor.y, "#ffd36b", 14, 260);
        actor.fallVel = -520;
        actor.grounded = false;
      }
    }
  }
  for (const vent of game.map.vents || []) {
    if (ventPower(vent, time) < 1) continue;
    for (const actor of aliveHumans()) {
      if (actor.x < vent.x - actor.radius * 0.6 || actor.x > vent.x + vent.w + actor.radius * 0.6 || actor.y > vent.y + 10 || actor.y + actor.radius < vent.y - vent.h) continue;
      hazardHit(actor, 1, actor.x < vent.x + vent.w / 2 ? -1 : 1, 0, 46);
    }
  }
}

// Бревно, которое Дредноут катит по крышам навстречу: подпрыгивает на уступах, падает в разрывы. Разбить или перепрыгнуть
export function setupRollLog(log) {
  Object.assign(log, { kind: "rollLog", immovable: true, noRegen: true, noLabel: true, controller: rollLogController });
  log.roll = { vx: -250, vy: -80, stuck: 0 };
}
function rollLogController(log, dt) {
  still(log);
  if (!log.alive) return;
  const roll = log.roll;
  const r = log.radius;
  roll.vy = Math.min(900, roll.vy + 1800 * dt);
  const nextY = log.y + roll.vy * dt;
  let grounded = false;
  if (isBlocked(log.x, nextY, r)) {
    if (roll.vy > 0) {
      grounded = true;
      roll.vy = roll.vy > 260 ? -roll.vy * 0.4 : 0;
    } else roll.vy = 0;
  } else log.y = nextY;
  const nextX = log.x + roll.vx * dt;
  if (!isBlocked(nextX, log.y, r)) {
    log.x = nextX;
    roll.stuck = 0;
  } else {
    // Уступ — подскакивает; упёрлось надолго (заслон, высокий штабель) — разлетается
    if (grounded) roll.vy = -660;
    roll.stuck += dt;
  }
  log.hullAngle = (log.hullAngle || 0) + roll.vx * dt / r;
  for (const actor of aliveHumans()) {
    if (Math.hypot(actor.x - log.x, actor.y - log.y) > r + actor.radius - 5) continue;
    if (hazardHit(actor, 1, -1, 0, 46)) roll.stuck = 9;
  }
  if (roll.stuck > 0.9 || log.x < 40 || log.y > (game.map.ride ? game.map.ride.voidY : game.map.height) - 10) {
    log.alive = false;
    sparks(log.x, log.y, "#c58a4e", 14, 240);
    playSound("coverBreak", log);
  }
}

// spec: { lines: { start, branch, log, diesel: [], fall }, logEvery, branchEvery, victory }
export function rideGoal(spec, mission, api) {
  const ride = game.map.ride;
  const lines = spec.lines;
  const now = () => game.elapsed;
  const fx = game.bossFx = { roll: [0, now(), ride.speed], sweeps: [], stop: null };
  const diesels = ride.diesels.map((spot, index) => {
    const diesel = api.createStructure("diesel", { ...spot, health: api.scaled(spot.health) }, 1, "diesel-" + index);
    return Object.assign(diesel, { structure: true, disposable: true, damageScale: 1, radius: Math.min(spot.w, spot.h) / 2 + 6, heart: Boolean(spot.heart) });
  });
  const state = { broken: 0, nextBranch: spec.firstBranch, nextLog: spec.firstLog, branchSaid: false, logSaid: false, fallSaid: false, stopAt: null, booms: 0 };
  const lead = () => Math.max(0, ...aliveHumans().map((actor) => actor.x));
  const watchPit = pitWatch({ voidY: ride.voidY, onFall: () => {
    if (state.fallSaid) return;
    state.fallSaid = true;
    api.say(lines.fall);
  } });
  const watchCheckpoints = checkpointWatch(mission, ride.checkpoints, (actor, point) => actor.x > point.x && actor.grounded);
  const zoneAt = (zones, x) => (zones || []).some(([from, to]) => x >= from && x <= to);

  function updateBranches() {
    const time = now();
    fx.sweeps = fx.sweeps.filter((sweep) => time < sweep[0] + BRANCH.warn + 4.2);
    for (const sweep of fx.sweeps) {
      const x = branchX(sweep, time);
      const [, top, bottom] = sweep;
      for (const actor of aliveHumans()) {
        if (Math.abs(actor.x - x) > BRANCH.half + actor.radius * 0.6 || actor.y + actor.radius * 0.7 < top || actor.y - actor.radius * 0.7 > bottom) continue;
        if (hazardHit(actor, 1, -1, 0, 60)) sparks(actor.x, actor.y, "#6fae4a", 16, 260);
      }
    }
    if (mission.time < state.nextBranch) return;
    const x = lead();
    state.nextBranch = mission.time + spec.branchEvery * (0.8 + Math.random() * 0.5);
    if (!zoneAt(ride.branchZones, x)) return;
    const [top, bottom] = ride.branch;
    fx.sweeps.push([Math.round(time * 100) / 100, top, bottom, Math.round(x + BRANCH.ahead)]);
    playSound("treeFall", { x: x + 400, y: top });
    if (!state.branchSaid) {
      state.branchSaid = true;
      api.say({ ...lines.branch, urgent: true });
    }
  }
  function updateLogs() {
    if (mission.time < state.nextLog) return;
    const x = lead();
    state.nextLog = mission.time + spec.logEvery * (0.8 + Math.random() * 0.4);
    if (!zoneAt(ride.logZones, x)) return;
    const from = Math.min(x + 760, ride.logLimit);
    if (from - x < 260) return;
    api.spawn({ type: "rollLog", x: from, y: ride.deckY - 330 });
    playSound("logRoll", { x: from, y: ride.deckY - 200 });
    if (!state.logSaid) {
      state.logSaid = true;
      api.say({ ...lines.log, urgent: true });
    }
  }
  function brake() {
    state.stopAt = mission.time;
    fx.stop = Math.round(now() * 100) / 100;
    game.controlsLocked = true;
    game.ambientShake = 4;
    const heart = ride.diesels[ride.diesels.length - 1];
    game.cameraFocus = { x: heart.x + 60, y: heart.y - 40, r: 330, solo: true };
    for (const actor of game.actors) if (actor.alive && actor.team === 1 && !actor.structure) actor.alive = false;
    api.say({ ...lines.stop, urgent: true });
    playSound("quake", heart);
  }
  return {
    update() {
      if (this.done) return;
      if (state.stopAt !== null) {
        const time = mission.time - state.stopAt;
        const heart = ride.diesels[ride.diesels.length - 1];
        if (time > state.booms * 0.32 && time < STOP_TIME + 0.6) {
          state.booms += 1;
          const x = heart.x + (Math.random() * 2 - 0.6) * 260;
          const y = heart.y - Math.random() * 170;
          explosion(x, y, "#ff8a3d", 0.9 + Math.random() * 0.6);
          shakeScreen(9, { x, y });
          playSound("explosion", { x, y });
        }
        if (time > STOP_TIME + 0.9) {
          this.done = true;
          api.complete("");
        }
        return;
      }
      watchPit();
      watchCheckpoints();
      updateTraps();
      updateBranches();
      updateLogs();
      const broken = diesels.filter((diesel) => !diesel.alive).length;
      if (broken === state.broken) return;
      state.broken = broken;
      diesels.forEach((diesel, index) => {
        if (diesel.alive || mission.events.has("diesel:" + index)) return;
        mission.events.add("diesel:" + index);
        explosion(diesel.x, diesel.y, "#ff8a3d", 1.8);
        shakeScreen(12, diesel);
        playSound("barrelBlast", diesel);
        game.fires.push({ x: diesel.x, y: diesel.y + 20, r: 26, until: Infinity });
        if (lines.diesel[index]) api.say(lines.diesel[index]);
        patchUp(2);
      });
      // Без дизеля состав едет чуть медленнее; без последнего — встаёт
      fx.roll = [Math.round(rideDistance(fx, now())), Math.round(now() * 100) / 100, Math.round(ride.speed * (1 - 0.12 * broken))];
      if (broken === diesels.length) brake();
    },
    chips: () => [{ text: spec.chip(diesels.filter((diesel) => !diesel.alive).length, diesels.length), color: "#ffb347" }],
    markers() {
      const next = diesels.find((diesel) => diesel.alive);
      return next ? [{ x: next.x, y: next.y, color: "#ff8a3d", label: "✖", goal: true }] : [];
    }
  };
}

// --- Овраг ---
const HIDE = 150;       // насколько глубже края поляны он прячется
const CHARGE = { speed: 690, aim: 1.25, first: 1.9 };
const STUN = 4.6;
const ARMOR = 0.3;      // пока броня цела — столько урона проходит
const CRACKED = 1.15;

// На сколько точка за краем поляны (эллипс): 1 — ровно край
const lairEdge = (x, y, pad = 0) => {
  const { cx, cy, rx, ry } = game.map.lair;
  return Math.hypot((x - cx) / (rx + pad), (y - cy) / (ry + pad));
};

// spec: { health — с какой долей прочности приехал, lines, finale, minions: [{ at, enemies }] }
export function lairGoal(spec, mission, api) {
  const lair = game.map.lair;
  const lines = spec.lines;
  game.bossFx = { gone: [] };
  const boss = wounded(api.spawn({ type: "boss", x: lair.cx, y: lair.cy }), spec.health);
  const weak = () => api.disarmed("ram"); // цистерны взорваны ещё у логова: таран дольше готовится, после удара дольше стоит
  const state = boss.bossState = {
    mode: "hidden", timer: 3.4, angle: -Math.PI / 2, turn: 1, charges: 0, chargeX: 0, chargeY: 1, hit: new Set(), run: 0,
    shots: 0, shotTimer: 0, summoned: [], rockSaid: false, bareSaid: false, thrown: 0
  };
  boss.controller = control;
  boss.domed = true;
  const end = finale(spec.finale, api);
  const edgePoint = (angle, pad) => ({ x: lair.cx + Math.cos(angle) * (lair.rx + pad), y: lair.cy + Math.sin(angle) * (lair.ry + pad) });
  const hide = (angle) => {
    const spot = edgePoint(angle, HIDE);
    Object.assign(boss, spot);
    boss.velX = 0;
    boss.velY = 0;
  };
  hide(state.angle);
  Object.assign(boss, { renderX: boss.x, renderY: boss.y });
  const rocks = () => game.obstacles.filter((obstacle) => obstacle.rockId != null);
  const angry = () => boss.health <= boss.maxHealth * spec.health * 0.5;

  function go(mode, timer) {
    state.mode = mode;
    state.timer = timer;
    boss.domed = mode === "hidden";
    boss.watching = mode === "hidden"; // в чаще его не достать — боты отряда не тратят снаряды
    boss.damageScale = mode === "stunned" ? CRACKED : rocks().length ? ARMOR : 0.8;
  }
  function fan(target, count, spread) {
    const base = Math.atan2(target.y - boss.y, target.x - boss.x);
    for (let index = 0; index < count; index += 1) {
      spawnBullet(boss, base - spread / 2 + spread * index / (count - 1), { speed: 400, damage: 1, range: 900, radius: 7, knockback: 8 });
    }
    boss.recoil = 1;
    playSound("smokeShot", boss);
    shakeScreen(4, boss);
  }
  // Из чащи летят брёвна: красный круг, потом удар
  function lob(target) {
    const angle = Math.random() * Math.PI * 2;
    const scatter = state.thrown % 2 ? 130 : 20;
    state.thrown += 1;
    spawnShell(boss, target.x + (target.velX || 0) * 0.8 + Math.cos(angle) * scatter, target.y + (target.velY || 0) * 0.8 + Math.sin(angle) * scatter,
      { damage: 1.5, splashEdge: 0.5, splash: 78, flight: 1.35 });
    playSound("mortarShot", boss);
  }
  function aim(quick) {
    const target = nearestTank(boss.x, boss.y);
    if (!target) return false;
    go("aim", (state.charges === 0 ? CHARGE.first : quick ? 0.95 : CHARGE.aim) + (weak() ? 0.45 : 0));
    state.charges += 1;
    playSound("railCharge", boss);
    return true;
  }
  function crash(rock) {
    game.bossFx = { ...game.bossFx, gone: [...game.bossFx.gone, rock.rockId] };
    syncBossWalls();
    sparks(rock.x + rock.w / 2, rock.y + rock.h / 2, "#c9ced6", 26, 320);
    explosion(rock.x + rock.w / 2, rock.y + rock.h / 2, "#8d9298", 1.1);
    shakeScreen(15, boss);
    playSound("archFall", boss);
    go("stunned", STUN + (weak() ? 1.4 : 0));
    patchUp(1.5);
    if (!state.rockSaid) {
      state.rockSaid = true;
      api.say({ ...lines.cracked, urgent: true });
    } else if (!rocks().length && !state.bareSaid) {
      state.bareSaid = true;
      api.say({ ...lines.bare, urgent: true });
    }
  }
  function control(actor, dt) {
    still(boss);
    if (!boss.alive || end.running()) return;
    const target = nearestTank(boss.x, boss.y);
    state.timer -= state.mode === "hidden" ? dt * bossPace() : dt;
    for (const wave of spec.minions) {
      if (state.summoned.includes(wave.at) || boss.health > boss.maxHealth * wave.at) continue;
      state.summoned.push(wave.at);
      if (wave.text) api.say(wave);
      for (const enemy of wave.enemies) api.spawn(enemy);
    }
    if (state.mode === "hidden") {
      // Кружит в чаще за деревьями: видно, где качаются кроны
      state.angle += state.turn * (angry() ? 0.75 : 0.55) * dt;
      hide(state.angle);
      if (target) {
        boss.hullTarget = Math.atan2(target.y - boss.y, target.x - boss.x);
        state.shotTimer -= dt;
        if (state.shots > 0 && state.shotTimer <= 0) {
          state.shots -= 1;
          state.shotTimer = 0.55;
          lob(target);
        }
      }
      if (state.timer <= 0) aim(false);
      return;
    }
    if (state.mode === "aim") {
      if (target && state.timer > 0.32) {
        const lead = 0.25;
        const dx = target.x + (target.velX || 0) * lead - boss.x;
        const dy = target.y + (target.velY || 0) * lead - boss.y;
        const length = Math.hypot(dx, dy) || 1;
        state.chargeX = dx / length;
        state.chargeY = dy / length;
      }
      boss.hullTarget = Math.atan2(state.chargeY, state.chargeX);
      boss.controls.aimX = boss.x + state.chargeX * 100;
      boss.controls.aimY = boss.y + state.chargeY * 100;
      if (state.timer <= 0) {
        go("charge", 4);
        state.hit = new Set();
        state.run = 0;
        playSound("railFire", boss);
      }
      return;
    }
    if (state.mode === "charge") {
      const step = CHARGE.speed * (weak() ? 0.85 : 1) * (angry() ? 1.1 : 1) * dt;
      boss.controls.aimX = boss.x + state.chargeX * 100;
      boss.controls.aimY = boss.y + state.chargeY * 100;
      plowTrees(boss, state.chargeX, state.chargeY, 12);
      boss.x += state.chargeX * step;
      boss.y += state.chargeY * step;
      state.run += step;
      const rock = rocks().find((rect) => {
        const dx = boss.x - Math.max(rect.x, Math.min(boss.x, rect.x + rect.w));
        const dy = boss.y - Math.max(rect.y, Math.min(boss.y, rect.y + rect.h));
        return dx * dx + dy * dy < (boss.radius - 4) ** 2;
      });
      if (rock) {
        crash(rock);
        return;
      }
      for (const victim of game.actors) {
        if (!victim.alive || victim.team === boss.team || state.hit.has(victim)) continue;
        if (Math.hypot(victim.x - boss.x, victim.y - boss.y) > victim.radius + boss.radius + 4) continue;
        state.hit.add(victim);
        damageActor(victim, 2, boss, { x: state.chargeX, y: state.chargeY }, 80);
        shakeScreen(10, victim);
      }
      // Проскочил поляну — снова в чаще. Прятаться негде (камни кончились) — бьётся на виду
      if ((state.run > 320 && lairEdge(boss.x, boss.y) > 1.12) || state.timer <= 0) {
        if (!rocks().length) {
          go("volley", 0.6);
          state.shots = 3;
          return;
        }
        state.angle = Math.atan2((boss.y - lair.cy) / lair.ry, (boss.x - lair.cx) / lair.rx);
        state.turn = Math.random() < 0.5 ? -1 : 1;
        if (angry() && state.charges % 2 === 1) {
          aim(true); // ранен: сразу второй таран обратно
          return;
        }
        go("hidden", angry() ? 2.6 : 3.2);
        state.shots = angry() ? 4 : 3;
        state.shotTimer = 0.7;
      }
      return;
    }
    if (state.mode === "stunned") {
      if (state.timer <= 0) {
        go("volley", 0.5);
        state.shots = 2;
      }
      return;
    }
    if (state.mode === "volley") {
      // Очнулся: пара вееров и назад в чащу
      if (target) {
        boss.controls.aimX = target.x;
        boss.controls.aimY = target.y;
        if (state.timer <= 0 && state.shots > 0) {
          fan(target, angry() ? 7 : 5, angry() ? 1 : 0.8);
          state.shots -= 1;
          state.timer = 0.6;
        }
      }
      if (state.shots <= 0 && state.timer <= 0) {
        if (!rocks().length) aim(false);
        else go("back", 3);
      }
      return;
    }
    // back — задним ходом до ближайших деревьев
    const angle = Math.atan2((boss.y - lair.cy) / lair.ry, (boss.x - lair.cx) / lair.rx);
    const goal = edgePoint(angle, HIDE);
    const dx = goal.x - boss.x;
    const dy = goal.y - boss.y;
    const length = Math.hypot(dx, dy) || 1;
    plowTrees(boss, dx / length, dy / length, 6);
    boss.x += dx / length * Math.min(length, 330 * dt);
    boss.y += dy / length * Math.min(length, 330 * dt);
    if (target) {
      boss.controls.aimX = target.x;
      boss.controls.aimY = target.y;
    }
    if (length < 12 || state.timer <= 0) {
      state.angle = angle;
      go("hidden", angry() ? 2 : 2.8);
      state.shots = 3;
      state.shotTimer = 0.6;
    }
  }
  go("hidden", 3.4);
  return {
    update() {
      end.update(mission);
    },
    onLethal(victim) {
      if (victim !== boss) return false;
      end.start(boss, mission);
      return true;
    },
    chips: () => bossChips([{ text: spec.chip(rocks().length), color: "#c9ced6" }]),
    markers: () => bossMarkers()
  };
}
