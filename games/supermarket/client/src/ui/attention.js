// Что требует внимания владельца — список на первой странице компьютера; каждая строка ведёт в свой раздел.

import { getProduct, isBaked } from '../game/data/products.js';
import { EQUIPMENT_NAMES } from '../game/building/build-mode.js';
import { UPGRADES, upgradeBlockReason } from '../game/economy/upgrades.js';
import { warehouseSummary } from '../game/items/stock-summary.js';
import { isBroken } from '../game/world/breakdowns.js';
import { EQUIPMENT_TYPES } from '../game/world/equipment-catalog.js';
import { pointsText } from './development-panel.js';
import { getRegular } from '../game/customers/regulars.js';
import { ROOMS, ROOM_IDS, roomBlockReason } from '../game/rooms/rooms.js';
import { boxesToRefill } from './order-panel.js';
import { tutorialStep } from './tutorial.js';

/** Сколько названий показать, остальные — «и ещё N». */
const NAMES_SHOWN = 3;
/** Столько людей в самой короткой очереди — касс уже не хватает. */
const LONG_QUEUE = 6;

function names(list) {
  const rest = list.length - NAMES_SHOWN;
  return `${list.slice(0, NAMES_SHOWN).join(', ')}${rest > 0 ? ` и ещё ${rest}` : ''}`;
}

/** @returns {{ icon: string, title: string, note: string, tab: string | null }[]} важное — первым */
export function attentionList(game) {
  const list = [];
  const add = (icon, title, note, tab) => list.push({ icon, title, note, tab });
  const step = tutorialStep(game);
  if (step) add('flag', 'С чего начать', step.text.replace(' на компьютере', ''), step.tab && step.tab !== 'day' ? step.tab : null);

  const broken = game.hall.objects.filter(isBroken).map((o) => EQUIPMENT_NAMES[o.type] ?? o.type);
  if (broken.length > 0) {
    const technician = game.staff.members.some((m) => m.role === 'technician');
    add('warn', 'Сломалось оборудование', names(broken), technician ? null : 'staff');
  }
  const checkouts = game.hall.objects.filter((o) => EQUIPMENT_TYPES[o.type].kind === 'checkout');
  if (checkouts.length > 0 && checkouts.every((o) => game.customers.queueOf(o.id).length >= LONG_QUEUE)) {
    const cashiers = game.staff.countRole('cashier');
    if (cashiers < checkouts.length) add('people', 'Длинная очередь', 'Нужен ещё один кассир', 'staff');
    else add('people', 'Длинная очередь', 'Поставьте ещё одну кассу', 'build');
  }
  const missing = [...game.rep.missing].filter((id) => !isBaked(id)).map((id) => getProduct(id).name);
  if (missing.length > 0) add('people', 'Покупатели просят', names(missing), 'order');
  const toBake = [...game.rep.missing].filter(isBaked).map((id) => getProduct(id).name);
  if (toBake.length > 0) add('people', 'Пора испечь', names(toBake), null);
  const wishes = game.regulars.list.filter((r) => r.wish).map((r) => `${getRegular(r.id).name}: ${getProduct(r.wish).name}`);
  if (wishes.length > 0) add('heart', 'Просят привезти', names(wishes), 'regulars');
  if (!step) {
    const toOrder = [...boxesToRefill(game).keys()].filter((id) => !game.rep.missing.has(id)).map((id) => getProduct(id).name);
    const emptySlots = game.hall.objects.reduce((sum, o) => sum + (o.slots ?? []).filter((s) => s.count === 0).length, 0);
    if (toOrder.length > 0) add('cart', 'Заканчивается', names(toOrder), 'order');
    else if (emptySlots > 0) add('shelf', 'Пустые места на полках', String(emptySlots), null);
  }
  const { outsideBoxes } = warehouseSummary(game);
  if (outsideBoxes > 0) add('box', 'Коробки не на складе', String(outsideBoxes), 'warehouse');
  const rooms = ROOM_IDS.filter((id) => !roomBlockReason(game, id)).map((id) => ROOMS[id].name);
  if (rooms.length > 0) add('star', 'Можно открыть', names(rooms), 'stars');
  if (UPGRADES.some((u) => !upgradeBlockReason(game.progression, u.id))) add('rise', 'Можно улучшить магазин', pointsText(game.progression.points), 'development');
  return list;
}
