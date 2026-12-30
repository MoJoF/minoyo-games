// --- КАРКАСЫ МИССИЙ: у каждого мира — свои задачи, а не одна и та же зачистка, оборона и сопровождение (IDEAS.md) ---
// Цели (OBJECTIVES в js/campaign.js зовут эти функции; api — то, что даёт кампания, FRAMES_API там же):
// - operationGoal (type "operation") — задание из шагов spec.steps, по порядку; лишних врагов можно обойти. Шаг:
//   { clear: "метка" }   — сбить машины волн с этой меткой (tag);
//   { destroy: [{x,y}] } — взорвать постройки (style, w, h, health, name — подпись на поле);
//   { reach: {x,y,r} }   — доехать до круга;
//   { hold: {x,y,r}, time } — держать круг: шкала растёт, пока в нём кто-то из отряда и нет врагов;
//   { touch: [{x,y,event,name}], time, guard } — постоять у каждого места (рубильник, фонарь), когда рядом нет врагов.
//   label — табличка, done — сообщение, когда шаг сделан. События для волн: «step:N» — сделан шаг N, у touch — свой event.
// - convoyGoal ("convoy", «Обоз») — колонна из spec.trucks грузовиков едет сама и ждёт, только если враг впереди.
// - pumpGoal ("pump", «Оазис») — насос качает воду: быстрее с деталями, стоит, пока рядом враг.
// - relayGoal ("relay", «Заводоуправление») — скачивание идёт, пока включены щитовые; враги их выключают.
// - stationsGoal ("stations", «Шлаковые каналы») — захваченная насосная раскручивается и запирается за нами.
// - roundsGoal ("rounds", «Ярмарка») — оборона раундами: между ними передышка, салют и подарки.
// - torchGoal ("torch", «Звёзды на холмах») — донести огонь от костра до трёх звёзд, пока он не погас.
// Сопровождение (type "escort", js/campaign.js) — порядок движения spec.frame (TRUCK_FRAMES):
// - "dash" («Каньон Ветров») — перебежки: грузовик стоит в укрытии и едет, когда игрок занял следующее;
// - "ice" («Ледяное озеро») — на льду тягач не останавливается: рядом враг или никого своих — ползёт;
// - "gates" («Цех прессов») — едет сам до ворот, ворота открывают рычагами spec.consoles;
// - "sacks" («Санный путь») — сани не ждут отряд; от попаданий с них падают мешки, подобранный чинит сани.

import { game } from "./state.js";
import { PALETTE, PICKUP_RADIUS } from "./config.js";
import { createPoints, nearestEnemy, updatePoints } from "./modes.js";
import { floatText, pickupBurst, pulseRing, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { streamAt } from "./terrain.js";
import { TEXT } from "./texts.js";

const T = TEXT.frames;
const GOLD = "#ffd15f";
const PALE = "#fff6c8";
const FOE = PALETTE[1];
const OUR = PALETTE[0];
const DANGER = 430;           // враг впереди ближе — колонна стоит
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (actor, zone, pad = 0) => far(actor, zone) < zone.r + pad;
const isFoe = (actor) => actor.team === 1 && actor.alive && !actor.dormant;
const foesNear = (spot, radius) => game.actors.some((actor) => isFoe(actor) && !actor.structure && far(actor, spot) < radius);
const humans = () => game.actors.filter((actor) => actor.human && actor.alive);
const squad = () => game.actors.filter((actor) => actor.team === 0 && actor.alive && actor.kind === "tank");
const percent = (value) => Math.floor(Math.max(0, Math.min(1, value)) * 100);

// Место, у которого надо постоять (рубильник, рычаг, фонарь): прогресс 0…1; рядом враг — не идёт. true — готово
function workSpot(spot, dt, { time, guard, who = humans, color = GOLD }) {
  const worker = who().find((actor) => inside(actor, spot));
  spot.busy = false;
  spot.foe = Boolean(worker) && foesNear(spot, guard);
  if (!worker || spot.foe) {
    if (!worker) spot.progress = Math.max(0, (spot.progress || 0) - dt / time / 2);
    return false;
  }
  spot.busy = true;
  spot.progress = Math.min(1, (spot.progress || 0) + dt / time);
  spot.sparkIn = (spot.sparkIn || 0) - dt;
  if (spot.sparkIn <= 0) {
    spot.sparkIn = 0.35;
    sparks(spot.x, spot.y, color, 5, 110);
  }
  return spot.progress >= 1;
}

const spotLabel = (spot) => (spot.foe ? T.foeNear : spot.progress > 0 ? spot.name + " " + percent(spot.progress) + "%" : spot.name);

// ------------------------------------------------------------ операция: шаги по порядку
export function operationGoal(spec, mission, api) {
  const steps = spec.steps.map((step, index) => ({ ...step, index, progress: 0 }));
  for (const step of steps) {
    if (step.touch) step.spots = step.touch.map((spot) => ({ r: 85, ...spot, progress: 0, done: false }));
    if (!step.destroy) continue;
    step.targets = step.destroy.map((spot, index) => {
      const actor = api.createStructure(step.style, {
        x: spot.x, y: spot.y, w: step.w || 60, h: step.h || 60, label: step.name, health: api.scaled(step.health), style: step.style
      }, 1, "step-" + step.index + "-" + index);
      return Object.assign(actor, { structure: true, disposable: true, damageScale: 1, explosive: true });
    });
  }
  let current = 0;
  const step = () => steps[current];
  const wavesOf = (one) => mission.waves.filter((wave) => wave.tag === one.clear);
  const foesOf = (one) => wavesOf(one).flatMap((wave) => (wave.started ? wave.actors || [] : wave.staged || [])).filter((actor) => actor && actor.alive);
  const holders = (one) => squad().filter((actor) => inside(actor, one.hold));

  // Шаг сделан? hold и touch заодно двигают свою шкалу
  const check = {
    clear: (one) => wavesOf(one).length > 0 && wavesOf(one).every((wave) => wave.started) && !foesOf(one).length,
    destroy: (one) => one.targets.every((target) => !target.alive),
    reach(one) {
      one.foe = foesNear(one.reach, one.reach.r);
      return !one.foe && humans().some((actor) => inside(actor, one.reach));
    },
    hold(one, dt) {
      const people = holders(one);
      one.foe = foesNear(one.hold, one.hold.r);
      one.empty = !people.length;
      if (one.empty) one.progress = Math.max(0, one.progress - dt / one.time / 2);
      else if (!one.foe) one.progress = Math.min(1, one.progress + dt / one.time);
      if (one.progress >= 0.5) mission.events.add("hold:50");
      return one.progress >= 1;
    },
    touch(one, dt) {
      for (const spot of one.spots) {
        if (spot.done || !workSpot(spot, dt, { time: one.time || 2.5, guard: one.guard || 300 })) continue;
        spot.done = true;
        if (spot.event) mission.events.add(spot.event);
        pulseRing(spot.x, spot.y, spot.r + 40, GOLD);
        playSound("pointCaptured", spot);
        const left = one.spots.filter((other) => !other.done).length;
        if (left && one.next) announce(one.next);
      }
      return one.spots.every((spot) => spot.done);
    }
  };
  const kindOf = (one) => Object.keys(check).find((kind) => one[kind]);

  // Круги на поле: куда ехать, что держать, у чего стоять
  const zones = () => {
    const one = step();
    if (!one) return [];
    if (one.reach) return [{ ...one.reach, color: one.foe ? FOE.flag : GOLD, label: one.name || "" }];
    if (one.hold) return [{ ...one.hold, color: one.foe ? FOE.flag : GOLD, label: percent(one.progress) + "%" }];
    if (one.touch) return one.spots.filter((spot) => !spot.done).map((spot) => ({ x: spot.x, y: spot.y, r: spot.r, color: spot.foe ? FOE.flag : GOLD, label: spotLabel(spot) }));
    return [];
  };
  game.zones = zones();

  return {
    update(dt) {
      if (this.done || mission.ending || mission.transition) return;
      const one = step();
      if (check[kindOf(one)](one, dt)) {
        current += 1;
        mission.events.add("step:" + current);
        if (current >= steps.length) {
          this.done = true;
          api.complete(spec.victory || T.victory);
        } else {
          playSound("score");
          announce(one.done || T.stepDone);
        }
      }
      mission.baseZones = zones();
    },
    // Шаг «взорвать»: сколько осталось и событие «blown:N» для волн
    onKill(victim) {
      const one = steps.find((other) => other.targets && other.targets.includes(victim));
      if (!one) return;
      const left = one.targets.filter((target) => target.alive).length;
      mission.events.add("blown:" + (one.targets.length - left));
      if (left && one.next) announce(one.next);
    },
    chips() {
      const one = steps[Math.min(current, steps.length - 1)];
      const left = one.targets ? one.targets.filter((target) => target.alive).length : 0;
      const text = one.clear ? one.label + ": " + T.foes(foesOf(one).length)
        : one.destroy ? one.label + ": " + (one.targets.length - left) + "/" + one.targets.length
          : one.touch ? one.label + ": " + one.spots.filter((spot) => spot.done).length + "/" + one.spots.length
            : one.hold ? one.label + ": " + (one.empty ? T.goBack : one.foe ? T.foeInside : percent(one.progress) + "%")
              : one.label;
      return [{ text: Math.min(current + 1, steps.length) + "/" + steps.length + " · " + text, color: one.clear || one.destroy ? FOE.color : GOLD }];
    },
    markers() {
      const one = step();
      if (!one) return [];
      if (one.clear) return foesOf(one).map((actor) => ({ x: actor.x, y: actor.y, color: FOE.flag, label: "•" }));
      if (one.destroy) return one.targets.filter((target) => target.alive).map((target) => ({ x: target.x, y: target.y, color: FOE.flag, label: "✖" }));
      if (one.touch) return one.spots.filter((spot) => !spot.done).map((spot) => ({ x: spot.x, y: spot.y, color: GOLD, label: "★" }));
      const zone = one.reach || one.hold;
      return [{ x: zone.x, y: zone.y, color: GOLD, label: "★" }];
    }
  };
}

// ------------------------------------------------------------ колонна («Обоз»)
// Грузовики едут по spec.route друг за другом (просвет spec.gap) и сами: отряд не ждут. Враг впереди, завал или
// остановка (fx.hold) держат весь обоз; атака сзади — нет. Подбитый грузовик колонна объезжает. Доехал хоть один —
// победа, все — третья звезда. В лагере каждый встаёт на своё место (spec.parking).
export function convoyGoal(spec, mission, api) {
  const { route, gap = 105 } = spec;
  const marks = [0];
  for (let index = 1; index < route.length; index += 1) marks.push(marks[index - 1] + far(route[index], route[index - 1]));
  const total = marks[marks.length - 1];
  const end = route[route.length - 1];
  const trucks = Array.from({ length: spec.trucks }, (_, index) => {
    const truck = api.createTruck(spec.truck, "truck-" + index);
    truck.name = spec.truck.label + " " + (index + 1);
    truck.park = spec.parking[index];
    truck.way = total + far(end, truck.park); // путь до своего места в лагере
    truck.gone = (spec.trucks - 1 - index) * gap;
    return truck;
  });
  const rolling = () => trucks.filter((truck) => truck.alive && !truck.arrived);
  const place = (truck) => {
    let from = end;
    let to = truck.park;
    let along = truck.gone - total;
    if (truck.gone < total) {
      const index = marks.findIndex((mark) => mark > truck.gone);
      from = route[index - 1];
      to = route[index];
      along = truck.gone - marks[index - 1];
    }
    const length = far(from, to) || 1;
    truck.aimX = (to.x - from.x) / length;
    truck.aimY = (to.y - from.y) / length;
    truck.x = from.x + truck.aimX * along;
    truck.y = from.y + truck.aimY * along;
  };
  for (const truck of trucks) {
    place(truck);
    Object.assign(truck, { renderX: truck.x, renderY: truck.y });
  }
  game.zones = [{ x: end.x, y: end.y, r: 80, color: OUR.flag, label: spec.endLabel || TEXT.campaign["escort.escort[0].label"] }];
  mission.objectiveActor = trucks[0];
  let reached = 0; // до какой точки маршрута доехал первый — события «route:N»
  let noticeAt = -99;

  return {
    update(dt) {
      for (const truck of trucks) if (mission.repair && truck.alive) api.updateRepair(truck, dt);
      const column = rolling();
      if (this.done || !column.length) return;
      const lead = column[0];
      mission.objectiveActor = lead;
      const held = mission.truckHold && mission.time < mission.truckHold.until;
      // Враг впереди (не сзади и не в стороне) — первый встаёт, за ним весь обоз
      const danger = game.actors.some((actor) => isFoe(actor) && far(actor, lead) < DANGER &&
        (actor.x - lead.x) * lead.aimX + (actor.y - lead.y) * lead.aimY > 0);
      const blocked = api.fellBlocks(lead.x + lead.aimX * (lead.radius + 34), lead.y + lead.aimY * (lead.radius + 34), lead.radius);
      const waiting = held ? "hold" : blocked ? "blocked" : danger ? "danger" : false;
      if (waiting === "danger" && lead.waiting !== waiting && mission.time - noticeAt > 8) {
        noticeAt = mission.time;
        announce(T.convoyDanger);
      }
      let limit = Infinity;
      for (const truck of column) {
        truck.waiting = waiting;
        const speed = truck === lead ? truck.baseSpeed : truck.baseSpeed * 1.25; // отставшие подтягиваются
        const goal = Math.min(truck.way, limit, truck.gone + (waiting && truck === lead ? 0 : speed * dt));
        if (goal > truck.gone) truck.gone = goal;
        limit = truck.gone - gap;
        place(truck);
        if (truck.gone < truck.way) continue;
        truck.arrived = true;
        limit = Infinity;
        playSound("score", truck);
      }
      while (reached + 1 < marks.length && lead.gone >= marks[reached + 1]) {
        reached += 1;
        mission.events.add("route:" + reached);
      }
      if (game.map.streams && !mission.events.has("ford") && streamAt(lead.x, lead.y)) mission.events.add("ford");
      if (!rolling().length) {
        this.done = true;
        const whole = trucks.every((truck) => truck.alive);
        api.complete(whole ? T.convoyWhole : T.convoyPart(trucks.filter((truck) => truck.alive).length));
      }
    },
    onKill(victim) {
      if (!trucks.includes(victim)) return;
      const column = rolling();
      // Осталась хоть одна машина — задание идёт дальше
      if (!column.length && !trucks.some((truck) => truck.alive)) return;
      mission.objectiveActor = column[0] || trucks.find((truck) => truck.alive);
      announce(T.convoyLost(column.length), undefined, true);
    },
    star3: () => trucks.every((truck) => truck.alive),
    // Осаждающие бьют ближний грузовик, а не первый
    rivalGoal(actor) {
      if (!actor.order || actor.order.type !== "siege") return null;
      const defender = nearestEnemy(actor);
      if (defender && defender.kind === "tank" && far(defender, actor) < 350) return { target: defender, engage: true };
      const target = rolling().sort((left, right) => far(left, actor) - far(right, actor))[0];
      return target ? { target, engage: true } : null;
    },
    chips() {
      const alive = trucks.filter((truck) => truck.alive);
      const weak = Math.min(...alive.map((truck) => truck.health / truck.maxHealth), 1);
      const lead = rolling()[0];
      const state = !lead ? T.convoyHome : lead.waiting === "hold" ? mission.truckHold.chip : lead.waiting === "danger" ? T.convoyWaits
        : lead.waiting === "blocked" ? TEXT.campaign["chips.blocked"] : TEXT.campaign["chips.chips[1].text#4"](percent(lead.gone / total));
      return [
        { text: T.convoyChip(alive.length, trucks.length, percent(weak)), color: OUR.color },
        { text: state, color: PALE }
      ];
    },
    markers() {
      return [{ x: end.x, y: end.y, color: PALE, label: "★" }, ...rolling().map((truck) => ({ x: truck.x, y: truck.y, color: OUR.flag, label: "⛟" }))];
    }
  };
}

// ------------------------------------------------------------ насос («Оазис»)
// Вода набирается spec.time секунд; каждая деталь (событие «part:N») ускоряет насос на spec.boost. Враг ближе
// spec.radius — насос стоит. События «water:5», «water:10»… до «water:95» — для волн и оживающего оазиса.
const addMarks = (mission, name, value) => {
  for (let mark = 5; mark < 100 && value * 100 >= mark; mark += 5) mission.events.add(name + ":" + mark);
};
export function pumpGoal(spec, mission, api) {
  const pump = api.createStructure(spec.depot.kind || "depot", spec.depot);
  mission.objectiveActor = pump;
  const zone = { x: pump.x, y: pump.y, r: spec.radius };
  let water = 0;
  let stopped = false;
  const parts = () => [1, 2, 3].filter((count) => mission.events.has("part:" + count)).length;
  return {
    update(dt) {
      if (this.done || !pump.alive) return;
      const foe = foesNear(pump, spec.radius);
      if (foe && !stopped && water > 0.02) announce(T.pumpStopped);
      stopped = foe;
      if (!foe) water = Math.min(1, water + dt / spec.time * (1 + parts() * spec.boost));
      addMarks(mission, "water", water);
      mission.baseZones = [{ ...zone, color: foe ? FOE.flag : "#62c8ff", label: "" }];
      if (water >= 1) {
        this.done = true;
        api.complete(spec.victory || T.pumpDone);
      }
    },
    chips() {
      return [
        { text: stopped ? T.pumpFoe(percent(water)) : T.pumpChip(percent(water), parts()), color: stopped ? FOE.color : "#8fd8ff" },
        { text: spec.depot.label + " " + Math.ceil(pump.health) + "/" + Math.ceil(pump.maxHealth), color: OUR.color }
      ];
    },
    markers: () => (pump.alive ? [{ x: pump.x, y: pump.y, color: OUR.flag, label: "⌂" }] : [])
  };
}

// ------------------------------------------------------------ щитовые («Заводоуправление»)
// Скачивание идёт spec.time секунд, пока включены все щитовые spec.boards; каждая выключенная — минус её доля.
// Враги с приказом «relay» едут выключать, отряд включает обратно. События: «load:5»… «load:95», «boardOff».
export function relayGoal(spec, mission, api) {
  const office = api.createStructure(spec.depot.kind || "depot", spec.depot);
  mission.objectiveActor = office;
  const boards = spec.boards.map((spot, index) => ({ r: 90, ...spot, index, on: true, off: 0, progress: 0, name: T.board(index + 1) }));
  let loaded = 0;
  const running = () => boards.filter((board) => board.on).length;
  const zones = () => boards.map((board) => ({
    x: board.x, y: board.y, r: board.r, color: board.on ? "#6ee59f" : FOE.flag,
    label: board.on ? T.boardOn(board.index + 1) : board.progress > 0 ? percent(board.progress) + "%" : T.boardOff(board.index + 1)
  }));
  game.zones = zones();
  return {
    update(dt) {
      if (this.done || !office.alive) return;
      for (const board of boards) {
        if (board.on) {
          const foe = game.actors.some((actor) => isFoe(actor) && !actor.structure && actor.kind === "tank" && inside(actor, board));
          const kept = squad().some((actor) => inside(actor, board));
          board.off = foe && !kept ? board.off + dt : Math.max(0, board.off - dt);
          if (board.off < spec.cut) continue;
          Object.assign(board, { on: false, off: 0, progress: 0 });
          mission.events.add("boardOff");
          playSound("pointLost", board);
          sparks(board.x, board.y, "#ff8a5c", 16, 200);
          announce(T.boardLost(board.index + 1), undefined, true);
        } else if (workSpot(board, dt, { time: 1.6, guard: board.r, who: squad, color: "#6ee59f" })) {
          Object.assign(board, { on: true, off: 0, progress: 0 });
          playSound("pointCaptured", board);
          pulseRing(board.x, board.y, board.r + 40, "#6ee59f");
          announce(T.boardBack(board.index + 1));
        }
      }
      loaded = Math.min(1, loaded + dt / spec.time * running() / boards.length);
      game.holdProgress = loaded; // свет в окнах (K1)
      addMarks(mission, "load", loaded);
      mission.baseZones = zones();
      if (loaded >= 1) {
        this.done = true;
        api.complete(spec.victory);
      }
    },
    rivalGoal(actor) {
      if (!actor.order || actor.order.type !== "relay") return null;
      const defender = nearestEnemy(actor);
      if (defender && defender.kind === "tank" && far(defender, actor) < 300) return { target: defender, engage: true };
      const board = boards.filter((one) => one.on).sort((left, right) => far(left, actor) - far(right, actor))[0];
      return board ? { target: board, hold: true, patrol: 40 } : { target: office, engage: true };
    },
    // Бот отряда рядом с выключенной щитовой включает её сам
    allyGoal(actor) {
      if (actor.botOrder || foesNear(actor, 420)) return null;
      const board = boards.filter((one) => !one.on && far(one, actor) < 700).sort((left, right) => far(left, actor) - far(right, actor))[0];
      return board ? { target: board } : null;
    },
    chips() {
      return [
        { text: T.loadChip(percent(loaded)), color: PALE },
        { text: T.boardsChip(running(), boards.length), color: running() === boards.length ? "#6ee59f" : FOE.color },
        { text: spec.depot.label + " " + Math.ceil(office.health) + "/" + Math.ceil(office.maxHealth), color: OUR.color }
      ];
    },
    markers() {
      return [
        ...(office.alive ? [{ x: office.x, y: office.y, color: OUR.flag, label: "⌂" }] : []),
        ...boards.filter((board) => !board.on).map((board) => ({ x: board.x, y: board.y, color: FOE.flag, label: "⚡" }))
      ];
    }
  };
}

// ------------------------------------------------------------ насосные («Шлаковые каналы»)
// Точку берут как обычно (событие «point:A» — на неё идёт враг), но потом насосная spec.spin секунд раскручивается,
// пока в круге нет врагов, и запирается: больше её не отобьют. Победа — все заперты.
export function stationsGoal(spec, mission, api) {
  createPoints();
  for (const point of game.points) Object.assign(point, { radius: 95, owner: 1, capturingTeam: 1, progress: 1, spin: 0 });
  const mine = (point) => point.owner === 0 && point.progress >= 1;
  const locked = () => game.points.filter((point) => point.locked).length;
  return {
    update(dt) {
      if (this.done) return;
      updatePoints(dt);
      for (const point of game.points) {
        if (point.locked || !mine(point)) {
          if (!point.locked) point.spin = 0;
          continue;
        }
        if (!mission.events.has("point:" + point.id)) {
          mission.events.add("point:" + point.id);
          announce(T.stationSpin(point.id));
        }
        if (foesNear(point, point.radius)) continue;
        point.spin = Math.min(1, point.spin + dt / spec.spin);
        if (point.spin < 1) continue;
        Object.assign(point, { locked: true, contested: false });
        mission.events.add("station:" + locked());
        pulseRing(point.x, point.y, point.radius + 60, "#62c8ff");
        playSound("score", point);
        if (locked() < game.points.length) announce(T.stationLocked(point.id));
      }
      if (locked() === game.points.length) {
        this.done = true;
        api.complete(spec.victory);
      }
    },
    chips() {
      return game.points.map((point) => ({
        text: T.stationChip(point.id) + (point.locked ? " ✓" : mine(point) ? " " + percent(point.spin) + "%" : ""),
        color: point.locked ? "#6ee59f" : point.owner >= 0 ? game.teams[point.owner].palette.color : "#d9e2e0"
      }));
    },
    markers: () => game.points.filter((point) => !point.locked).map((point) => ({ x: point.x, y: point.y, color: mine(point) ? "#62c8ff" : FOE.flag, label: "★" }))
  };
}

// ------------------------------------------------------------ раунды («Ярмарка»)
// Волны раунда N — с on: "round:N" и round: N. Сбиты все — передышка spec.rest секунд: салют, подарки-бонусы
// (spec.gifts), ёлку чинят. События «round:N», «round:last» и «rest:N». Затянулся — следующий начнётся сам.
export function roundsGoal(spec, mission, api) {
  const tree = api.createStructure(spec.depot.kind || "depot", spec.depot);
  mission.objectiveActor = tree;
  let round = 0;
  let left = spec.first;
  let since = 0;
  const waves = () => mission.waves.filter((wave) => wave.round === round);
  const alive = () => waves().flatMap((wave) => wave.actors || []).filter((actor) => actor.alive);
  const foes = () => alive().length;
  const gifts = () => {
    spec.gifts.forEach((gift, index) => {
      const type = ["repair", "damage", "repair", "speed"][(round + index) % 4];
      game.pickups.push({ x: gift.x, y: gift.y, type, active: true, timer: 0, radius: PICKUP_RADIUS, layer: 0, drop: true, expires: game.elapsed + spec.rest + 12 });
      pickupBurst(gift.x, gift.y, GOLD);
    });
  };
  return {
    update(dt) {
      if (this.done || !tree.alive) return;
      if (left > 0) {
        left -= dt;
        if (left > 0) return;
        round += 1;
        since = 0;
        mission.events.add("round:" + round);
        if (round === spec.rounds) mission.events.add("round:last");
        playSound("tick");
        floatText(tree.x, tree.y - 90, T.round(round, spec.rounds), PALE);
        return;
      }
      since += dt;
      const over = waves().every((wave) => wave.started) && foes() === 0;
      if (!over && (since < spec.limit || round >= spec.rounds)) return;
      if (round >= spec.rounds) {
        this.done = true;
        api.complete(spec.victory);
        return;
      }
      left = spec.rest;
      mission.events.add("rest:" + round);
      tree.health = Math.min(tree.maxHealth, tree.health + spec.mend);
      gifts();
    },
    chips() {
      return [
        { text: left > 0 ? T.restChip(round + 1, spec.rounds, Math.ceil(left)) : T.roundChip(round, spec.rounds, foes()), color: left > 0 ? "#6ee59f" : PALE },
        { text: spec.depot.label + " " + Math.ceil(tree.health) + "/" + Math.ceil(tree.maxHealth), color: OUR.color }
      ];
    },
    // Последние враги раунда — со стрелкой, чтобы их не искать
    markers: () => [
      ...(tree.alive ? [{ x: tree.x, y: tree.y, color: OUR.flag, label: "⌂" }] : []),
      ...(left <= 0 && foes() <= 3 ? alive().map((actor) => ({ x: actor.x, y: actor.y, color: FOE.flag, label: "•" })) : [])
    ]
  };
}

// ------------------------------------------------------------ огонь («Звёзды на холмах»)
// Огонь — «знамя» миссии (game.flags, рисует render.js по map.torch): берут у костра или у зажжённой звезды, несут к
// тёмной и ждут spec.time секунд, пока рядом нет врагов. Огонь в пути живёт spec.burn секунд. Подбили — лежит, где
// упал; доехал враг или прогорел — снова у костра (у последней зажжённой звезды).
export function torchGoal(spec, mission, api) {
  createPoints();
  for (const point of game.points) Object.assign(point, { radius: 110, owner: 1, capturingTeam: 1, progress: 1, light: 0 });
  const hearth = spec.hearth;
  const flame = { team: 0, home: { ...hearth }, x: hearth.x, y: hearth.y, state: "home", carrier: null, droppedBy: null, pickupLock: 0, returnTimer: 0, dropText: T.torchFell };
  game.flags = [flame];
  let burn = spec.burn;
  const dark = () => game.points.filter((point) => point.owner !== 0);
  // Где можно взять огонь: костёр и каждая зажжённая звезда
  const sources = () => [hearth, ...game.points.filter((point) => point.owner === 0)];
  const home = (text) => {
    if (flame.carrier) flame.carrier.carrying = null;
    api.returnFlag(flame, text);
    burn = spec.burn;
  };
  const light = (point) => {
    Object.assign(point, { owner: 0, capturingTeam: 0, progress: 1 });
    flame.carrier.carrying = null;
    Object.assign(flame, { state: "home", carrier: null, x: point.x, y: point.y + 60, home: { x: point.x, y: point.y + 60 } });
    burn = spec.burn;
    const lit = game.points.length - dark().length;
    mission.events.add("star:" + lit);
    mission.events.add("point:" + point.id);
    pulseRing(point.x, point.y, point.radius + 80, GOLD);
    pickupBurst(point.x, point.y, GOLD);
    playSound("score", point);
    if (dark().length) announce(T.starLit(dark().length));
  };
  return {
    update(dt) {
      if (this.done || mission.ending) return;
      if (flame.pickupLock > 0) flame.pickupLock = Math.max(0, flame.pickupLock - dt);
      if (flame.state !== "home") {
        burn -= dt;
        if (burn <= 0) home(T.torchOut);
      }
      const carrier = flame.state === "carried" ? flame.carrier : null;
      for (const point of dark()) {
        const here = carrier && far(carrier, point) < point.radius;
        point.foe = Boolean(here) && foesNear(point, 260);
        point.light = here && !point.foe ? point.light + dt / spec.time : 0;
        // Дуга вокруг звезды (render.js, drawPoints) — сколько осталось до огня
        Object.assign(point, point.light > 0 ? { capturingTeam: 0, progress: Math.min(1, point.light) } : { capturingTeam: 1, progress: 1 });
        if (point.light >= 1) light(point);
        if (flame.state !== "carried") break;
      }
      if (!dark().length) {
        this.done = true;
        api.complete(spec.victory);
      }
    },
    onActorUpdate(actor) {
      if (flame.state === "carried" || !actor.alive || actor.kind !== "tank") return;
      if (actor.team === 1) {
        if (flame.state === "dropped" && far(actor, flame) < actor.radius + 24) home(T.torchTrampled);
        return;
      }
      if (!actor.human || actor.carrying || (flame.droppedBy === actor && flame.pickupLock > 0)) return;
      const from = flame.state === "dropped" ? [flame] : [flame, ...sources()];
      if (!from.some((spot) => far(actor, spot) < actor.radius + 42)) return;
      const first = !mission.events.has("torch");
      if (flame.state === "home") burn = spec.burn;
      Object.assign(flame, { state: "carried", carrier: actor, droppedBy: null });
      actor.carrying = flame;
      mission.events.add("torch");
      playSound("flagTake", actor);
      if (!first) announce(T.torchTaken(Math.ceil(burn)), actor);
    },
    // Враг с приказом «points» сторожит тёмные звёзды; огонь в пути — главная цель (botGoal в campaign.js)
    rivalGoal(actor) {
      if (flame.state === "carried" || !actor.order || actor.order.type !== "points") return null;
      const near = nearestEnemy(actor);
      if (near && far(near, actor) < 460) return { target: near, engage: true };
      const point = dark().sort((left, right) => far(left, actor) - far(right, actor))[0];
      return point ? { target: point, hold: true, patrol: 110 } : null;
    },
    // Боты отряда держатся игрока, а не точек
    allyGoal(actor) {
      const near = nearestEnemy(actor);
      if (near && far(near, actor) < 520) return { target: near, engage: true };
      const lead = flame.state === "carried" ? flame.carrier : game.player;
      return lead && lead.alive ? { target: lead, escort: true } : null;
    },
    chips() {
      const lit = game.points.length - dark().length;
      const carrier = flame.state === "carried" ? flame.carrier : null;
      const near = carrier && dark().find((point) => far(carrier, point) < point.radius);
      const state = near ? (near.foe ? T.foeNear : T.torchLighting(percent(near.light)))
        : carrier ? T.torchCarried(Math.ceil(burn)) : flame.state === "dropped" ? T.torchDropped(Math.ceil(burn)) : T.torchHome;
      return [{ text: T.starsChip(lit, game.points.length), color: GOLD }, { text: state, color: "#ff9f43" }];
    },
    markers() {
      return flame.state === "carried"
        ? dark().map((point) => ({ x: point.x, y: point.y, color: GOLD, label: "★" }))
        : [{ x: flame.x, y: flame.y, color: "#ff9f43", label: "🔥" }];
    }
  };
}

// ------------------------------------------------------------ сопровождение: порядок движения грузовика
// Каждый порядок получает базовое задание («escort») и дополняет его: order(near, danger) — почему грузовик стоит
// (или false — едет) и его ход truck.pace; update, chips, markers, zones — если есть. Зовёт updateTruck в campaign.js.
export const TRUCK_FRAMES = {
  // Перебежки: spec.stops — номера точек маршрута с укрытиями; spec.pace — во сколько раз быстрее бежит
  dash(truck, spec, mission) {
    const stops = spec.stops;
    let next = 0;          // к какому укрытию перебежка
    let dashing = false;
    const zone = () => ({ ...spec.route[stops[next]], r: 130 });
    const shelterScale = truck.damageScale * 0.4;
    const openScale = truck.damageScale;
    return {
      order() {
        if (dashing && truck.routeIndex > stops[next]) {
          dashing = false;
          next += 1;
          mission.events.add("shelter:" + next);
          playSound("pointCaptured", truck);
        }
        if (!dashing && next < stops.length) {
          const spot = zone();
          const scout = humans().find((actor) => inside(actor, spot));
          truck.scoutFoe = Boolean(scout) && foesNear(spot, 330);
          if (scout && !truck.scoutFoe) {
            dashing = true;
            playSound("score", truck);
            announce(T.dashGo(spec.truck.label));
          }
        }
        truck.pace = dashing ? spec.pace : 1;
        truck.damageScale = dashing ? openScale : shelterScale;
        return dashing ? false : "signal";
      },
      wait: () => (truck.scoutFoe ? T.dashFoe : T.dashWait),
      zones: () => (next < stops.length ? [{ ...zone(), color: dashing ? "#6ee59f" : GOLD, label: dashing ? T.dashRun : T.dashSpot }] : []),
      markers: () => (next < stops.length ? [{ ...zone(), color: GOLD, label: "▶" }] : [])
    };
  },

  // Лёд: на берегу — как обычно, на льду стоять нельзя
  ice(truck, spec, mission, api) {
    const scale = truck.damageScale;
    return {
      order(near, danger) {
        const onIce = api.surfaceAt(truck.x, truck.y) === "ice";
        const slow = !near || danger;
        truck.creeping = onIce && slow;
        truck.pace = truck.creeping ? 0.6 : 1;
        truck.damageScale = truck.creeping ? scale * 0.55 : scale; // встать он не может — зато попасть по нему труднее
        if (truck.creeping && !mission.events.has("creep")) mission.events.add("creep");
        return onIce ? false : !near ? "escort" : danger ? "danger" : false;
      },
      moving: () => (truck.creeping ? T.iceCreep : null)
    };
  },

  // Ворота: едет сам; у точки маршрута console.stop ждёт, пока не нажат рычаг (событие console.event)
  gates(truck, spec, mission) {
    const consoles = spec.consoles.map((spot) => ({ r: 85, ...spot, progress: 0, done: false }));
    const next = () => consoles.find((spot) => !spot.done);
    const scale = truck.damageScale;
    return {
      order(near, danger) {
        const spot = next();
        const wait = spot && truck.routeIndex > spot.stop ? "gate" : danger ? "danger" : false;
        truck.damageScale = wait ? scale * 0.55 : scale; // стоит с закрытыми створками, пока отряд у рычага
        return wait;
      },
      update(dt) {
        const spot = next();
        if (!spot || !workSpot(spot, dt, { time: 2.5, guard: 280 })) return;
        spot.done = true;
        mission.events.add(spot.event);
        pulseRing(spot.x, spot.y, spot.r + 40, GOLD);
        playSound("pointCaptured", spot);
      },
      wait: (code) => (code === "gate" ? T.gateWait : null),
      zones() {
        const spot = next();
        return spot ? [{ x: spot.x, y: spot.y, r: spot.r, color: spot.foe ? FOE.flag : GOLD, label: spotLabel(spot) }] : [];
      },
      markers() {
        const spot = next();
        return spot ? [{ x: spot.x, y: spot.y, color: GOLD, label: "▶" }] : [];
      }
    };
  },

  // Мешки: каждые spec.sacks.every прочности — мешок на снегу; подобрал за spec.sacks.life секунд — сани чинятся
  sacks(truck, spec, mission) {
    const { every, life, heal } = spec.sacks;
    let sacks = [];
    let mark = truck.health; // прочность, от которой считаем следующий мешок
    let saved = 0;
    return {
      order: (near, danger) => (danger ? "danger" : false),
      update() {
        if (truck.health > mark) mark = truck.health;
        while (truck.alive && mark - truck.health >= every) {
          mark -= every;
          const angle = Math.atan2(truck.aimY, truck.aimX) + Math.PI + (Math.random() - 0.5) * 1.6;
          sacks.push({ x: truck.x + Math.cos(angle) * 90, y: truck.y + Math.sin(angle) * 90, until: mission.time + life });
          playSound("treeFall", truck);
          if (!mission.events.has("sack")) mission.events.add("sack");
          else floatText(truck.x, truck.y - 50, T.sackFell, GOLD);
        }
        for (const sack of sacks) {
          const finder = squad().find((actor) => far(actor, sack) < 70);
          if (!finder) continue;
          sack.taken = true;
          saved += 1;
          truck.health = Math.min(truck.maxHealth, truck.health + heal);
          mark = Math.max(mark, truck.health);
          pickupBurst(sack.x, sack.y, GOLD);
          playSound("pickup", sack);
          floatText(sack.x, sack.y - 30, T.sackBack(heal), "#6ee59f");
        }
        sacks = sacks.filter((sack) => !sack.taken && mission.time < sack.until);
      },
      items: () => sacks.map((sack) => ["giftSack", Math.round(sack.x), Math.round(sack.y)]),
      chips: () => (sacks.length ? [{ text: T.sackChip(sacks.length), color: GOLD }] : saved ? [{ text: T.sackSaved(saved), color: "#6ee59f" }] : []),
      markers: () => sacks.map((sack) => ({ x: sack.x, y: sack.y, color: GOLD, label: "★" }))
    };
  }
};
