// Робот-пылесос (пользователь 2026-12-24). Чистая логика без DOM. Стоит на базе (объект 'robot-vacuum'), сам
// едет к ближайшему пятну зала, убирает его и возвращается. Медленнее уборщика, зато без зарплаты; ломается,
// как холодильник (world/breakdowns.js). Состояние робота — object.bot; в сохранение не входит.

import { placeAt, tileOf, walkTo } from '../npc/walker.js';
import { customerPassable } from '../customers/customers.js';
import { dirtOf, playerCleaningIds, removeDirt } from './dirt.js';
import { isBroken } from '../world/breakdowns.js';

/** Скорость, px/с, и сколько секунд убирает одно пятно. Придумано. */
export const ROBOT_SPEED = 40;
export const ROBOT_CLEAN_SECONDS = 8;

const robotsOf = (hall) => hall.objects.filter((o) => o.type === 'robot-vacuum');

/** Пятна, к которым уже едут роботы: уборщик выбирает другие. */
export function robotDirtIds(hall) {
  return new Set(robotsOf(hall).map((o) => o.bot?.dirtId).filter(Boolean));
}

function createBot(object) {
  const bot = { x: 0, y: 0, prevX: 0, prevY: 0, direction: 'down', isMoving: false, walkDistance: 0, walk: null, dirtId: null, timer: 0 };
  placeAt(bot, object.col, object.row);
  return bot;
}

function chooseDirt(game, bot) {
  const hall = game.hall;
  const taken = robotDirtIds(hall);
  for (const m of game.staff.members) if (m.task?.type === 'clean') taken.add(m.task.dirtId);
  for (const id of playerCleaningIds(game)) taken.add(id);
  const here = tileOf(bot);
  let best = null;
  let bestD = Infinity;
  for (const spot of dirtOf(hall)) {
    if (taken.has(spot.id)) continue;
    const d = Math.abs(spot.col - here.col) + Math.abs(spot.row - here.row);
    if (d < bestD) {
      best = spot;
      bestD = d;
    }
  }
  return best;
}

export function updateRobots(dt, game) {
  // Как сотрудники: стоят только во время итогов дня.
  if (game.day.phase !== 'open' && game.day.phase !== 'closed') return;
  const hall = game.hall;
  for (const object of robotsOf(hall)) {
    const bot = (object.bot ??= createBot(object));
    bot.prevX = bot.x;
    bot.prevY = bot.y;
    bot.isMoving = false;
    if (isBroken(object)) continue;
    let spot = dirtOf(hall).find((d) => d.id === bot.dirtId);
    if (!spot) {
      bot.timer = 0;
      spot = chooseDirt(game, bot);
      bot.dirtId = spot?.id ?? null;
    }
    const passable = customerPassable(hall, 'inside');
    if (!spot) {
      walkTo(bot, dt, passable, [{ col: object.col, row: object.row }], 'base', ROBOT_SPEED);
      continue;
    }
    if (bot.timer === 0) {
      if (walkTo(bot, dt, passable, [{ col: spot.col, row: spot.row }], `dirt:${spot.id}`, ROBOT_SPEED)) bot.timer = ROBOT_CLEAN_SECONDS;
      continue;
    }
    bot.timer -= dt;
    if (bot.timer > 0) continue;
    bot.timer = 0;
    bot.dirtId = null;
    removeDirt(hall, spot.id);
    game.stats.dirtCleaned += 1;
  }
}
