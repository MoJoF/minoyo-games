// --- ИНТЕРФЕЙС: меню, пауза, итоги, счёт, всплывающие сообщения ---
import { DEFAULT_STATUS, HULLS, HULL_IDS, TEAM_NAMES } from "./config.js";
import { game } from "./state.js";
import { recordEvent } from "./effects.js";
import { MODES, MODE_IDS, TIME_OPTIONS, cleanGoals, describeMode, goalWord, timeLabel } from "./modes.js";
import { WEAPONS, WEAPON_IDS } from "./weapons.js";
import { MODULES, MODULE_IDS } from "./modules.js";
import { MISSIONS, UPCOMING_WORLDS, WORLDS } from "./missions.js";
import { PARTY_SIZE, isMissionUnlocked, loadProgress, partyOf, starLabels } from "./campaign.js";
import { loadRelics, loadSideProgress, sideDoneCount } from "./sidequests.js";
import { worldQuestProgress } from "./worldquests.js";
import * as net from "./net.js";
import { getVolume, onVolumeChange, setVolume } from "./sound.js";

const $ = (id) => document.getElementById(id);
export const dom = {
  overlay: $("overlay"),
  title: $("dialogTitle"),
  copy: $("dialogCopy"),
  menuForm: $("menuForm"),
  playerName: $("playerName"),
  nameField: $("nameField"),
  modeSelect: $("modeSelect"),
  modeDescription: $("modeDescription"),
  lineupLabel: $("lineupLabel"),
  lineupSelect: $("lineupSelect"),
  goalLabel: $("goalLabel"),
  goalSelect: $("goalSelect"),
  timeSelect: $("timeSelect"),
  difficultySelect: $("difficultySelect"),
  hullSelect: $("hullSelect"),
  hullDescription: $("hullDescription"),
  weaponSelect: $("weaponSelect"),
  weaponDescription: $("weaponDescription"),
  moduleSelect: $("moduleSelect"),
  moduleDescription: $("moduleDescription"),
  menuTabs: [...document.querySelectorAll(".menu-tab")],
  campaignPanel: $("campaignPanel"),
  worldTitle: $("worldTitle"),
  campaignSections: [...document.querySelectorAll(".campaign-section")],
  worldPrev: $("worldPrev"),
  worldNext: $("worldNext"),
  worldStars: $("worldStars"),
  missionList: $("missionList"),
  worldQuests: $("worldQuests"),
  missionBrief: $("missionBrief"),
  squadPanel: $("squadPanel"),
  netRoom: $("netRoom"),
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
  toast: $("gameToast"),
  audioSettings: $("audioSettings"),
  effectsVolume: $("effectsVolume"),
  effectsVolumeValue: $("effectsVolumeValue"),
  musicVolume: $("musicVolume"),
  musicVolumeValue: $("musicVolumeValue")
};

// --- Громкость эффектов и музыки (в меню и на паузе) ---
const VOLUME_SLIDERS = [
  ["effects", "effectsVolume", "effectsVolumeValue"],
  ["music", "musicVolume", "musicVolumeValue"]
];

function showVolume(kind, value) {
  const [, input, output] = VOLUME_SLIDERS.find(([name]) => name === kind);
  const percent = Math.round(value * 100);
  dom[input].value = String(percent);
  dom[output].textContent = percent ? percent + "%" : "выкл";
  dom[input].style.setProperty("--fill", percent + "%");
}

function initVolumeSliders() {
  for (const [kind, input] of VOLUME_SLIDERS) {
    showVolume(kind, getVolume(kind));
    dom[input].addEventListener("input", () => setVolume(kind, Number(dom[input].value) / 100));
  }
  onVolumeChange(showVolume);
}

const SETTINGS_KEY = "capture.settings";
let toastTimer = 0;
let chipValues = [];
let timerValue = null;
let overlayKind = "menu";
let menuTab = "campaign";
// Условия победы свободного боя — свои для каждого режима: { ffa: { score, time }, … }.
let goalsByMode = {};
// Гость в комнате: условия, которые выбрал хост (только показываем и играем по ним).
let roomGoals = null;
let selectedMission = MISSIONS[0].id;
let missionResult = null;
// Отряд для кампании: один или с друзьями; места 2–4 — бот-напарник или место для друга.
let squad = { mode: "solo", slots: ["bot", "open", "open"] };

// --- Сообщения ---
export function setStatus(message) {
  game.status = message;
  dom.gameStatus.textContent = message;
}

// forActor — сообщение лично этому танку («тебя подбили»): у других не показываем.
// В сетевой игре хост пересылает сообщения гостям (личные — только адресату).
export function announce(message, forActor) {
  if (forActor && forActor !== game.player) {
    if (forActor.remote) recordEvent(["say", message, forActor.netId]);
    return;
  }
  if (!forActor) recordEvent(["say", message]);
  setStatus(message);
  game.announceTimer = toastDuration(message) / 1000;
  if (message && message !== DEFAULT_STATUS) showToast(message);
}

// Уведомления: чем длиннее текст, тем дольше висит (≈ 14 знаков в секунду, от 4 до 9 с).
// Новое не стирает старое сразу: прошлое висит хотя бы 70% своего времени (не меньше 3 с), остальные ждут в очереди.
const TOAST_MIN_VISIBLE = 3000;
const toastQueue = [];
let toastShownAt = 0;
let toastNextTimer = 0;
let toastMinVisible = TOAST_MIN_VISIBLE;

function toastDuration(message) {
  return Math.min(9000, Math.max(4000, String(message || "").length * 70));
}

function displayToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add("visible");
  toastShownAt = performance.now();
  toastMinVisible = Math.max(TOAST_MIN_VISIBLE, toastDuration(message) * 0.7);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    dom.toast.classList.remove("visible");
    pumpToasts();
  }, toastDuration(message));
}

function pumpToasts() {
  window.clearTimeout(toastNextTimer);
  if (!toastQueue.length) return;
  const visible = dom.toast.classList.contains("visible");
  const wait = visible ? toastMinVisible - (performance.now() - toastShownAt) : 0;
  if (wait > 0) {
    toastNextTimer = window.setTimeout(pumpToasts, wait);
    return;
  }
  displayToast(toastQueue.shift());
  if (toastQueue.length) toastNextTimer = window.setTimeout(pumpToasts, toastMinVisible);
}

export function showToast(message) {
  if (dom.toast.classList.contains("visible") && dom.toast.textContent === message) return;
  if (toastQueue.includes(message)) return;
  toastQueue.push(message);
  // Не копим старьё: если сообщений много, самые старые из очереди пропускаем.
  while (toastQueue.length > 3) toastQueue.shift();
  pumpToasts();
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
  const fromRoom = net.isGuest() && roomGoals && roomGoals.mode === mode.id;
  const goals = cleanGoals(mode, fromRoom ? roomGoals.goals : goalsByMode[mode.id]);
  // Подпись короткая, чтобы список не сжимался; что именно считаем — видно в вариантах («10 уничтожений»).
  dom.goalLabel.textContent = "До победы";
  dom.goalSelect.title = mode.goal.label;
  dom.goalSelect.setAttribute("aria-label", mode.goal.label);
  fillSelect(dom.goalSelect, mode.goal.options.map((value) => [value, value + " " + goalWord(mode.id, value)]));
  fillSelect(dom.timeSelect, TIME_OPTIONS.map((value) => [value, timeLabel(value)]));
  dom.goalSelect.value = String(goals.score);
  dom.timeSelect.value = String(goals.time);
  dom.modeDescription.textContent = describeMode(mode, goals);
  dom.lineupLabel.textContent = mode.lineup.label;
  const current = preferredLineup || dom.lineupSelect.value;
  fillSelect(dom.lineupSelect, mode.lineup.options.map((option) => [option.value, option.label]));
  dom.lineupSelect.value = mode.lineup.options.some((option) => option.value === current) ? current : mode.lineup.fallback;
  dom.hullDescription.textContent = (HULLS[dom.hullSelect.value] || HULLS.medium).description;
  dom.weaponDescription.textContent = (WEAPONS[dom.weaponSelect.value] || WEAPONS.smoke).description;
  dom.moduleDescription.textContent = (MODULES[dom.moduleSelect.value] || MODULES.dash).description;
}

export function initMenu() {
  initVolumeSliders();
  fillSelect(dom.modeSelect, MODE_IDS.map((id) => [id, MODES[id].label]));
  fillSelect(dom.hullSelect, HULL_IDS.map((id) => [id, HULLS[id].label]));
  fillSelect(dom.weaponSelect, WEAPON_IDS.map((id) => [id, WEAPONS[id].label]));
  fillSelect(dom.moduleSelect, MODULE_IDS.map((id) => [id, MODULES[id].icon + " " + MODULES[id].label]));
  const saved = loadSettings();
  if (saved.goalsByMode && typeof saved.goalsByMode === "object") goalsByMode = saved.goalsByMode;
  dom.playerName.value = saved.name || "";
  if (MODES[saved.mode]) dom.modeSelect.value = saved.mode;
  if (HULLS[saved.hull]) dom.hullSelect.value = saved.hull;
  else dom.hullSelect.value = "medium";
  if (WEAPONS[saved.weapon]) dom.weaponSelect.value = saved.weapon;
  if (MODULES[saved.module]) dom.moduleSelect.value = saved.module;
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
      if (net.inRoom()) return; // из комнаты сначала выйти
      squad.mode = option.dataset.squad;
      renderSquad();
    });
  }
  let renameTimer = 0;
  dom.playerName.addEventListener("input", () => {
    renderSquad();
    // В комнате новое имя видят все — отправляем, когда перестали печатать.
    clearTimeout(renameTimer);
    renameTimer = setTimeout(() => {
      const me = myRoomPlayer();
      const name = cleanName(dom.playerName.value);
      if (me && me.name !== name) net.setName(name);
    }, 500);
  });
  for (const tab of dom.menuTabs) {
    tab.addEventListener("click", () => {
      if (!net.isGuest()) setMenuTab(tab.dataset.tab);
    });
  }
  const currentWorld = () => viewWorld ?? worldOfMission(selectedMission);
  // Стрелки листают миры только своего раздела (основная кампания или DLC)
  const stepWorld = (delta) => {
    const list = sectionWorlds(WORLDS[currentWorld()]);
    const index = list.indexOf(WORLDS[currentWorld()]) + delta;
    if (list[index]) showWorld(WORLDS.indexOf(list[index]));
  };
  dom.worldPrev.addEventListener("click", () => stepWorld(-1));
  dom.worldNext.addEventListener("click", () => stepWorld(1));
  for (const button of dom.campaignSections) {
    button.hidden = button.dataset.section === "dlc" && !WORLDS.some((world) => world.dlc);
    button.addEventListener("click", () => {
      const dlc = button.dataset.section === "dlc";
      if (Boolean(WORLDS[currentWorld()].dlc) === dlc) return;
      // В разделе — мир выбранной миссии, если он оттуда, иначе первый мир раздела
      showWorld(WORLDS.findIndex((world) => Boolean(world.dlc) === dlc));
    });
  }
  dom.modeSelect.addEventListener("change", () => {
    refreshMenuDetails();
    renderSquad();
  });
  dom.lineupSelect.addEventListener("change", renderSquad);
  const goalsChanged = () => {
    goalsByMode[dom.modeSelect.value] = { score: Number(dom.goalSelect.value), time: Number(dom.timeSelect.value) };
    refreshMenuDetails();
    renderSquad(); // в комнате хост сразу разошлёт новые условия
  };
  dom.goalSelect.addEventListener("change", goalsChanged);
  dom.timeSelect.addEventListener("change", goalsChanged);
  dom.difficultySelect.addEventListener("change", renderSquad);
  dom.hullSelect.addEventListener("change", () => {
    refreshMenuDetails();
    loadoutListener();
  });
  dom.weaponSelect.addEventListener("change", () => {
    refreshMenuDetails();
    loadoutListener();
  });
  dom.moduleSelect.addEventListener("change", () => {
    refreshMenuDetails();
    loadoutListener();
  });
}

let loadoutListener = () => {};
// main.js: гость сообщает хосту новое снаряжение.
export function onLoadoutChange(handler) {
  loadoutListener = handler;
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
    module: dom.moduleSelect.value,
    goals: currentGoals(),
    goalsByMode,
    tab: menuTab,
    mission: selectedMission,
    squad: { mode: squad.mode, slots: squad.slots.slice() }
  };
  // Сетевой командный бой: состав — игроки комнаты и боты, которых хост поставил в команды.
  const bots = roomTeamBots();
  if (bots) settings.teamBots = bots;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    // Без хранилища просто не запомним выбор.
  }
  return settings;
}

function currentGoals() {
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  return cleanGoals(mode, { score: dom.goalSelect.value, time: dom.timeSelect.value });
}

// --- Отряд и сетевая комната ---
const plural = (count, one, few, many) => {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
};

function friendsInRoom() {
  return net.inRoom() ? net.net.room.players.length - 1 : 0;
}

function squadSummary() {
  if (squad.mode === "solo" && !net.inRoom()) return "Один";
  const friends = friendsInRoom();
  const bots = Math.max(0, squad.slots.filter((slot) => slot === "bot").length);
  const parts = ["Ты"];
  if (friends) parts.push(friends + " " + plural(friends, "друг", "друга", "друзей"));
  if (bots) parts.push(bots + " " + plural(bots, "бот", "бота", "ботов"));
  return parts.join(" + ");
}

// Настройки лобби, которые хост рассылает гостям.
function lobbySettings() {
  return {
    tab: menuTab,
    mission: selectedMission,
    mode: dom.modeSelect.value,
    lineup: dom.lineupSelect.value,
    difficulty: dom.difficultySelect.value,
    goals: currentGoals(),
    slots: squad.slots.slice()
  };
}

// Сколько мест в комнате: в кампании — ты и места «для друга»; в командном бою — сколько влезет в команды
// после ботов; в «каждый за себя» — все места состава.
function lobbySeats() {
  if (menuTab === "campaign") return 1 + squad.slots.filter((slot) => slot === "open").length;
  const teams = lobbyTeams();
  if (teams) {
    const bots = hostTeamBots().reduce((sum, count) => sum + count, 0);
    const players = net.inRoom() ? net.net.room.players.length : 1;
    return Math.min(8, Math.max(players, teams * TEAM_CAP - bots));
  }
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  return Math.min(8, mode.roster(dom.lineupSelect.value).length);
}

// --- Боты в командах (сетевой командный бой) ---
// Хост ставит их кнопками «−/+» у каждой команды. Боты — тоже участники: выбор команды «поровну» считает и их.
const TEAM_CAP = 4; // больше танков в команде карта не вмещает
let teamBots = null;

function playersInTeams(teams) {
  const counts = Array.from({ length: teams }, () => 0);
  const room = net.net.room;
  if (!room) {
    counts[0] = 1;
    return counts;
  }
  for (const player of room.players) {
    if (counts[player.team] !== undefined) counts[player.team] += 1;
  }
  return counts;
}

// Боты хоста: начальные — по выбранному составу «N на N»; друг вошёл в полную команду — уступает ему бот.
function hostTeamBots() {
  const teams = lobbyTeams();
  if (!teams) return [];
  const players = playersInTeams(teams);
  if (!net.inRoom()) teamBots = null; // без комнаты — каждый раз заново по составу
  if (!teamBots || teamBots.length !== teams) {
    const size = Math.min(TEAM_CAP, Number(dom.lineupSelect.value) || 3);
    teamBots = players.map((count) => Math.max(0, size - count));
  }
  teamBots = teamBots.map((count, team) => Math.max(0, Math.min(count, TEAM_CAP - players[team])));
  return teamBots;
}

// Ботов в командах для текущей комнаты: у хоста — свои, у гостя — с сервера. null — не командный бой в комнате.
function roomTeamBots() {
  const room = net.net.room;
  if (!room || menuTab === "campaign" || !lobbyTeams()) return null;
  if (room.host === room.you) return hostTeamBots().slice();
  return Array.from({ length: lobbyTeams() }, (_, team) => (room.bots && room.bots[team]) || 0);
}

function changeBots(team, delta) {
  const bots = hostTeamBots();
  const players = playersInTeams(bots.length);
  bots[team] = Math.max(0, Math.min(TEAM_CAP - players[team], bots[team] + delta));
  renderSquad();
}

// Сколько команд выбирают игроки: только в командных режимах свободного боя.
function lobbyTeams() {
  if (menuTab === "campaign") return 0;
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  if (!mode.teamBased) return 0;
  return Math.max(...mode.roster(dom.lineupSelect.value).map((slot) => slot.team)) + 1;
}

export function createRoomFromMenu() {
  squad.mode = "friends";
  net.createRoom(cleanName(dom.playerName.value), lobbySeats(), lobbySettings());
  renderSquad();
}

export function joinRoomFromMenu(code, token) {
  squad.mode = "friends";
  net.joinRoom(code, cleanName(dom.playerName.value), token);
  renderSquad();
}

let lastLobby = "";
function syncLobby() {
  if (!net.isHost()) {
    lastLobby = "";
    return;
  }
  const seats = lobbySeats();
  const settings = lobbySettings();
  const teams = lobbyTeams();
  const bots = hostTeamBots();
  const key = JSON.stringify([seats, settings, teams, bots]);
  if (key === lastLobby) return;
  lastLobby = key;
  net.setLobby(seats, settings, teams, bots);
}

// Гость: меню показывает то, что выбрал хост.
export function applyRoomSettings(room) {
  if (!room || room.host === room.you) return;
  const settings = room.settings || {};
  if (settings.tab === "campaign" || settings.tab === "versus") menuTab = settings.tab;
  if (MISSIONS.some((mission) => mission.id === settings.mission)) {
    selectedMission = settings.mission;
    viewWorld = null;
  }
  if (MODES[settings.mode]) dom.modeSelect.value = settings.mode;
  // Условия победы хоста — отдельно от своих сохранённых.
  roomGoals = settings.goals && MODES[settings.mode] ? { mode: settings.mode, goals: settings.goals } : null;
  refreshMenuDetails(settings.lineup);
  if (settings.difficulty) dom.difficultySelect.value = settings.difficulty;
  if (Array.isArray(settings.slots)) {
    squad.slots = Array.from({ length: PARTY_SIZE - 1 }, (_, index) => (settings.slots[index] === "bot" ? "bot" : "open"));
  }
  squad.mode = "friends";
}

function myRoomPlayer() {
  return net.inRoom() ? net.net.room.players.find((player) => player.id === net.net.you) : null;
}

function button(text, className, onClick, disabled = false) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = className;
  element.textContent = text;
  element.disabled = disabled;
  element.addEventListener("click", onClick);
  return element;
}

function renderNetRoom() {
  const room = net.net.room;
  const status = net.net.status;
  if (!room) {
    const input = document.createElement("input");
    input.className = "net-code";
    input.maxLength = 5;
    input.placeholder = "КОД";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("aria-label", "Код комнаты");
    input.addEventListener("input", () => {
      input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && input.value.length === 5) joinRoomFromMenu(input.value);
    });
    const busy = status === "connecting";
    const row = document.createElement("div");
    row.className = "net-row";
    row.append(
      button(busy ? "Подключаюсь…" : "Создать комнату", "net-button primary", createRoomFromMenu, busy),
      input,
      button("Войти", "net-button", () => input.value.length === 5 && joinRoomFromMenu(input.value), busy)
    );
    dom.netRoom.replaceChildren(row);
    return;
  }
  const code = document.createElement("span");
  code.className = "net-room-code";
  code.textContent = room.room;
  const label = document.createElement("span");
  label.className = "net-room-label";
  label.textContent = status === "reconnecting" ? "Восстанавливаю связь…" : "Комната";
  const copy = button("Ссылка", "net-button", async () => {
    const url = location.origin + location.pathname + "?room=" + room.room;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Ссылка скопирована");
    } catch (error) {
      showToast("Код комнаты: " + room.room);
    }
  });
  const leave = button("Выйти", "net-button", () => net.leaveRoom());
  const row = document.createElement("div");
  row.className = "net-row";
  row.append(label, code, copy, leave);
  dom.netRoom.replaceChildren(row);
}

// Плашка команды у игрока в списке
function teamBadge(player, room) {
  if (!room.teams) return null;
  const badge = document.createElement("span");
  badge.className = "team-badge team-" + player.team;
  badge.textContent = TEAM_NAMES[player.team] || "Команда " + (player.team + 1);
  return badge;
}

// Команды поровну: нельзя в ту, где игроков больше всех (сервер проверяет так же).
function teamCounts(room, except) {
  const counts = Array.from({ length: room.teams }, () => 0);
  const bots = roomTeamBots() || [];
  for (let team = 0; team < counts.length; team += 1) counts[team] += bots[team] || 0;
  for (const player of room.players) if (player.id !== except && counts[player.team] !== undefined) counts[player.team] += 1;
  return counts;
}

function teamOpen(room, team, playerId) {
  const counts = teamCounts(room, playerId);
  const max = Math.max(...counts);
  return counts[team] < max || max === Math.min(...counts);
}

// Команды: у каждой — кнопка «перейти» с числом участников, ниже боты (хост меняет их «−/+»).
function renderTeamPicker(room) {
  if (!room || !room.teams) return null;
  const counts = teamCounts(room);
  const bots = roomTeamBots() || [];
  const players = playersInTeams(room.teams);
  const host = room.host === room.you;
  const me = room.players.find((player) => player.id === room.you);
  const row = document.createElement("div");
  row.className = "team-picker";
  const label = document.createElement("span");
  label.className = "net-room-label";
  label.textContent = "Команды";
  row.append(label);
  for (let team = 0; team < room.teams; team += 1) {
    const column = document.createElement("div");
    column.className = "team-column";
    const mine = me && me.team === team;
    const open = mine || teamOpen(room, team, room.you);
    const choice = button((TEAM_NAMES[team] || "Команда " + (team + 1)) + " · " + counts[team],
      "team-choice team-" + team + (mine ? " active" : ""), () => net.setTeam(team), !open || mine);
    choice.title = mine ? "Ты здесь" : open ? "Перейти" : "Здесь участников больше, чем в других командах";
    const line = document.createElement("div");
    line.className = "team-bots";
    const text = document.createElement("span");
    text.textContent = players[team] + " " + plural(players[team], "игрок", "игрока", "игроков") +
      " · " + bots[team] + " " + plural(bots[team], "бот", "бота", "ботов");
    line.append(text);
    if (host) {
      // Менять можно и во время боя — состав для следующего.
      const minus = button("−", "bot-step", () => changeBots(team, -1), bots[team] <= 0);
      minus.title = "Убрать бота";
      const plus = button("+", "bot-step", () => changeBots(team, 1), players[team] + bots[team] >= TEAM_CAP);
      plus.title = players[team] + bots[team] >= TEAM_CAP ? "В команде уже " + TEAM_CAP + " танка" : "Добавить бота";
      line.append(minus, plus);
    }
    column.append(choice, line);
    row.append(column);
  }
  return row;
}

function renderSquad() {
  const room = net.net.room;
  if (room) squad.mode = "friends";
  for (const option of dom.squadOptions) {
    const active = option.dataset.squad === squad.mode;
    option.classList.toggle("active", active);
    option.setAttribute("aria-checked", String(active));
    option.disabled = Boolean(room) && !active;
  }
  dom.squadLobby.hidden = squad.mode !== "friends";
  if (squad.mode !== "friends") return;
  renderNetRoom();
  const campaign = menuTab === "campaign";
  const host = !room || room.host === room.you;
  const tiles = [];
  if (!room) {
    const you = document.createElement("div");
    you.className = "squad-slot you";
    you.textContent = "★ " + cleanName(dom.playerName.value);
    tiles.push(you);
  } else {
    for (const player of room.players) {
      const tile = document.createElement("div");
      tile.className = "squad-slot player" + (player.id === room.you ? " you" : "") + (player.away ? " away" : "");
      const name = document.createElement("span");
      name.className = "slot-name";
      name.textContent = (player.id === room.host ? "★ " : "") + player.name;
      tile.title = player.away ? "Нет связи — ждём" : player.ready ? "Готов" : "";
      tile.append(name);
      const mark = document.createElement("span");
      mark.className = "slot-mark";
      mark.textContent = player.away ? "…" : player.id !== room.host && player.ready ? "✓" : "";
      tile.append(mark);
      const badge = teamBadge(player, room);
      if (badge) tile.append(badge);
      if (host && player.id !== room.you) {
        const kick = button("✕", "slot-kick", () => net.kick(player.id));
        kick.title = "Выгнать";
        tile.append(kick);
      }
      tiles.push(tile);
    }
  }
  if (campaign) {
    // Места «для друга» занимают вошедшие друзья, остальные — бот или свободно.
    let friendsLeft = friendsInRoom();
    squad.slots.forEach((slot, index) => {
      if (slot === "open" && friendsLeft > 0) {
        friendsLeft -= 1;
        return;
      }
      const tile = button(slot === "bot" ? "Бот-напарник" : room ? "Ждём друга" : "Место для друга", "squad-slot " + slot, () => {
        squad.slots[index] = slot === "bot" ? "open" : "bot";
        renderSquad();
      }, !host || (room && room.phase !== "lobby"));
      tile.title = host ? "Нажми, чтобы поменять" : "";
      tiles.push(tile);
    });
  }
  const picker = renderTeamPicker(room);
  dom.squadSlots.replaceChildren(...(picker ? [picker] : []), ...tiles);
  dom.squadSlots.classList.toggle("versus", !campaign);
  dom.squadNote.textContent = squadNote(room, campaign);
  syncLobby();
}

function squadNote(room, campaign) {
  const party = partyOf({ squad, netHumans: Array.from({ length: friendsInRoom() }) });
  const tougher = Math.round((party.scale - 1) * 100);
  const strength = campaign ? "В отряде танков: " + party.size + (tougher ? " · враги крепче на " + tougher + "%" : "") + "." : "";
  if (net.net.error && !room) return net.net.error;
  if (!room) {
    return "Создай комнату и отправь код друзьям — или введи код, который прислал друг. " +
      (campaign ? "Свободное место можно отдать боту-напарнику. " + strength : "Места без друзей займут боты.");
  }
  const guests = room.players.filter((player) => player.id !== room.host);
  const ready = guests.filter((player) => player.ready).length;
  if (room.host === room.you) {
    const who = guests.length ? "Готовы: " + ready + " из " + guests.length + ". " : "Отправь друзьям код или ссылку. ";
    return who + (room.phase === "playing" ? "Бой идёт. " : "Начни, когда все готовы. ") + strength;
  }
  const settings = room.settings || {};
  const what = settings.tab === "versus"
    ? (MODES[settings.mode] || MODES.ffa).label
    : "Кампания · " + ((MISSIONS.find((mission) => mission.id === settings.mission) || {}).title || "");
  const ask = room.teams ? "выбери команду и нажми «Я готов»" : "нажми «Я готов»";
  return "Хост выбрал: " + what + ". " + (room.phase === "playing"
    ? "Бой уже идёт — " + ask + ", войдёшь со следующим боем."
    : ask[0].toUpperCase() + ask.slice(1) + ".");
}

// --- Кампания в меню ---
const starText = (count) => "★".repeat(count) + "☆".repeat(3 - count);

// Какой мир открыт в меню: по умолчанию тот, где выбранная миссия.
let viewWorld = null;

function worldOfMission(missionId) {
  return Math.max(0, WORLDS.findIndex((world) => world.missions.some((mission) => mission.id === missionId)));
}

// Основная кампания и DLC — разные разделы меню; у мира DLC подпись «DLC», у основных — номер.
function sectionWorlds(world) {
  return WORLDS.filter((candidate) => Boolean(candidate.dlc) === Boolean(world.dlc));
}

function worldLabel(world) {
  return world.dlc ? "DLC · " + world.title : "Мир " + (sectionWorlds(world).indexOf(world) + 1) + " · " + world.title;
}

function showWorld(index) {
  viewWorld = Math.max(0, Math.min(WORLDS.length - 1, index));
  const progress = loadProgress();
  // Выбираем последнюю открытую миссию этого мира, если такая есть.
  const open = WORLDS[viewWorld].missions.filter((mission) => isMissionUnlocked(mission.id, progress));
  if (open.length && !net.isGuest()) selectedMission = open[open.length - 1].id;
  renderCampaign();
}

function renderCampaign() {
  const progress = loadProgress();
  const worldIndex = viewWorld ?? worldOfMission(selectedMission);
  const world = WORLDS[worldIndex];
  const total = world.missions.reduce((sum, mission) => sum + (progress[mission.id] || 0), 0);
  const locked = !isMissionUnlocked(world.missions[0].id, progress);
  const section = sectionWorlds(world);
  dom.worldTitle.textContent = worldLabel(world) + (locked ? " 🔒" : "");
  dom.worldPrev.disabled = section.indexOf(world) === 0;
  dom.worldNext.disabled = section.indexOf(world) === section.length - 1;
  for (const button of dom.campaignSections) {
    const active = (button.dataset.section === "dlc") === Boolean(world.dlc);
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  }
  const sideProgress = loadSideProgress();
  const sideTotal = world.missions.reduce((sum, mission) => sum + (mission.side || []).length, 0);
  const sideDone = world.missions.reduce((sum, mission) => sum + sideDoneCount(mission, sideProgress), 0);
  const quests = worldQuestProgress(world);
  const questsDone = quests.filter((entry) => entry.done).length;
  dom.worldStars.textContent = "★ " + total + " / " + world.missions.length * 3 + (sideTotal ? "   ◆ " + sideDone + " / " + sideTotal : "") +
    (quests.length ? "   🏅 " + questsDone + " / " + quests.length : "");
  renderWorldQuests(world, quests, locked);
  dom.missionList.replaceChildren(...world.missions.map((mission, index) => {
    const unlocked = isMissionUnlocked(mission.id, progress);
    const card = document.createElement("button");
    card.type = "button";
    card.className = "mission-card" + (mission.id === selectedMission ? " selected" : "") + (mission.boss ? " boss" : "");
    card.disabled = !unlocked || net.isGuest(); // в комнате миссию выбирает хост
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
    if ((mission.side || []).length && unlocked) {
      // Доп. задания — рядом со звёздами, той же строкой
      const side = document.createElement("span");
      side.className = "mission-card-side";
      side.textContent = " ◆ " + sideDoneCount(mission, sideProgress) + "/" + mission.side.length;
      stars.append(side);
    }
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
  goals.textContent = starLabels(mission).map((label) => "★ " + label).join("   ") + sideLine(mission);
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
  const soon = UPCOMING_WORLDS.length ? "Скоро: " + UPCOMING_WORLDS.join(", ") + "." : "";
  dom.worldUpcoming.textContent = world.dlc
    ? "Дополнение: открыто сразу и проходится отдельно от основной кампании."
    : locked
      ? ("Мир откроется после победы над боссом прошлого мира. " + soon).trim()
      : soon;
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
  // В комнате командный состав задают боты у команд, а не «N на N».
  if (!campaign && net.inRoom() && lobbyTeams()) dom.lineupSelect.closest(".menu-setting").hidden = true;
  const guest = net.isGuest();
  for (const button of dom.menuTabs) button.disabled = guest && button.dataset.tab !== menuTab;
  for (const select of [dom.modeSelect, dom.lineupSelect, dom.goalSelect, dom.timeSelect, dom.difficultySelect]) select.disabled = guest;
  if (overlayKind === "menu") {
    dom.title.textContent = campaign ? "Кампания" : "Новый бой";
    dom.copy.textContent = guest
      ? "Ты в комнате друга: миссию и режим выбирает хост. Корпус и пушку выбери сам."
      : campaign
        ? "Проходи миссии по порядку, мир за миром. Нажми на миссию, чтобы узнать её историю."
        : "Выбери режим, корпус и пушку. Остальные места займут боты.";
    applyPrimary(campaign ? "Начать миссию" : "В бой");
  }
  if (campaign) renderCampaign();
  else renderSquad();
}

// Гости на связи, которые ещё не нажали «Я готов».
function guestsReady() {
  const room = net.net.room;
  const guests = room ? room.players.filter((player) => player.id !== room.host && !player.away) : [];
  return { ready: guests.filter((player) => player.ready).length, total: guests.length };
}

// Главная кнопка окна. В комнате гость не начинает бой, а отмечается «готов»;
// хост начинает бой (gated), только когда готовы все гости, — до этого кнопка ждёт.
let primaryNormal = "";
let primaryGated = false;
let primaryLocked = false;
function applyPrimary(normal, gated = true, locked = false) {
  primaryNormal = normal;
  primaryGated = gated;
  primaryLocked = locked;
  updatePrimary();
}

function updatePrimary() {
  let text = primaryNormal;
  let disabled = primaryLocked;
  if (primaryGated && net.isGuest()) {
    const me = myRoomPlayer();
    text = me && me.ready ? "Не готов" : "Я готов";
  } else if (primaryGated && net.isHost()) {
    const { ready, total } = guestsReady();
    if (ready < total) {
      text = "Ждём готовности · " + ready + " из " + total;
      disabled = true;
    }
  }
  dom.primaryButton.textContent = text;
  dom.primaryButton.disabled = disabled;
  // «Повторить миссию» хоста тоже ждёт готовности
  dom.retryButton.disabled = disabled;
}

// Меню и кнопки окна перерисовать после изменения комнаты.
export function refreshMenu() {
  if (overlayKind === "menu" && !dom.overlay.hidden) setMenuTab(menuTab);
  else {
    renderSquad();
    if (!dom.overlay.hidden && overlayKind !== "pause") updatePrimary();
  }
}

export function currentSquad() {
  return { mode: squad.mode, slots: squad.slots.slice() };
}

export function selectMission(missionId) {
  if (MISSIONS.some((mission) => mission.id === missionId)) {
    selectedMission = missionId;
    viewWorld = null;
  }
}

// --- Окна ---
function showOverlay(kind, title, copy, primary, secondary) {
  overlayKind = kind;
  dom.title.textContent = title;
  dom.copy.textContent = copy;
  dom.menuForm.hidden = kind !== "menu";
  dom.menuTabs[0].parentElement.hidden = kind !== "menu";
  dom.squadPanel.hidden = kind !== "menu";
  dom.nameField.hidden = kind !== "menu";
  dom.primaryButton.disabled = false;
  dom.retryButton.disabled = false;
  primaryGated = false;
  primaryLocked = false;
  dom.campaignPanel.hidden = kind !== "menu" || menuTab !== "campaign";
  dom.resultTable.hidden = kind !== "result";
  dom.missionStars.hidden = kind !== "mission-result";
  dom.missionStory.hidden = kind !== "mission-story";
  dom.missionAfter.hidden = true;
  dom.audioSettings.hidden = kind !== "menu" && kind !== "pause";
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
  const where = worldLabel(world) + " · " +
    (mission.boss ? "Босс мира" : "Миссия " + number + " из " + world.missions.length);
  showOverlay("mission-story", mission.title, where, "Начать миссию", "Назад");
  applyPrimary("Начать миссию");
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
  goals.textContent = starLabels(mission).map((text) => "★ " + text).join("   ") + sideLine(mission);
  const team = document.createElement("p");
  team.className = "mission-squad";
  team.textContent = "Отряд: " + squadSummary();
  task.append(label, brief, goals, team);
  dom.missionStory.replaceChildren(...story, task);
  dom.primaryButton.focus({ preventScroll: true });
}

// Доп. задания в брифинге: сколько их и сколько уже сделано. Какие именно — узнаешь в бою.
function sideLine(mission) {
  const count = (mission.side || []).length;
  if (!count) return "";
  const relic = mission.relic ? "   ✦ Находка: " + (loadRelics()[mission.id] ? "найдена" : "спрятана где-то на карте") : "";
  return "   ◆ Доп. задания: " + sideDoneCount(mission) + " из " + count + " (ищи на карте)" + relic;
}

// Задания мира: список с полосками прогресса под описанием миссии.
function renderWorldQuests(world, quests, locked) {
  if (!quests.length || locked) {
    dom.worldQuests.replaceChildren();
    dom.worldQuests.hidden = true;
    return;
  }
  dom.worldQuests.hidden = false;
  const head = document.createElement("strong");
  head.textContent = "🏅 Задания мира «" + world.title + "»";
  const list = document.createElement("ul");
  list.append(...quests.map(({ quest, have, need, done }) => {
    const item = document.createElement("li");
    item.className = done ? "done" : "";
    const title = document.createElement("span");
    title.className = "world-quest-title";
    title.textContent = (done ? "🏅 " : "○ ") + quest.title;
    const count = document.createElement("span");
    count.className = "world-quest-count";
    count.textContent = have + " / " + need;
    const text = document.createElement("span");
    text.className = "world-quest-text";
    text.textContent = quest.text;
    const bar = document.createElement("span");
    bar.className = "world-quest-bar";
    const fill = document.createElement("span");
    fill.style.width = Math.round(have / need * 100) + "%";
    bar.append(fill);
    item.append(title, count, text, bar);
    return item;
  }));
  dom.worldQuests.replaceChildren(head, list);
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
  const guest = net.isGuest();
  showOverlay("mission-result", title, copy, primary, "В меню");
  // Следующий бой в комнате начнётся, когда все гости нажмут «Я готов».
  const last = info.success && !info.nextId;
  if (guest && last) applyPrimary("Ждём хоста…", false, true);
  else applyPrimary(primary, !last);
  dom.retryButton.hidden = !info.success || guest;
  dom.missionStars.replaceChildren(...info.stars.map((earned, index) => {
    const item = document.createElement("li");
    item.className = earned ? "earned" : "";
    const star = document.createElement("span");
    star.className = "mission-star";
    star.textContent = earned ? "★" : "☆";
    item.append(star, info.labels[index]);
    return item;
  }), ...(info.side || []).map((quest) => {
    const item = document.createElement("li");
    item.className = "side" + (quest.done ? " earned" : "");
    const mark = document.createElement("span");
    mark.className = "mission-star";
    mark.textContent = quest.done ? "◆" : "◇";
    item.append(mark, quest.title + (quest.done ? " · " + quest.reward : ""));
    return item;
  }), ...(info.relic ? [info.relic] : []).map((relic) => {
    const item = document.createElement("li");
    item.className = "relic" + (relic.found && !relic.lost ? " earned" : "");
    const mark = document.createElement("span");
    mark.className = "mission-star";
    mark.textContent = relic.found ? "✦" : "✧";
    item.append(mark, relic.found
      ? (relic.lost ? relic.name + " найдена, но миссия провалена — не засчитано" : "Находка мира: " + relic.name)
      : "Находка мира не найдена: " + relic.name);
    return item;
  }), ...(info.worldQuests || []).map((title) => {
    const item = document.createElement("li");
    item.className = "world earned";
    const mark = document.createElement("span");
    mark.className = "mission-star";
    mark.textContent = "🏅";
    item.append(mark, "Задание мира выполнено: " + title);
    return item;
  }));
  dom.missionAfter.textContent = info.storyAfter || "";
  dom.missionAfter.hidden = !info.storyAfter;
  if (info.nextId) {
    selectedMission = info.nextId;
    viewWorld = null;
  }
}

export function showPause() {
  if (net.inRoom()) {
    // Сетевой бой не останавливается: это меню поверх игры.
    showOverlay("pause", "Меню", "Бой идёт дальше — остальные играют.", "Продолжить",
      net.isHost() ? "Закончить бой для всех" : "Выйти из комнаты");
    return;
  }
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
  applyPrimary("Ещё раз");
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
  updateReloadButton();
}

// Кнопка перезарядки на телефоне: сколько снарядов осталось, крутится во время перезарядки.
const touchReloadButton = $("touchReloadButton");
const touchReloadAmmo = $("touchReloadAmmo");
function updateReloadButton() {
  const player = game.player;
  const show = game.phase === "running" && player && player.alive;
  touchReloadButton.hidden = !show;
  updateModuleButton(player);
  if (!show) return;
  const weapon = WEAPONS[player.weaponId] || WEAPONS.smoke;
  const reloading = player.reloadTimer > 0;
  touchReloadButton.classList.toggle("busy", reloading);
  touchReloadButton.classList.toggle("empty", !reloading && player.ammo === 0);
  touchReloadAmmo.textContent = reloading ? "…" : player.ammo + "/" + weapon.magazine;
}

// Кнопка модуля на телефоне: значок и заполнение по кругу, пока идёт перезарядка модуля.
const touchModuleButton = $("touchModuleButton");
const touchModuleIcon = $("touchModuleIcon");
function updateModuleButton(player) {
  const module = player && MODULES[player.moduleId];
  touchModuleButton.hidden = !module || !player.alive || game.phase !== "running";
  if (touchModuleButton.hidden) return;
  touchModuleIcon.textContent = module.icon;
  touchModuleButton.setAttribute("aria-label", "Модуль: " + module.label);
  const ready = 1 - Math.min(1, (player.moduleCooldown || 0) / module.cooldown);
  touchModuleButton.style.setProperty("--ready", ready);
  touchModuleButton.classList.toggle("ready", ready >= 1);
}
