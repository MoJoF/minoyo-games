// --- ОГНЕВАЯ ПОДДЕРЖКА: награда доп. задания «strike» (кампания) ---
// После награды любой игрок отряда может вызвать артудар в точку: E (точка — курсор), геймпад Y + A,
// сенсорный экран — кнопка 💥: тянешь от неё палец в точку на поле, короткое касание — впереди по башне. Через миг в точку падает залп снарядов.
// Перезарядка общая на отряд — STRIKE_COOLDOWN. Решает хост; гость присылает вызов по сети (js/netplay.js).

import { game } from "./state.js";
import { spawnShell } from "./combat.js";
import { pulseRing } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { TEXT } from "./texts.js";

export const STRIKE_COOLDOWN = 60;
// Вызов идёт тем же путём, что приказы ботам (пульт → match.handleOrders, гость → netplay): это его «приказ»
export const STRIKE_ORDER = "strike";
const SHELLS = 7;
const SPREAD = 120;      // разброс вокруг точки
const VOLLEY_TIME = 1.4; // залп растянут на столько секунд
const SHELL = { damage: 3, splash: 85, splashEdge: 0.6, flight: 1.1, coverDamage: 3, knockback: 14 };

const pending = []; // { owner, x, y, at }

// Прицел удара на телефоне: зажал 💥 и тянешь палец по полю — кольцо удара под пальцем (render.js drawStrikeAim),
// отпустил — залп туда (input.js). Только на этом экране, по сети не идёт.
export const STRIKE_RADIUS = SPREAD + 40;
export const strikeAim = { active: false, x: 0, y: 0 };

// Награда получена: удар готов сразу
export function grantStrike(mission) {
  mission.strike = { readyAt: mission.time };
}

export function strikeLeft() {
  const strike = game.mission && game.mission.strike;
  if (!strike) return null;
  return Math.max(0, strike.readyAt - game.mission.time);
}

export function callStrike(actor, point) {
  const mission = game.mission;
  if (!mission || !mission.strike || !actor || !actor.alive || mission.ending) return;
  const left = strikeLeft();
  if (left > 0) {
    announce(TEXT.support.wait(Math.ceil(left)), actor);
    return;
  }
  mission.strike.readyAt = mission.time + STRIKE_COOLDOWN;
  const x = Math.max(40, Math.min(game.map.width - 40, point.x));
  const y = Math.max(40, Math.min(game.map.height - 40, point.y));
  // Разброс — детерминированный по номеру снаряда: золотой угол
  for (let index = 0; index < SHELLS; index += 1) {
    const angle = index * 2.4;
    const distance = SPREAD * Math.sqrt((index + 0.5) / SHELLS);
    pending.push({ owner: actor, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance, at: mission.time + index * VOLLEY_TIME / SHELLS });
  }
  pulseRing(x, y, SPREAD + 60, "#ff9f43");
  playSound("pointCaptured");
  announce(TEXT.support.called, actor);
}

// Каждый кадр миссии: снаряды залпа вылетают по очереди — из-за края, сверху слева от точки
export function updateStrike() {
  const mission = game.mission;
  if (!mission) {
    pending.length = 0;
    return;
  }
  for (let index = pending.length - 1; index >= 0; index -= 1) {
    const shell = pending[index];
    if (mission.time < shell.at) continue;
    pending.splice(index, 1);
    spawnShell(shell.owner, shell.x, shell.y, SHELL);
    const bullet = game.bullets[game.bullets.length - 1];
    const fromX = shell.x - 520;
    const fromY = shell.y - 700;
    Object.assign(bullet, { x: fromX, y: fromY, startX: fromX, startY: fromY, vx: (shell.x - fromX) / SHELL.flight, vy: (shell.y - fromY) / SHELL.flight });
  }
}

export function resetStrike() {
  pending.length = 0;
}
