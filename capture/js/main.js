// --- ТОЧКА ВХОДА: меню, пауза, игровой цикл ---
import { game, resetGameState } from "./state.js";
import { claimBotForHuman, startMatch, updateMatch } from "./match.js";
import { isMissionUnlocked, spawnRemoteAlly, startMission } from "./campaign.js";
import { draw, resizeCanvas, updateTankVisuals } from "./render.js";
import { bindInput, readControls, releaseAllInput } from "./input.js";
import { bindPwa } from "./pwa.js";
import { initAudio, isSoundEnabled, onSoundChange, playSound, setSoundEnabled } from "./sound.js";
import {
  dom, hideOverlay, initMenu, missionResultInfo, overlayState, readMenuSettings, renderScoreboard, selectMission, setStatus,
  showMenu, showPause, updateHud, closeMissionStory, applyRoomSettings, joinRoomFromMenu, onLoadoutChange, refreshMenu, showToast
} from "./ui.js";
import { updateEffects } from "./effects.js";
import * as net from "./net.js";
import * as netplay from "./netplay.js";

const soundButton = document.getElementById("soundButton");
const touchSoundButton = document.getElementById("touchSoundButton");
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
    startMission(settings, settings.mission);
  } else {
    startMatch(settings);
  }
  beginPlay();
}

function playMission(missionId) {
  initAudio();
  releaseAllInput();
  selectMission(missionId);
  startMission(readMenuSettings(), missionId);
  beginPlay();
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

let sawPlaying = false; // гость уже был в этом бою (ушёл в меню сам — обратно не тащим)

function startNetGame() {
  initAudio();
  releaseAllInput();
  netplay.stopSession();
  sawPlaying = true;
  const room = net.net.room;
  const settings = readMenuSettings();
  if (net.isHost()) {
    const me = room.players.find((player) => player.id === net.net.you);
    settings.netHumans = netplay.netHumans();
    settings.netTeam = me ? me.team : 0;
    if (settings.tab === "campaign") startMission(settings, settings.mission);
    else startMatch(settings);
    netplay.hostBegin(settings.tab);
  } else {
    // Гость строит ту же карту (настройки пришли от хоста), танки придут снимками.
    settings.netHumans = [];
    if (settings.tab === "campaign") startMission(settings, settings.mission);
    else startMatch(settings);
    netplay.guestBegin(settings.tab);
  }
  beginPlay();
}

// Друг вошёл, когда бой уже идёт: в кампании — новый танк в отряде, в свободном бою — танк бота.
function seatLateJoiners() {
  if (!netplay.isNetHost() || game.phase !== "running") return;
  let index = 0;
  for (const human of netplay.netHumans()) {
    if (!human.hull) continue; // ждём его снаряжение
    if (game.actors.some((actor) => actor.remote === human.id)) continue;
    if (game.mission) spawnRemoteAlly(human, index++);
    else claimBotForHuman(human);
  }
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
  netplay.sendHello(settings.hull, settings.weapon);
}

const LEFT_TEXT = {
  kicked: "Хост убрал тебя из комнаты.",
  lost: "Комната закрылась.",
  offline: "Нет связи с сервером.",
  closed: "Комната закрылась."
};

net.on("room", (room) => {
  applyRoomSettings(room);
  if (room.phase === "lobby") sawPlaying = false;
  sendHelloIfNeeded(false);
  if (net.isHost()) {
    netplay.hostSyncPlayers(room);
    seatLateJoiners();
  } else if (room.phase === "playing" && !netplay.isNetGuest() && !sawPlaying && game.phase === "menu") {
    // Вошли в комнату посреди боя — сразу в бой.
    startNetGame();
  }
  // Хост ушёл, мы стали хостом — бой, который вёл его браузер, закончен (сервер пришлёт «end»).
  if (net.isHost() && netplay.isNetGuest()) netplay.stopSession();
  refreshMenu();
});
net.on("start", () => startNetGame());
net.on("end", (message) => {
  const wasPlaying = game.phase !== "menu";
  netplay.stopSession();
  sawPlaying = false;
  if (wasPlaying) backToMenu();
  if (message.reason === "host_left") showToast("Хост вышел — бой окончен.");
  refreshMenu();
});
net.on("left", (message) => {
  netplay.stopSession();
  sawPlaying = false;
  if (game.phase !== "menu") backToMenu();
  if (LEFT_TEXT[message.reason]) showToast(LEFT_TEXT[message.reason]);
  refreshMenu();
});
net.on("msg", (message) => {
  if (netplay.isNetHost() || net.isHost()) {
    netplay.hostReceive(message.from, message.d);
    if (message.d && message.d.hello) seatLateJoiners();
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
  resetGameState();
  releaseAllInput();
  renderScoreboard();
  resizeCanvas();
  setStatus("");
  showMenu();
  updateHud();
}

function updateSoundButtons(enabled) {
  soundButton.textContent = enabled ? "Звук: вкл" : "Звук: выкл";
  touchSoundButton.textContent = enabled ? "♪" : "×";
  touchSoundButton.setAttribute("aria-label", enabled ? "Выключить звук" : "Включить звук");
}

function toggleSound() {
  initAudio();
  setSoundEnabled(!isSoundEnabled());
}

dom.primaryButton.addEventListener("click", () => {
  initAudio();
  playSound("click");
  const kind = overlayState();
  if (kind === "pause") {
    togglePause();
  } else if (kind === "mission-result") {
    const info = missionResultInfo();
    const next = info.success ? info.nextId : game.mission.def.id;
    if (info.success && !info.nextId) leaveMatch();
    else if (net.isHost()) hostStart(next);
    else if (net.isGuest()) toggleReady();
    else playMission(next);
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
  if (net.isHost()) hostStart(game.mission.def.id);
  else if (!net.inRoom()) playMission(game.mission.def.id);
});
dom.secondaryButton.addEventListener("click", () => {
  playSound("click");
  const kind = overlayState();
  if (kind === "mission-story") closeMissionStory();
  else if (kind === "pause" && inNetMatch()) {
    if (net.isHost()) net.endGame();
    else net.leaveRoom();
  } else leaveMatch();
});
dom.pauseButton.addEventListener("click", togglePause);
dom.touchPauseButton.addEventListener("click", togglePause);
dom.menuButton.addEventListener("click", () => {
  if (game.phase === "running") togglePause();
  else if (game.phase !== "menu") leaveMatch();
});
soundButton.addEventListener("click", toggleSound);
touchSoundButton.addEventListener("click", toggleSound);
onSoundChange(updateSoundButtons);
updateSoundButtons(isSoundEnabled());

bindInput({
  onPause: () => {
    if (game.phase === "running" || game.phase === "paused") togglePause();
    else if (overlayState() === "mission-story") closeMissionStory();
  },
  onToggleSound: toggleSound,
  onFirstGesture: initAudio
});
bindPwa();

// Свернули вкладку или приложение — ставим паузу.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && game.phase === "running" && !inNetMatch()) togglePause();
});

window.addEventListener("resize", resizeCanvas);
window.addEventListener("orientationchange", resizeCanvas);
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
  }
  return controls;
}

let previousFrame = 0;
let hudTimer = 0;

function frame(timestamp) {
  if (!previousFrame) previousFrame = timestamp;
  const dt = Math.min((timestamp - previousFrame) / 1000, 0.05);
  previousFrame = timestamp;
  if (netplay.isNetGuest()) {
    netplay.updateGuest(dt, matchControls());
  } else if (game.phase === "running") {
    updateMatch(dt, matchControls());
  } else if (game.phase === "finished") {
    updateEffects(dt);
  }
  if (netplay.isNetHost()) netplay.hostTick(dt);
  updateTankVisuals(dt);
  hudTimer += dt;
  if (hudTimer > 0.15) {
    hudTimer = 0;
    updateHud();
  }
  document.body.classList.toggle("in-match", game.phase === "running" || game.phase === "paused");
  draw();
  requestAnimationFrame(frame);
}

initMenu();
resizeCanvas();
renderScoreboard();
showMenu();
updateHud();
requestAnimationFrame(frame);

// Ссылка-приглашение ?room=КОД или возврат в комнату после перезагрузки страницы.
{
  const params = new URLSearchParams(location.search);
  const code = params.get("room");
  const saved = net.savedSession();
  if (code) {
    params.delete("room");
    const query = params.toString();
    history.replaceState(null, "", location.pathname + (query ? "?" + query : "") + location.hash);
    joinRoomFromMenu(code, saved && saved.room === code.toUpperCase() ? saved.token : undefined);
  } else if (saved && saved.room) {
    joinRoomFromMenu(saved.room, saved.token);
  }
}
