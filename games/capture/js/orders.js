// --- ПРИКАЗЫ БОТАМ-СОЮЗНИКАМ ---
// Игрок отдаёт приказ всем ботам своей команды или одному (адресат выбирается по кругу):
//   follow — «За мной»: едет рядом и бьёт тех, кто подъехал к командиру;
//   hold   — «Держать здесь»: стоит у точки и не отходит от неё (точка захвата под ним — захватывает её);
//   attack — «В атаку»: едет к точке, по пути бьёт встречных, на месте ищет врагов вокруг и остаётся там;
//   scout  — «Разведка»: едет к точке, в бой не лезет, докладывает, сколько там врагов, и возвращается;
//   free   — «Действуй сам»: приказ снят, бот снова ведёт себя как обычно в этом режиме.
// Клавиатура: 1–5 (точка — курсор мыши), Q — кому приказ. Геймпад: Y + крестовина / B, нажать Y — кому.
// Сенсорный экран: кнопка 📣. Приказ решает только хост (гость присылает его по сети).

import { game } from "./state.js";
import { hiddenBySmoke } from "./modules.js";
import { announce } from "./ui.js";
import { TEXT } from "./texts.js";

export const ORDER_KINDS = ["follow", "hold", "attack", "scout", "free"];

const HOLD_RADIUS = 450;      // «Держать»: враг ближе к точке — отбиваемся
const ATTACK_RADIUS = 650;    // «В атаку»: враг у точки — едем к нему
const ATTACK_SEARCH = 1100;   // «В атаку» на месте: ищем врагов вокруг точки
const ARRIVED = 150;          // доехал до точки
const SCOUT_VIEW = 700;       // «Разведка»: кого видно вокруг точки
const SCOUT_DEFEND = 220;     // разведчик отстреливается, только если враг вплотную

// Кем можно командовать: боты своей команды (и подбитые, ждущие возрождения — приказ они получат после него), обычные танки (не цель миссии, не босс-союзник со своим разумом)
export function commandable(leader) {
  if (!leader) return [];
  const objective = game.mission && game.mission.objectiveActor;
  return game.actors.filter((actor) => actor.isBot && !actor.human && !actor.local && !actor.remote &&
    actor.team === leader.team && actor.kind === "tank" && !actor.controller && !actor.disposable && actor !== objective && actor.ai);
}

function recipients(leader) {
  const list = commandable(leader);
  const pick = leader.orderPick || 0;
  if (pick && list[pick - 1]) return [list[pick - 1]];
  leader.orderPick = 0;
  return list;
}

// Следующий адресат: все → первый бот → второй → … → снова все
export function cycleRecipient(leader) {
  const list = commandable(leader);
  if (!list.length) {
    announce(TEXT.orders.noBots, leader);
    return;
  }
  leader.orderPick = ((leader.orderPick || 0) + 1) % (list.length + 1);
  const name = leader.orderPick ? list[leader.orderPick - 1].name : TEXT.orders.everyone;
  announce(TEXT.orders.recipient(name), leader);
}

export function issueOrder(leader, kind, point) {
  if (!ORDER_KINDS.includes(kind) || !leader) return;
  const list = recipients(leader);
  if (!list.length) {
    announce(TEXT.orders.noBots, leader);
    return;
  }
  const spot = { x: Math.max(30, Math.min(game.map.width - 30, point.x)), y: Math.max(30, Math.min(game.map.height - 30, point.y)) };
  for (const actor of list) {
    actor.botOrder = kind === "free" ? null : { kind, leader, point: { ...spot }, reached: false };
    actor.ai.thinkTimer = 0; // сразу передумать
    actor.path = [];
  }
  const who = list.length === 1 ? list[0].name : TEXT.orders.everyone;
  announce(who + ": " + TEXT.orders.reply[kind], leader);
}

function nearestFoe(actor, center, radius) {
  let best = null;
  let bestDistance = radius;
  for (const other of game.actors) {
    if (!other.alive || other.team === actor.team || hiddenBySmoke(other, actor)) continue;
    const distance = Math.hypot(other.x - center.x, other.y - center.y);
    if (distance < bestDistance) {
      best = other;
      bestDistance = distance;
    }
  }
  return best;
}

// Цель бота по приказу; null — приказа нет (или он сейчас не к месту), решает режим (botGoal)
export function orderGoal(actor) {
  const order = actor.botOrder;
  if (!order || actor.carrying) return null; // с флагом — сначала довезти
  const leader = order.leader;
  const point = order.point;
  const distance = Math.hypot(point.x - actor.x, point.y - actor.y);
  if (order.kind === "follow") {
    if (!leader || !leader.alive) return null;
    const enemy = nearestFoe(actor, leader, 560);
    return enemy ? { target: enemy, engage: true } : { target: leader, escort: true };
  }
  if (order.kind === "hold") {
    const enemy = nearestFoe(actor, point, HOLD_RADIUS);
    return enemy ? { target: enemy, engage: true } : { target: point, hold: true, patrol: 70 };
  }
  if (order.kind === "attack") {
    if (distance < ARRIVED) order.reached = true;
    const enemy = order.reached ? nearestFoe(actor, point, ATTACK_SEARCH) : nearestFoe(actor, point, ATTACK_RADIUS) || nearestFoe(actor, actor, 320);
    if (enemy) return { target: enemy, engage: true };
    return order.reached ? { target: point, hold: true, patrol: 160 } : { target: point };
  }
  if (order.kind === "scout") {
    const enemy = nearestFoe(actor, actor, SCOUT_DEFEND);
    if (enemy) return { target: enemy, engage: true };
    if (distance < ARRIVED) {
      reportScouting(actor, point);
      actor.botOrder = leader ? { kind: "follow", leader, point, reached: false } : null;
      return orderGoal(actor);
    }
    return { target: point, rush: true };
  }
  return null;
}

function reportScouting(actor, point) {
  let count = 0;
  for (const other of game.actors) {
    if (other.alive && other.team !== actor.team && other.kind !== "mine" && Math.hypot(other.x - point.x, other.y - point.y) < SCOUT_VIEW) count += 1;
  }
  announce(actor.name + ": " + (count ? TEXT.orders.scoutSeen(count) : TEXT.orders.scoutClear), actor.botOrder && actor.botOrder.leader);
}
