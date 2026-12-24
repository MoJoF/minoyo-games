//! Новые помещения: парковка, пекарня, кафе — открываются за звёзды и деньги. Клиент: rooms/rooms.js, bakery.js, cafe.js.

use super::catalog::Product;
use super::commands::{BOX_LIMIT, MAX_BOXES};
use super::customers::{Customer, State};
use super::economy::{Category, Phase};
use super::items::{Item, ItemKind};
use super::math::round;
use super::progress::NoticeKind;
use super::staff::Role;
use super::walk::Dir;
use super::world::{Id, Object, SceneId, Tile, BAKERY_DOOR, CAFE_DOOR, CAFE_TABLES};
use super::{items::Batch, Game, Outcome, HALL};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Room {
    Parking,
    Bakery,
    Cafe,
}

struct RoomInfo {
    room: Room,
    id: &'static str,
    /// Сколько звёзд нужно магазину и отказ, если их меньше.
    stars: i64,
    need_stars: &'static str,
    cost: i64,
    /// Дверь в левой стене зала; у парковки её нет.
    door: Option<Tile>,
    /// Отказ, пока помещение закрыто.
    closed: &'static str,
}

const ROOMS: [RoomInfo; 3] = [
    RoomInfo {
        room: Room::Parking,
        id: "parking",
        stars: 2,
        need_stars: "Нужно звёзд: 2",
        cost: 3_000_00,
        door: None,
        closed: "Сначала откройте: Парковка",
    },
    RoomInfo {
        room: Room::Bakery,
        id: "bakery",
        stars: 3,
        need_stars: "Нужно звёзд: 3",
        cost: 6_000_00,
        door: Some(BAKERY_DOOR),
        closed: "Сначала откройте: Пекарня",
    },
    RoomInfo {
        room: Room::Cafe,
        id: "cafe",
        stars: 4,
        need_stars: "Нужно звёзд: 4",
        cost: 10_000_00,
        door: Some(CAFE_DOOR),
        closed: "Сначала откройте: Кафе",
    },
];
pub const ROOM_COUNT: usize = ROOMS.len();

impl Room {
    pub fn all() -> impl Iterator<Item = Room> {
        ROOMS.iter().map(|r| r.room)
    }
    pub fn parse(id: &str) -> Option<Room> {
        ROOMS.iter().find(|r| r.id == id).map(|r| r.room)
    }
    pub fn id(self) -> &'static str {
        ROOMS[self as usize].id
    }
}

/// Парковка: на столько больше покупателей и на столько больше товаров в списке.
pub const PARKING_FLOW: f64 = 0.15;
pub const PARKING_EXTRA_ITEMS: usize = 1;

/// Пекарня: штук за раз, секунд в печи и доля обычной цены выпечки, которую стоят продукты, %.
pub const BAKE_BATCH: i64 = 12;
const BAKE_SECONDS: f64 = 30.0;
const BAKE_COST_PERCENT: i64 = 50;
/// Выбор выпечки у печи: столбцов.
pub const BAKE_COLUMNS: usize = 3;

/// Доля оплативших, которые идут в кафе, если есть место.
pub const CAFE_CHANCE: f64 = 0.35;
pub const CAFE_PATIENCE_SECONDS: f64 = 90.0;
pub const EAT_SECONDS: f64 = 15.0;
/// Подать заказ: столько игрок держит E.
pub const SERVE_SECONDS: f64 = 1.5;
/// Чек; с открытой пекарней к кофе берут десерт.
const CAFE_CENTS: i64 = 10_00;
const CAFE_DESSERT_CENTS: i64 = 6_00;

/// Что печётся в печи.
#[derive(Clone, Debug, PartialEq)]
pub struct Baking {
    pub product: Product,
    pub unit_cost: i64,
    pub left: f64,
}

impl Object {
    /// Печь свободна: можно ставить новую партию.
    pub fn is_idle_oven(&self) -> bool {
        self.baking.is_none() && self.ready.is_none()
    }
}

/// Место в кафе: слева и справа от каждого столика, лицом к нему.
pub fn cafe_seat(index: usize) -> (Tile, Dir) {
    let table = CAFE_TABLES[index / 2];
    if index.is_multiple_of(2) { (table.shift((-1, 0)), Dir::Right) } else { (table.shift((1, 0)), Dir::Left) }
}

/// Первое свободное место.
pub fn free_seat(customers: &[Customer]) -> Option<usize> {
    (0..CAFE_TABLES.len() * 2).find(|seat| !customers.iter().any(|c| c.seat == Some(*seat)))
}

impl Game {
    pub fn is_open(&self, room: Room) -> bool {
        self.rooms[room as usize]
    }

    /// Помещение закрыто — отказ.
    pub(super) fn check_room(&self, room: Option<Room>) -> Outcome {
        match room.filter(|r| !self.is_open(*r)) {
            Some(room) => Err(ROOMS[room as usize].closed),
            None => Ok(()),
        }
    }

    pub(super) fn open_room(&mut self, room: Room) -> Outcome {
        let info = &ROOMS[room as usize];
        if self.is_open(room) {
            return Err("Уже открыто");
        }
        if self.stars.count < info.stars {
            return Err(info.need_stars);
        }
        if info.door.is_some_and(|door| self.scenes[HALL].map.is_blocked(door.shift((1, 0)))) {
            return Err("Освободите место у левой стены зала: там будет дверь");
        }
        if !self.ledger.can_afford(info.cost) {
            return Err("Недостаточно средств");
        }
        self.apply_money(Category::Rooms, -info.cost);
        self.set_open(room);
        Ok(())
    }

    /// Помещение открыто: в стене зала — дверь.
    pub(super) fn set_open(&mut self, room: Room) {
        self.rooms[room as usize] = true;
        if let Some(door) = ROOMS[room as usize].door {
            self.scenes[HALL].open_door(door);
        }
    }

    // ---------- пекарня ----------

    pub(super) fn start_baking(&mut self, oven: &Id, product: Product) -> Outcome {
        let unit_cost = round((self.market.price(product).purchase * BAKE_COST_PERCENT) as f64 / 100.0) as i64;
        let cost = unit_cost * BAKE_BATCH;
        let is_idle = self.scenes[SceneId::Bakery as usize].object(oven).is_some_and(Object::is_idle_oven);
        if !is_idle {
            return Err("Печь занята");
        }
        if !self.ledger.can_afford(cost) {
            return Err("Недостаточно средств");
        }
        if self.boxes_in_world() >= MAX_BOXES {
            return Err(BOX_LIMIT);
        }
        if let Some(oven) = self.scenes[SceneId::Bakery as usize].object_mut(oven) {
            oven.baking = Some(Baking { product, unit_cost, left: BAKE_SECONDS });
        }
        self.apply_money(Category::Baking, -cost);
        Ok(())
    }

    /// Печи работают, когда работают сотрудники: и до открытия, и после 22:00.
    pub(super) fn update_bakery(&mut self, dt: f64) {
        if !matches!(self.day.phase, Phase::Open | Phase::Closed) {
            return;
        }
        // Пекарь заберёт сам — уведомление не нужно.
        let has_baker = self.staff.count_role(Role::Baker) > 0;
        for oven in &mut self.scenes[SceneId::Bakery as usize].objects {
            let Some(baking) = &mut oven.baking else { continue };
            baking.left -= dt;
            if baking.left > 0.0 {
                continue;
            }
            let Some(Baking { product, unit_cost, .. }) = oven.baking.take() else { continue };
            let batches = vec![Batch { count: BAKE_BATCH, unit_cost }];
            oven.ready = Some(Item::new(&mut self.ids, ItemKind::Box { product: Some(product), count: BAKE_BATCH, batches }));
            self.stats.baked += BAKE_BATCH;
            if !has_baker {
                self.notifications.push(format!("Испеклось: {}", product.name()), NoticeKind::Success);
            }
        }
    }

    // ---------- кафе ----------

    /// Подать заказ: гость платит и ест.
    pub(super) fn serve_guest(&mut self, guest: &Id) -> bool {
        let Some(guest) = self.customers.get_mut(guest).filter(|c| c.state == State::Waiting) else { return false };
        guest.state = State::Eating;
        guest.timer = 0.0;
        let dessert = if self.is_open(Room::Bakery) { CAFE_DESSERT_CENTS } else { 0 };
        self.apply_money(Category::Cafe, CAFE_CENTS + dessert);
        self.stats.cafe_served += 1;
        true
    }
}

#[cfg(test)]
mod tests {
    use super::super::math::Rng;
    use super::super::world::{tile, Kind};
    use super::*;

    #[test]
    fn rooms_open_for_stars() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        game.ledger.balance = 100_000_00;
        assert_eq!(game.open_room(Room::Bakery), Err("Нужно звёзд: 3"));
        assert_eq!(game.scenes[HALL].map.kind(BAKERY_DOOR), Kind::Wall);
        game.stars.count = 3;
        assert_eq!(game.open_room(Room::Bakery), Ok(()));
        assert_eq!(game.scenes[HALL].map.kind(BAKERY_DOOR), Kind::Door);
        assert_eq!(game.ledger.balance, 94_000_00);
        assert_eq!(game.open_room(Room::Bakery), Err("Уже открыто"));
    }

    #[test]
    fn oven_bakes_a_box() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        let cake = Product::parse("cake").unwrap();
        let oven: Id = "oven-1".into();
        assert_eq!(game.start_baking(&oven, cake), Ok(()));
        assert_eq!(game.ledger.balance, 1500_00 - 445 * 12);
        assert_eq!(game.start_baking(&oven, cake), Err("Печь занята"));
        game.update_bakery(29.0);
        assert_eq!(game.stats.baked, 0);
        game.update_bakery(1.0);
        let ready = game.scenes[SceneId::Bakery as usize].object(&oven).unwrap().ready.as_ref().unwrap();
        assert_eq!((ready.box_product(), ready.box_count()), (Some(cake), Some(12)));
        assert_eq!(game.stats.baked, 12);
    }

    #[test]
    fn seats_stand_beside_tables() {
        assert_eq!(cafe_seat(0), (tile(1, 6), Dir::Right));
        assert_eq!(cafe_seat(11), (tile(11, 8), Dir::Left));
    }
}
