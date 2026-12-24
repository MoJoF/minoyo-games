//! Покупатели и воры. Клиент: customers/customers.js, flow.js, security/theft.js, economy/sales.js.
//!
//! Покупатель появляется на тротуаре, входит через нижний проём, обходит полки со своим списком, перед кассой
//! ещё раз проверяет пропущенное, встаёт в самую короткую очередь и уходит через верхний проём мимо ворот.
//! Вор выглядит так же, но берёт что попало и убегает. После оплаты часть людей идёт в кафе (rooms.rs).

use super::catalog::{can_sell_on, Equip, Product, ProductCategory};
use super::economy::{discounted_price, Category, DAY_END_MINUTES, DAY_START_MINUTES};
use super::events::{traded_categories, Event, RAIN_DIRT, RUSH_FLOW, RUSH_MINUTES};
use super::items::{Item, ItemKind, Unit};
use super::math::hypot;
use super::progress::{NoticeKind, Reason};
use super::quarrel::Quarrel;
use super::regulars::REGULARS;
use super::rooms::{cafe_seat, free_seat, Room, CAFE_CHANCE, CAFE_PATIENCE_SECONDS, EAT_SECONDS, PARKING_EXTRA_ITEMS, PARKING_FLOW};
use super::street;
use super::upgrades::{Upgrade, ADVERTISING_BONUS, PATIENCE_MINUTES};
use super::walk::{Body, Dir, Route, PLAYER_SPEED};
use super::world::{Id, Kind, Object, Scene, SceneId, Tile, CAFE_DOOR, CAFE_DOOR_INSIDE, DESPAWN, ENTRANCE, EXIT};
use super::{Game, HALL};

const CUSTOMER_SPEED: f64 = PLAYER_SPEED * 0.8;
/// Убегающего вора игрок может догнать.
const THIEF_FLEE_SPEED: f64 = PLAYER_SPEED * 0.9;
const BROWSE_SECONDS: f64 = 1.0;
/// Разных товаров в списке покупок.
const LIST_MIN: usize = 1;
const LIST_MAX: usize = 5;
/// С таким шансом нужен товар каждой другой категории, которой торгует магазин, — 1 или 2 разных.
const EXTRA_CATEGORY_CHANCE: f64 = 0.5;
const EXTRA_CATEGORY_MAX: usize = 2;
/// Кофемашина: доля оплативших, которые берут кофе, и цена чашки.
const COFFEE_CHANCE: f64 = 0.4;
const COFFEE_CENTS: i64 = 5_00;
/// Сколько секунд видна реплика; «спасибо» говорит каждый третий оплативший.
const SAY_SECONDS: f64 = 3.0;
const THANKS_EVERY: i64 = 3;
/// Внешность: 5 мужских и 5 женских персонажей.
pub const SKINS: usize = 40;
/// Внутри — не больше стольких; остальные ждут снаружи.
const MAX_CUSTOMERS_INSIDE: usize = 100;

/// Вместе с каждым десятым покупателем приходит вор.
const THIEF_CHANCE: f64 = 0.1;
/// Каждая камера в зале уменьшает долю воров во столько раз.
const CAMERA_THIEF_FACTOR: f64 = 0.65;
/// Сколько единиц вор хочет украсть.
const STEAL_MIN: usize = 1;
const STEAL_MAX: usize = 15;
const STEAL_SECONDS: f64 = 0.5;
/// Игрок ближе этого — вор бросает кражу, px.
const SPOT_RADIUS: f64 = 64.0;
/// Сколько секунд мигают ворота.
const ALARM_SECONDS: f64 = 3.0;
/// Брошенный товар разлетается вокруг вора, px.
const SCATTER_RADIUS: f64 = 14.0;

/// Каждый десятый покупатель оставляет пятно, не позже чем через столько секунд в зале.
const DIRT_CHANCE: f64 = 0.1;
const DIRT_DELAY_MAX: f64 = 20.0;

// ---------- поток за день ----------

const BASE_FLOW_MIN: usize = 30;
const BASE_FLOW_MAX: usize = 50;
const FLOW_DEVIATION: f64 = 0.1;
const CATEGORY_BONUS: f64 = 0.05;
/// Группы приходят в 2 раза чаще и в 2 раза больше.
const ARRIVAL_RATE_FACTOR: f64 = 2.0;
const GROUP_SIZE_FACTOR: i64 = 2;
/// Сдвиг времени прихода — доля шага между группами в обе стороны.
const ARRIVAL_JITTER: f64 = 0.25;
/// Интервал между людьми одной группы, игровых минут.
const GROUP_GAP_MINUTES: f64 = 0.5;
/// Отрезки дня и доля покупателей; последний получает остаток.
const PERIODS: [(f64, f64, f64); 3] = [(DAY_START_MINUTES, 720.0, 0.25), (720.0, 1020.0, 0.3), (1020.0, DAY_END_MINUTES, 0.45)];

/// План дня: сколько придёт, когда, сколько уже пришло и оплатило.
#[derive(Clone, Default)]
pub struct Plan {
    pub total: i64,
    /// Минуты прихода, по возрастанию.
    pub schedule: Vec<f64>,
    pub spawned: usize,
    pub served: i64,
    pub left_empty: i64,
    /// Множитель плана без площади зала; None — день ещё не начинали.
    pub factor: Option<f64>,
    pub group_max: Option<i64>,
}

fn reputation_multiplier(reputation: f64) -> f64 {
    match reputation {
        r if r < 20.0 => 0.3,
        r if r < 40.0 => 0.5,
        r if r < 60.0 => 0.75,
        r if r < 80.0 => 0.9,
        _ => 1.0,
    }
}

fn plan_total(factor: f64, hall: &Scene) -> i64 {
    // Площадь зоны покупателей: пол зала без улицы и проёмов, 1 клетка = 1 м².
    let area = hall.map.tiles().filter(|t| hall.map.kind(*t) == Kind::Floor && !ENTRANCE.contains(t) && !EXIT.contains(t)).count();
    (factor * (1.0 + 0.05 * (area as f64 / 100.0).sqrt())).floor().max(0.0) as i64
}

impl Game {
    fn customer_group_max(&self) -> i64 {
        GROUP_SIZE_FACTOR * (4 + self.expansions() + self.scenes[HALL].products_on_shelves() / 5).min(10)
    }

    /// Минуты прихода count человек группами на отрезке [from, to).
    fn group_times(&mut self, count: i64, (from, to): (f64, f64), max: i64, jitter: f64, times: &mut Vec<f64>) {
        let mut sizes = Vec::new();
        let mut left = count;
        while left > 0 {
            let size = left.min(1 + self.rng.below(max as usize) as i64);
            sizes.push(size);
            left -= size;
        }
        let step = (to - from) / sizes.len().max(1) as f64;
        for (k, size) in sizes.into_iter().enumerate() {
            let shift = if jitter > 0.0 { (self.rng.unit() * 2.0 - 1.0) * jitter * step } else { 0.0 };
            let start = from.max(from + (k as f64 + 0.5) * step + shift);
            times.extend((0..size).map(|m| (to - 0.01).min(start + m as f64 * GROUP_GAP_MINUTES)));
        }
    }

    /// План дня — при «Начать рабочий день».
    pub(super) fn plan_customers(&mut self) {
        let base = (BASE_FLOW_MIN + self.rng.below(BASE_FLOW_MAX - BASE_FLOW_MIN + 1)) as f64;
        let deviated = base * (1.0 + (self.rng.unit() * 2.0 - 1.0) * FLOW_DEVIATION);
        let categories = self.scenes[HALL].categories_on_shelves() as f64;
        let parking = if self.is_open(Room::Parking) { PARKING_FLOW } else { 0.0 };
        let advertising = ADVERTISING_BONUS * self.progression.step(Upgrade::Advertising) as f64;
        let bonus = 1.0 + CATEGORY_BONUS * categories + (advertising + self.stars.flow() + self.regulars.flow() + parking);
        let reputation = reputation_multiplier(self.rep.value);
        let factor = deviated * reputation * bonus * ARRIVAL_RATE_FACTOR * GROUP_SIZE_FACTOR as f64 * self.events.flow();
        let total = plan_total(factor, &self.scenes[HALL]);
        let group_max = self.customer_group_max();
        // Час пик: обычный поток весь день, а добавка — за два часа.
        let rush = if let Some(Event::Rush { from }) = self.events.today { Some(from) } else { None };
        let base = if rush.is_some() { (total as f64 / RUSH_FLOW).floor() as i64 } else { total };
        let first = (base as f64 * PERIODS[0].2).floor() as i64;
        let second = (base as f64 * PERIODS[1].2).floor() as i64;
        let mut schedule = Vec::new();
        for ((from, to, _), count) in PERIODS.into_iter().zip([first, second, base - first - second]) {
            self.group_times(count, (from, to), group_max, ARRIVAL_JITTER, &mut schedule);
        }
        if let Some(from) = rush {
            self.group_times(total - base, (from as f64, (from + RUSH_MINUTES) as f64), group_max, 0.0, &mut schedule);
        }
        schedule.sort_by(f64::total_cmp);
        self.customers.plan = Plan { total, schedule, factor: Some(factor), group_max: Some(group_max), ..Plan::default() };
    }

    /// Зал расширили в рабочий день: план растёт сразу, добавка приходит до 22:00.
    pub(super) fn replan_customers(&mut self) {
        let Some(factor) = self.customers.plan.factor else { return };
        let total = plan_total(factor, &self.scenes[HALL]);
        let group_max = self.customer_group_max();
        self.customers.plan.group_max = Some(group_max);
        let extra = total - self.customers.plan.total;
        if extra <= 0 {
            return;
        }
        let from = self.day.minutes.clamp(DAY_START_MINUTES, DAY_END_MINUTES);
        let mut added = Vec::new();
        self.group_times(extra, (from, DAY_END_MINUTES), group_max, 0.0, &mut added);
        let plan = &mut self.customers.plan;
        plan.schedule.extend(added);
        // Уже пришедшие не трогаются.
        plan.schedule[plan.spawned..].sort_by(f64::total_cmp);
        plan.total = total;
    }
}

// ---------- покупатели ----------

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum State {
    Outside,
    Entering,
    Shopping,
    ToShelf,
    Browsing,
    ToCheckout,
    Queued,
    AtRegister,
    ToCafe,
    ToSeat,
    Waiting,
    Eating,
    FromCafe,
    Leaving,
    Exiting,
    ThiefDecide,
    ThiefToShelf,
    Stealing,
    Fleeing,
    Escaping,
    Gone,
}

impl State {
    pub fn id(self) -> &'static str {
        match self {
            State::Outside => "outside",
            State::Entering => "entering",
            State::Shopping => "shopping",
            State::ToShelf => "to-shelf",
            State::Browsing => "browsing",
            State::ToCheckout => "to-checkout",
            State::Queued => "queued",
            State::AtRegister => "at-register",
            State::ToCafe => "to-cafe",
            State::ToSeat => "to-seat",
            State::Waiting => "waiting",
            State::Eating => "eating",
            State::FromCafe => "from-cafe",
            State::Leaving => "leaving",
            State::Exiting => "exiting",
            State::ThiefDecide => "thief-decide",
            State::ThiefToShelf => "thief-to-shelf",
            State::Stealing => "stealing",
            State::Fleeing => "fleeing",
            State::Escaping => "escaping",
            State::Gone => "gone",
        }
    }
}

/// Реплика над головой; слова выбирает клиент.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Say {
    Hello,
    Thanks,
    Missing(Product),
    Peace,
    Late,
}

impl Say {
    pub fn id(self) -> &'static str {
        match self {
            Say::Hello => "hello",
            Say::Thanks => "thanks",
            Say::Missing(_) => "missing",
            Say::Peace => "peace",
            Say::Late => "late",
        }
    }
}

pub struct Customer {
    pub id: Id,
    pub skin: usize,
    /// Постоянный покупатель: номер в REGULARS.
    pub regular: Option<usize>,
    pub scene: SceneId,
    pub body: Body,
    pub state: State,
    pub inside: bool,
    /// Список покупок, зафиксированный при входе.
    pub list: Vec<Product>,
    pub pending: Vec<Product>,
    pub skipped: Vec<Product>,
    pub rechecked: bool,
    pub basket: Vec<Unit>,
    pub scanned: usize,
    pub shelf: Option<Id>,
    /// Уже ходил за этим товаром к другому стеллажу.
    pub retried: bool,
    pub checkout: Option<Id>,
    pub timer: f64,
    pub is_thief: bool,
    pub stolen: Vec<Unit>,
    /// Сколько единиц вор хочет украсть.
    pub quota: usize,
    /// Ворота уже сработали на этого вора.
    pub alarmed: bool,
    /// Через сколько секунд в зале оставит пятно; None — не оставит.
    pub dirt_in: Option<f64>,
    /// Игровая минута, когда встал в очередь.
    pub queued_at: Option<f64>,
    /// Место в кафе — занято с оплаты до ухода из кафе.
    pub seat: Option<usize>,
    /// Реплика и сколько ещё секунд она видна.
    pub says: Option<(Say, f64)>,
}

impl Customer {
    pub(super) fn set(&mut self, state: State) {
        self.state = state;
        self.body.stop();
        self.timer = 0.0;
    }

    pub(super) fn say(&mut self, what: Say) {
        self.says = Some((what, SAY_SECONDS));
    }

    /// Вора можно задержать: уже украл и ещё несёт товар.
    pub fn is_detainable(&self) -> bool {
        self.is_thief && !self.stolen.is_empty() && self.state != State::Gone
    }

    /// Закончил с текущим товаром списка.
    fn next_product(&mut self) {
        self.pending.remove(0);
        self.retried = false;
        self.set(State::Shopping);
    }
}

#[derive(Default)]
pub struct Customers {
    pub list: Vec<Customer>,
    pub next_id: i64,
    pub plan: Plan,
    /// Очереди касс: касса → покупатели по порядку.
    pub queues: Vec<(Id, Vec<Id>)>,
    /// Ссора в очереди (quarrel.rs) и через сколько секунд проверить снова.
    pub quarrel: Option<Quarrel>,
    pub quarrel_in: f64,
}

impl Customers {
    pub fn queue(&self, checkout: &Id) -> &[Id] {
        self.queues.iter().find(|q| q.0 == *checkout).map_or(&[], |q| &q.1)
    }

    pub(super) fn queue_mut(&mut self, checkout: &Id) -> &mut Vec<Id> {
        let index = self.queues.iter().position(|q| q.0 == *checkout).unwrap_or_else(|| {
            self.queues.push((checkout.clone(), Vec::new()));
            self.queues.len() - 1
        });
        &mut self.queues[index].1
    }

    /// Покупатель, который стоит перед кассой и ждёт обслуживания.
    pub fn at_register(&mut self, checkout: &Id) -> Option<&mut Customer> {
        let first = self.queue(checkout).first()?.clone();
        self.list.iter_mut().find(|c| c.id == first).filter(|c| c.state == State::AtRegister)
    }

    pub fn get(&self, id: &Id) -> Option<&Customer> {
        self.list.iter().find(|c| c.id == *id)
    }

    pub fn get_mut(&mut self, id: &Id) -> Option<&mut Customer> {
        self.list.iter_mut().find(|c| c.id == *id)
    }
}

/// Где идёт покупатель: пол помещения или тротуар с проёмом входа или выхода.
#[derive(Clone, Copy)]
pub(super) enum Area {
    Inside,
    Street(&'static [Tile]),
}

pub(super) fn customer_passable(scene: &Scene, area: Area) -> impl Fn(Tile) -> bool + '_ {
    move |t| {
        !scene.map.is_solid(t)
            && match area {
                Area::Inside => scene.map.kind(t) == Kind::Floor,
                Area::Street(opening) => (scene.map.kind(t) == Kind::Sidewalk && !street::taken(&scene.map, t)) || opening.contains(&t),
            }
    }
}

/// Клетки, с которых работают с объектом: перед ним (ниже), иначе любая соседняя.
pub fn stand_goals(object: &Object, passable: impl Fn(Tile) -> bool) -> Vec<Tile> {
    let front: Vec<Tile> = object.tiles().map(|t| t.shift((0, 1))).filter(|t| passable(*t)).collect();
    if !front.is_empty() {
        return front;
    }
    let own: Vec<Tile> = object.tiles().collect();
    let around = own.iter().flat_map(|t| [(-1, 0), (1, 0), (0, -1)].map(|side| t.shift(side)));
    around.filter(|t| !own.contains(t)).collect()
}

/// Места очереди: первое — перед кассой, дальше влево по ряду, затем ближайшие свободные клетки.
fn queue_spots(passable: impl Fn(Tile) -> bool, checkout: &Object, count: usize) -> Vec<Tile> {
    let front = checkout.customer_spot();
    let mut spots = vec![front];
    let mut next = front.shift((-1, 0));
    while spots.len() < count && passable(next) {
        spots.push(next);
        next = next.shift((-1, 0));
    }
    let mut seen: std::collections::HashSet<Tile> = spots.iter().copied().collect();
    let mut head = 0;
    while spots.len() < count && head < spots.len() {
        let t = spots[head];
        head += 1;
        for side in [(-1, 0), (0, 1), (1, 0), (0, -1)] {
            let n = t.shift(side);
            if spots.len() < count && passable(n) && seen.insert(n) {
                spots.push(n);
            }
        }
    }
    spots
}

fn nearest<'a>(objects: impl Iterator<Item = &'a Object>, here: Tile) -> Option<&'a Object> {
    objects.min_by_key(|o| (o.col + 1 - here.col).abs() + (o.row - here.row).abs())
}

/// Места очередей, посчитанные за этот шаг: касса → клетки.
type QueueSpots = Vec<(Id, Vec<Tile>)>;

/// Кто пришёл.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Visitor {
    Common,
    Thief,
    /// Номер в REGULARS: своя внешность и свой список.
    Regular(usize),
}

/// Итог сканирования товара: оплатил ли покупатель.
pub enum Scan {
    Item,
    Paid,
}

impl Game {
    /// Новый покупатель на тротуаре у нижнего края сцены.
    pub(super) fn spawn_customer(&mut self, visitor: Visitor) {
        let (skin, mut list, regular) = match visitor {
            Visitor::Regular(index) => (REGULARS[index].skin, self.regulars.list_for(index), Some(index)),
            _ => (self.rng.below(SKINS), self.shopping_list(), None),
        };
        let is_thief = visitor == Visitor::Thief;
        let quota = if is_thief { STEAL_MIN + self.rng.below(STEAL_MAX - STEAL_MIN + 1) } else { 0 };
        let dirt_chance = DIRT_CHANCE * if self.events.is_rain() { RAIN_DIRT } else { 1.0 };
        let dirt_in = (self.rng.unit() < dirt_chance).then(|| self.rng.unit() * DIRT_DELAY_MAX);
        if is_thief {
            list.clear();
        }
        // Обход полок — в случайном порядке.
        let mut pending = list.clone();
        for i in (1..pending.len()).rev() {
            pending.swap(i, self.rng.below(i + 1));
        }
        let id = format!("cust-{:06}", self.customers.next_id).into();
        self.customers.next_id += 1;
        self.customers.list.push(Customer {
            id,
            skin,
            regular,
            scene: SceneId::Hall,
            body: Body::at(self.scenes[HALL].customer_spawn(), Dir::Up),
            state: State::Outside,
            inside: false,
            list,
            pending,
            skipped: Vec::new(),
            rechecked: false,
            basket: Vec::new(),
            scanned: 0,
            shelf: None,
            retried: false,
            checkout: None,
            timer: 0.0,
            is_thief,
            stolen: Vec::new(),
            quota,
            alarmed: false,
            dirt_in,
            queued_at: None,
            seat: None,
            says: None,
        });
    }

    /// Добавляет в список n разных товаров категории, которых там ещё нет.
    fn want(&mut self, category: ProductCategory, n: usize, list: &mut Vec<Product>) {
        let mut pool: Vec<Product> = Product::all().filter(|p| p.category() == category && !list.contains(p)).collect();
        for _ in 0..n.min(pool.len()) {
            list.push(pool.remove(self.rng.below(pool.len())));
        }
    }

    /// 1–5 разных продуктов и что-нибудь из других категорий, которыми торгует магазин; в праздник товары его
    /// категории нужны каждому. Если есть скидки, хотя бы один товар — со скидкой.
    fn shopping_list(&mut self) -> Vec<Product> {
        let extra = if self.is_open(Room::Parking) { PARKING_EXTRA_ITEMS } else { 0 };
        let count = LIST_MIN + extra + self.rng.below(LIST_MAX - LIST_MIN + 1);
        let mut list = Vec::new();
        self.want(ProductCategory::Regular, count, &mut list);
        for category in traded_categories(&self.scenes[HALL]) {
            if category != ProductCategory::Regular && self.rng.unit() < EXTRA_CATEGORY_CHANCE {
                let n = 1 + self.rng.below(EXTRA_CATEGORY_MAX);
                self.want(category, n, &mut list);
            }
            if self.events.today == Some(Event::Holiday { category }) {
                let n = 1 + self.rng.below(EXTRA_CATEGORY_MAX);
                self.want(category, n, &mut list);
            }
        }
        let discounted = &self.discounts.active;
        if !discounted.is_empty() && !discounted.iter().any(|d| list.contains(&d.0)) {
            let at = self.rng.below(list.len());
            list[at] = discounted[self.rng.below(discounted.len())].0;
        }
        list
    }

    pub(super) fn update_customers(&mut self, dt: f64) {
        while self.day.is_open() && self.day.minutes < DAY_END_MINUTES {
            let plan = &mut self.customers.plan;
            if plan.schedule.get(plan.spawned).is_none_or(|at| *at > self.day.minutes) {
                break;
            }
            plan.spawned += 1;
            self.spawn_customer(Visitor::Common);
            if self.rng.unit() < self.thief_chance() {
                self.spawn_customer(Visitor::Thief);
            }
        }
        // Постоянные приходят сверх плана дня.
        if self.day.is_open() {
            for index in self.regulars.arriving(self.day.minutes) {
                self.spawn_customer(Visitor::Regular(index));
            }
        }
        let mut list = std::mem::take(&mut self.customers.list);
        let mut inside = list.iter().filter(|c| c.inside).count();
        let mut spots = QueueSpots::new();
        for c in &mut list {
            let was_inside = c.inside;
            self.update_customer(dt, c, inside, &mut spots);
            inside = inside + usize::from(c.inside) - usize::from(was_inside);
        }
        list.retain(|c| c.state != State::Gone);
        self.customers.list = list;
        self.update_quarrel(dt);
    }

    fn thief_chance(&self) -> f64 {
        let cameras = self.scenes[HALL].objects.iter().filter(|o| o.equip == Equip::VideoCamera);
        cameras.fold(THIEF_CHANCE, |chance, _| chance * CAMERA_THIEF_FACTOR)
    }

    fn update_customer(&mut self, dt: f64, c: &mut Customer, inside: usize, spots: &mut QueueSpots) {
        c.body.is_moving = false;
        if let Some((_, left)) = &mut c.says {
            *left -= dt;
        }
        c.says = c.says.filter(|s| s.1 > 0.0);
        self.leave_dirt(dt, c);
        match c.state {
            State::Outside => {
                if inside < MAX_CUSTOMERS_INSIDE {
                    c.inside = true;
                    c.set(State::Entering);
                }
            }
            State::Entering => {
                if self.customer_walk(dt, c, Area::Street(&ENTRANCE), &ENTRANCE, Route::to("in")) {
                    if c.regular.is_some() {
                        c.say(Say::Hello);
                    }
                    c.set(if c.is_thief { State::ThiefDecide } else { State::Shopping });
                }
            }
            State::Shopping => self.decide(c),
            State::ToShelf => {
                if self.walk_to_shelf(dt, c, State::Shopping) {
                    c.set(State::Browsing);
                }
            }
            State::Browsing => {
                c.timer += dt;
                if c.timer >= BROWSE_SECONDS {
                    self.take_product(c);
                }
            }
            State::ToCheckout => self.join_queue(c),
            State::Queued => self.walk_queue(dt, c, spots),
            State::AtRegister => c.body.dir = Dir::Up,
            State::ToCafe | State::ToSeat | State::Waiting | State::Eating | State::FromCafe => self.update_guest(dt, c),
            State::Leaving => {
                if self.customer_walk(dt, c, Area::Inside, &EXIT, Route::to("exit")) {
                    c.inside = false;
                    c.set(State::Exiting);
                }
            }
            State::Exiting => {
                if self.customer_walk(dt, c, Area::Street(&EXIT), &[DESPAWN], Route::to("away")) {
                    c.state = State::Gone;
                }
            }
            State::ThiefDecide | State::ThiefToShelf | State::Stealing | State::Fleeing | State::Escaping => self.update_thief(dt, c),
            State::Gone => {}
        }
    }

    /// Гость кафе: через дверь зала к своему месту, ждёт заказ, ест и возвращается.
    fn update_guest(&mut self, dt: f64, c: &mut Customer) {
        let hall_door = CAFE_DOOR.shift((1, 0));
        match c.state {
            State::ToCafe => {
                if self.customer_walk(dt, c, Area::Inside, &[hall_door], Route::to("cafe")) {
                    c.scene = SceneId::Cafe;
                    c.body.place(CAFE_DOOR_INSIDE);
                    c.set(State::ToSeat);
                }
            }
            State::ToSeat => {
                let (seat, dir) = cafe_seat(c.seat.unwrap_or(0));
                if self.customer_walk(dt, c, Area::Inside, &[seat], Route::to("seat")) {
                    c.body.dir = dir;
                    c.set(State::Waiting);
                }
            }
            State::Waiting => {
                c.timer += dt;
                if c.timer >= CAFE_PATIENCE_SECONDS {
                    c.say(Say::Late);
                    self.notifications.push("Гость кафе не дождался заказа", NoticeKind::Warning);
                    c.set(State::FromCafe);
                }
            }
            State::Eating => {
                c.timer += dt;
                if c.timer >= EAT_SECONDS {
                    c.set(State::FromCafe);
                }
            }
            _ => {
                if self.customer_walk(dt, c, Area::Inside, &[CAFE_DOOR_INSIDE], Route::to("door")) {
                    c.scene = SceneId::Hall;
                    c.seat = None;
                    c.body.place(hall_door);
                    c.set(State::Leaving);
                }
            }
        }
    }

    fn customer_walk(&self, dt: f64, c: &mut Customer, area: Area, goals: &[Tile], route: Route) -> bool {
        let scene = &self.scenes[c.scene as usize];
        let speed = if matches!(c.state, State::Fleeing | State::Escaping) { THIEF_FLEE_SPEED } else { CUSTOMER_SPEED };
        c.body.walk_to(dt, &scene.map, customer_passable(scene, area), goals, route, speed)
    }

    /// Шаг к выбранному стеллажу; его убрали или закрыли — выбрать заново (состояние retry).
    fn walk_to_shelf(&self, dt: f64, c: &mut Customer, retry: State) -> bool {
        let hall = &self.scenes[HALL];
        let Some(shelf) = c.shelf.as_ref().and_then(|id| hall.object(id)).filter(|o| hall.is_reachable(o)) else {
            c.set(retry);
            return false;
        };
        let goals = stand_goals(shelf, customer_passable(hall, Area::Inside));
        let arrived = self.customer_walk(dt, c, Area::Inside, &goals, Route::object("shelf", &shelf.id));
        if arrived {
            c.body.dir = Dir::Up;
        }
        arrived
    }

    /// Пятно под покупателем, когда пришло время и под ним пол зала без другого пятна.
    fn leave_dirt(&mut self, dt: f64, c: &mut Customer) {
        let Some(left) = c.dirt_in.filter(|_| c.inside && c.scene == SceneId::Hall) else { return };
        let left = (left - dt).max(0.0);
        c.dirt_in = Some(left);
        let at = c.body.tile();
        if left == 0.0 && self.scenes[HALL].can_dirty(at) {
            let id = self.ids.create();
            self.scenes[HALL].dirt.push(super::world::Dirt { id, at });
            c.dirt_in = None;
        }
    }

    /// Следующий шаг покупок: товар списка, повторная проверка пропущенного, касса или уход.
    fn decide(&mut self, c: &mut Customer) {
        let hall = &self.scenes[HALL];
        if c.pending.is_empty() && !c.rechecked && !c.skipped.is_empty() {
            c.rechecked = true;
            (c.pending, c.skipped) = c.skipped.iter().copied().partition(|p| hall.offers(*p));
        }
        let Some(&product) = c.pending.first() else {
            if c.basket.is_empty() {
                match c.regular {
                    Some(index) => self.regular_visited(index, &c.list, &[]),
                    None => self.customers.plan.left_empty += 1,
                }
                c.set(State::Leaving);
            } else {
                c.set(State::ToCheckout);
            }
            return;
        };
        let mut shelf = nearest(hall.open_shelves().filter(|o| o.has_product(product)), c.body.tile());
        if shelf.is_none() {
            // Товара нет: идёт к случайному стеллажу и обнаруживает это там.
            let shelves: Vec<&Object> = hall.open_shelves().filter(|o| can_sell_on(product, o.equip)).collect();
            shelf = shelves.get(self.rng.below(shelves.len())).copied();
        }
        match shelf {
            Some(shelf) => {
                c.shelf = Some(shelf.id.clone());
                c.set(State::ToShelf);
            }
            None => self.missing_product(c, product),
        }
    }

    fn take_product(&mut self, c: &mut Customer) {
        let product = c.pending[0];
        let elsewhere = self.scenes[HALL].offers(product);
        let shelf = c.shelf.as_ref().and_then(|id| self.scenes[HALL].object_mut(id));
        let slot = shelf.and_then(|o| o.slots.iter_mut().find(|s| s.product == Some(product) && s.count > 0));
        match slot {
            Some(slot) if self.market.is_retail_allowed(product) => {
                c.basket.extend(slot.take_unit());
                c.next_product();
            }
            Some(_) => {
                // Дороже 200% закупочной не покупает.
                self.rep.note_price();
                c.next_product();
            }
            None if !c.retried && elsewhere => {
                // Пока шёл, здесь кончилось — один раз идёт к другому стеллажу.
                c.retried = true;
                c.set(State::Shopping);
            }
            None => self.missing_product(c, product),
        }
    }

    fn missing_product(&mut self, c: &mut Customer, product: Product) {
        // Штраф — только за товар, у которого есть место на полке; спрос на остальные виден в «Заказе».
        if self.scenes[HALL].has_place_for(product) {
            self.notifications.push(format!("Нет товара: {}", product.name()), NoticeKind::Warning);
            self.rep.note_missing(product);
        } else {
            self.market.price_mut(product).asked += 1;
        }
        c.say(Say::Missing(product));
        c.skipped.push(product);
        c.next_product();
    }

    /// Самая короткая очередь, при равенстве — случайная.
    fn join_queue(&mut self, c: &mut Customer) {
        let checkouts = || self.scenes[HALL].objects.iter().filter(|o| o.equip == Equip::Checkout);
        let length = |o: &Object| self.customers.queue(&o.id).len();
        let Some(shortest) = checkouts().map(length).min() else { return };
        let options: Vec<Id> = checkouts().filter(|o| length(o) == shortest).map(|o| o.id.clone()).collect();
        let checkout = options[self.rng.below(options.len())].clone();
        self.customers.queue_mut(&checkout).push(c.id.clone());
        c.checkout = Some(checkout);
        // При переходе к другой кассе ожидание не сбрасывается.
        c.queued_at.get_or_insert(self.day.minutes);
        c.set(State::Queued);
    }

    fn walk_queue(&mut self, dt: f64, c: &mut Customer, spots: &mut QueueSpots) {
        let Some(id) = c.checkout.clone() else { return c.set(State::ToCheckout) };
        let queue = self.customers.queue_mut(&id);
        let count = queue.len();
        let Some(index) = queue.iter().position(|q| *q == c.id) else { return c.set(State::ToCheckout) };
        let hall = &self.scenes[HALL];
        let Some(checkout) = hall.object(&id) else {
            // Кассу убрали — встать в другую.
            queue.remove(index);
            return c.set(State::ToCheckout);
        };
        let known = spots.iter().position(|s| s.0 == id && s.1.len() >= count);
        let known = known.unwrap_or_else(|| {
            spots.retain(|s| s.0 != id);
            spots.push((id.clone(), queue_spots(customer_passable(hall, Area::Inside), checkout, count)));
            spots.len() - 1
        });
        let places = &spots[known].1;
        let Some(&spot) = places.get(index) else { return };
        if self.customer_walk(dt, c, Area::Inside, &[spot], Route::object("queue", &id).numbered(index)) {
            if index == 0 {
                c.set(State::AtRegister);
                c.body.dir = Dir::Up;
            } else {
                let ahead = places[index - 1];
                c.body.dir = Dir::facing(f64::from(ahead.col - spot.col), f64::from(ahead.row - spot.row), c.body.dir);
            }
        }
    }

    /// Сканирует товар покупателя у кассы (с улучшением «Быстрый сканер» — сразу два); после последнего — оплата и уход. None — покупателя нет.
    pub(super) fn scan(&mut self, checkout: &Id) -> Option<Scan> {
        let units = 1 + self.progression.step(Upgrade::Scanner) as usize;
        let c = self.customers.at_register(checkout)?;
        c.scanned = (c.scanned + units).min(c.basket.len());
        if c.scanned < c.basket.len() {
            return Some(Scan::Item);
        }
        let basket = std::mem::take(&mut c.basket);
        c.scanned = 0;
        c.checkout = None;
        let (id, regular, list) = (c.id.clone(), c.regular, c.list.clone());
        self.customers.queue_mut(checkout).remove(0);
        let mut revenue = 0;
        for unit in &basket {
            revenue += discounted_price(self.market.price(unit.product).retail, self.discounts.percent(unit.product));
            self.market.price_mut(unit.product).sold_today += 1;
        }
        self.ledger.units_sold_today += basket.len() as i64;
        self.ledger.units_sold_total += basket.len() as i64;
        self.apply_money(Category::Sales, revenue);
        // Рабочая кофемашина в зале: часть покупателей берёт кофе с собой.
        let coffee = self.scenes[HALL].objects.iter().any(|o| o.equip == Equip::CoffeeMachine && o.broken.is_none());
        if coffee && self.rng.unit() < COFFEE_CHANCE {
            self.apply_money(Category::Coffee, COFFEE_CENTS);
            self.stats.coffee_sold += 1;
        }
        match regular {
            Some(index) => {
                let bought: Vec<Product> = basket.iter().map(|unit| unit.product).collect();
                self.regular_visited(index, &list, &bought);
            }
            None => self.customers.plan.served += 1,
        }
        self.stats.customers_served += 1;
        self.stats.served_today += 1;
        let says_thanks = regular.is_some() || self.customers.plan.served % THANKS_EVERY == 0;
        // В кафе — часть оплативших, пока есть места и не наступил вечер.
        let wants_cafe = self.is_open(Room::Cafe) && !self.day.is_after_hours() && self.rng.unit() < CAFE_CHANCE;
        let seat = if wants_cafe { free_seat(&self.customers.list) } else { None };
        if let Some(c) = self.customers.get_mut(&id) {
            if says_thanks {
                c.say(Say::Thanks);
            }
            c.seat = seat;
            c.set(if seat.is_some() { State::ToCafe } else { State::Leaving });
        }
        Some(Scan::Paid)
    }

    // ---------- воры ----------

    fn update_thief(&mut self, dt: f64, c: &mut Customer) {
        match c.state {
            State::ThiefDecide => {
                let stocked = self.scenes[HALL].open_shelves().filter(|o| !o.is_empty());
                match nearest(stocked, c.body.tile()) {
                    Some(shelf) => {
                        c.shelf = Some(shelf.id.clone());
                        c.set(State::ThiefToShelf);
                    }
                    None => c.set(if c.stolen.is_empty() { State::Leaving } else { State::Fleeing }),
                }
            }
            State::ThiefToShelf => {
                if self.walk_to_shelf(dt, c, State::ThiefDecide) {
                    c.set(State::Stealing);
                }
            }
            State::Stealing => {
                let spotted = |p: &super::walk::Player| p.scene == SceneId::Hall && hypot(p.x - c.body.x, p.y - c.body.y) <= SPOT_RADIUS;
                if self.sessions.iter().any(|s| spotted(&s.player)) {
                    return c.set(if c.stolen.is_empty() { State::Leaving } else { State::Fleeing });
                }
                c.timer += dt;
                if c.timer < STEAL_SECONDS {
                    return;
                }
                c.timer = 0.0;
                let shelf = c.shelf.as_ref().and_then(|id| self.scenes[HALL].object_mut(id));
                let unit = shelf.and_then(|o| o.slots.iter_mut().find(|s| s.count > 0)).and_then(|s| s.take_unit());
                match unit {
                    Some(unit) => {
                        c.stolen.push(unit);
                        if c.stolen.len() >= c.quota {
                            c.set(State::Fleeing);
                        }
                    }
                    None => c.set(State::ThiefDecide),
                }
            }
            State::Fleeing => {
                if self.customer_walk(dt, c, Area::Inside, &EXIT, Route::to("flee")) {
                    if !c.stolen.is_empty() && !c.alarmed {
                        c.alarmed = true;
                        self.alarm_seconds = ALARM_SECONDS;
                        self.notifications.push("Кража!", NoticeKind::Error);
                    }
                    c.inside = false;
                    c.set(State::Escaping);
                }
            }
            State::Escaping => {
                if self.customer_walk(dt, c, Area::Street(&EXIT), &[DESPAWN], Route::to("escape")) {
                    if !c.stolen.is_empty() {
                        self.notifications.push(format!("Вор ушёл с товаром: {} шт.", c.stolen.len()), NoticeKind::Warning);
                    }
                    c.stolen.clear();
                    c.state = State::Gone;
                }
            }
            _ => {}
        }
    }

    /// Задержание: вор бросает украденное на пол и убегает без него.
    pub(super) fn detain(&mut self, thief: &Id) -> bool {
        let Some(c) = self.customers.list.iter_mut().find(|c| c.id == *thief && c.is_detainable()) else { return false };
        let stolen = std::mem::take(&mut c.stolen);
        c.quota = 0;
        if !matches!(c.state, State::Escaping | State::Fleeing) {
            c.set(State::Fleeing);
        }
        let (x, y) = (c.body.x, c.body.y);
        let count = stolen.len();
        let radius = if count > 1 { SCATTER_RADIUS } else { 0.0 };
        for (i, unit) in stolen.into_iter().enumerate() {
            let angle = (i as f64 / count as f64) * std::f64::consts::PI * 2.0;
            let goods = Item::new(&mut self.ids, ItemKind::Goods { product: unit.product, unit_cost: unit.unit_cost });
            self.scenes[HALL].drop_item(goods, x + angle.cos() * radius, y + angle.sin() * radius * 0.6);
        }
        self.stats.thieves_caught += 1;
        self.notifications.push(format!("Вор задержан: бросил {count} шт."), NoticeKind::Info);
        true
    }

    /// Кто-то ждёт у кассы дольше порога — причина для штрафа.
    pub(super) fn has_long_queue(&self) -> bool {
        let limit = Reason::QUEUE_WAIT_MINUTES + PATIENCE_MINUTES * self.progression.step(Upgrade::Patience) as f64;
        self.customers.list.iter().any(|c| {
            matches!(c.state, State::Queued | State::AtRegister)
                && c.queued_at.is_some_and(|at| self.day.minutes - at > limit)
        })
    }
}
