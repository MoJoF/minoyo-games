// Поломки оборудования (пользователь 2026-12-24: «холодильники ломаются, товар портится, техник чинит»).
// Чистая логика без DOM. Числа придуманы.
//
//   Утром у каждого холодильника, кофемашины и робота есть небольшой шанс сломаться сегодня; время поломки —
//   object.breakAt (игровая минута). Сломанное — object.broken: сколько секунд рабочего дня стоит без ремонта.
//   Холодильник без ремонта через SPOIL_AFTER_SECONDS начинает портить товар: по штуке с каждой полки раз
//   в SPOIL_EVERY_SECONDS. После 22:00 время стоит, и товар не портится.
//   Чинит игрок (удерживать E с пустыми руками) или техник. Полей у исправного оборудования нет.

import { BREAKABLE_KINDS, EQUIPMENT_TYPES } from './equipment-catalog.js';
import { EQUIPMENT_NAMES } from '../building/build-mode.js';
import { removeFromSlot } from '../items/stock.js';

/** Шанс поломки за день по ступеням улучшения «Надёжная техника». */
export const BREAK_CHANCES = Object.freeze([0.15, 0.1, 0.06, 0.03]);
/** Поломки случаются с 09:00 до 20:00. */
export const BREAK_FROM_MINUTES = 9 * 60;
export const BREAK_SPAN_MINUTES = 11 * 60;
export const REPAIR_SECONDS = 4;
export const SPOIL_AFTER_SECONDS = 60;
export const SPOIL_EVERY_SECONDS = 10;

export const isBroken = (object) => object.broken !== undefined;

/** Сколько раз товар уже портился за столько секунд поломки. */
const spoilTicks = (seconds) => (seconds < SPOIL_AFTER_SECONDS ? 0 : Math.floor((seconds - SPOIL_AFTER_SECONDS) / SPOIL_EVERY_SECONDS) + 1);

/** Утро: что сегодня сломается. */
export function planBreakdowns(game, rng) {
  const chance = BREAK_CHANCES[game.progression.step('maintenance')];
  for (const object of game.hall.objects) {
    if (!BREAKABLE_KINDS.has(EQUIPMENT_TYPES[object.type].kind)) continue;
    delete object.breakAt;
    if (!isBroken(object) && rng() < chance) object.breakAt = BREAK_FROM_MINUTES + Math.floor(rng() * BREAK_SPAN_MINUTES);
  }
}

export function updateBreakdowns(dt, game) {
  if (!game.day.isOpen || game.day.afterHours) return;
  for (const object of game.hall.objects) {
    if (object.breakAt !== undefined && game.day.minutes >= object.breakAt) {
      delete object.breakAt;
      object.broken = 0;
      game.notifications.push(`Сломалось: ${EQUIPMENT_NAMES[object.type]}`, 'error');
      continue;
    }
    if (!isBroken(object)) continue;
    const before = spoilTicks(object.broken);
    object.broken += dt;
    if (!object.slots) continue;
    for (let tick = before; tick < spoilTicks(object.broken); tick += 1) spoil(game, object, tick === 0);
  }
}

function spoil(game, object, first) {
  let units = 0;
  object.slots.forEach((slot, index) => {
    if (slot.count > 0) units += removeFromSlot(object, index, 1).length;
  });
  if (units === 0) return;
  game.stats.unitsSpoiled += units;
  if (first) game.notifications.push(`Портится товар: ${EQUIPMENT_NAMES[object.type]}`, 'warning');
}

/** Починить. @returns {boolean} было что чинить */
export function repairObject(game, object) {
  if (!object || !isBroken(object)) return false;
  delete object.broken;
  game.stats.repaired += 1;
  return true;
}
