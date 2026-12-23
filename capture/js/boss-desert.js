// --- «НАКОВАЛЬНЯ» (desert-6): СЦЕНЫ 2 И 3 ---
// Сцена 1 — бой у форта (fortController, campaign.js) до leave.at прочности: ворота открыты, надо въехать (bossRetreat,
// js/boss-common.js). Туннели под фортом (js/anvil.js) остались тайным путём: обвал выигрывает всю миссию сразу.
// Сцена 2 (shaftGoal) — вид сбоку, шахта внутри форта. Кузнечный молот бьёт в одном ритме (map.hammer.period, часы
//   хоста). В момент удара: пружинные плиты (map.springs, js/side.js) подбрасывают на этаж выше, раскалённые
//   (map.hotPlates) жгут, бойки (map.hammer.heads) давят тех, кто под ними. Снизу поднимается шлак (game.bossFx.slag).
// Сцена 3 (roofGoal) — вид сверху, крыша. Главный калибр бьёт лучом во всю крышу: от него закрывают только поднятые
//   бронеплиты (map.plates, группа game.bossFx.up). После выстрела открыт казённик — пора бить.
import { game } from "./state.js";
import { damageActor, spawnBullet, spawnShell } from "./combat.js";
import { explosion, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import {
  aliveHumans, bossChips, bossClock, bossMarkers, checkpointWatch, finale, hazardHit, nearestTank, patchUp, pitWatch, pushOut, returnTo, squad, still,
  syncBossWalls, wounded
} from "./boss-common.js";

// --- Молот ---
export const HAMMER = { fall: 0.42, stay: 0.5, rise: 1.3, lift: 236, w: 200, h: 96 }; // падает, лежит, поднимается (с); ход и размер бойка

// Сколько прошло с последнего удара и сколько осталось до следующего
export function hammerBeat(map = game.map, time = bossClock()) {
  const { period } = map.hammer;
  const since = ((time % period) + period) % period;
  return { since, left: period - since, index: Math.floor(time / period) };
}
// Насколько поднят боёк: 0 — на наковальне, 1 — наверху
export function hammerLift(map = game.map, time = bossClock()) {
  const { since, left } = hammerBeat(map, time);
  if (left < HAMMER.fall) return (left / HAMMER.fall) ** 0.6 * (left > 0 ? 1 : 0);
  if (since < HAMMER.stay) return 0;
  const t = Math.min(1, (since - HAMMER.stay) / HAMMER.rise);
  return t * t * (3 - 2 * t);
}

// Высота шлака: [высота, с какого момента, скорость]; выше limit не поднимается
export function slagTop(fx, time = bossClock()) {
  if (!fx || !fx.slag) return Infinity;
  const [y, since, speed, limit] = fx.slag;
  return Math.max(limit, y - speed * Math.max(0, time - since));
}

// spec: { lines: { spring, slag, floors: [] }, chip(floor, total) }
export function shaftGoal(spec, mission, api) {
  const { map } = game;
  const { shaft } = map;
  const lines = spec.lines;
  const floors = shaft.floors; // снизу вверх: { y — пол, respawn }
  const now = () => game.elapsed;
  const fx = game.bossFx = { slag: [shaft.slagFrom, now() + shaft.slagDelay, 0, shaft.slagFrom], out: null };
  const state = { floor: 0, beat: null, slagSaid: false, outAt: null };
  const setSlag = () => {
    const y = slagTop(fx, now());
    const lead = Math.min(...aliveHumans().map((actor) => actor.y), Infinity);
    const limit = mission.respawn[0].y + 84;
    const speed = Number.isFinite(lead) && y - lead > shaft.slagLag ? shaft.slagSpeed * 3 : shaft.slagSpeed;
    const since = Math.max(now(), mission.time < shaft.slagDelay ? now() + shaft.slagDelay - mission.time : 0);
    // Снимок гостю меняется, только когда поменялись предел или скорость
    if (fx.slag[2] === speed && fx.slag[3] === Math.min(fx.slag[3], limit)) return;
    fx.slag = [Math.round(y), Math.round(since * 100) / 100, speed, Math.min(fx.slag[3], limit)];
  };
  const watchPit = pitWatch({
    voidY: () => slagTop(fx, now()) + 4, damage: 1, ahead: (actor) => -actor.y,
    onFall: (actor) => {
      sparks(actor.x, slagTop(fx, now()), "#ff9a3c", 22, 320);
      playSound("steamHiss", actor);
    }
  });
  const watchFloors = checkpointWatch(mission, floors, (actor, floor) => actor.grounded && actor.y < floor.y + 4 && actor.y > floor.y - 90);

  function strike() {
    const people = aliveHumans();
    // Удар слышен тем громче, чем ближе боёк
    for (const head of map.hammer.heads) {
      if (!people.some((actor) => Math.abs(actor.y - head.y) < 620)) continue;
      playSound("pressSlam", { x: head.x, y: head.y });
      sparks(head.x - 90, head.y - 6, "#ffd36b", 10, 260);
      sparks(head.x + 90, head.y - 6, "#ffd36b", 10, 260);
      shakeScreen(6, { x: head.x, y: head.y });
    }
    for (const plate of map.hotPlates || []) {
      if (!people.some((actor) => Math.abs(actor.y - plate.y) < 620)) continue;
      sparks(plate.x + plate.w / 2, plate.y - 8, "#ff7a3c", 14, 300);
      for (const actor of people) {
        if (!actor.grounded || Math.abs(actor.y + actor.radius - plate.y) > 8) continue;
        if (actor.x < plate.x - actor.radius * 0.5 || actor.x > plate.x + plate.w + actor.radius * 0.5) continue;
        hazardHit(actor, 1, 0, -1, 0);
      }
    }
    for (const spring of map.springs || []) {
      if (people.some((actor) => Math.abs(actor.y - spring.y) < 620)) sparks(spring.x + spring.w / 2, spring.y - 6, "#8fe3ff", 8, 220);
    }
  }
  function crush() {
    const { left, since } = hammerBeat(map, now());
    if (left > HAMMER.fall * 0.75 && since > 0.12) return;
    const lift = hammerLift(map, now()) * HAMMER.lift;
    for (const head of map.hammer.heads) {
      const bottom = head.y - lift;
      for (const actor of squad()) {
        if (Math.abs(actor.x - head.x) > HAMMER.w / 2 + actor.radius * 0.5 || actor.y - actor.radius > head.y || actor.y + actor.radius < bottom - HAMMER.h) continue;
        if (actor.y - actor.radius > bottom) continue;
        const side = actor.x < head.x ? -1 : 1;
        hazardHit(actor, 1.5, side, 0, 0);
        actor.x = head.x + side * (HAMMER.w / 2 + actor.radius + 4);
        sparks(actor.x, actor.y, "#ffd36b", 12, 260);
      }
    }
  }
  return {
    update() {
      if (this.done) return;
      const people = aliveHumans();
      const beat = hammerBeat(map, now()).index;
      if (state.beat !== null && beat !== state.beat) strike();
      state.beat = beat;
      if (state.outAt !== null) {
        if (mission.time - state.outAt > 0.7) {
          this.done = true;
          api.complete("");
        }
        return;
      }
      crush();
      watchFloors();
      setSlag();
      watchPit();
      const leader = [...people].sort((a, b) => a.y - b.y)[0];
      if (!leader) return;
      // Напарники-боты на пружины не заезжают — подтягиваются к передовому
      for (const actor of squad()) if (!actor.human && actor.y > leader.y + 430 && leader.grounded) returnTo(actor, { x: leader.x, y: leader.y - 16 });
      const floor = floors.reduce((best, spot, index) => (leader.y < spot.y + 4 ? index : best), 0);
      if (floor > state.floor) {
        state.floor = floor;
        patchUp(1.5);
        if (lines.floors[floor]) api.say(lines.floors[floor]);
      }
      if (!state.slagSaid && mission.time > shaft.slagDelay) {
        state.slagSaid = true;
        api.say({ ...lines.slag, urgent: true });
      }
      // Люк на крышу
      if (leader.y < shaft.exit.y && Math.abs(leader.x - shaft.exit.x) < shaft.exit.w) {
        state.outAt = mission.time;
        game.controlsLocked = true;
        playSound("hermeticOpen", leader);
      }
    },
    chips: () => [{ text: spec.chip(state.floor + 1, floors.length), color: "#ffb347" }],
    markers() {
      // Метка — пружина этажа, на котором передовой; на последнем — люк
      const leader = aliveHumans().sort((a, b) => a.y - b.y)[0];
      const floor = leader ? floors.reduce((best, spot, index) => (leader.y < spot.y + 4 ? index : best), 0) : 0;
      const spring = (map.springs || [])[floor];
      return spring ? [{ x: spring.x + spring.w / 2, y: spring.y - 40, color: "#8fe3ff", label: "⬆", goal: true }] : [];
    }
  };
}

// --- Главный калибр ---
export const BEAM = { half: 62, length: 1900 };
const GUN = { aim: 2.5, lock: 0.75, fire: 0.75, sweep: 2.1, open: 4.4, guns: 2.6, arc: 0.62 };
const CLOSED = 0.25; // пока казённик закрыт — столько урона проходит
const OPENINGS = 3;  // за одно открытие снимается не больше 1/OPENINGS её прочности в этой сцене

export function setupMainGun(gun, spec) {
  Object.assign(gun, { kind: "mainGun", immovable: true, noRegen: true, baseSpeed: 0, scale: gun.radius / 20, invulnerable: 0 });
  gun.bossState = { mode: "wake" };
  gun.x = spec.x;
  gun.y = spec.y;
  game.boss = gun;
  const half = gun.radius * 0.78;
  game.obstacles.push({ x: spec.x - half, y: spec.y - half, w: half * 2, h: half * 2, kind: "fort", id: "gun-wall", owner: gun });
  game.obstacleVersion += 1;
}

// Поднятые сейчас плиты
export function platesUp(map = game.map, fx = game.bossFx) {
  const up = fx && fx.up != null ? fx.up : -1;
  return (map.plates || []).filter((plate) => up === -2 || plate.group === up);
}
// Пересекает ли отрезок прямоугольник; возвращает долю пути до него или null
function crossRect(x1, y1, x2, y2, rect) {
  let near = 0;
  let far = 1;
  for (const [from, to, low, high] of [[x1, x2, rect.x, rect.x + rect.w], [y1, y2, rect.y, rect.y + rect.h]]) {
    const delta = to - from;
    if (Math.abs(delta) < 1e-6) {
      if (from < low || from > high) return null;
      continue;
    }
    const a = (low - from) / delta;
    const b = (high - from) / delta;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}
// Докуда долетает полоска луча из точки в направлении angle: её обрывает поднятая плита
export function beamReach(x, y, angle, plates = platesUp()) {
  const x2 = x + Math.cos(angle) * BEAM.length;
  const y2 = y + Math.sin(angle) * BEAM.length;
  let best = 1;
  for (const plate of plates) {
    const at = crossRect(x, y, x2, y2, plate);
    if (at !== null && at < best) best = at;
  }
  return best * BEAM.length;
}

// spec: { health, lines, finale, minions, chip }
export function roofGoal(spec, mission, api) {
  const { map } = game;
  const lines = spec.lines;
  const groups = Math.max(...map.plates.map((plate) => plate.group)) + 1;
  game.bossFx = { up: -1 };
  const gun = wounded(api.spawn({ type: "mainGun", ...map.roof.gun }), spec.health);
  const state = gun.bossState = { mode: "wake", timer: 2.6, angle: Math.PI / 2, sweep: 1, group: -1, shots: 0, shotTimer: 0, cycle: 0, hit: new Set(), summoned: [], openSaid: false, sweepSaid: false };
  gun.controller = control;
  gun.aimX = 0;
  gun.aimY = 1;
  const end = finale(spec.finale, api);
  const angry = () => gun.health <= gun.maxHealth * spec.health * 0.6;
  const last = () => gun.health <= gun.maxHealth * spec.health * 0.4; // луч метёт по дуге
  const quick = () => (angry() ? 0.86 : 1);
  let opened = 0;
  const floorAfter = (count) => gun.maxHealth * spec.health * Math.max(0, 1 - count / OPENINGS);
  gun.minHealth = floorAfter(1);

  function raise(group) {
    game.bossFx = { ...game.bossFx, up: group };
    syncBossWalls();
    for (const plate of platesUp()) {
      sparks(plate.x + plate.w / 2, plate.y + plate.h / 2, "#ffd36b", 6, 160);
      for (const actor of game.actors) {
        if (!actor.alive || actor.immovable || actor.flying) continue;
        const dx = actor.x - Math.max(plate.x, Math.min(actor.x, plate.x + plate.w));
        const dy = actor.y - Math.max(plate.y, Math.min(actor.y, plate.y + plate.h));
        if (dx * dx + dy * dy < actor.radius * actor.radius) pushOut(actor, plate);
      }
    }
    playSound("shutterDrop", gun);
  }
  function go(mode, timer) {
    state.mode = mode;
    state.timer = timer;
    gun.damageScale = mode === "open" ? 1.1 : CLOSED;
  }
  const point = () => {
    gun.aimX = Math.cos(state.angle);
    gun.aimY = Math.sin(state.angle);
    gun.controls.aimX = gun.x + gun.aimX * 400;
    gun.controls.aimY = gun.y + gun.aimY * 400;
  };
  // Луч бьёт всех в полосе, кроме тех, кто за плитой
  function burn(amount) {
    const plates = platesUp();
    for (const actor of squad()) {
      if (state.hit.has(actor)) continue;
      const dx = actor.x - gun.x;
      const dy = actor.y - gun.y;
      const along = dx * gun.aimX + dy * gun.aimY;
      const off = Math.abs(dx * gun.aimY - dy * gun.aimX);
      if (along < 0 || off > BEAM.half + actor.radius * 0.4) continue;
      if (plates.some((plate) => crossRect(gun.x, gun.y, actor.x, actor.y, plate) !== null)) continue;
      state.hit.add(actor);
      damageActor(actor, amount, gun, { x: gun.aimX, y: gun.aimY }, 70);
      shakeScreen(12, actor);
    }
  }
  const turnTo = (target, dt, speed) => {
    const wanted = Math.atan2(target.y - gun.y, target.x - gun.x);
    let delta = ((wanted - state.angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    delta = Math.max(-speed * dt, Math.min(speed * dt, delta));
    state.angle += delta;
  };
  function startAim() {
    // Поднимается следующая группа плит: успей за неё
    state.group = (state.group + 1 + (Math.random() < 0.35 ? 1 : 0)) % groups;
    raise(state.group);
    go("aim", GUN.aim * quick());
    playSound("railCharge", gun);
    if (state.cycle === 0) api.say({ ...lines.aim, urgent: true });
    state.cycle += 1;
  }
  function control(actor, dt) {
    still(gun);
    if (!gun.alive || end.running()) return;
    const target = nearestTank(gun.x, gun.y);
    state.timer -= dt;
    for (const wave of spec.minions) {
      if (state.summoned.includes(wave.at) || gun.health > gun.maxHealth * wave.at) continue;
      state.summoned.push(wave.at);
      if (wave.text) api.say(wave);
      for (const enemy of wave.enemies) api.spawn(enemy);
    }
    if (state.mode === "wake") {
      if (state.timer <= 0) startAim();
    } else if (state.mode === "aim") {
      if (target) turnTo(target, dt, 1.5);
      if (state.timer <= 0) {
        go("lock", GUN.lock);
        if (last()) {
          // Дуга: начинает сбоку от цели и проходит через неё
          state.sweep = Math.random() < 0.5 ? -1 : 1;
          state.angle -= state.sweep * GUN.arc;
          state.mode = "lockSweep";
          game.bossFx = { ...game.bossFx, arc: [Math.round(state.angle * 100) / 100, Math.round((state.angle + state.sweep * GUN.arc * 2) * 100) / 100] };
          if (!state.sweepSaid) {
            state.sweepSaid = true;
            api.say({ ...lines.sweep, urgent: true });
          }
        }
        playSound("lockOn", gun);
      }
    } else if (state.mode === "lock" || state.mode === "lockSweep") {
      if (state.timer <= 0) {
        const sweep = state.mode === "lockSweep";
        state.hit = new Set();
        go(sweep ? "sweep" : "fire", sweep ? GUN.sweep : GUN.fire);
        gun.recoil = 1;
        shakeScreen(16, gun);
        playSound("railFire", gun);
        playSound("barrelBlast", gun);
      }
    } else if (state.mode === "fire" || state.mode === "sweep") {
      if (state.mode === "sweep") state.angle += state.sweep * GUN.arc * 2 / GUN.sweep * dt;
      gun.recoil = Math.max(gun.recoil || 0, 0.6);
      point();
      burn(state.mode === "sweep" ? 1.5 : 2.5);
      if (state.timer <= 0) {
        go("open", GUN.open);
        opened += 1;
        state.shotTimer = 1.9;
        state.shots = angry() ? 2 : 0;
        playSound("steamHiss", gun);
        if (!state.openSaid) {
          state.openSaid = true;
          api.say({ ...lines.open, urgent: true });
        }
      }
    } else if (state.mode === "open") {
      // Казённик открыт: пушка остывает. Ранена — отстреливается веером
      state.shotTimer -= dt;
      if (target && state.shots > 0 && state.shotTimer <= 0) {
        state.shots -= 1;
        state.shotTimer = 0.9;
        const base = Math.atan2(target.y - gun.y, target.x - gun.x);
        for (let index = 0; index < 5; index += 1) spawnBullet(gun, base - 0.35 + index * 0.175, { speed: 400, damage: 1, range: 1100, radius: 8, coverDamage: 0, knockback: 8 });
        playSound("smokeShot", gun);
      }
      // Набрала своё за это открытие — захлопывается раньше
      if (gun.minHealth && gun.health <= gun.minHealth + 0.01) state.timer = Math.min(state.timer, 0.4);
      if (state.timer <= 0) {
        gun.minHealth = floorAfter(opened + 1);
        patchUp(1.5);
        go("guns", GUN.guns * quick());
        raise(-1);
        state.shots = state.cycle % 2 ? 3 : 2;
        state.shotTimer = 0.5;
        playSound("reload", gun);
      }
    } else if (state.mode === "guns") {
      // Казённик закрыт, идёт зарядка: по очереди кольцо снарядов и миномёты
      state.shotTimer -= dt;
      if (target) turnTo(target, dt, 0.8);
      if (state.shots > 0 && state.shotTimer <= 0) {
        state.shots -= 1;
        if (state.cycle % 2) {
          state.shotTimer = 0.55;
          for (const victim of squad().slice(0, 4)) {
            const angle = Math.random() * Math.PI * 2;
            const scatter = state.shots % 2 ? 0 : 110 * Math.random();
            spawnShell(gun, victim.x + (victim.velX || 0) * 0.8 + Math.cos(angle) * scatter, victim.y + (victim.velY || 0) * 0.8 + Math.sin(angle) * scatter,
              { damage: 1.5, splashEdge: 0.5, splash: 82, flight: 1.35, coverDamage: 0 });
          }
          playSound("mortarShot", gun);
        } else {
          state.shotTimer = 0.7;
          // Цистерны форта взорваны ещё в ущелье — снарядов в кольце вдвое меньше
          const count = (angry() ? 18 : 14) / (api.disarmed("ring") ? 2 : 1);
          const offset = state.shots * Math.PI / count;
          for (let index = 0; index < count; index += 1) {
            spawnBullet(gun, offset + index * Math.PI * 2 / count, { speed: 270, damage: 1, range: 1200, radius: 9, coverDamage: 0, knockback: 10 });
          }
          playSound("teslaZap", gun);
          shakeScreen(6, gun);
        }
      }
      if (state.timer <= 0) startAim();
    }
    point();
  }
  go("wake", 2.6);
  return {
    update() {
      if (end.running() && game.bossFx.up !== -1) raise(-1);
      end.update(mission);
    },
    onLethal(victim) {
      if (victim !== gun) return false;
      end.start(gun, mission);
      explosion(gun.x + gun.aimX * 90, gun.y + gun.aimY * 90, "#ffb347", 1.4);
      return true;
    },
    chips: () => bossChips(state.mode === "open" ? [{ text: spec.chip, color: "#ffb347" }] : []),
    markers() {
      // Прицелилась — метка на ближайшей поднятой плите: за неё
      const me = game.player;
      if (["aim", "lock", "lockSweep"].includes(gun.bossState && gun.bossState.mode) && me) {
        const plate = platesUp().sort((a, b) => Math.hypot(a.x + a.w / 2 - me.x, a.y + a.h / 2 - me.y) - Math.hypot(b.x + b.w / 2 - me.x, b.y + b.h / 2 - me.y))[0];
        if (plate) return bossMarkers([{ x: plate.x + plate.w / 2, y: plate.y + plate.h / 2, color: "#8fe3ff", label: "⛨", goal: true }]);
      }
      return bossMarkers();
    }
  };
}
