// --- ИНТЕРФЕЙС: меню, пауза, итоги, счёт, всплывающие сообщения ---
import { DEFAULT_STATUS, HULLS, HULL_IDS, TEAM_NAMES } from "./config.js";
import { game } from "./state.js";
import { recordEvent } from "./effects.js";
import { MODES, MODE_IDS, TIME_OPTIONS, cleanGoals, describeMode, goalWord, teamCap, timeLabel } from "./modes.js";
import { WEAPONS, WEAPON_IDS } from "./weapons.js";
import { MODULES, MODULE_IDS } from "./modules.js";
import { MISSIONS, SPEAKERS, UPCOMING_WORLDS, WORLDS } from "./missions.js";
import { MODULE_REWARDS, PARTY_SIZE, isMissionUnlocked, loadProgress, moduleLocked, partyOf, starLabels } from "./campaign.js";
import { REWARD_TEXT, loadRelics, loadSideProgress, sideDoneCount } from "./sidequests.js";
import { loadKillStats, worldQuestProgress } from "./worldquests.js";
import { closeArt, galleryCount, renderGallery } from "./gallery.js";
import * as net from "./net.js";
import { getVolume, onVolumeChange, setVolume } from "./sound.js";
import { setSharpness, sharpness } from "./render.js";
import { enemyArrows, setEnemyArrows } from "./alerts.js";
import { setVsync, vsync } from "./vsync.js";
import { fpsShown, setFpsShown } from "./fps.js";
import { renderTutorial } from "./tutorial.js";
import { guestLocals } from "./netplay.js";
import { applyLoadout } from "./match.js";
import { COUCH_MAX, PLAYER_COLORS, assignPad, cleanCouchName, couch, humanCap, nextCouchName, playerColor, joinFromMenu, removeCouchPlayer, updateCouchPlayer } from "./couch.js";
import { connectedPadKinds, connectedPads, padInfo, padLabel, padLabelFor } from "./gamepad.js";
import { TEXT } from "./texts.js";
import { commandable } from "./orders.js";
import { DAYTIMES, MAP_CHOICES, SEASONS, mapLabel } from "./arenas.js";
import { strikeLeft } from "./support.js";

const $ = (id) => document.getElementById(id);
export const dom = {
  overlay: $("overlay"),
  kicker: $("dialogKicker"),
  menuHome: $("menuHome"),
  homeButtons: [...document.querySelectorAll(".home-button")],
  homeCampaignNote: $("homeCampaignNote"),
  homeFriendsNote: $("homeFriendsNote"),
  homeGalleryNote: $("homeGalleryNote"),
  galleryPanel: $("galleryPanel"),
  loadoutFold: $("loadoutFold"),
  loadoutSummary: $("loadoutSummary"),
  dialogButtons: $("dialogButtons"),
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
  mapSelect: $("mapSelect"),
  seasonSelect: $("seasonSelect"),
  daytimeSelect: $("daytimeSelect"),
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
  couchPanel: $("couchPanel"),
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
  standingsTable: $("standingsTable"),
  standingsHead: $("standingsHead"),
  standingsBody: $("standingsBody"),
  resultBody: $("resultBody"),
  primaryButton: $("primaryButton"),
  secondaryButton: $("secondaryButton"),
  pauseButton: $("pauseButton"),
  touchPauseButton: $("touchPauseButton"),
  gameStatus: $("gameStatus"),
  scoreChips: $("scoreChips"),
  gameActions: document.querySelector(".game-actions"),
  toast: $("gameToast"),
  audioSettings: $("audioSettings"),
  pauseLoadout: $("pauseLoadout"),
  effectsVolume: $("effectsVolume"),
  effectsVolumeValue: $("effectsVolumeValue"),
  musicVolume: $("musicVolume"),
  musicVolumeValue: $("musicVolumeValue"),
  sharpness: $("sharpness"),
  sharpnessValue: $("sharpnessValue"),
  enemyArrows: $("enemyArrows"),
  enemyArrowsValue: $("enemyArrowsValue"),
  vsync: $("vsync"),
  vsyncValue: $("vsyncValue"),
  showFps: $("showFps"),
  showFpsValue: $("showFpsValue")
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
  dom[output].textContent = percent ? percent + "%" : TEXT.ui["showVolume.1"];
  dom[input].style.setProperty("--fill", percent + "%");
}

function initVolumeSliders() {
  for (const [kind, input] of VOLUME_SLIDERS) {
    showVolume(kind, getVolume(kind));
    dom[input].addEventListener("input", () => setVolume(kind, Number(dom[input].value) / 100));
  }
  onVolumeChange(showVolume);
  // Чёткость поля (render.js): 50 / 75 / 100% разрешения
  const showSharpness = (value) => {
    dom.sharpness.value = String(value);
    dom.sharpnessValue.textContent = value + "%";
    dom.sharpness.style.setProperty("--fill", ((value - 50) * 2) + "%");
  };
  showSharpness(sharpness());
  dom.sharpness.addEventListener("input", () => showSharpness(setSharpness(Number(dom.sharpness.value))));
  // Вертикальная синхронизация (vsync.js)
  const showVsync = (on) => {
    dom.vsync.checked = on;
    dom.vsyncValue.textContent = TEXT.ui[on ? "switch.on" : "switch.off"];
  };
  showVsync(vsync());
  dom.vsync.addEventListener("change", () => showVsync(setVsync(dom.vsync.checked)));
  // Счётчик FPS в углу поля (fps.js)
  const showFpsSwitch = (on) => {
    dom.showFps.checked = on;
    dom.showFpsValue.textContent = TEXT.ui[on ? "switch.on" : "switch.off"];
  };
  showFpsSwitch(fpsShown());
  dom.showFps.addEventListener("change", () => showFpsSwitch(setFpsShown(dom.showFps.checked)));
  // Стрелки врагов у края экрана (alerts.js)
  const showArrows = (on) => {
    dom.enemyArrows.checked = on;
    dom.enemyArrowsValue.textContent = TEXT.ui[on ? "switch.on" : "switch.off"];
  };
  showArrows(enemyArrows());
  dom.enemyArrows.addEventListener("change", () => showArrows(setEnemyArrows(dom.enemyArrows.checked)));
}

const SETTINGS_KEY = "capture.settings";
let toastTimer = 0;
let chipValues = [];
let timerValue = null;
let overlayKind = "menu";
let menuTab = "campaign";
// Страница главного меню: home — заставка с кнопками, остальные — по одной задаче на экран.
let menuPage = "home";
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
// Личное сообщение своему у общего экрана — с его именем («Игрок 2: Ты снова в бою»).
// urgent — сюжетная реплика, которую нельзя ждать в очереди: показывается сразу (очередь уведомлений сбрасывается)
export function announce(message, forActor, urgent = false) {
  if (game.demo) return; // бой за меню идёт молча
  if (forActor && forActor !== game.player) {
    if (forActor.remote) recordEvent(["say", message, forActor.netId]);
    if (!forActor.local) return;
  }
  if (forActor && game.locals.length) message = forActor.name + ": " + message;
  if (!forActor) recordEvent(["say", message, 0, urgent ? 1 : 0]);
  setStatus(message);
  game.announceTimer = toastDuration(message) / 1000;
  if (message && message !== DEFAULT_STATUS) showToast(message, urgent);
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

// «Бор: Вперёд» — карточка говорящего (значок, имя, кто он, текст); «Игрок 2: …» — подсказка с именем игрока
// его цветом; остальное — простая подсказка.
function splitSpeaker(message) {
  const match = /^([^:]{1,24}): ([\s\S]+)$/.exec(message);
  if (!match) return null;
  const [, who, text] = match;
  if (SPEAKERS[who]) return { who, text, speaker: SPEAKERS[who] };
  const player = game.actors.find((actor) => actor.name === who && (actor === game.player || actor.local));
  return player ? { who, text, player } : null;
}

// Круглая аватарка говорящего в элемент face; нет картинки или не загрузилась — значок.
function fillFace(face, speaker) {
  face.classList.toggle("has-avatar", Boolean(speaker.avatar));
  if (!speaker.avatar) {
    face.textContent = speaker.icon || "";
    return;
  }
  const image = document.createElement("img");
  image.alt = "";
  image.decoding = "async";
  image.addEventListener("error", () => {
    face.classList.remove("has-avatar");
    face.textContent = speaker.icon || "";
  }, { once: true });
  image.src = speaker.avatar;
  face.replaceChildren(image);
}

function fillToast(message) {
  const parsed = splitSpeaker(message);
  dom.toast.classList.remove("radio", "player-line");
  dom.toast.style.removeProperty("--speaker");
  if (!parsed) {
    dom.toast.textContent = message;
    return;
  }
  const text = document.createElement("span");
  text.className = "toast-text";
  text.textContent = parsed.text;
  if (parsed.player) {
    dom.toast.classList.add("player-line");
    dom.toast.style.setProperty("--speaker", playerColor(parsed.player));
    const who = document.createElement("b");
    who.className = "toast-who";
    who.textContent = parsed.who + ":";
    dom.toast.replaceChildren(who, " ", text);
    return;
  }
  dom.toast.classList.add("radio");
  dom.toast.style.setProperty("--speaker", parsed.speaker.color);
  const face = document.createElement("span");
  face.className = "toast-face";
  fillFace(face, parsed.speaker);
  const who = document.createElement("span");
  who.className = "toast-who";
  who.textContent = parsed.who;
  const role = document.createElement("small");
  role.textContent = parsed.speaker.role;
  who.append(" ", role);
  const body = document.createElement("span");
  body.className = "toast-body";
  body.append(who, text);
  dom.toast.replaceChildren(face, body);
}

function displayToast(message) {
  fillToast(message);
  dom.toast.dataset.message = message;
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

export function showToast(message, urgent = false) {
  if (dom.toast.classList.contains("visible") && dom.toast.dataset.message === message) return;
  if (urgent) {
    // Срочное: старые уведомления из очереди не нужны, текущее сменяется сразу
    toastQueue.length = 0;
    window.clearTimeout(toastNextTimer);
    displayToast(message);
    return;
  }
  if (toastQueue.includes(message)) return;
  toastQueue.push(message);
  // Не копим старьё: если сообщений много, самые старые из очереди пропускаем.
  while (toastQueue.length > 3) toastQueue.shift();
  pumpToasts();
}

// --- Меню ---
function fillSelect(select, entries) {
  select.replaceChildren(...entries.map(([value, label, disabled]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    option.disabled = Boolean(disabled);
    return option;
  }));
}

// Модули для выбора: закрытые награды — с замком и недоступны (campaign.js, MODULE_REWARDS).
function moduleEntries() {
  const progress = loadProgress();
  return MODULE_IDS.map((id) => {
    const locked = moduleLocked(id, progress);
    return [id, (locked ? "🔒 " : MODULES[id].icon + " ") + MODULES[id].label + (locked ? " — " + MODULE_REWARDS[id].text : ""), locked];
  });
}

// Перестроить список модулей (после победы, открывшей новый); закрытый выбранный — меняем на рывок.
export function refreshModuleOptions() {
  const value = dom.moduleSelect.value;
  fillSelect(dom.moduleSelect, moduleEntries());
  dom.moduleSelect.value = MODULES[value] && !moduleLocked(value) ? value : "dash";
  refreshMenuDetails();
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
  dom.goalLabel.textContent = TEXT.ui["refreshMenuDetails.1"];
  dom.goalSelect.title = mode.goal.label;
  dom.goalSelect.setAttribute("aria-label", mode.goal.label);
  fillSelect(dom.goalSelect, mode.goal.options.map((value) => [value, value + " " + goalWord(mode.id, value)]));
  fillSelect(dom.timeSelect, TIME_OPTIONS.map((value) => [value, timeLabel(value)]));
  dom.goalSelect.value = String(goals.score);
  dom.timeSelect.value = String(goals.time);
  dom.lineupLabel.textContent = mode.lineup.label;
  const current = preferredLineup || dom.lineupSelect.value;
  fillSelect(dom.lineupSelect, mode.lineup.options.map((option) => [option.value, option.label]));
  dom.lineupSelect.value = mode.lineup.options.some((option) => option.value === current) ? current : mode.lineup.fallback;
  // Больше 12 танков на маленькой карте режима — тесно: подсказываем взять большую
  const crowd = mode.roster(dom.lineupSelect.value).length > 12 && dom.mapSelect.value === "auto";
  dom.modeDescription.textContent = describeMode(mode, goals) + (crowd ? " " + TEXT.ui["bigBattle.map"] : "");
  dom.hullDescription.textContent = (HULLS[dom.hullSelect.value] || HULLS.medium).description;
  dom.weaponDescription.textContent = (WEAPONS[dom.weaponSelect.value] || WEAPONS.smoke).description;
  dom.moduleDescription.textContent = (MODULES[dom.moduleSelect.value] || MODULES.dash).description;
  updateLoadoutSummary();
}

// Свёрнутое «Танк»: что выбрано, одной строкой.
function updateLoadoutSummary() {
  const module = MODULES[dom.moduleSelect.value];
  const difficulty = dom.difficultySelect.selectedOptions[0];
  dom.loadoutSummary.textContent = [
    (HULLS[dom.hullSelect.value] || HULLS.medium).label,
    (WEAPONS[dom.weaponSelect.value] || WEAPONS.smoke).label,
    module ? module.icon + " " + module.label : "",
    difficulty ? difficulty.textContent : ""
  ].filter(Boolean).join(" · ");
}

export function initMenu() {
  initVolumeSliders();
  fillSelect(dom.modeSelect, MODE_IDS.map((id) => [id, MODES[id].label]));
  fillSelect(dom.hullSelect, HULL_IDS.map((id) => [id, HULLS[id].label]));
  fillSelect(dom.weaponSelect, WEAPON_IDS.map((id) => [id, WEAPONS[id].label]));
  fillSelect(dom.moduleSelect, moduleEntries());
  fillSelect(dom.mapSelect, MAP_CHOICES.map((id) => [id, mapLabel(id)]));
  fillSelect(dom.seasonSelect, SEASONS.map((id) => [id, TEXT.maps.seasons[id]]));
  fillSelect(dom.daytimeSelect, DAYTIMES.map((id) => [id, TEXT.maps.daytimes[id]]));
  const saved = loadSettings();
  if (MAP_CHOICES.includes(saved.map)) dom.mapSelect.value = saved.map;
  if (SEASONS.includes(saved.season)) dom.seasonSelect.value = saved.season;
  if (DAYTIMES.includes(saved.daytime)) dom.daytimeSelect.value = saved.daytime;
  if (saved.goalsByMode && typeof saved.goalsByMode === "object") goalsByMode = saved.goalsByMode;
  dom.playerName.value = saved.name || "";
  if (MODES[saved.mode]) dom.modeSelect.value = saved.mode;
  if (HULLS[saved.hull]) dom.hullSelect.value = saved.hull;
  else dom.hullSelect.value = "medium";
  if (WEAPONS[saved.weapon]) dom.weaponSelect.value = saved.weapon;
  if (MODULES[saved.module] && !moduleLocked(saved.module)) dom.moduleSelect.value = saved.module;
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
  dom.lineupSelect.addEventListener("change", () => {
    refreshMenuDetails();
    renderSquad();
  });
  // В комнате хост сразу разошлёт карту, время года и суток
  for (const select of [dom.mapSelect, dom.seasonSelect, dom.daytimeSelect]) select.addEventListener("change", () => {
    refreshMenuDetails();
    renderSquad();
  });
  const goalsChanged = () => {
    goalsByMode[dom.modeSelect.value] = { score: Number(dom.goalSelect.value), time: Number(dom.timeSelect.value) };
    refreshMenuDetails();
    renderSquad(); // в комнате хост сразу разошлёт новые условия
  };
  dom.goalSelect.addEventListener("change", goalsChanged);
  dom.timeSelect.addEventListener("change", goalsChanged);
  dom.difficultySelect.addEventListener("change", () => {
    updateLoadoutSummary();
    renderSquad();
  });
  for (const homeButton of dom.homeButtons) {
    homeButton.addEventListener("click", () => (homeButton.dataset.page === "gallery" ? showGallery() : openMenuPage(homeButton.dataset.page)));
  }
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
  return String(value || "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 16) || TEXT.ui["cleanName.1"];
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
    map: dom.mapSelect.value,
    season: dom.seasonSelect.value,
    daytime: dom.daytimeSelect.value,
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
  if (squad.mode === "solo" && !net.inRoom()) return TEXT.ui["squadSummary.1"];
  const friends = friendsInRoom();
  const bots = Math.max(0, squad.slots.filter((slot) => slot === "bot").length);
  const parts = [TEXT.ui["squadSummary[0]"]];
  if (friends) parts.push(friends + " " + plural(friends, TEXT.ui["squadSummary.2"], TEXT.ui["squadSummary.3"], TEXT.ui["squadSummary.4"]));
  if (bots) parts.push(bots + " " + plural(bots, TEXT.ui["squadSummary.5"], TEXT.ui["squadSummary.6"], TEXT.ui["squadSummary.7"]));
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
    map: dom.mapSelect.value,
    season: dom.seasonSelect.value,
    daytime: dom.daytimeSelect.value,
    slots: squad.slots.slice(),
    teamLocals: teamLocals()
  };
}

// У гостя — как прислал хост.
function roomTeamLocals() {
  const room = net.net.room;
  if (room && room.host !== room.you) return (room.settings && room.settings.teamLocals) || [];
  return teamLocals();
}

// Игроки у экранов (не сами участники комнаты) по командам: у хоста — его свои, у друзей — их.
function teamLocals() {
  const teams = lobbyTeams();
  if (!teams) return [];
  const counts = Array.from({ length: teams }, () => 0);
  const room = net.net.room;
  if (!room) {
    counts[0] = couch.players.length;
    return counts;
  }
  for (const player of room.players) {
    const locals = player.id === room.you ? couch.players.length : room.host === room.you ? guestLocals(player.id) : 0;
    if (counts[player.team] !== undefined) counts[player.team] += locals;
  }
  return counts;
}

// Сколько мест в комнате: в кампании — ты и места «для друга»; в свободном бою — сколько влезет: друзья занимают
// места ботов («каждый за себя» и команды), а в «Флагах на четверых» — только места состава.
// Игроки у экранов (свои у хоста и у друзей) мест в комнате не занимают, но людей в бою — не больше humanCap.
function lobbySeats() {
  const players = net.inRoom() ? net.net.room.players.length : 1;
  const extra = couch.players.length + guestLocals();
  const limit = humanCap(menuTab === "campaign") - extra;
  // Кампания: места «для друга» плюс места ботов-напарников, которые заняли свои у экрана хоста
  if (menuTab === "campaign") return Math.max(players, Math.min(limit, 1 + squad.slots.filter((slot) => slot === "open").length + couch.players.length));
  const teams = lobbyTeams();
  if (teams) return Math.max(players, Math.min(limit, teams * teamCap(teams) - extra));
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  if (mode.id === "ffa") return Math.max(players, limit);
  return Math.max(players, Math.min(limit, mode.roster(dom.lineupSelect.value).length - extra));
}

// Сколько людей будет в бою: ты, свои у экрана, друзья и их игроки у экрана.
function humansInRoom() {
  return 1 + couch.players.length + friendsInRoom() + (net.isHost() ? guestLocals() : 0);
}

// --- Боты в командах (сетевой командный бой) ---
// Хост ставит их кнопками «−/+» у каждой команды. Боты — тоже участники: выбор команды «поровну» считает и их.
let teamBots = null;

function playersInTeams(teams) {
  const counts = Array.from({ length: teams }, () => 0);
  const room = net.net.room;
  if (!room) {
    counts[0] = 1 + couch.players.length;
    return counts;
  }
  // Свои у экрана — в команде того, у чьего экрана сидят
  const locals = roomTeamLocals();
  for (const player of room.players) if (counts[player.team] !== undefined) counts[player.team] += 1;
  return counts.map((count, team) => count + (locals[team] || 0));
}

// Боты хоста: начальные — по выбранному составу «N на N»; друг вошёл в полную команду — уступает ему бот.
function hostTeamBots() {
  const teams = lobbyTeams();
  if (!teams) return [];
  const players = playersInTeams(teams);
  if (!net.inRoom()) teamBots = null; // без комнаты — каждый раз заново по составу
  if (!teamBots || teamBots.length !== teams) {
    const mode = MODES[dom.modeSelect.value] || MODES.ffa;
    const size = Math.min(teamCap(teams), mode.roster(dom.lineupSelect.value).filter((slot) => slot.team === 0).length || 3);
    teamBots = players.map((count) => Math.max(0, size - count));
  }
  teamBots = teamBots.map((count, team) => Math.max(0, Math.min(count, teamCap(teams) - players[team])));
  return teamBots;
}

// Ботов в командах для текущей комнаты: у хоста — свои, у гостя — с сервера. null — не командный бой в комнате.
function roomTeamBots() {
  const room = net.net.room;
  if (!room || menuTab === "campaign" || !lobbyTeams()) return null;
  if (room.host === room.you) return hostTeamBots().slice();
  // Сервер считает игроков у экранов вместе с ботами (для выбора команды «поровну») — показываем только ботов
  const locals = (room.settings && room.settings.teamLocals) || [];
  return Array.from({ length: lobbyTeams() }, (_, team) => Math.max(0, ((room.bots && room.bots[team]) || 0) - (locals[team] || 0)));
}

function changeBots(team, delta) {
  const bots = hostTeamBots();
  const players = playersInTeams(bots.length);
  bots[team] = Math.max(0, Math.min(teamCap(bots.length) - players[team], bots[team] + delta));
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
  rebalanceTeams();
  // Серверу: занятые места в командах кроме самих участников — боты и игроки у экранов
  const locals = settings.teamLocals;
  const bots = hostTeamBots().map((count, team) => count + (locals[team] || 0));
  const key = JSON.stringify([seats, settings, teams, bots]);
  if (key === lastLobby) return;
  lastLobby = key;
  net.setLobby(seats, settings, teams, bots);
}

// Хост: друг привёл своих у экрана, и команда переполнилась (больше teamCap людей) — переводим друга
// со всеми его игроками туда, где им хватит места. По одному за раз: следующий — после ответа сервера.
let rebalanceKey = "";
let rebalanceAt = 0;
function rebalanceTeams() {
  const room = net.net.room;
  const teams = lobbyTeams();
  if (!teams || !room || room.host !== room.you || room.phase === "playing") return;
  const cap = teamCap(teams);
  const size = (player) => 1 + (player.id === room.you ? couch.players.length : guestLocals(player.id));
  const people = Array.from({ length: teams }, () => 0);
  for (const player of room.players) if (people[player.team] !== undefined) people[player.team] += size(player);
  const key = JSON.stringify([room.players.map((player) => [player.id, player.team, size(player)])]);
  if (key === rebalanceKey && performance.now() - rebalanceAt < 1500) return;
  for (let team = 0; team < teams; team += 1) {
    if (people[team] <= cap) continue;
    const guests = room.players.filter((player) => player.team === team && player.id !== room.you).sort((a, b) => size(b) - size(a));
    for (const guest of guests) {
      const target = people.map((count, index) => ({ count, index }))
        .filter(({ count, index }) => index !== team && count + size(guest) <= cap)
        .sort((a, b) => a.count - b.count)[0];
      if (!target) continue;
      rebalanceKey = key;
      rebalanceAt = performance.now();
      // Боты команды, куда идёт друг, уступают места заранее — иначе сервер сочтёт команду полной
      const bots = hostTeamBots().slice();
      bots[target.index] = Math.max(0, Math.min(bots[target.index], cap - target.count - size(guest)));
      teamBots = bots;
      const locals = teamLocals();
      lastLobby = "";
      net.setLobby(lobbySeats(), lobbySettings(), teams, bots.map((count, index) => count + (locals[index] || 0)));
      net.setTeam(target.index, guest.id);
      return;
    }
  }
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
  // Карта и время — как у хоста (гость собирает ту же карту сам, js/arenas.js)
  dom.mapSelect.value = MAP_CHOICES.includes(settings.map) ? settings.map : "auto";
  dom.seasonSelect.value = SEASONS.includes(settings.season) ? settings.season : "summer";
  dom.daytimeSelect.value = DAYTIMES.includes(settings.daytime) ? settings.daytime : "day";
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
    input.placeholder = TEXT.ui["renderNetRoom.1"];
    input.autocomplete = "off";
    input.spellcheck = false;
    input.setAttribute("aria-label", TEXT.ui["renderNetRoom.2"]);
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
      button(busy ? TEXT.ui["renderNetRoom.3"] : TEXT.ui["renderNetRoom.4"], "net-button primary", createRoomFromMenu, busy),
      input,
      button(TEXT.ui["renderNetRoom.5"], "net-button", () => input.value.length === 5 && joinRoomFromMenu(input.value), busy)
    );
    dom.netRoom.replaceChildren(row);
    return;
  }
  const code = document.createElement("span");
  code.className = "net-room-code";
  code.textContent = room.room;
  const label = document.createElement("span");
  label.className = "net-room-label";
  label.textContent = status === "reconnecting" ? TEXT.ui["renderNetRoom.6"] : TEXT.ui["renderNetRoom.7"];
  const copy = button(TEXT.ui["renderNetRoom.8"], "net-button", async () => {
    const url = location.origin + location.pathname + "?room=" + room.room;
    try {
      await navigator.clipboard.writeText(url);
      showToast(TEXT.ui["fn.1"]);
    } catch (error) {
      showToast(TEXT.ui["fn.2"](room.room));
    }
  });
  const leave = button(TEXT.ui["renderNetRoom.9"], "net-button", () => net.leaveRoom());
  const row = document.createElement("div");
  row.className = "net-row";
  const count = document.createElement("span");
  count.className = "net-room-label";
  count.textContent = TEXT.ui["renderNetRoom.count"](room.players.length, room.seats);
  row.append(label, code, count, copy, leave);
  dom.netRoom.replaceChildren(row);
}

// Плашка команды у игрока в списке
function teamBadge(player, room) {
  if (!room.teams) return null;
  const badge = document.createElement("span");
  badge.className = "team-badge team-" + player.team;
  badge.textContent = TEAM_NAMES[player.team] || TEXT.ui["teamBadge.1"](player.team);
  badge.title = badge.textContent;
  return badge;
}

// Команды поровну: нельзя в ту, где игроков больше всех (сервер проверяет так же).
function teamCounts(room, except) {
  const counts = Array.from({ length: room.teams }, () => 0);
  const bots = roomTeamBots() || [];
  const locals = roomTeamLocals();
  for (let team = 0; team < counts.length; team += 1) counts[team] += (bots[team] || 0) + (locals[team] || 0);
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
  label.textContent = TEXT.ui["renderTeamPicker.1"];
  row.append(label);
  for (let team = 0; team < room.teams; team += 1) {
    const column = document.createElement("div");
    column.className = "team-column";
    const mine = me && me.team === team;
    const open = mine || teamOpen(room, team, room.you);
    const choice = button((TEAM_NAMES[team] || TEXT.ui["renderTeamPicker.2"](team)) + " · " + counts[team],
      "team-choice team-" + team + (mine ? " active" : ""), () => net.setTeam(team), !open || mine);
    choice.title = mine ? TEXT.ui["renderTeamPicker.3"] : open ? TEXT.ui["renderTeamPicker.4"] : TEXT.ui["renderTeamPicker.5"];
    const line = document.createElement("div");
    line.className = "team-bots";
    const text = document.createElement("span");
    text.textContent = players[team] + " " + plural(players[team], TEXT.ui["renderTeamPicker.6"], TEXT.ui["renderTeamPicker.7"], TEXT.ui["renderTeamPicker.8"]) +
      " · " + bots[team] + " " + plural(bots[team], TEXT.ui["renderTeamPicker.9"], TEXT.ui["renderTeamPicker.10"], TEXT.ui["renderTeamPicker.11"]);
    line.append(text);
    if (host) {
      // Менять можно и во время боя — состав для следующего.
      const minus = button("−", "bot-step", () => changeBots(team, -1), bots[team] <= 0);
      minus.title = TEXT.ui["renderTeamPicker.12"];
      const plus = button("+", "bot-step", () => changeBots(team, 1), players[team] + bots[team] >= teamCap(room.teams));
      plus.title = players[team] + bots[team] >= teamCap(room.teams) ? TEXT.ui["renderTeamPicker.13"](teamCap(room.teams)) : TEXT.ui["renderTeamPicker.14"];
      line.append(minus, plus);
    }
    column.append(choice, line);
    row.append(column);
  }
  return row;
}

// --- Игроки у этого экрана: первый — клавиатура и мышь, остальные — по геймпаду ---
const coarsePointer = window.matchMedia("(pointer: coarse)");

function couchSelect(key, list, value, onChange, label) {
  const select = document.createElement("select");
  select.dataset.couchKey = key;
  select.setAttribute("aria-label", label);
  fillSelect(select, list);
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

function renderCouch() {
  const panel = dom.couchPanel;
  if (!panel) return;
  const pads = connectedPads();
  // Телефон без геймпадов — панель не нужна.
  // На странице «С друзьями» — всегда; в кампании и свободном бою — только если у экрана уже есть игроки.
  const pageWants = menuPage === "friends" || ((menuPage === "campaign" || menuPage === "versus") && (couch.players.length || couch.waiting));
  panel.hidden = overlayKind !== "menu" || !pageWants || !navigator.getGamepads || (coarsePointer.matches && !pads.length && !couch.players.length);
  updateHomeNotes();
  if (panel.hidden) return;
  const focusKey = document.activeElement && panel.contains(document.activeElement) ? document.activeElement.dataset.couchKey : null;
  const head = document.createElement("div");
  head.className = "couch-head";
  const title = document.createElement("span");
  title.className = "couch-title";
  title.textContent = couch.players.length ? TEXT.ui["renderCouch.1"](couch.players.length, plural(couch.players.length + 1, TEXT.ui["renderCouch.1#2"], TEXT.ui["renderCouch.2#2"], TEXT.ui["renderCouch.3#2"])) : TEXT.ui["renderCouch.2"];
  const add = button(TEXT.ui["renderCouch.3"], "net-button primary", () => joinFromMenu(document.body.classList.contains("pad-nav")),
    couch.players.length >= COUCH_MAX || game.phase !== "menu");
  add.dataset.couchKey = "add";
  add.title = TEXT.ui["renderCouch.4"](padLabel("A"));
  head.append(title, add);
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  // Команду своим у экрана выбираем только в командном свободном бою без комнаты (в комнате — команда хозяина).
  const teams = menuTab === "versus" && mode.teamBased && !net.inRoom();
  const list = document.createElement("div");
  list.className = "couch-list";
  for (const player of couch.players) {
    const row = document.createElement("div");
    row.className = "couch-player";
    const color = PLAYER_COLORS[(player.number - 1) % PLAYER_COLORS.length];
    row.style.setProperty("--couch-color", color);
    row.style.setProperty("--couch-cols", teams ? 4 : 3);
    const dot = document.createElement("span");
    dot.className = "couch-dot";
    const name = document.createElement("span");
    name.className = "couch-name";
    // Имя: вписать с клавиатуры или 🎲 — следующее из списка (удобно с геймпада)
    const nameLine = document.createElement("span");
    nameLine.className = "couch-name-line";
    const nameInput = document.createElement("input");
    nameInput.maxLength = 16;
    nameInput.value = player.name || "";
    nameInput.placeholder = TEXT.ui["renderCouch.5"];
    nameInput.setAttribute("aria-label", TEXT.ui["renderCouch.6"](player.number));
    nameInput.dataset.couchKey = "p" + player.number + "-name";
    nameInput.addEventListener("change", () => {
      updateCouchPlayer(player, { name: cleanCouchName(nameInput.value) || nextCouchName() });
    });
    const dice = button("🎲", "couch-dice", () => updateCouchPlayer(player, { name: nextCouchName(player.name) }));
    dice.dataset.couchKey = "p" + player.number + "-dice";
    dice.title = TEXT.ui["renderCouch.7"];
    nameLine.append(nameInput, dice);
    name.append(nameLine);
    // Геймпад игрока: сам нажал A — подставился его; здесь же можно выбрать другой (занятый — поменяются)
    const hasPad = player.pad !== null && pads.includes(player.pad);
    const padSelect = couchSelect("p" + player.number + "-pad", [["", TEXT.ui["renderCouch.pad.wait"]], ...pads.map((index) => {
      const info = padInfo(index);
      return [String(index), "🎮 " + (index + 1) + " · " + info.kind + (info.standard ? "" : TEXT.ui["renderCouch.8"])];
    })], hasPad ? String(player.pad) : "", (value) => assignPad(player, value === "" ? null : Number(value)), TEXT.ui["renderCouch.pad"](player.number));
    padSelect.classList.add("couch-pad");
    padSelect.classList.toggle("wait", !hasPad);
    // Огонёк: горит, пока трогаешь этот геймпад, — видно, что игроку достался именно он.
    if (hasPad) row.dataset.pad = String(player.pad);
    name.append(padSelect);
    const key = "p" + player.number;
    const hull = couchSelect(key + "-hull", HULL_IDS.map((id) => [id, HULLS[id].label]), player.hull,
      (value) => updateCouchPlayer(player, { hull: value }), TEXT.ui["renderCouch.9"](player.number));
    const weapon = couchSelect(key + "-weapon", WEAPON_IDS.map((id) => [id, WEAPONS[id].label]), player.weapon,
      (value) => updateCouchPlayer(player, { weapon: value }), TEXT.ui["renderCouch.10"](player.number));
    if (moduleLocked(player.module)) updateCouchPlayer(player, { module: "dash" });
    const module = couchSelect(key + "-module", moduleEntries(), player.module,
      (value) => updateCouchPlayer(player, { module: value }), TEXT.ui["renderCouch.11"](player.number));
    const remove = button("✕", "slot-kick", () => removeCouchPlayer(player));
    remove.dataset.couchKey = key + "-remove";
    remove.title = TEXT.ui["renderCouch.12"];
    row.append(dot, name, hull, weapon, module);
    if (teams) {
      row.append(couchSelect(key + "-team", TEAM_NAMES.slice(0, 2).map((label, index) => [String(index), label]), String(player.team),
        (value) => updateCouchPlayer(player, { team: Number(value) }), TEXT.ui["renderCouch.13"](player.number)));
    }
    row.append(remove);
    list.append(row);
  }
  // Кто на каком геймпаде: свободные ведут первого игрока.
  const free = pads.filter((index) => !couch.players.some((player) => player.pad === index));
  const padsLine = document.createElement("p");
  padsLine.className = "couch-note";
  padsLine.textContent = pads.length
    ? TEXT.ui["renderCouch.14"](pads.map((index) => {
      const owner = couch.players.find((player) => player.pad === index);
      return (index + 1) + " — " + padInfo(index).kind + " → " + (owner ? owner.name || TEXT.ui["fn.1#2"](owner.number) : cleanName(dom.playerName.value));
    }).join(", "), couch.players.length && !free.length ? TEXT.ui["renderCouch.4#2"] : "")
    : TEXT.ui["renderCouch.15"];
  const note = document.createElement("p");
  note.className = "couch-note" + (couch.waiting ? " wait" : "");
  note.textContent = couch.waiting
    ? TEXT.ui["renderCouch.16"]
    : couch.players.length
      ? TEXT.ui["renderCouch.17"](menuTab === "campaign" ? TEXT.ui["renderCouch.5#2"] : "")
      : TEXT.ui["renderCouch.18"];
  panel.replaceChildren(head, list, padsLine, note);
  if (focusKey) {
    const target = panel.querySelector('[data-couch-key="' + focusKey + '"]');
    if (target) target.focus();
  }
}

// Видна ли в меню панель игроков у экрана (A на свободном геймпаде — «я новый игрок», main.js)
export function couchPanelOpen() {
  return Boolean(dom.couchPanel && !dom.couchPanel.hidden);
}

// Огоньки «этот геймпад трогают» у игроков в меню.
setInterval(() => {
  const panel = dom.couchPanel;
  if (!panel || panel.hidden) return;
  for (const row of panel.querySelectorAll(".couch-player[data-pad]")) {
    const info = padInfo(Number(row.dataset.pad));
    row.classList.toggle("live", Boolean(info && performance.now() - info.lastInput < 200));
  }
}, 80);

// Подсказка внизу: кнопки по виду геймпада (Xbox или PlayStation).
export function renderPadHints() {
  const hints = document.getElementById("padHints");
  if (!hints) return;
  const key = (name) => "<kbd>" + padLabel(name) + "</kbd>";
  hints.innerHTML = TEXT.ui["renderPadHints.1"](key("RT"), key("X"), key("A"), key("START"), key("Y"));
  renderCouch();
}

// Геймпад подключили или отключили — подписи «геймпад N» в меню.
window.addEventListener("gamepadconnected", () => renderCouch());
window.addEventListener("gamepaddisconnected", () => renderCouch());

function renderSquad() {
  renderCouch();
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
      tile.title = player.away ? TEXT.ui["renderSquad.1"] : player.ready ? TEXT.ui["renderSquad.2"] : "";
      tile.append(name);
      const mark = document.createElement("span");
      mark.className = "slot-mark";
      mark.textContent = player.away ? "…" : player.id !== room.host && player.ready ? "✓" : "";
      tile.append(mark);
      const badge = teamBadge(player, room);
      if (badge) tile.append(badge);
      if (host && player.id !== room.you) {
        const kick = button("✕", "slot-kick", () => net.kick(player.id));
        kick.title = TEXT.ui["renderSquad.3"];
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
      const tile = button(slot === "bot" ? TEXT.ui["fn.3"] : room ? TEXT.ui["fn.4"] : TEXT.ui["fn.5"], "squad-slot " + slot, () => {
        squad.slots[index] = slot === "bot" ? "open" : "bot";
        renderSquad();
      }, !host || (room && room.phase !== "lobby"));
      tile.title = host ? TEXT.ui["fn.6"] : "";
      tiles.push(tile);
    });
  }
  const picker = renderTeamPicker(room);
  dom.squadSlots.replaceChildren(...(picker ? [picker] : []), ...tiles);
  dom.squadSlots.classList.toggle("versus", !campaign);
  dom.squadSlots.classList.toggle("crowd", tiles.length > 8);
  dom.squadNote.textContent = squadNote(room, campaign);
  syncLobby();
}

function squadNote(room, campaign) {
  const party = partyOf({ squad, netHumans: Array.from({ length: friendsInRoom() + (net.isHost() ? guestLocals() : 0) }) });
  const tougher = Math.round((party.scale - 1) * 100);
  const strength = campaign ? TEXT.ui["squadNote.1"](party.size, tougher ? TEXT.ui["squadNote.1#2"](tougher) : "") : "";
  if (net.net.error && !room) return net.net.error;
  if (!room) {
    return TEXT.ui["squadNote.2"](campaign ? TEXT.ui["squadNote.2#2"](strength) : TEXT.ui["squadNote.3#2"]);
  }
  const guests = room.players.filter((player) => player.id !== room.host);
  const ready = guests.filter((player) => player.ready).length;
  if (room.host === room.you) {
    const who = guests.length ? TEXT.ui["squadNote.3"](ready, guests.length) : TEXT.ui["squadNote.4"];
    const humans = humansInRoom();
    const cap = humanCap(campaign);
    const people = humans > cap
      ? TEXT.ui["squadNote.5"](humans, cap, humans - cap)
      : humans > 1 + guests.length ? TEXT.ui["squadNote.6"](humans, cap) : "";
    return who + people + (room.phase === "playing" ? TEXT.ui["squadNote.7"] : TEXT.ui["squadNote.8"]) + strength;
  }
  const settings = room.settings || {};
  const what = settings.tab === "versus"
    ? (MODES[settings.mode] || MODES.ffa).label
    : TEXT.ui["squadNote.9"]((MISSIONS.find((mission) => mission.id === settings.mission) || {}).title || "");
  const ask = room.teams ? TEXT.ui["squadNote.10"] : TEXT.ui["squadNote.11"];
  return TEXT.ui["squadNote.12"](what, room.phase === "playing"
    ? TEXT.ui["squadNote.4#2"](ask)
    : ask[0].toUpperCase() + ask.slice(1) + ".");
}

// --- Кампания в меню ---
// Очень длинное слово («Заводоуправление») шире карточки: разрешаем перенос по слогам, с дефисом
const softHyphens = (text) => text.replace(/[а-яё]{12,}/gi, (word) =>
  word.replace(/([а-яё]{2,}?[аеёиоуыэюя])(?=[бвгджзйклмнпрстфхцчшщ][аеёиоуыэюя][а-яё])/gi, "$1\u00AD"));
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
  return world.dlc ? "DLC · " + world.title : TEXT.ui["worldLabel.1"](sectionWorlds(world).indexOf(world), world.title);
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
    // Бонусная миссия (снежки «Зимы») — снежинка вместо номера
    number.textContent = unlocked ? (mission.boss ? "☠" : mission.bonus ? "❄" : String(index + 1)) : "🔒";
    const title = document.createElement("span");
    title.className = "mission-title";
    title.textContent = softHyphens(mission.title);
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
  const goals = missionGoals(mission);
  const title = document.createElement("strong");
  title.textContent = mission.title;
  const head = document.createElement("div");
  head.className = "mission-brief-head";
  head.append(title);
  if (mission.story) {
    const storyButton = document.createElement("button");
    storyButton.type = "button";
    storyButton.className = "story-link";
    storyButton.textContent = TEXT.ui["renderCampaign.1"];
    storyButton.addEventListener("click", showMissionStory);
    head.append(storyButton);
  }
  dom.missionBrief.replaceChildren(head, brief, goals);
  const soon = UPCOMING_WORLDS.length ? TEXT.ui["renderCampaign.2"](UPCOMING_WORLDS.join(", ")) : "";
  const needs = world.dlc && world.missions[0] && MISSIONS.find((candidate) => candidate.id === world.missions[0].id);
  const gate = needs && needs.requires ? MISSIONS.find((candidate) => candidate.id === needs.requires) : null;
  dom.worldUpcoming.textContent = world.dlc
    ? gate
      ? (locked ? TEXT.ui["renderCampaign.3"](gate.title) : TEXT.ui["renderCampaign.4"])
      : TEXT.ui["renderCampaign.5"]
    : locked
      ? (TEXT.ui["renderCampaign.6"](soon)).trim()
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
  for (const select of [dom.modeSelect, dom.lineupSelect, dom.goalSelect, dom.timeSelect, dom.mapSelect, dom.seasonSelect, dom.daytimeSelect, dom.difficultySelect]) select.disabled = guest;
  if (overlayKind === "menu") applyMenuPage(guest);
  if (campaign) renderCampaign();
  else renderSquad();
}

const PAGE_TITLES = { campaign: TEXT.ui["PAGE_TITLES.campaign"], versus: TEXT.ui["PAGE_TITLES.versus"], friends: TEXT.ui["PAGE_TITLES.friends"], settings: TEXT.ui["PAGE_TITLES.settings"] };

// Что видно на странице меню. В комнате друзей меню всегда на странице «С друзьями».
function applyMenuPage(guest) {
  if (net.inRoom()) menuPage = "friends";
  const page = menuPage;
  const home = page === "home";
  const campaign = menuTab === "campaign";
  const plays = page === "campaign" || page === "versus" || page === "friends";
  dom.overlay.classList.toggle("home", home);
  dom.menuHome.hidden = !home;
  dom.kicker.hidden = true; // название игры и так на заставке
  dom.title.hidden = home;
  dom.title.textContent = PAGE_TITLES[page] || "";
  dom.copy.textContent = guest ? TEXT.ui["applyMenuPage.1"] : "";
  dom.copy.hidden = !dom.copy.textContent;
  dom.menuTabs[0].parentElement.hidden = page !== "friends";
  dom.nameField.hidden = page !== "settings" && page !== "friends"; // имя видят друзья
  dom.audioSettings.hidden = page !== "settings";
  dom.squadPanel.hidden = page !== "friends";
  dom.campaignPanel.hidden = !plays || !campaign;
  dom.menuForm.hidden = !plays;
  dom.dialogButtons.hidden = home;
  const back = !home && page !== "settings" && !net.inRoom(); // в настройках назад ведёт «Готово»
  dom.secondaryButton.hidden = !back;
  dom.secondaryButton.textContent = back ? TEXT.ui["applyMenuPage.2"] : "";
  if (page === "settings") applyPrimary(TEXT.ui["applyMenuPage.3"], false);
  else applyPrimary(campaign ? TEXT.ui["applyMenuPage.4"] : TEXT.ui["applyMenuPage.5"]);
  if (home) updateHomeNotes();
}

// Подписи под кнопками заставки: какая миссия дальше, кто у экрана, комната.
function updateHomeNotes() {
  if (!dom.homeCampaignNote) return;
  const mission = MISSIONS.find((candidate) => candidate.id === selectedMission) || MISSIONS[0];
  const world = WORLDS.find((candidate) => candidate.id === mission.world);
  dom.homeCampaignNote.textContent = (world ? worldLabel(world) + " · " : "") + "«" + mission.title + "»";
  dom.homeFriendsNote.textContent = couch.players.length
    ? TEXT.ui["updateHomeNotes.1"](couch.players.length, plural(couch.players.length + 1, TEXT.ui["updateHomeNotes.1#2"], TEXT.ui["updateHomeNotes.2#2"], TEXT.ui["updateHomeNotes.3#2"]))
    : TEXT.ui["updateHomeNotes.2"];
  if (dom.homeGalleryNote) {
    const { open, total } = galleryCount();
    dom.homeGalleryNote.textContent = TEXT.ui["updateHomeNotes.3"](open, total);
  }
}

// Открыть страницу меню (кнопки заставки). Кампания и свободный бой — в одиночку (с игроками у экрана).
export function openMenuPage(page) {
  if (net.inRoom()) page = "friends";
  menuPage = PAGE_TITLES[page] ? page : "home";
  if (menuPage === "campaign" || menuPage === "versus") {
    menuTab = menuPage;
    squad.mode = "solo";
  } else if (menuPage === "friends") {
    squad.mode = "friends";
  }
  showMenu();
  if (menuPage !== "home") cameFrom = menuPage;
  focusPageStart();
}

// Геймпад: на какой кнопке заставки встать после «Назад» — той, с которой ушли
let cameFrom = null;

// Геймпад в меню: открыли страницу — фокус сразу на её первое дело, а не «в никуда»
// (иначе первое нажатие вниз уводило на главную кнопку в самом низу окна)
function focusPageStart() {
  if (!document.body.classList.contains("pad-nav")) return;
  let target = null;
  if (menuPage === "home") target = dom.homeButtons.find((button) => button.dataset.page === cameFrom) || dom.homeButtons[0];
  else if (menuPage === "campaign" && menuTab === "campaign") target = selectedCard();
  else if (menuPage === "versus") target = dom.modeSelect;
  else if (menuPage === "settings") target = dom.effectsVolume;
  if (!target || target.disabled || !target.getClientRects().length) {
    target = [...dom.overlay.querySelectorAll("button, select, input, summary")].find((element) => !element.disabled && element.getClientRects().length);
  }
  if (target) target.focus({ preventScroll: true });
}

function selectedCard() {
  return dom.overlay.querySelector(".mission-card.selected") || dom.overlay.querySelector(".mission-card");
}

// Геймпад в меню: LB / RB — соседний мир кампании; фокус — на выбранную миссию нового мира
export function menuShoulder(step) {
  if (overlayKind !== "menu" || dom.overlay.hidden || dom.campaignPanel.hidden) return;
  const button = step < 0 ? dom.worldPrev : dom.worldNext;
  if (button.disabled) return;
  button.click();
  const card = selectedCard();
  if (card) {
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: "nearest" });
  }
}

export function menuPageName() {
  return overlayKind === "menu" && !dom.overlay.hidden ? menuPage : null;
}

// «Назад» в меню: со страницы — на заставку. false — назад некуда.
export function menuBack() {
  if (overlayKind !== "menu" || dom.overlay.hidden || menuPage === "home" || net.inRoom()) return false;
  openMenuPage("home");
  return true;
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
    text = me && me.ready ? TEXT.ui["updatePrimary.1"] : TEXT.ui["updatePrimary.2"];
  } else if (primaryGated && net.isHost()) {
    const { ready, total } = guestsReady();
    if (ready < total) {
      text = TEXT.ui["updatePrimary.3"](ready, total);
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
const KICKER = dom.kicker.textContent; // строка над заголовком: название игры, на паузе в миссии — «Пауза»
const RETRY = dom.retryButton.textContent; // «Ещё раз»; на паузе во время обучения — «Пропустить обучение»

function showOverlay(kind, title, copy, primary, secondary) {
  const opened = dom.overlay.hidden || overlayKind !== kind; // новое окно, а не обновление открытого
  overlayKind = kind;
  dom.title.textContent = title;
  dom.copy.textContent = copy;
  dom.kicker.textContent = KICKER;
  dom.title.hidden = false;
  dom.copy.hidden = false;
  dom.kicker.hidden = false;
  dom.menuHome.hidden = true;
  dom.dialogButtons.hidden = false;
  dom.overlay.classList.remove("home");
  // За меню идёт живой бой ботов — фон прозрачнее и без размытия
  dom.overlay.classList.toggle("live", game.phase === "menu");
  dom.menuForm.hidden = kind !== "menu";
  dom.menuTabs[0].parentElement.hidden = kind !== "menu";
  dom.squadPanel.hidden = kind !== "menu";
  if (kind !== "menu") dom.couchPanel.hidden = true;
  dom.nameField.hidden = kind !== "menu";
  dom.primaryButton.disabled = false;
  dom.retryButton.disabled = false;
  primaryGated = false;
  primaryLocked = false;
  dom.campaignPanel.hidden = kind !== "menu" || menuTab !== "campaign";
  dom.resultTable.hidden = kind !== "result";
  dom.standingsTable.hidden = true;
  dom.missionStars.hidden = kind !== "mission-result";
  dom.missionStory.hidden = kind !== "mission-story" && kind !== "finale";
  dom.galleryPanel.hidden = kind !== "gallery";
  dom.missionAfter.hidden = true;
  dom.audioSettings.hidden = kind !== "menu" && kind !== "pause";
  dom.pauseLoadout.hidden = true;
  dom.retryButton.hidden = true;
  dom.retryButton.textContent = RETRY;
  dom.primaryButton.textContent = primary;
  dom.secondaryButton.hidden = !secondary;
  dom.secondaryButton.textContent = secondary || "";
  dom.overlay.hidden = false;
  dom.overlay.scrollTop = 0;
  dom.overlay.querySelector(".dialog").scrollTop = 0;
  if (opened) padFocusPrimary();
}

// Галерея артов (заставка → «Галерея»): плитки по мирам, js/gallery.js. Главная кнопка — назад на заставку.
export function showGallery() {
  showOverlay("gallery", TEXT.ui["showGallery.1"], TEXT.ui["showGallery.2"], TEXT.ui["showGallery.3"], null);
  applyPrimary(TEXT.ui["showGallery.4"], false);
  renderGallery(dom.galleryPanel);
  cameFrom = "gallery";
  const first = dom.galleryPanel.querySelector("button");
  if (document.body.classList.contains("pad-nav")) (first || dom.primaryButton).focus({ preventScroll: true });
}

// «Назад» из галереи: сначала закрыть открытый арт, потом — на заставку.
export function galleryBack() {
  if (!closeArt()) openMenuPage("home");
}

export function overlayState() {
  return dom.overlay.hidden ? null : overlayKind;
}

// Где миссия: «Мир 1 · Лес · Миссия 3 из 6» — в окне миссии и на паузе
function missionPlace(mission) {
  const world = WORLDS.find((candidate) => candidate.id === mission.world);
  if (!world) return "";
  const number = world.missions.findIndex((candidate) => candidate.id === mission.id) + 1;
  return worldLabel(world) + " · " +
    (mission.boss ? TEXT.ui["showMissionStory.1"] : TEXT.ui["showMissionStory.2"](number, world.missions.length));
}

// Окно сюжета выбранной миссии: история, задание и звёзды. Закрытые миссии сюда не попадают.
function showMissionStory() {
  const mission = MISSIONS.find((candidate) => candidate.id === selectedMission);
  if (!mission || !isMissionUnlocked(mission.id)) return;
  showOverlay("mission-story", mission.title, missionPlace(mission), TEXT.ui["showMissionStory.3"], TEXT.ui["showMissionStory.4"]);
  applyPrimary(TEXT.ui["showMissionStory.5"]);
  const story = (mission.story || []).map((text) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    return paragraph;
  });
  if (mission.dialog) {
    // Пересмотреть сцену-диалог перед миссией
    const scene = document.createElement("button");
    scene.type = "button";
    scene.className = "story-link scene-link";
    scene.textContent = TEXT.ui["showMissionStory.6"];
    scene.addEventListener("click", () => playMissionDialog(mission.id, () => dom.primaryButton.focus({ preventScroll: true }), true));
    story.push(scene);
  }
  const task = document.createElement("div");
  task.className = "mission-task";
  const label = document.createElement("strong");
  label.textContent = TEXT.ui["showMissionStory.7"];
  const brief = document.createElement("p");
  brief.textContent = mission.brief;
  const goals = missionGoals(mission);
  const team = document.createElement("p");
  team.className = "mission-squad";
  team.textContent = TEXT.ui["showMissionStory.8"](squadSummary());
  task.append(label, brief, goals, team);
  dom.missionStory.replaceChildren(...story, task);
  dom.primaryButton.focus({ preventScroll: true });
}

// Звёзды и доп. задания миссии
function missionGoals(mission) {
  const goals = document.createElement("p");
  goals.className = "mission-goals";
  goals.textContent = starLabels(mission).map((text) => "★ " + text).join("   ") + sideLine(mission);
  return goals;
}

// Доп. задания в брифинге: сколько их и сколько уже сделано. Какие именно — узнаешь в бою.
function sideLine(mission) {
  const count = (mission.side || []).length;
  if (!count) return "";
  const relic = mission.relic ? TEXT.ui["sideLine.1"](loadRelics()[mission.id] ? TEXT.ui["sideLine.1#2"] : TEXT.ui["sideLine.2#2"]) : "";
  return TEXT.ui["sideLine.2"](sideDoneCount(mission), count, relic);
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
  head.textContent = TEXT.ui["renderWorldQuests.1"](world.title);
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
    text.textContent = quest.text + (quest.perk ? TEXT.ui["renderWorldQuests.perk"](REWARD_TEXT[quest.perk]) : "");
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
  showOverlay("menu", TEXT.ui["showMenu.1"], "", TEXT.ui["showMenu.2"], null);
  setMenuTab(menuTab);
  if (dom.loadoutFold) dom.loadoutFold.open = false;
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

// --- Катсцена: тёмный экран и окно диалога (финал DLC «Сбой» — монолог Гайки под грустную музыку) ---
// lines: [[кто, текст], …] — кто из SPEAKERS. Дальше — клик, пробел, Enter или A; «Пропустить» — Esc, B или кнопка.
// Пока идёт, game.cutsceneMusic говорит music.js, какую тему играть.
// background — картинка-фон сцены (images/dialogs/…, промпты — DIALOGS.md); нет файла — тёмный экран, как раньше.
let cutscene = null;
const TYPE_SPEED = 38; // букв в секунду

export function cutscenePlaying() {
  return Boolean(cutscene);
}

export function playCutscene(lines, onDone, music = "sad", background = null) {
  if (cutscene) endCutscene(false);
  const root = document.createElement("div");
  root.className = "cutscene";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-live", "polite");
  const backdrop = document.createElement("div");
  backdrop.className = "cutscene-bg";
  if (background) {
    // Показываем, только когда картинка загрузилась: пока её нет — тёмный экран
    const image = new Image();
    image.onload = () => {
      backdrop.style.backgroundImage = "url(\"" + background + "\")";
      backdrop.classList.add("loaded");
    };
    image.src = background;
  }
  const box = document.createElement("div");
  box.className = "cutscene-box";
  const face = document.createElement("span");
  face.className = "cutscene-face";
  const body = document.createElement("div");
  body.className = "cutscene-body";
  const who = document.createElement("span");
  who.className = "cutscene-who";
  const text = document.createElement("p");
  text.className = "cutscene-text";
  const foot = document.createElement("div");
  foot.className = "cutscene-foot";
  const count = document.createElement("small");
  const hint = document.createElement("small");
  hint.className = "cutscene-hint";
  hint.textContent = TEXT.ui["playCutscene.1"](padLabel("A"));
  foot.append(count, hint);
  body.append(who, text, foot);
  box.append(face, body);
  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "cutscene-skip";
  skip.textContent = TEXT.ui["playCutscene.2"];
  root.append(backdrop, box, skip);
  document.body.append(root);

  cutscene = { root, face, who, text, count, hint, lines, index: -1, shown: 0, full: "", onDone, frame: 0, last: 0, pads: [] };
  game.cutsceneMusic = music;
  game.inCutscene = true; // идёт диалог: сирена тревоги молчит (sound.js)
  skip.addEventListener("click", (event) => {
    event.stopPropagation();
    endCutscene(true);
  });
  root.addEventListener("click", () => advanceCutscene());
  window.addEventListener("keydown", cutsceneKey, true);
  requestAnimationFrame(() => root.classList.add("visible"));
  // Первая реплика — когда экран уже потемнел
  cutscene.startAt = performance.now() + 1200;
  cutscene.frame = requestAnimationFrame(tickCutscene);
}

function showLine(index) {
  const scene = cutscene;
  scene.index = index;
  const [speakerName, line, picture] = scene.lines[index];
  // Третье поле реплики — своя картинка-фон (клип финала «Защитницы Пустошей»): меняется плавно; нет файла — прежний фон
  if (picture) showCutscenePicture(scene, picture);
  // "" — рассказчик: без значка и имени, курсивом
  scene.root.classList.toggle("narration", !speakerName);
  const speaker = !speakerName ? { icon: "", role: "", color: "#8d9aa8" } : SPEAKERS[speakerName] || { icon: "•", role: "", color: "#e8d3a0" };
  scene.root.style.setProperty("--speaker", speaker.color);
  fillFace(scene.face, speaker);
  const role = document.createElement("small");
  role.textContent = speaker.role;
  scene.who.replaceChildren(speakerName, " ", role);
  scene.full = line;
  scene.shown = 0;
  scene.text.textContent = "";
  scene.count.textContent = index + 1 + " / " + scene.lines.length;
  scene.hint.hidden = true;
  scene.root.classList.add("talking");
}

function showCutscenePicture(scene, picture) {
  const backdrop = scene.root.querySelector(".cutscene-bg");
  const image = new Image();
  image.onload = () => {
    if (cutscene !== scene) return;
    backdrop.classList.remove("loaded");
    requestAnimationFrame(() => {
      backdrop.style.backgroundImage = "url(\"" + picture + "\")";
      backdrop.classList.add("loaded");
    });
  };
  image.src = picture;
}

function advanceCutscene() {
  const scene = cutscene;
  if (!scene || performance.now() < scene.startAt) return;
  if (scene.index >= 0 && scene.shown < scene.full.length) {
    // Реплика ещё печатается — показать целиком
    scene.shown = scene.full.length;
    scene.text.textContent = scene.full;
    scene.hint.hidden = false;
    return;
  }
  if (scene.index + 1 >= scene.lines.length) endCutscene(true);
  else showLine(scene.index + 1);
}

function cutsceneKey(event) {
  if (!cutscene) return;
  const key = event.key.toLowerCase();
  if (key === " " || key === "enter") {
    if (!event.repeat) advanceCutscene();
  } else if (key === "escape") {
    endCutscene(true);
  } else if (key !== "f" && key !== "а" && key !== "m" && key !== "ь") {
    return; // остальное (звук, полный экран) — как обычно
  }
  event.preventDefault();
  event.stopImmediatePropagation();
}

function tickCutscene(time) {
  const scene = cutscene;
  if (!scene) return;
  const dt = scene.last ? Math.min(0.1, (time - scene.last) / 1000) : 0;
  scene.last = time;
  if (scene.index < 0 && performance.now() >= scene.startAt) showLine(0);
  if (scene.index >= 0 && scene.shown < scene.full.length) {
    scene.shown = Math.min(scene.full.length, scene.shown + TYPE_SPEED * dt);
    scene.text.textContent = scene.full.slice(0, Math.floor(scene.shown));
    if (scene.shown >= scene.full.length) scene.hint.hidden = false;
  }
  // Геймпад: A — дальше, B — пропустить
  const list = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  list.forEach((pad, number) => {
    const before = scene.pads[number] || [];
    const now = [0, 1].map((index) => Boolean(pad.buttons[index] && pad.buttons[index].pressed));
    if (now[0] && !before[0]) advanceCutscene();
    else if (now[1] && !before[1]) endCutscene(true);
    scene.pads[number] = now;
  });
  if (cutscene === scene) scene.frame = requestAnimationFrame(tickCutscene);
}

// Закрыть окно диалога без продолжения (гость: хост уже перешёл к следующей сцене)
export function closeCutscene() {
  endCutscene(false);
}

function endCutscene(callDone) {
  const scene = cutscene;
  if (!scene) return;
  cutscene = null;
  game.cutsceneMusic = null;
  game.inCutscene = false;
  cancelAnimationFrame(scene.frame);
  window.removeEventListener("keydown", cutsceneKey, true);
  scene.root.classList.remove("visible");
  setTimeout(() => scene.root.remove(), 600);
  if (callDone && scene.onDone) scene.onDone();
}

// Музыка сцены — тема мира миссии (спокойная, без боссовой вариации).
const WORLD_SONGS = { forest: "forest", desert: "desert", winter: "winter", factory: "factory", xmas: "festive", glitch: "sim", wastes: "wastes" };
function worldSong(worldId) {
  return WORLD_SONGS[worldId] || "menu";
}

// Фоны сцен: images/dialogs/<id миссии>.jpeg — перед боем, <id>-after.jpeg — после победы (промпты — DIALOGS.md)
function dialogBackground(missionId, after) {
  return "images/dialogs/" + missionId + (after ? "-after" : "") + ".jpeg";
}

// Сцена перед миссией: один раз (запоминаем), потом — только кнопкой «▶ Сцена» в окне истории.
const DIALOG_KEY = "capture.dialogs";
function seenDialogs() {
  try {
    return JSON.parse(localStorage.getItem(DIALOG_KEY)) || {};
  } catch (error) {
    return {};
  }
}

export function playMissionDialog(missionId, done, force = false) {
  const mission = MISSIONS.find((candidate) => candidate.id === missionId);
  const seen = seenDialogs();
  if (!mission || !mission.dialog || (!force && seen[missionId]) || cutscene) {
    done();
    return;
  }
  seen[missionId] = true;
  try {
    localStorage.setItem(DIALOG_KEY, JSON.stringify(seen));
  } catch (error) {
    // без хранилища сцена просто покажется ещё раз
  }
  playCutscene(mission.dialog, done, worldSong(mission.world), dialogBackground(missionId, false));
}

export function showMissionResult(info) {
  missionResult = info;
  // Финал DLC: сперва катсцена (один раз на этот итог), потом итоги миссии
  if (info.success && info.outro && info.outro.length && !info.outroSeen) {
    info.outroSeen = true;
    playCutscene(info.outro, () => {
      if (missionResult === info) showMissionResult(info);
    }, info.outroMusic || worldSong(info.world), dialogBackground(info.id, true));
    return;
  }
  const title = info.success ? TEXT.ui["showMissionResult.1"] : TEXT.ui["showMissionResult.2"];
  const copy = info.summary || TEXT.ui["showMissionResult.3"](info.reason, info.time, info.kills);
  // Проигрыш — «Ещё раз»; в миссии из сцен (финалы «Завода» и «Рождества») она начинает с той сцены, где проиграли (main.js)
  const primary = info.success ? (info.nextId ? TEXT.ui["showMissionResult.4"] : info.finale ? TEXT.ui["showMissionResult.5"] : TEXT.ui["showMissionResult.6"]) : TEXT.ui["showMissionResult.7"];
  const guest = net.isGuest();
  showOverlay("mission-result", title, copy, primary, TEXT.ui["showMissionResult.8"]);
  // Следующий бой в комнате начнётся, когда все гости нажмут «Я готов».
  const last = info.success && !info.nextId;
  if (last && info.finale) applyPrimary(primary, false);
  else if (guest && last) applyPrimary(TEXT.ui["showMissionResult.9"], false, true);
  else applyPrimary(primary, !last);
  dom.retryButton.hidden = !info.success || guest;
  renderStandings(info.standings);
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
      ? (relic.lost ? TEXT.ui["fn.7"](relic.name) : TEXT.ui["fn.8"](relic.name))
      : TEXT.ui["fn.9"](relic.name));
    // История находки — только если нашли и победили (провал — истории нет)
    const lore = relic.found && !relic.lost && TEXT[info.id] && TEXT[info.id]["relic.lore"];
    if (lore) {
      const story = document.createElement("p");
      story.className = "relic-lore";
      story.textContent = lore;
      item.append(story);
    }
    return item;
  }), ...(info.newModules || []).map((id) => {
    const item = document.createElement("li");
    item.className = "world earned";
    const mark = document.createElement("span");
    mark.className = "mission-star";
    mark.textContent = MODULES[id].icon;
    item.append(mark, TEXT.ui["fn.10"](MODULES[id].label));
    return item;
  }), ...(info.worldQuests || []).map((title) => {
    const item = document.createElement("li");
    item.className = "world earned";
    const mark = document.createElement("span");
    mark.className = "mission-star";
    mark.textContent = "🏅";
    item.append(mark, TEXT.ui["fn.11"](title));
    return item;
  }));
  if (info.newModules && info.newModules.length) refreshModuleOptions();
  dom.missionAfter.textContent = info.storyAfter || "";
  dom.missionAfter.hidden = !info.storyAfter;
  if (info.nextId) {
    selectedMission = info.nextId;
    viewWorld = null;
  }
}

// Таблица мест в итогах (уровень «Снежки»): «1. Гайка · 7 · 3», своя строка подсвечена
function renderStandings(rows) {
  dom.standingsTable.hidden = !rows;
  if (!rows) return;
  const [placeHead, pointsHead, frozenHead] = TEXT["winter-7"]["result.head"];
  dom.standingsHead.replaceChildren(...[placeHead, pointsHead, frozenHead].map((text) => {
    const cell = document.createElement("th");
    cell.textContent = text;
    return cell;
  }));
  dom.standingsBody.replaceChildren(...rows.map((row) => {
    const line = document.createElement("tr");
    if (row.mine) line.className = "is-player";
    for (const text of [row.place + ". " + row.name, row.points, row.frozen]) {
      const cell = document.createElement("td");
      cell.textContent = String(text);
      line.append(cell);
    }
    return line;
  }));
}

// Финал кампании (после «Горна»): эпилог, итоги по мирам основной кампании и отряд.
// У гостя «Назад» возвращает к итогам миссии (дальше решает хост), у остальных — «К миссиям».
const FINALE_STORY = [
  TEXT.ui["FINALE_STORY[0]"],
  TEXT.ui["FINALE_STORY[1]"],
  TEXT.ui["FINALE_STORY[2]"],
  TEXT.ui["FINALE_STORY[3]"]
];
const FINALE_CREDITS = TEXT.ui.FINALE_CREDITS;

export function showFinale() {
  const worlds = WORLDS.filter((world) => !world.dlc);
  const missions = worlds.flatMap((world) => world.missions);
  const progress = loadProgress();
  const relics = loadRelics();
  const stars = missions.reduce((sum, mission) => sum + (progress[mission.id] || 0), 0);
  const withRelic = missions.filter((mission) => mission.relic);
  const found = withRelic.filter((mission) => relics[mission.id]).length;
  const quests = worlds.flatMap((world) => worldQuestProgress(world));
  const kills = loadKillStats();
  const destroyed = worlds.reduce((sum, world) => sum + Object.values(kills[world.id] || {}).reduce((a, b) => a + b, 0), 0);
  const guest = net.isGuest();
  showOverlay("finale", TEXT.ui["showFinale.1"], TEXT.ui["showFinale.2"](stars, missions.length * 3, found, withRelic.length, quests.filter((entry) => entry.done).length, quests.length),
  guest ? TEXT.ui["showFinale.3"] : TEXT.ui["showFinale.4"], guest ? "" : TEXT.ui["showFinale.5"]);
  applyPrimary(guest ? TEXT.ui["showFinale.6"] : TEXT.ui["showFinale.7"], false);
  const story = FINALE_STORY.map((text) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    return paragraph;
  });
  const credits = document.createElement("div");
  credits.className = "mission-task finale-credits";
  const label = document.createElement("strong");
  label.textContent = TEXT.ui["showFinale.8"];
  credits.append(label, ...FINALE_CREDITS.map(([who, role]) => {
    const line = document.createElement("p");
    const name = document.createElement("b");
    name.textContent = who;
    line.append(name, " — " + role);
    return line;
  }));
  const totals = document.createElement("p");
  totals.className = "mission-goals";
  totals.textContent = TEXT.ui["showFinale.9"](worlds.length, missions.length, destroyed);
  credits.append(totals);
  dom.missionStory.replaceChildren(...story, credits);
  dom.primaryButton.focus({ preventScroll: true });
}

export function showPause() {
  if (net.inRoom()) {
    // Сетевой бой не останавливается: это меню поверх игры.
    showOverlay("pause", TEXT.ui["showPause.1"], TEXT.ui["showPause.2"], TEXT.ui["showPause.3"],
      net.isHost() ? TEXT.ui["showPause.4"] : TEXT.ui["showPause.5"]);
    showPauseMission(TEXT.ui["showPause.2"]);
    renderPauseLoadout();
    return;
  }
  showOverlay("pause", TEXT.ui["showPause.6"], TEXT.ui["showPause.7"], TEXT.ui["showPause.8"], TEXT.ui["showPause.9"]);
  showPauseMission();
  // Обучение на «Опушке» (js/tutorial.js): пропустить можно и отсюда — с геймпада до карточки не дотянуться
  if (game.tutorial) {
    dom.retryButton.hidden = false;
    dom.retryButton.textContent = TEXT.ui["showPause.skipTutorial"];
  }
  renderPauseLoadout();
}

// Пауза в кампании: заголовок — название уровня, под ним — мир и номер миссии, «Пауза» — строкой выше
function showPauseMission(note = "") {
  const mission = game.mission && game.mission.def;
  if (!mission) return;
  dom.kicker.textContent = dom.title.textContent;
  dom.title.textContent = mission.title;
  dom.copy.textContent = [missionPlace(mission), note].filter(Boolean).join(". ");
}

// Окно открыто с геймпада — фокус сразу на главную кнопку, чтобы A сработало без лишнего нажатия
function padFocusPrimary() {
  if (document.body.classList.contains("pad-nav") && !dom.primaryButton.hidden) dom.primaryButton.focus({ preventScroll: true });
}

// Пауза → «Снаряжение»: корпус, пушка и модуль своих танков посреди боя (кампания и свободный бой).
// Списки — те же, что в меню (закрытые модули под замком). Выбор запоминается и для следующих боёв.
// Хост и одиночная игра меняют танк сразу (match.js, applyLoadout), гость — через хоста (hello).
function renderPauseLoadout() {
  const box = dom.pauseLoadout;
  const guest = net.inRoom() && !net.isHost();
  const def = game.mission && game.mission.def;
  const pilot = def && def.pilot; // миссия за другого героя (Гайка в «Памяти») — танк свой
  const fixed = (def && def.loadout) || {}; // общая пушка/модуль миссии («Крестовик», снежки) — не меняются
  const rows = [];
  const loadoutOf = (actor) => ({ hull: actor.hullId, weapon: actor.weaponId, module: actor.moduleId || "dash" });
  if (game.player && game.player.kind === "tank" && !pilot) {
    rows.push({
      name: game.player.name, color: playerColor(game.player), values: loadoutOf(game.player),
      apply(patch) {
        if (patch.hull) dom.hullSelect.value = patch.hull;
        if (patch.weapon) dom.weaponSelect.value = patch.weapon;
        if (patch.module) dom.moduleSelect.value = patch.module;
        refreshMenuDetails();
        readMenuSettings(); // запомнить выбор
        if (guest) loadoutListener();
        else applyLoadout(game.player, patch);
      }
    });
  }
  for (const player of couch.players) {
    const actor = game.locals.find((candidate) => candidate.local === player.number);
    if (!actor) continue;
    rows.push({
      name: player.name || TEXT.ui["renderPauseLoadout.name"](player.number), color: playerColor(actor), values: loadoutOf(actor),
      apply(patch) {
        updateCouchPlayer(player, patch);
        if (guest) loadoutListener();
        else applyLoadout(actor, patch);
      }
    });
  }
  box.hidden = !rows.length;
  if (!rows.length) return;
  const title = document.createElement("p");
  title.className = "pause-loadout-title";
  title.textContent = TEXT.ui["renderPauseLoadout.1"];
  const note = document.createElement("small");
  note.textContent = TEXT.ui["renderPauseLoadout.2"];
  title.append(note);
  const sources = { hull: dom.hullSelect, weapon: dom.weaponSelect, module: dom.moduleSelect };
  const labels = { hull: TEXT.ui["renderPauseLoadout.hull"], weapon: TEXT.ui["renderPauseLoadout.weapon"], module: TEXT.ui["renderPauseLoadout.module"] };
  box.replaceChildren(title, ...rows.map((row) => {
    const line = document.createElement("div");
    line.className = "pause-loadout-row";
    const name = document.createElement("b");
    name.textContent = row.name;
    name.style.color = row.color;
    line.append(name);
    for (const key of ["hull", "weapon", "module"]) {
      const select = document.createElement("select");
      select.setAttribute("aria-label", labels[key] + " · " + row.name);
      select.replaceChildren(...[...sources[key].options].map((option) => option.cloneNode(true)));
      select.value = row.values[key];
      select.disabled = (key === "weapon" && Boolean(fixed.weapon)) || (key === "module" && "module" in fixed);
      select.addEventListener("change", () => row.apply({ [key]: select.value }));
      line.append(select);
    }
    return line;
  }));
}

export function hideOverlay() {
  dom.overlay.hidden = true;
}

export function showResult() {
  const { winnerTeam, player, modeDef } = game;
  const won = winnerTeam !== null && player && player.team === winnerTeam;
  const title = winnerTeam === null ? TEXT.ui["showResult.1"] : won ? TEXT.ui["showResult.2"] : TEXT.ui["showResult.3"];
  const winnerName = winnerTeam === null ? "" : game.teams[winnerTeam].name;
  const copy = winnerTeam === null
    ? TEXT.ui["showResult.4"]
    : modeDef.teamBased
      ? TEXT.ui["showResult.5"](winnerName.toLowerCase(), game.scores.join(" : "))
      : TEXT.ui["showResult.6"](winnerName, game.scores[winnerTeam], modeDef.scoreUnit);
  // В таблице — только танки участников (турели, крепости и мини-боссы — нет, js/skirmish.js)
  dom.resultBody.replaceChildren(...game.actors
    .filter((actor) => !actor.skirmish)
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
  dom.resultTable.classList.toggle("crowd", dom.resultBody.childElementCount > 12);
  showOverlay("result", title, copy, TEXT.ui["showResult.7"], TEXT.ui["showResult.8"]);
  applyPrimary(TEXT.ui["showResult.9"]);
}

// --- Счёт ---
// Плашки счёта — в один ряд и не под кнопками справа (раскладка .is-fullscreen). Место под кнопки берём по их
// настоящей ширине (подписи разные), а если плашки не влезли — уменьшаем их, но не мельче CHIPS_MIN: тогда
// остаются обычными и переносятся на вторую строку. offsetWidth не зависит от своего zoom — пересчёт не «гуляет».
const CHIPS_MIN = 0.8;

function fitChips() {
  const row = dom.scoreChips;
  const actions = dom.gameActions.offsetWidth;
  if (actions) document.documentElement.style.setProperty("--actions", actions + "px");
  const chips = [...row.children].filter((chip) => !chip.hidden);
  let zoom = 1;
  if (chips.length && document.documentElement.classList.contains("is-fullscreen")) {
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const need = chips.reduce((sum, chip) => sum + chip.offsetWidth + gap, 0) + 4; // 4 — запас на округление
    const fit = row.offsetWidth * (Number(row.style.zoom) || 1) / need;
    if (fit < 1 && fit >= CHIPS_MIN) zoom = Math.floor(fit * 100) / 100;
  }
  const value = zoom < 1 ? String(zoom) : "";
  if (row.style.zoom !== value) row.style.zoom = value;
}

// Срабатывает, когда меняется размер окна, кнопок или любой плашки (другой текст)
const chipsObserver = window.ResizeObserver ? new ResizeObserver(fitChips) : null;

function watchChips() {
  if (!chipsObserver) return;
  chipsObserver.disconnect();
  for (const element of [dom.gameActions, dom.scoreChips, ...dom.scoreChips.children]) chipsObserver.observe(element);
}

// Участников много («каждый за себя» на 20 танков): вместо плашки на каждого — лидеры и своё место
const CHIPS_MAX = 8;
const LEADERS = 4;
let leaderChips = [];

function renderLeaderChips() {
  leaderChips = Array.from({ length: LEADERS + (game.player ? 1 : 0) }, () => {
    const chip = document.createElement("div");
    chip.className = "score-chip";
    const dot = document.createElement("span");
    dot.className = "score-chip-dot";
    const name = document.createElement("span");
    name.className = "score-chip-name";
    const value = document.createElement("span");
    value.className = "score-chip-value";
    chip.append(dot, name, value);
    dom.scoreChips.appendChild(chip);
    return { chip, dot, name, value, key: "" };
  });
}

function updateLeaderChips(limit) {
  const order = game.teams.map((team, index) => index).sort((a, b) => (game.scores[b] || 0) - (game.scores[a] || 0) || a - b);
  const mine = game.player ? game.player.team : -1;
  const place = order.indexOf(mine);
  leaderChips.forEach((item, slot) => {
    const own = slot === LEADERS; // последняя плашка — своя, если сам не среди лидеров
    const at = own ? place : slot;
    item.chip.hidden = own && place < LEADERS;
    const index = order[at];
    if (item.chip.hidden || index === undefined) return;
    const team = game.teams[index];
    const key = index + "|" + at + "|" + game.scores[index] + "|" + limit + "|" + team.name;
    if (key === item.key) return;
    item.key = key;
    item.chip.classList.toggle("is-player", index === mine);
    item.dot.style.backgroundColor = team.palette.color;
    item.name.textContent = TEXT.ui["scoreboard.place"](at + 1, team.name);
    item.value.textContent = own ? game.scores[index] : game.scores[index] + " / " + limit;
  });
}

export function renderScoreboard() {
  dom.scoreChips.replaceChildren();
  missionChips = [];
  chipValues = [];
  leaderChips = [];
  timerValue = null;
  if (!game.modeDef || game.demo) return;
  if (game.modeDef.hudChips) return;
  if (game.teams.length > CHIPS_MAX) renderLeaderChips();
  else game.teams.forEach((team, index) => {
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
  watchChips();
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
    watchChips();
  }
  chips.forEach((data, index) => {
    const { chip, dot, value } = missionChips[index];
    if (value.textContent !== data.text) value.textContent = data.text;
    dot.style.backgroundColor = data.color;
    chip.classList.toggle("timer", Boolean(data.timer));
    chip.classList.toggle("hearts", Boolean(data.hearts));
    chip.classList.toggle("is-player", Boolean(data.mine)); // своя строка табло (уровень «Снежки»)
  });
}

export function updateHud() {
  renderTutorial(); // обучение в первом бою (js/tutorial.js)
  if (game.modeDef && game.modeDef.hudChips) updateMissionChips();
  else if (missionChips.length) missionChips = [];
  const limit = game.modeDef ? game.modeDef.scoreLimit : 0;
  chipValues.forEach((value, index) => {
    value.textContent = game.scores[index] + " / " + limit;
  });
  if (leaderChips.length) updateLeaderChips(limit);
  if (timerValue) timerValue.textContent = formatTime(game.timeLeft);
  const inMatch = game.phase === "running" || game.phase === "paused";
  dom.pauseButton.disabled = !inMatch;
  dom.pauseButton.textContent = game.phase === "paused" ? TEXT.ui["updateHud.1"] : TEXT.ui["updateHud.2"];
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
  updateOrderButton(player);
  updateStrikeButton(player);
  if (!show) return;
  const weapon = WEAPONS[player.weaponId] || WEAPONS.smoke;
  if (weapon.heat) {
    // Пулемёт: вместо патронов — нагрев стволов
    const heat = Math.round((player.heat || 0) * 100);
    touchReloadButton.classList.toggle("busy", false);
    touchReloadButton.classList.toggle("empty", heat >= 100);
    touchReloadAmmo.textContent = "🔥" + heat + "%";
    return;
  }
  const reloading = player.reloadTimer > 0;
  touchReloadButton.classList.toggle("busy", reloading);
  touchReloadButton.classList.toggle("empty", !reloading && player.ammo === 0);
  touchReloadAmmo.textContent = reloading ? "…" : player.ammo + "/" + weapon.magazine;
}

// 📣 на телефоне — приказы ботам (js/orders.js): видна, когда в команде есть боты — и подбитые, ждущие возрождения
// (приказ им остаётся), чтобы панель не пропадала, пока бот мёртв. Меню собираем из TEXT.orders.
const touchOrderButton = $("touchOrderButton");
const touchOrderMenu = $("touchOrderMenu");
touchOrderButton.title = TEXT.orders.buttonTitle;
touchOrderButton.setAttribute("aria-label", TEXT.orders.buttonTitle);
for (const kind of ["pick", "attack", "hold", "scout", "follow", "free"]) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.order = kind;
  button.textContent = TEXT.orders.labels[kind];
  touchOrderMenu.append(button);
}
function updateOrderButton(player) {
  // На санках перевала (game.pass) и платформах (game.hold — только башня) приказывать некуда
  const show = game.phase === "running" && player && player.alive && !game.demo && !game.hold && !game.pass &&
    game.actors.some((actor) => actor.isBot && actor.team === player.team && actor.kind === "tank" && !actor.remote && !actor.local && !actor.disposable);
  touchOrderButton.hidden = !show;
  if (!show) touchOrderMenu.hidden = true;
  updateOrderBar(player, show);
}

// Панель внизу поля (компьютер): клавиши приказов и что делает бот, справа — кому сейчас приказ (Q).
// Если подключён геймпад — рядом с клавишей его кнопки (gamepad.js: держишь Y, крестовина или B — приказ,
// Y без кнопки — следующий адресат): «1 / Y+↓», с PlayStation — «△+↓», подключены оба — обе подписи.
const orderBar = $("orderBar");
const ORDER_BAR_KEYS = [["1", "follow"], ["2", "hold"], ["3", "attack"], ["4", "scout"], ["5", "free"]];
const ORDER_PAD_KEYS = { follow: "↓", hold: "←", attack: "↑", scout: "→" };
let orderBarKey = "";
function updateOrderBar(player, show) {
  show = show && game.modeDef && game.modeDef.id !== "range";
  orderBar.hidden = !show;
  if (!show) return;
  // У гостя список ботов хоста неизвестен — адресат «Все», пока хост не ответил по рации
  const list = commandable(player);
  const pick = player.orderPick && list[player.orderPick - 1];
  const name = pick ? pick.name : TEXT.orders.everyone;
  const pads = connectedPadKinds();
  const key = name + "|" + pads.join(",");
  if (key === orderBarKey) return;
  orderBarKey = key;
  orderBar.replaceChildren();
  // padKey(kind) — подпись на геймпаде вида kind
  const item = (keyLabel, padKey, text, className) => {
    const span = document.createElement("span");
    if (className) span.className = className;
    const labels = [keyLabel, ...pads.map(padKey)];
    labels.forEach((label, index) => {
      if (index) span.append(document.createTextNode("/"));
      const kbd = document.createElement("kbd");
      if (index) kbd.className = "pad-key";
      kbd.textContent = label;
      span.append(kbd);
    });
    span.append(text);
    orderBar.append(span);
  };
  for (const [keyLabel, kind] of ORDER_BAR_KEYS) {
    item(keyLabel, (pad) => padLabelFor(pad, "Y") + "+" + (ORDER_PAD_KEYS[kind] || padLabelFor(pad, "B")), TEXT.orders.bar[kind]);
  }
  item("Q", (pad) => padLabelFor(pad, "Y"), TEXT.orders.barPick(name), "order-pick");
}

// 💥 на телефоне — артудар (награда доп. задания «Огневая поддержка», js/support.js); тусклая, пока перезаряжается
const touchStrikeButton = $("touchStrikeButton");
touchStrikeButton.title = TEXT.support.buttonTitle;
touchStrikeButton.setAttribute("aria-label", TEXT.support.buttonTitle);
function updateStrikeButton(player) {
  const left = game.phase === "running" && player && player.alive && !game.demo ? strikeLeft() : null;
  touchStrikeButton.hidden = left === null;
  touchStrikeButton.classList.toggle("busy", left > 0);
}

// Кнопка модуля на телефоне: значок и заполнение по кругу, пока идёт перезарядка модуля.
const touchModuleButton = $("touchModuleButton");
const touchModuleIcon = $("touchModuleIcon");
function updateModuleButton(player) {
  const module = player && MODULES[player.moduleId];
  touchModuleButton.hidden = !module || !player.alive || game.phase !== "running";
  if (touchModuleButton.hidden) return;
  touchModuleIcon.textContent = module.icon;
  touchModuleButton.setAttribute("aria-label", TEXT.ui["updateModuleButton.1"](module.label));
  const ready = 1 - Math.min(1, (player.moduleCooldown || 0) / module.cooldown);
  touchModuleButton.style.setProperty("--ready", ready);
  touchModuleButton.classList.toggle("ready", ready >= 1);
  touchModuleButton.classList.toggle("group", Boolean(module.group)); // общий модуль «Оглушение» — крупнее
}
