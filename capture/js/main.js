// --- ТОЧКА ВХОДА: меню, пауза, игровой цикл ---
import { game, resetGameState } from "./state.js";
import { startMatch, updateMatch } from "./match.js";
import { isMissionUnlocked, startMission } from "./campaign.js";
import { draw, resizeCanvas, updateTankVisuals } from "./render.js";
import { bindInput, readControls, releaseAllInput } from "./input.js";
import { bindPwa } from "./pwa.js";
import { initAudio, isSoundEnabled, onSoundChange, playSound, setSoundEnabled } from "./sound.js";
import {
  dom, hideOverlay, initMenu, missionResultInfo, overlayState, readMenuSettings, renderScoreboard, selectMission, setStatus,
  showMenu, showPause, updateHud, closeMissionStory
} from "./ui.js";
import { updateEffects } from "./effects.js";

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

function togglePause() {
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

function backToMenu() {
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
    if (info.success && !info.nextId) backToMenu();
    else playMission(info.success ? info.nextId : game.mission.def.id);
  } else {
    newMatch();
  }
});
dom.retryButton.addEventListener("click", () => {
  playSound("click");
  if (game.mission) playMission(game.mission.def.id);
});
dom.secondaryButton.addEventListener("click", () => {
  playSound("click");
  if (overlayState() === "mission-story") closeMissionStory();
  else backToMenu();
});
dom.pauseButton.addEventListener("click", togglePause);
dom.touchPauseButton.addEventListener("click", togglePause);
dom.menuButton.addEventListener("click", () => {
  if (game.phase === "running") togglePause();
  else if (game.phase !== "menu") backToMenu();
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
  if (document.hidden && game.phase === "running") togglePause();
});

window.addEventListener("resize", resizeCanvas);
window.addEventListener("orientationchange", resizeCanvas);
if (window.ResizeObserver) {
  const observer = new ResizeObserver(() => resizeCanvas());
  observer.observe(canvasWrap);
  observer.observe(canvasWrap.parentElement);
}

let previousFrame = 0;
let hudTimer = 0;

function frame(timestamp) {
  if (!previousFrame) previousFrame = timestamp;
  const dt = Math.min((timestamp - previousFrame) / 1000, 0.05);
  previousFrame = timestamp;
  if (game.phase === "running") {
    updateMatch(dt, readControls());
  } else if (game.phase === "finished") {
    updateEffects(dt);
  }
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
