// --- КОТЁЛ (новый финал «Рождества», сцены 4 и 5) ---
// Сцена 4 — вид сверху, тупик депо, крыша проломлена — падает снег. «Бубенчик» врезался в упор: броню сорвало, видно
// раскалённый котёл — это последняя цель (большая полоска здоровья вверху экрана, render.js drawBoilerBar).
// - spec.teleport: котёл держится на teleport.at от полной брони; дошли — управление блокируется, камера трясётся,
//   колокольчик звенит сам, с неба бьёт луч телепортации по котлу и всем танкам отряда — сцена кончается
//   затемнением, следующая — ночной лес (сцена 5, map.forest): тот же котёл у корней Старшей ёлки, его здоровье —
//   spec.startHealth от полного. Огоньков, что гаснут в конце, — spec.lights (в тупике — гирлянды депо).
// - Свечи (spec.candles, лес): вокруг ёлки map.forest.candles; постоял рядом candles.light с — зажглась; урон по котлу
//   ×(base + per × горящих). game.puzzle: [0] — сколько огней ещё горит (угасание), дальше — по свече: 0 — не горит,
//   0…1 — зажигается, 1 — горит (у гостей — из холодного снимка).
// - Снеговики из сугробов (whistle.emerge): по гудку сугроб шевелится (метка в game.lasers с steam: "drift"),
//   через emerge с вылезает снеговик. whistle.faster — чем слабее котёл, тем чаще гудок. spec.guard — пока жив хоть
//   один снеговик или шевелится сугроб, котёл под ледяным щитом (boiler.domed: урон не проходит; гостю — в снимке босса).
// - Котёл травит пар: у игроков на полу метки (как лазеры «Горна»), через spec.steam.warn с — удар пара (урон всем
//   нашим танкам в круге). Метки — в game.lasers с steam: true (у гостей — из холодного снимка).
// - Гудок: «Бубенчик» гудит, из ворот депо выкатываются снеговики-турели (spec.whistle).
// - Котёл не взрывается сразу: его броня не опускается ниже spec.fade.at от полной (minHealth). Дошли — снеговики
//   замирают, пар стихает, колокольчик звенит всё тише, гирлянды по всему депо гаснут по одной (game.puzzle[0] —
//   сколько ещё горит, у гостей так же), реплики Тихона и Гайки. Потом последний выстрел: котёл гаснет, музыка
//   обрывается, белый экран — миссия выполнена (аутро — катсцена def.outro).
// - Метель (spec.blizzard, лес): через first с и потом каждые every с — на time с: снег летит косо, видно только у фар
//   и горящих свечей (game.blizzard { power 0…1, wx, wy — куда дует }, у гостей — из холодного снимка), ветер
//   сносит танки отряда (blowWind, гость предсказывает так же), каждые blowOut с задувает одну горящую свечу.
// - Конец в лесу: свечи гаснут по одной (вместо гирлянд депо); последний выстрел — ёлка вспыхивает от краёв до
//   звезды (spec.flare с; доля — последний элемент game.puzzle), потом белый экран.
// Доп. задание «Снеговики молчат» (тип event): после гудка spec.whistle.silence с ни один снеговик не выстрелил —
// в mission.events появляется spec.silenceEvent.
import { game } from "./state.js";
import { moveBody } from "./world.js";
import { playSound } from "./sound.js";
import { damageActor } from "./combat.js";
import { explosion, shakeScreen, sparks, teleportBeam } from "./effects.js";
import { TEXT } from "./texts.js";

// Ветер метели сносит танк отряда (хост — всех, гость — свой танк в предсказании)
export function blowWind(actor, dt) {
  const storm = game.blizzard;
  if (!storm || !storm.power || game.controlsLocked) return;
  if (!actor.alive || actor.team !== 0 || actor.kind !== "tank") return;
  moveBody(actor, storm.wx, storm.wy, (storm.speed || 55) * storm.power * dt);
}

export function bellBoiler(spec, mission, api) {
  const layout = game.map.boiler;
  const steam = spec.steam;
  const whistle = spec.whistle;
  const fade = spec.fade;
  const teleport = spec.teleport || null;
  const garlands = spec.lights ?? layout.garlands.length;
  const candleSpots = spec.candles ? game.map.forest.candles : [];
  const blizzard = spec.blizzard || null;
  // В лесу последний элемент game.puzzle — насколько вспыхнула Старшая ёлка (0…1)
  const flareIndex = spec.flare ? candleSpots.length + 1 : -1;
  game.puzzle = [garlands, ...candleSpots.map(() => 0), ...(spec.flare ? [0] : [])];
  game.blizzard = null;
  game.lasers = [];
  const boiler = api.spawnEnemy({ type: "boiler", x: spec.boiler.x, y: spec.boiler.y });
  Object.assign(boiler, { trainAngle: spec.angle || 0, aimX: 1, aimY: 0 });
  if (spec.startHealth) boiler.health = Math.max(1, Math.round(boiler.maxHealth * spec.startHealth));
  // В начале сцены камера показывает look (лес: Старшая ёлка и котёл у корней), потом возвращается к игроку
  if (spec.look) game.cameraFocus = { x: spec.look.x, y: spec.look.y, r: spec.look.r, solo: true };
  boiler.minHealth = Math.max(1, Math.round(boiler.maxHealth * (teleport ? teleport.at : fade.at)));
  const state = {
    stage: "fight", at: 0, steamAt: steam.first, whistleAt: whistle.first, whistles: 0, snowmen: [],
    jingleAt: 0, lineIndex: 0, ended: false, beamed: false, candleSaid: false, candleFirstSaid: false, candleAllSaid: false,
    // Окно «молчания» после гудка: { at — game.elapsed гудка, snowmen — кто выкатился }
    silence: null,
    // Метель: когда начнётся, текущая { at, angle, blowAt }; свечи, которые гаснут в конце (по одной)
    stormAt: blizzard ? blizzard.first : Infinity, storm: null, blowSaid: false, fadeCandles: null, guardSaid: false
  };
  // Снеговики, что прикрывают котёл (spec.guard): живые и те, что вот-вот вылезут
  const guards = () => state.snowmen.filter((actor) => actor.alive).length + game.lasers.filter((vent) => vent.steam === "drift").length;
  const updateGuard = () => {
    if (!spec.guard) return;
    const guarded = state.stage === "fight" && guards() > 0;
    if (guarded && !state.guardSaid) {
      state.guardSaid = true;
      api.say({ ...spec.guard.line, urgent: true });
    }
    boiler.domed = guarded;
  };
  const go = (stage) => {
    state.stage = stage;
    state.at = mission.time;
  };
  const since = () => mission.time - state.at;
  const humans = () => game.actors.filter((actor) => actor.human && actor.alive);

  const dropSteam = () => {
    const targets = humans();
    if (!targets.length) return;
    const target = targets[Math.floor(Math.random() * targets.length)];
    const angle = Math.random() * Math.PI * 2;
    const offset = Math.random() * 60;
    game.lasers.push({ x: target.x + Math.cos(angle) * offset, y: target.y + Math.sin(angle) * offset, r: steam.r, warn: steam.warn, life: steam.life, steam: true });
  };
  const updateSteam = (dt) => {
    for (const vent of game.lasers) {
      if (vent.steam === "drift") continue;
      if (vent.warn > 0) {
        vent.warn -= dt;
        if (vent.warn > 0) continue;
        vent.warn = 0;
        playSound("steamHiss", vent);
        shakeScreen(3, vent);
        for (const actor of game.actors) {
          if (actor.alive && actor.team === 0 && actor.kind === "tank" && Math.hypot(actor.x - vent.x, actor.y - vent.y) < vent.r + actor.radius) {
            damageActor(actor, steam.damage, null, null, 0, false);
          }
        }
      } else vent.life -= dt;
    }
    game.lasers = game.lasers.filter((vent) => vent.steam === "drift" || vent.warn > 0 || vent.life > 0);
  };
  const spawnSnowman = (spot) => {
    const snowman = api.spawnEnemy({ type: "snowman", x: spot.x, y: spot.y });
    state.snowmen.push(snowman);
    sparks(spot.x, spot.y, "#ffffff", 14, 220);
    if (state.silence) state.silence.snowmen.push(snowman);
    return snowman;
  };
  // Сугроб шевелится warn с — потом из него вылезает снеговик
  const updateDrifts = (dt) => {
    for (const stir of game.lasers) {
      if (stir.steam !== "drift") continue;
      stir.warn -= dt;
      if (stir.warn > 0) continue;
      spawnSnowman(stir);
      playSound("snowBurst", stir);
      shakeScreen(3, stir);
      sparks(stir.x, stir.y, "#e6f0ff", 24, 300);
    }
    game.lasers = game.lasers.filter((vent) => vent.steam !== "drift" || vent.warn > 0);
  };
  const blowWhistle = () => {
    const count = whistle.count[Math.min(state.whistles, whistle.count.length - 1)];
    const line = whistle.lines[Math.min(state.whistles, whistle.lines.length - 1)];
    state.whistles += 1;
    playSound("locoWhistle", boiler);
    shakeScreen(4, boiler);
    api.say({ ...line, urgent: true });
    state.snowmen = state.snowmen.filter((actor) => actor.alive);
    const stirs = game.lasers.filter((vent) => vent.steam === "drift");
    const taken = [...state.snowmen, ...stirs];
    const free = whistle.spots.filter((spot) => !taken.some((other) => Math.hypot(other.x - spot.x, other.y - spot.y) < 60));
    const spots = [];
    for (let index = 0; index < count && state.snowmen.length + stirs.length + spots.length < whistle.max && free.length; index += 1) {
      spots.push(free.splice(Math.floor(Math.random() * free.length), 1)[0]);
    }
    if (spots.length && spec.silenceEvent && !mission.events.has(spec.silenceEvent)) state.silence = { at: game.elapsed, snowmen: [] };
    for (const spot of spots) {
      if (whistle.emerge) game.lasers.push({ x: spot.x, y: spot.y, r: 70, warn: whistle.emerge, life: 0, steam: "drift" });
      else spawnSnowman(spot);
    }
  };
  // «Снеговики молчат»: выстрелил хоть один из выкатившихся — окно сорвано; продержались — событие
  const updateSilence = () => {
    const silence = state.silence;
    if (!silence) return;
    if (silence.snowmen.some((actor) => (actor.lastShotAt ?? -Infinity) >= silence.at)) {
      state.silence = null;
      return;
    }
    if (game.elapsed - silence.at >= whistle.silence) {
      state.silence = null;
      mission.events.add(spec.silenceEvent);
    }
  };
  // Колокольчик на санях: в бою — громко и часто, когда котёл угасает — всё тише и реже
  const jingle = () => {
    if (mission.time < state.jingleAt) return;
    if (state.stage === "fight") {
      state.jingleAt = mission.time + 2.6;
      playSound("bellJingle", boiler);
      return;
    }
    const t = since() / fade.time;
    state.jingleAt = mission.time + 1.6 + t * 2.4;
    playSound(t < 0.4 ? "bellJingleSoft" : "bellJingleFaint", boiler);
  };

  // Свечи: кто из отряда рядом — зажигает; горящие ослабляют броню котла
  const litCandles = () => game.puzzle.slice(1).filter((value) => value >= 1).length;
  const updateCandles = (dt) => {
    if (!candleSpots.length) return;
    const tanks = game.actors.filter((actor) => actor.alive && actor.team === 0 && actor.kind === "tank");
    candleSpots.forEach((spot, index) => {
      const value = game.puzzle[index + 1];
      if (value >= 1) return;
      const near = tanks.some((actor) => Math.hypot(actor.x - spot.x, actor.y - spot.y) < spec.candles.reach + actor.radius);
      const next = near ? value + dt / spec.candles.light : Math.max(0, value - dt / spec.candles.light / 2);
      if (next < 1) {
        game.puzzle[index + 1] = Math.round(next * 100) / 100;
        return;
      }
      game.puzzle[index + 1] = 1;
      playSound("candleLight", spot);
      sparks(spot.x, spot.y - 20, "#ffd15f", 16, 200);
      if (!state.candleFirstSaid) {
        state.candleFirstSaid = true;
        api.say({ ...spec.candles.firstLine, urgent: true });
      }
    });
    const lit = litCandles();
    boiler.damageScale = spec.candles.base + spec.candles.per * lit;
    if (lit === candleSpots.length && !state.candleAllSaid) {
      state.candleAllSaid = true;
      api.say({ ...spec.candles.allLine, urgent: true });
    }
    if (!state.candleSaid && mission.time >= spec.candles.hintLine.at) {
      state.candleSaid = true;
      api.say(spec.candles.hintLine);
    }
  };

  // Свеча гаснет: дымок и пшик
  const snuff = (index) => {
    const spot = candleSpots[index];
    game.puzzle[index + 1] = 0;
    sparks(spot.x, spot.y - 30, "#9aa6b8", 10, 120);
    playSound("candleOut", spot);
  };
  // Метель: нарастает ramp с, дует time с, стихает; ветер сносит отряд и задувает свечи
  const stopStorm = () => {
    state.storm = null;
    game.blizzard = null;
  };
  const updateBlizzard = (dt) => {
    if (!blizzard) return;
    if (!state.storm) {
      if (mission.time < state.stormAt) return;
      // Ветер — в основном поперёк поляны, то слева, то справа
      const side = Math.random() < 0.5 ? 0 : Math.PI;
      state.storm = { at: mission.time, angle: side + (Math.random() - 0.5) * 0.8, blowAt: mission.time + blizzard.blowOut };
      api.say({ ...blizzard.startLine, urgent: true });
      playSound("windHowl", boiler);
    }
    const storm = state.storm;
    const t = mission.time - storm.at;
    if (t >= blizzard.time) {
      stopStorm();
      state.stormAt = mission.time + blizzard.every;
      api.say(blizzard.endLine);
      return;
    }
    const power = Math.max(0, Math.min(1, t / blizzard.ramp, (blizzard.time - t) / blizzard.ramp));
    const angle = storm.angle + Math.sin(t * 0.5) * 0.35;
    game.blizzard = { power: Math.round(power * 100) / 100, wx: Math.cos(angle), wy: Math.sin(angle), speed: blizzard.wind };
    for (const actor of game.actors) blowWind(actor, dt);
    if (power > 0.5 && mission.time >= storm.blowAt) {
      storm.blowAt = mission.time + blizzard.blowOut;
      const lit = candleSpots.map((spot, index) => index).filter((index) => game.puzzle[index + 1] >= 1);
      if (lit.length) {
        snuff(lit[Math.floor(Math.random() * lit.length)]);
        if (!state.blowSaid) {
          state.blowSaid = true;
          api.say({ ...blizzard.blowLine, urgent: true });
        }
      }
    }
  };

  // Все наши замирают (снеговики — тоже), пар уходит
  const freezeFoes = () => {
    stopStorm();
    game.lasers = game.lasers.filter((vent) => vent.warn <= 0 && vent.steam !== "drift");
    for (const actor of game.actors) {
      if (actor.team === 1 && actor.alive && actor !== boiler) {
        actor.stunTimer = Infinity;
        actor.stunned = true;
      }
    }
  };

  // Телепорт: колокольчик звенит сам всё чаще, камера трясётся сильнее; на charge — луч по котлу и отряду,
  // через beam — сцена кончается (затемнение — scene.fadeOut)
  const updateTeleport = () => {
    const t = since();
    game.controlsLocked = true;
    if (state.ended) return; // сцена уже уходит в затемнение — тряска стихла
    game.ambientShake = Math.min(7, 1.5 + t * 4);
    if (mission.time >= state.jingleAt) {
      state.jingleAt = mission.time + Math.max(0.18, 0.5 - t * 0.2);
      playSound("bellJingle", boiler);
    }
    if (!state.beamed && t >= teleport.charge) {
      state.beamed = true;
      for (const actor of [boiler, ...game.actors.filter((other) => other.alive && other.team === 0 && other.kind === "tank")]) teleportBeam(actor.x, actor.y);
      playSound("teleport", boiler);
      playSound("bellToll", boiler);
      shakeScreen(16, boiler);
      api.say({ ...teleport.beamLine, urgent: true });
    }
    if (!state.ended && t >= teleport.charge + teleport.beam) {
      state.ended = true;
      game.ambientShake = 0;
      api.complete("");
    }
  };

  return {
    update(dt) {
      Object.assign(boiler, { trainAngle: spec.angle || 0 });
      // Показ ёлки в начале — снимаем один раз (потом камеру может взять вспышка ёлки)
      if (spec.look && !state.lookDone && mission.time >= spec.look.time) {
        state.lookDone = true;
        game.cameraFocus = null;
      }
      updateGuard();
      if (state.stage === "teleport") {
        updateTeleport();
        return;
      }
      const stage = state.stage;
      updateSteam(dt);
      if (stage === "fight" || stage === "fade") jingle();
      if (stage === "fight") {
        updateDrifts(dt);
        updateCandles(dt);
        updateBlizzard(dt);
        if (mission.time >= state.steamAt) {
          // Чем слабее котёл, тем чаще пар
          const low = boiler.health / boiler.maxHealth < 0.5;
          state.steamAt = mission.time + (low ? steam.everyLow : steam.every);
          dropSteam();
        }
        if (mission.time >= state.whistleAt) {
          // Чем слабее котёл, тем чаще гудок (whistle.faster): от every до 0,55 × every
          const left = boiler.health / boiler.maxHealth / (spec.startHealth || 1);
          state.whistleAt = mission.time + whistle.every * (whistle.faster ? 0.55 + 0.45 * Math.min(1, left) : 1);
          blowWhistle();
        }
        updateSilence();
        if (boiler.health <= boiler.minHealth && teleport) {
          // Тупик: котёл держится — колокольчик звенит сам, луч телепортации
          freezeFoes();
          state.jingleAt = 0;
          for (const message of mission.messages) message.shown = true; // реплики тупика — уже не к месту
          api.say({ ...teleport.line, urgent: true });
          go("teleport");
        } else if (boiler.health <= boiler.minHealth) {
          // Котёл держится: всё замирает, пар уходит; в лесу горящие свечи будут гаснуть по одной
          freezeFoes();
          boiler.domed = false;
          playSound("steamHiss", boiler);
          if (candleSpots.length) {
            state.fadeCandles = candleSpots.map((spot, index) => index).filter((index) => game.puzzle[index + 1] >= 1);
            // Недозажжённые больше не зажгутся — гасим кольцо прогресса
            candleSpots.forEach((spot, index) => { if (game.puzzle[index + 1] < 1) game.puzzle[index + 1] = 0; });
          }
          go("fade");
        }
        return;
      }
      if (stage === "fade") {
        const t = since();
        // Гирлянды гаснут по одной до конца угасания
        game.puzzle[0] = Math.max(0, garlands - Math.floor(t / fade.time * (garlands + 0.5)));
        if (state.fadeCandles) {
          // Свечи гаснут по одной: к концу угасания не горит ни одна
          const keep = Math.ceil(state.fadeCandles.length * (1 - t / (fade.time * 0.9)));
          state.fadeCandles.forEach((index, order) => {
            if (order >= keep && game.puzzle[index + 1] >= 1) snuff(index);
          });
        }
        const next = fade.lines[state.lineIndex];
        if (next && t >= next.at) {
          state.lineIndex += 1;
          api.say({ ...next, urgent: true });
        }
        if (t >= fade.time) {
          game.puzzle[0] = 0;
          boiler.minHealth = 0;
          go("last");
        }
        return;
      }
      if (stage === "white") {
        // Белый экран, тишина — потом миссия выполнена (аутро — def.outro); белый держим и после, до итогов.
        // В лесу сначала spec.flare с вспыхивает ёлка — огни бегут от краёв к звезде, свечи загораются все разом
        game.controlsLocked = true;
        const flare = spec.flare || 0;
        if (flare) game.puzzle[flareIndex] = Math.round(Math.min(1, since() / (flare * 0.8)) * 100) / 100;
        const white = since() - flare;
        game.fade = white > 0 ? { alpha: Math.min(1, white / 0.35), color: "white" } : null;
        if (!state.ended && white >= spec.whiteHold) {
          state.ended = true;
          api.complete(spec.victory);
        }
      }
    },
    onKill(victim) {
      if (victim !== boiler || state.stage === "white") return;
      game.musicOff = "cut";
      game.lasers = [];
      explosion(boiler.x, boiler.y, "#ffd15f", 3);
      shakeScreen(20, boiler);
      playSound("explosion", boiler);
      for (const actor of game.actors) if (actor.team === 1 && actor.alive) damageActor(actor, 999, null, null, 0, true);
      stopStorm();
      if (spec.flare) {
        const tree = game.map.forest.tree;
        game.cameraFocus = { x: tree.x, y: (tree.y + boiler.y) / 2, r: tree.r + 160, solo: true };
        candleSpots.forEach((spot, index) => { game.puzzle[index + 1] = 1; });
        playSound("bellToll", boiler);
        playSound("candleLight", boiler);
      }
      go("white");
    },
    chips() {
      if (state.stage === "white" || state.stage === "teleport") return [];
      if (state.stage === "fade") return [{ text: TEXT["xmas-6"]["boiler.chipFade"], color: "#ffd15f" }];
      if (state.stage === "last") return [{ text: TEXT["xmas-6"]["boiler.chipLast"], color: "#ff5a4f" }];
      const chips = [{ text: TEXT["xmas-6"]["boiler.chip"], color: "#ff9f43" }];
      if (spec.guard && boiler.domed) chips.push({ text: TEXT["xmas-6"]["forest.guardChip"](guards()), color: "#7fd8ff" });
      if (candleSpots.length) chips.push({ text: TEXT["xmas-6"]["forest.candleChip"](litCandles(), candleSpots.length), color: "#ffd15f" });
      return chips;
    },
    markers() {
      if (!boiler.alive || state.stage === "white" || state.stage === "teleport") return [];
      // Котёл и незажжённые свечи (пока бой)
      const candles = state.stage === "fight" ? candleSpots.filter((spot, index) => game.puzzle[index + 1] < 1)
        .map((spot) => ({ x: spot.x, y: spot.y - 50, color: "#ffd15f", label: "🕯" })) : [];
      // В метель ничего не видно — стрелки и на снеговиков
      const snowmen = game.blizzard || boiler.domed ? state.snowmen.filter((actor) => actor.alive)
        .map((actor) => ({ x: actor.x, y: actor.y - 50, color: "#bfe6ff", label: "☃" })) : [];
      return [{ x: boiler.x, y: boiler.y, color: "#ff5a4f", label: "✖", goal: true }, ...candles, ...snowmen];
    }
  };
}
