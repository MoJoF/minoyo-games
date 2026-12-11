// --- ДОП. ЗАДАНИЯ: необязательные цели в пустых углах карт ---
// У каждой миссии по два задания (side в missions.js). Они не нужны для победы, но дают награду
// прямо в бою и запоминаются отдельно от звёзд.
//
// Виды:
//   cache   — тайник: доехать до ящика;
//   rescue  — подбитый союзник: доехать до него, и он поедет с отрядом;
//   outpost — вражеская радиовышка: взорвать;
//   ace     — ас: особо крепкий враг с именем, сбить;
//   collect — собрать несколько вещей, разбросанных по карте.
// guards — охрана задания, она появляется в начале миссии и стоит на месте (не входит в «Врагов: N»).
import { game } from "./state.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { pickupBurst } from "./effects.js";

const SIDE_KEY = "capture.side";
export const SIDE_COLOR = "#ffb347";
const REVEAL_DISTANCE = 650; // задание открывается само, если подъехать ближе
const TOUCH = 70;            // взять ящик или вещь
const RESCUE_TOUCH = 120;    // подъехать к подбитому танку
const DAMAGE_REWARD = 20;    // секунд двойного урона

export const REWARD_TEXT = {
  life: "+1 жизнь",
  heal: "отряд починен",
  ally: "союзник в отряде",
  damage: "двойной урон на " + DAMAGE_REWARD + " с"
};

// --- Прогресс: какие задания уже сделаны (по миссиям) ---
export function loadSideProgress() {
  try {
    return JSON.parse(localStorage.getItem(SIDE_KEY)) || {};
  } catch (error) {
    return {};
  }
}

export function saveSideDone(missionId, ids) {
  if (!ids.length) return;
  const progress = loadSideProgress();
  progress[missionId] = [...new Set([...(progress[missionId] || []), ...ids])];
  try {
    localStorage.setItem(SIDE_KEY, JSON.stringify(progress));
  } catch (error) {
    // Без хранилища прогресс живёт до перезагрузки страницы.
  }
}

export function sideDoneCount(def, progress = loadSideProgress()) {
  const done = progress[def.id] || [];
  return (def.side || []).filter((quest) => done.includes(quest.id)).length;
}

// --- В бою ---
// api — то, что даёт кампания: spawnEnemy, createStructure, spawnAlly, scaledHealth.
export function createSideQuests(mission, api) {
  return (mission.def.side || []).map((spec, index) => {
    const quest = { spec, done: false, revealed: false, hintAt: spec.hint ? spec.hint.at ?? 15 + index * 30 : Infinity, actor: null, items: [] };
    for (const guard of spec.guards || []) {
      const actor = api.spawnEnemy({ order: "guard", radius: 420, ...guard });
      actor.side = true;
    }
    if (spec.type === "cache") quest.items = [{ kind: spec.item || "cache", x: spec.x, y: spec.y, taken: false }];
    if (spec.type === "collect") quest.items = spec.items.map((item) => ({ kind: spec.item || "crate", x: item.x, y: item.y, taken: false }));
    if (spec.type === "rescue") quest.items = [{ kind: "wreck", x: spec.x, y: spec.y, taken: false }];
    if (spec.type === "outpost") {
      const actor = api.createStructure("radio", { x: spec.x, y: spec.y, w: 64, h: 64, health: api.scaledHealth(spec.health || 14), label: spec.label || "Радиовышка" }, 1, "side-" + spec.id);
      actor.structure = true;
      actor.side = true;
      quest.actor = actor;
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
}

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
  return quest.items.find((item) => !item.taken) || quest.spec;
}

export function updateSideQuests(mission, api) {
  for (const quest of mission.side) {
    if (quest.done) continue;
    const { spec } = quest;
    if (!quest.revealed && mission.time >= quest.hintAt) {
      reveal(quest, spec.hint.from ? spec.hint.from + ": " + spec.hint.text : spec.hint.text);
    }
    if (!quest.revealed) {
      const spot = where(quest);
      if (humansNear(spot.x, spot.y, REVEAL_DISTANCE)) reveal(quest, "Доп. задание: " + spec.title);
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
        if (left > 0) announce((spec.itemLabel || "Найдено") + ": " + (quest.items.length - left) + " из " + quest.items.length, finder);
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
  }
}

// Ас или радиовышка подбиты — кем угодно из отряда.
export function sideOnKill(mission, victim) {
  if (!mission.side) return;
  for (const quest of mission.side) {
    if (!quest.done && quest.actor === victim) completeSide(mission, quest);
  }
}

function completeSide(mission, quest) {
  quest.done = true;
  quest.revealed = true;
  const { spec } = quest;
  applyReward(mission, spec);
  playSound("pointCaptured");
  announce("◆ " + (spec.done || spec.title + " — готово") + " · " + REWARD_TEXT[spec.reward]);
}

function applyReward(mission, spec) {
  if (spec.reward === "life") {
    mission.lives += 1;
    mission.maxLives += 1;
  } else if (spec.reward === "heal") {
    for (const actor of game.actors) {
      if (!actor.alive || actor.team !== 0) continue;
      // Здания (склад, насос) чиним на треть, танки — целиком.
      const gain = actor.kind === "tank" ? actor.maxHealth : actor.maxHealth / 3;
      actor.health = Math.min(actor.maxHealth, actor.health + gain);
    }
  } else if (spec.reward === "damage") {
    for (const actor of game.actors) if (actor.human && actor.alive) actor.buffs.damage = DAMAGE_REWARD;
  }
}

export function sideMarkers(mission) {
  const markers = [];
  for (const quest of mission.side) {
    if (quest.done || !quest.revealed) continue;
    if (quest.actor) {
      if (quest.actor.alive) markers.push({ x: quest.actor.x, y: quest.actor.y, color: SIDE_COLOR, label: "◆", side: true });
      continue;
    }
    for (const item of quest.items) {
      if (!item.taken) markers.push({ x: item.x, y: item.y, color: SIDE_COLOR, label: "◆", side: true });
    }
  }
  return markers;
}

export function sideChips(mission) {
  if (!mission.side.length) return [];
  const done = mission.side.filter((quest) => quest.done).length;
  return [{ text: "◆ " + done + "/" + mission.side.length, color: SIDE_COLOR }];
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
  return mission.side.map((quest) => ({ id: quest.spec.id, title: quest.spec.title, reward: REWARD_TEXT[quest.spec.reward], done: quest.done }));
}
