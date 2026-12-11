// --- ИНТЕРФЕЙС: меню, пауза, итоги, счёт, всплывающие сообщения ---
import { DEFAULT_STATUS, HULLS, HULL_IDS } from "./config.js";
import { game } from "./state.js";
import { MODES, MODE_IDS } from "./modes.js";
import { WEAPONS, WEAPON_IDS } from "./weapons.js";
import { MISSIONS, UPCOMING_WORLDS, WORLDS } from "./missions.js";
import { PARTY_SIZE, isMissionUnlocked, loadProgress, partyOf, starLabels } from "./campaign.js";

const $ = (id) => document.getElementById(id);
export const dom = {
  overlay: $("overlay"),
  title: $("dialogTitle"),
  copy: $("dialogCopy"),
  menuForm: $("menuForm"),
  playerName: $("playerName"),
  modeSelect: $("modeSelect"),
  modeDescription: $("modeDescription"),
  lineupLabel: $("lineupLabel"),
  lineupSelect: $("lineupSelect"),
  difficultySelect: $("difficultySelect"),
  hullSelect: $("hullSelect"),
  hullDescription: $("hullDescription"),
  weaponSelect: $("weaponSelect"),
  weaponDescription: $("weaponDescription"),
  menuTabs: [...document.querySelectorAll(".menu-tab")],
  campaignPanel: $("campaignPanel"),
  worldTitle: $("worldTitle"),
  worldStars: $("worldStars"),
  missionList: $("missionList"),
  missionBrief: $("missionBrief"),
  squadOptions: [...document.querySelectorAll(".squad-option")],
  squadLobby: $("squadLobby"),
  squadSlots: $("squadSlots"),
  squadNote: $("squadNote"),
  missionStory: $("missionStory"),
  missionAfter: $("missionAfter"),
  worldUpcoming: $("worldUpcoming"),
  missionStars: $("missionStars"),
  retryButton: $("retryButton"),
  resultTable: $("resultTable"),
  resultBody: $("resultBody"),
  primaryButton: $("primaryButton"),
  secondaryButton: $("secondaryButton"),
  pauseButton: $("pauseButton"),
  menuButton: $("menuButton"),
  touchPauseButton: $("touchPauseButton"),
  gameStatus: $("gameStatus"),
  scoreChips: $("scoreChips"),
  toast: $("gameToast")
};

const SETTINGS_KEY = "capture.settings";
let toastTimer = 0;
let chipValues = [];
let timerValue = null;
let overlayKind = "menu";
let menuTab = "campaign";
let selectedMission = MISSIONS[0].id;
let missionResult = null;
// Отряд для кампании: один или с друзьями; места 2–4 — бот-напарник или место для друга.
let squad = { mode: "solo", slots: ["bot", "open", "open"] };

// --- Сообщения ---
export function setStatus(message) {
  game.status = message;
  dom.gameStatus.textContent = message;
}

export function announce(message) {
  setStatus(message);
  game.announceTimer = 3;
  if (message && message !== DEFAULT_STATUS) showToast(message);
}

export function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => dom.toast.classList.remove("visible"), 2600);
}

// --- Меню ---
function fillSelect(select, entries) {
  select.replaceChildren(...entries.map(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
  }));
}

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch (error) {
    return {};
  }
}

function refreshMenuDetails(preferredLineup) {
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  dom.modeDescription.textContent = mode.description;
  dom.lineupLabel.textContent = mode.lineup.label;
  const current = preferredLineup || dom.lineupSelect.value;
  fillSelect(dom.lineupSelect, mode.lineup.options.map((option) => [option.value, option.label]));
  dom.lineupSelect.value = mode.lineup.options.some((option) => option.value === current) ? current : mode.lineup.fallback;
  dom.hullDescription.textContent = (HULLS[dom.hullSelect.value] || HULLS.medium).description;
  dom.weaponDescription.textContent = (WEAPONS[dom.weaponSelect.value] || WEAPONS.smoke).description;
}

export function initMenu() {
  fillSelect(dom.modeSelect, MODE_IDS.map((id) => [id, MODES[id].label]));
  fillSelect(dom.hullSelect, HULL_IDS.map((id) => [id, HULLS[id].label]));
  fillSelect(dom.weaponSelect, WEAPON_IDS.map((id) => [id, WEAPONS[id].label]));
  const saved = loadSettings();
  dom.playerName.value = saved.name || "";
  if (MODES[saved.mode]) dom.modeSelect.value = saved.mode;
  if (HULLS[saved.hull]) dom.hullSelect.value = saved.hull;
  else dom.hullSelect.value = "medium";
  if (WEAPONS[saved.weapon]) dom.weaponSelect.value = saved.weapon;
  if (saved.difficulty) dom.difficultySelect.value = saved.difficulty;
  refreshMenuDetails(saved.lineup);
  if (saved.tab === "versus" || saved.tab === "campaign") menuTab = saved.tab;
  if (MISSIONS.some((mission) => mission.id === saved.mission)) selectedMission = saved.mission;
  if (!isMissionUnlocked(selectedMission)) selectedMission = MISSIONS[0].id;
  if (saved.squad && (saved.squad.mode === "solo" || saved.squad.mode === "friends")) {
    const slots = Array.isArray(saved.squad.slots) ? saved.squad.slots : [];
    squad = {
      mode: saved.squad.mode,
      slots: Array.from({ length: PARTY_SIZE - 1 }, (_, index) => (slots[index] === "bot" ? "bot" : "open"))
    };
  }
  for (const option of dom.squadOptions) {
    option.addEventListener("click", () => {
      squad.mode = option.dataset.squad;
      renderSquad();
    });
  }
  dom.playerName.addEventListener("input", renderSquad);
  for (const tab of dom.menuTabs) tab.addEventListener("click", () => setMenuTab(tab.dataset.tab));
  dom.modeSelect.addEventListener("change", () => refreshMenuDetails());
  dom.hullSelect.addEventListener("change", () => refreshMenuDetails());
  dom.weaponSelect.addEventListener("change", () => refreshMenuDetails());
}

function cleanName(value) {
  return String(value || "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 16) || "Игрок";
}

export function readMenuSettings() {
  const settings = {
    name: cleanName(dom.playerName.value),
    mode: dom.modeSelect.value,
    lineup: dom.lineupSelect.value,
    difficulty: dom.difficultySelect.value,
    hull: dom.hullSelect.value,
    weapon: dom.weaponSelect.value,
    tab: menuTab,
    mission: selectedMission,
    squad: { mode: squad.mode, slots: squad.slots.slice() }
  };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    // Без хранилища просто не запомним выбор.
  }
  return settings;
}

// --- Отряд ---
function squadSummary() {
  const party = partyOf({ squad });
  if (party.mode === "solo") return "Один";
  return party.bots ? "Ты + " + party.bots + " " + (party.bots === 1 ? "бот" : "бота") : "Ты";
}

function renderSquad() {
  for (const option of dom.squadOptions) {
    const active = option.dataset.squad === squad.mode;
    option.classList.toggle("active", active);
    option.setAttribute("aria-checked", String(active));
  }
  dom.squadLobby.hidden = squad.mode !== "friends";
  if (squad.mode !== "friends") return;
  const you = document.createElement("div");
  you.className = "squad-slot you";
  you.textContent = "★ " + cleanName(dom.playerName.value);
  const slots = squad.slots.map((slot, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "squad-slot " + slot;
    button.textContent = slot === "bot" ? "Бот-напарник" : "Место для друга";
    button.title = "Нажми, чтобы поменять";
    button.addEventListener("click", () => {
      squad.slots[index] = slot === "bot" ? "open" : "bot";
      renderSquad();
    });
    return button;
  });
  dom.squadSlots.replaceChildren(you, ...slots);
  const party = partyOf({ squad });
  const tougher = Math.round((party.scale - 1) * 100);
  dom.squadNote.textContent = "Друзья подключатся, когда появится сетевая игра. Пока место можно отдать боту-напарнику. " +
    "В отряде танков: " + party.size + (tougher ? " · враги крепче на " + tougher + "%" : "") + ".";
}

// --- Кампания в меню ---
const starText = (count) => "★".repeat(count) + "☆".repeat(3 - count);

function renderCampaign() {
  const progress = loadProgress();
  const world = WORLDS[0];
  const total = world.missions.reduce((sum, mission) => sum + (progress[mission.id] || 0), 0);
  dom.worldTitle.textContent = "Мир 1 · " + world.title;
  dom.worldStars.textContent = "★ " + total + " / " + world.missions.length * 3;
  dom.missionList.replaceChildren(...world.missions.map((mission, index) => {
    const unlocked = isMissionUnlocked(mission.id, progress);
    const card = document.createElement("button");
    card.type = "button";
    card.className = "mission-card" + (mission.id === selectedMission ? " selected" : "") + (mission.boss ? " boss" : "");
    card.disabled = !unlocked;
    card.setAttribute("aria-pressed", String(mission.id === selectedMission));
    const number = document.createElement("span");
    number.className = "mission-number";
    number.textContent = unlocked ? (mission.boss ? "☠" : String(index + 1)) : "🔒";
    const title = document.createElement("span");
    title.className = "mission-title";
    title.textContent = mission.title;
    const stars = document.createElement("span");
    stars.className = "mission-card-stars";
    stars.textContent = starText(progress[mission.id] || 0);
    card.append(number, title, stars);
    card.addEventListener("click", () => {
      selectedMission = mission.id;
      renderCampaign();
      showMissionStory();
    });
    return card;
  }));
  const mission = MISSIONS.find((candidate) => candidate.id === selectedMission) || MISSIONS[0];
  const brief = document.createElement("p");
  brief.textContent = mission.brief;
  const goals = document.createElement("p");
  goals.className = "mission-goals";
  goals.textContent = starLabels(mission).map((label) => "★ " + label).join("   ");
  const title = document.createElement("strong");
  title.textContent = mission.title;
  const head = document.createElement("div");
  head.className = "mission-brief-head";
  head.append(title);
  if (mission.story) {
    const storyButton = document.createElement("button");
    storyButton.type = "button";
    storyButton.className = "story-link";
    storyButton.textContent = "История ›";
    storyButton.addEventListener("click", showMissionStory);
    head.append(storyButton);
  }
  dom.missionBrief.replaceChildren(head, brief, goals);
  dom.worldUpcoming.textContent = "Скоро: " + UPCOMING_WORLDS.join(", ") + ".";
  renderSquad();
}

export function setMenuTab(tab) {
  menuTab = tab === "versus" ? "versus" : "campaign";
  for (const button of dom.menuTabs) {
    const active = button.dataset.tab === menuTab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  }
  const campaign = menuTab === "campaign";
  dom.campaignPanel.hidden = !campaign;
  for (const element of dom.menuForm.querySelectorAll(".versus-only")) element.hidden = campaign;
  if (overlayKind === "menu") {
    dom.title.textContent = campaign ? "Кампания" : "Новый бой";
    dom.copy.textContent = campaign
      ? "Проходи миссии мира «Лес» по порядку. Нажми на миссию, чтобы узнать её историю."
      : "Выбери режим, корпус и пушку. Остальные места займут боты.";
    dom.primaryButton.textContent = campaign ? "Начать миссию" : "В бой";
  }
  if (campaign) renderCampaign();
}

export function selectMission(missionId) {
  if (MISSIONS.some((mission) => mission.id === missionId)) selectedMission = missionId;
}

// --- Окна ---
function showOverlay(kind, title, copy, primary, secondary) {
  overlayKind = kind;
  dom.title.textContent = title;
  dom.copy.textContent = copy;
  dom.menuForm.hidden = kind !== "menu";
  dom.menuTabs[0].parentElement.hidden = kind !== "menu";
  dom.campaignPanel.hidden = kind !== "menu" || menuTab !== "campaign";
  dom.resultTable.hidden = kind !== "result";
  dom.missionStars.hidden = kind !== "mission-result";
  dom.missionStory.hidden = kind !== "mission-story";
  dom.missionAfter.hidden = true;
  dom.retryButton.hidden = true;
  dom.primaryButton.textContent = primary;
  dom.secondaryButton.hidden = !secondary;
  dom.secondaryButton.textContent = secondary || "";
  dom.overlay.hidden = false;
  dom.overlay.scrollTop = 0;
  dom.overlay.querySelector(".dialog").scrollTop = 0;
}

export function overlayState() {
  return dom.overlay.hidden ? null : overlayKind;
}

// Окно сюжета выбранной миссии: история, задание и звёзды. Закрытые миссии сюда не попадают.
function showMissionStory() {
  const mission = MISSIONS.find((candidate) => candidate.id === selectedMission);
  if (!mission || !isMissionUnlocked(mission.id)) return;
  const world = WORLDS.find((candidate) => candidate.id === mission.world);
  const number = world.missions.findIndex((candidate) => candidate.id === mission.id) + 1;
  const where = "Мир " + (WORLDS.indexOf(world) + 1) + " · " + world.title + " · " +
    (mission.boss ? "Босс мира" : "Миссия " + number + " из " + world.missions.length);
  showOverlay("mission-story", mission.title, where, "Начать миссию", "Назад");
  const story = (mission.story || []).map((text) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    return paragraph;
  });
  const task = document.createElement("div");
  task.className = "mission-task";
  const label = document.createElement("strong");
  label.textContent = "Задание";
  const brief = document.createElement("p");
  brief.textContent = mission.brief;
  const goals = document.createElement("p");
  goals.className = "mission-goals";
  goals.textContent = starLabels(mission).map((text) => "★ " + text).join("   ");
  const team = document.createElement("p");
  team.className = "mission-squad";
  team.textContent = "Отряд: " + squadSummary();
  task.append(label, brief, goals, team);
  dom.missionStory.replaceChildren(...story, task);
  dom.primaryButton.focus({ preventScroll: true });
}

export function showMenu() {
  showOverlay("menu", "Новый бой", "", "В бой", null);
  setMenuTab(menuTab);
}

// «Назад» из окна сюжета: вернуться к списку миссий, не теряя место на маленьком экране.
export function closeMissionStory() {
  showMenu();
  const card = dom.missionList.querySelector(".mission-card.selected");
  if (card) {
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: "nearest" });
  }
}

export function missionResultInfo() {
  return missionResult;
}

export function showMissionResult(info) {
  missionResult = info;
  const title = info.success ? "Миссия выполнена!" : "Миссия провалена";
  const copy = info.reason + " · Время " + info.time + " · Подбито врагов: " + info.kills;
  const primary = info.success ? (info.nextId ? "Следующая миссия" : "К миссиям") : "Ещё раз";
  showOverlay("mission-result", title, copy, primary, "В меню");
  dom.retryButton.hidden = !info.success;
  dom.missionStars.replaceChildren(...info.stars.map((earned, index) => {
    const item = document.createElement("li");
    item.className = earned ? "earned" : "";
    const star = document.createElement("span");
    star.className = "mission-star";
    star.textContent = earned ? "★" : "☆";
    item.append(star, info.labels[index]);
    return item;
  }));
  dom.missionAfter.textContent = info.storyAfter || "";
  dom.missionAfter.hidden = !info.storyAfter;
  if (info.nextId) selectedMission = info.nextId;
}

export function showPause() {
  showOverlay("pause", "Пауза", "Бой стоит на месте.", "Продолжить", "Выйти в меню");
}

export function hideOverlay() {
  dom.overlay.hidden = true;
}

export function showResult() {
  const { winnerTeam, player, modeDef } = game;
  const won = winnerTeam !== null && player && player.team === winnerTeam;
  const title = winnerTeam === null ? "Ничья" : won ? "Победа!" : "Поражение";
  const winnerName = winnerTeam === null ? "" : game.teams[winnerTeam].name;
  const copy = winnerTeam === null
    ? "Время вышло, счёт равный."
    : modeDef.teamBased
      ? "Победили " + winnerName.toLowerCase() + " · " + game.scores.join(" : ")
      : winnerName + " набирает " + game.scores[winnerTeam] + " " + modeDef.scoreUnit + ".";
  dom.resultBody.replaceChildren(...game.actors
    .slice()
    .sort((left, right) => right.kills - left.kills || left.deaths - right.deaths)
    .map((actor) => {
      const row = document.createElement("tr");
      if (actor === player) row.className = "is-player";
      const name = document.createElement("td");
      const dot = document.createElement("span");
      dot.className = "result-dot";
      dot.style.background = actor.palette.color;
      name.append(dot, actor.name);
      const kills = document.createElement("td");
      kills.textContent = actor.kills;
      const deaths = document.createElement("td");
      deaths.textContent = actor.deaths;
      row.append(name, kills, deaths);
      return row;
    }));
  showOverlay("result", title, copy, "Ещё раз", "В меню");
}

// --- Счёт ---
export function renderScoreboard() {
  dom.scoreChips.replaceChildren();
  missionChips = [];
  chipValues = [];
  timerValue = null;
  if (!game.modeDef) return;
  if (game.modeDef.hudChips) return;
  game.teams.forEach((team, index) => {
    const chip = document.createElement("div");
    chip.className = "score-chip" + (game.player && game.player.team === index ? " is-player" : "");
    const dot = document.createElement("span");
    dot.className = "score-chip-dot";
    dot.style.backgroundColor = team.palette.color;
    dot.style.boxShadow = "0 0 12px " + team.palette.color;
    const name = document.createElement("span");
    name.className = "score-chip-name";
    name.textContent = team.name;
    const value = document.createElement("span");
    value.className = "score-chip-value";
    chip.append(dot, name, value);
    dom.scoreChips.appendChild(chip);
    chipValues[index] = value;
  });
  if (Number.isFinite(game.modeDef.timeLimit)) {
    const chip = document.createElement("div");
    chip.className = "score-chip timer";
    const value = document.createElement("span");
    value.className = "score-chip-value";
    chip.appendChild(value);
    dom.scoreChips.appendChild(chip);
    timerValue = value;
  }
}

function formatTime(seconds) {
  const total = Math.ceil(seconds);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

let missionChips = [];

function updateMissionChips() {
  const chips = game.modeDef.hudChips();
  if (chips.length !== missionChips.length) {
    dom.scoreChips.replaceChildren();
    missionChips = chips.map(() => {
      const chip = document.createElement("div");
      chip.className = "score-chip mission-chip";
      const dot = document.createElement("span");
      dot.className = "score-chip-dot";
      const value = document.createElement("span");
      value.className = "score-chip-name";
      chip.append(dot, value);
      dom.scoreChips.appendChild(chip);
      return { chip, dot, value };
    });
  }
  chips.forEach((data, index) => {
    const { chip, dot, value } = missionChips[index];
    if (value.textContent !== data.text) value.textContent = data.text;
    dot.style.backgroundColor = data.color;
    chip.classList.toggle("timer", Boolean(data.timer));
    chip.classList.toggle("hearts", Boolean(data.hearts));
  });
}

export function updateHud() {
  if (game.modeDef && game.modeDef.hudChips) updateMissionChips();
  else if (missionChips.length) missionChips = [];
  const limit = game.modeDef ? game.modeDef.scoreLimit : 0;
  chipValues.forEach((value, index) => {
    value.textContent = game.scores[index] + " / " + limit;
  });
  if (timerValue) timerValue.textContent = formatTime(game.timeLeft);
  const inMatch = game.phase === "running" || game.phase === "paused";
  dom.pauseButton.disabled = !inMatch;
  dom.pauseButton.textContent = game.phase === "paused" ? "Продолжить" : "Пауза";
  dom.menuButton.disabled = game.phase === "menu";
  dom.touchPauseButton.hidden = game.phase !== "running";
}
