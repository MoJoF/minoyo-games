//! Каталоги: товары и оборудование. Те же данные — client/src/game/data/products.js и world/equipment-catalog.js.

use super::world::SceneId;

// ---------- товары ----------

pub struct ProductInfo {
    pub id: &'static str,
    pub name: &'static str,
    pub price: i64,
}

const fn p(id: &'static str, name: &'static str, price: i64) -> ProductInfo {
    ProductInfo { id, name, price }
}

/// Начальные закупочные цены — в центах. Категория пока одна: всё продаётся на обычных и настенных стеллажах.
pub const PRODUCTS: [ProductInfo; 22] = [
    p("bread", "Хлеб", 100),
    p("rice", "Рис", 150),
    p("butter", "Масло сливочное", 250),
    p("salt", "Соль", 50),
    p("baking-soda", "Сода", 80),
    p("pearl-barley", "Перловая крупа", 100),
    p("mayonnaise", "Майонез", 180),
    p("apple-juice", "Яблочный сок", 160),
    p("tuna-pate", "Паштет из тунца", 220),
    p("eggs", "Яйца", 200),
    p("corn-flakes", "Хлопья кукурузные", 240),
    p("buckwheat", "Гречка", 140),
    p("pasta", "Макароны", 120),
    p("sunflower-oil", "Подсолнечное масло", 260),
    p("sugar", "Сахар", 110),
    p("margarine", "Маргарин", 130),
    p("egg-noodles", "Яичная лапша", 150),
    p("ketchup", "Кетчуп", 170),
    p("bbq-sauce", "Соус барбекю", 210),
    p("mustard", "Горчица", 120),
    p("honey-flakes", "Медовые хлопья", 280),
    p("chocolate-flakes", "Шоколадные хлопья", 300),
];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct Product(pub u8);

impl Product {
    pub fn parse(id: &str) -> Option<Product> {
        PRODUCTS.iter().position(|p| p.id == id).map(|i| Product(i as u8))
    }
    pub fn all() -> impl Iterator<Item = Product> {
        (0..PRODUCTS.len() as u8).map(Product)
    }
    pub fn id(self) -> &'static str {
        PRODUCTS[self.0 as usize].id
    }
    pub fn name(self) -> &'static str {
        PRODUCTS[self.0 as usize].name
    }
}

/// Можно ли продавать товар на оборудовании этого типа (сейчас одинаково для всех товаров).
pub fn can_sell_on(equip: Equip) -> bool {
    matches!(equip, Equip::ShelfSmall | Equip::WallShelf)
}

// ---------- оборудование ----------

/// Вместимость одного слота стеллажа.
pub const SHELF_SLOT_CAPACITY: i64 = 16;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Equip {
    ShelfSmall,
    WallShelf,
    WarehouseRack,
    Checkout,
    StorageUnit,
    CoffeeMachine,
    MeatFridge,
    MeatSemiFridge,
    FrozenFridge,
    VideoCamera,
    VegRackScales,
    VegBasket,
    AntiTheftGate,
    ComputerDesk,
    TrashCan,
    Mailbox,
}

pub struct EquipInfo {
    pub equip: Equip,
    pub id: &'static str,
    /// Ширина в клетках; в глубину всё оборудование — одна клетка.
    pub cols: i32,
    /// Цена в долларах; None — не продаётся в каталоге.
    pub cost: Option<i64>,
    /// Где можно ставить; пусто — где угодно.
    pub zones: &'static [SceneId],
    pub slot_count: usize,
    /// Нельзя двигать и продавать.
    pub fixed: bool,
    pub sellable: bool,
    /// Вешается только на стену.
    pub on_wall: bool,
    pub against_wall: bool,
    pub passable: bool,
    pub on_sidewalk: bool,
}

const BASE: EquipInfo = EquipInfo {
    equip: Equip::StorageUnit,
    id: "",
    cols: 1,
    cost: None,
    zones: &[],
    slot_count: 0,
    fixed: false,
    sellable: true,
    on_wall: false,
    against_wall: false,
    passable: false,
    on_sidewalk: false,
};
const HALL: &[SceneId] = &[SceneId::Hall];

pub static EQUIPMENT: [EquipInfo; 16] = [
    EquipInfo { equip: Equip::ShelfSmall, id: "shelf-small", cols: 3, cost: Some(200), zones: HALL, slot_count: 6, against_wall: true, ..BASE },
    EquipInfo { equip: Equip::WallShelf, id: "wall-shelf", cols: 3, cost: Some(200), zones: HALL, slot_count: 6, on_wall: true, ..BASE },
    EquipInfo { equip: Equip::WarehouseRack, id: "warehouse-rack", cols: 3, cost: Some(300), zones: &[SceneId::Warehouse], against_wall: true, ..BASE },
    EquipInfo { equip: Equip::Checkout, id: "checkout", cols: 4, cost: Some(3000), zones: HALL, ..BASE },
    EquipInfo { equip: Equip::StorageUnit, id: "storage-unit", cols: 2, cost: Some(1000), ..BASE },
    EquipInfo { equip: Equip::CoffeeMachine, id: "coffee-machine", cols: 2, cost: Some(10000), ..BASE },
    EquipInfo { equip: Equip::MeatFridge, id: "meat-fridge", cols: 3, cost: Some(1000), ..BASE },
    EquipInfo { equip: Equip::MeatSemiFridge, id: "meat-semi-fridge", cols: 3, cost: Some(1000), ..BASE },
    EquipInfo { equip: Equip::FrozenFridge, id: "frozen-fridge", cols: 3, cost: Some(500), ..BASE },
    EquipInfo { equip: Equip::VideoCamera, id: "video-camera", cost: Some(500), ..BASE },
    EquipInfo { equip: Equip::VegRackScales, id: "veg-rack-scales", cols: 5, cost: Some(1200), zones: HALL, slot_count: 12, ..BASE },
    EquipInfo { equip: Equip::VegBasket, id: "veg-basket", cost: Some(100), zones: HALL, slot_count: 1, ..BASE },
    EquipInfo { equip: Equip::AntiTheftGate, id: "anti-theft-gate", zones: HALL, fixed: true, passable: true, ..BASE },
    EquipInfo { equip: Equip::ComputerDesk, id: "computer-desk", cols: 2, fixed: true, ..BASE },
    EquipInfo { equip: Equip::TrashCan, id: "trash-can", zones: HALL, sellable: false, ..BASE },
    EquipInfo { equip: Equip::Mailbox, id: "mailbox", zones: HALL, fixed: true, on_sidewalk: true, ..BASE },
];

impl Equip {
    pub fn parse(id: &str) -> Option<Equip> {
        EQUIPMENT.iter().find(|e| e.id == id).map(|e| e.equip)
    }

    pub fn info(self) -> &'static EquipInfo {
        &EQUIPMENT[self as usize]
    }

    pub fn id(self) -> &'static str {
        self.info().id
    }

    pub fn has_cells(self) -> bool {
        self == Equip::WarehouseRack
    }

    pub fn cost_cents(self) -> Option<i64> {
        self.info().cost.map(|dollars| dollars * 100)
    }

    /// Цена продажи: 75% первоначальной стоимости.
    pub fn sell_cents(self) -> Option<i64> {
        self.info().cost.map(|dollars| dollars * 75)
    }
}

/// Касса: клетка кассира (за кассой, у стула) — смещение от опорной клетки.
pub const CASHIER_SPOT: (i32, i32) = (2, -1);
/// Касса: клетка обслуживаемого покупателя.
pub const CUSTOMER_SPOT: (i32, i32) = (2, 1);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_order_matches_enum() {
        for e in &EQUIPMENT {
            assert_eq!(e.equip.id(), e.id);
        }
    }
}
