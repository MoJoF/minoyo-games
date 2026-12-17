// --- ДЕПО НА ПЕРЕВАЛЕ (новый финал «Рождества», сцена 3) ---
// Вид сверху, внутри депо «Кронверка», тревога (сирена и красный свет — def.alarm; в диалогах сирена молчит).
// «Бубенчик» стоит на поворотном круге посреди депо, под бронёй. С круга четыре выезда: на север и на запад — пути
// в горы, на юг — в мастерскую, на восток — главный путь. Главный путь обходит круг кольцом через четыре стрелки:
// на каждой — «прямо» (дальше по кольцу) или «в сторону» (в ворота, в горы). В конце кольца — тупик с упором.
// Надо повернуть круг на восток и поставить все стрелки «прямо» — тогда «Бубенчик» уйдёт в тупик.
// Рычаги — площадки у круга и у каждой стрелки: въехал игрок — круг повернулся на 90° / стрелка перекинулась (считает
// хост; следующий раз — когда съехал и въехал снова, не чаще раза в 0.5 с). Видно у всех одинаково: game.puzzle =
// [поворот круга 0…3, стрелка 1…4: 0 — прямо, 1 — в сторону]. Маршрут «Бубенчика» при нынешних рычагах подсвечен на полу.
// Пока решаем, из боковых ворот — три нападения. Помогает «Колокольный звон» (общий модуль MODULES.groupBell, как
// «Оглушение» в финале «Завода»): Тихон на колокольне депо бьёт в колокол, когда модуль нажали все живые игроки (или
// через spec.bell.wait с после первого нажатия) — враги оглушены, сирена глохнет до конца сцены, от колокольни
// золотая волна; потом звон снова заряжается. Зарядился в первый раз — игра на паузе, пока говорит Тихон.
// Решено и нападения отбиты — «Бубенчик» срывается с круга, несётся по маршруту и врезается в упор тупика: время
// замедляется, затем белый экран (fadeOut сцены) — цель выполнена.
import { game } from "./state.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { bellWave, explosion, shakeScreen, sparks } from "./effects.js";
import { TEXT } from "./texts.js";

// Направления выездов круга по повороту: 0 — север, 1 — восток, 2 — юг, 3 — запад
export const TURN_DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

// Маршрут от круга при нынешних рычагах: { points — ломаная, end: "mountain" | "shop" | "deadend", switches — какие
// стрелки проехал }. layout — map.depot
export function depotRoute(layout, puzzle) {
  const turn = puzzle[0];
  const { center, radius } = layout.turntable;
  const [dx, dy] = TURN_DIRS[turn];
  const points = [{ x: center.x, y: center.y }, { x: center.x + dx * radius, y: center.y + dy * radius }];
  const exit = layout.exits[turn];
  if (exit.end) {
    points.push(...exit.path);
    return { points, end: exit.end, switches: [] };
  }
  // Главный путь: по кольцу через стрелки
  const passed = [];
  for (let index = 0; index < layout.switches.length; index += 1) {
    const sw = layout.switches[index];
    points.push(...sw.before, { x: sw.x, y: sw.y });
    passed.push(index);
    if (puzzle[index + 1] === 1) {
      points.push(...sw.side);
      return { points, end: "mountain", switches: passed };
    }
  }
  points.push(...layout.deadEnd.path);
  return { points, end: "deadend", switches: passed };
}

export function bellDepot(spec, mission, api) {
  const layout = game.map.depot;
  game.puzzle = [...spec.start];
  const pads = [layout.turntable.pad, ...layout.switches.map((sw) => sw.pad)];
  const bellSpec = spec.bell;
  const state = {
    inside: pads.map(() => false), ready: pads.map(() => 0), wave: 0, waveAt: spec.waves[0].at, attackers: [],
    solvedSaid: false, done: false, hintSaid: false,
    // Звон: null — ещё не дали; { pressed, firstAt, readyAt, ready, lockUntil }
    bell: null, bellRung: false, firstCharge: true,
    // Удар в тупик: null — ещё стоит; { at, s, speed, route, impactAt }
    crash: null
  };
  // «Бубенчик» на круге: под бронёй, крутится вместе с кругом
  const loco = api.spawnEnemy({ type: "depotLoco", x: layout.turntable.center.x, y: layout.turntable.center.y });
  // В начале камера показывает «Бубенчика» на круге посреди экрана (отряд входит снизу — круг за кадром), потом
  // возвращается к игроку
  const LOOK_TIME = 4;
  game.cameraFocus = { x: loco.x, y: loco.y + 60, r: 260, solo: true };
  let angle = Math.atan2(TURN_DIRS[game.puzzle[0]][1], TURN_DIRS[game.puzzle[0]][0]);
  const humans = () => game.actors.filter((actor) => actor.human && actor.alive);
  const solved = () => depotRoute(layout, game.puzzle).end === "deadend";
  const attackersLeft = () => state.attackers.filter((actor) => actor.alive).length;

  const spawnWave = () => {
    const wave = spec.waves[state.wave];
    state.wave += 1;
    for (const enemy of wave.enemies) state.attackers.push(api.spawnEnemy(enemy));
    api.say({ ...wave.line, urgent: true });
    playSound("gateOpen", wave.enemies[0]);
    shakeScreen(5, wave.enemies[0]);
  };

  // --- «Колокольный звон» ---
  const chargeBell = () => {
    state.bell = { pressed: new Set(), firstAt: null, readyAt: mission.time + bellSpec.charge, ready: false, lockUntil: null };
    for (const actor of game.actors) if (actor.human) actor.moduleCooldown = bellSpec.charge;
  };
  const giveBell = () => {
    for (const actor of game.actors) {
      if (!actor.human) continue;
      actor.savedModule = actor.moduleId;
      actor.moduleId = "groupBell";
    }
    api.say({ ...bellSpec.giveLine, urgent: true });
    chargeBell();
  };
  const takeBell = () => {
    state.bell = null;
    for (const actor of game.actors) {
      if (!actor.human || actor.moduleId !== "groupBell") continue;
      actor.moduleId = actor.savedModule ?? actor.moduleId;
      actor.moduleCooldown = 0;
    }
  };
  const updateBell = () => {
    const bell = state.bell;
    if (!bell.ready && mission.time >= bell.readyAt) {
      bell.ready = true;
      for (const actor of game.actors) if (actor.human) actor.moduleCooldown = 0;
      playSound("pointCaptured");
      // В первый раз — пауза мира (match.js), пока Тихон говорит; управление стоит и у гостей
      if (state.firstCharge) {
        state.firstCharge = false;
        game.worldHold = bellSpec.lock;
        bell.lockUntil = mission.time + 0.01; // снимается в первом же кадре после паузы
        game.controlsLocked = true;
        api.say({ ...bellSpec.readyLine, urgent: true });
      }
    }
    if (bell.lockUntil !== null && mission.time >= bell.lockUntil) {
      bell.lockUntil = null;
      game.controlsLocked = false;
    }
    if (!bell.ready || bell.lockUntil !== null) return;
    const alive = humans();
    const all = alive.length > 0 && alive.every((actor) => bell.pressed.has(actor.id));
    const timedOut = bell.firstAt !== null && mission.time - bell.firstAt >= bellSpec.wait;
    if (all || timedOut) ringBell();
  };
  const ringBell = () => {
    for (const actor of game.actors) {
      if (actor.team !== 1 || !actor.alive || actor === loco) continue;
      actor.stunTimer = bellSpec.stun;
      actor.stunned = true;
    }
    // Сирена глохнет и красный свет гаснет — до конца сцены
    game.alarm = false;
    const belfry = layout.belfry;
    bellWave(belfry.x, belfry.y);
    playSound("bellToll");
    shakeScreen(10, game.player || belfry);
    if (!state.bellRung) api.say({ ...bellSpec.rungLine, urgent: true });
    state.bellRung = true;
    chargeBell();
  };

  // --- Удар в тупик ---
  const pointAt = (points, distance) => {
    let left = distance;
    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1];
      const b = points[index];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (left <= length || index === points.length - 1) {
        const t = length ? Math.min(1, left / length) : 1;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
      }
      left -= length;
    }
    return { ...points[0], angle: 0 };
  };
  const startCrash = () => {
    const route = depotRoute(layout, game.puzzle);
    let total = 0;
    for (let index = 1; index < route.points.length; index += 1) {
      total += Math.hypot(route.points[index].x - route.points[index - 1].x, route.points[index].y - route.points[index - 1].y);
    }
    // Нос упирается в брус: центр саней не доезжает до конца на свой радиус
    state.crash = { at: mission.time + spec.crash.delay, s: 0, speed: 0, points: route.points, stopAt: total - loco.radius - 14, impactAt: null };
    takeBell();
    game.controlsLocked = true;
    for (const actor of game.actors) if (actor.team === 0 && actor.isBot) actor.stunTimer = 30;
    api.say({ ...spec.crash.line, urgent: true });
    playSound("railCharge", loco);
  };
  const updateCrash = (dt) => {
    const crash = state.crash;
    game.cameraFocus = { x: loco.x, y: loco.y, r: 240, solo: true };
    if (crash.impactAt !== null) {
      if (mission.time - crash.impactAt >= spec.crash.hold) {
        state.done = true;
        api.finish(spec.victory);
      }
      return;
    }
    if (mission.time < crash.at) {
      shakeScreen(2, loco);
      return;
    }
    crash.speed = Math.min(spec.crash.max, crash.speed + spec.crash.accel * dt);
    crash.s = Math.min(crash.stopAt, crash.s + crash.speed * dt);
    const at = pointAt(crash.points, crash.s);
    Object.assign(loco, { x: at.x, y: at.y, trainAngle: at.angle, aimX: Math.cos(at.angle), aimY: Math.sin(at.angle) });
    if (crash.s >= crash.stopAt) {
      crash.impactAt = mission.time;
      game.timeScale = spec.crash.slowMo;
      explosion(at.x + Math.cos(at.angle) * loco.radius, at.y + Math.sin(at.angle) * loco.radius, "#ff9d38", 2.2);
      sparks(at.x + Math.cos(at.angle) * loco.radius, at.y + Math.sin(at.angle) * loco.radius, "#ffd15f", 30, 320);
      shakeScreen(18, loco);
      playSound("explosion", loco);
      playSound("pressSlam", loco);
    }
  };

  return {
    update(dt) {
      if (state.done) return;
      if (game.cameraFocus && !state.crash && mission.time >= LOOK_TIME) game.cameraFocus = null;
      if (state.crash) {
        updateCrash(dt);
        return;
      }
      // Круг доворачивается плавно (картинка — в render-depot по game.puzzle, здесь — сани на нём)
      const target = Math.atan2(TURN_DIRS[game.puzzle[0]][1], TURN_DIRS[game.puzzle[0]][0]);
      let delta = target - angle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      angle += Math.sign(delta) * Math.min(Math.abs(delta), dt * 2.4);
      Object.assign(loco, { trainAngle: angle, aimX: Math.cos(angle), aimY: Math.sin(angle), swarmed: true });
      // Оглушение кончилось — звёздочки над врагом гаснут
      for (const actor of state.attackers) if (actor.stunned && !(actor.stunTimer > 0)) actor.stunned = false;
      // Рычаги
      pads.forEach((pad, index) => {
        const inside = humans().some((actor) => Math.hypot(actor.x - pad.x, actor.y - pad.y) < pad.r);
        if (inside && !state.inside[index] && mission.time >= state.ready[index]) {
          game.puzzle[index] = index === 0 ? (game.puzzle[0] + 1) % 4 : 1 - game.puzzle[index];
          state.ready[index] = mission.time + 0.5;
          playSound(index === 0 ? "mechGrind" : "anchorDown", pad);
          if (solved() && !state.solvedSaid) {
            state.solvedSaid = true;
            api.say({ ...spec.solvedLine, urgent: true });
            playSound("pointCaptured", pad);
          }
        }
        state.inside[index] = inside;
      });
      if (!solved()) state.solvedSaid = false;
      // Нападения: первое по времени, следующие — через паузу после того, как отбили прошлое
      if (state.wave < spec.waves.length && mission.time >= state.waveAt) {
        spawnWave();
        state.waveAt = Infinity;
      }
      if (state.wave < spec.waves.length && state.waveAt === Infinity && attackersLeft() === 0) {
        state.waveAt = mission.time + spec.waves[state.wave].delay;
      }
      if (!state.hintSaid && mission.time > spec.hintAt) {
        state.hintSaid = true;
        api.say({ ...spec.hintLine, urgent: true });
      }
      if (bellSpec) {
        if (!state.bell && !state.bellRung && mission.time >= bellSpec.giveAt) giveBell();
        if (state.bell) updateBell();
      }
      // Стрелки собраны и все три нападения отбиты — «Бубенчик» уходит в тупик
      if (solved() && state.wave >= spec.waves.length && attackersLeft() === 0) {
        if (spec.crash) startCrash();
        else {
          state.done = true;
          api.finish(spec.victory);
        }
      }
    },
    // «Колокольный звон»: нажатие модуля засчитываем здесь, сам модуль у танка не срабатывает
    filterControls(actors) {
      if (!state.bell) return;
      for (const actor of actors) {
        if (!actor.human || !actor.controls.module || actor.moduleId !== "groupBell") continue;
        actor.controls.module = false;
        const bell = state.bell;
        if (!bell.ready || bell.lockUntil !== null || bell.pressed.has(actor.id)) continue;
        bell.pressed.add(actor.id);
        if (bell.firstAt === null) bell.firstAt = mission.time;
        playSound("teslaFizzle", actor);
        const total = humans().length;
        if (bell.pressed.size < total) announce(TEXT["xmas-6"]["depot.bell.wait"](bell.pressed.size, total));
      }
    },
    chips() {
      if (state.crash) return [{ text: TEXT["xmas-6"]["depot.launchChip"], color: "#7dffb0" }];
      const route = depotRoute(layout, game.puzzle);
      const chips = [{ text: TEXT["xmas-6"]["depot.route." + route.end], color: route.end === "deadend" ? "#7dffb0" : "#ff5a4f" }];
      if (attackersLeft()) chips.push({ text: TEXT["xmas-6"]["depot.attack"](attackersLeft()), color: "#ff9f43" });
      else if (route.end === "deadend" && state.wave < spec.waves.length) chips.push({ text: TEXT["xmas-6"]["depot.wait"], color: "#cfe6ff" });
      const bell = state.bell;
      if (bell && !bell.ready) chips.push({ text: TEXT["xmas-6"]["depot.bell.charging"](Math.ceil(bell.readyAt - mission.time)), color: "#ffd15f" });
      else if (bell) {
        const pressed = bell.pressed.size;
        chips.push({ text: pressed ? TEXT["xmas-6"]["depot.bell.pressed"](pressed, humans().length) : TEXT["xmas-6"]["depot.bell.hint"], color: "#ffd15f" });
      }
      return chips;
    },
    markers() {
      if (state.crash) return [];
      // «Бубенчик» — красный «!» (за кадром — стрелка к нему); все рычаги: круг — «↻», стрелки — «⇄»
      // (какой куда ведёт — видно по подсветке маршрута на полу)
      return [
        { x: loco.x, y: loco.y - 90, color: "#ff5a4f", label: "!" },
        { x: layout.turntable.pad.x, y: layout.turntable.pad.y, color: "#ffd15f", label: "↻", goal: true },
        ...layout.switches.map((sw) => ({ x: sw.pad.x, y: sw.pad.y, color: "#ffd15f", label: "⇄", goal: true }))
      ];
    }
  };
}
