//! Переносимые предметы: коробки, брошенный товар, швабра; товар партиями (FIFO); полки и складские места.
//! Клиент: items/floor-items.js, stock.js, rack.js.

use std::collections::HashMap;

use super::catalog::{can_sell_on, Product};
use super::math::{hypot, round};
use super::world::{SceneId, tile_of, Id, Object, ObjectIds, Scene, Slot, Tile, TILE};
use super::{Game, HALL};

/// Вместимость коробки, единиц товара.
pub const BOX_CAPACITY: i64 = 32;
/// Мест на складском стеллаже: 4 ряда по 3.
pub const RACK_CELLS: usize = 12;
pub const RACK_COLUMNS: usize = 3;
/// Награда за пустую коробку в мусорке.
pub const EMPTY_BOX_REWARD_CENTS: i64 = 8_00;

/// Смещение предметов в одной точке, px.
const STACK_OFFSET: f64 = 3.0;
/// Ближе этого предметы лежат «в одной точке», px.
const SAME_POINT_DISTANCE: f64 = 8.0;
/// Ближе этого — одна стопка: виден и подбирается только верхний.
const COVER_DISTANCE: f64 = SAME_POINT_DISTANCE + STACK_OFFSET * 4.0;

#[derive(Clone, Debug, PartialEq)]
pub struct Batch {
    pub count: i64,
    pub unit_cost: i64,
}

#[derive(Clone)]
pub enum ItemKind {
    /// Коробка с товаром одного вида (или пустая).
    Box { product: Option<Product>, count: i64, batches: Vec<Batch> },
    /// Одна единица товара, брошенная вором.
    Goods { product: Product, unit_cost: i64 },
    Mop,
}

#[derive(Clone)]
pub struct Item {
    pub id: Id,
    pub kind: ItemKind,
    pub x: f64,
    pub y: f64,
    /// Порядок сброса: больше — выше в стопке.
    pub order: i64,
}

impl Item {
    pub fn new(ids: &mut ObjectIds, kind: ItemKind) -> Item {
        Item { id: ids.create(), kind, x: 0.0, y: 0.0, order: 0 }
    }

    pub fn full_box(ids: &mut ObjectIds, product: Product, unit_cost: i64) -> Item {
        let batches = vec![Batch { count: BOX_CAPACITY, unit_cost }];
        Item::new(ids, ItemKind::Box { product: Some(product), count: BOX_CAPACITY, batches })
    }

    pub fn empty_box(ids: &mut ObjectIds) -> Item {
        Item::new(ids, ItemKind::Box { product: None, count: 0, batches: Vec::new() })
    }

    pub fn is_box(&self) -> bool {
        matches!(self.kind, ItemKind::Box { .. })
    }
    pub fn is_goods(&self) -> bool {
        matches!(self.kind, ItemKind::Goods { .. })
    }
    pub fn is_mop(&self) -> bool {
        matches!(self.kind, ItemKind::Mop)
    }

    /// Сколько товара в коробке; None — это не коробка.
    pub fn box_count(&self) -> Option<i64> {
        match self.kind {
            ItemKind::Box { count, .. } => Some(count),
            _ => None,
        }
    }

    pub fn box_product(&self) -> Option<Product> {
        match self.kind {
            ItemKind::Box { product, .. } => product,
            _ => None,
        }
    }

    pub fn has_product(&self, wanted: Product) -> bool {
        matches!(self.kind, ItemKind::Box { product, count, .. } if product == Some(wanted) && count > 0)
    }

    pub fn tile(&self) -> Tile {
        tile_of(self.x, self.y)
    }
}

// ---------- пол ----------

impl Scene {
    /// Кладёт предмет на пол; в одной точке предметы слегка смещаются, последний — сверху.
    pub fn drop_item(&mut self, mut item: Item, x: f64, y: f64) {
        self.item_order += 1;
        let under = self.items.iter().filter(|o| hypot(o.x - x, o.y - y) <= SAME_POINT_DISTANCE).count() as f64;
        item.x = round(x + under * STACK_OFFSET);
        item.y = round(y - under * STACK_OFFSET);
        item.order = self.item_order;
        self.items.push(item);
    }

    pub fn take_item(&mut self, id: &str) -> Option<Item> {
        let index = self.items.iter().position(|o| &*o.id == id)?;
        Some(self.items.remove(index))
    }

    /// Верхние предметы стопок: только их видно и можно подобрать.
    pub fn top_items(&self) -> Vec<&Item> {
        let mut items: Vec<&Item> = self.items.iter().collect();
        items.sort_by_key(|item| std::cmp::Reverse(item.order));
        // Накрывающий предмет лежит в своей или соседней ячейке сетки со стороной COVER_DISTANCE.
        let mut grid: HashMap<(i64, i64), Vec<&Item>> = HashMap::new();
        let cell = |v: f64| (v / COVER_DISTANCE).floor() as i64;
        items.retain(|item| {
            let (cx, cy) = (cell(item.x), cell(item.y));
            let covered = (-1..=1).flat_map(|dx| (-1..=1).map(move |dy| (cx + dx, cy + dy))).any(|key| {
                grid.get(&key).is_some_and(|tops| tops.iter().any(|t| hypot(t.x - item.x, t.y - item.y) <= COVER_DISTANCE))
            });
            if !covered {
                grid.entry((cx, cy)).or_default().push(item);
            }
            !covered
        });
        items
    }
}

// ---------- партии ----------

pub fn total_count(batches: &[Batch]) -> i64 {
    batches.iter().map(|b| b.count).sum()
}

/// Забирает n единиц из начала (FIFO).
fn take_fifo(batches: &mut Vec<Batch>, n: i64) -> Vec<Batch> {
    let mut taken = Vec::new();
    let mut left = n;
    while left > 0 && !batches.is_empty() {
        let first = &mut batches[0];
        let part = first.count.min(left);
        taken.push(Batch { count: part, unit_cost: first.unit_cost });
        first.count -= part;
        left -= part;
        if first.count == 0 {
            batches.remove(0);
        }
    }
    taken
}

/// Добавляет партии в конец, сливая с последней при той же цене.
pub fn append_batches(batches: &mut Vec<Batch>, added: Vec<Batch>) {
    for b in added {
        match batches.last_mut() {
            Some(last) if last.unit_cost == b.unit_cost => last.count += b.count,
            _ => batches.push(b),
        }
    }
}

// ---------- полки ----------

/// Можно ли выложить коробку в слот: тот же товар или пустой слот, есть место (capacity — `Game::slot_capacity`),
/// товар подходит стеллажу.
pub fn can_stock(shelf: &Object, index: usize, item: &Item, capacity: i64) -> bool {
    let (Some(slot), ItemKind::Box { product, count, .. }) = (shelf.slots.get(index), &item.kind) else { return false };
    let fits = product.is_some_and(|p| can_sell_on(p, shelf.equip));
    *count > 0 && fits && slot.has_room(capacity) && (slot.count == 0 || slot.product == *product)
}

/// Можно ли забрать из слота в коробку: в коробке есть место, товар тот же (или она пуста).
pub fn can_take(shelf: &Object, index: usize, item: &Item) -> bool {
    let (Some(slot), ItemKind::Box { product, count, .. }) = (shelf.slots.get(index), &item.kind) else { return false };
    slot.count > 0 && *count < BOX_CAPACITY && (*count == 0 || *product == slot.product)
}

/// Выкладывает в слот всё, что помещается. Возвращает число единиц.
pub fn stock_to_slot(shelf: &mut Object, index: usize, item: &mut Item, capacity: i64) -> i64 {
    if !can_stock(shelf, index, item, capacity) {
        return 0;
    }
    let ItemKind::Box { product, count, batches } = &mut item.kind else { return 0 };
    let slot = &mut shelf.slots[index];
    let amount = (*count).min(capacity - slot.count);
    append_batches(&mut slot.batches, take_fifo(batches, amount));
    slot.product = *product;
    slot.assigned = *product;
    slot.count = total_count(&slot.batches);
    *count = total_count(batches);
    if *count == 0 {
        *product = None;
    }
    amount
}

/// Забирает из слота в коробку до n единиц. Ассортимент полки остаётся.
pub fn take_from_slot(shelf: &mut Object, index: usize, item: &mut Item, n: i64) -> i64 {
    if !can_take(shelf, index, item) {
        return 0;
    }
    let ItemKind::Box { product, count, batches } = &mut item.kind else { return 0 };
    let slot = &mut shelf.slots[index];
    let amount = n.min(slot.count).min(BOX_CAPACITY - *count);
    append_batches(batches, take_fifo(&mut slot.batches, amount));
    *product = slot.product;
    *count = total_count(batches);
    slot.count = total_count(&slot.batches);
    if slot.count == 0 {
        slot.product = None;
    }
    amount
}

impl Slot {
    /// Снимает с полки одну единицу (покупатель, вор): товар и его себестоимость.
    pub fn take_unit(&mut self) -> Option<Unit> {
        let product = self.product?;
        let batch = take_fifo(&mut self.batches, 1).pop()?;
        self.count = total_count(&self.batches);
        if self.count == 0 {
            self.product = None;
        }
        Some(Unit { product, unit_cost: batch.unit_cost })
    }
}

/// Единица товара в корзине покупателя или в руках вора.
#[derive(Clone)]
pub struct Unit {
    pub product: Product,
    pub unit_cost: i64,
}

impl Game {
    /// Куда вернуть единицу товара: к тому же товару, на полку с этим ассортиментом, на пустую; None — места нет.
    /// Номера оборудования и слота.
    pub(super) fn return_slot(&self, product: Product) -> Option<(usize, usize)> {
        let capacity = self.slot_capacity();
        let own = Some(product);
        // Чем меньше, тем лучше подходит полка; None — не подходит.
        let rank = |slot: &Slot| match (slot.count > 0, slot.product == own, slot.assigned) {
            (true, true, _) if slot.has_room(capacity) => Some(0),
            (false, _, assigned) if assigned == own => Some(1),
            (false, _, None) => Some(2),
            _ => None,
        };
        let shelves = self.scenes[HALL].objects.iter().enumerate().filter(|(_, o)| can_sell_on(product, o.equip));
        let slots = shelves.flat_map(|(o, object)| object.slots.iter().enumerate().map(move |(s, slot)| ((o, s), slot)));
        slots.filter_map(|(place, slot)| Some((rank(slot)?, place))).min_by_key(|(rank, _)| *rank).map(|(_, place)| place)
    }

    /// Одна единица на полку, со своей себестоимостью. Куда; None — места нет.
    fn return_unit(&mut self, unit: &Unit) -> Option<(usize, usize)> {
        let (object, index) = self.return_slot(unit.product)?;
        let slot = &mut self.scenes[HALL].objects[object].slots[index];
        slot.product = Some(unit.product);
        slot.assigned = slot.assigned.or(slot.product);
        slot.count += 1;
        append_batches(&mut slot.batches, vec![Batch { count: 1, unit_cost: unit.unit_cost }]);
        Some((object, index))
    }

    /// Подбор брошенного вором товара: он возвращается на полку. Нет места — остаётся на полу, false.
    pub(super) fn return_goods(&mut self, scene: SceneId, id: &Id) -> bool {
        let items = &self.scenes[scene as usize].items;
        let Some(at) = items.iter().position(|it| it.id == *id) else { return false };
        let ItemKind::Goods { product, unit_cost } = items[at].kind else { return false };
        let Some((object, slot)) = self.return_unit(&Unit { product, unit_cost }) else { return false };
        self.scenes[scene as usize].items.remove(at);
        let shelf = self.scenes[HALL].objects[object].id.clone();
        self.popup(SceneId::Hall, &shelf, slot, "+1".into());
        true
    }

    /// Неоплаченный товар — на полки; нет места — на пол у входа.
    pub(super) fn return_to_shelves(&mut self, unit: Unit) {
        if self.return_unit(&unit).is_none() {
            let hall = &mut self.scenes[HALL];
            let goods = Item::new(&mut self.ids, ItemKind::Goods { product: unit.product, unit_cost: unit.unit_cost });
            let spawn = hall.customer_spawn();
            hall.drop_item(goods, (f64::from(spawn.col) + 0.5) * TILE, f64::from(spawn.row - 1) * TILE);
        }
    }

    /// Все коробки: на полу, на складских стеллажах, в печах и в руках.
    pub(super) fn boxes_in_world(&self) -> i64 {
        self.all_items().filter(|it| it.is_box()).count() as i64
    }

    /// Есть ли где-нибудь коробка с товаром.
    pub(super) fn has_full_box(&self) -> bool {
        self.all_items().any(|it| it.box_count().is_some_and(|n| n > 0))
    }

    /// Все предметы: на полу, на стеллажах, в печах и в руках.
    fn all_items(&self) -> impl Iterator<Item = &Item> {
        let floor = self.scenes.iter().flat_map(|s| &s.items);
        let stored = self.scenes.iter().flat_map(|s| &s.objects).flat_map(|o| o.cells.iter().flatten().chain(&o.ready));
        let players = self.sessions.iter().filter_map(|s| s.carrying.as_ref());
        let staff = self.staff.members.iter().filter_map(|m| m.carrying.as_ref());
        floor.chain(stored).chain(players).chain(staff)
    }
}

// ---------- темп перекладывания ----------

/// Сбор при удержании: сначала по 1, после 2 секунд — по 2.
#[derive(Clone, Default)]
pub struct TransferTimer {
    elapsed: f64,
    next_at: f64,
}

impl TransferTimer {
    /// Сколько единиц перенести на этом шаге.
    pub fn step(&mut self, dt: f64) -> i64 {
        self.elapsed += dt;
        let mut units = 0;
        while self.elapsed >= self.next_at {
            units += if self.next_at >= 2.0 { 2 } else { 1 };
            self.next_at += 0.25;
        }
        units
    }
}

#[cfg(test)]
mod tests {
    use super::super::catalog::Equip;
    use super::*;

    #[test]
    fn stock_and_take_keep_batches() {
        let mut ids = ObjectIds { next: 1 };
        let mut shelf = Object::new("s".into(), Equip::ShelfSmall, 3, 3);
        let mut item = Item::full_box(&mut ids, Product(0), 100);
        assert_eq!(stock_to_slot(&mut shelf, 0, &mut item, 16), 16);
        assert_eq!(stock_to_slot(&mut shelf, 1, &mut item, 16), 16);
        assert_eq!((item.box_count(), item.box_product()), (Some(0), None));

        shelf.slots[0].take_unit();
        shelf.slots[0].batches.push(Batch { count: 1, unit_cost: 105 });
        shelf.slots[0].count += 1;
        assert_eq!(take_from_slot(&mut shelf, 0, &mut item, 99), 16);
        let ItemKind::Box { batches, .. } = &item.kind else { panic!() };
        assert_eq!(*batches, [Batch { count: 15, unit_cost: 100 }, Batch { count: 1, unit_cost: 105 }]);
        assert_eq!((shelf.slots[0].product, shelf.slots[0].assigned), (None, Some(Product(0))));
    }
}
