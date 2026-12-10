// --- ИНТЕРФЕЙС: меню, пауза, итоги, счёт, всплывающие сообщения ---
import { DEFAULT_STATUS, HULLS, HULL_IDS } from "./config.js";
import { game } from "./state.js";
import { MODES, MODE_IDS } from "./modes.js";
import { WEAPONS, WEAPON_IDS } from "./weapons.js";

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
    weapon: dom.weaponSelect.value
  };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    // Без хранилища просто не запомним выбор.
  }
  return settings;
}

// --- Окна ---
function showOverlay(kind, title, copy, primary, secondary) {
  overlayKind = kind;
  dom.title.textContent = title;
  dom.copy.textContent = copy;
  dom.menuForm.hidden = kind !== "menu";
  dom.resultTable.hidden = kind !== "result";
  dom.primaryButton.textContent = primary;
  dom.secondaryButton.hidden = !secondary;
  dom.secondaryButton.textContent = secondary || "";
  dom.overlay.hidden = false;
  dom.overlay.scrollTop = 0;
}

export function overlayState() {
  return dom.overlay.hidden ? null : overlayKind;
}

export function showMenu() {
  showOverlay("menu", "Новый бой", "Выбери режим, корпус и пушку. Остальные места займут боты.", "В бой", null);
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
  chipValues = [];
  timerValue = null;
  if (!game.modeDef) return;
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

export function updateHud() {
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
