// Пекарня (пользователь 2026-12-24). Три печи: выбрать выпечку, заплатить за продукты, подождать и забрать
// коробку. Продаётся в зале на витрине с выпечкой. Печёт и носит игрок или пекарь (staff/staff.js).
// Числа придуманы. Чистая логика без DOM.
//
// Поля печи: baking — что печётся { productId, unitCostCents, left }; ready — готовая коробка. У свободной их нет.

import { SCENE_ID } from '../world/scenes.js';
import { getProduct } from '../data/products.js';
import { createBox } from '../items/floor-items.js';
import { BOX_LIMIT_REASON, MAX_BOXES, boxesInWorld } from '../economy/orders.js';

/** Штук за раз и секунд в печи. */
export const BAKE_BATCH = 12;
export const BAKE_SECONDS = 30;
/** Продукты стоят половину обычной цены выпечки: своё выгоднее привозного. */
export const BAKE_COST_PERCENT = 50;
/** Выбор выпечки у печи: столбцов. */
export const BAKE_COLUMNS = 3;

export const isIdleOven = (oven) => !oven.baking && !oven.ready;

/** Продукты на одну штуку. */
export function bakeUnitCents(game, productId) {
  return Math.round((game.market.purchasePrice(productId) * BAKE_COST_PERCENT) / 100);
}

export function bakeCostCents(game, productId) {
  return bakeUnitCents(game, productId) * BAKE_BATCH;
}

/** @returns {{ ok: true } | { ok: false, reason: string }} */
export function startBaking(game, oven, productId) {
  if (!isIdleOven(oven)) return { ok: false, reason: 'Печь занята' };
  const cost = bakeCostCents(game, productId);
  if (!game.ledger.canAfford(cost)) return { ok: false, reason: 'Недостаточно средств' };
  if (boxesInWorld(game) >= MAX_BOXES) return { ok: false, reason: BOX_LIMIT_REASON };
  oven.baking = { productId, unitCostCents: bakeUnitCents(game, productId), left: BAKE_SECONDS };
  game.applyMoney('baking', -cost);
  return { ok: true };
}

/** Готовая коробка из печи; печь свободна. */
export function takeBaked(oven) {
  const box = oven.ready;
  delete oven.ready;
  return box;
}

/** Печи работают, когда работают сотрудники: и до открытия, и после 22:00. */
export function updateBakery(dt, game) {
  if (game.day.phase !== 'open' && game.day.phase !== 'closed') return;
  for (const oven of game.scenes.get(SCENE_ID.BAKERY).objects) {
    if (!oven.baking) continue;
    oven.baking.left -= dt;
    if (oven.baking.left > 0) continue;
    const { productId, unitCostCents } = oven.baking;
    delete oven.baking;
    oven.ready = createBox(game.objectIds, { productId, count: BAKE_BATCH, unitCostCents });
    game.stats.baked += BAKE_BATCH;
    // Пекарь заберёт сам.
    if (game.staff.countRole('baker') === 0) game.notifications.push(`Испеклось: ${getProduct(productId).name}`, 'success');
  }
}
