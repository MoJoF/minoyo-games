// --- ТЕЛЕПОРТЫ («Память», DLC «Сбой»): острова над пустотой, между ними — только площадками ---
// map.teleports: [{ id, x, y, to?, lock?, label? }]. Площадка с `to` отправляет на площадку с этим id; без `to` —
// только место прибытия. `lock` — ключ: площадка заперта, пока цель миссии не вызовет unlockTeleports(ключ)
// (в «Памяти» — когда Гайка починила машину острова). Встал на открытую площадку и постоял PAD_CHARGE с —
// перенесло; напарники-боты рядом летят следом. Прибыл на площадку — она не сработает, пока с неё не съедешь.
// Враги площадками не пользуются. Решает хост; гостю приходят положения танков и открытые площадки (снимок cold).
import { game } from "./state.js";
import { isBlocked } from "./world.js";
import { pulseRing, sparks } from "./effects.js";
import { playSound } from "./sound.js";

export const PAD_RADIUS = 36;
const PAD_CHARGE = 0.6;
const BRING_ALONG = 360; // напарники ближе этого к прыгнувшему летят с ним

export function resetTeleports(map) {
  game.teleports = (map.teleports || []).map((pad) => ({ ...pad, open: !pad.lock }));
}

// Открыть площадки с этим ключом. Возвращает, открылось ли что-нибудь.
export function unlockTeleports(key) {
  let opened = false;
  for (const pad of game.teleports || []) {
    if (pad.lock === key && !pad.open) {
      pad.open = true;
      opened = true;
      pulseRing(pad.x, pad.y, PAD_RADIUS * 2.4, "#7dffcf");
    }
  }
  return opened;
}

function padUnder(actor) {
  return (game.teleports || []).find((pad) => Math.hypot(actor.x - pad.x, actor.y - pad.y) < PAD_RADIUS) || null;
}

function landNear(actor, pad, index) {
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const angle = index * 2.1 + attempt * 0.9;
    const distance = attempt === 0 && index === 0 ? 0 : 50 + attempt * 10;
    const x = pad.x + Math.cos(angle) * distance;
    const y = pad.y + Math.sin(angle) * distance;
    if (!isBlocked(x, y, actor.radius + 2)) {
      Object.assign(actor, { x, y, renderX: x, renderY: y, velX: 0, velY: 0 });
      return;
    }
  }
}

function jump(actor, from, index = 0) {
  const target = (game.teleports || []).find((pad) => pad.id === from.to);
  if (!target) return;
  sparks(actor.x, actor.y, "#7dffcf", 14, 220);
  landNear(actor, target, index);
  actor.padLock = target.id;
  actor.padCharge = 0;
  sparks(actor.x, actor.y, "#c8fff0", 14, 220);
  pulseRing(target.x, target.y, PAD_RADIUS * 2, "#7dffcf");
  playSound("teleport", actor);
}

export function updateTeleports(dt) {
  if (Math.floor(game.elapsed) !== Math.floor(game.elapsed - dt)) gatherStragglers();
  if (!game.teleports || !game.teleports.length) return;
  for (const actor of game.actors) {
    if (!actor.alive || actor.kind !== "tank" || actor.team !== 0) continue;
    const pad = padUnder(actor);
    if (actor.padLock) {
      // Только что прибыл: ждём, пока съедет с площадки прибытия
      if (!pad || pad.id !== actor.padLock) actor.padLock = null;
      continue;
    }
    // Боты сами на площадки не встают — их переносит вместе с игроком
    if (!actor.human || !pad || !pad.to || !pad.open) {
      actor.padCharge = 0;
      continue;
    }
    actor.padCharge = (actor.padCharge || 0) + dt;
    if (actor.padCharge < PAD_CHARGE) continue;
    const fromX = actor.x;
    const fromY = actor.y;
    jump(actor, pad);
    let index = 1;
    for (const friend of game.actors) {
      if (friend === actor || !friend.alive || friend.team !== 0 || friend.kind !== "tank" || friend.human) continue;
      if (Math.hypot(friend.x - fromX, friend.y - fromY) > BRING_ALONG) continue;
      jump(friend, pad, index);
      index += 1;
    }
  }
}

// Для снимка гостю: какие площадки открыты.
export function teleportState() {
  return (game.teleports || []).map((pad) => (pad.open ? 1 : 0));
}

export function applyTeleportState(map, state) {
  if (!map.teleports) {
    game.teleports = [];
    return;
  }
  if (!game.teleports || game.teleports.length !== map.teleports.length) resetTeleports(map);
  (state || []).forEach((open, index) => {
    if (game.teleports[index]) game.teleports[index].open = Boolean(open);
  });
}

function islandOf(islands, point) {
  return islands.findIndex((island) => point.x >= island.x && point.x <= island.x + island.w && point.y >= island.y && point.y <= island.y + island.h);
}

// Напарник-бот остался на другом острове (а площадки боты сами не берут) — переносим его к ближайшему игроку.
export function gatherStragglers() {
  if (!game.teleports || !game.teleports.length) return;
  const humans = game.actors.filter((actor) => actor.human && actor.alive);
  if (!humans.length) return;
  for (const bot of game.actors) {
    if (!bot.alive || bot.team !== 0 || bot.kind !== "tank" || bot.human || bot.immovable) continue;
    const nearest = humans.reduce((best, human) => (Math.hypot(human.x - bot.x, human.y - bot.y) < Math.hypot(best.x - bot.x, best.y - bot.y) ? human : best));
    // На карте с островами — «отстал», если на другом острове; иначе — если далеко
    const islands = game.map.islands;
    const apart = islands ? islandOf(islands, bot) !== islandOf(islands, nearest) : Math.hypot(nearest.x - bot.x, nearest.y - bot.y) > 1100;
    if (!apart) continue;
    sparks(bot.x, bot.y, "#7dffcf", 10, 200);
    landNear(bot, nearest, 1 + Math.floor(Math.random() * 5));
    bot.padLock = null;
  }
}
