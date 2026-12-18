// --- ПЕЩЕРЫ: входы в подземелье (второй слой карты, js/layers.js) ---
// Вход (map.caves) — люк между слоями в одной точке: встал на него — спустился в подземелье, где ходы в скале,
// темнота и свои бонусы; доехал под землёй до любого входа и встал на него — выехал наверх в этом месте.
// Кто в другом слое — не виден и недосягаем (снаряды и прицелы своего слоя).
// Боты: цель в другом слое — едут к входу; далеко ехать поверху — срезают под землёй или порталом (travelShortcut).

import { game } from "./state.js";
import { pulseRing, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { announce } from "./ui.js";
import { isViewer } from "./couch.js";
import { TEXT } from "./texts.js";
import { SURFACE, UNDER, allOf, layerOf } from "./layers.js";

export const CAVE_RADIUS = 42;   // вход: круг, куда надо въехать
const ENTER_TIME = 0.3;           // столько стоять на входе, чтобы спуститься или подняться

// Входы карты: [{ id, x, y }]
export function caveMouths() {
  // Шахту «Наковальни» завалило (N3, js/anvil.js) — входа нет
  if (game.anvil && game.anvil.fallAt != null) return [];
  return (game.map && game.map.under && game.map.caves) || [];
}

function mouthAt(x, y, radius) {
  return caveMouths().find((mouth) => Math.hypot(x - mouth.x, y - mouth.y) < radius) || null;
}

export function updateCaves(dt) {
  if (!caveMouths().length) return;
  for (const actor of game.actors) {
    if (!actor.alive || actor.kind !== "tank" || actor.immovable || actor.skirmish) continue;
    // Кампания (ходы «Наковальни»): враги остаются в своём слое — гарнизон ходов не вылезает наверх, и наоборот
    if (game.mission && actor.team !== 0) continue;
    const mouth = mouthAt(actor.x, actor.y, CAVE_RADIUS * 0.8);
    if (actor.caveLock) {
      if (!mouth || mouth.id !== actor.caveLock) actor.caveLock = null;
      continue;
    }
    if (!mouth) {
      actor.caveCharge = 0;
      continue;
    }
    actor.caveCharge = (actor.caveCharge || 0) + dt;
    if (actor.caveCharge < ENTER_TIME) continue;
    switchLayer(actor, mouth);
  }
}

function switchLayer(actor, mouth) {
  const down = layerOf(actor) === SURFACE;
  sparks(mouth.x, mouth.y, "#b9a483", 16, 180);
  actor.layer = down ? UNDER : SURFACE;
  actor.caveLock = mouth.id;
  actor.caveCharge = 0;
  actor.path = [];
  actor.pathTarget = null;
  actor.invulnerable = Math.max(actor.invulnerable || 0, 0.5); // миг осмотреться на новом слое
  pulseRing(mouth.x, mouth.y, CAVE_RADIUS * 2, "#d8c6a3");
  playSound("teleport", actor);
  if (isViewer(actor) || actor.remote) announce(down ? TEXT.caves.down : TEXT.caves.up, actor);
}

// --- Боты: к цели в другом слое — через вход; поверху далеко — может, короче под землёй или порталом ---
const CAVE_COST = 160;   // спуск и подъём — как столько пикселей дороги
const PORTAL_COST = 90;
const WORTH = 0.72;      // обход должен быть короче прямой дороги хотя бы на четверть

// Лучший вход: тот, через который путь «отсюда до входа + от входа до цели» короче
function bestMouth(actor, target) {
  let best = null;
  let bestCost = Infinity;
  for (const mouth of caveMouths()) {
    if (mouth.id === actor.caveLock) continue; // только что через него прошли — нужен другой
    const cost = Math.hypot(mouth.x - actor.x, mouth.y - actor.y) + Math.hypot(target.x - mouth.x, target.y - mouth.y);
    if (cost < bestCost) {
      best = mouth;
      bestCost = cost;
    }
  }
  return best ? { mouth: best, cost: bestCost } : null;
}

// Бонусы подземелья: каждый третий бот (и побитый, если вход рядом) спускается за ними, когда рядом нет врага
// и режим не требует спешить (флаг, своя база)
const DELVE_NEAR = 650;
export function delveGoal(actor, goal, enemy) {
  // В кампании (ходы «Наковальни») за бонусами под землю не ныряют: охрана стоит на постах, союзники — с отрядом
  if (game.mission || !caveMouths().length || actor.kind !== "tank" || actor.skirmish || actor.carrying || (goal && goal.rush)) return goal;
  if (enemy && enemy.alive && Math.hypot(enemy.x - actor.x, enemy.y - actor.y) < 450) return goal;
  const hurt = actor.health < actor.maxHealth * 0.5;
  if ((actor.botIndex || 0) % 3 !== 1 && !hurt) return goal;
  let best = null;
  let bestCost = Infinity;
  for (const pickup of allOf("pickups")) {
    if (!pickup.active || pickup.layer !== UNDER) continue;
    // Ремонт целому не достанется (js/combat.js) — незачем и ехать
    if (pickup.type === "repair" && actor.health >= actor.maxHealth) continue;
    // Наверху — сначала до ближнего входа; внизу — прямо
    const way = layerOf(actor) === UNDER ? { cost: Math.hypot(pickup.x - actor.x, pickup.y - actor.y) } : bestMouth(actor, pickup);
    if (!way) continue;
    if (layerOf(actor) !== UNDER && Math.hypot(way.mouth.x - actor.x, way.mouth.y - actor.y) > DELVE_NEAR) continue;
    if (way.cost < bestCost) {
      best = pickup;
      bestCost = way.cost;
    }
  }
  return best ? { target: best, delve: true } : goal;
}

export function travelShortcut(actor, goal) {
  if (!goal || !goal.target || actor.kind !== "tank" || actor.immovable || actor.skirmish) return goal;
  if (game.mission && actor.team !== 0) return goal; // враги кампании между слоями не ходят (updateCaves)
  const target = goal.target;
  const here = layerOf(actor);
  // Цель-танк в другом слое (или я под землёй, а цель — точка наверху): к входу
  const there = layerOf(target);
  if (there !== here && caveMouths().length) {
    const way = bestMouth(actor, target);
    if (way) return { target: { x: way.mouth.x, y: way.mouth.y }, rush: true, shortcut: true };
  }
  if (here !== SURFACE) return goal;
  const direct = Math.hypot(target.x - actor.x, target.y - actor.y);
  if (direct < 700) return goal;
  let best = null;
  let bestCost = direct * WORTH;
  // Под землёй: спуск у ближнего к нам входа, выезд у ближнего к цели (ходы связывают все входы)
  if (caveMouths().length) {
    const nearMe = bestMouth(actor, actor);
    const nearTarget = bestMouth(target, target);
    if (nearMe && nearTarget && nearMe.mouth !== nearTarget.mouth) {
      const cost = Math.hypot(nearMe.mouth.x - actor.x, nearMe.mouth.y - actor.y) + CAVE_COST * 2 +
        Math.hypot(nearTarget.mouth.x - nearMe.mouth.x, nearTarget.mouth.y - nearMe.mouth.y) * 0.9 +
        Math.hypot(target.x - nearTarget.mouth.x, target.y - nearTarget.mouth.y);
      if (cost < bestCost) {
        best = nearMe.mouth;
        bestCost = cost;
      }
    }
  }
  for (const pad of game.teleports || []) {
    if (!pad.portal || !pad.to) continue;
    const to = game.teleports.find((other) => other.id === pad.to);
    if (!to) continue;
    const cost = Math.hypot(pad.x - actor.x, pad.y - actor.y) + PORTAL_COST + Math.hypot(target.x - to.x, target.y - to.y);
    if (cost < bestCost) {
      best = pad;
      bestCost = cost;
    }
  }
  if (!best) return goal;
  return { target: { x: best.x, y: best.y }, rush: true, shortcut: true };
}
