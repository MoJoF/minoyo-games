// --- ЗАВОД (мир 5): прессы и заводские часы ---
// Конвейеры — поверхность (js/terrain.js), шлаковые каналы — реки с slag (js/missions.js, factoryMap).
// Пресс — плита над полом: раз в period секунд падает. Перед ударом пол под ней мигает красным.
// Удар считает только хост (или одиночная игра); гость рисует прессы по часам хоста (game.netClock).
import { game } from "./state.js";
import { damageActor } from "./combat.js";
import { explosion, shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";

export const PRESS_WARN = 1.4; // столько секунд до удара пол мигает
export const PRESS_DOWN = 0.35; // столько плита лежит внизу
const PRESS_DAMAGE = 1.6;
const PRESS_KNOCKBACK = 26;

// Часы завода: у хоста и в одиночной игре — время боя, у гостя — время хоста из снимков.
export function factoryClock() {
  return game.netClock != null ? game.netClock : game.elapsed;
}

// Где пресс в цикле: wait (поднят), warn (сейчас ударит, k 0→1), down (лежит, k 0→1), rise (поднимается).
export function pressPhase(press, time = factoryClock()) {
  // Пресс остановлен (P1, «Цех прессов»: пульты взорваны) — плита застыла наверху
  if (press.group && game.pressesOff.includes(press.group)) return { phase: "off", k: 0 };
  // Рубильник (F1, «Проходная»): прессы группы стоят, пока не выйдет время
  if (pressPaused(press, time)) return { phase: "off", k: 0 };
  const period = press.period || 5;
  time = pressTime(press, time);
  const t = ((time + (press.offset || 0)) % period + period) % period;
  const slamAt = period - PRESS_DOWN;
  if (t >= slamAt) return { phase: "down", k: (t - slamAt) / PRESS_DOWN };
  if (t >= slamAt - PRESS_WARN) return { phase: "warn", k: (t - (slamAt - PRESS_WARN)) / PRESS_WARN };
  if (t < 0.6) return { phase: "rise", k: t / 0.6 };
  return { phase: "wait", k: 0 };
}

// Рубильник (F1): game.pressPause { group, at, until, before } — по часам завода. Пока стоят — «off»; потом идут дальше
// с того же места цикла: время пресса — часы минус всё время простоя
export function pressPaused(press, time = factoryClock()) {
  const pause = game.pressPause;
  return Boolean(pause && press.group === pause.group && time >= pause.at && time < pause.until);
}
function pressTime(press, time) {
  const pause = game.pressPause;
  if (!pause || press.group !== pause.group) return time;
  return time - pause.before - Math.max(0, Math.min(time, pause.until) - pause.at);
}

// Номер удара: меняется ровно в миг падения плиты.
function slamIndex(press, time) {
  const period = press.period || 5;
  time = pressTime(press, time);
  return Math.floor((time + (press.offset || 0) + PRESS_DOWN) / period);
}

function underPress(actor, press) {
  const pad = actor.radius * 0.5;
  return actor.x > press.x - pad && actor.x < press.x + press.w + pad && actor.y > press.y - pad && actor.y < press.y + press.h + pad;
}

// Шаг прессов у хоста: упала плита — бьём всех, кто под ней (и своих, и врагов), и выталкиваем к краю.
export function updatePresses() {
  const presses = game.map && game.map.presses;
  if (!presses || !presses.length) return;
  const time = factoryClock();
  for (const press of presses) {
    const index = slamIndex(press, time);
    if (press.lastSlam === undefined) press.lastSlam = index;
    if (index === press.lastSlam) continue;
    press.lastSlam = index;
    if (press.group && game.pressesOff.includes(press.group)) continue;
    press.lastSlam = index;
    const cx = press.x + press.w / 2;
    const cy = press.y + press.h / 2;
    for (const actor of game.actors) {
      if (!actor.alive || actor.kind !== "tank" || actor.flying || !underPress(actor, press)) continue;
      const dx = actor.x - cx;
      const dy = actor.y - cy;
      const length = Math.hypot(dx, dy) || 1;
      damageActor(actor, PRESS_DAMAGE, null, { x: dx / length, y: dy / length }, PRESS_KNOCKBACK);
    }
    sparks(cx, cy, "#ffd27a", 10, 220);
    shakeScreen(7, { x: cx, y: cy });
    playSound("pressSlam", { x: cx, y: cy });
  }
}

// Боты (враги и союзники) не лезут под пресс, который вот-вот ударит, а если уже под ним — выезжают
// к ближнему краю. Вызывается из ai.js после выбора, куда ехать.
export function avoidPresses(actor, controls) {
  const presses = game.map && game.map.presses;
  if (!presses || !presses.length) return;
  const time = factoryClock();
  for (const press of presses) {
    const { phase } = pressPhase(press, time);
    if (phase !== "warn" && phase !== "down") continue;
    const pad = actor.radius + 6;
    const inside = actor.x > press.x - pad && actor.x < press.x + press.w + pad && actor.y > press.y - pad && actor.y < press.y + press.h + pad;
    if (inside) {
      // Ближний край: по короткой стороне пресса
      const toLeft = actor.x - (press.x - pad);
      const toRight = press.x + press.w + pad - actor.x;
      const toTop = actor.y - (press.y - pad);
      const toBottom = press.y + press.h + pad - actor.y;
      const best = Math.min(toLeft, toRight, toTop, toBottom);
      controls.moveX = best === toLeft ? -1 : best === toRight ? 1 : 0;
      controls.moveY = best === toTop ? -1 : best === toBottom ? 1 : 0;
      return;
    }
    const length = Math.hypot(controls.moveX, controls.moveY);
    if (length < 0.1) continue;
    const aheadX = actor.x + controls.moveX / length * (pad + 26);
    const aheadY = actor.y + controls.moveY / length * (pad + 26);
    if (aheadX > press.x && aheadX < press.x + press.w && aheadY > press.y && aheadY < press.y + press.h) {
      controls.moveX = 0;
      controls.moveY = 0;
    }
  }
}

// Мешает ли пресс (мигает или лежит) кругу радиуса radius в точке — для тягача и грузовиков.
export function pressBlocks(x, y, radius) {
  const presses = game.map && game.map.presses;
  if (!presses || !presses.length) return false;
  const time = factoryClock();
  return presses.some((press) => {
    const { phase } = pressPhase(press, time);
    return (phase === "warn" || phase === "down") &&
      x > press.x - radius && x < press.x + press.w + radius && y > press.y - radius && y < press.y + press.h + radius;
  });
}

// --- Ворота завода ---
// В карте: gates: [{ id, x, y, w, h, on: "route:3", text }] — стена, которая исчезает, когда в миссии
// случилось событие on (грузовик доехал, точку взяли, знамя подняли…). Открытые — в game.openGates
// (гость получает список в холодном снимке и убирает те же стены у себя).
export function openGates(mission) {
  const gates = game.map && game.map.gates;
  if (!gates || !gates.length) return;
  for (const gate of gates) {
    if (game.openGates.includes(gate.id) || !mission.events.has(gate.on)) continue;
    removeGate(gate.id);
    if (gate.text) announce(gate.text);
    const center = { x: gate.x + gate.w / 2, y: gate.y + gate.h / 2 };
    if (gate.blast) {
      // Баррикаду взорвали (UPDATE.md, U2): взрыв по длине, щепки брёвен, без урона
      const long = gate.w >= gate.h;
      for (let index = 0; index < 3; index += 1) {
        const t = (index + 0.5) / 3;
        const x = long ? gate.x + gate.w * t : center.x;
        const y = long ? center.y : gate.y + gate.h * t;
        explosion(x, y, "#ff8a3d", 0.9);
        sparks(x, y, "#8a5a2e", 12, 260);
      }
      playSound("barrelBlast", center);
      shakeScreen(8, center);
      continue;
    }
    playSound("gateOpen", center);
    shakeScreen(4, center);
  }
}

export function removeGate(id) {
  if (game.openGates.includes(id)) return;
  game.openGates.push(id);
  const before = game.obstacles.length;
  game.obstacles = game.obstacles.filter((obstacle) => obstacle.gateId !== id);
  if (game.obstacles.length !== before) game.obstacleVersion += 1;
}

// Остановить прессы группы (P1, «Цех прессов»: пульты взорваны): плиты застывают наверху, пар и лязг.
// game.pressesOff — гостю в снимке (po)
export function stopPresses(group) {
  if (game.pressesOff.includes(group)) return;
  game.pressesOff.push(group);
  const presses = ((game.map && game.map.presses) || []).filter((press) => press.group === group);
  for (const press of presses) {
    const cx = press.x + press.w / 2;
    const cy = press.y + press.h / 2;
    sparks(cx, cy - 30, "#f2f4f6", 22, 200);
    sparks(cx, cy - 30, "#ffd27a", 8, 240);
  }
  if (presses.length) {
    const middle = presses[Math.floor(presses.length / 2)];
    const at = { x: middle.x + middle.w / 2, y: middle.y + middle.h / 2 };
    shakeScreen(5, at);
    playSound("pressStop", at);
  }
}

// Прессы новой карты начинают отсчёт с нуля (карта общая для повторов миссии).
export function resetPresses(map) {
  for (const press of (map && map.presses) || []) delete press.lastSlam;
}
