// --- ДОП. ЗАДАНИЯ: необязательные цели в пустых углах карт ---
// У каждой миссии несколько заданий (side в missions.js). Они не нужны для победы, но дают награду
// прямо в бою и запоминаются отдельно от звёзд.
//
// Виды:
//   cache    — тайник: доехать до ящика;
//   rescue   — подбитый союзник: доехать до него, и он поедет с отрядом;
//   outpost  — вражеская радиовышка: взорвать;
//   ace      — ас: особо крепкий враг с именем, сбить;
//   collect  — собрать несколько вещей, разбросанных по карте;
//   hold     — удержать место: простоять в круге time секунд (пока там враги — отсчёт стоит);
//   bounty   — охота за наградой: сбить count врагов нужного вида (enemies) за миссию;
//   sabotage — диверсия: взорвать несколько построек врага (цистерны, ящики со снарядами…).
//   event    — условие считает цель сцены: задание выполнено, когда в mission.events появилось spec.event
//              (котёл «Рождества»: после гудка 20 с ни один снеговик не выстрелил — js/boiler.js).
// guards — охрана задания, она появляется в начале миссии и стоит на месте (не входит в «Врагов: N»).
// reward — награда или список наград. В обычном бою заданий два, у каждого по две награды (MAIN_SIDE в missions.js),
// остальные задания миссии — только в «Полном бою».
//
// Находка мира (relic) — одна спрятанная вещь в каждой миссии. Подсказок и меток у неё нет: заметишь
// блеск — подбери. Находки нужны для заданий мира (worldquests.js).
import { game } from "./state.js";

// Цели диверсии, которые взрываются по площади (остальные — пульты, трансформаторы, узлы — просто ломаются)
const EXPLOSIVE_STYLES = new Set(["fuel", "ammo"]);
import { FAST_REGEN_DELAY } from "./config.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { pickupBurst } from "./effects.js";
import { grantHelpDrone } from "./helpdrones.js";
import { TEXT } from "./texts.js";

const SIDE_KEY = "capture.side";
const RELIC_KEY = "capture.relics";
export const SIDE_COLOR = "#ffb347";
export const RELIC_COLOR = "#9fe8ff";
const REVEAL_DISTANCE = 650; // задание открывается само, если подъехать ближе
const TOUCH = 70;            // взять ящик или вещь
const RESCUE_TOUCH = 120;    // подъехать к подбитому танку
// Ослабление врагов наградой: доля брони, что останется
export const WEAKEN_SCALE = 0.75;      // «weaken» — у всего гарнизона

export const REWARD_TEXT = {
  life: TEXT.sidequests["REWARD_TEXT.life"],
  regen: TEXT.sidequests["REWARD_TEXT.regen"](FAST_REGEN_DELAY),
  ally: TEXT.sidequests["REWARD_TEXT.ally"],
  intel: TEXT.sidequests["REWARD_TEXT.intel"],
  weaken: TEXT.sidequests["REWARD_TEXT.weaken"](Math.round((1 - WEAKEN_SCALE) * 100)),
  bossDisarm: TEXT.sidequests["REWARD_TEXT.bossDisarm"],
  sabotage: TEXT.sidequests["REWARD_TEXT.sabotage"],
  strike: TEXT.sidequests["REWARD_TEXT.strike"],
  droneMedic: TEXT.sidequests["REWARD_TEXT.droneMedic"],
  droneGunner: TEXT.sidequests["REWARD_TEXT.droneGunner"],
  droneScout: TEXT.sidequests["REWARD_TEXT.droneScout"],
  droneInterceptor: TEXT.sidequests["REWARD_TEXT.droneInterceptor"],
  droneShield: TEXT.sidequests["REWARD_TEXT.droneShield"]
};

export const rewardsOf = (spec) => (Array.isArray(spec.reward) ? spec.reward : [spec.reward]);
const rewardText = (spec) => rewardsOf(spec).map((reward) => REWARD_TEXT[reward]).join(" + ");

// --- Прогресс: какие задания уже сделаны (по миссиям) ---
function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch (error) {
    return {};
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Без хранилища прогресс живёт до перезагрузки страницы.
  }
}

export function loadSideProgress() {
  return readJson(SIDE_KEY);
}

export function saveSideDone(missionId, ids) {
  if (!ids.length) return;
  const progress = loadSideProgress();
  progress[missionId] = [...new Set([...(progress[missionId] || []), ...ids])];
  writeJson(SIDE_KEY, progress);
}

export function sideDoneCount(def, progress = loadSideProgress()) {
  const done = progress[def.id] || [];
  return (def.side || []).filter((quest) => done.includes(quest.id)).length;
}

// Находки мира: { "forest-1": true, … }
export function loadRelics() {
  return readJson(RELIC_KEY);
}

export function saveRelic(missionId) {
  const relics = loadRelics();
  relics[missionId] = true;
  writeJson(RELIC_KEY, relics);
}

// --- В бою ---
// api — то, что даёт кампания: spawnEnemy, createStructure, spawnAlly, scaledHealth.
export function createSideQuests(mission, api) {
  mission.sideApi = api; // награды, меняющие уровень (ослабить врагов, сорвать волну), решает кампания
  const quests = (mission.def.side || []).map((spec, index) => {
    const quest = {
      spec, done: false, revealed: false, hintAt: spec.hint ? spec.hint.at ?? 15 + index * 30 : Infinity,
      actor: null, actors: [], items: [], progress: 0, count: 0
    };
    for (const guard of spec.guards || []) {
      const actor = api.spawnEnemy({ order: "guard", radius: 420, ...guard });
      actor.side = true;
    }
    if (spec.type === "cache") quest.items = [{ kind: spec.item || "cache", x: spec.x, y: spec.y, taken: false }];
    if (spec.type === "collect") quest.items = spec.items.map((item) => ({ kind: spec.item || "crate", x: item.x, y: item.y, taken: false }));
    if (spec.type === "rescue") quest.items = [{ kind: "wreck", x: spec.x, y: spec.y, taken: false }];
    if (spec.type === "outpost") {
      const actor = api.createStructure("radio", { x: spec.x, y: spec.y, w: 64, h: 64, health: api.scaledHealth(spec.health || 14), label: spec.label || TEXT.sidequests["fn.label"] }, 1, "side-" + spec.id);
      actor.structure = true;
      actor.side = true;
      quest.actor = actor;
    }
    if (spec.type === "sabotage") {
      quest.actors = spec.targets.map((spot, k) => {
        const actor = api.createStructure(spec.style || "fuel",
          { x: spot.x, y: spot.y, w: 46, h: 46, health: api.scaledHealth(spec.health || 7), label: spec.label || TEXT.sidequests["fn.label#2"] }, 1, "side-" + spec.id + "-" + k);
        actor.structure = true;
        actor.side = true;
        actor.damageScale = 1;
        // Цистерна с топливом и склад снарядов взрываются по площади (UPDATE.md, U1; campaign.js, onMissionKill)
        actor.explosive = EXPLOSIVE_STYLES.has(spec.style || "fuel");
        return actor;
      });
    }
    if (spec.type === "ace") {
      const actor = api.spawnEnemy({ type: spec.base, x: spec.x, y: spec.y, order: "guard", radius: spec.radius || 480 });
      actor.name = spec.name;
      actor.maxHealth = api.scaledHealth(spec.health || 16);
      actor.health = actor.maxHealth;
      actor.renderHealth = actor.health;
      actor.side = true;
      actor.ace = true;
      quest.actor = actor;
    }
    return quest;
  });
  // Находка мира — если её ещё не нашли в прошлых прохождениях.
  const relic = mission.def.relic;
  if (relic && !loadRelics()[mission.def.id]) {
    quests.push({
      relic: true, spec: { id: "relic", type: "relic", title: relic.name, x: relic.x, y: relic.y },
      done: false, revealed: false, hintAt: Infinity, actor: null, actors: [], progress: 0, count: 0,
      items: [{ kind: "relic-" + relic.kind, x: relic.x, y: relic.y, taken: false }]
    });
  }
  return quests;
}

const regular = (mission) => mission.side.filter((quest) => !quest.relic);

function humansNear(x, y, distance) {
  return game.actors.find((actor) => actor.human && actor.alive && Math.hypot(actor.x - x, actor.y - y) < distance) || null;
}

function reveal(quest, message) {
  if (quest.revealed) return;
  quest.revealed = true;
  if (message) announce(message);
}

function where(quest) {
  if (quest.actor) return quest.actor;
  const alive = quest.actors.find((actor) => actor.alive);
  if (alive) return alive;
  return quest.items.find((item) => !item.taken) || quest.spec;
}

export function updateSideQuests(mission, api, dt = 0) {
  for (const quest of mission.side) {
    if (quest.done) continue;
    const { spec } = quest;
    if (quest.relic) {
      updateRelic(mission, quest);
      continue;
    }
    if (!quest.revealed && mission.time >= quest.hintAt && !game.tutorial) {
      reveal(quest, spec.hint.from ? spec.hint.from + ": " + spec.hint.text : spec.hint.text);
    }
    if (!quest.revealed && spec.type !== "bounty" && spec.type !== "event") {
      const spot = where(quest);
      if (humansNear(spot.x, spot.y, REVEAL_DISTANCE)) reveal(quest, TEXT.sidequests["updateSideQuests.1"](spec.title));
    }
    if (spec.type === "cache" || spec.type === "collect") {
      for (const item of quest.items) {
        if (item.taken) continue;
        const finder = humansNear(item.x, item.y, TOUCH);
        if (!finder) continue;
        item.taken = true;
        reveal(quest);
        pickupBurst(item.x, item.y, SIDE_COLOR);
        playSound("pickup", item);
        const left = quest.items.filter((other) => !other.taken).length;
        // emitEach — событие миссии на каждую вещь: «part:1», «part:2»… (O3, «Оазис»: насос оживает с каждой деталью)
        if (spec.emitEach) mission.events.add(spec.emitEach + ":" + (quest.items.length - left));
        if (left > 0) announce(TEXT.sidequests["updateSideQuests.2"](spec.itemLabel || TEXT.sidequests["updateSideQuests.1#2"], quest.items.length - left, quest.items.length), finder);
      }
      if (quest.items.every((item) => item.taken)) completeSide(mission, quest);
    }
    if (spec.type === "rescue") {
      const wreck = quest.items[0];
      if (humansNear(wreck.x, wreck.y, RESCUE_TOUCH)) {
        wreck.taken = true;
        api.spawnAlly(spec);
        completeSide(mission, quest);
      }
    }
    if (spec.type === "hold") updateHold(mission, quest, dt);
    if (spec.type === "event" && mission.events && mission.events.has(spec.event)) completeSide(mission, quest);
  }
}

// Удержать место: отсчёт идёт, пока в круге кто-то из отряда и нет врагов.
function updateHold(mission, quest, dt) {
  const { spec } = quest;
  const radius = spec.r || 120;
  const inside = (actor) => actor.alive && actor.kind === "tank" && Math.hypot(actor.x - spec.x, actor.y - spec.y) < radius;
  const ours = game.actors.some((actor) => actor.team === 0 && inside(actor));
  const theirs = game.actors.some((actor) => actor.team === 1 && inside(actor));
  const before = quest.progress;
  if (ours && !theirs) {
    reveal(quest);
    quest.progress += dt;
    if (before === 0) announce(TEXT.sidequests["updateHold.1"](spec.label || TEXT.sidequests["updateHold.1#2"], spec.time));
  } else if (!ours) {
    quest.progress = Math.max(0, quest.progress - dt * 0.5);
  }
  quest.contested = ours && theirs;
  if (quest.progress >= spec.time) completeSide(mission, quest);
}

function updateRelic(mission, quest) {
  const item = quest.items[0];
  const finder = humansNear(item.x, item.y, TOUCH);
  if (!finder) return;
  item.taken = true;
  quest.done = true;
  quest.revealed = true;
  pickupBurst(item.x, item.y, RELIC_COLOR);
  playSound("pointCaptured");
  const relic = mission.def.relic;
  announce(TEXT.sidequests["updateRelic.1"](relic.name));
}

// Ас, радиовышка, цистерна или враг для охоты подбиты — кем угодно из отряда.
export function sideOnKill(mission, victim, killer) {
  if (!mission.side) return;
  for (const quest of mission.side) {
    if (quest.done) continue;
    const { spec } = quest;
    if (quest.actor === victim) completeSide(mission, quest);
    if (spec.type === "sabotage" && quest.actors.includes(victim)) {
      const left = quest.actors.filter((actor) => actor.alive).length;
      reveal(quest);
      if (left) announce(TEXT.sidequests["sideOnKill.1"](spec.itemLabel || spec.label || TEXT.sidequests["sideOnKill.1#2"], quest.actors.length - left, quest.actors.length));
      else completeSide(mission, quest);
    }
    if (spec.type === "bounty" && killer && killer.team === 0 && (spec.enemies.includes(victim.enemyType) || spec.enemies.includes(victim.enemyAlias))) {
      quest.count += 1;
      if (quest.count >= spec.count) completeSide(mission, quest);
      else if (quest.revealed && (quest.count % (spec.every || 1) === 0)) announce(TEXT.sidequests["sideOnKill.2"](spec.itemLabel || TEXT.sidequests["sideOnKill.2#2"], quest.count, spec.count));
    }
  }
}

function completeSide(mission, quest) {
  quest.done = true;
  quest.revealed = true;
  const { spec } = quest;
  // Награда может сказать, что именно получилось (сорванная волна — сколько машин не придёт)
  const results = rewardsOf(spec).map((reward) => applyReward(mission, reward, spec) || REWARD_TEXT[reward]);
  // emit — событие миссии: по нему начинаются волны с on (V2, «Перевал»: метеостанция даёт сводку о метели)
  if (spec.emit) mission.events.add(spec.emit);
  quest.rewardText = results.join(" + ");
  playSound("pointCaptured");
  announce("◆ " + (spec.done || TEXT.sidequests["completeSide.1"](spec.title)) + " · " + quest.rewardText);
}

// Возвращает своё описание награды, если обычного (REWARD_TEXT) мало
function applyReward(mission, reward, spec) {
  if (reward === "life") {
    mission.lives += 1;
    mission.maxLives += 1;
  } else if (reward === "regen") {
    // До конца миссии танки отряда начинают чиниться раньше после попадания (js/combat.js)
    mission.fastRegen = true;
  } else if (reward === "weaken") {
    mission.sideApi.weakenGarrison();
  } else if (reward === "bossDisarm") {
    // У босса пропадает одна атака (какая — spec.disarm); в итогах — какая именно
    mission.sideApi.disarmBoss(spec.disarm);
    return TEXT.sidequests["disarm." + spec.disarm] || REWARD_TEXT.bossDisarm;
  } else if (reward === "sabotage") {
    // Сорвать волну врага; если срывать нечего — ослабить гарнизон
    const count = mission.sideApi.sabotageWave();
    if (count) return TEXT.sidequests["REWARD_TEXT.sabotageDone"](count);
    mission.sideApi.weakenGarrison();
    return REWARD_TEXT.weaken;
  } else if (reward === "strike") {
    mission.sideApi.grantStrike();
  } else if (reward === "droneMedic") {
    grantHelpDrone(mission, "medic");
  } else if (reward === "droneGunner") {
    grantHelpDrone(mission, "gunner");
  } else if (reward === "droneScout") {
    grantHelpDrone(mission, "scout");
  } else if (reward === "droneInterceptor") {
    grantHelpDrone(mission, "interceptor");
  } else if (reward === "droneShield") {
    grantHelpDrone(mission, "shield");
  } else if (reward === "intel") {
    // Разведданные: все враги на мини-карте до конца миссии (js/render.js), все задания открыты, находка мира — с меткой
    mission.intel = true;
    for (const quest of mission.side) {
      quest.revealed = true;
      if (quest.relic) quest.radar = true;
    }
  }
}

export function sideMarkers(mission) {
  const markers = [];
  for (const quest of mission.side) {
    if (quest.done || !quest.revealed) continue;
    if (quest.relic) {
      if (quest.radar) markers.push({ x: quest.spec.x, y: quest.spec.y, color: RELIC_COLOR, label: "✦", side: true });
      continue;
    }
    if (quest.spec.type === "bounty" || quest.spec.type === "event") continue;
    if (quest.spec.type === "hold") {
      markers.push({ x: quest.spec.x, y: quest.spec.y, color: SIDE_COLOR, label: "◆", side: true });
      continue;
    }
    if (quest.actor) {
      if (quest.actor.alive) markers.push({ x: quest.actor.x, y: quest.actor.y, color: SIDE_COLOR, label: "◆", side: true });
      continue;
    }
    for (const actor of quest.actors) {
      if (actor.alive) markers.push({ x: actor.x, y: actor.y, color: SIDE_COLOR, label: "◆", side: true });
    }
    for (const item of quest.items) {
      if (!item.taken) markers.push({ x: item.x, y: item.y, color: SIDE_COLOR, label: "◆", side: true });
    }
  }
  return markers;
}

// Круги «удержать место» — к зонам миссии.
export function sideZones(mission) {
  const zones = [];
  for (const quest of mission.side) {
    if (quest.spec.type !== "hold" || quest.done || !quest.revealed) continue;
    const { spec } = quest;
    const left = Math.max(0, Math.ceil(spec.time - quest.progress));
    zones.push({
      x: spec.x, y: spec.y, r: spec.r || 120, color: SIDE_COLOR,
      label: "◆ " + (spec.label || TEXT.sidequests["sideZones.label"]) + (quest.contested ? TEXT.sidequests["sideZones.label#2"] : TEXT.sidequests["sideZones.label#3"](left))
    });
  }
  return zones;
}

export function sideChips(mission) {
  const list = regular(mission);
  if (!list.length) return [];
  const done = list.filter((quest) => quest.done).length;
  const chips = [{ text: "◆ " + done + "/" + list.length, color: SIDE_COLOR }];
  // Охота за наградой — счёт виден, когда задание открыто
  for (const quest of list) {
    if (quest.spec.type === "bounty" && quest.revealed && !quest.done) {
      chips.push({ text: "◆ " + (quest.spec.itemLabel || TEXT.sidequests["sideChips.text"]) + " " + quest.count + "/" + quest.spec.count, color: SIDE_COLOR });
    }
  }
  return chips;
}

// Вещи на земле: для отрисовки и для гостей сети — [вид, x, y].
export function sideItems(mission) {
  const list = [];
  for (const quest of mission.side) {
    for (const item of quest.items) if (!item.taken) list.push([item.kind, Math.round(item.x), Math.round(item.y)]);
  }
  return list;
}

export function sideResults(mission) {
  return regular(mission).map((quest) => ({ id: quest.spec.id, title: quest.spec.title, reward: quest.rewardText || rewardText(quest.spec), done: quest.done }));
}

// Нашли ли в этой миссии находку мира (null — её тут нет или уже найдена раньше).
export function relicResult(mission) {
  const quest = mission.side.find((candidate) => candidate.relic);
  return quest ? { name: quest.spec.title, found: quest.done } : null;
}
