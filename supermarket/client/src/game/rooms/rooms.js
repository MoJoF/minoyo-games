// Новые помещения (пользователь 2026-12-24): парковка, пекарня, кафе. Открываются за звёзды (economy/stars.js)
// и деньги. Числа придуманы. Чистая логика без DOM.
//
//   Парковка — через дорогу от магазина: больше покупателей, и берут они больше.
//   Пекарня (bakery.js) и кафе (cafe.js) — комнаты за левой стеной зала: при открытии в стене появляется дверь,
//   поэтому клетка перед ней должна быть свободна, и потом её нельзя занимать.

import { ROOM_DOORS } from '../world/scenes.js';
import { TILE } from '../world/tile-map.js';

/** Порядок — порядок ключей game.rooms: в нём они и сохраняются. */
export const ROOMS = Object.freeze({
  parking: Object.freeze({ name: 'Парковка', stars: 2, costCents: 3_000_00 }),
  bakery: Object.freeze({ name: 'Пекарня', stars: 3, costCents: 6_000_00 }),
  cafe: Object.freeze({ name: 'Кафе', stars: 4, costCents: 10_000_00 }),
});

export const ROOM_IDS = Object.freeze(Object.keys(ROOMS));

/** Парковка: на столько больше покупателей и на столько больше товаров в списке. */
export const PARKING_FLOW = 0.15;
export const PARKING_EXTRA_ITEMS = 1;

export const noRooms = () => Object.fromEntries(ROOM_IDS.map((id) => [id, false]));

/** Почему помещение открыть нельзя, или ''. */
export function roomBlockReason(game, id) {
  const room = ROOMS[id];
  if (!room) return 'Нет такого помещения';
  if (game.rooms[id]) return 'Уже открыто';
  if (game.stars.count < room.stars) return `Нужно звёзд: ${room.stars}`;
  const door = ROOM_DOORS[id];
  if (door && game.hall.map.isBlocked(door[0] + 1, door[1])) return 'Освободите место у левой стены зала: там будет дверь';
  if (!game.ledger.canAfford(room.costCents)) return 'Недостаточно средств';
  return '';
}

/** @returns {{ ok: true } | { ok: false, reason: string }} */
export function openRoom(game, id) {
  const reason = roomBlockReason(game, id);
  if (reason) return { ok: false, reason };
  game.applyMoney('rooms', -ROOMS[id].costCents);
  game.rooms[id] = true;
  syncRooms(game);
  return { ok: true };
}

/** Двери открытых помещений на карте зала: после открытия, загрузки и по сети. */
export function syncRooms(game) {
  for (const [id, [col, row]] of Object.entries(ROOM_DOORS)) {
    if (!game.rooms[id]) continue;
    game.hall.map.setKind(col, row, TILE.DOOR);
    game.hall.keepClear.add(`${col + 1},${row}`);
  }
}
