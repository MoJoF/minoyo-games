// --- ПЕРЕВАЛ: погоня за «Бубенчиком» (новый финал «Рождества», сцена 2) ---
// Вид сбоку, «беговая дорожка»: мир едет навстречу — рельсы и фон уезжают влево на game.pass.speed (game.pass.dist —
// сколько проехали). Точка маршрута на расстоянии D видна в мире на x = D − dist. Маршрут — map.pass.route (его знают
// и хост, и гость): туннели, лавина, мост над пропастью, депо.
// - У каждого танка отряда свои санки на своей колее (game.pass.lanes колей одна над другой, laneY). Санки едут
//   вперёд-назад в полосе SLED_ZONE (как танк — тем же «пультом»), модули работают (combat.js, onSled); вверх-вниз — нет.
// - По дальней колее идёт «Бубенчик» с вагонами: паровоз под бронёй, пока цел хоть один вагон; вагоны бьют салютом
//   по танку (метка падения видна — отъехать). Сбитый вагон отцепляется, падает на одну из наших колей и катится
//   назад — расстрелять или уйти с дороги нельзя: колея своя, врежется в санки на ней.
// - Навстречу по нашим колеям — мины-подарки и упавшие ёлки. Сбил — все разгоняются, врезался — урон тому, на чьей
//   колее, санки отбрасывает назад, и все тормозят.
// - Туннель: внутри темно, свет только от фар, танков, выстрелов и взрывов; посреди туннеля «Бубенчик» гасит фары.
// - Лавина: сзади сходит снег, её край — AVAL_EDGE − game.pass.aval. Отставание растёт, пока скорость выше лавины.
//   Кто отстал и попал под край — урон и рывок вперёд. Дальше края полосы лавина не заходит — уйти можно всегда.
// - Мост: «Бубенчик» взрывает его за собой. Гайка выдаёт гарпуны: нажал модуль, пока пропасть впереди, — танк зацепился
//   за трос и перелетает с санками; не успел — падает (минус жизнь, возрождение на своей колее). Лавина уходит в пропасть.
// - Все вагоны сбиты — «Бубенчик» уходит вперёд. После моста (route.depotAfter) показывается депо: «Бубенчик» въезжает
//   в ворота, они закрываются, санки встают перед депо, затухание — цель сцены выполнена.
// Считает хост; гостю — game.pass (холодный снимок), машины и танки — обычными снимками.
import { game } from "./state.js";
import { damageActor, spawnShell } from "./combat.js";
import { explosion, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { TEXT } from "./texts.js";

export const PASS_DECK = 30;         // от ближней колеи до троса над мостом считаем от настила на такой высоте
export const CABLE_RISE = 300;       // трос над мостом — выше настила на столько
export const LIFT_HEIGHT = 90;       // на сколько поднимает гарпун танк с санками над пропастью
export const DEPOT_GATE = { x: 40, w: 240 }; // проём ворот депо от левого края здания
export const LANE_GAP = 52;          // колеи одна над другой: от ближней (map.pass.floorY) вверх на столько
export const MAX_LANES = 4;          // больше танков — делят колеи по кругу
export const SLED_DECK = 22;         // настил санок над колеёй
export const SLED_HALF = 46;         // полдлины санок
export const SLED_ZONE = { min: 90, max: 1120 }; // докуда санки ездят по колее (x в мире; камера на перевале стоит — render.js)
const VIEW_FRONT = 760;              // от этой точки считаем, где держится поезд, где встают у депо и докуда лавина
export const AVAL_EDGE = 380;        // край лавины — AVAL_EDGE − game.pass.aval
const AVAL_REACH = 150;              // лавина не заходит дальше VIEW_FRONT − AVAL_REACH
const AVAL_COOLDOWN = 1.2;           // после удара лавиной санки неуязвимы для неё столько
const SLED_KNOCK = 120;              // врезалось в санки — их отбрасывает назад на столько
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

// Рельс колеи lane (0 — ближняя)
export const laneY = (map, lane) => map.pass.floorY - lane * LANE_GAP;

// Танк отряда на своих санках (перевал идёт): едет вперёд-назад, модули работают — combat.js, netplay.js
export function onSled(actor) {
  return Boolean(game.pass && game.pass.lanes) && actor.team === 0 && actor.kind === "tank";
}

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
  game.runner = null;
  game.hold = false;
  const squad = () => game.actors.filter((actor) => actor.team === 0 && actor.kind === "tank" && actor.alive);
  // lights — фары «Бубенчика», lift — подъём на гарпунах (0…1), aval — отрыв лавины (null — её нет), gate — ворота
  // депо (0 — открыты, 1 — закрыты), depot — где на маршруте депо, hook — можно цепляться, broken — мост взорван,
  // hooked — кто зацепился, lanes — сколько колей (по танку на колею)
  const lanes = Math.max(1, Math.min(MAX_LANES, squad().length));
  game.pass = { dist: 0, speed: 0, lights: true, lift: 0, aval: null, gate: 0, depot: null, hook: false, broken: false, hooked: new Set(), lanes };
  const pass = game.pass;
  const state = {
    stage: "chase", at: 0, lanes: new Map(), loco: null, wagons: [], rolling: [], hazards: [], avalHit: new Map(),
    nextHazard: 0, hazardIndex: 0, trainX: null, salvoAt: spec.salvo.first, salvoTurn: 0,
    hitWarned: false, rollWarned: false, wagonsTotal: spec.wagons.length, wagonsDown: 0,
    boostUntil: -1, slowUntil: -1, away: false, awaySpeed: 0, tunnelSaid: new Set(), darkSaid: new Set(),
    avalDone: false, avalHitSaid: false, hookAt: null, crossing: false, crossed: false, closedAt: null
  };
  const chasm = route.chasm;
  // Санки: x — где танк (ездит сам, combat.js), колея — своя; самые передние и задние — для моста и депо
  const sledFront = () => Math.max(SLED_ZONE.min, ...squad().map((actor) => actor.x)) + SLED_HALF;
  const sledRear = () => Math.min(SLED_ZONE.max, ...squad().map((actor) => actor.x)) - SLED_HALF;
  const laneOf = (actor) => state.lanes.get(actor) ?? 0;
  const sledsOn = (lane) => squad().filter((actor) => laneOf(actor) === lane);

  // Колея каждому танку (свободная — по порядку); танк стоит на настиле своих санок, над пропастью — выше на подъём
  // гарпуна. Боты сами не едут — стоят посреди полосы; над пропастью по x не ездит никто
  const pinAll = () => {
    const lift = pass.lift * LIFT_HEIGHT;
    for (const actor of squad()) {
      if (!state.lanes.has(actor)) {
        const used = new Set(squad().filter((other) => state.lanes.has(other)).map(laneOf));
        let lane = 0;
        while (used.has(lane) && lane < lanes - 1) lane += 1;
        state.lanes.set(actor, used.has(lane) ? state.lanes.size % lanes : lane);
      }
      if (!actor.human) actor.x = VIEW_FRONT - 300 - laneOf(actor) * 60;
      if (state.crossing && actor.crossX != null) actor.x = actor.crossX;
      const x = Math.max(SLED_ZONE.min, Math.min(SLED_ZONE.max, actor.x));
      const y = laneY(map, laneOf(actor)) - SLED_DECK - actor.radius - lift;
      const far = Math.hypot(actor.x - x, actor.y - y) > 150;
      Object.assign(actor, { x, y, fallVel: 0, grounded: true, onLift: null });
      if (far) Object.assign(actor, { renderX: x, renderY: y });
      if (state.crossing) {
        pass.hooked.add(actor); // возродился над пропастью — сразу на тросе
        if (actor.crossX == null) actor.crossX = x;
      } else actor.crossX = null;
    }
    mission.respawn = [{ x: SLED_ZONE.min + 160, y: laneY(map, 0) - SLED_DECK - 30 - lift }];
  };

  // Поезд: паровоз и вагоны по соседней колее
  state.loco = api.spawnEnemy({ type: "passLoco", x: map.width + 400, y: farY - 44 });
  spec.wagons.forEach((weapon, index) => {
    const wagon = api.spawnEnemy({ type: "passWagon", x: map.width + 400, y: farY - 34, slot: index });
    state.wagons.push(wagon);
  });
  const aliveWagons = () => state.wagons.filter((wagon) => wagon.alive);
  const depotX = () => (pass.depot === null ? null : routeX(pass, pass.depot));

  // Поезд держится так, чтобы последний целый вагон был на spec.train.ahead правее VIEW_FRONT; ушёл — разгоняется вправо;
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
      const rear = VIEW_FRONT + spec.train.ahead + sway;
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
  // Колея, где есть живые санки (иначе — ближняя)
  const busyLane = () => {
    const busy = [...new Set(squad().map(laneOf))];
    return busy.length ? busy[Math.floor(Math.random() * busy.length)] : 0;
  };
  const spawnHazard = () => {
    const type = spec.hazards[state.hazardIndex % spec.hazards.length];
    state.hazardIndex += 1;
    const radius = type === "fallenFir" ? 34 : 18;
    const lane = busyLane();
    const hazard = api.spawnEnemy({ type, x: map.width + 60, y: laneY(map, lane) - radius });
    hazard.passLane = lane;
    state.hazards.push(hazard);
  };

  // Санки на колее, в которые врезается тело на x (или null)
  const sledHit = (body, lane) => sledsOn(lane).find((actor) => body.x - body.radius <= actor.x + SLED_HALF && body.x + body.radius > actor.x - SLED_HALF - 20);

  // Врезалось в санки: урон тому, кто на них, его отбрасывает назад, все тормозят; взрыв
  const crash = (body, damage, line, victim) => {
    body.rammed = true;
    damageActor(victim, damage, body, { x: -1, y: 0 }, 0);
    victim.x = Math.max(SLED_ZONE.min, victim.x - SLED_KNOCK);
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
    for (const hazard of state.hazards) {
      if (!hazard.alive) continue;
      place(hazard, hazard.x - pass.speed * dt, hazard.y);
      // Над взорванным мостом — срывается в пропасть
      if (pass.broken && hazard.x > routeX(pass, chasm.from) && hazard.x < routeX(pass, chasm.to)) {
        damageActor(hazard, 999, null, null, 0, true);
        continue;
      }
      const victim = sledHit(hazard, hazard.passLane);
      if (victim) crash(hazard, spec.hazardDamage, spec.hitLine, victim);
    }
    state.hazards = state.hazards.filter((hazard) => hazard.alive && hazard.x > -200);
  };

  // Отцепленный вагон: падает на одну из наших колей и катится назад, всё быстрее; над пропастью — падает вниз
  const moveRolling = (dt) => {
    for (const wagon of state.rolling) {
      if (!wagon.alive) continue;
      const roll = wagon.passRoll;
      const ground = laneY(map, roll.lane) - 30;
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
      const victim = sledHit(wagon, roll.lane);
      if (victim) crash(wagon, spec.roll.damage, spec.rollHitLine, victim);
    }
    state.rolling = state.rolling.filter((wagon) => wagon.alive);
  };

  // Скорость «Снегиря»: разгон после сбитого препятствия, торможение после удара, у депо — встать перед воротами
  const targetSpeed = () => {
    if (state.stage === "depot") {
      const left = depotX() - spec.depot.stopGap - VIEW_FRONT - SLED_HALF;
      return left <= 0 ? 0 : Math.min(spec.speed, Math.sqrt(2 * spec.depot.brake * left));
    }
    if (mission.time < state.slowUntil) return spec.slow;
    if (mission.time < state.boostUntil) return spec.boost;
    return spec.speed;
  };

  // Туннели: реплика на въезде, «Бубенчик» гасит фары посреди туннеля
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

  // Лавина: отрыв = разница скоростей; кто отстал и попал под край — урон и рывок вперёд
  const updateAvalanche = (dt) => {
    const aval = spec.avalanche;
    if (!state.avalDone && pass.aval === null && pass.dist >= route.avalanche) {
      pass.aval = aval.startGap;
      api.say({ ...aval.line, urgent: true });
      playSound("wind", game.player || state.loco);
      shakeScreen(8, game.player || state.loco);
    }
    if (pass.aval === null) return;
    pass.aval = Math.max(AVAL_EDGE - VIEW_FRONT + AVAL_REACH, Math.min(aval.maxGap, pass.aval + (pass.speed - aval.speed) * dt));
    const edge = AVAL_EDGE - pass.aval;
    game.ambientShake = sledRear() - edge < 220 ? 2.5 : 1;
    if (state.crossing) return;
    for (const actor of squad()) {
      if (actor.x - SLED_HALF > edge || mission.time < (state.avalHit.get(actor) ?? -99)) continue;
      state.avalHit.set(actor, mission.time + AVAL_COOLDOWN);
      damageActor(actor, aval.damage, null, { x: 1, y: 0 }, 0);
      actor.x = Math.min(SLED_ZONE.max, edge + SLED_HALF + aval.knock);
      shakeScreen(16, actor);
      playSound("explosion", actor);
      sparks(actor.x, actor.y, "#ffffff", 24, 420);
      if (!state.avalHitSaid) {
        state.avalHitSaid = true;
        api.say({ ...aval.hitLine, urgent: true });
      }
    }
  };

  // Мост: «Бубенчик» взрывает его за собой; гарпуны; перелёт над пропастью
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
      const down = endX < sledRear() - 20;
      pass.lift = Math.max(0, Math.min(1, pass.lift + (down ? -dt : dt) / 0.35));
      // Лавина доходит до пропасти и срывается вниз
      if (pass.aval !== null && AVAL_EDGE - pass.aval <= endX) {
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

  // Депо: показывается после моста, когда «Бубенчик» ушёл
  const updateDepot = () => {
    if (state.stage === "chase" && state.away && state.crossed && pass.dist >= route.depotAfter) {
      pass.depot = pass.dist + map.width + spec.depot.ahead;
      // «Бубенчик» уже впереди — подъезжает к воротам из-за края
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
        // Все вагоны сбиты и откатились — «Бубенчик» без брони уходит вперёд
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
    // На санках — вперёд-назад и модуль; вверх-вниз (прыжок) нельзя. У моста кнопка модуля — гарпун,
    // на тросе над пропастью — только башня
    filterControls(actors) {
      for (const actor of actors) {
        if (!actor.human) continue;
        actor.controls.moveY = 0;
        if (pass.hook && !state.crossing && actor.alive && actor.controls.module && !pass.hooked.has(actor)) {
          pass.hooked.add(actor);
          playSound("hookFire", actor);
          sparks(actor.x, actor.y - 30, "#ffd15f", 8, 200);
        }
        if (pass.hook) actor.controls.module = false;
        if (state.crossing) actor.controls.moveX = 0;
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
      wagon.passRoll = { vy: -260, speed: 0, lane: busyLane() };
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
      if (pass.aval !== null) {
        const gap = sledRear() - (AVAL_EDGE - pass.aval);
        chips.push({ text: TEXT["xmas-6"]["pass.avalChip"](Math.max(0, Math.round(gap / 10))), color: gap < 150 ? "#ff5a4f" : "#cfe6ff" });
      }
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
