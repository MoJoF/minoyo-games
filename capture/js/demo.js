// --- ЖИВОЕ ГЛАВНОЕ МЕНЮ: пока открыто меню, за ним идёт бой ботов ---
// Обычный свободный бой (match.js), только все танки — боты, а game.phase остаётся "menu": для остального кода
// игра в меню. Камера сама выбирает, за кем смотреть (где жарче), и плавно переезжает. Конец боя —
// пауза в пару секунд и следующий бой в другом режиме. Настоящий бой начинается с resetGameState — показ пропадает.
import { game } from "./state.js";
import { startMatch, updateMatch } from "./match.js";
import { updateEffects } from "./effects.js";
import { cameraView } from "./render.js";

const overlay = document.getElementById("overlay");

const SHOWS = [
  { mode: "tdm", lineup: "4", goals: { score: 10, time: 3 } },
  { mode: "ctf", lineup: "4", goals: { score: 2, time: 3 } },
  { mode: "koth", lineup: "4", goals: { score: 100, time: 3 } },
  { mode: "ffa", lineup: "7", goals: { score: 10, time: 3 } }
];
const HOLD = 7; // сколько секунд держим одного героя в кадре
const AFTER_DEATH = 1.4; // героя подбили — ещё немного смотрим на взрыв
const RESTART_AFTER = 3; // бой кончился — через столько начинается следующий
const NEAR = 520;
const IDLE = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, fire: false, reload: false, module: false };

let showIndex = Math.floor(Math.random() * SHOWS.length);
const director = { target: null, hold: 0, restart: 0, shift: 0 };

export function startDemo() {
  const show = SHOWS[showIndex];
  showIndex = (showIndex + 1) % SHOWS.length;
  startMatch({
    demo: true,
    name: "",
    mode: show.mode,
    lineup: show.lineup,
    goals: show.goals,
    difficulty: "hard",
    hull: "medium",
    weapon: "smoke",
    module: "dash",
    locals: [],
    tab: "versus"
  });
  game.phase = "menu";
  director.target = null;
  director.hold = 0;
  director.restart = RESTART_AFTER;
  const map = game.map;
  game.spectate = { x: map.width / 2, y: map.height / 2 };
  pickTarget(true);
}

// Где сейчас интереснее: рядом враги, в руках флаг, стоит на точке.
function heat(actor) {
  let score = Math.random() * 0.6;
  if (actor.carrying) score += 3;
  for (const other of game.actors) {
    if (other === actor || !other.alive || other.team === actor.team) continue;
    if (Math.hypot(other.x - actor.x, other.y - actor.y) < NEAR) score += 1;
  }
  return score;
}

function pickTarget(snap) {
  const alive = game.actors.filter((actor) => actor.alive && actor !== director.target);
  const list = alive.length ? alive : game.actors.filter((actor) => actor.alive);
  if (!list.length) return;
  let best = list[0];
  let bestHeat = -1;
  for (const actor of list) {
    const value = heat(actor);
    if (value > bestHeat) {
      best = actor;
      bestHeat = value;
    }
  }
  director.target = best;
  director.hold = HOLD;
  if (snap) game.spectate = { x: best.x, y: best.y };
}

export function updateDemo(dt) {
  if (game.demoOver) {
    updateEffects(dt);
    director.restart -= dt;
    if (director.restart <= 0) {
      startDemo();
      return;
    }
  } else {
    updateMatch(dt, IDLE);
  }
  const target = director.target;
  director.hold -= dt;
  if (target && !target.alive) director.hold = Math.min(director.hold, AFTER_DEATH);
  // Флагоносца не бросаем, пока он везёт флаг
  if (target && target.alive && target.carrying) director.hold = Math.max(director.hold, 1);
  if (!target || director.hold <= 0) pickTarget(false);
  const focus = director.target;
  if (!focus || !game.spectate) return;
  // На заставке кнопки слева — героя держим в правой, открытой части кадра
  const home = overlay && !overlay.hidden && overlay.classList.contains("home");
  const shift = home ? -cameraView().width * 0.2 : 0;
  director.shift += (shift - director.shift) * Math.min(1, dt * 3);
  const k = Math.min(1, dt * 2.4);
  game.spectate.x += (focus.x + director.shift - game.spectate.x) * k;
  game.spectate.y += (focus.y - game.spectate.y) * k;
}
