// --- ЗАДАНИЯ МИРА: большие цели на весь мир, копятся от миссии к миссии ---
// Список — quests у мира в missions.js, по три на мир: их выполняют по пути, без повторов ради счёта. Виды:
//   relics   — найти все находки мира (по одной спрятано в каждой миссии);
//   sideType — сделать все доп. задания одного вида (side: "ace", "rescue"…);
//   kills    — сбить count врагов в мире (enemies — только этих видов);
//   stars    — собрать count звёзд мира.
// perk — награда: действует с начала каждой миссии этого мира (виды — как у наград доп. заданий: life, regen, strike, drone…).
// Счёт врагов хранится в capture.kills по мирам; звёзды, задания и находки — там же, где их хранит кампания.
import { loadRelics, loadSideProgress } from "./sidequests.js";

const KILLS_KEY = "capture.kills";
const STARS_KEY = "capture.campaign";

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch (error) {
    return {};
  }
}

export function loadKillStats() {
  return readJson(KILLS_KEY);
}

// byType — { drone: 4, trooper: 7, … } за одну миссию.
export function recordKills(worldId, byType) {
  if (!worldId || !byType) return;
  const stats = loadKillStats();
  const world = stats[worldId] || (stats[worldId] = {});
  for (const [type, count] of Object.entries(byType)) {
    if (!count) continue;
    world[type] = (world[type] || 0) + count;
  }
  try {
    localStorage.setItem(KILLS_KEY, JSON.stringify(stats));
  } catch (error) {
    // без хранилища — только до перезагрузки
  }
}

export function worldQuestProgress(world) {
  const stars = readJson(STARS_KEY);
  const side = loadSideProgress();
  const relics = loadRelics();
  const kills = loadKillStats()[world.id] || {};
  return (world.quests || []).map((quest) => {
    let have = 0;
    let need = quest.count || 1;
    if (quest.type === "relics") {
      const withRelic = world.missions.filter((mission) => mission.relic);
      need = withRelic.length;
      have = withRelic.filter((mission) => relics[mission.id]).length;
    } else if (quest.type === "sideType") {
      const list = world.missions.flatMap((mission) => (mission.side || []).filter((spec) => spec.type === quest.side)
        .map((spec) => (side[mission.id] || []).includes(spec.id)));
      need = list.length;
      have = list.filter(Boolean).length;
    } else if (quest.type === "kills") {
      have = quest.enemies
        ? quest.enemies.reduce((sum, type) => sum + (kills[type] || 0), 0)
        : Object.values(kills).reduce((sum, count) => sum + count, 0);
    } else if (quest.type === "stars") {
      have = world.missions.reduce((sum, mission) => sum + (stars[mission.id] || 0), 0);
    }
    return { quest, have: Math.min(have, need), need, done: have >= need };
  });
}

// Награды мира, которые отряд уже заслужил (campaign.js, startMission)
export function worldPerks(world) {
  return world ? worldQuestProgress(world).filter((entry) => entry.done && entry.quest.perk).map((entry) => entry.quest.perk) : [];
}

export function worldQuestsDone(world) {
  return worldQuestProgress(world).filter((entry) => entry.done).map((entry) => entry.quest.id);
}
