// --- ОБУЧЕНИЕ В ПЕРВОМ БОЮ («Опушка»): движение → огонь → укрытие → модуль ---
// Карточка внизу поля говорит, что сделать, и сама переходит дальше, когда игрок это сделал. Идёт прямо в миссии:
// бой не останавливается. Показывается один раз — пока «Опушка» не пройдена; снова включается в настройках.
// Тексты — TEXT.tutorial (js/texts.js): в квадратных скобках — кнопки, [RT] — кнопка геймпада.
import { loadProgress } from "./campaign.js";
import { viewers } from "./couch.js";
import { padLabel } from "./gamepad.js";
import { controlsDevice } from "./input.js";
import { PRACTICE_CRATES } from "./missions.js";
import { MODULES } from "./modules.js";
import { game } from "./state.js";
import { playSound } from "./sound.js";
import { TEXT } from "./texts.js";
import { hasLineOfFire } from "./world.js";

const MISSION = "forest-1";
const KEY = "capture.tutorial";
const COLOR = "#7dffb0";
const DONE_TIME = 1.1; // сколько секунд висит «✓» перед следующим шагом
const MOVE_ENOUGH = 200;
const COVER_NEAR = 70;
const FOE_NEAR = 900;

const STEPS = [
  { id: "move", limit: 60, done: (state) => state.moved >= MOVE_ENOUGH },
  { id: "fire", limit: 45, zones: practiceZones, done: (state) => state.shots > 0 && (crateHit() || state.shots >= 8) },
  { id: "cover", limit: 45, zones: coverZones, done: (state) => state.covered >= 1 || noFoes(state) },
  { id: "module", limit: 40, done: (state) => state.moduleUsed }
];

// --- Настройка ---
let saved;
function setting() {
  if (saved === undefined) {
    try {
      saved = localStorage.getItem(KEY);
    } catch (error) {
      saved = null;
    }
  }
  return saved;
}
export function tutorialOn() {
  return setting() ? setting() === "on" : !loadProgress()[MISSION];
}
export function setTutorial(on) {
  saved = on ? "on" : "off";
  try {
    localStorage.setItem(KEY, saved);
  } catch (error) {
    // Без хранилища — только до перезагрузки
  }
  return on;
}

// --- Ход обучения (зовёт campaign.js) ---
export function startTutorial(missionId, settings) {
  game.tutorial = null;
  if (missionId !== MISSION || (settings.netHumans || []).length || !tutorialOn()) return;
  game.tutorial = { step: 0, time: 0, doneFor: null, moved: 0, shots: 0, covered: 0, moduleUsed: false, x: null, y: null, recoil: 0, cooldown: 0 };
}

export function skipTutorial() {
  if (!game.tutorial) return;
  setTutorial(false);
  release();
  game.tutorial = null;
}

const center = (rect) => ({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });
const crate = (spec) => game.obstacles.find((obstacle) => obstacle.destructible && obstacle.x === spec.x && obstacle.y === spec.y);
function crateHit() {
  return PRACTICE_CRATES.some((spec) => {
    const obstacle = crate(spec);
    return !obstacle || obstacle.health < game.tutorial.crateHealth;
  });
}
function practiceZones() {
  return PRACTICE_CRATES.filter(crate).map((spec) => ({ ...center(spec), r: 46, above: true, color: COLOR, label: TEXT.tutorial["fire.zone"] }));
}

function foes() {
  return game.actors.filter((actor) => actor.alive && actor.team === 1 && actor.kind === "tank");
}
const distanceTo = (actor, x, y) => Math.hypot(actor.x - x, actor.y - y);
const edgeDistance = (actor, rect) => Math.hypot(
  actor.x - Math.max(rect.x, Math.min(rect.x + rect.w, actor.x)), actor.y - Math.max(rect.y, Math.min(rect.y + rect.h, actor.y)));
// Первая группа врагов сбита — прятаться уже не от кого
const CALM_EDGE = 1500;
const noFoes = () => !foes().some((actor) => actor.x < CALM_EDGE);

// Ближайшие к игроку ящики перед врагами
function coverZones() {
  const me = game.player;
  return game.obstacles.filter((obstacle) => obstacle.destructible && !obstacle.breakable && obstacle.x > 500 && obstacle.x < 1300)
    .sort((a, b) => edgeDistance(me, a) - edgeDistance(me, b)).slice(0, 2)
    .map((obstacle) => ({ ...center(obstacle), r: 60, above: true, color: COLOR, label: TEXT.tutorial["cover.zone"] }));
}

// За укрытием: рядом что-то твёрдое, и ближайший враг не достаёт прямым выстрелом
function inCover(me) {
  const near = foes().filter((actor) => distanceTo(actor, me.x, me.y) < FOE_NEAR);
  if (!near.length) return false;
  near.sort((a, b) => distanceTo(a, me.x, me.y) - distanceTo(b, me.x, me.y));
  return !hasLineOfFire(near[0], me) && game.obstacles.some((obstacle) => !obstacle.low && edgeDistance(me, obstacle) < COVER_NEAR);
}

// Пока учимся ездить и стрелять, первая группа врагов стоит и не замечает игрока (actor.idling, js/match.js):
// просыпается на шаге «Укрытие» — или раньше, если в неё попали либо подъехали вплотную.
// До конца обучения урон по игроку вдвое меньше.
const CALM_NEAR = 330;
const HURT_SCALE = 0.5;
function keepCalm(state, me) {
  const group = foes().filter((actor) => actor.x < CALM_EDGE);
  if (state.step >= 2 || group.some((actor) => actor.health < actor.maxHealth || distanceTo(actor, me.x, me.y) < CALM_NEAR)) state.awake = true;
  for (const actor of group) actor.idling = !state.awake;
}
function release() {
  for (const actor of game.actors) if (actor.idling) actor.idling = false;
  for (const actor of viewers()) actor.damageScale = undefined;
}

// Возвращает реплику, когда обучение закончилось.
export function updateTutorial(dt) {
  const state = game.tutorial;
  const me = game.player;
  if (!state || !me) return null;
  if (state.crateHealth === undefined) state.crateHealth = Math.min(...PRACTICE_CRATES.map((spec) => (crate(spec) || { health: 0 }).health));
  state.time += dt;
  keepCalm(state, me);
  for (const actor of viewers()) actor.damageScale = HURT_SCALE;
  if (me.alive && state.x !== null) state.moved += Math.min(20, Math.hypot(me.x - state.x, me.y - state.y));
  if (me.recoil > state.recoil + 0.1) state.shots += 1;
  if (me.moduleCooldown > state.cooldown + 0.5) state.moduleUsed = true;
  state.x = me.x;
  state.y = me.y;
  state.recoil = me.recoil || 0;
  state.cooldown = me.moduleCooldown || 0;
  const step = STEPS[state.step];
  if (step.id === "cover") state.covered = me.alive && inCover(me) ? state.covered + dt : 0;
  if (state.doneFor === null && (step.done(state) || state.time > step.limit)) {
    state.doneFor = 0;
    if (state.time <= step.limit) playSound("pickup");
  }
  if (state.doneFor !== null) {
    state.doneFor += dt;
    if (state.doneFor >= DONE_TIME) {
      state.step += 1;
      state.time = 0;
      state.doneFor = null;
      // Без модуля учить нечему
      if (STEPS[state.step] && STEPS[state.step].id === "module" && !MODULES[me.moduleId]) state.step += 1;
      if (state.step >= STEPS.length) {
        skipTutorial();
        return TEXT.tutorial.finish;
      }
    }
  } else if (step.zones) game.zones.push(...step.zones());
  return null;
}

// --- Карточка ---
const card = document.getElementById("tutorialCard");
const parts = { count: document.getElementById("tutorialCount"), title: document.getElementById("tutorialTitle"), text: document.getElementById("tutorialText") };
const skipButton = document.getElementById("tutorialSkip");
skipButton.textContent = TEXT.tutorial.skip;
skipButton.addEventListener("pointerdown", (event) => event.stopPropagation());
skipButton.addEventListener("click", () => {
  skipTutorial();
  renderTutorial();
  skipButton.blur();
});
let shown = "";

export function moduleKeys(device = controlsDevice()) {
  return TEXT.tutorial["module.keys." + device];
}

export function renderTutorial() {
  const state = game.phase === "running" ? game.tutorial : null;
  card.hidden = !state;
  if (!state) return;
  const step = STEPS[state.step];
  const device = controlsDevice();
  const done = state.doneFor !== null;
  const key = [state.step, device, done, viewers().length].join();
  if (key === shown) return;
  shown = key;
  card.classList.toggle("done", done);
  parts.count.textContent = done ? "✓" : TEXT.tutorial.count(state.step + 1, STEPS.length);
  parts.title.textContent = TEXT.tutorial[step.id + ".title"];
  const module = MODULES[game.player.moduleId];
  const text = step.id === "module" ? TEXT.tutorial["module.text"](moduleKeys(device), module.label, module.description.replace(/ Перезарядка [\d.]+ с\.$/, ""))
    : TEXT.tutorial[step.id + "." + device] || TEXT.tutorial[step.id + ".text"];
  parts.text.replaceChildren(...text.split(/(\[[^\]]+\])/).filter(Boolean).map((piece) => {
    if (piece[0] !== "[") return document.createTextNode(piece);
    const kbd = document.createElement("kbd");
    const name = piece.slice(1, -1);
    kbd.textContent = device === "pad" ? padLabel(name) : name;
    return kbd;
  }));
}
