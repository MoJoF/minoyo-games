// --- БОССЫ СЦЕНАМИ: ОБЩЕЕ ---
// «Лесной Дредноут» (js/boss-forest.js), «Наковальня» (js/boss-desert.js) и «Метель» (js/boss-winter.js) — бой в три
// сцены (def.scenes, campaign.js): каждая — со своим видом и своими правилами. Здесь то, что у них общее:
// - bossRetreat — сцена, где босс не гибнет, а на доле прочности leave.at уходит (уезжает, открывает ворота, улетает);
// - finale — гибель босса: взрывы по частям, камера на нём, реплика, остов остаётся на поле, потом итоги;
// - pitWatch, hazardHit, checkpoints — пропасть, ловушки и точки возврата в сценах с видом сбоку.
// Всё, что гость не может посчитать сам, лежит в game.bossFx — простые данные (JSON), в снимке — поле bf (js/netplay.js).
// Движущееся считается по часам хоста (bossClock), поэтому у всех на одних местах.
import { game } from "./state.js";
import { damageActor } from "./combat.js";
import { explosion, floatText, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { groundBelow } from "./side.js";
import { isBlocked } from "./world.js";

export const bossClock = () => (game.netClock != null ? game.netClock : game.elapsed);
export const humans = () => game.actors.filter((actor) => actor.human);
export const aliveHumans = () => game.actors.filter((actor) => actor.human && actor.alive);
export const squad = () => game.actors.filter((actor) => actor.alive && actor.team === 0 && actor.kind === "tank");
export const still = (actor) => Object.assign(actor.controls, { moveX: 0, moveY: 0, fire: false, reload: false });

// Ближайший к точке танк отряда
export function nearestTank(x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const actor of squad()) {
    const distance = Math.hypot(actor.x - x, actor.y - y) - (actor.human ? 120 : 0);
    if (distance < bestDistance) {
      best = actor;
      bestDistance = distance;
    }
  }
  return best;
}

// Ловушка задела танк игрока: урон и толчок, потом HAZARD_REST с она его не трогает. Ботам отряда ловушки не вредят —
// обходить их они не умеют
const HAZARD_REST = 1;
export function hazardHit(actor, amount, dirX = 0, dirY = 0, push = 40) {
  if (!actor.alive || !actor.human || game.elapsed < (actor.hazardUntil || 0)) return false;
  actor.hazardUntil = game.elapsed + HAZARD_REST;
  damageActor(actor, amount, null, { x: dirX, y: dirY }, push);
  return true;
}

// Пропасть в виде сбоку: ниже voidY — минус damage и назад, туда, где стоял последним (не на лифте).
// Напарников-ботов переносит к передовому игроку, враги гибнут. ahead(actor) — кто впереди (больше — дальше)
export function pitWatch({ voidY, damage = 1, ahead = (actor) => actor.x, onFall = null }) {
  const safe = new Map();
  return () => {
    const line = typeof voidY === "function" ? voidY() : voidY;
    const leader = aliveHumans().sort((a, b) => ahead(b) - ahead(a))[0];
    for (const actor of game.actors) {
      if (!actor.alive || actor.kind !== "tank") continue;
      // Не у самого края: вернулся — и сразу снова в пропасть
      const firm = actor.grounded && !actor.onLift && actor.y < line - 20 &&
        [-34, 34].every((dx) => groundBelow(actor.x + dx, actor.y, actor.radius * 0.5) || isBlocked(actor.x + dx, actor.y, actor.radius * 0.5));
      if (firm) safe.set(actor, { x: actor.x, y: actor.y });
      if (actor.y < line) continue;
      if (actor.team !== 0) {
        damageActor(actor, 999, null, null, 0, true);
        continue;
      }
      if (!actor.human) {
        if (leader) returnTo(actor, { x: leader.x, y: leader.y - 20 });
        continue;
      }
      damageActor(actor, damage, null, null, 0, true);
      if (!actor.alive) continue;
      const own = safe.get(actor);
      const spot = own && own.y < line - 20 ? own : game.mission.respawn[0];
      returnTo(actor, spot);
      actor.invulnerable = Math.max(actor.invulnerable || 0, 1);
      playSound("teleport", actor);
      if (onFall) onFall(actor);
    }
  };
}

// Передышка посреди сцены (разбит дизель, пройден этаж): всему живому отряду — немного прочности
export function patchUp(amount) {
  for (const actor of squad()) {
    if (actor.health >= actor.maxHealth) continue;
    actor.health = Math.min(actor.maxHealth, actor.health + amount);
    floatText(actor.x, actor.y - actor.radius - 14, "+" + amount, "#7dffb0");
    if (actor.human) playSound("pickup", actor);
  }
}

export function returnTo(actor, spot) {
  // С запасом вверх: сдвинутый толчком танк мог запомнить точку чуть ниже полки
  const y = spot.y - 14;
  Object.assign(actor, { x: spot.x, y, renderX: spot.x, renderY: y, fallVel: 0, grounded: false, onLift: null });
}

// Точки возврата по ходу сцены: дошёл хоть один игрок — возрождение переезжает. passed(actor, точка) — дошёл ли
export function checkpointWatch(mission, points, passed) {
  let last = -1;
  return () => {
    points.forEach((point, index) => {
      if (index <= last || !aliveHumans().some((actor) => passed(actor, point))) return;
      last = index;
      mission.respawn = [point.respawn];
    });
  };
}

// --- Гибель босса ---
// spec: { from, text — реплика отряда, victory — итог, wreck — вид остова (рисует свой файл), time }
const FINALE_TIME = 3.8;
const FINALE_BLAST = 3.2;
export function finale(spec, api) {
  const state = { boss: null, at: 0, boom: 0, guard: 0, said: false, blown: false, done: false };
  return {
    running: () => Boolean(state.boss),
    // Последнее попадание: босс не исчезает, начинается сцена гибели (зовётся из onLethal цели)
    start(boss, mission) {
      if (state.boss) return;
      state.boss = boss;
      state.at = mission.time;
      Object.assign(boss, { health: 0.01, minHealth: 1, domed: false, swarmed: false, damageScale: 1, controller: still, flying: false });
      if (boss.bossState) boss.bossState.mode = "dying";
      still(boss);
      boss.velX = 0;
      boss.velY = 0;
      game.controlsLocked = true;
      game.bullets = [];
      game.lasers = [];
      game.cameraFocus = { x: boss.x, y: boss.y, r: 260, solo: true };
      shakeScreen(12, boss);
      playSound("railCharge", boss);
    },
    update(mission) {
      const boss = state.boss;
      if (!boss || state.done) return;
      const time = mission.time - state.at;
      if (!state.said && time > 0.9) {
        state.said = true;
        if (spec.text) api.say(spec);
      }
      if (time > 0.4) {
        // Охрана без командира глохнет и взрывается вместе с ним
        const guard = game.actors.find((actor) => actor.team === 1 && actor.alive && actor !== boss && !actor.structure);
        if (guard && mission.time >= state.guard) {
          state.guard = mission.time + 0.05 + Math.random() * 0.2;
          guard.alive = false;
          explosion(guard.x, guard.y, guard.palette.color, 0.8);
        }
      }
      if (!state.blown && mission.time >= state.boom) {
        // Рвётся по частям: чем ближе конец, тем чаще и сильнее
        state.boom = mission.time + 0.42 - 0.08 * time;
        const angle = Math.random() * Math.PI * 2;
        const distance = boss.radius * (0.3 + Math.random() * 0.8);
        const x = boss.x + Math.cos(angle) * distance;
        const y = boss.y + Math.sin(angle) * distance * 0.8;
        explosion(x, y, "#ff8a3d", 0.6 + time * 0.18);
        sparks(x, y, boss.palette.light, 10, 260);
        shakeScreen(5 + time * 1.5, boss);
        playSound("explosion", { x, y });
      }
      if (!state.blown && time >= (spec.time || FINALE_BLAST)) {
        state.blown = true;
        for (let index = 0; index < 6; index += 1) {
          const angle = index * Math.PI / 3;
          explosion(boss.x + Math.cos(angle) * boss.radius, boss.y + Math.sin(angle) * boss.radius * 0.8, "#ffb347", 1.5);
        }
        explosion(boss.x, boss.y, "#fff3c4", 2.4);
        shakeScreen(18, boss);
        playSound("barrelBlast", boss);
        boss.alive = false;
        boss.health = 0;
        if (spec.wreck) game.bossFx = { ...(game.bossFx || {}), wreck: [spec.wreck, Math.round(boss.x), Math.round(boss.y), Math.round((boss.hullAngle || 0) * 100) / 100] };
        for (const [dx, dy, r] of [[-18, 6, 26], [22, -10, 20], [4, 18, 16]]) game.fires.push({ x: boss.x + dx, y: boss.y + dy, r, until: Infinity });
      }
      if (time >= (spec.time || FINALE_BLAST) + FINALE_TIME - FINALE_BLAST) {
        state.done = true;
        for (const actor of game.actors) if (actor.team === 1 && actor.alive) actor.alive = false;
        api.complete(spec.victory);
      }
    }
  };
}

// --- Сцена, в конце которой босс уходит ---
// spec.leave: { at — доля прочности, from, text, how: "drive" | "gate" | "fly", exit: { x, y } }
// drive — уезжает к exit, ломая лес; gate — открывает ворота (exit — круг, куда заехать отряду); fly — улетает вверх
export function bossRetreat(spec, mission, api) {
  const leave = spec.leave;
  const state = { boss: null, at: null, done: false };
  const tunnels = api.tunnels ? api.tunnels(spec, mission) : null;
  function begin(boss) {
    state.at = mission.time;
    boss.minHealth = boss.maxHealth;
    boss.controller = still;
    still(boss);
    game.lasers = [];
    shakeScreen(12, boss);
    playSound("bossWake", boss);
    explosion(boss.x, boss.y, "#ff8a3d", 1.4);
    if (leave.how !== "gate") {
      game.controlsLocked = true;
      game.cameraFocus = { x: boss.x, y: boss.y, r: 300, solo: true };
      for (const actor of game.actors) if (actor.team === 1 && actor.alive && actor !== boss) actor.stunTimer = 9;
    } else {
      // Форт больше не воюет: генераторы погасли, ворота открыты — заезжай
      if (boss.bossState) boss.bossState.asleep = "never";
      boss.domed = false;
      for (const actor of game.actors) if (actor.team === 1 && actor.alive && actor.kind === "generator") damageActor(actor, 999, null, null, 0, true);
      playSound("hermeticOpen", boss);
    }
    api.say({ ...leave, urgent: true });
    game.bossFx = { ...(game.bossFx || {}), leave: [leave.how, Math.round(game.elapsed * 100) / 100] };
    if (leave.tilt) boss.bossState.mode = leave.tilt;
  }
  return {
    update(dt) {
      if (tunnels) tunnels.update();
      if (state.done) return;
      const boss = state.boss || (state.boss = game.boss);
      if (!boss) return;
      // Тайный путь («Наковальня»: обвал туннелей) — форта больше нет, вся миссия выиграна
      if (!boss.alive) {
        state.done = true;
        for (const actor of game.actors) {
          if (actor.team !== 1 || !actor.alive || actor === boss) continue;
          actor.alive = false;
          explosion(actor.x, actor.y, actor.palette.color, 0.8);
        }
        mission.def = { ...mission.def, lastScene: true };
        api.complete(spec.victory);
        return;
      }
      if (state.at === null) {
        boss.minHealth = boss.maxHealth * leave.at;
        boss.rageAt = leave.rage ?? (1 + leave.at) / 2; // злится на полпути до ухода
        if (boss.health <= boss.minHealth + 0.01 && !(game.anvil && game.anvil.collapseAt != null)) begin(boss);
        return;
      }
      const time = mission.time - state.at;
      if (leave.how === "gate") {
        if (tunnels && game.anvil && game.anvil.collapseAt != null) return; // внизу уже обвал — ворота не нужны
        if (aliveHumans().some((actor) => !actor.layer && Math.hypot(actor.x - leave.exit.x, actor.y - leave.exit.y) < leave.exit.r)) {
          state.done = true;
          api.complete("");
        }
        return;
      }
      if (leave.how === "drive" && time > 0.8) {
        const dx = leave.exit.x - boss.x;
        const dy = leave.exit.y - boss.y;
        const length = Math.hypot(dx, dy);
        if (length > 10) {
          const step = Math.min(length, 420 * dt);
          boss.x += dx / length * step;
          boss.y += dy / length * step;
          boss.hullTarget = Math.atan2(dy, dx);
          boss.controls.aimX = boss.x + dx;
          boss.controls.aimY = boss.y + dy;
          api.plow(boss, dx / length, dy / length, 20);
        }
        game.cameraFocus = { x: boss.x, y: boss.y, r: 300, solo: true };
        if (length <= 10 || time > 4) finish();
      } else if (leave.how === "fly" && time > 3.1) finish();
    },
    chips() {
      const boss = game.boss;
      const extra = tunnels ? tunnels.chips() : [];
      return boss ? [{ text: boss.name + " " + Math.ceil(boss.health) + "/" + Math.ceil(boss.maxHealth), color: boss.palette.color }, ...extra] : extra;
    },
    markers() {
      const boss = game.boss;
      const extra = tunnels ? tunnels.markers() : [];
      if (!boss || !boss.alive) return extra;
      if (leave.how === "gate" && state.at !== null && !extra.length) {
        game.zones.push({ ...leave.exit, color: "#ffd15f", label: leave.exit.label });
        return [{ x: leave.exit.x, y: leave.exit.y, color: "#ffd15f", label: "▶", goal: true }];
      }
      return [{ x: boss.x, y: boss.y, color: boss.palette.color, label: "☠" }, ...extra];
    }
  };
  function finish() {
    if (state.done) return;
    state.done = true;
    api.complete("");
  }
}

// Босс следующей сцены: тот же, но уже побитый — доля прочности health и имя типа в campaign.js (ENEMY_TYPES)
export function wounded(boss, share) {
  boss.health = Math.max(1, Math.round(boss.maxHealth * share));
  boss.renderHealth = boss.health;
  game.boss = boss;
  return boss;
}

// Таблички и метка босса последней сцены
export function bossChips(extra = []) {
  const boss = game.boss;
  return boss ? [{ text: boss.name + " " + Math.ceil(boss.health) + "/" + Math.ceil(boss.maxHealth), color: boss.palette.color }, ...extra] : extra;
}
export function bossMarkers(extra = []) {
  const boss = game.boss;
  return boss && boss.alive ? [{ x: boss.x, y: boss.y, color: boss.palette.color, label: "☠" }, ...extra] : extra;
}

// Стены, которые меняются по ходу боя: камни оврага (gone — разбитые, js/boss-forest.js) и бронеплиты крыши
// (up — какая группа поднята, js/boss-desert.js). Зовёт хост при смене и гость, когда пришёл снимок
export function syncBossWalls() {
  const fx = game.bossFx;
  const map = game.map;
  if (!map) return;
  if (map.lair) {
    const gone = (fx && fx.gone) || [];
    const next = game.obstacles.filter((obstacle) => obstacle.rockId == null || !gone.includes(obstacle.rockId));
    if (next.length !== game.obstacles.length) {
      game.obstacles = next;
      game.obstacleVersion += 1;
    }
  }
  if (map.plates) {
    const up = fx && fx.up != null ? fx.up : -1;
    const standing = map.plates.filter((plate) => up === -2 || plate.group === up);
    const key = standing.map((plate) => plate.id).join();
    if (key !== map.platesKey || !game.obstacles.some((obstacle) => obstacle.plate) !== !standing.length) {
      map.platesKey = key;
      game.obstacles = [...game.obstacles.filter((obstacle) => !obstacle.plate),
        ...standing.map((plate) => ({ x: plate.x, y: plate.y, w: plate.w, h: plate.h, kind: "bossPlate", plate: plate.id }))];
      game.obstacleVersion += 1;
    }
  }
}

// Вытолкнуть танк из прямоугольника (поднялась плита) — на ближайшую свободную сторону
export function pushOut(actor, rect) {
  const r = actor.radius + 2;
  const sides = [
    { x: rect.x - r, y: actor.y }, { x: rect.x + rect.w + r, y: actor.y },
    { x: actor.x, y: rect.y - r }, { x: actor.x, y: rect.y + rect.h + r }
  ].sort((a, b) => Math.hypot(a.x - actor.x, a.y - actor.y) - Math.hypot(b.x - actor.x, b.y - actor.y));
  const spot = sides.find((side) => !isBlocked(side.x, side.y, actor.radius)) || sides[0];
  actor.x = spot.x;
  actor.y = spot.y;
}
