// Товар в коробках и на полках: партии с себестоимостью (docs/04, docs/07 §8: FIFO).
// Чистая логика без DOM и Canvas.
//
// Партия: { count, unitCostCents }. Сначала расходуются самые старые партии (начало массива).

import { SHELF_SLOT_CAPACITY } from '../world/equipment-catalog.js';
import { canSellOn } from '../data/products.js';
import { dropItem } from './floor-items.js';
import { createGoods } from '../security/theft.js';

/** Вместимость коробки, единиц товара (решение пользователя 2026-12-07). */
export const BOX_CAPACITY = 32;

/** Сбор при удержании E: сначала по 1, после 2 секунд — по 2 (решение пользователя). */
export const DOUBLE_AFTER_SECONDS = 2;
/** Интервал между переносами, с (решение пользователя 2026-12-07). */
export const TRANSFER_INTERVAL_SECONDS = 0.25;

export function totalCount(batches) {
  return batches.reduce((sum, b) => sum + b.count, 0);
}

/** Забирает n единиц из начала (FIFO). Возвращает взятые партии. */
export function takeFifo(batches, n) {
  const taken = [];
  let left = n;
  while (left > 0 && batches.length > 0) {
    const first = batches[0];
    const part = Math.min(first.count, left);
    taken.push({ count: part, unitCostCents: first.unitCostCents });
    first.count -= part;
    left -= part;
    if (first.count === 0) batches.shift();
  }
  return taken;
}

/** Добавляет партии в конец, сливая с последней при той же цене. */
export function appendBatches(batches, added) {
  for (const b of added) {
    const last = batches[batches.length - 1];
    if (last && last.unitCostCents === b.unitCostCents) last.count += b.count;
    else batches.push({ ...b });
  }
}

/** Синхронизирует count и productId контейнера (коробки или слота) с его партиями. */
function sync(container) {
  // Товар без партий — ошибка данных: пересчёт по партиям молча обнулил бы его (товар пропал бы).
  if (!container.batches && container.count > 0) throw new Error(`Товар без партий: ${container.productId} × ${container.count}`);
  container.batches ??= [];
  container.count = totalCount(container.batches);
}

/**
 * Темп перекладывания при удержании кнопки. firstDelay — когда первый перенос (0 — сразу).
 */
export class TransferTimer {
  constructor(firstDelay = 0) {
    this.elapsed = 0;
    this.nextAt = firstDelay;
    this.moved = 0;
  }

  /** @returns {number} сколько единиц перенести на этом шаге (0, 1, 2…) */
  step(dt) {
    this.elapsed += dt;
    let units = 0;
    while (this.elapsed >= this.nextAt) {
      units += this.nextAt >= DOUBLE_AFTER_SECONDS ? 2 : 1;
      this.nextAt += TRANSFER_INTERVAL_SECONDS;
    }
    return units;
  }
}

// ---------- Работа с выбранным слотом (выбор слота игроком, решение пользователя 2026-12-07) ----------

/**
 * Вместимость слота — параметр capacity (game.slotCapacity): она растёт с улучшением «Вместительные полки».
 * Можно ли выложить коробку в слот: тот же товар или пустой слот, есть место, товар подходит стеллажу.
 */
export function canStockSlot(shelf, index, box, capacity = SHELF_SLOT_CAPACITY) {
  const slot = shelf.slots?.[index];
  if (!slot || !box || box.count === 0) return false;
  if (!canSellOn(box.productId, shelf.type)) return false;
  if (slot.count >= capacity) return false;
  return slot.count === 0 || slot.productId === box.productId;
}

/** Можно ли забрать из слота в коробку: в слоте есть товар, в коробке место и тот же товар (или пусто). */
export function canTakeSlot(shelf, index, box) {
  const slot = shelf.slots?.[index];
  if (!slot || !box || box.kind !== 'box' || slot.count === 0) return false;
  if (box.count >= BOX_CAPACITY) return false;
  return box.count === 0 || box.productId === slot.productId;
}

/** Выкладывает в слот всё, что помещается. Возвращает число единиц. */
export function stockToSlot(shelf, index, box, capacity = SHELF_SLOT_CAPACITY) {
  if (!canStockSlot(shelf, index, box, capacity)) return 0;
  const slot = shelf.slots[index];
  sync(slot);
  sync(box);
  const amount = Math.min(box.count, capacity - slot.count);
  appendBatches(slot.batches, takeFifo(box.batches, amount));
  slot.productId = box.productId;
  // Ассортимент слота: что в нём продаётся. Продажа до нуля его не сбрасывает — продавец пополнит тем же.
  slot.assignedProductId = box.productId;
  sync(slot);
  sync(box);
  if (box.count === 0) box.productId = null;
  return amount;
}

/**
 * Списывает со слота до n единиц по FIFO (продажа покупателю, docs/04 §3).
 * @returns {{ count: number, unitCostCents: number }[]} списанные партии
 */
export function removeFromSlot(shelf, index, n) {
  const slot = shelf.slots?.[index];
  if (!slot || !Number.isInteger(n) || n <= 0) return [];
  sync(slot);
  const taken = takeFifo(slot.batches, Math.min(n, slot.count));
  sync(slot);
  if (slot.count === 0) slot.productId = null;
  return taken;
}

/** Забирает из слота до n единиц. Возвращает число единиц. */
export function takeFromSlot(shelf, index, box, n) {
  if (!canTakeSlot(shelf, index, box)) return 0;
  const slot = shelf.slots[index];
  sync(slot);
  sync(box);
  const amount = Math.min(n, slot.count, BOX_CAPACITY - box.count);
  appendBatches(box.batches, takeFifo(slot.batches, amount));
  box.productId = slot.productId;
  sync(slot);
  sync(box);
  // Слот опустел — товар ушёл, но ассортимент остаётся: полка помнит товар, продавец её пополнит
  // (пользователь 2026-12-07: и когда игрок сам забрал всё). Другой товар можно поставить поверх.
  if (slot.count === 0) slot.productId = null;
  return amount;
}

/** Куда вернуть единицу товара: к тому же товару, на полку с этим ассортиментом, на пустую; null — места нет. */
export function returnSlot(game, productId) {
  const capacity = game.slotCapacity;
  const shelves = game.hall.objects.filter((o) => o.slots && canSellOn(productId, o.type));
  const find = (test) => {
    for (const shelf of shelves) {
      const index = shelf.slots.findIndex((s) => s.count < capacity && test(s));
      if (index >= 0) return { shelf, index };
    }
    return null;
  };
  return find((s) => s.count > 0 && s.productId === productId)
    ?? find((s) => s.count === 0 && s.assignedProductId === productId)
    ?? find((s) => s.count === 0 && !s.assignedProductId);
}

/** Одна единица на полку, со своей себестоимостью. @returns {{ shelf: object, index: number } | null} куда; null — места нет */
function returnUnit(game, { productId, unitCostCents }) {
  const place = returnSlot(game, productId);
  if (!place) return null;
  const slot = place.shelf.slots[place.index];
  slot.productId = productId;
  slot.assignedProductId ??= productId;
  slot.count += 1;
  const last = slot.batches[slot.batches.length - 1];
  if (last && last.unitCostCents === unitCostCents) last.count += 1;
  else slot.batches.push({ count: 1, unitCostCents });
  return place;
}

/**
 * Подбор брошенного вором товара (пользователь 2026-12-24): он возвращается на полку. Нет места — остаётся на полу.
 * @returns {boolean} вернулся
 */
export function returnGoods(game, scene, item) {
  const place = returnUnit(game, item);
  if (!place) return false;
  scene.items.splice(scene.items.indexOf(item), 1);
  game.popups.push({ sceneId: game.hall.id, objectId: place.shelf.id, slot: place.index, text: '+1', remaining: 1 });
  return true;
}

/** Неоплаченный товар — на полки; нет места — на пол у входа. */
export function returnToShelves(game, goods) {
  const { hall } = game;
  for (const unit of goods) {
    if (returnUnit(game, unit)) continue;
    const [col, row] = hall.customerRoutes?.spawn ?? [1, 1];
    dropItem(hall, createGoods(game.objectIds, unit.productId, unit.unitCostCents), (col + 0.5) * 32, (row - 1) * 32);
  }
}
