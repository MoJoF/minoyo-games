//! Каталоги: товары и оборудование. Те же данные — client/src/game/data/products.js и world/equipment-catalog.js.

use super::rooms::Room;
use super::world::SceneId;

// ---------- товары ----------

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ProductCategory {
    Regular,
    Vegetables,
    Dairy,
    Drinks,
    Meat,
    Frozen,
    Snacks,
    Household,
    /// Своя выпечка: её не заказывают, а пекут (rooms.rs).
    Bakery,
}

use ProductCategory::{Bakery, Dairy, Drinks, Frozen, Household, Meat, Regular, Snacks, Vegetables};

const SHELVES: &[Equip] = &[Equip::ShelfSmall, Equip::WallShelf];
const FRIDGE: &[Equip] = &[Equip::MeatFridge];

/// Категории: ID, название и оборудование, на котором они продаются. Порядок — как в клиенте.
const PRODUCT_CATEGORIES: [(ProductCategory, &str, &str, &[Equip]); 9] = [
    (Regular, "regular", "Продукты", SHELVES),
    (Vegetables, "vegetables", "Овощи и фрукты", &[Equip::VegRackScales, Equip::VegBasket]),
    (Dairy, "dairy", "Молочное", FRIDGE),
    (Drinks, "drinks", "Напитки", FRIDGE),
    (Meat, "meat", "Мясо и рыба", &[Equip::MeatFridge, Equip::MeatSemiFridge]),
    (Frozen, "frozen", "Заморозка", &[Equip::FrozenFridge]),
    (Snacks, "snacks", "Сладости и снеки", SHELVES),
    (Household, "household", "Для дома", SHELVES),
    (Bakery, "bakery", "Выпечка", &[Equip::BakeryCase]),
];

impl ProductCategory {
    pub const COUNT: usize = PRODUCT_CATEGORIES.len();

    pub fn all() -> impl Iterator<Item = ProductCategory> {
        PRODUCT_CATEGORIES.iter().map(|c| c.0)
    }
    /// Что привозит поставщик.
    pub fn supplied() -> impl Iterator<Item = ProductCategory> {
        ProductCategory::all().filter(|c| *c != Bakery)
    }
    pub fn parse(id: &str) -> Option<ProductCategory> {
        PRODUCT_CATEGORIES.iter().find(|c| c.1 == id).map(|c| c.0)
    }
    pub fn id(self) -> &'static str {
        PRODUCT_CATEGORIES[self as usize].1
    }
    pub fn name(self) -> &'static str {
        PRODUCT_CATEGORIES[self as usize].2
    }
}

pub struct ProductInfo {
    pub id: &'static str,
    pub name: &'static str,
    pub price: i64,
    pub category: ProductCategory,
}

const fn p(id: &'static str, name: &'static str, price: i64, category: ProductCategory) -> ProductInfo {
    ProductInfo { id, name, price, category }
}

/// Начальные закупочные цены — в центах.
pub const PRODUCTS: [ProductInfo; 76] = [
    p("bread", "Хлеб", 100, Regular),
    p("rice", "Рис", 150, Regular),
    p("butter", "Масло сливочное", 250, Regular),
    p("salt", "Соль", 50, Regular),
    p("baking-soda", "Сода", 80, Regular),
    p("pearl-barley", "Перловая крупа", 100, Regular),
    p("mayonnaise", "Майонез", 180, Regular),
    p("apple-juice", "Яблочный сок", 160, Regular),
    p("tuna-pate", "Паштет из тунца", 220, Regular),
    p("eggs", "Яйца", 200, Regular),
    p("corn-flakes", "Хлопья кукурузные", 240, Regular),
    p("buckwheat", "Гречка", 140, Regular),
    p("pasta", "Макароны", 120, Regular),
    p("sunflower-oil", "Подсолнечное масло", 260, Regular),
    p("sugar", "Сахар", 110, Regular),
    p("margarine", "Маргарин", 130, Regular),
    p("egg-noodles", "Яичная лапша", 150, Regular),
    p("ketchup", "Кетчуп", 170, Regular),
    p("bbq-sauce", "Соус барбекю", 210, Regular),
    p("mustard", "Горчица", 120, Regular),
    p("honey-flakes", "Медовые хлопья", 280, Regular),
    p("chocolate-flakes", "Шоколадные хлопья", 300, Regular),
    p("tomatoes", "Помидоры", 180, Vegetables),
    p("cucumbers", "Огурцы", 150, Vegetables),
    p("potatoes", "Картофель", 70, Vegetables),
    p("carrots", "Морковь", 80, Vegetables),
    p("onions", "Лук", 60, Vegetables),
    p("cabbage", "Капуста", 90, Vegetables),
    p("apples", "Яблоки", 140, Vegetables),
    p("bananas", "Бананы", 160, Vegetables),
    p("oranges", "Апельсины", 190, Vegetables),
    p("lemons", "Лимоны", 170, Vegetables),
    p("grapes", "Виноград", 320, Vegetables),
    p("watermelon", "Арбуз", 380, Vegetables),
    p("milk", "Молоко", 140, Dairy),
    p("kefir", "Кефир", 130, Dairy),
    p("yogurt", "Йогурт", 110, Dairy),
    p("cheese", "Сыр", 420, Dairy),
    p("cottage-cheese", "Творог", 230, Dairy),
    p("sour-cream", "Сметана", 170, Dairy),
    p("water", "Вода", 70, Drinks),
    p("cola", "Кола", 150, Drinks),
    p("lemonade", "Лимонад", 160, Drinks),
    p("orange-juice", "Апельсиновый сок", 210, Drinks),
    p("iced-tea", "Холодный чай", 170, Drinks),
    p("energy-drink", "Энергетик", 240, Drinks),
    p("sausages", "Сосиски", 350, Meat),
    p("salami", "Колбаса", 480, Meat),
    p("chicken", "Курица", 520, Meat),
    p("minced-meat", "Фарш", 460, Meat),
    p("steak", "Стейк", 780, Meat),
    p("salmon", "Лосось", 920, Meat),
    p("dumplings", "Пельмени", 380, Frozen),
    p("ice-cream", "Мороженое", 130, Frozen),
    p("pizza", "Пицца", 450, Frozen),
    p("fish-sticks", "Рыбные палочки", 340, Frozen),
    p("frozen-berries", "Ягоды", 410, Frozen),
    p("french-fries", "Картофель фри", 260, Frozen),
    p("chocolate", "Шоколад", 190, Snacks),
    p("cookies", "Печенье", 170, Snacks),
    p("candies", "Конфеты", 280, Snacks),
    p("chips", "Чипсы", 230, Snacks),
    p("nuts", "Орехи", 360, Snacks),
    p("gingerbread", "Пряники", 150, Snacks),
    p("toilet-paper", "Туалетная бумага", 220, Household),
    p("soap", "Мыло", 90, Household),
    p("shampoo", "Шампунь", 340, Household),
    p("toothpaste", "Зубная паста", 210, Household),
    p("washing-powder", "Стиральный порошок", 520, Household),
    p("dish-soap", "Средство для посуды", 190, Household),
    p("baguette", "Багет", 180, Bakery),
    p("croissant", "Круассан", 240, Bakery),
    p("cinnamon-roll", "Булочка с корицей", 260, Bakery),
    p("meat-pie", "Пирожок с мясом", 280, Bakery),
    p("donut", "Пончик", 210, Bakery),
    p("cake", "Торт", 890, Bakery),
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
    /// Что пекут в пекарне — в порядке выбора у печи.
    pub fn baked() -> impl Iterator<Item = Product> {
        Product::all().filter(|p| p.is_baked())
    }
    pub fn is_baked(self) -> bool {
        self.category() == Bakery
    }
    pub fn id(self) -> &'static str {
        PRODUCTS[self.0 as usize].id
    }
    pub fn name(self) -> &'static str {
        PRODUCTS[self.0 as usize].name
    }
    pub fn category(self) -> ProductCategory {
        PRODUCTS[self.0 as usize].category
    }
}

/// Можно ли продавать товар на оборудовании этого типа.
pub fn can_sell_on(product: Product, equip: Equip) -> bool {
    PRODUCT_CATEGORIES[product.category() as usize].3.contains(&equip)
}

// ---------- оборудование ----------

/// Вместимость одного слота по ступеням улучшения «Вместительные полки».
pub const SLOT_CAPACITY_STEPS: [i64; 4] = [16, 20, 24, 32];
/// Больше в слоте не бывает (проверка сохранения).
pub const MAX_SLOT_CAPACITY: i64 = 32;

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
    RobotVacuum,
    VegRackScales,
    VegBasket,
    BakeryCase,
    AntiTheftGate,
    ComputerDesk,
    TrashCan,
    Mailbox,
    Oven,
    CafeCounter,
    CafeTable,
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
    /// Слотов в одном ряду.
    pub slot_columns: usize,
    /// Больше стольких штук в магазине не купить; 0 — сколько угодно.
    pub limit: usize,
    /// Продаётся, когда открыто это помещение.
    pub room: Option<Room>,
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
    slot_columns: 2,
    limit: 0,
    room: None,
    fixed: false,
    sellable: true,
    on_wall: false,
    against_wall: false,
    passable: false,
    on_sidewalk: false,
};
const HALL: &[SceneId] = &[SceneId::Hall];

pub static EQUIPMENT: [EquipInfo; 21] = [
    EquipInfo { equip: Equip::ShelfSmall, id: "shelf-small", cols: 3, cost: Some(200), zones: HALL, slot_count: 6, against_wall: true, ..BASE },
    EquipInfo { equip: Equip::WallShelf, id: "wall-shelf", cols: 3, cost: Some(200), zones: HALL, slot_count: 6, on_wall: true, ..BASE },
    EquipInfo { equip: Equip::WarehouseRack, id: "warehouse-rack", cols: 3, cost: Some(300), zones: &[SceneId::Warehouse], against_wall: true, ..BASE },
    EquipInfo { equip: Equip::Checkout, id: "checkout", cols: 4, cost: Some(3000), zones: HALL, ..BASE },
    EquipInfo { equip: Equip::StorageUnit, id: "storage-unit", cols: 2, cost: Some(1000), ..BASE },
    EquipInfo { equip: Equip::CoffeeMachine, id: "coffee-machine", cols: 2, cost: Some(10000), zones: HALL, against_wall: true, limit: 1, ..BASE },
    EquipInfo { equip: Equip::MeatFridge, id: "meat-fridge", cols: 3, cost: Some(1000), zones: HALL, slot_count: 6, against_wall: true, ..BASE },
    EquipInfo { equip: Equip::MeatSemiFridge, id: "meat-semi-fridge", cols: 3, cost: Some(1000), zones: HALL, slot_columns: 3, slot_count: 6, against_wall: true, ..BASE },
    EquipInfo { equip: Equip::FrozenFridge, id: "frozen-fridge", cols: 3, cost: Some(500), zones: HALL, slot_columns: 3, slot_count: 6, against_wall: true, ..BASE },
    EquipInfo { equip: Equip::VideoCamera, id: "video-camera", cost: Some(500), zones: HALL, on_wall: true, limit: 3, ..BASE },
    EquipInfo { equip: Equip::RobotVacuum, id: "robot-vacuum", cost: Some(2000), zones: HALL, against_wall: true, passable: true, limit: 2, ..BASE },
    EquipInfo { equip: Equip::VegRackScales, id: "veg-rack-scales", cols: 5, cost: Some(1200), zones: HALL, slot_count: 12, slot_columns: 6, ..BASE },
    EquipInfo { equip: Equip::VegBasket, id: "veg-basket", cost: Some(100), zones: HALL, slot_count: 1, slot_columns: 1, ..BASE },
    EquipInfo { equip: Equip::BakeryCase, id: "bakery-case", cols: 3, cost: Some(900), zones: HALL, slot_columns: 3, slot_count: 6, against_wall: true, room: Some(Room::Bakery), ..BASE },
    EquipInfo { equip: Equip::AntiTheftGate, id: "anti-theft-gate", zones: HALL, fixed: true, passable: true, ..BASE },
    EquipInfo { equip: Equip::ComputerDesk, id: "computer-desk", cols: 2, fixed: true, ..BASE },
    EquipInfo { equip: Equip::TrashCan, id: "trash-can", zones: HALL, sellable: false, ..BASE },
    EquipInfo { equip: Equip::Mailbox, id: "mailbox", zones: HALL, fixed: true, on_sidewalk: true, ..BASE },
    EquipInfo { equip: Equip::Oven, id: "oven", cols: 2, zones: &[SceneId::Bakery], fixed: true, against_wall: true, ..BASE },
    EquipInfo { equip: Equip::CafeCounter, id: "cafe-counter", cols: 4, zones: &[SceneId::Cafe], fixed: true, ..BASE },
    EquipInfo { equip: Equip::CafeTable, id: "cafe-table", zones: &[SceneId::Cafe], fixed: true, ..BASE },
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

    /// Название для уведомлений (у того, что ломается).
    pub fn name(self) -> &'static str {
        match self {
            Equip::MeatFridge => "Холодильник",
            Equip::MeatSemiFridge => "Мясная витрина",
            Equip::FrozenFridge => "Морозильник",
            Equip::CoffeeMachine => "Кофемашина",
            Equip::RobotVacuum => "Робот-пылесос",
            _ => self.id(),
        }
    }

    pub fn is_breakable(self) -> bool {
        use Equip::{CoffeeMachine, FrozenFridge, MeatFridge, MeatSemiFridge, RobotVacuum};
        matches!(self, MeatFridge | MeatSemiFridge | FrozenFridge | CoffeeMachine | RobotVacuum)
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
        for c in ProductCategory::all() {
            assert_eq!(ProductCategory::parse(c.id()), Some(c));
        }
    }
}
