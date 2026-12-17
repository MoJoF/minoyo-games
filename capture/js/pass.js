// --- ПЕРЕВАЛ: погоня за «Бубенцом» (новый финал «Рождества», сцена 2) ---
// Вид сбоку, «беговая дорожка»: сани-платформа Тихона «Снегирь» (game.runner) стоят у левого края кадра, отряд на них —
// только башня (game.hold), а мир едет навстречу: рельсы и фон уезжают влево на game.pass.speed (game.pass.dist —
// сколько проехали). Точка маршрута на расстоянии D видна в мире на x = D − dist. Маршрут — map.pass.route (его знают
// и хост, и гость): туннели, лавина, мост над пропастью, депо.
// - По соседней колее идёт «Бубенец» с вагонами: паровоз под бронёй, пока цел хоть один вагон; вагоны бьют салютом.
//   Сбитый вагон отцепляется, падает на нашу колею и катится назад — расстрелять, иначе врежется в «Снегиря».
// - На нашей колее навстречу — мины-подарки и упавшие ёлки. Сбил — «Снегирь» на миг разгоняется, врезался — тормозит.
// - Туннель: внутри темно, свет только от фар, танков, выстрелов и взрывов; посреди туннеля «Бубенец» гасит фары.
// - Лавина: сзади сходит снег (сани отъезжают правее, чтобы её было видно). Отставание — разница скоростей: сани
//   быстрее лавины, только пока колея чистая. Догнала — урон всем на санях, «Снегирь» вырывается вперёд.
// - Мост: «Бубенец» взрывает его за собой. Гайка выдаёт гарпуны: нажал модуль, пока пропасть впереди, — танк зацепился
//   за трос и перелетает с санями; не успел — падает (минус жизнь, возрождение на санях). Лавина уходит в пропасть.
// - Все вагоны сбиты — «Бубенец» уходит вперёд. После моста (route.depotAfter) показывается депо: «Бубенец» въезжает
//   в ворота, они закрываются, сани встают перед депо, затухание — цель сцены выполнена.
// Считает хост; гостю — game.runner, game.hold и game.pass (холодный снимок), машины — обычными снимками (по kind).
import { game } from "./state.js";
import { damageActor, spawnShell } from "./combat.js";
import { explosion, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { TEXT } from "./texts.js";

export const PASS_DECK = 30;         // настил «Снегиря» над нашим рельсом
export const CABLE_RISE = 230;       // трос над мостом — выше настила на столько
export const LIFT_HEIGHT = 120;      // на сколько поднимает гарпун танк и сани над пропастью
export const DEPOT_GATE = { x: 40, w: 240 }; // проём ворот депо от левого края здания
const SLOT = 110;                    // место танка на санях
const WAGON_GAP = 150;               // от вагона до вагона по соседней колее
const LOCO_GAP = 170;                // от паровоза до первого вагона

// Враги перевала: их двигает цель сцены (bellPass), сами они только целятся
export const PASS_KINDS = new Set(["passLoco", "passWagon", "rollWagon", "giftMine", "fallenFir"]);

export function setupPassFoe(actor, spec, kind) {
  Object.assign(actor, { kind, immovable: true, noRegen: true, baseSpeed: 0, controller: passFoeController });
  if (kind === "passLoco") Object.assign(actor, { domed: true, watching: true });
  if (spec.slot != null) actor.passSlot = spec.slot;
}

function passFoeController(actor) {
  Object.assign(actor.controls, { moveX: 0, moveY: 0, fire: false, reload: false });
}

const place = (actor, x, y) => Object.assign(actor, { x, y, renderX: x, renderY: y });

// Где сейчас в мире точка маршрута D
export const routeX = (pass, at) => at - pass.dist;

// Туннель, в котором точка маршрута D (или null)
export function tunnelAt(route, at) {
  return (route.tunnels || []).find((tunnel) => at >= tunnel.from && at <= tunnel.to) || null;
}

// Цель сцены. api — из campaign.js: spawnEnemy, say, finish(reason)
export function bellPass(spec, mission, api) {
  const map = game.map;
  const route = map.pass.route;
  const floorY = map.pass.floorY;
  const farY = map.pass.farY;
  const deck = floorY - PASS_DECK;
  game.runner = { x: spec.sled.x, speed: 0, w: 120 };
  game.hold = true;
  // lights — фары «Бубенца», lift — подъём на гарпунах (0…1), aval — отрыв от лавины (null — её нет), gate — ворота
  // депо (0 — открыты, 1 — закрыты), depot — где на маршруте депо, hook — можно цепляться, broken — мост взорван,
  // hooked — кто зацепился
  game.pass = { dist: 0, speed: 0, lights: true, lift: 0, aval: null, gate: 0, depot: null, hook: false, broken: false, hooked: new Set() };
  const pass = game.pass;
  const state = {
    stage: "chase", at: 0, pins: new Map(), loco: null, wagons: [], rolling: [], hazards: [],
    nextHazard: 0, hazardIndex: 0, trainX: null, salvoAt: spec.salvo.first, salvoTurn: 0,
    hitWarned: false, rollWarned: false, wagonsTotal: spec.wagons.length, wagonsDown: 0,
    boostUntil: -1, slowUntil: -1, away: false, awaySpeed: 0, tunnelSaid: new Set(), darkSaid: new Set(),
    avalDone: false, avalHitSaid: false, hookAt: null, crossing: false, crossed: false, closedAt: null
  };
  const squad = () => game.actors.filter((actor) => actor.team === 0 && actor.kind === "tank" && actor.alive);
  const sledFront = () => game.runner.x + game.runner.w;
  const chasm = route.chasm;

  // Места на санях: по SLOT друг от друга; над пропастью — все выше на подъём гарпуна
  const pinAll = () => {
    const used = new Set(state.pins.values());
    const lift = pass.lift * LIFT_HEIGHT;
    for (const actor of squad()) {
      if (!state.pins.has(actor)) {
        let slot = 0;
        while (used.has(slot)) slot += 1;
        used.add(slot);
        state.pins.set(actor, slot);
      }
      const x = game.runner.x + 60 + state.pins.get(actor) * SLOT;
      const y = deck - actor.radius - lift;
      const far = Math.hypot(actor.x - x, actor.y - y) > 150;
      Object.assign(actor, { x, y, fallVel: 0, grounded: true, onLift: null });
      if (far) Object.assign(actor, { renderX: x, renderY: y });
      if (state.crossing) pass.hooked.add(actor); // возродился над пропастью — сразу на тросе
    }
    const last = Math.max(0, ...squad().map((actor) => state.pins.get(actor)));
    game.runner.w = 120 + SLOT * last;
    mission.respawn = [{ x: game.runner.x + 60, y: deck - 30 - lift }];
  };

  // Поезд: паровоз и вагоны по соседней колее
  state.loco = api.spawnEnemy({ type: "passLoco", x: map.width + 400, y: farY - 44 });
  spec.wagons.forEach((weapon, index) => {
    const wagon = api.spawnEnemy({ type: "passWagon", x: map.width + 400, y: farY - 34, slot: index });
    state.wagons.push(wagon);
  });
  const aliveWagons = () => state.wagons.filter((wagon) => wagon.alive);
  const depotX = () => (pass.depot === null ? null : routeX(pass, pass.depot));

  // Поезд держится так, чтобы последний целый вагон был на spec.train.ahead впереди саней; ушёл — разгоняется вправо;
  // у депо — едет в ворота
  const moveTrain = (dt) => {
    const alive = aliveWagons();
    const sway = Math.sin(mission.time * 0.45) * spec.train.sway;
    if (state.trainX === null) state.trainX = map.width + 200 + LOCO_GAP + WAGON_GAP * alive.length;
    if (state.stage === "depot") {
      // К воротам: въезжает в проём и уходит за стену
      state.trainX += spec.depot.locoSpeed * dt - pass.speed * dt;
    } else if (state.away) {
      state.awaySpeed += spec.train.leaveAccel * dt;
      state.trainX = Math.min(map.width + 900, state.trainX + state.awaySpeed * dt);
    } else {
      const rear = sledFront() + spec.train.ahead + sway;
      const target = alive.length ? rear + LOCO_GAP + WAGON_GAP * (alive.length - 1) : rear;
      state.trainX += (target - state.trainX) * Math.min(1, dt * spec.train.ease);
    }
    place(state.loco, state.trainX, farY - 44);
    alive.forEach((wagon, index) => place(wagon, state.trainX - LOCO_GAP - WAGON_GAP * index, farY - 34));
  };

  // Салют: по очереди бьют два задних вагона — снаряды навесом в танк на санях (метка падения видна)
  const fireSalute = () => {
    const alive = aliveWagons();
    const targets = squad();
    if (!alive.length || !targets.length || state.crossing) return;
    const shooters = alive.slice(-2);
    const wagon = shooters[state.salvoTurn % shooters.length];
    state.salvoTurn += 1;
    const target = targets[Math.floor(Math.random() * targets.length)];
    const shot = spec.salvo;
    for (let index = 0; index < shot.shells; index += 1) {
      const spread = (index - (shot.shells - 1) / 2) * shot.spread;
      spawnShell(wagon, target.x + spread, target.y, { damage: shot.damage, splash: shot.splash, splashEdge: 0.5, flight: shot.flight, coverDamage: 0, knockback: 0, firework: true });
    }
    sparks(wagon.x, wagon.y - 30, "#ffd15f", 8, 220);
    playSound("mortarShot", wagon);
  };

  // Навстречу по нашей колее: мины-подарки и упавшие ёлки. Не у пропасти и не у депо
  const hazardAllowed = () => {
    if (state.stage === "depot") return false;
    const at = pass.dist + map.width;
    return !(at > chasm.from - 1600 && at < chasm.to + 400) && !(pass.dist > chasm.from - 2000 && !state.crossed);
  };
  const spawnHazard = () => {
    const type = spec.hazards[state.hazardIndex % spec.hazards.length];
    state.hazardIndex += 1;
    const radius = type === "fallenFir" ? 34 : 18;
    state.hazards.push(api.spawnEnemy({ type, x: map.width + 60, y: floorY - radius }));
  };

  // Врезалось в «Снегиря»: урон всем на санях, взрыв, сани тормозят
  const crash = (body, damage, line) => {
    body.rammed = true;
    for (const actor of squad()) damageActor(actor, damage, body, { x: -1, y: 0 }, 0);
    damageActor(body, 999, null, null, 0, true);
    explosion(body.x, body.y, body.kind === "fallenFir" ? "#7ad18f" : "#ff9f43", 1);
    sparks(body.x, body.y, "#ffffff", 10, 300);
    shakeScreen(body.kind === "rollWagon" ? 14 : 9, body);
    playSound("explosion", body);
    state.slowUntil = mission.time + spec.slowTime;
    if (line && !state.hitWarned) {
      state.hitWarned = true;
      api.say(line);
    }
  };

  const moveHazards = (dt) => {
    const front = sledFront();
    for (const hazard of state.hazards) {
      if (!hazard.alive) continue;
      place(hazard, hazard.x - pass.speed * dt, hazard.y);
      // Над взорванным мостом — срывается в пропасть
      if (pass.broken && hazard.x > routeX(pass, chasm.from) && hazard.x < routeX(pass, chasm.to)) {
        damageActor(hazard, 999, null, null, 0, true);
        continue;
      }
      if (hazard.x - hazard.radius <= front && hazard.x + hazard.radius > game.runner.x - 40) crash(hazard, spec.hazardDamage, spec.hitLine);
    }
    state.hazards = state.hazards.filter((hazard) => hazard.alive && hazard.x > -200);
  };

  // Отцепленный вагон: падает на нашу колею и катится назад, всё быстрее; над пропастью — падает вниз
  const moveRolling = (dt) => {
    const front = sledFront();
    const ground = floorY - 30;
    for (const wagon of state.rolling) {
      if (!wagon.alive) continue;
      const roll = wagon.passRoll;
      const overChasm = pass.broken && wagon.x > routeX(pass, chasm.from) && wagon.x < routeX(pass, chasm.to);
      if (wagon.y < ground || overChasm) {
        roll.vy += 1800 * dt;
        place(wagon, wagon.x - roll.speed * dt, overChasm ? wagon.y + roll.vy * dt : Math.min(ground, wagon.y + roll.vy * dt));
        if (overChasm && wagon.y > map.height + 100) damageActor(wagon, 999, null, null, 0, true);
        else if (!overChasm && wagon.y >= ground) {
          shakeScreen(5, wagon);
          sparks(wagon.x, ground + 20, "#f4f8ff", 10, 240);
          playSound("hit", wagon);
        }
        continue;
      }
      roll.speed = Math.min(spec.roll.max, roll.speed + spec.roll.accel * dt);
      place(wagon, wagon.x - roll.speed * dt, ground);
      if (wagon.x - wagon.radius <= front) crash(wagon, spec.roll.damage, spec.rollHitLine);
    }
    state.rolling = state.rolling.filter((wagon) => wagon.alive);
  };

  // Скорость «Снегиря»: разгон после сбитого препятствия, торможение после удара, у депо — встать перед воротами
  const targetSpeed = () => {
    if (state.stage === "depot") {
      const left = depotX() - spec.depot.stopGap - sledFront();
      return left <= 0 ? 0 : Math.min(spec.speed, Math.sqrt(2 * spec.depot.brake * left));
    }
    if (mission.time < state.slowUntil) return spec.slow;
    if (mission.time < state.boostUntil) return spec.boost;
    return spec.speed;
  };

  // Туннели: реплика на въезде, «Бубенец» гасит фары посреди туннеля
  const updateTunnels = () => {
    const sledAt = pass.dist + sledFront();
    const locoAt = pass.dist + state.trainX;
    const lit = tunnelAt(route, locoAt);
    pass.lights = state.away || !lit || locoAt - lit.from < spec.tunnel.darkAfter;
    const tunnel = tunnelAt(route, sledAt);
    if (tunnel && !state.tunnelSaid.has(tunnel)) {
      state.tunnelSaid.add(tunnel);
      api.say({ ...spec.tunnel.line, urgent: true });
    }
    if (lit && !pass.lights && !state.darkSaid.has(lit) && !state.away) {
      state.darkSaid.add(lit);
      api.say({ ...spec.tunnel.darkLine, urgent: true });
    }
  };

  // Лавина: сани отъезжают правее, отрыв = разница скоростей; догнала — урон и рывок вперёд
  const updateAvalanche = (dt) => {
    const aval = spec.avalanche;
    if (!state.avalDone && pass.aval === null && pass.dist >= route.avalanche) {
      pass.aval = aval.startGap;
      api.say({ ...aval.line, urgent: true });
      playSound("wind", game.player || state.loco);
      shakeScreen(8, game.player || state.loco);
    }
    // Пока лавина сзади и пока не перелетели пропасть — сани правее (над пропастью не сдвигаются)
    const sledX = pass.aval !== null || (state.avalDone && !state.crossed) ? aval.sledX : spec.sled.x;
    game.runner.x += (sledX - game.runner.x) * Math.min(1, dt * 1.2);
    if (pass.aval === null) return;
    pass.aval = Math.min(aval.maxGap, pass.aval + (pass.speed - aval.speed) * dt);
    game.ambientShake = pass.aval < 220 ? 2.5 : 1;
    if (pass.aval <= 0) {
      for (const actor of squad()) damageActor(actor, aval.damage, null, { x: 1, y: 0 }, 0);
      shakeScreen(16, game.player || state.loco);
      playSound("explosion", game.player || state.loco);
      sparks(game.runner.x, deck - 40, "#ffffff", 24, 420);
      pass.aval = aval.knock;
      if (!state.avalHitSaid) {
        state.avalHitSaid = true;
        api.say({ ...aval.hitLine, urgent: true });
      }
    }
  };

  // Мост: «Бубенец» взрывает его за собой; гарпуны; перелёт над пропастью
  const updateBridge = (dt) => {
    const startX = routeX(pass, chasm.from);
    const endX = routeX(pass, chasm.to);
    if (!pass.broken) {
      const passed = pass.dist + state.trainX >= chasm.to + 160;
      const seen = startX < map.width - 200;
      if (passed && (seen || state.away)) {
        pass.broken = true;
        const mid = (startX + endX) / 2;
        for (const y of [farY, floorY]) {
          explosion(mid, y, "#ff9f43", 1.8);
          sparks(mid, y, "#a0683a", 20, 380);
        }
        shakeScreen(14, { x: mid, y: floorY });
        playSound("explosion", { x: mid, y: floorY });
        api.say({ ...spec.bridge.blowLine, urgent: true });
      }
    }
    if (pass.broken && !state.crossed && !pass.hook && startX - sledFront() < spec.bridge.window) {
      pass.hook = true;
      state.hookAt = mission.time;
      api.say({ ...spec.bridge.hookLine, urgent: true });
      playSound("gateOpen", game.player || state.loco);
    }
    // Боты цепляются сами, чуть погодя
    if (pass.hook && !state.crossing && mission.time - state.hookAt > 0.8) {
      for (const actor of squad()) if (!actor.human) pass.hooked.add(actor);
    }
    if (pass.hook && !state.crossing && startX <= sledFront() + 10) {
      // Край пропасти: боты цепляются всегда, из игроков кто не зацепился — падает
      for (const actor of squad()) if (!actor.human) pass.hooked.add(actor);
      for (const actor of squad()) {
        if (pass.hooked.has(actor)) continue;
        sparks(actor.x, actor.y, "#ffffff", 12, 260);
        damageActor(actor, 999, null, null, 0, true);
      }
      state.crossing = true;
      playSound("hookLatch", game.player || state.loco);
    }
    if (state.crossing) {
      const down = endX < game.runner.x - 60;
      pass.lift = Math.max(0, Math.min(1, pass.lift + (down ? -dt : dt) / 0.35));
      // Лавина доходит до пропасти и срывается вниз
      if (pass.aval !== null && game.runner.x - 40 - pass.aval <= endX) {
        sparks(endX, floorY - 60, "#ffffff", 30, 500);
        shakeScreen(10, { x: endX, y: floorY });
        playSound("explosion", { x: endX, y: floorY });
        pass.aval = null;
        state.avalDone = true;
        game.ambientShake = 0;
        api.say({ ...spec.avalanche.goneLine, urgent: true });
      }
      if (down && pass.lift <= 0) {
        state.crossing = false;
        state.crossed = true;
        pass.hook = false;
        pass.hooked.clear();
        if (pass.aval !== null) {
          pass.aval = null;
          state.avalDone = true;
          game.ambientShake = 0;
        }
        api.say({ ...spec.bridge.landLine, urgent: true });
      }
    }
  };

  // Депо: показывается после моста, когда «Бубенец» ушёл
  const updateDepot = () => {
    if (state.stage === "chase" && state.away && state.crossed && pass.dist >= route.depotAfter) {
      pass.depot = pass.dist + map.width + spec.depot.ahead;
      // «Бубенец» уже впереди — подъезжает к воротам из-за края
      state.trainX = Math.max(depotX() - spec.depot.locoLead, map.width + 100);
      state.stage = "depot";
      for (const hazard of state.hazards) if (hazard.alive) damageActor(hazard, 999, null, null, 0, true);
      api.say({ ...spec.depot.line, urgent: true });
      return;
    }
    if (state.stage !== "depot") return;
    const x0 = depotX();
    // Паровоз ушёл за стену — ворота закрываются
    if (state.closedAt === null && state.trainX - 110 > x0 + DEPOT_GATE.x + DEPOT_GATE.w) {
      state.closedAt = mission.time;
      playSound("gateOpen", { x: x0, y: farY });
    }
    if (state.closedAt !== null) {
      const before = pass.gate;
      pass.gate = Math.min(1, (mission.time - state.closedAt) / spec.depot.closeTime);
      if (before < 1 && pass.gate >= 1) {
        playSound("pressSlam", { x: x0, y: farY });
        shakeScreen(8, { x: x0, y: farY });
        api.say({ ...spec.depot.closedLine, urgent: true });
      }
      if (pass.gate >= 1 && pass.speed < 5 && mission.time - state.closedAt >= spec.depot.closeTime + spec.depot.hold) {
        state.stage = "done";
        api.finish(spec.victory);
      }
    }
  };

  return {
    update(dt) {
      if (this.done || state.stage === "done") return;
      const target = targetSpeed();
      const accel = target > pass.speed ? spec.accel : spec.decel;
      pass.speed += Math.sign(target - pass.speed) * Math.min(Math.abs(target - pass.speed), accel * dt);
      pass.dist += pass.speed * dt;
      moveTrain(dt);
      updateTunnels();
      updateAvalanche(dt);
      updateBridge(dt);
      pinAll();
      moveHazards(dt);
      moveRolling(dt);
      if (state.stage === "chase") {
        const every = pass.aval !== null ? spec.hazardEveryAvalanche : spec.hazardEvery;
        if (mission.time >= spec.hazardFirst && mission.time >= state.nextHazard && state.hazards.length < 2 && hazardAllowed()) {
          spawnHazard();
          state.nextHazard = mission.time + every * (0.8 + Math.random() * 0.4);
        }
        if (!state.away && mission.time >= state.salvoAt) {
          fireSalute();
          state.salvoAt = mission.time + spec.salvo.every;
        }
        // Все вагоны сбиты и откатились — «Бубенец» без брони уходит вперёд
        if (!state.away && !aliveWagons().length && !state.rolling.length) {
          state.away = true;
          state.awaySpeed = 0;
          state.loco.domed = false;
          state.loco.invulnerable = 999;
          playSound("railCharge", state.loco);
          shakeScreen(6, state.loco);
          api.say({ ...(state.crossed ? spec.leaveLine : spec.leaveEarlyLine), urgent: true });
        }
      }
      updateDepot();
    },
    // На санях — только башня; кнопка модуля у моста — гарпун
    filterControls(actors) {
      for (const actor of actors) {
        if (!actor.human) continue;
        if (pass.hook && !state.crossing && actor.alive && actor.controls.module && !pass.hooked.has(actor)) {
          pass.hooked.add(actor);
          playSound("hookFire", actor);
          sparks(actor.x, actor.y - 30, "#ffd15f", 8, 200);
        }
        actor.controls.moveX = 0;
        actor.controls.moveY = 0;
        actor.controls.module = false;
      }
    },
    onKill(victim) {
      // Сбил то, что на колее, — колея чистая, «Снегирь» разгоняется
      if ((victim.kind === "giftMine" || victim.kind === "fallenFir" || victim.kind === "rollWagon") && !victim.rammed) {
        state.boostUntil = mission.time + spec.boostTime;
      }
      // Сбитый вагон отцепляется: на его месте — катящийся вагон на нашей колее
      if (victim.kind !== "passWagon" || state.away) return;
      state.wagonsDown += 1;
      const wagon = api.spawnEnemy({ type: "rollWagon", x: victim.x, y: victim.y });
      wagon.passRoll = { vy: -260, speed: 0 };
      state.rolling.push(wagon);
      explosion(victim.x, victim.y - 10, "#ff9f43", 0.7);
      if (!state.rollWarned) {
        state.rollWarned = true;
        api.say({ ...spec.rollLine, urgent: true });
      }
    },
    chips() {
      const chips = [];
      if (pass.hook && !state.crossing) chips.push({ text: TEXT["xmas-6"]["pass.hookChip"], color: "#ffd15f" });
      if (pass.aval !== null) chips.push({ text: TEXT["xmas-6"]["pass.avalChip"](Math.max(0, Math.round(pass.aval / 10))), color: pass.aval < 150 ? "#ff5a4f" : "#cfe6ff" });
      if (state.stage === "chase" && !state.away) chips.push({ text: TEXT["xmas-6"]["pass.chip"](state.wagonsDown, state.wagonsTotal), color: "#ff9f43" });
      return chips;
    },
    markers() {
      // Катящиеся вагоны и то, что на колее, — «!» над ними
      return [...state.rolling, ...state.hazards].filter((actor) => actor.alive)
        .map((actor) => ({ x: actor.x, y: actor.y - 70, color: "#ff5a4f", label: "!" }));
    }
  };
}
