// --- ИНТЕРФЕЙС: меню, пауза, итоги, счёт, всплывающие сообщения ---
import { cardLoaded, cardWindow } from "./card.js";
import { DEFAULT_STATUS, HULLS, HULL_IDS, PALETTE, TEAM_NAMES } from "./config.js";
import { game } from "./state.js";
import { recordEvent } from "./effects.js";
import { MODES, MODE_IDS, TIME_OPTIONS, cleanGoals, describeMode, goalWord, parseSquads, teamCap, timeLabel } from "./modes.js";
import { WEAPONS, WEAPON_IDS } from "./weapons.js";
import { MODULES, MODULE_IDS } from "./modules.js";
import { MISSIONS, SPEAKERS, UPCOMING_WORLDS, WORLDS } from "./missions.js";
import { PARTY_SIZE, isMissionUnlocked, loadProgress, moduleLocked, partyOf, starLabels } from "./campaign.js";
import { REWARD_TEXT, loadRelics, loadSideProgress, sideDoneCount } from "./sidequests.js";
import { loadKillStats, worldQuestProgress } from "./worldquests.js";
import { closeArt, galleryCount, renderGallery } from "./gallery.js";
import * as net from "./net.js";
import { getVolume, onVolumeChange, setVolume } from "./sound.js";
import { drawMapPreview, drawTankPreview, setSharpness, sharpness } from "./render.js";
import { setVsync, vsync } from "./vsync.js";
import { canFullscreen, isFullscreen, onFullscreenChange, toggleFullscreen } from "./screen.js";
import { fpsShown, setFpsShown } from "./fps.js";
import { autoAimOn, setAutoAim } from "./autoaim.js";
import { renderTutorial } from "./tutorial.js";
import { guestLocals } from "./netplay.js";
import { applyLoadout } from "./match.js";
import { COUCH_MAX, PLAYER_COLORS, assignPad, cleanCouchName, couch, humanCap, nextCouchName, playerColor, joinFromMenu, removeCouchPlayer, updateCouchPlayer } from "./couch.js";
import { connectedPadKinds, connectedPads, padInfo, padLabel, padLabelFor } from "./gamepad.js";
import { TEXT } from "./texts.js";
import { commandable } from "./orders.js";
import { DAYTIMES, MAP_CHOICES, SEASONS, mapLabel, versusMap } from "./arenas.js";
import { strikeLeft } from "./support.js";
import { renderGarage, tankCanvas, tankSummary } from "./garage.js";
import {
  actionButton, choiceCard, el, field, icon, keepFocus, placeIcons, segments, selectCards, selectSegments, selectSlider, slider, tile, worldTabs
} from "./menu-kit.js";

const $ = (id) => document.getElementById(id);
export const dom = {
  overlay: $("overlay"),
  dialog: $("dialog"),
  head: $("dialogHead"),
  back: $("backButton"),
  kicker: $("dialogKicker"),
  title: $("dialogTitle"),
  headNote: $("headNote"),
  body: $("dialogBody"),
  copy: $("dialogCopy"),
  foot: $("dialogFoot"),
  menuHome: $("menuHome"),
  homeButtons: [...document.querySelectorAll(".home-button")],
  homeCampaignNote: $("homeCampaignNote"),
  homeFriendsNote: $("homeFriendsNote"),
  homeGalleryNote: $("homeGalleryNote"),
  // С друзьями: выбор «по сети или на одном экране», лобби
  friendsStart: $("friendsStart"),
  friendsChoices: $("friendsChoices"),
  friendsError: $("friendsError"),
  nameField: $("nameField"),
  playerName: $("playerName"),
  lobby: $("lobby"),
  squadPanel: $("squadPanel"),
  squadTitle: $("squadTitle"),
  netRoom: $("netRoom"),
  squadSlots: $("squadSlots"),
  squadBots: $("squadBots"),
  couchPanel: $("couchPanel"),
  lobbyGameTitle: $("lobbyGameTitle"),
  menuTabsRow: $("menuTabs"),
  menuTabs: [...document.querySelectorAll(".menu-tab")],
  lobbyTiles: $("lobbyTiles"),
  // Кампания
  campaignPanel: $("campaignPanel"),
  worldTabs: $("worldTabs"),
  missionList: $("missionList"),
  missionBrief: $("missionBrief"),
  worldUpcoming: $("worldUpcoming"),
  campaignExtras: $("campaignExtras"),
  // Свободный бой
  versusPanel: $("versusPanel"),
  modeCards: $("modeCards"),
  modeDescription: $("modeDescription"),
  versusTiles: $("versusTiles"),
  // Вложенные экраны
  panel: $("menuPanel"),
  garage: $("garage"),
  missionStory: $("missionStory"),
  galleryPanel: $("galleryPanel"),
  // Списки-хранилище: что выбрано
  modeSelect: $("modeSelect"),
  lineupSelect: $("lineupSelect"),
  goalSelect: $("goalSelect"),
  timeSelect: $("timeSelect"),
  mapSelect: $("mapSelect"),
  seasonSelect: $("seasonSelect"),
  daytimeSelect: $("daytimeSelect"),
  difficultySelect: $("difficultySelect"),
  hullSelect: $("hullSelect"),
  weaponSelect: $("weaponSelect"),
  moduleSelect: $("moduleSelect"),
  // Итоги и пауза
  resultTable: $("resultTable"),
  resultBody: $("resultBody"),
  standingsTable: $("standingsTable"),
  standingsHead: $("standingsHead"),
  standingsBody: $("standingsBody"),
  missionStars: $("missionStars"),
  missionAfter: $("missionAfter"),
  pauseTiles: $("pauseTiles"),
  // Низ окна
  tankButton: $("tankButton"),
  tankPreview: $("tankPreview"),
  loadoutSummary: $("loadoutSummary"),
  squadNote: $("squadNote"),
  dialogButtons: $("dialogButtons"),
  primaryButton: $("primaryButton"),
  menuHints: $("menuHints"),
  secondaryButton: $("secondaryButton"),
  retryButton: $("retryButton"),
  pauseButton: $("pauseButton"),
  touchPauseButton: $("touchPauseButton"),
  gameStatus: $("gameStatus"),
  scoreChips: $("scoreChips"),
  gameActions: document.querySelector(".game-actions"),
  toast: $("gameToast"),
  audioSettings: $("audioSettings"),
  settingsName: $("settingsName"),
  controlsHelp: $("controlsHelp"),
  effectsVolume: $("effectsVolume"),
  effectsVolumeValue: $("effectsVolumeValue"),
  musicVolume: $("musicVolume"),
  musicVolumeValue: $("musicVolumeValue"),
  sharpness: $("sharpness"),
  sharpnessValue: $("sharpnessValue"),
  vsync: $("vsync"),
  vsyncValue: $("vsyncValue"),
  fullscreenRow: $("fullscreenRow"),
  fullscreenSwitch: $("fullscreenSwitch"),
  fullscreenSwitchValue: $("fullscreenSwitchValue"),
  showFps: $("showFps"),
  showFpsValue: $("showFpsValue"),
  autoAim: $("autoAim"),
  autoAimValue: $("autoAimValue")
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
  // Во весь экран (screen.js). Браузер может не разрешить это с геймпада — тогда подсказываем клавишу
  const showFullscreen = () => {
    dom.fullscreenSwitch.checked = isFullscreen();
    dom.fullscreenSwitchValue.textContent = TEXT.ui[isFullscreen() ? "switch.on" : "switch.off"];
  };
  dom.fullscreenRow.hidden = !canFullscreen();
  showFullscreen();
  dom.fullscreenSwitch.addEventListener("change", async () => {
    const wanted = dom.fullscreenSwitch.checked;
    await toggleFullscreen();
    if (isFullscreen() !== wanted) showToast(TEXT.ui["fullscreen.denied"]);
    showFullscreen();
  });
  onFullscreenChange(showFullscreen);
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
  // Автоприцел для всех пушек (autoaim.js)
  const showAutoAim = (on) => {
    dom.autoAim.checked = on;
    dom.autoAimValue.textContent = TEXT.ui[on ? "switch.on" : "switch.off"];
  };
  showAutoAim(autoAimOn());
  dom.autoAim.addEventListener("change", () => showAutoAim(setAutoAim(dom.autoAim.checked)));
}

const SETTINGS_KEY = "capture.settings"; // едет и на карте памяти (js/card.js)
let toastTimer = 0;
let chipValues = [];
let timerValue = null;
let overlayKind = "menu";
let menuTab = "campaign";
// Страница главного меню: home — заставка с кнопками, остальные — по одной задаче на экран.
let menuPage = "home";
// Вложенный экран поверх страницы или паузы: map | rules | mode | mission | quests | couch | tank | settings.
// На странице — только сводка плитками, сам выбор — на своём экране. «Назад», Esc и B сначала закрывают его.
let menuPanel = null;
// «С друзьями» → «На одном экране»: лобби без сети
let localLobby = false;
// Чей танк открыт в гараже: me — свой, p2, p3… — игрока у экрана
let garageKey = "me";
// Код комнаты, который начали вводить: поле перерисовывается вместе со страницей
let codeDraft = "";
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

// Модули для выбора: закрытые награды недоступны (campaign.js, MODULE_REWARDS); карточки с замком рисует js/garage.js.
function moduleEntries() {
  const progress = loadProgress();
  return MODULE_IDS.map((id) => [id, MODULES[id].label, moduleLocked(id, progress)]);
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
  fillSelect(dom.goalSelect, mode.goal.options.map((value) => [value, value + " " + goalWord(mode.id, value)]));
  fillSelect(dom.timeSelect, TIME_OPTIONS.map((value) => [value, timeLabel(value)]));
  dom.goalSelect.value = String(goals.score);
  dom.timeSelect.value = String(goals.time);
  const current = preferredLineup || dom.lineupSelect.value;
  fillSelect(dom.lineupSelect, mode.lineup.options.map((option) => [option.value, option.label]));
  dom.lineupSelect.value = mode.lineup.options.some((option) => option.value === current) ? current : mode.lineup.fallback;
  // Больше 12 танков на маленькой карте режима — тесно: подсказываем взять большую
  const crowd = mode.roster(dom.lineupSelect.value).length > 12 && dom.mapSelect.value === "auto";
  dom.modeDescription.textContent = describeMode(mode, goals) + (crowd ? " " + TEXT.ui["bigBattle.map"] : "");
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
  // Имя по умолчанию в поле не пишем: иначе его пришлось бы стирать, чтобы вписать своё
  dom.playerName.value = saved.name && saved.name !== TEXT.ui["cleanName.1"] ? saved.name : "";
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
  let renameTimer = 0;
  dom.playerName.addEventListener("input", () => {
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
  // Режим, состав, карта, условия: меню перерисовать, в комнате хост сразу разошлёт выбор
  const goalsChanged = () => {
    goalsByMode[dom.modeSelect.value] = { score: Number(dom.goalSelect.value), time: Number(dom.timeSelect.value) };
  };
  dom.goalSelect.addEventListener("change", goalsChanged);
  dom.timeSelect.addEventListener("change", goalsChanged);
  for (const select of [dom.modeSelect, dom.lineupSelect, dom.mapSelect, dom.seasonSelect, dom.daytimeSelect, dom.goalSelect, dom.timeSelect, dom.difficultySelect]) {
    select.addEventListener("change", () => {
      refreshMenuDetails();
      menuChanged();
    });
  }
  for (const homeButton of dom.homeButtons) {
    homeButton.addEventListener("click", () => {
      if (homeButton.dataset.page === "gallery") showGallery();
      else if (homeButton.dataset.page === "card") openCard();
      else openMenuPage(homeButton.dataset.page);
    });
  }
  for (const select of [dom.hullSelect, dom.weaponSelect, dom.moduleSelect]) {
    select.addEventListener("change", () => {
      renderMenu();
      loadoutListener();
    });
  }
  dom.back.append(icon("back"), el("span", "", TEXT.ui["menu.back"]));
  dom.back.addEventListener("click", goBack);
  dom.tankButton.addEventListener("click", () => openPanel("tank"));
  placeIcons(dom.overlay);
  for (const text of TEXT.ui["menu.controls"]) {
    const [who, ...lines] = text;
    dom.controlsHelp.append(el("div", "controls-column", el("strong", "", who), ...lines.map(([keys, what]) => el("p", "", el("kbd", "", keys), what))));
  }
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
  menuChanged();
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
  renderMenu();
}

export function joinRoomFromMenu(code, token) {
  squad.mode = "friends";
  // По ссылке друга — сразу на «С друзьями»: там видно и что подключаемся, и ошибку
  if (!token) menuPage = "friends";
  net.joinRoom(code, cleanName(dom.playerName.value), token);
  renderMenu();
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

// «С друзьями», первый вопрос: по сети или на одном экране. Комнаты ещё нет.
function renderFriendsStart() {
  const busy = net.net.status === "connecting";
  dom.friendsError.textContent = net.net.error || "";
  dom.friendsError.hidden = !net.net.error;
  const create = choiceCard("create", "net", busy ? TEXT.ui["renderNetRoom.3"] : TEXT.ui["renderNetRoom.4"], TEXT.ui["friends.create"], createRoomFromMenu, "main");
  create.disabled = busy;
  const input = document.createElement("input");
  input.className = "net-code";
  input.maxLength = 5;
  input.placeholder = TEXT.ui["renderNetRoom.1"];
  input.autocomplete = "off";
  input.spellcheck = false;
  input.dataset.key = "code";
  input.value = codeDraft;
  input.setAttribute("aria-label", TEXT.ui["renderNetRoom.2"]);
  const enter = actionButton("button", "enter", () => codeDraft.length === 5 && joinRoomFromMenu(codeDraft), TEXT.ui["renderNetRoom.5"]);
  enter.disabled = busy || codeDraft.length !== 5;
  input.addEventListener("input", () => {
    codeDraft = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (input.value !== codeDraft) input.value = codeDraft;
    enter.disabled = codeDraft.length !== 5;
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && codeDraft.length === 5) joinRoomFromMenu(codeDraft);
  });
  const join = el("div", "choice-card still", el("span", "choice-icon", icon("key")), el("strong", "", TEXT.ui["friends.join"]),
    el("small", "", TEXT.ui["friends.join.note"]), el("span", "code-row", input, enter));
  const cards = [create, join];
  // Телефон без геймпадов — вдвоём за одним экраном не сыграть
  if (navigator.getGamepads && !(coarsePointer.matches && !connectedPads().length && !couch.players.length)) {
    cards.push(choiceCard("local", "gamepad", TEXT.ui["friends.local"], couch.players.length ? couchCount() : TEXT.ui["friends.local.note"], () => {
      localLobby = true;
      menuChanged();
      focusPageStart();
    }));
  }
  dom.friendsChoices.replaceChildren(...cards);
}

// Комната: код крупно, ссылка и выход
function renderNetRoom(room) {
  dom.netRoom.hidden = !room;
  if (!room) return;
  const copy = actionButton("button", "copy", async () => {
    const url = location.origin + location.pathname + "?room=" + room.room;
    try {
      await navigator.clipboard.writeText(url);
      showToast(TEXT.ui["fn.1"]);
    } catch (error) {
      showToast(TEXT.ui["fn.2"](room.room));
    }
  }, icon("link"), TEXT.ui["renderNetRoom.8"]);
  dom.netRoom.replaceChildren(
    el("div", "room-code", el("small", "", net.net.status === "reconnecting" ? TEXT.ui["renderNetRoom.6"] : TEXT.ui["renderNetRoom.7"]), el("strong", "net-room-code", room.room)),
    copy,
    actionButton("button quiet", "leave", () => net.leaveRoom(), icon("exit"), TEXT.ui["renderNetRoom.9"])
  );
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

// Игрок комнаты: имя, готовность, «выгнать» у хоста
function playerPill(player, room) {
  const pill = el("div", "player-pill" + (player.id === room.you ? " you" : "") + (player.away ? " away" : "") + (player.ready && player.id !== room.host ? " ready" : ""),
    el("span", "player-name", (player.id === room.host ? "★ " : "") + player.name));
  pill.title = player.away ? TEXT.ui["renderSquad.1"] : player.ready ? TEXT.ui["renderSquad.2"] : "";
  if (player.away) pill.append(el("small", "", "…"));
  else if (player.id !== room.host) pill.append(player.ready ? icon("check") : el("small", "", TEXT.ui["lobby.notReady"]));
  if (room.host === room.you && player.id !== room.you) {
    const kick = actionButton("kick", "kick-" + player.id, () => net.kick(player.id), "✕");
    kick.title = TEXT.ui["renderSquad.3"];
    pill.append(kick);
  }
  return pill;
}

// Команды: у каждой — кто в ней, боты (хост меняет их «−/+») и кнопка «Перейти сюда».
function teamColumns(room) {
  const counts = teamCounts(room);
  const bots = roomTeamBots() || [];
  const players = playersInTeams(room.teams);
  const locals = roomTeamLocals();
  const host = room.host === room.you;
  const me = myRoomPlayer();
  return Array.from({ length: room.teams }, (_, team) => {
    const mine = me && me.team === team;
    const open = mine || teamOpen(room, team, room.you);
    const column = el("div", "team-column" + (mine ? " mine" : ""),
      el("div", "team-head", el("i"), el("strong", "", TEAM_NAMES[team] || TEXT.ui["renderTeamPicker.2"](team)), el("small", "", String(counts[team]))),
      ...room.players.filter((player) => player.team === team).map((player) => playerPill(player, room)),
      locals[team] ? el("small", "team-locals", TEXT.ui["lobby.locals"](locals[team])) : null);
    column.style.setProperty("--team", PALETTE[team].color);
    const line = el("div", "team-bots", el("span", "", bots[team] + " " + plural(bots[team], TEXT.ui["renderTeamPicker.9"], TEXT.ui["renderTeamPicker.10"], TEXT.ui["renderTeamPicker.11"])));
    if (host) {
      // Менять можно и во время боя — состав для следующего.
      const full = players[team] + bots[team] >= teamCap(room.teams);
      const minus = actionButton("bot-step", "bot-minus-" + team, () => changeBots(team, -1), "−");
      minus.title = TEXT.ui["renderTeamPicker.12"];
      minus.disabled = bots[team] <= 0;
      const plus = actionButton("bot-step", "bot-plus-" + team, () => changeBots(team, 1), "+");
      plus.title = full ? TEXT.ui["renderTeamPicker.13"](teamCap(room.teams)) : TEXT.ui["renderTeamPicker.14"];
      plus.disabled = full;
      line.append(minus, plus);
    }
    column.append(line);
    if (mine) column.append(el("small", "team-here", TEXT.ui["renderTeamPicker.3"]));
    else {
      const go = actionButton("team-go", "team-" + team, () => net.setTeam(team), TEXT.ui["renderTeamPicker.4"]);
      go.title = open ? "" : TEXT.ui["renderTeamPicker.5"];
      go.disabled = !open;
      column.append(go);
    }
    return column;
  });
}

// --- Игроки у этого экрана: первый — клавиатура и мышь, остальные — по геймпаду ---
const coarsePointer = window.matchMedia("(pointer: coarse)");

function couchCount() {
  return TEXT.ui["renderCouch.1"](couch.players.length, plural(couch.players.length + 1, TEXT.ui["renderCouch.1#2"], TEXT.ui["renderCouch.2#2"], TEXT.ui["renderCouch.3#2"]));
}

// Строка игрока у экрана: имя, геймпад, танк (открывает гараж), команда, «убрать»
function couchRow(player, pads, teams) {
  const key = "p" + player.number;
  const row = el("div", "couch-player");
  row.style.setProperty("--couch-color", PLAYER_COLORS[(player.number - 1) % PLAYER_COLORS.length]);
  // Имя: вписать с клавиатуры или 🎲 — следующее из списка (удобно с геймпада)
  const name = document.createElement("input");
  name.type = "text";
  name.className = "couch-name";
  name.maxLength = 16;
  name.value = player.name || "";
  name.placeholder = TEXT.ui["renderCouch.5"];
  name.setAttribute("aria-label", TEXT.ui["renderCouch.6"](player.number));
  name.dataset.key = key + "-name";
  name.addEventListener("change", () => updateCouchPlayer(player, { name: cleanCouchName(name.value) || nextCouchName() }));
  const dice = actionButton("couch-dice", key + "-dice", () => updateCouchPlayer(player, { name: nextCouchName(player.name) }), "🎲");
  dice.title = TEXT.ui["renderCouch.7"];
  // Геймпад игрока: сам нажал A — подставился его; здесь же можно выбрать другой (занятый — поменяются)
  const hasPad = player.pad !== null && pads.includes(player.pad);
  const pad = document.createElement("select");
  pad.className = "couch-pad" + (hasPad ? "" : " wait");
  pad.dataset.key = key + "-pad";
  pad.setAttribute("aria-label", TEXT.ui["renderCouch.pad"](player.number));
  fillSelect(pad, [["", TEXT.ui["renderCouch.pad.wait"]], ...pads.map((index) => {
    const info = padInfo(index);
    return [String(index), "🎮 " + (index + 1) + " · " + info.kind + (info.standard ? "" : TEXT.ui["renderCouch.8"])];
  })]);
  pad.value = hasPad ? String(player.pad) : "";
  pad.addEventListener("change", () => assignPad(player, pad.value === "" ? null : Number(pad.value)));
  // Огонёк: горит, пока трогаешь этот геймпад, — видно, что игроку достался именно он.
  if (hasPad) row.dataset.pad = String(player.pad);
  if (moduleLocked(player.module)) player.module = "dash";
  const tank = actionButton("couch-tank", key + "-tank", () => openGarage(key),
    tankCanvas(player, { width: 44, height: 38 }), el("span", "", tankSummary(player)), icon("next", "tile-arrow"));
  const remove = actionButton("kick", key + "-remove", () => removeCouchPlayer(player), "✕");
  remove.title = TEXT.ui["renderCouch.12"];
  row.append(el("span", "couch-dot"), el("span", "couch-who", name, dice, pad), remove, tank);
  if (teams) {
    row.append(segments(key + "-team", TEAM_NAMES.slice(0, 2).map((label, index) => [String(index), label]), player.team,
      (value) => updateCouchPlayer(player, { team: Number(value) }), { label: TEXT.ui["renderCouch.13"](player.number) }));
  }
  return row;
}

// Кто играет за этим экраном: ты и до трёх друзей с геймпадами
function renderCouch() {
  const panel = dom.couchPanel;
  const pads = connectedPads();
  const room = net.net.room;
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  // Команду своим у экрана выбираем только в командном свободном бою без комнаты (в комнате — команда хозяина).
  const teams = menuTab === "versus" && mode.teamBased && !room;
  const free = pads.filter((index) => !couch.players.some((player) => player.pad === index));
  const rows = couch.players.map((player) => couchRow(player, pads, teams));
  if (!room) {
    // Первый игрок — ты: клавиатура и мышь или свободный геймпад
    const you = el("div", "couch-player first", el("span", "couch-dot"),
      el("span", "couch-who", el("strong", "", cleanName(dom.playerName.value)), el("small", "", free.length ? TEXT.ui["couch.first.pad"] : TEXT.ui["couch.first"])));
    you.style.setProperty("--couch-color", PLAYER_COLORS[0]);
    rows.unshift(you);
  }
  const add = actionButton("add-player", "add", () => joinFromMenu(document.body.classList.contains("pad-nav")), icon("plus"), TEXT.ui["renderCouch.3"]);
  add.disabled = couch.players.length >= COUCH_MAX || game.phase !== "menu";
  add.title = TEXT.ui["renderCouch.4"](padLabel("A"));
  const note = couch.waiting ? TEXT.ui["renderCouch.16"] : !pads.length ? TEXT.ui["renderCouch.15"] : add.disabled ? "" : TEXT.ui["couch.join"](padLabel("A"));
  panel.replaceChildren(...rows, add, el("p", "couch-note" + (couch.waiting ? " wait" : ""), note));
}

// Видна ли в меню панель игроков у экрана (A на свободном геймпаде — «я новый игрок», main.js)
export function couchPanelOpen() {
  return overlayKind === "menu" && !dom.couchPanel.hidden && dom.couchPanel.getClientRects().length > 0;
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
  renderMenuHints();
  const key = (name) => "<kbd>" + padLabel(name) + "</kbd>";
  hints.innerHTML = TEXT.ui["renderPadHints.1"](key("RT"), key("X"), key("A"), key("START"), key("Y"));
  renderMenu();
}

// Геймпад подключили или отключили — подписи «геймпад N» в меню.
window.addEventListener("gamepadconnected", () => renderMenu());
window.addEventListener("gamepaddisconnected", () => renderMenu());

// Лобби: слева — кто играет, справа — во что. В комнате друзей и для «На одном экране».
function renderLobby() {
  const room = net.net.room;
  const guest = net.isGuest();
  const campaign = menuTab === "campaign";
  dom.squadTitle.textContent = room ? TEXT.ui["lobby.players"](room.players.length, room.seats) : TEXT.ui["lobby.local"];
  renderNetRoom(room);
  dom.squadSlots.hidden = !room;
  dom.squadSlots.classList.toggle("teams", Boolean(room && room.teams));
  if (room) dom.squadSlots.replaceChildren(...(room.teams ? teamColumns(room) : room.players.map((player) => playerPill(player, room))));
  // Боты-напарники — только в кампании; их места заняли друзья — выбирать нечего
  const most = Math.max(0, PARTY_SIZE - 1 - friendsInRoom() - couch.players.length);
  dom.squadBots.hidden = !campaign || !most;
  if (!dom.squadBots.hidden) {
    const bots = Math.min(most, squad.slots.filter((slot) => slot === "bot").length);
    dom.squadBots.replaceChildren(field(TEXT.ui["lobby.bots"], segments("bots", Array.from({ length: most + 1 }, (_, count) => [count, String(count)]), bots, (count) => {
      squad.slots = squad.slots.map((_, index) => (index < Number(count) ? "bot" : "open"));
      menuChanged();
    }, { disabled: guest || Boolean(room && room.phase !== "lobby"), label: TEXT.ui["lobby.bots"] })));
  }
  // Во что играем: гость видит выбор хоста, хост меняет
  dom.lobbyGameTitle.textContent = guest ? TEXT.ui["lobby.hostChose"] : TEXT.ui["lobby.game"];
  dom.menuTabsRow.hidden = guest;
  for (const tab of dom.menuTabs) {
    const active = tab.dataset.tab === menuTab;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  }
  const open = (panel) => (guest ? null : () => openPanel(panel));
  if (campaign) {
    const mission = currentMission();
    const world = WORLDS.find((candidate) => candidate.id === mission.world);
    dom.lobbyTiles.replaceChildren(
      tile("mission", mission.world, world ? world.title : "", mission.title, open("mission")),
      guest ? tile("difficulty", "tank", TEXT.ui["rules.difficulty"], difficultyLabel()) : field(difficultyTitle(), selectSegments(dom.difficultySelect))
    );
  } else {
    const mode = MODES[dom.modeSelect.value] || MODES.ffa;
    dom.lobbyTiles.replaceChildren(tile("mode", mode.id, TEXT.ui["tile.mode"], mode.label, open("mode")), ...battleTiles(open));
  }
  dom.squadNote.textContent = squadNote(room, campaign);
}

// Плитки боя: карта и правила — сводкой, выбор — на своём экране
function battleTiles(open) {
  return [
    tile("map", "map", TEXT.ui["tile.map"], mapSummary(), open("map")),
    tile("rules", "rules", TEXT.ui["tile.rules"], rulesSummary(), open("rules"))
  ];
}

const chosenText = (select) => (select.selectedOptions[0] ? select.selectedOptions[0].textContent : "");
const difficultyLabel = () => chosenText(dom.difficultySelect);
// Кампания: «Сложность тяжёлая — для настоящих танкистов» (что меняется — config.js, DIFFICULTY)
const difficultyTitle = () => el("span", "", TEXT.ui["rules.difficulty"], el("small", "", TEXT.ui["mission.difficulty.notes"][dom.difficultySelect.value]));

function mapSummary() {
  return [dom.mapSelect, dom.seasonSelect, dom.daytimeSelect].map(chosenText).join(" · ");
}

// В комнате командный состав задают боты у команд, а не «N на N»
const lineupInRoom = () => net.inRoom() && lobbyTeams() > 0;

function rulesSummary() {
  return [lineupInRoom() ? "" : chosenText(dom.lineupSelect), chosenText(dom.goalSelect), chosenText(dom.timeSelect), difficultyLabel()].filter(Boolean).join(" · ");
}

function squadNote(room, campaign) {
  const party = partyOf({ squad, netHumans: Array.from({ length: friendsInRoom() + (net.isHost() ? guestLocals() : 0) }) });
  const tougher = Math.round((party.scale - 1) * 100);
  const strength = campaign && party.size > 1 ? TEXT.ui["squadNote.1"](party.size, tougher ? TEXT.ui["squadNote.1#2"](tougher) : "") : "";
  if (!room) return strength;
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
  const ask = room.teams ? TEXT.ui["squadNote.10"] : TEXT.ui["squadNote.11"];
  return room.phase === "playing" ? TEXT.ui["squadNote.4#2"](ask) : ask[0].toUpperCase() + ask.slice(1) + ".";
}

// --- Кампания в меню ---
// Очень длинное слово («Заводоуправление») шире карточки: разрешаем перенос по слогам, с дефисом
const softHyphens = (text) => text.replace(/[а-яё]{12,}/gi, (word) =>
  word.replace(/([а-яё]{2,}?[аеёиоуыэюя])(?=[бвгджзйклмнпрстфхцчшщ][аеёиоуыэюя][а-яё])/gi, "$1\u00AD"));

// Какой мир открыт в меню: по умолчанию тот, где выбранная миссия.
let viewWorld = null;

function worldOfMission(missionId) {
  return Math.max(0, WORLDS.findIndex((world) => world.missions.some((mission) => mission.id === missionId)));
}

const currentMission = () => MISSIONS.find((candidate) => candidate.id === selectedMission) || MISSIONS[0];

function showWorld(index) {
  viewWorld = Math.max(0, Math.min(WORLDS.length - 1, index));
  const progress = loadProgress();
  // Выбираем последнюю открытую миссию этого мира, если такая есть.
  const open = WORLDS[viewWorld].missions.filter((mission) => isMissionUnlocked(mission.id, progress));
  if (open.length && !net.isGuest() && viewWorld !== worldOfMission(selectedMission)) selectedMission = open[open.length - 1].id;
  menuChanged();
}

// Кампания: миры вкладками, слева — миссии мира, справа — выбранная миссия. Всё, что не нужно каждый раз
// (задания мира, история), — за нажатием.
function renderCampaign() {
  const progress = loadProgress();
  const sideProgress = loadSideProgress();
  const worldIndex = viewWorld ?? worldOfMission(selectedMission);
  const world = WORLDS[worldIndex];
  const locked = !isMissionUnlocked(world.missions[0].id, progress);
  dom.worldTabs.classList.add("shoulder-tabs");
  dom.worldTabs.replaceChildren(...worldTabs(WORLDS.map((candidate, index) => ({
    index, id: candidate.id, title: candidate.title, dlc: candidate.dlc, locked: !isMissionUnlocked(candidate.missions[0].id, progress)
  })), worldIndex, showWorld, TEXT.ui["world.dlc"]));
  dom.missionList.replaceChildren(...world.missions.map((mission, index) => {
    const unlocked = isMissionUnlocked(mission.id, progress);
    const active = mission.id === selectedMission;
    // Бонусная миссия (снежки «Зимы») — снежинка вместо номера
    const card = actionButton("mission-card" + (active ? " selected" : "") + (mission.boss ? " boss" : ""), "mission-" + mission.id, () => {
      if (active) return;
      selectedMission = mission.id;
      menuChanged();
    }, el("span", "mission-number", unlocked ? (mission.boss ? "☠" : mission.bonus ? "❄" : String(index + 1)) : icon("lock")),
    el("span", "mission-title", softHyphens(mission.title)),
    unlocked ? el("span", "mission-card-stars", ...starSpans(progress[mission.id] || 0)) : null);
    card.disabled = !unlocked;
    card.setAttribute("aria-pressed", String(active));
    return card;
  }));
  dom.missionBrief.replaceChildren(...(locked ? lockedWorldBrief(world) : missionBrief(currentMission(), progress, sideProgress)));
  // Под списком: сложность и задания мира плиткой
  const quests = worldQuestProgress(world);
  const extras = [field(difficultyTitle(), selectSegments(dom.difficultySelect))];
  if (quests.length && !locked) {
    extras.push(tile("quests", "medal", TEXT.ui["tile.quests"], TEXT.ui["tile.quests.value"](quests.filter((entry) => entry.done).length, quests.length), () => openPanel("quests")));
  }
  if (couch.players.length && menuPage === "campaign") extras.push(couchTile());
  dom.campaignExtras.replaceChildren(...extras);
  dom.worldUpcoming.textContent = world.dlc && UPCOMING_WORLDS.length ? TEXT.ui["renderCampaign.2"](UPCOMING_WORLDS.join(", ")) : "";
  dom.worldUpcoming.hidden = !dom.worldUpcoming.textContent;
}

const couchTile = () => tile("couch", "gamepad", TEXT.ui["tile.couch"], couchCount(), () => openPanel("couch"));

function starSpans(count) {
  return [0, 1, 2].map((index) => el("i", index < count ? "on" : "", "★"));
}

function worldStars(world, progress = loadProgress()) {
  return world.missions.reduce((sum, mission) => sum + (progress[mission.id] || 0), 0);
}

// Карточка выбранной миссии: картинка с названием, задание, за что звёзды
function missionBrief(mission, progress, sideProgress) {
  const stars = progress[mission.id] || 0;
  const banner = el("div", "mission-banner " + mission.world, el("span", "banner-place", missionPlace(mission)), el("h3", "", mission.title),
    el("span", "banner-stars", ...starSpans(stars)));
  // Картинка сцены перед миссией (images/dialogs); нет сцены — остаётся цвет мира
  if (mission.dialog) banner.style.setProperty("--picture", "url(\"" + new URL(dialogBackground(mission.id, false), location.href) + "\")");
  let story = null;
  if (mission.story) {
    story = actionButton("story-link", "story", showMissionStory, icon("book"), TEXT.ui["renderCampaign.1"]);
    story.dataset.padKey = "Y";
    story.dataset.padLabel = TEXT.ui["renderCampaign.1"];
  }
  const goals = el("ul", "mission-goals", ...starLabels(mission).map((text) => el("li", stars === 3 ? "on" : "", el("i", "", "★"), text)));
  const side = (mission.side || []).length;
  const chips = el("div", "mission-chips",
    side ? el("span", "", "◆ " + TEXT.ui["mission.side"](sideDoneCount(mission, sideProgress), side)) : null,
    mission.relic ? el("span", "", "✦ " + TEXT.ui[loadRelics()[mission.id] ? "mission.relic.found" : "mission.relic"]) : null,
    story);
  return [banner, el("div", "mission-text", el("p", "", mission.brief), goals, chips)];
}

// Мир ещё закрыт: что сделать, чтобы открыть
function lockedWorldBrief(world) {
  const first = world.missions[0];
  const gate = MISSIONS.find((candidate) => candidate.id === first.requires);
  const text = world.dlc ? (gate ? TEXT.ui["renderCampaign.3"](gate.title) : "") : TEXT.ui["renderCampaign.6"];
  return [el("div", "world-locked", icon("lock"), el("h3", "", TEXT.ui["world.locked"](world.title)), el("p", "", text))];
}

export function setMenuTab(tab) {
  menuTab = tab === "versus" ? "versus" : "campaign";
  const guest = net.isGuest();
  for (const select of [dom.modeSelect, dom.lineupSelect, dom.goalSelect, dom.timeSelect, dom.mapSelect, dom.seasonSelect, dom.daytimeSelect, dom.difficultySelect]) select.disabled = guest;
  menuChanged();
}

// Выбор в меню изменился: перерисовать и, если мы хост, разослать комнате
function menuChanged() {
  if (net.inRoom()) squad.mode = "friends";
  renderMenu();
  syncLobby();
}

const TITLES = TEXT.ui["menu.titles"];
const PAGES = ["campaign", "versus", "friends", "settings"];
// Эти экраны меняют общий выбор комнаты — гостю они не нужны
const HOST_PANELS = ["map", "rules", "mode", "mission", "quests"];

// Что сейчас на экране: вложенный экран важнее страницы
function currentView() {
  if (menuPanel) return menuPanel;
  if (overlayKind !== "menu") return overlayKind;
  if (menuPage === "friends") return net.inRoom() || localLobby ? "lobby" : "friends";
  return menuPage;
}

// Нарисовать меню (или паузу) заново. Что где видно — здесь, содержимое — в render…
function renderMenu() {
  if ((overlayKind !== "menu" && overlayKind !== "pause") || dom.overlay.hidden) return;
  keepFocus(dom.dialog, () => {
    if (overlayKind === "menu" && net.inRoom()) {
      menuPage = "friends"; // в комнате друзей меню всегда на странице «С друзьями»
      localLobby = false;
    }
    if (net.isGuest() && HOST_PANELS.includes(menuPanel)) menuPanel = null;
    const view = currentView();
    applyView(view);
    if (view === "home") updateHomeNotes();
    else if (view === "campaign" || view === "mission") renderCampaign();
    else if (view === "versus" || view === "mode") renderVersus(view);
    else if (view === "friends") renderFriendsStart();
    else if (view === "lobby") renderLobby();
    else if (view === "map") renderMapPanel();
    else if (view === "rules") renderRulesPanel();
    else if (view === "quests") renderQuestsPanel();
    else if (view === "card") renderCardPanel();
    else if (view === "tank") renderTankPanel();
    else if (view === "pause") renderPauseTiles();
    if (!dom.couchPanel.hidden) renderCouch();
    if (!dom.tankButton.hidden) renderTankButton();
  });
}

function showSections(view) {
  dom.overlay.dataset.view = view;
  dom.overlay.classList.toggle("home", view === "home");
  const show = (element, ...views) => { element.hidden = !views.includes(view); };
  show(dom.menuHome, "home");
  show(dom.friendsStart, "friends");
  show(dom.lobby, "lobby");
  show(dom.campaignPanel, "campaign", "mission");
  show(dom.versusPanel, "versus", "mode");
  show(dom.panel, "map", "rules", "quests", "card");
  show(dom.garage, "tank");
  show(dom.audioSettings, "settings");
  show(dom.pauseTiles, "pause");
  show(dom.missionStory, "mission-story", "finale");
  show(dom.galleryPanel, "gallery");
  show(dom.resultTable, "result");
  show(dom.missionStars, "mission-result");
  show(dom.couchPanel, "couch");
  dom.standingsTable.hidden = true;
  dom.missionAfter.hidden = true;
  dom.head.hidden = view === "home";
  dom.body.hidden = view === "home";
  dom.foot.hidden = view === "home" || view === "friends" || view === "gallery" || view === "card";
  dom.back.hidden = view === "pause" || view === "result" || view === "mission-result" || view === "finale" || (view === "lobby" && net.inRoom());
  dom.kicker.hidden = true;
  dom.headNote.hidden = true;
  dom.tankButton.hidden = !["campaign", "versus", "lobby"].includes(view);
  renderMenuHints();
  dom.squadNote.hidden = view !== "lobby";
}

function applyView(view) {
  showSections(view);
  const pause = view === "pause";
  if (!pause) {
    dom.title.textContent = view === "tank" ? tankTitle() : TITLES[view] || "";
    dom.copy.hidden = true;
    dom.secondaryButton.hidden = true;
    dom.retryButton.hidden = true;
  } else applyPause();
  if (view === "campaign" || view === "mission") {
    const world = WORLDS[viewWorld ?? worldOfMission(selectedMission)];
    dom.headNote.hidden = false;
    dom.headNote.textContent = "★ " + worldStars(world) + " / " + world.missions.length * 3;
  }
  if (view === "lobby") {
    // Игроки у этого экрана — под списком друзей; телефону без геймпадов ни к чему
    dom.couchPanel.hidden = net.inRoom() && (!navigator.getGamepads || (coarsePointer.matches && !connectedPads().length && !couch.players.length));
  }
  const place = view === "lobby" ? dom.squadPanel : dom.body;
  if (dom.couchPanel.parentElement !== place) place.append(dom.couchPanel);
  // Имя видят друзья: спрашиваем на «С друзьями», поменять можно и в настройках
  if (view === "settings") dom.settingsName.append(dom.nameField);
  else if (view === "friends" && dom.nameField.parentElement !== dom.friendsStart) dom.friendsStart.prepend(dom.nameField);
  const campaign = menuTab === "campaign";
  if (pause) applyPrimary(TEXT.ui["showPause.8"], false);
  else if (view === "campaign") {
    const closed = !WORLDS[viewWorld ?? worldOfMission(selectedMission)].missions.some((mission) => mission.id === selectedMission);
    applyPrimary(closed ? TEXT.ui["world.closed"] : TEXT.ui["applyMenuPage.4"], false, closed);
  } else if (view === "versus") applyPrimary(TEXT.ui["applyMenuPage.5"], false);
  else if (view === "lobby") applyPrimary(campaign ? TEXT.ui["applyMenuPage.4"] : TEXT.ui["applyMenuPage.5"]);
  else applyPrimary(TEXT.ui["applyMenuPage.3"], false);
}

// Свободный бой: режим — карточками, остальное — плитками. В лобби режим — своим экраном, без плиток.
function renderVersus(view) {
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  dom.modeCards.replaceChildren(...selectCards(dom.modeSelect, (id) => id));
  dom.modeDescription.replaceChildren(el("strong", "", mode.label), modeAbout(mode));
  dom.versusTiles.hidden = view !== "versus";
  if (view === "versus") dom.versusTiles.replaceChildren(...battleTiles((panel) => () => openPanel(panel)), ...(couch.players.length ? [couchTile()] : []));
}

const modeAbout = (mode) => describeMode(mode, currentGoals());

// --- Вложенные экраны ---
export function openPanel(panel) {
  menuPanel = panel;
  cameKey = document.activeElement && dom.dialog.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  renderMenu();
  dom.body.scrollTop = 0;
  focusPageStart();
}

let cameKey = null; // с какой кнопки открыли — туда и вернуть фокус геймпада

function openGarage(key) {
  garageKey = key;
  openPanel("tank");
}

// Карта памяти: содержимое окна — js/card.js и /card/window.js
function openCard() {
  cameFrom = "card";
  openPanel("card");
  cardWindow.open();
}

function renderCardPanel() {
  if (dom.panel.firstElementChild !== cardWindow.root) dom.panel.replaceChildren(cardWindow.root);
}

// Закрыть вложенный экран. false — открытых нет.
export function closePanel() {
  if (dom.overlay.hidden || !menuPanel) return false;
  // Вставили карту памяти: меню помнит старые звёзды и танк — начинаем страницу заново
  if (menuPanel === "card" && cardLoaded()) {
    location.reload();
    return true;
  }
  // Гараж игрока у экрана открывали из списка этих игроков
  const fromCouch = menuPanel === "tank" && garageKey !== "me" && overlayKind === "menu" && menuPage !== "friends";
  menuPanel = fromCouch ? "couch" : null;
  const key = cameKey;
  garageKey = "me";
  menuChanged();
  dom.body.scrollTop = 0;
  const from = key && dom.dialog.querySelector('[data-key="' + CSS.escape(key) + '"]');
  if (document.body.classList.contains("pad-nav") && from) from.focus({ preventScroll: true });
  else focusPageStart();
  return true;
}

// Карта: четыре картинки, время года и суток
function renderMapPanel() {
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  const settings = { season: dom.seasonSelect.value, daytime: dom.daytimeSelect.value };
  const cards = selectCards(dom.mapSelect, (id) => mapPicture(versusMap(mode, { ...settings, map: id }), settings.daytime === "night"), (id) => TEXT.ui["map.notes"][id]);
  dom.panel.replaceChildren(el("div", "map-cards", ...cards),
    el("div", "field-row", field(TEXT.ui["map.season"], selectSegments(dom.seasonSelect, { summer: "sun", winter: "winter" })),
      field(TEXT.ui["map.daytime"], selectSegments(dom.daytimeSelect, { day: "sun", night: "moon" }))), crowdHint(mode));
}

function mapPicture(map, night) {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = Math.round(320 * map.height / map.width);
  canvas.className = "map-picture" + (night ? " night" : "");
  drawMapPreview(canvas, map);
  return canvas;
}

// Больше 12 танков на маленькой карте режима — тесно: подсказываем взять большую
function crowdHint(mode) {
  const crowd = mode.roster(dom.lineupSelect.value).length > 12 && dom.mapSelect.value === "auto";
  return el("p", "panel-hint", crowd ? TEXT.ui["bigBattle.map"] : "");
}

// Правила: кто против кого, до скольки, сколько минут, какие боты
function renderRulesPanel() {
  const mode = MODES[dom.modeSelect.value] || MODES.ffa;
  const fields = [];
  if (!lineupInRoom()) {
    if (/x/.test(dom.lineupSelect.value)) {
      // «Команд × танков в каждой» — двумя вопросами вместо длинного списка
      const values = [...dom.lineupSelect.options].map((option) => option.value.split("x").map(Number));
      const { teams, size } = parseSquads(dom.lineupSelect.value, 99);
      const pick = (nextTeams, nextSize) => {
        const biggest = Math.max(...values.filter(([count]) => count === nextTeams).map(([, tanks]) => tanks));
        dom.lineupSelect.value = nextTeams + "x" + Math.min(biggest, nextSize);
        dom.lineupSelect.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const counts = [...new Set(values.map(([count]) => count))].sort();
      const tanks = values.filter(([count]) => count === teams).map(([, count]) => count).sort((a, b) => a - b);
      fields.push(field(TEXT.ui["rules.teams"], segments("teams", counts.map((count) => [count, String(count)]), teams, (value) => pick(Number(value), size), { label: TEXT.ui["rules.teams"] })),
        field(TEXT.ui["rules.size"], slider("size", tanks.map((count) => [count, count + " " + plural(count, ...TEXT.ui["rules.tanks"])]), size, (value) => pick(teams, Number(value)), { label: TEXT.ui["rules.size"] })));
    } else fields.push(field(mode.lineup.label, selectSlider(dom.lineupSelect)));
  }
  fields.push(
    field(mode.goal.label, selectSegments(dom.goalSelect, {}, (text) => text.split(" ")[0])),
    field(TEXT.ui["rules.time"], selectSlider(dom.timeSelect)),
    field(TEXT.ui["rules.difficulty"], selectSegments(dom.difficultySelect), TEXT.ui["rules.difficulty.notes"][dom.difficultySelect.value])
  );
  dom.panel.replaceChildren(el("div", "rules-fields", ...fields), el("p", "panel-about", modeAbout(mode)), crowdHint(mode));
}

// Задания мира: полоски прогресса и награды
function renderQuestsPanel() {
  const world = WORLDS[viewWorld ?? worldOfMission(selectedMission)];
  dom.title.textContent = TEXT.ui["renderWorldQuests.1"](world.title);
  dom.panel.replaceChildren(el("p", "panel-about", TEXT.ui["quests.about"]), el("div", "quest-list", ...worldQuestProgress(world).map(({ quest, have, need, done }) => {
    const fill = el("i");
    fill.style.width = Math.round(have / need * 100) + "%";
    return el("div", "quest" + (done ? " done" : ""), el("span", "quest-mark", icon(done ? "check" : "medal")),
      el("strong", "", quest.title), el("b", "", have + " / " + need), el("p", "", quest.text),
      el("span", "stat-bar", fill), quest.perk ? el("small", "", TEXT.ui["renderWorldQuests.perk"](REWARD_TEXT[quest.perk])) : null);
  })));
}

// --- Гараж (js/garage.js): чей танк открыт и что делать с выбором ---
function tankOwner() {
  const list = overlayKind === "pause" ? pauseTanks() : [menuTank(), ...couch.players.map(couchTank)];
  return list.find((tank) => tank.key === garageKey) || list[0] || menuTank();
}

function menuTank() {
  const me = myRoomPlayer();
  const room = net.net.room;
  return {
    key: "me", name: cleanName(dom.playerName.value), color: me && room.teams ? me.team : 0,
    values: { hull: dom.hullSelect.value, weapon: dom.weaponSelect.value, module: dom.moduleSelect.value },
    apply(patch) {
      pickOwn(patch);
      loadoutListener();
      renderMenu();
    }
  };
}

// Свой выбор — в списки меню
function pickOwn(patch) {
  if (patch.hull) dom.hullSelect.value = patch.hull;
  if (patch.weapon) dom.weaponSelect.value = patch.weapon;
  if (patch.module) dom.moduleSelect.value = patch.module;
}

function couchTank(player) {
  return {
    key: "p" + player.number, name: player.name || TEXT.ui["renderPauseLoadout.name"](player.number), color: 0,
    values: { hull: player.hull, weapon: player.weapon, module: player.module },
    apply: (patch) => updateCouchPlayer(player, patch)
  };
}

function tankTitle() {
  const tank = tankOwner();
  return tank.key === "me" ? TITLES.tank : TEXT.ui["garage.of"](tank.name);
}

const renderTankPanel = () => renderGarage(dom.garage, tankOwner());

function renderTankButton() {
  const tank = menuTank();
  dom.loadoutSummary.textContent = tankSummary(tank.values);
  drawTankPreview(dom.tankPreview, { ...tank.values, color: tank.color });
}

// Подписи под кнопками заставки: какая миссия дальше, кто у экрана.
function updateHomeNotes() {
  const mission = currentMission();
  const world = WORLDS.find((candidate) => candidate.id === mission.world);
  dom.homeCampaignNote.textContent = (world ? world.title + " · " : "") + "«" + mission.title + "»";
  dom.homeFriendsNote.textContent = couch.players.length ? couchCount() : TEXT.ui["updateHomeNotes.2"];
  const { open, total } = galleryCount();
  dom.homeGalleryNote.textContent = TEXT.ui["updateHomeNotes.3"](open, total);
}

// Открыть страницу меню (кнопки заставки). Кампания и свободный бой — в одиночку (с игроками у экрана).
export function openMenuPage(page) {
  if (net.inRoom()) page = "friends";
  menuPage = PAGES.includes(page) ? page : "home";
  localLobby = false;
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
  const usable = (element) => element && !element.disabled && element.getClientRects().length > 0;
  const box = currentView() === "home" ? dom.menuHome : dom.body;
  const target = [
    currentView() === "home" ? dom.homeButtons.find((button) => button.dataset.page === cameFrom) : null,
    ...box.querySelectorAll(".selected"), ...box.querySelectorAll(".choice-card, .tile"),
    ...box.querySelectorAll(".segment.active, input, button, select"), dom.primaryButton
  ].find(usable);
  if (target) target.focus({ preventScroll: true });
}

// Геймпад в меню: LB / RB — соседняя вкладка по кругу (миры, части танка, «кампания / свободный бой» в лобби); фокус — на выбранное в ней
export function menuShoulder(step) {
  if (dom.overlay.hidden) return;
  const row = [...dom.body.querySelectorAll(".shoulder-tabs")].find((element) => element.getClientRects().length);
  if (!row) return;
  const tabs = [...row.children];
  const next = tabs[(tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true") + step + tabs.length) % tabs.length];
  next.click();
  const chosen = dom.body.querySelector(".selected") || dom.body.querySelector(".mission-card, .gallery-tile:not(.locked)");
  if (chosen && chosen.getClientRects().length) {
    chosen.focus({ preventScroll: true });
    chosen.scrollIntoView({ block: "nearest" });
  }
}

// Геймпад в меню: LT / RT — соседний раздел. На странице — следующая страница, во вложенном экране — соседний экран
// (карта → правила → танк), чтобы не возвращаться ради каждого назад.
const SECTIONS = ["campaign", "versus", "friends", "gallery", "settings"];

function sectionRow() {
  const tanks = (list) => list.map((tank) => ({ panel: "tank", key: tank.key }));
  if (overlayKind === "pause") return menuPanel ? [...tanks(pauseTanks()), { panel: "settings" }] : [];
  if (overlayKind !== "menu" && overlayKind !== "gallery") return [];
  if (!menuPanel) return ["home", "lobby"].includes(currentView()) ? [] : SECTIONS.map((page) => ({ page }));
  const own = tanks([menuTank(), ...couch.players.map(couchTank)]);
  if (menuPanel === "card") return [];
  const panels = (...list) => list.map((panel) => ({ panel }));
  if (menuPage === "campaign") return [...panels("quests"), ...own];
  if (menuPage === "versus") return [...panels("map", "rules", ...(couch.players.length ? ["couch"] : [])), ...own];
  if (net.isGuest()) return own;
  return [...(menuTab === "campaign" ? panels("mission") : panels("mode", "map", "rules")), ...own];
}

export function menuSection(step) {
  if (dom.overlay.hidden) return;
  const row = sectionRow();
  if (row.length < 2) return;
  const view = currentView();
  const now = row.findIndex((item) => (item.page || item.panel) === view && (item.panel !== "tank" || item.key === garageKey));
  const next = row[(now + step + row.length) % row.length];
  if (next.page === "gallery") showGallery();
  else if (next.page) openMenuPage(next.page);
  else {
    const came = cameKey; // «Назад» вернёт туда, откуда открыли первый экран
    garageKey = next.key || "me";
    openPanel(next.panel);
    cameKey = came;
  }
}

// Клавиатура на экране закрылась: фокус — обратно на поле, а если код комнаты набран — на «Войти»
export function focusMenuKey(key) {
  const find = (name) => dom.dialog.querySelector('[data-key="' + CSS.escape(name || "") + '"]');
  const enter = key === "code" && find("enter");
  const target = enter && !enter.disabled ? enter : find(key);
  if (target) target.focus({ preventScroll: true });
}

// Геймпад в меню: Start — главная кнопка окна, X и Y — кнопки с data-pad-key
export function menuStart() {
  if (dom.overlay.hidden) return;
  const home = currentView() === "home";
  const button = home ? dom.homeButtons.find((candidate) => candidate === document.activeElement) || dom.homeButtons[0] : dom.primaryButton;
  if (button.getClientRects().length && !button.disabled) button.click();
}

const padButtons = () => [...dom.dialog.querySelectorAll("[data-pad-key]")].filter((button) => button.getClientRects().length && !button.disabled);

export function menuKey(name) {
  const button = padButtons().find((candidate) => candidate.dataset.padKey === name);
  if (button) button.click();
}

// Подсказки под окном: что делает каждая кнопка геймпада на этом экране. Видны, только пока геймпад подключён (menu.css).
let hintsQueued = false;
function renderMenuHints() {
  if (hintsQueued) return;
  hintsQueued = true;
  requestAnimationFrame(() => {
    hintsQueued = false;
    const root = document.body.style;
    for (const name of ["LB", "RB", "LT", "RT"]) root.setProperty("--pad-" + name.toLowerCase(), JSON.stringify(padLabel(name)));
    document.body.dataset.pad = padLabel("A") === "A" ? "xbox" : "ps"; // цвета кнопок — как на самом геймпаде
    if (dom.overlay.hidden) return;
    const sections = sectionRow().length > 1;
    dom.overlay.classList.toggle("sections", sections);
    const names = TEXT.ui["hints"];
    const home = currentView() === "home";
    const hint = (keys, text) => el("span", "menu-hint", ...keys.map((name) => el("kbd", "pad-key pad-key-" + name.toLowerCase(), padLabel(name))), text);
    const primary = dom.primaryButton;
    dom.menuHints.replaceChildren(...[
      sections && hint(["LT", "RT"], menuPanel ? names.panels : names.sections),
      [...dom.body.querySelectorAll(".shoulder-tabs")].some((row) => row.getClientRects().length) && hint(["LB", "RB"], names.tabs),
      hint(["A"], names.choose),
      ...padButtons().map((button) => hint([button.dataset.padKey], button.dataset.padLabel)),
      !dom.back.hidden && !home && hint(["B"], names.back),
      !home && primary.getClientRects().length && !primary.disabled && hint(["START"], primary.textContent),
      home && hint(["BACK"], names.exit)
    ].filter(Boolean));
  });
}

export function menuPageName() {
  return overlayKind === "menu" && !dom.overlay.hidden ? menuPage : null;
}

// «Назад» (кнопка в шапке, Esc, B): вложенный экран → страница → заставка. false — назад некуда.
export function goBack() {
  if (dom.overlay.hidden) return false;
  if (closePanel()) return true;
  if (overlayKind === "mission-story") closeMissionStory();
  else if (overlayKind === "gallery") galleryBack();
  else if (overlayKind !== "menu" || menuPage === "home" || net.inRoom()) return false;
  else if (menuPage === "friends" && localLobby) {
    localLobby = false;
    menuChanged();
    focusPageStart();
  } else openMenuPage("home");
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
  renderMenuHints();
}

// Меню и кнопки окна перерисовать после изменения комнаты.
export function refreshMenu() {
  if (overlayKind === "menu" && !dom.overlay.hidden) setMenuTab(menuTab);
  else {
    menuChanged();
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
const RETRY = dom.retryButton.textContent; // «Ещё раз»; на паузе во время обучения — «Пропустить обучение»

function showOverlay(kind, title, copy, primary, secondary) {
  const opened = dom.overlay.hidden || overlayKind !== kind; // новое окно, а не обновление открытого
  overlayKind = kind;
  menuPanel = null;
  garageKey = "me";
  // За меню идёт живой бой ботов — фон прозрачнее и без размытия
  dom.overlay.classList.toggle("live", game.phase === "menu");
  showSections(kind === "menu" ? currentView() : kind);
  dom.title.textContent = title;
  dom.copy.textContent = copy;
  dom.copy.hidden = !copy;
  dom.primaryButton.disabled = false;
  dom.retryButton.disabled = false;
  primaryGated = false;
  primaryLocked = false;
  dom.retryButton.hidden = true;
  dom.retryButton.textContent = RETRY;
  dom.primaryButton.textContent = primary;
  dom.secondaryButton.hidden = !secondary;
  dom.secondaryButton.textContent = secondary || "";
  dom.overlay.hidden = false;
  dom.overlay.scrollTop = 0;
  dom.body.scrollTop = 0;
  if (opened) padFocusPrimary();
}

// Галерея артов (заставка → «Галерея»): плитки по мирам, js/gallery.js. Главная кнопка — назад на заставку.
export function showGallery() {
  showOverlay("gallery", TEXT.ui["showGallery.1"], "", TEXT.ui["applyMenuPage.3"], null);
  const { open, total } = galleryCount();
  dom.headNote.hidden = false;
  dom.headNote.textContent = open + " / " + total;
  renderGallery(dom.galleryPanel);
  cameFrom = "gallery";
  const first = dom.galleryPanel.querySelector(".gallery-tile:not(.locked)") || dom.galleryPanel.querySelector("button");
  if (document.body.classList.contains("pad-nav")) (first || dom.back).focus({ preventScroll: true });
}

// «Назад» из галереи: сначала закрыть открытый арт, потом — на заставку.
export function galleryBack() {
  if (!closeArt()) openMenuPage("home");
}

export function overlayState() {
  return dom.overlay.hidden ? null : overlayKind;
}

// Где миссия: «Лес · Миссия 3 из 6» — в карточке миссии, в окне истории и на паузе
function missionPlace(mission) {
  const world = WORLDS.find((candidate) => candidate.id === mission.world);
  if (!world) return "";
  const number = world.missions.findIndex((candidate) => candidate.id === mission.id) + 1;
  return world.title + " · " +
    (mission.boss ? TEXT.ui["showMissionStory.1"] : TEXT.ui["showMissionStory.2"](number, world.missions.length));
}

// Окно истории выбранной миссии («История» в карточке миссии). Закрытые миссии сюда не попадают.
let storyPanel = null; // откуда открыли: со страницы или из экрана «Миссия» в лобби
function showMissionStory() {
  const mission = currentMission();
  if (!isMissionUnlocked(mission.id)) return;
  storyPanel = menuPanel;
  showOverlay("mission-story", mission.title, missionPlace(mission), TEXT.ui["applyMenuPage.4"], "");
  applyPrimary(TEXT.ui["applyMenuPage.4"]);
  const story = (mission.story || []).map((text) => el("p", "", text));
  if (mission.dialog) {
    // Пересмотреть сцену-диалог перед миссией
    story.push(actionButton("story-link scene-link", "scene",
      () => playMissionDialog(mission.id, () => dom.primaryButton.focus({ preventScroll: true }), true), TEXT.ui["showMissionStory.6"]));
  }
  dom.missionStory.replaceChildren(...story);
  dom.primaryButton.focus({ preventScroll: true });
}

export function showMenu() {
  showOverlay("menu", TITLES[menuPage] || "", "", TEXT.ui["showMenu.2"], null);
  setMenuTab(menuTab);
}

// «Назад» из окна истории: вернуться к списку миссий, не теряя место на маленьком экране.
export function closeMissionStory() {
  showMenu();
  if (storyPanel) {
    menuPanel = storyPanel;
    renderMenu();
  }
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
  showOverlay("pause", "", "", TEXT.ui["showPause.8"], "");
  renderMenu();
  padFocusPrimary();
}

// Пауза: название, «Выйти» и «Пропустить обучение». Сетевой бой не останавливается — это меню поверх игры.
function applyPause() {
  const room = net.inRoom();
  const mission = game.mission && game.mission.def;
  const pause = TEXT.ui[room ? "showPause.1" : "showPause.6"];
  // В кампании заголовок — название уровня, под ним — мир и номер миссии, «Пауза» — строкой выше
  dom.kicker.hidden = !mission;
  dom.kicker.textContent = pause;
  dom.title.textContent = mission ? mission.title : pause;
  dom.copy.textContent = [mission ? missionPlace(mission) : "", room ? TEXT.ui["showPause.2"] : ""].filter(Boolean).join(". ");
  dom.copy.hidden = !dom.copy.textContent;
  dom.secondaryButton.hidden = false;
  dom.secondaryButton.textContent = !room ? TEXT.ui["showPause.9"] : net.isHost() ? TEXT.ui["showPause.4"] : TEXT.ui["showPause.5"];
  // Обучение на «Опушке» (js/tutorial.js): пропустить можно и отсюда — с геймпада до карточки не дотянуться
  dom.retryButton.hidden = room || !game.tutorial;
  dom.retryButton.textContent = game.tutorial ? TEXT.ui["showPause.skipTutorial"] : RETRY;
}

function renderPauseTiles() {
  const tanks = pauseTanks();
  dom.pauseTiles.replaceChildren(
    ...tanks.map((tank) => tile("tank-" + tank.key, tankCanvas(tank.values, { color: tank.color, width: 52, height: 44, className: "tile-tank" }),
      tanks.length > 1 ? tank.name : TEXT.ui["renderPauseLoadout.1"], tankSummary(tank.values), () => openGarage(tank.key))),
    tile("settings", "settings", TEXT.ui["tile.settings"], TITLES.settings, () => openPanel("settings"))
  );
}

// Окно открыто с геймпада — фокус сразу на главную кнопку, чтобы A сработало без лишнего нажатия
function padFocusPrimary() {
  if (document.body.classList.contains("pad-nav") && dom.primaryButton.getClientRects().length) dom.primaryButton.focus({ preventScroll: true });
}

// Пауза → «Снаряжение»: корпус, пушка и модуль своих танков посреди боя (кампания и свободный бой).
// Выбор запоминается и для следующих боёв. Хост и одиночная игра меняют танк сразу (match.js, applyLoadout),
// гость — через хоста (hello).
function pauseTanks() {
  const guest = net.inRoom() && !net.isHost();
  const def = game.mission && game.mission.def;
  const pilot = def && def.pilot; // миссия за другого героя (Гайка в «Памяти») — танк свой
  const loadout = (def && def.loadout) || {}; // общая пушка/модуль миссии («Крестовик», снежки) — не меняются
  const fixed = { weapon: Boolean(loadout.weapon), module: "module" in loadout };
  const color = (actor) => Math.max(0, PALETTE.indexOf(actor.palette));
  const loadoutOf = (actor) => ({ hull: actor.hullId, weapon: actor.weaponId, module: actor.moduleId || "dash" });
  const tanks = [];
  if (game.player && game.player.kind === "tank" && !pilot) {
    tanks.push({
      key: "me", name: game.player.name, color: color(game.player), values: loadoutOf(game.player), fixed, note: TEXT.ui["renderPauseLoadout.2"],
      apply(patch) {
        pickOwn(patch);
        readMenuSettings(); // запомнить выбор
        if (guest) loadoutListener();
        else applyLoadout(game.player, patch);
        renderMenu();
      }
    });
  }
  for (const player of couch.players) {
    const actor = game.locals.find((candidate) => candidate.local === player.number);
    if (!actor) continue;
    tanks.push({
      key: "p" + player.number, name: player.name || TEXT.ui["renderPauseLoadout.name"](player.number), color: color(actor),
      values: loadoutOf(actor), fixed, note: TEXT.ui["renderPauseLoadout.2"],
      apply(patch) {
        updateCouchPlayer(player, patch);
        if (guest) loadoutListener();
        else applyLoadout(actor, patch);
        renderMenu();
      }
    });
  }
  return tanks;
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
