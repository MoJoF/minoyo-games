// --- «МЕТЕЛЬ» (winter-6): СЦЕНЫ 2 И 3 ---
// Сцена 1 — бой у купола (queenController, campaign.js) до leave.at прочности: матка уходит в ущелье (bossRetreat,
// js/boss-common.js). Сцена 2 (gorgeGoal) — погоня по воздуху, вид сбоку (map.air): танки висят под грузовыми дронами
//   и летают во все стороны. Навстречу едут ледяные шпили с проёмом (game.bossFx.ice), летит рой; в конце — сама матка:
//   веер, рой, шпили и таран через весь экран (полоса видна заранее). После тарана она выдохлась — бить тогда.
// Сцена 3 (lampGoal) — вид сверху, ночь на льду. Матка в темноте, урон почти не проходит. Постой в круге у прожектора —
//   зажжётся и сам поведёт луч за ней (lampAngle); продержал на свету — падает на лёд и открыта.
// Шпили и лучи считаются по часам хоста (bossClock) — у всех на одних местах.
import { game } from "./state.js";
import { bossPace } from "./ai.js";
import { damageActor, spawnBullet } from "./combat.js";
import { explosion, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import {
  aliveHumans, bossChips, bossClock, bossMarkers, finale, hazardHit, humans, nearestTank, patchUp, squad, still, wounded
} from "./boss-common.js";

const round2 = (value) => Math.round(value * 100) / 100;

// --- Сцена 2: ледяные шпили ---
export const ICE = { speed: 250, tip: 24, base: 62, ahead: 140 }; // скорость навстречу; полширины у острия и у основания

// Где сейчас шпиль [когда вышел из-за правого края, середина проёма, высота проёма]
export const iceX = (ice, map = game.map, time = bossClock()) => map.width + ICE.ahead - ICE.speed * (time - ice[0]);
// Полширины шпиля на высоте y; 0 — это проём
export function iceHalf(ice, y, map = game.map) {
  const top = ice[1] - ice[2] / 2;
  const bottom = ice[1] + ice[2] / 2;
  if (y > top && y < bottom) return 0;
  const depth = y <= top ? (top - y) / Math.max(1, top) : (y - bottom) / Math.max(1, map.height - bottom);
  return ICE.tip + (ICE.base - ICE.tip) * Math.min(1, depth * 1.4);
}

// Таран матки: по высоте y летит от правого края за левый
export const DASH = { aim: 1.15, speed: 1500, half: 62, tired: 3 };

// spec: { health, until — доля прочности, на которой она уходит, bossAt — [не раньше, не позже] (с), ice: […], lines, minions }
export function gorgeGoal(spec, mission, api) {
  const { map } = game;
  const lines = spec.lines;
  const now = () => game.elapsed;
  const start = now();
  // Шпили первой половины расставлены заранее (at — секунда сцены)
  let queue = spec.ice.map((ice) => [round2(start + ice.at), ice.y, ice.gap]);
  const fx = game.bossFx = { ice: [], dash: null };
  const state = { mode: "wait", timer: 0, cycle: 0, shots: 0, shotTimer: 0, dashY: 0, hit: new Set(), said: {}, outAt: null, dashes: 0, boom: 0 };
  let queen = null;
  const home = () => map.width - 320;
  const once = (key) => {
    if (state.said[key] || !lines[key]) return;
    state.said[key] = true;
    api.say({ ...lines[key], urgent: true });
  };
  const angry = () => queen.health <= queen.maxHealth * (spec.health + spec.until) / 2;
  const drones = () => game.actors.filter((actor) => actor.alive && actor.kind === "drone").length;

  function iceStep() {
    const time = now();
    const ready = queue.filter((ice) => ice[0] <= time);
    const flown = fx.ice.filter((ice) => iceX(ice, map, time) > -140);
    if (ready.length || flown.length !== fx.ice.length) {
      queue = queue.filter((ice) => ice[0] > time);
      fx.ice = [...flown, ...ready];
    }
    for (const ice of fx.ice) {
      const x = iceX(ice, map, time);
      for (const actor of aliveHumans()) {
        const half = Math.max(iceHalf(ice, actor.y - actor.radius * 0.7), iceHalf(ice, actor.y + actor.radius * 0.7));
        if (!half || Math.abs(actor.x - x) > half + actor.radius * 0.6) continue;
        const toGap = Math.sign(ice[1] - actor.y) || 1;
        if (hazardHit(actor, 1, 0, toGap, 60)) {
          sparks(actor.x, actor.y, "#dff4ff", 22, 300);
          shakeScreen(7, actor);
          playSound("iceCrack", actor);
        }
      }
      // Снаряды об лёд разбиваются
      game.bullets = game.bullets.filter((bullet) => {
        const half = iceHalf(ice, bullet.y);
        if (!half || Math.abs(bullet.x - x) > half) return true;
        sparks(bullet.x, bullet.y, "#dff4ff", 5, 150);
        return false;
      });
    }
  }

  function arrive() {
    queen = wounded(api.spawn({ type: "queen", x: map.width + 160, y: map.height / 2 }), spec.health);
    queen.controller = control;
    queen.bossState = { mode: "arrive" };
    queen.minHealth = queen.maxHealth * (spec.health + spec.until) / 2; // до второго тарана — не дальше половины
    go("arrive", 1.6);
    once("arrive");
    playSound("bossWake", queen);
    shakeScreen(9, { x: map.width - 100, y: map.height / 2 });
    patchUp(1.5);
  }
  function go(mode, timer) {
    state.mode = mode;
    state.timer = timer;
    queen.bossState.mode = mode;
  }
  const glide = (x, y, speed, dt) => {
    const dx = x - queen.x;
    const dy = y - queen.y;
    const length = Math.hypot(dx, dy);
    if (length < 1) return true;
    const step = Math.min(length, speed * dt);
    queen.x += dx / length * step;
    queen.y += dy / length * step;
    return length - step < 6;
  };
  function next() {
    const step = state.cycle % 4;
    state.cycle += 1;
    if (step === 1 || step === 3) {
      go("dashAim", DASH.aim);
      const target = nearestTank(queen.x, queen.y);
      state.dashY = Math.round(Math.max(110, Math.min(map.height - 110, target ? target.y : map.height / 2)));
      fx.dash = [state.dashY, round2(now() + DASH.aim)];
      once("dash");
      playSound("lockOn", queen);
    } else if (step === 0) {
      go("shards", 0);
      state.shots = angry() ? 4 : 3;
      state.shotTimer = 0.5;
    } else if (state.cycle % 8 < 4 && drones() < 5) {
      go("call", 1);
      playSound("railCharge", queen);
    } else {
      go("freeze", 1);
      playSound("railCharge", queen);
    }
  }
  function control(actor, dt) {
    still(queen);
    if (!queen.alive || state.outAt !== null) return;
    const target = nearestTank(queen.x, queen.y);
    const swarm = game.actors.filter((other) => other.alive && other.kind === "drone" && other.droneState && other.droneState.escort > 0 && other.droneState.queen === queen).length;
    queen.swarmed = swarm >= 3 && state.mode !== "tired";
    queen.damageScale = queen.swarmed ? 0.5 : state.mode === "tired" ? 1.3 : 0.8;
    state.timer -= state.mode === "idle" ? dt * bossPace() : dt;
    if (target) {
      queen.aimX = Math.sign(target.x - queen.x) || -1;
      queen.aimY = 0;
    }
    const sway = map.height / 2 + Math.sin(now() * 0.9) * map.height * 0.27;
    if (state.mode === "arrive") {
      if (glide(home(), map.height / 2, 330, dt) && state.timer <= 0) go("idle", 0.6);
      return;
    }
    if (state.mode === "dashAim") {
      glide(home() + 90, state.dashY, 420, dt);
      if (state.timer <= 0) {
        go("dash", 9);
        state.hit = new Set();
        shakeScreen(12, queen);
        playSound("railFire", queen);
      }
      return;
    }
    if (state.mode === "dash") {
      queen.x -= DASH.speed * dt;
      queen.y = state.dashY;
      for (const victim of squad()) {
        if (state.hit.has(victim) || Math.abs(victim.x - queen.x) > queen.radius + 20 || Math.abs(victim.y - queen.y) > DASH.half) continue;
        state.hit.add(victim);
        damageActor(victim, 2, queen, { x: -0.4, y: victim.y < queen.y ? -1 : 1 }, 90);
        shakeScreen(10, victim);
      }
      if (queen.x < -170) {
        // Облетела за скалами и вернулась справа — выдохлась
        fx.dash = null;
        queen.x = map.width + 170;
        queen.renderX = queen.x;
        go("back", 3);
      }
      return;
    }
    if (state.mode === "back") {
      if (glide(home() - 110, state.dashY, 520, dt)) {
        go("tired", angry() ? DASH.tired * 0.85 : DASH.tired);
        state.dashes += 1;
        if (state.dashes > 1) queen.minHealth = queen.maxHealth * spec.until;
        playSound("steamHiss", queen);
        once("tired");
      }
      return;
    }
    if (state.mode === "tired") {
      glide(home() - 110, Math.min(map.height - 130, state.dashY + 50), 40, dt);
      if (state.timer <= 0) go("idle", 0.4);
      return;
    }
    glide(home(), sway, state.mode === "shards" ? 120 : 200, dt);
    if (state.mode === "idle") {
      if (state.timer <= 0) next();
    } else if (state.mode === "shards") {
      state.shotTimer -= dt;
      if (target && state.shotTimer <= 0) {
        state.shotTimer = 0.75;
        state.shots -= 1;
        const count = angry() ? 7 : 5;
        const base = Math.atan2(target.y - queen.y, target.x - queen.x) + (state.shots % 2 ? 0.09 : -0.09);
        for (let index = 0; index < count; index += 1) {
          spawnBullet(queen, base - 0.5 + index / (count - 1), { speed: 360, damage: 1, range: 1500, radius: 8, coverDamage: 0, knockback: 8 });
        }
        queen.recoil = 1;
        playSound("smokeShot", queen);
        if (state.shots <= 0) go("idle", 0.7);
      }
    } else if (state.mode === "call") {
      if (state.timer <= 0) {
        // Цистерны станции взорваны ещё у купола — рой вдвое меньше
        const count = Math.ceil((angry() ? 5 : 4) / (api.disarmed("drones") ? 2 : 1));
        for (let index = 0; index < count; index += 1) {
          const angle = index * Math.PI * 2 / count;
          api.spawn({ type: "drone", x: Math.min(map.width - 30, queen.x + Math.cos(angle) * 80), y: queen.y + Math.sin(angle) * 80, escort: 2.5 + index * 0.9, queen });
        }
        playSound("teslaZap", queen);
        go("idle", 1);
      }
    } else if (state.mode === "freeze") {
      if (state.timer <= 0) {
        // Два-три шпиля подряд, проёмы — в разных местах
        const count = angry() ? 3 : 2;
        let y = 250 + Math.random() * (map.height - 500);
        for (let index = 0; index < count; index += 1) {
          queue.push([round2(now() + 0.05 + index * 1.35), Math.round(y), 250]);
          y = y > map.height / 2 ? y - 150 - Math.random() * 60 : y + 150 + Math.random() * 60;
        }
        once("ice");
        playSound("teslaZap", queen);
        go("idle", 1.8 + count * 0.8);
      }
    }
  }

  return {
    update(dt) {
      if (this.done) return;
      iceStep();
      // Напарники держатся возле ведущего и подальше от края
      const [from, limit] = spec.bossAt;
      if (!queen) {
        const foes = game.actors.filter((actor) => actor.team === 1 && actor.alive).length;
        if (mission.time > limit || (mission.time > from && foes <= 1)) arrive();
        return;
      }
      if (state.outAt === null) {
        if (queen.health > queen.maxHealth * spec.until + 0.01) return;
        // Подбита: дымит и проваливается в облака
        state.outAt = mission.time;
        queen.swarmed = false;
        queen.damageScale = 0;
        queen.bossState.mode = "dying";
        fx.dash = null;
        queue = [];
        still(queen);
        game.controlsLocked = true;
        game.bullets = [];
        for (const actor of game.actors) {
          if (actor.team !== 1 || !actor.alive || actor === queen) continue;
          actor.alive = false;
          explosion(actor.x, actor.y, actor.palette.color, 0.8);
        }
        if (lines.fall) api.say({ ...lines.fall, urgent: true });
        explosion(queen.x, queen.y, "#ff8a3d", 1.8);
        shakeScreen(16, queen);
        playSound("barrelBlast", queen);
        return;
      }
      const time = mission.time - state.outAt;
      if (time > 0.5) {
        queen.y += (120 + time * 260) * dt;
        queen.x -= 90 * dt;
        if (time > state.boom) {
          state.boom = time + 0.12;
          explosion(queen.x + (Math.random() - 0.5) * 70, queen.y + (Math.random() - 0.5) * 50, "#ff8a3d", 0.6);
          playSound("explosion", queen);
        }
      }
      if (time > 2.6) {
        this.done = true;
        api.complete("");
      }
    },
    chips() {
      if (!queen) return [{ text: spec.chip, color: "#8fe3ff" }];
      return bossChips(state.mode === "tired" ? [{ text: spec.tiredChip, color: "#ffb347" }] : []);
    },
    markers: () => (queen && state.outAt === null ? bossMarkers() : [])
  };
}

// --- Сцена 3: прожекторы ---
export const LAMP = { r: 78, hold: 1.1, burn: 9, cool: 7, reach: 1500, half: 0.13, turn: 0.95 };
const CATCH = 1.3;      // сколько секунд продержать матку в луче
const DOWN = 5.2;      // столько лежит на льду
const FALL = 0.8;
const DARK_SCALE = 0.2; // урон, пока она в темноте
const FALLS = 3;       // за одно падение снимается не больше 1/FALLS её прочности в этой сцене

// Состояние прожектора в game.bossFx.lamps: [горит до, остыл к, угол при включении, когда включён]
export const lampLit = (lamp, time = bossClock()) => time < lamp[0];
export const lampReady = (lamp, time = bossClock()) => time >= lamp[1];

// Угол луча: каждый клиент сам доводит его до матки с одной скоростью от одного начала (время — по часам хоста)
const turning = new Map();
export function lampAngle(index, lamp, spot, boss, time = bossClock()) {
  const key = lamp[3];
  let own = turning.get(index);
  if (!own || own.key !== key || time < own.time) turning.set(index, own = { key, time, angle: lamp[2] });
  let left = Math.min(1, time - own.time);
  own.time = time;
  if (!boss || !boss.alive) return own.angle;
  while (left > 0) {
    const dt = Math.min(left, 1 / 30);
    left -= dt;
    const wanted = Math.atan2(boss.y - spot.y, boss.x - spot.x);
    const delta = ((wanted - own.angle + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    own.angle += Math.max(-LAMP.turn * dt, Math.min(LAMP.turn * dt, delta));
  }
  return own.angle;
}

// spec: { health, lines, finale, minions, chip }
export function lampGoal(spec, mission, api) {
  const { map } = game;
  const lines = spec.lines;
  const now = () => game.elapsed;
  const lamps = map.lampPosts;
  turning.clear();
  game.bossFx = { lamps: lamps.map(() => [0, 0, 0, 0]), hold: lamps.map(() => 0), seen: 0 };
  const queen = wounded(api.spawn({ type: "queen", x: map.width / 2, y: 260 }), spec.health);
  queen.controller = control;
  const state = queen.bossState = { mode: "wake", timer: 2.4, angle: -Math.PI / 2, cycle: 0, shots: 0, shotTimer: 0, chargeX: 0, chargeY: 0 };
  const own = { hold: lamps.map(() => 0), seen: 0, summoned: [], said: {}, falls: 0, blizzard: false };
  const end = finale(spec.finale, api);
  const angry = () => queen.health <= queen.maxHealth * spec.health * 0.5;
  const once = (key) => {
    if (own.said[key] || !lines[key]) return;
    own.said[key] = true;
    api.say({ ...lines[key], urgent: true });
  };
  // Ниже этой прочности до следующего падения не опустится
  const floorAfter = (falls) => queen.maxHealth * spec.health * Math.max(0, 1 - falls / FALLS);
  queen.minHealth = floorAfter(1);
  const share = (patch) => { game.bossFx = { ...game.bossFx, ...patch }; };
  const dark = () => !["fall", "down"].includes(state.mode);

  function lampStep(dt) {
    const time = now();
    const fx = game.bossFx;
    const tanks = squad();
    lamps.forEach((spot, index) => {
      const lamp = fx.lamps[index];
      const held = lampReady(lamp, time) && dark() && tanks.some((actor) => Math.hypot(actor.x - spot.x, actor.y - spot.y) < LAMP.r + 6);
      own.hold[index] = held ? own.hold[index] + dt : Math.max(0, own.hold[index] - dt * 2);
      if (own.hold[index] < LAMP.hold) return;
      own.hold[index] = 0;
      const angle = round2(Math.atan2(map.height / 2 - spot.y, map.width / 2 - spot.x));
      share({ lamps: game.bossFx.lamps.map((old, at) => (at === index ? [round2(time + LAMP.burn), round2(time + LAMP.burn + LAMP.cool), angle, round2(time)] : old)) });
      playSound("pointCaptured", spot);
      sparks(spot.x, spot.y, "#fff3c4", 18, 260);
      once("lit");
    });
    // Гостю — шагами по 0.1, чтобы снимок не менялся каждый кадр
    const hold = own.hold.map((value) => Math.round(value / LAMP.hold * 10) / 10);
    if (hold.some((value, index) => value !== fx.hold[index])) share({ hold });
    let beams = 0;
    lamps.forEach((spot, index) => {
      const lamp = game.bossFx.lamps[index];
      if (!lampLit(lamp, time)) return;
      const angle = lampAngle(index, lamp, spot, queen, time);
      const dx = queen.x - spot.x;
      const dy = queen.y - spot.y;
      const distance = Math.hypot(dx, dy);
      const off = Math.abs(dx * Math.sin(angle) - dy * Math.cos(angle));
      const along = dx * Math.cos(angle) + dy * Math.sin(angle);
      if (along > 0 && distance < LAMP.reach && off < along * Math.tan(LAMP.half) + queen.radius * 0.5) beams += 1;
    });
    own.seen = beams && dark() && state.mode !== "wake" ? own.seen + dt * beams : Math.max(0, own.seen - dt * 0.7);
    const seen = Math.round(Math.min(1, own.seen / CATCH) * 10) / 10;
    if (seen !== game.bossFx.seen) share({ seen });
    if (own.seen >= CATCH) knockDown();
  }

  function knockDown() {
    own.seen = 0;
    own.falls += 1;
    state.mode = "fall";
    state.timer = FALL;
    share({ seen: 0, crash: [Math.round(queen.x), Math.round(queen.y), round2(now() + FALL)] });
    // Лампы, что светили, гаснут вместе с ней и остывают
    share({ lamps: game.bossFx.lamps.map((lamp) => (lampLit(lamp, now()) ? [round2(now() + FALL + DOWN), round2(now() + FALL + DOWN + LAMP.cool), lamp[2], lamp[3]] : lamp)) });
    patchUp(1);
    playSound("railCharge", queen);
    once("caught");
  }
  function crash() {
    state.mode = "down";
    state.timer = DOWN;
    explosion(queen.x, queen.y, "#bfe9ff", 1.8);
    sparks(queen.x, queen.y, "#ffffff", 30, 380);
    shakeScreen(16, queen);
    playSound("pressSlam", queen);
    for (const actor of squad()) {
      const dx = actor.x - queen.x;
      const dy = actor.y - queen.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance > 130) continue;
      if (actor.human) hazardHit(actor, 1.5, dx / distance, dy / distance, 90);
    }
  }
  const ring = (count, offset, speed) => {
    for (let index = 0; index < count; index += 1) {
      spawnBullet(queen, offset + index * Math.PI * 2 / count, { speed, damage: 1, range: 1100, radius: 9, coverDamage: 0, knockback: 10 });
    }
    playSound("teslaZap", queen);
  };

  function control(actor, dt) {
    still(queen);
    if (!queen.alive || end.running()) return;
    queen.damageScale = state.mode === "down" ? 1.2 : DARK_SCALE;
    state.timer -= state.mode === "idle" ? dt * bossPace() : dt;
    const target = nearestTank(queen.x, queen.y);
    if (target) {
      const dx = target.x - queen.x;
      const dy = target.y - queen.y;
      const length = Math.hypot(dx, dy) || 1;
      queen.aimX = dx / length;
      queen.aimY = dy / length;
    }
    for (const wave of spec.minions) {
      if (own.summoned.includes(wave.at) || queen.health > queen.maxHealth * wave.at) continue;
      own.summoned.push(wave.at);
      if (wave.text) api.say(wave);
      for (const enemy of wave.enemies) api.spawn(enemy);
    }
    if (!own.blizzard && angry()) {
      own.blizzard = true;
      mission.blizzardUntil = mission.time + 14;
    }
    if (state.mode === "fall") {
      if (state.timer <= 0) crash();
      return;
    }
    if (state.mode === "down") {
      // Набрала своё за это падение — поднимается раньше
      if (queen.minHealth && queen.health <= queen.minHealth + 0.01) state.timer = Math.min(state.timer, 0.5);
      if (state.timer > 0) return;
      queen.minHealth = floorAfter(own.falls + 1);
      // Поднимается: ледяное кольцо отгоняет от неё
      state.mode = "idle";
      state.timer = 2.2;
      ring(angry() ? 18 : 14, Math.random(), 300);
      shakeScreen(8, queen);
      once("again");
      return;
    }
    // Кружит над полем, вокруг отряда — подальше от него
    state.angle += dt * (angry() ? 0.52 : 0.42);
    const centerX = target ? map.width / 2 * 0.6 + target.x * 0.4 : map.width / 2;
    const centerY = target ? map.height / 2 * 0.6 + target.y * 0.4 : map.height / 2;
    const goalX = Math.max(140, Math.min(map.width - 140, centerX + Math.cos(state.angle) * 520));
    const goalY = Math.max(140, Math.min(map.height - 140, centerY + Math.sin(state.angle) * 360));
    const dx = goalX - queen.x;
    const dy = goalY - queen.y;
    const length = Math.hypot(dx, dy);
    if (length > 1) {
      // На свету вязнет: луч её держит
      const step = Math.min(length, (own.seen > 0 ? 110 : 235) * dt);
      queen.x += dx / length * step;
      queen.y += dy / length * step;
    }
    if (state.mode === "wake") {
      if (state.timer <= 0) {
        state.mode = "idle";
        state.timer = 1.6;
      }
    } else if (state.mode === "idle") {
      if (state.timer > 0) return;
      const step = state.cycle % 3;
      state.cycle += 1;
      if (step === 1 && game.actors.filter((other) => other.alive && other.kind === "drone").length < 5) {
        state.mode = "call";
        state.timer = 1.1;
        playSound("railCharge", queen);
      } else if (step === 2) {
        state.mode = "ringCharge";
        state.timer = 1;
        playSound("railCharge", queen);
      } else {
        state.mode = "shards";
        state.shots = angry() ? 3 : 2;
        state.shotTimer = 0.4;
      }
    } else if (state.mode === "shards") {
      state.shotTimer -= dt;
      if (target && state.shotTimer <= 0) {
        state.shotTimer = 0.6;
        state.shots -= 1;
        const base = Math.atan2(target.y - queen.y, target.x - queen.x) + (state.shots % 2 ? 0.07 : -0.07);
        for (let index = 0; index < 5; index += 1) spawnBullet(queen, base - 0.4 + index * 0.2, { speed: 380, damage: 1, range: 1200, radius: 8, coverDamage: 0, knockback: 8 });
        queen.recoil = 1;
        playSound("smokeShot", queen);
        if (state.shots <= 0) {
          state.mode = "idle";
          state.timer = angry() ? 2 : 2.7;
        }
      }
    } else if (state.mode === "call") {
      if (state.timer <= 0) {
        const count = Math.ceil((angry() ? 4 : 3) / (api.disarmed("drones") ? 2 : 1));
        for (let index = 0; index < count; index += 1) {
          const angle = index * Math.PI * 2 / count;
          api.spawn({ type: "drone", x: queen.x + Math.cos(angle) * 70, y: queen.y + Math.sin(angle) * 70, escort: 1.5 + index, queen });
        }
        playSound("teslaZap", queen);
        state.mode = "idle";
        state.timer = 2.6;
      }
    } else if (state.mode === "ringCharge" && state.timer <= 0) {
      ring(12, Math.random(), 270);
      state.mode = "idle";
      state.timer = angry() ? 2 : 2.6;
    }
  }
  return {
    update(dt) {
      if (end.running()) {
        // Конец бури: все прожекторы горят
        if (!own.finalLight) {
          own.finalLight = true;
          mission.blizzardUntil = 0;
          share({ hold: lamps.map(() => 0), seen: 0, lamps: lamps.map((spot) => [round2(now() + 60), round2(now() + 90), round2(Math.atan2(queen.y - spot.y, queen.x - spot.x)), round2(now())]) });
        }
      } else lampStep(dt);
      end.update(mission);
    },
    onLethal(victim) {
      if (victim !== queen) return false;
      end.start(queen, mission);
      return true;
    },
    chips: () => bossChips(state.mode === "down" ? [{ text: spec.chip, color: "#ffb347" }] : []),
    markers() {
      // Пока она в темноте — метка на ближайшем готовом прожекторе
      const me = game.player && game.player.alive ? game.player : humans()[0];
      const fx = game.bossFx;
      if (!me || !fx || !fx.lamps || end.running() || !dark()) return bossMarkers();
      const ready = lamps.filter((spot, index) => lampReady(fx.lamps[index], now()));
      if (fx.lamps.some((lamp) => lampLit(lamp, now())) || !ready.length) return bossMarkers();
      const spot = ready.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      return bossMarkers([{ x: spot.x, y: spot.y, color: "#ffe08a", label: "☀", goal: true }]);
    }
  };
}
