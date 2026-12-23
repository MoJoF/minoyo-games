// --- ТОЧКА ВХОДА: меню, пауза, игровой цикл ---
import { updateMusic } from "./music.js";
import { game, resetGameState } from "./state.js";
import { startMatch, updateMatch } from "./match.js";
import { armCheckpoint, clearCheckpoint, isMissionUnlocked, startMission } from "./campaign.js";
import { draw, resizeCanvas, updateCamera, updateTankVisuals } from "./render.js";
import { claimPad, couchHumans, onCouchChange } from "./couch.js";
import { bindInput, readControls, releaseAllInput } from "./input.js";
import { bindPwa } from "./pwa.js";
import { onFullscreenChange, toggleFullscreen, updateUiScale } from "./screen.js";
import { initAudio, isMusicEnabled, isSoundEnabled, onMusicChange, onSoundChange, playSound, setMusicEnabled, setSoundEnabled, updateFactoryHum, updateFallSound, updateSiren } from "./sound.js";
import {
  dom, hideOverlay, initMenu, missionResultInfo, overlayState, readMenuSettings, renderScoreboard, selectMission, setStatus,
  showMenu, showPause, updateHud, renderPadHints, applyRoomSettings, joinRoomFromMenu, onLoadoutChange, refreshMenu, showToast,
  showFinale, showMissionResult, openMenuPage, goBack, closePanel, menuPageName, cutscenePlaying, playMissionDialog, menuShoulder, menuSection, menuStart, menuKey, focusMenuKey, couchPanelOpen
} from "./ui.js";
import { startDemo, updateDemo } from "./demo.js";
import { artOpen, artStep, closeArt } from "./gallery.js";
import { updateEffects } from "./effects.js";
import * as net from "./net.js";
import * as netplay from "./netplay.js";
import { isRangeActive, rangeAction, startRange, stopRange } from "./range.js";
import { bindGamepad, isMenuPad } from "./gamepad.js";
import { closeKeyboard, eraseLetter, keyboardOpen, openKeyboard, switchLayout, typeSpace } from "./pad-keyboard.js";
import { TEXT } from "./texts.js";
import { resetTutorial, skipTutorial } from "./tutorial.js";
import { perfFrameEnd, perfFrameStart, perfMark } from "./perf.js";
import { nextFrame } from "./vsync.js";
import { countFrame } from "./fps.js";

const soundButton = document.getElementById("soundButton");
const touchSoundButton = document.getElementById("touchSoundButton");
const musicButton = document.getElementById("musicButton");
const touchMusicButton = document.getElementById("touchMusicButton");
const canvasWrap = document.querySelector(".canvas-wrap");

function beginPlay() {
  resizeCanvas();
  hideOverlay();
  updateHud();
}

function newMatch() {
  initAudio();
  releaseAllInput();
  const settings = readMenuSettings();
  if (settings.tab === "campaign") {
    if (!isMissionUnlocked(settings.mission)) return;
    withMissionDialog(settings.mission, () => startMission(readMenuSettings(), settings.mission));
    return;
  }
  startMatch(settings);
  beginPlay();
}

function playMission(missionId) {
  initAudio();
  releaseAllInput();
  selectMission(missionId);
  withMissionDialog(missionId, () => startMission(readMenuSettings(), missionId));
}

// Перед миссией — сцена-диалог (один раз; js/dialogs.js). В сетевой комнате бой начинается у всех сразу — без сцены.
function withMissionDialog(missionId, start) {
  const go = () => {
    releaseAllInput();
    start();
    beginPlay();
  };
  if (net.inRoom()) go();
  else playMissionDialog(missionId, go);
}

// --- Сетевая комната ---
// Хост просит сервер начать бой; сам бой у всех начинается по сигналу «start».
function hostStart(missionId) {
  if (missionId) {
    if (!isMissionUnlocked(missionId)) return;
    selectMission(missionId);
    refreshMenu(); // хост разошлёт новую миссию гостям до старта
  }
  const settings = readMenuSettings();
  if (settings.tab === "campaign" && !isMissionUnlocked(settings.mission)) return;
  if (!everyoneReady()) return;
  net.startGame();
}

// Гость: «Я готов» / «Не готов» — в лобби и на экране итогов между миссиями.
function toggleReady() {
  const me = net.roomPlayers().find((player) => player.id === net.net.you);
  net.setReady(!(me && me.ready));
}

// Хост: все гости на связи готовы (сервер всё равно проверит).
function everyoneReady() {
  return net.roomPlayers().every((player) => player.id === net.net.room.host || player.away || player.ready);
}

// Возврат после перезагрузки страницы: место в идущем бою за нами сохранено — сразу обратно в бой.
// Новый игрок (вошёл по коду или ссылке) всегда ждёт в лобби следующего боя.
let resumeGame = false;

function startNetGame() {
  initAudio();
  releaseAllInput();
  netplay.stopSession();
  resumeGame = false;
  const room = net.net.room;
  const settings = readMenuSettings();
  if (net.isHost()) {
    const me = room.players.find((player) => player.id === net.net.you);
    settings.netHumans = netplay.netHumans(settings.tab === "campaign");
    settings.netTeam = me ? me.team : 0;
    // Свои у экрана хоста в комнате — в его команде
    settings.locals = couchHumans().map((human) => ({ ...human, team: settings.netTeam }));
    if (settings.tab === "campaign") startMission(settings, settings.mission);
    else startMatch(settings);
    netplay.hostBegin(settings.tab);
  } else {
    // Гость строит ту же карту (настройки пришли от хоста), танки придут снимками.
    settings.netHumans = [];
    settings.locals = []; // своих у экрана гость приводит через hello
    if (settings.tab === "campaign") startMission(settings, settings.mission);
    else startMatch(settings);
    netplay.guestBegin(settings.tab);
  }
  beginPlay();
}

let helloKey = "";
function sendHelloIfNeeded(force) {
  if (!net.isGuest()) {
    helloKey = "";
    return;
  }
  const room = net.net.room;
  const key = room.room + ":" + room.host + ":" + net.net.you;
  if (!force && key === helloKey) return;
  helloKey = key;
  const settings = readMenuSettings();
  netplay.sendHello(settings.hull, settings.weapon, settings.module);
}

const LEFT_TEXT = {
  kicked: TEXT.main["LEFT_TEXT.kicked"],
  lost: TEXT.main["LEFT_TEXT.lost"],
  offline: TEXT.main["LEFT_TEXT.offline"],
  closed: TEXT.main["LEFT_TEXT.closed"]
};

net.on("room", (room) => {
  applyRoomSettings(room);
  sendHelloIfNeeded(false);
  if (net.isHost()) {
    netplay.hostSyncPlayers(room);
    // Хост перезагрузил страницу посреди боя — бой, который вёл его браузер, уже не идёт: все в лобби.
    if (room.phase === "playing" && !netplay.isNetHost() && game.phase === "menu") net.endGame();
  } else if (resumeGame && room.phase === "playing" && !netplay.isNetGuest() && game.phase === "menu") {
    startNetGame();
  }
  resumeGame = false;
  // Хост ушёл, мы стали хостом — бой, который вёл его браузер, закончен (сервер пришлёт «end»).
  if (net.isHost() && netplay.isNetGuest()) netplay.stopSession();
  refreshMenu();
});
net.on("start", () => startNetGame());
netplay.onGuestOut(() => {
  backToMenu();
  showToast(TEXT.main["fn.1"]);
});
net.on("end", (message) => {
  const wasPlaying = game.phase !== "menu";
  netplay.stopSession();
  if (wasPlaying) backToMenu();
  if (message.reason === "host_left") showToast(TEXT.main["fn.2"]);
  refreshMenu();
});
net.on("left", (message) => {
  netplay.stopSession();
  resumeGame = false;
  if (game.phase !== "menu") backToMenu();
  if (LEFT_TEXT[message.reason]) showToast(LEFT_TEXT[message.reason]);
  refreshMenu();
});
net.on("msg", (message) => {
  if (netplay.isNetHost() || net.isHost()) {
    netplay.hostReceive(message.from, message.d);
  } else {
    netplay.guestReceive(message.d);
  }
});
net.on("binary", (message) => netplay.guestReceiveBinary(message.data));
net.on("status", () => refreshMenu());
net.on("error", () => refreshMenu());
onLoadoutChange(() => sendHelloIfNeeded(true));

function inNetMatch() {
  return net.inRoom() && netplay.session.role !== null;
}

function togglePause() {
  if (inNetMatch()) {
    // Сетевой бой не встаёт на паузу: меню открывается поверх игры.
    if (game.phase !== "running") return;
    if (overlayState() === "pause") hideOverlay();
    else {
      releaseAllInput();
      showPause();
    }
    updateHud();
    return;
  }
  if (game.phase === "running") {
    game.phase = "paused";
    releaseAllInput();
    showPause();
  } else if (game.phase === "paused") {
    game.phase = "running";
    hideOverlay();
  }
  updateHud();
}

// Выйти из боя в меню. Хост в комнате заканчивает бой для всех.
function leaveMatch() {
  if (net.isHost() && net.net.room && net.net.room.phase === "playing") net.endGame();
  backToMenu();
}

function backToMenu() {
  netplay.stopSession();
  clearCheckpoint(); // миссия из меню — с первой сцены
  resetTutorial(); // и «Опушка» — с обучением
  if (isRangeActive()) {
    stopRange();
    // Убрать ?debug=weapons, чтобы перезагрузка открыла обычное меню
    const params = new URLSearchParams(location.search);
    params.delete("debug");
    const query = params.toString();
    history.replaceState(null, "", location.pathname + (query ? "?" + query : "") + location.hash);
  }
  resetGameState();
  releaseAllInput();
  renderScoreboard();
  resizeCanvas();
  setStatus("");
  showMenu();
  updateHud();
}

function updateSoundButtons(enabled) {
  soundButton.textContent = enabled ? TEXT.main["updateSoundButtons.1"] : TEXT.main["updateSoundButtons.2"];
  touchSoundButton.textContent = enabled ? "♪" : "×";
  touchSoundButton.setAttribute("aria-label", enabled ? TEXT.main["updateSoundButtons.3"] : TEXT.main["updateSoundButtons.4"]);
}

function toggleSound() {
  initAudio();
  setSoundEnabled(!isSoundEnabled());
}

function updateMusicButtons(enabled) {
  musicButton.textContent = enabled ? TEXT.main["updateMusicButtons.1"] : TEXT.main["updateMusicButtons.2"];
  touchMusicButton.textContent = enabled ? "♫" : "×";
  touchMusicButton.setAttribute("aria-label", enabled ? TEXT.main["updateMusicButtons.3"] : TEXT.main["updateMusicButtons.4"]);
}

function toggleMusic() {
  initAudio();
  setMusicEnabled(!isMusicEnabled());
}

dom.primaryButton.addEventListener("click", () => {
  initAudio();
  playSound("click");
  const kind = overlayState();
  if (closePanel()) return; // «Готово» на вложенном экране (карта, правила, танк…)
  if (kind === "pause") {
    togglePause();
  } else if (kind === "menu" && menuPageName() === "settings") {
    openMenuPage("home");
  } else if (kind === "mission-result") {
    const info = missionResultInfo();
    const next = info.success ? info.nextId : game.mission.def.id;
    // Миссия из сцен: «Ещё раз» — с той сцены, где проиграли
    if (!info.success && info.scene != null && !net.isGuest()) armCheckpoint();
    if (info.success && !info.nextId && info.finale) showFinale();
    else if (info.success && !info.nextId) leaveMatch();
    else if (net.isHost()) hostStart(next);
    else if (net.isGuest()) toggleReady();
    else playMission(next);
  } else if (kind === "finale") {
    if (net.isGuest()) showMissionResult(missionResultInfo());
    else leaveMatch();
  } else if (kind === "result") {
    if (net.isHost()) hostStart();
    else if (net.isGuest()) toggleReady();
    else newMatch();
  } else if (net.isHost()) {
    hostStart();
  } else if (net.isGuest()) {
    toggleReady();
  } else {
    newMatch();
  }
});
dom.retryButton.addEventListener("click", () => {
  playSound("click");
  if (!game.mission) return;
  // На паузе эта кнопка — «Пропустить обучение»
  if (overlayState() === "pause") {
    skipTutorial();
    togglePause();
    return;
  }
  if (net.isHost()) hostStart(game.mission.def.id);
  else if (!net.inRoom()) playMission(game.mission.def.id);
});
dom.secondaryButton.addEventListener("click", () => {
  playSound("click");
  const kind = overlayState();
  if (kind === "pause" && inNetMatch()) {
    if (net.isHost()) net.endGame();
    else net.leaveRoom();
  } else leaveMatch();
});
dom.pauseButton.addEventListener("click", togglePause);
dom.touchPauseButton.addEventListener("click", togglePause);
soundButton.addEventListener("click", toggleSound);
touchSoundButton.addEventListener("click", toggleSound);
onSoundChange(updateSoundButtons);
updateSoundButtons(isSoundEnabled());
musicButton.addEventListener("click", toggleMusic);
touchMusicButton.addEventListener("click", toggleMusic);
onMusicChange(updateMusicButtons);
updateMusicButtons(isMusicEnabled());

bindInput({
  onPause: () => {
    if (goBack()) return; // открыт вложенный экран, окно истории, страница меню
    if (game.phase === "running" || game.phase === "paused") togglePause();
  },
  onToggleSound: toggleSound,
  onToggleMusic: toggleMusic,
  onFullscreen: toggleFullscreen,
  onFirstGesture: initAudio
});
bindPwa();

// Игру открыли в консоли на главной странице Minoyo (iframe): игрок только что нажимал там, браузер уже
// разрешил звук — включаем его сразу, чтобы музыка меню играла без лишнего клика по полю.
if (window.self !== window.top) initAudio();

// Вышли из полноэкранного режима клавишей Esc браузера посреди боя — ставим паузу (Esc и так значит «пауза»).
onFullscreenChange((fullscreen, byRequest) => {
  resizeCanvas();
  if (!fullscreen && !byRequest && game.phase === "running" && !inNetMatch()) togglePause();
});

let padAnnounced = false;
bindGamepad({
  // Меню открыто (в том числе пауза и итоги) — стик водит фокус по кнопкам.
  inMenu: () => Boolean(overlayState()) && !cutscenePlaying(),
  onPause: () => {
    if (cutscenePlaying()) return; // идёт диалог: A — дальше, B — пропустить; окно миссии под ним не трогаем
    if (game.phase === "running" || game.phase === "paused") togglePause();
  },
  // B в меню: на шаг назад (вложенный экран → страница → заставка), из паузы — обратно в бой.
  onBack: () => {
    if (closeKeyboard()) return;
    if (!goBack() && overlayState() === "pause") togglePause();
  },
  onToggleSound: toggleSound,
  onFirstGesture: initAudio,
  onConnect: () => {
    if (padAnnounced) return;
    padAnnounced = true;
    showToast(TEXT.main["onConnect.onConnect"]);
  },
  onAction: (action) => {
    if (isRangeActive()) rangeAction(action);
  },
  onPadKind: () => renderPadHints(),
  // Меню ждёт геймпад нового игрока у экрана — A на свободном геймпаде отдаёт его.
  onPadA: (index) => {
    // Открыт арт галереи: A закрывает его, как Enter
    if (artOpen()) return closeArt();
    return overlayState() === "menu" && couchPanelOpen() && claimPad(index, isMenuPad(index));
  },
  // Просмотр арта: влево/вправо — соседний арт; вверх/вниз ничего не делают (фокус под картинкой не бегает)
  onMenuStep: (dx) => {
    if (!artOpen()) return false;
    if (dx) artStep(dx);
    return true;
  },
  onShoulder: (step) => {
    if (keyboardOpen()) switchLayout(step);
    else if (artOpen()) artStep(step);
    else menuShoulder(step);
  },
  onSection: (step) => {
    if (!keyboardOpen() && !artOpen()) menuSection(step);
  },
  // Start в меню — главная кнопка окна: «В бой», «Готово», «Продолжить»…
  onMenuStart: () => {
    if (closeKeyboard()) return;
    if (!artOpen()) menuStart();
  },
  onMenuKey: (name) => {
    if (keyboardOpen()) (name === "X" ? eraseLetter : typeSpace)();
    else if (!artOpen()) menuKey(name);
  },
  onEditText: (input) => openKeyboard(input, focusMenuKey),
  canFocus: () => !artOpen(),
  // Держали Back: игра открыта сама по себе — уходим на главную; внутри консоли картридж вынимает она сама (/index.html)
  onExit: () => {
    if (window.parent === window) document.querySelector(".back-link").click();
  }
});

// Игроки у экрана изменились: меню перерисовать, хосту комнаты — новое снаряжение.
netplay.onGuestLoadout(() => refreshMenu());
onCouchChange(() => {
  refreshMenu();
  sendHelloIfNeeded(true);
});

// Свернули вкладку или приложение — ставим паузу.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && game.phase === "running" && !inNetMatch()) togglePause();
});

function onScreenResize() {
  updateUiScale();
  resizeCanvas();
}
window.addEventListener("resize", onScreenResize);
window.addEventListener("orientationchange", onScreenResize);
if (window.ResizeObserver) {
  const observer = new ResizeObserver(() => resizeCanvas());
  observer.observe(canvasWrap);
  observer.observe(canvasWrap.parentElement);
}

// Пока поверх сетевого боя открыто меню, танк стоит и не стреляет.
function matchControls() {
  const controls = readControls();
  if (overlayState() && inNetMatch()) {
    controls.moveX = 0;
    controls.moveY = 0;
    controls.fire = false;
    controls.reload = false;
    controls.module = false;
  }
  return controls;
}

let previousFrame = 0;
let hudTimer = 0;

function frame(timestamp) {
  perfFrameStart(timestamp); // счётчик кадров ?debug=perf (js/perf.js); без него — ничего не делает
  countFrame(timestamp); // «Показывать FPS» (js/fps.js)
  if (!previousFrame) previousFrame = timestamp;
  // Не меньше нуля: при смене «Верт. синхронизации» метка нового кадра бывает чуть раньше прошлой
  const dt = Math.max(0, Math.min((timestamp - previousFrame) / 1000, 0.05));
  previousFrame = timestamp;
  const started = performance.now();
  // Главное меню — за ним бой ботов (в комнате друга, пока ждём боя, тоже)
  if (game.phase === "menu" && !game.demo && !isRangeActive()) startDemo();
  if (netplay.isNetGuest()) {
    netplay.updateGuest(dt, matchControls());
  } else if (game.phase === "running") {
    updateMatch(dt, matchControls());
  } else if (game.phase === "finished") {
    updateEffects(dt);
  } else if (game.demo) {
    updateDemo(dt);
  }
  perfMark("update");
  if (netplay.isNetHost()) netplay.hostTick(dt);
  netplay.withOwnSmoothing(() => updateTankVisuals(dt));
  updateCamera(dt);
  hudTimer += dt;
  if (hudTimer > 0.15) {
    hudTimer = 0;
    updateHud();
  }
  document.body.classList.toggle("in-match", game.phase === "running" || game.phase === "paused");
  document.body.classList.toggle("in-menu", overlayState() !== null); // под окном меню кнопки поля не нужны (css/menu.css)
  updateMusic();
  updateSiren();
  updateFactoryHum();
  updateFallSound();
  perfMark("misc");
  netplay.withOwnSmoothing(draw);
  perfMark("labels");
  perfFrameEnd();
  nextFrame(frame, game.phase === "running", performance.now() - started); // js/vsync.js
}

initMenu();
resizeCanvas();
renderScoreboard();
showMenu();
updateHud();
requestAnimationFrame(frame);

// Полигон пушек: ?debug=weapons — сразу на карту с мишенями, сеть не трогаем.
// Ссылка-приглашение ?room=КОД или возврат в комнату после перезагрузки страницы.
if (new URLSearchParams(location.search).get("debug") === "weapons") {
  startRange(readMenuSettings());
  beginPlay();
} else {
  const params = new URLSearchParams(location.search);
  const code = params.get("room");
  const saved = net.savedSession();
  if (code) {
    params.delete("room");
    const query = params.toString();
    history.replaceState(null, "", location.pathname + (query ? "?" + query : "") + location.hash);
    const mine = saved && saved.room === code.toUpperCase();
    resumeGame = Boolean(mine);
    joinRoomFromMenu(code, mine ? saved.token : undefined);
  } else if (saved && saved.room) {
    resumeGame = true;
    joinRoomFromMenu(saved.room, saved.token);
  }
}
