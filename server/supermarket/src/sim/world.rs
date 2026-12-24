//! Мир: тайловые карты сцен, оборудование и правила его расстановки.
//! Клиент: world/tile-map.js, scenes.js, world-objects.js, building/expansion.js.

use std::sync::Arc;

use super::catalog::{Equip, Product, ProductCategory, CASHIER_SPOT, CUSTOMER_SPOT};
use super::items::{Batch, Item, RACK_CELLS};
use super::robot::Bot;
use super::rooms::Baking;

pub type Id = Arc<str>;

/// Размер клетки, px.
pub const TILE: f64 = 32.0;
/// Высота физической области ног персонажа, px.
pub const FOOT: f64 = 16.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct Tile {
    pub col: i32,
    pub row: i32,
}

pub const fn tile(col: i32, row: i32) -> Tile {
    Tile { col, row }
}

impl Tile {
    pub fn distance(self, other: Tile) -> i32 {
        (self.col - other.col).abs() + (self.row - other.row).abs()
    }
    pub fn shift(self, (dc, dr): (i32, i32)) -> Tile {
        tile(self.col + dc, self.row + dr)
    }
}

/// Клетка, в которой стоит персонаж или лежит предмет: (x, y) — точка у ног.
pub fn tile_of(x: f64, y: f64) -> Tile {
    tile((x / TILE).floor() as i32, ((y - FOOT / 2.0) / TILE).floor() as i32)
}

/// Точка у ног персонажа, стоящего в центре клетки.
pub fn stand_point(t: Tile) -> (f64, f64) {
    ((f64::from(t.col) + 0.5) * TILE, (f64::from(t.row) + 0.5) * TILE + FOOT / 2.0)
}

/// Центр клетки — место предмета на полу.
pub fn floor_point(t: Tile) -> (f64, f64) {
    (f64::from(t.col) * TILE + TILE / 2.0, f64::from(t.row) * TILE + TILE / 2.0)
}

// ---------- карта ----------

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    Floor,
    Wall,
    Sidewalk,
    Door,
    Asphalt,
    RoadMark,
    /// Стена «вид спереди»: непроходима, на неё вешаются настенные стеллажи.
    WallFace,
    /// Площадь через дорогу: сквер, потом парковка. Ходят по ней только игроки.
    Lot,
}

impl Kind {
    fn parse(symbol: u8) -> Kind {
        match symbol {
            b'.' => Kind::Floor,
            b'#' => Kind::Wall,
            b'=' => Kind::Sidewalk,
            b'D' => Kind::Door,
            b'~' => Kind::Asphalt,
            b':' => Kind::RoadMark,
            b'F' => Kind::WallFace,
            b'P' => Kind::Lot,
            _ => unreachable!("неизвестный символ карты"),
        }
    }
    pub fn is_wall(self) -> bool {
        matches!(self, Kind::Wall | Kind::WallFace)
    }
}

pub struct TileMap {
    pub cols: i32,
    pub rows: i32,
    kinds: Vec<Kind>,
    /// Клетки, занятые оборудованием.
    blocked: Vec<bool>,
}

impl TileMap {
    fn from_rows(lines: &[&str]) -> TileMap {
        let kinds: Vec<Kind> = lines.iter().flat_map(|line| line.bytes().map(Kind::parse)).collect();
        TileMap { cols: lines[0].len() as i32, rows: lines.len() as i32, blocked: vec![false; kinds.len()], kinds }
    }

    fn index(&self, t: Tile) -> Option<usize> {
        (t.col >= 0 && t.row >= 0 && t.col < self.cols && t.row < self.rows).then(|| (t.row * self.cols + t.col) as usize)
    }

    pub fn in_bounds(&self, t: Tile) -> bool {
        self.index(t).is_some()
    }

    /// В стене открылась дверь нового помещения.
    fn open_door(&mut self, t: Tile) {
        if let Some(i) = self.index(t) {
            self.kinds[i] = Kind::Door;
        }
    }

    pub fn set_blocked(&mut self, t: Tile, blocked: bool) {
        if let Some(i) = self.index(t) {
            self.blocked[i] = blocked;
        }
    }

    pub fn is_blocked(&self, t: Tile) -> bool {
        self.index(t).is_some_and(|i| self.blocked[i])
    }

    /// Вне карты считается стеной.
    pub fn kind(&self, t: Tile) -> Kind {
        self.index(t).map_or(Kind::Wall, |i| self.kinds[i])
    }

    /// Непроходимо: стена, граница карты или оборудование.
    pub fn is_solid(&self, t: Tile) -> bool {
        self.kind(t).is_wall() || self.is_blocked(t)
    }

    pub fn tiles(&self) -> impl Iterator<Item = Tile> + '_ {
        (0..self.rows).flat_map(|row| (0..self.cols).map(move |col| tile(col, row)))
    }

    /// Нижняя стена опускается, над ней добавляются ряды пола.
    fn grow(&mut self, floor: &str, add_rows: i32) {
        let keep = ((self.rows - 1) * self.cols) as usize;
        let wall = self.kinds.split_off(keep);
        for _ in 0..add_rows {
            self.kinds.extend(floor.bytes().map(Kind::parse));
        }
        self.kinds.extend(wall);
        self.rows += add_rows;
        self.blocked.truncate(keep);
        self.blocked.resize(self.kinds.len(), false);
    }
}

// ---------- сцены ----------

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum SceneId {
    #[default]
    Hall,
    Office,
    Warehouse,
    Bakery,
    Cafe,
}

pub const SCENES: [SceneId; 5] = [SceneId::Hall, SceneId::Office, SceneId::Warehouse, SceneId::Bakery, SceneId::Cafe];

impl SceneId {
    pub fn id(self) -> &'static str {
        ["hall", "office", "warehouse", "bakery", "cafe"][self as usize]
    }
    pub fn parse(id: &str) -> Option<SceneId> {
        SCENES.into_iter().find(|s| s.id() == id)
    }
}

const HALL_ROWS: [&str; 13] = [
    "#FFFFFFFFFFFFFFFFFF#==~~:~~PPPPPPPPP",
    "#FFFFFFFFFFFFFFFFFF#==~~:~~PPPPPPPPP",
    "#FFFFFFFFFFFFFFFFFF#==~~:~~PPPPPPPPP",
    "#..................#==~~:~~PPPPPPPPP",
    "#...................==~~:~~PPPPPPPPP", // второй выход: покупатели выходят
    "#...................==~~:~~PPPPPPPPP",
    "#..................#==~~:~~PPPPPPPPP",
    "D..................#==~~:~~PPPPPPPPP", // дверь в кабинет
    "#..................#==~~:~~PPPPPPPPP",
    "#...................==~~:~~PPPPPPPPP", // первый выход: покупатели входят
    "#...................==~~:~~PPPPPPPPP",
    "#..................#==~~:~~PPPPPPPPP",
    "####################==~~:~~PPPPPPPPP",
];
const OFFICE_ROWS: [&str; 10] = [
    "#FFFFFFFF#",
    "#FFFFFFFF#",
    "#FFFFFFFF#",
    "#........#",
    "#........#",
    "#........#",
    "D........D", // слева — склад, справа — зал
    "#........#",
    "#........#",
    "##########",
];
const WAREHOUSE_ROWS: [&str; 14] = [
    "#FFFFFFFFFFFFFFFF#",
    "#FFFFFFFFFFFFFFFF#",
    "#FFFFFFFFFFFFFFFF#",
    "#................#",
    "#................#",
    "#................#",
    "#................#",
    "#................#",
    "#................D", // дверь в кабинет
    "#................#",
    "#................#",
    "#................#",
    "#................#",
    "##################",
];

// Пекарня и кафе — комнаты за левой стеной зала. Дверь в них появляется, когда помещение открыли (rooms.rs).
const BAKERY_ROWS: [&str; 9] = [
    "#FFFFFFFFFF#",
    "#FFFFFFFFFF#",
    "#FFFFFFFFFF#",
    "#..........#",
    "#..........#",
    "#..........D", // дверь в зал
    "#..........#",
    "#..........#",
    "############",
];
const CAFE_ROWS: [&str; 11] = [
    "#FFFFFFFFFFFF#",
    "#FFFFFFFFFFFF#",
    "#FFFFFFFFFFFF#",
    "#............#",
    "#............#",
    "#............#",
    "#............D", // дверь в зал
    "#............#",
    "#............#",
    "#............#",
    "##############",
];

/// Ряд пола, который добавляет расширение (у зала вниз продолжается и улица).
const HALL_FLOOR: &str = "#..................#==~~:~~PPPPPPPPP";
const WAREHOUSE_FLOOR: &str = "#................#";
pub const EXPANSION_ROWS: i32 = 2;

pub struct Door {
    pub at: Tile,
    pub to: SceneId,
    pub spawn: Tile,
}

/// Двери новых помещений в левой стене зала; перед каждой — свободная клетка.
pub const BAKERY_DOOR: Tile = tile(0, 4);
pub const CAFE_DOOR: Tile = tile(0, 10);
/// Клетка кафе у двери: здесь гости входят и выходят.
pub const CAFE_DOOR_INSIDE: Tile = tile(12, 6);
/// Столики кафе: по стулу слева и справа.
pub const CAFE_TABLES: [Tile; 6] = [tile(2, 6), tile(6, 6), tile(10, 6), tile(2, 8), tile(6, 8), tile(10, 8)];

const HALL_DOORS: &[Door] = &[
    Door { at: tile(0, 7), to: SceneId::Office, spawn: tile(8, 6) },
    Door { at: BAKERY_DOOR, to: SceneId::Bakery, spawn: tile(10, 5) },
    Door { at: CAFE_DOOR, to: SceneId::Cafe, spawn: CAFE_DOOR_INSIDE },
];
const BAKERY_DOORS: &[Door] = &[Door { at: tile(11, 5), to: SceneId::Hall, spawn: tile(1, 4) }];
const CAFE_DOORS: &[Door] = &[Door { at: tile(13, 6), to: SceneId::Hall, spawn: tile(1, 10) }];
const OFFICE_DOORS: &[Door] = &[
    Door { at: tile(0, 6), to: SceneId::Warehouse, spawn: tile(16, 8) },
    Door { at: tile(9, 6), to: SceneId::Hall, spawn: tile(1, 7) },
];
const WAREHOUSE_DOORS: &[Door] = &[Door { at: tile(17, 8), to: SceneId::Office, spawn: tile(1, 6) }];

/// Клетки у выходов, которые нельзя занимать оборудованием.
const HALL_KEEP_CLEAR: &[Tile] =
    &[tile(18, 4), tile(18, 5), tile(18, 9), tile(18, 10), tile(19, 4), tile(19, 5), tile(19, 9), tile(19, 10)];

/// Маршрут покупателей: входят через нижний проём, выходят через верхний мимо ворот.
pub static ENTRANCE: [Tile; 2] = [tile(19, 9), tile(19, 10)];
pub static EXIT: [Tile; 2] = [tile(19, 4), tile(19, 5)];
pub const DESPAWN: Tile = tile(21, 0);
const CUSTOMER_SPAWN_COL: i32 = 20;

#[derive(Clone, Default)]
pub struct Slot {
    pub product: Option<Product>,
    /// Ассортимент: полка помнит товар и после того, как он кончился.
    pub assigned: Option<Product>,
    pub count: i64,
    pub batches: Vec<Batch>,
}

#[derive(Clone)]
pub struct Object {
    pub id: Id,
    pub equip: Equip,
    pub col: i32,
    pub row: i32,
    /// Место у стены из начальной расстановки: туда объект можно вернуть.
    pub wall_contact: Option<Tile>,
    /// Полки торгового стеллажа (пусто — это не стеллаж).
    pub slots: Vec<Slot>,
    /// Места складского стеллажа (пусто — это не он).
    pub cells: Vec<Option<Item>>,
    /// Игровая минута, когда сегодня сломается (breakdowns.rs).
    pub break_at: Option<i64>,
    /// Сломано: сколько секунд рабочего дня стоит без ремонта.
    pub broken: Option<f64>,
    /// Печь: что печётся и готовая коробка (rooms.rs).
    pub baking: Option<Baking>,
    pub ready: Option<Item>,
    /// Робот-пылесос вне базы; в сохранение не входит.
    pub bot: Option<Bot>,
}

pub fn equip_tiles(equip: Equip, col: i32, row: i32) -> impl Iterator<Item = Tile> + Clone {
    (0..equip.info().cols).map(move |dc| tile(col + dc, row))
}

impl Object {
    pub fn new(id: Id, equip: Equip, col: i32, row: i32) -> Object {
        Object {
            id,
            equip,
            col,
            row,
            wall_contact: None,
            slots: vec![Slot::default(); equip.info().slot_count],
            cells: vec![None; if equip.has_cells() { RACK_CELLS } else { 0 }],
            break_at: None,
            broken: None,
            baking: None,
            ready: None,
            bot: None,
        }
    }

    pub fn tiles(&self) -> impl Iterator<Item = Tile> + Clone {
        equip_tiles(self.equip, self.col, self.row)
    }

    pub fn is_shelf(&self) -> bool {
        !self.slots.is_empty()
    }

    pub fn is_empty(&self) -> bool {
        self.slots.iter().all(|s| s.count == 0) && self.cells.iter().all(Option::is_none)
    }

    pub fn has_product(&self, product: Product) -> bool {
        self.slots.iter().any(|s| s.product == Some(product) && s.count > 0)
    }

    pub fn cashier_spot(&self) -> Tile {
        tile(self.col, self.row).shift(CASHIER_SPOT)
    }

    pub fn customer_spot(&self) -> Tile {
        tile(self.col, self.row).shift(CUSTOMER_SPOT)
    }

    fn at_wall_contact(&self, col: i32, row: i32) -> bool {
        self.wall_contact == Some(tile(col, row))
    }
}

#[derive(Clone)]
pub struct Dirt {
    pub id: Id,
    pub at: Tile,
}

pub struct Scene {
    pub id: SceneId,
    pub map: TileMap,
    pub doors: &'static [Door],
    pub objects: Vec<Object>,
    pub items: Vec<Item>,
    pub item_order: i64,
    pub dirt: Vec<Dirt>,
    /// Клетки у выходов и дверей, которые нельзя занимать оборудованием.
    keep_clear: Vec<Tile>,
}

/// Генератор постоянных ID объектов: не повторяются, счётчик сохраняется вместе с миром.
pub struct ObjectIds {
    pub next: i64,
}

impl ObjectIds {
    pub fn create(&mut self) -> Id {
        let id = format!("obj-{:06}", self.next).into();
        self.next += 1;
        id
    }
}

pub type Refusal = &'static str;
const NO_WAY: Refusal = "Нужно оставить проход";

const SIDES: [(i32, i32); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];

impl Scene {
    /// Новая сцена с начальной расстановкой.
    pub fn new(id: SceneId, ids: &mut ObjectIds) -> Scene {
        use Equip::*;
        type Initial = (Equip, i32, i32, bool);
        let (rows, doors, objects): (&[&str], &'static [Door], &[Initial]) = match id {
            SceneId::Hall => (
                &HALL_ROWS,
                HALL_DOORS,
                &[
                    (ShelfSmall, 3, 3, false),
                    (WallShelf, 9, 2, false),
                    (Checkout, 13, 4, false),
                    (AntiTheftGate, 18, 4, false),
                    (AntiTheftGate, 18, 5, false),
                    (TrashCan, 18, 8, true),
                    (Mailbox, 20, 8, true),
                ],
            ),
            SceneId::Bakery => (&BAKERY_ROWS, BAKERY_DOORS, &[(Oven, 1, 3, false), (Oven, 4, 3, false), (Oven, 7, 3, false)]),
            SceneId::Cafe => (&CAFE_ROWS, CAFE_DOORS, &[(CafeCounter, 5, 4, false)]),
            SceneId::Office => (&OFFICE_ROWS, OFFICE_DOORS, &[(ComputerDesk, 4, 3, true)]),
            SceneId::Warehouse => (&WAREHOUSE_ROWS, WAREHOUSE_DOORS, &[(WarehouseRack, 2, 3, false), (WarehouseRack, 6, 3, false)]),
        };
        let mut scene = Scene {
            id,
            map: TileMap::from_rows(rows),
            doors,
            objects: Vec::new(),
            items: Vec::new(),
            item_order: 0,
            dirt: Vec::new(),
            keep_clear: if id == SceneId::Hall { HALL_KEEP_CLEAR.to_vec() } else { Vec::new() },
        };
        let tables = if id == SceneId::Cafe { &CAFE_TABLES[..] } else { &[] };
        let tables = tables.iter().map(|t| (CafeTable, t.col, t.row, false));
        for (index, (equip, col, row, wall_contact)) in objects.iter().copied().chain(tables).enumerate() {
            // У постоянного оборудования новых помещений свои ID: общий счётчик и старые сохранения от него не зависят.
            let object_id = match equip {
                Oven => format!("oven-{}", index + 1).into(),
                CafeCounter => "cafe-counter".into(),
                CafeTable => format!("cafe-table-{index}").into(),
                _ => ids.create(),
            };
            let mut object = Object::new(object_id, equip, col, row);
            object.wall_contact = wall_contact.then_some(tile(col, row));
            scene.occupy(&object, true);
            scene.objects.push(object);
        }
        scene
    }

    /// Дверь нового помещения: клетка перед ней больше не занимается.
    pub fn open_door(&mut self, at: Tile) {
        self.map.open_door(at);
        self.keep_clear.push(at.shift((1, 0)));
    }

    /// Точка появления покупателей: тротуар у нижнего края сцены.
    pub fn customer_spawn(&self) -> Tile {
        tile(CUSTOMER_SPAWN_COL, self.map.rows - 1)
    }

    pub fn object(&self, id: &str) -> Option<&Object> {
        self.objects.iter().find(|o| &*o.id == id)
    }

    pub fn object_mut(&mut self, id: &str) -> Option<&mut Object> {
        self.objects.iter_mut().find(|o| &*o.id == id)
    }

    /// Объект, занимающий клетку.
    pub fn object_at(&self, t: Tile) -> Option<&Object> {
        self.objects.iter().find(|o| o.tiles().any(|own| own == t))
    }

    pub fn occupy(&mut self, object: &Object, blocked: bool) {
        if !object.equip.info().passable {
            for t in object.tiles() {
                self.map.set_blocked(t, blocked);
            }
        }
    }

    /// Расширения: каждое — на два ряда ниже (растут только зал и склад).
    pub fn grow(&mut self, times: i64) {
        let floor = match self.id {
            SceneId::Hall => HALL_FLOOR,
            SceneId::Warehouse => WAREHOUSE_FLOOR,
            _ => return,
        };
        self.map.grow(floor, EXPANSION_ROWS * times as i32);
    }

    /// Можно ли поставить объект с опорной клеткой (col, row). `moving` — объект, который переставляют:
    /// сам себе он не мешает.
    pub fn can_place(&self, equip: Equip, col: i32, row: i32, moving: Option<&str>, wall_contact: bool) -> Result<(), Refusal> {
        let info = equip.info();
        let map = &self.map;
        if !info.zones.is_empty() && !info.zones.contains(&self.id) {
            return Err("Здесь это оборудование ставить нельзя");
        }
        let tiles = equip_tiles(equip, col, row);
        let others = || self.objects.iter().filter(|o| Some(&*o.id) != moving);
        let own: Vec<Tile> = moving.and_then(|id| self.object(id)).map(|o| o.tiles().collect()).unwrap_or_default();
        for t in tiles.clone() {
            if !map.in_bounds(t) {
                return Err("За пределами помещения");
            }
            if self.keep_clear.contains(&t) && !info.passable {
                return Err("Нельзя загораживать выход");
            }
            // Проходимые объекты (ворота) не блокируют карту, но клетку занимают.
            let gate = others().any(|o| o.equip.info().passable && o.tiles().any(|own| own == t));
            if (map.is_blocked(t) && !own.contains(&t)) || gate {
                return Err("Клетка занята");
            }
        }
        if info.on_wall {
            // Нижний ряд стены «вид спереди», под ним пол.
            let on_wall = tiles.clone().all(|t| map.kind(t) == Kind::WallFace && map.kind(t.shift((0, 1))) == Kind::Floor);
            if !on_wall {
                return Err("Это вешается только на стену");
            }
            // Полка за другим стеллажом: к ней не подойти.
            let reachable = info.slot_count == 0 || self.can_reach(&tiles.collect::<Vec<_>>(), &[], &own);
            return if reachable { Ok(()) } else { Err(NO_WAY) };
        }
        let wanted = if info.on_sidewalk { Kind::Sidewalk } else { Kind::Floor };
        for t in tiles.clone() {
            if map.kind(t) != wanted {
                return Err("Нельзя ставить на эту клетку");
            }
            if wall_contact {
                continue;
            }
            for side in SIDES {
                let kind = map.kind(t.shift(side));
                if (kind.is_wall() && !info.against_wall) || kind == Kind::Door {
                    return Err("Нельзя ставить вплотную к стене");
                }
            }
        }
        const NEED_SPOTS: Refusal = "Нужно место для кассира и покупателя";
        if equip == Equip::Checkout {
            for spot in [CASHIER_SPOT, CUSTOMER_SPOT] {
                let t = tile(col, row).shift(spot);
                if map.kind(t) != Kind::Floor || (map.is_blocked(t) && !own.contains(&t)) {
                    return Err(NEED_SPOTS);
                }
            }
        }
        if info.passable {
            return Ok(());
        }
        // Места кассира и покупателя у стоящих касс занимать нельзя: иначе очередь не дойдёт до кассы.
        let checkouts = || others().filter(|o| o.equip == Equip::Checkout);
        if checkouts().any(|o| tiles.clone().any(|t| t == o.cashier_spot() || t == o.customer_spot())) {
            return Err(NEED_SPOTS);
        }
        // Новое оборудование не должно разрезать помещение.
        let placed: Vec<Tile> = tiles.collect();
        if self.regions(&placed, &own) > self.regions(&[], &[]) {
            return Err(NO_WAY);
        }
        // К новому объекту и к соседним должно быть можно подойти: иначе покупатель ждёт у полки, и день не закончится.
        let closes = |o: &Object| {
            if o.equip == Equip::VideoCamera {
                return false;
            }
            let around: Vec<Tile> = o.tiles().collect();
            self.can_reach(&around, &[], &[]) && !self.can_reach(&around, &placed, &own)
        };
        if !self.can_reach(&placed, &placed, &own) || others().any(closes) {
            return Err(NO_WAY);
        }
        Ok(())
    }

    /// Можно подойти к объекту на клетках `object`; extra считаются занятыми, freed — свободными.
    fn can_reach(&self, object: &[Tile], extra: &[Tile], freed: &[Tile]) -> bool {
        let open = |t: Tile| {
            matches!(self.map.kind(t), Kind::Floor | Kind::Sidewalk)
                && !extra.contains(&t)
                && (!self.map.is_blocked(t) || freed.contains(&t))
        };
        object.iter().flat_map(|t| SIDES.map(|side| t.shift(side))).any(|t| !object.contains(&t) && open(t))
    }

    pub fn is_reachable(&self, object: &Object) -> bool {
        self.can_reach(&object.tiles().collect::<Vec<_>>(), &[], &[])
    }

    /// Стеллажи, к которым можно подойти.
    pub fn open_shelves(&self) -> impl Iterator<Item = &Object> {
        self.shelves().filter(|o| self.is_reachable(o))
    }

    /// Товар лежит там, где покупатель может его взять.
    pub fn offers(&self, product: Product) -> bool {
        self.open_shelves().any(|o| o.has_product(product))
    }

    /// Число связных областей проходимых клеток; extra считаются занятыми, freed — свободными.
    fn regions(&self, extra: &[Tile], freed: &[Tile]) -> usize {
        let map = &self.map;
        let mut open: Vec<bool> = map
            .tiles()
            .map(|t| !map.kind(t).is_wall() && !extra.contains(&t) && (!map.is_blocked(t) || freed.contains(&t)))
            .collect();
        let mut take = |t: Tile| map.index(t).is_some_and(|i| std::mem::take(&mut open[i]));
        let mut regions = 0;
        for start in map.tiles() {
            if !take(start) {
                continue;
            }
            regions += 1;
            let mut stack = vec![start];
            while let Some(t) = stack.pop() {
                stack.extend(SIDES.into_iter().map(|side| t.shift(side)).filter(|n| take(*n)));
            }
        }
        regions
    }

    /// Ставит новый объект; место уже проверено (can_place).
    pub fn place_new(&mut self, ids: &mut ObjectIds, equip: Equip, col: i32, row: i32) -> Object {
        let object = Object::new(ids.create(), equip, col, row);
        self.occupy(&object, true);
        self.objects.push(object.clone());
        object
    }

    /// Можно ли переставить объект: свою клетку у стены он помнит.
    pub fn can_move(&self, object: &Object, col: i32, row: i32) -> Result<(), Refusal> {
        self.can_place(object.equip, col, row, Some(&object.id), object.at_wall_contact(col, row))
    }

    /// Переставляет объект; ID и содержимое сохраняются.
    pub fn move_object(&mut self, id: &str, col: i32, row: i32) -> Result<Object, Refusal> {
        let Some(index) = self.objects.iter().position(|o| &*o.id == id) else { return Err("Объект больше недоступен") };
        if self.objects[index].equip.info().fixed {
            return Err("Этот объект нельзя перемещать");
        }
        self.can_move(&self.objects[index], col, row)?;
        let mut object = self.objects[index].clone();
        self.occupy(&object, false);
        object.col = col;
        object.row = row;
        self.occupy(&object, true);
        self.objects[index] = object.clone();
        Ok(object)
    }

    pub fn remove_object(&mut self, id: &str) {
        if let Some(index) = self.objects.iter().position(|o| &*o.id == id) {
            let object = self.objects.remove(index);
            self.occupy(&object, false);
        }
    }

    /// Возвращает убранный объект с тем же ID и содержимым.
    pub fn restore_object(&mut self, object: Object) -> Result<(), Refusal> {
        if self.object(&object.id).is_some() {
            return Err("Объект уже стоит");
        }
        self.can_place(object.equip, object.col, object.row, None, object.at_wall_contact(object.col, object.row))?;
        self.occupy(&object, true);
        self.objects.push(object);
        Ok(())
    }

    // ---------- пятна ----------

    pub fn can_dirty(&self, t: Tile) -> bool {
        self.map.kind(t) == Kind::Floor && !self.dirt.iter().any(|d| d.at == t)
    }

    pub fn remove_dirt(&mut self, id: &str) -> bool {
        let index = self.dirt.iter().position(|d| &*d.id == id);
        index.map(|i| self.dirt.remove(i)).is_some()
    }

    // ---------- товар на полках ----------

    pub fn shelves(&self) -> impl Iterator<Item = &Object> {
        self.objects.iter().filter(|o| o.is_shelf())
    }

    /// Сколько категорий товара лежит на полках.
    pub fn categories_on_shelves(&self) -> i64 {
        let mut seen = [false; ProductCategory::COUNT];
        for product in self.shelves().flat_map(|o| &o.slots).filter(|s| s.count > 0).filter_map(|s| s.product) {
            seen[product.category() as usize] = true;
        }
        seen.iter().filter(|s| **s).count() as i64
    }

    /// Сколько разных товаров лежит на торговых стеллажах.
    pub fn products_on_shelves(&self) -> i64 {
        let mut seen = [false; super::catalog::PRODUCTS.len()];
        for slot in self.shelves().flat_map(|o| &o.slots).filter(|s| s.count > 0) {
            if let Some(product) = slot.product {
                seen[product.0 as usize] = true;
            }
        }
        seen.iter().filter(|s| **s).count() as i64
    }

    pub fn has_product(&self, product: Product) -> bool {
        self.shelves().any(|o| o.has_product(product))
    }

    /// У товара есть место на полке: слот с ним или закреплённый за ним.
    pub fn has_place_for(&self, product: Product) -> bool {
        self.shelves().flat_map(|o| &o.slots).any(|s| s.product == Some(product) || s.assigned == Some(product))
    }
}

impl Slot {
    pub fn has_room(&self, capacity: i64) -> bool {
        self.count < capacity
    }
}

/// Ближайшая свободная клетка (поиск в ширину).
pub fn nearest_free_tile(map: &TileMap, from: Tile, is_free: impl Fn(Tile) -> bool) -> Option<Tile> {
    let mut queue = vec![from];
    let mut seen = std::collections::HashSet::from([from]);
    let mut head = 0;
    while let Some(&t) = queue.get(head) {
        head += 1;
        if is_free(t) {
            return Some(t);
        }
        for n in SIDES.into_iter().map(|side| t.shift(side)) {
            if map.in_bounds(n) && seen.insert(n) {
                queue.push(n);
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hall() -> Scene {
        Scene::new(SceneId::Hall, &mut ObjectIds { next: 1 })
    }

    #[test]
    fn placement_rules() {
        let hall = hall();
        let place = |equip, col, row| hall.can_place(equip, col, row, None, false);
        assert_eq!(place(Equip::ShelfSmall, 5, 8), Ok(()));
        assert_eq!(place(Equip::ShelfSmall, 3, 3), Err("Клетка занята"));
        assert_eq!(place(Equip::Checkout, 14, 9), Ok(()));
        assert_eq!(place(Equip::Checkout, 15, 9), Err("Нельзя загораживать выход"));
        assert_eq!(place(Equip::Checkout, 1, 9), Err("Нельзя ставить вплотную к стене"));
        assert_eq!(place(Equip::VegBasket, 15, 5), Err("Нужно место для кассира и покупателя"));
        assert_eq!(place(Equip::WallShelf, 5, 8), Err("Это вешается только на стену"));
        // Перед настенной полкой нужен подход.
        assert_eq!(place(Equip::ShelfSmall, 9, 3), Err(NO_WAY));
        assert_eq!(place(Equip::ShelfSmall, 10, 4), Ok(()));
        assert_eq!(place(Equip::WarehouseRack, 5, 8), Err("Здесь это оборудование ставить нельзя"));
        assert_eq!(place(Equip::ShelfSmall, 40, 8), Err("За пределами помещения"));
    }

    #[test]
    fn expansion_keeps_equipment() {
        let mut hall = hall();
        hall.grow(2);
        assert_eq!(hall.map.rows, 17);
        assert_eq!(hall.customer_spawn(), tile(20, 16));
        assert_eq!(hall.map.kind(tile(5, 15)), Kind::Floor);
        assert_eq!(hall.map.kind(tile(5, 16)), Kind::Wall);
        assert!(hall.map.is_blocked(tile(3, 3)));
    }
}
