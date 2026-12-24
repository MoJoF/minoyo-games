//! Симуляция магазина — та же игра, что в браузере (supermarket/client/src/game), правило в правило.
//! Сеть её не касается: комната (room.rs) передаёт намерения и команды и рассылает состояние.
//! Правишь правила — правь обе стороны; расхождение ловит сверка (tests/parity.rs).

pub mod breakdowns;
pub mod build;
pub mod catalog;
pub mod commands;
pub mod customers;
pub mod economy;
pub mod events;
pub mod interaction;
pub mod items;
pub mod math;
pub mod net_state;
pub mod progress;
pub mod quarrel;
pub mod regulars;
pub mod robot;
pub mod rooms;
pub mod save;
pub mod staff;
pub mod stars;
pub mod street;
pub mod upgrades;
pub mod walk;
pub mod world;

use std::borrow::Cow;

use breakdowns::REPAIR_SECONDS;
use build::Build;
use catalog::{Equip, Product, SLOT_CAPACITY_STEPS};
use commands::History;
use customers::{Customers, State};
use economy::{Category, Day, DayStats, Discounts, Ledger, Market, Phase, Progression, Stats, DAY_SUMMARY_SECONDS};
use events::{traded_products, DayEvents};
use interaction::{About, Grid, Interaction, Press, Rect, Target, INTERACT_RADIUS};
use items::{can_stock, can_take, stock_to_slot, take_from_slot, Item, ItemKind, TransferTimer, BOX_CAPACITY, EMPTY_BOX_REWARD_CENTS, RACK_COLUMNS};
use math::{hypot, round, Rng};
use progress::{Card, NoticeKind, Notifications, Reputation};
use quarrel::{CALM_SECONDS, QUARREL_CHECK_SECONDS};
use regulars::Regulars;
use rooms::{Room, BAKE_COLUMNS, ROOM_COUNT, SERVE_SECONDS};
use staff::Staff;
use stars::Stars;
use upgrades::{Upgrade, RENT_PERCENT, SHOES_SPEED};
use walk::{Dir, Player, PLAYER_SPEED};
use world::{floor_point, tile, Id, Object, ObjectIds, Scene, SceneId, Tile, FOOT, SCENES, TILE};

const HALL: usize = SceneId::Hall as usize;
const OFFICE: usize = SceneId::Office as usize;
const WAREHOUSE: usize = SceneId::Warehouse as usize;

/// Успех или причина отказа, которую увидит игрок.
pub type Outcome = Result<(), &'static str>;

/// Сколько секунд видно «+$8» у баланса и надпись над полкой.
const BALANCE_CHANGE_SECONDS: f64 = 2.0;
const POPUP_SECONDS: f64 = 1.0;
const ACHIEVEMENT_CHECK_SECONDS: f64 = 0.5;
/// Уборка пятна; уборщик быстрее с опытом.
const CLEAN_SECONDS: f64 = 3.0;

/// Аренда за день и прибавка за каждое расширение.
const BASE_RENT_CENTS: i64 = 100_00;
const RENT_PER_EXPANSION_CENTS: i64 = 40_00;

/// Где игроки появляются и начинают день: зал, у двери в кабинет.
const DAY_START_TILE: Tile = tile(1, 7);
/// Место швабры в кабинете.
const MOP_HOME: Tile = tile(7, 4);
/// Размер области подбора предмета, px.
const PICKUP_SIZE: f64 = 20.0;

/// Намерение игрока на один шаг.
#[derive(Clone, Default)]
pub struct Intent {
    /// Движение: −1…1 по осям.
    pub direction: (f64, f64),
    pub press: Press,
    pub take_pressed: bool,
    pub take_held: bool,
    pub drop_pressed: bool,
    pub undo_pressed: bool,
    pub redo_pressed: bool,
    pub build_tile: Option<Tile>,
}

/// Товар с полки переходит в коробку, пока зажата кнопка «забрать».
pub struct Transfer {
    pub shelf: Id,
    pub slot: usize,
    timer: TransferTimer,
}

/// Что игрок сделал за день — для итогов совместной игры.
#[derive(Clone, Default)]
pub struct Work {
    pub served: i64,
    pub stocked: i64,
    pub cleaned: i64,
    pub caught: i64,
    pub repaired: i64,
}

/// Персонажей по кругу для игроков, которые не выбрали своего.
const PLAYER_SKINS: i64 = 20;

/// Игрок в общей симуляции.
pub struct Session {
    pub id: Id,
    pub nickname: String,
    /// Номер входа: определяет внешность, пока игрок не выбрал сам.
    pub order: i64,
    pub skin: usize,
    pub player: Player,
    pub interaction: Interaction,
    /// Предмет в руках — только один.
    pub carrying: Option<Item>,
    pub transfer: Option<Transfer>,
    /// Касса, за которой стоит.
    pub cashier: Option<Id>,
    pub computer_open: bool,
    pub build: Option<Build>,
    pub menu_open: bool,
    pub work: Work,
    /// Связь потеряна: персонаж стоит, пока сервер ждёт возвращения.
    pub offline: bool,
    // Для клиента этого игрока: последний обработанный ввод, шаги без ввода и ping, мс.
    pub input_seq: i64,
    pub input_owed: usize,
    pub ping: Option<f64>,
}

impl Session {
    fn new(id: Id, nickname: String, order: i64, player: Player) -> Session {
        Session {
            id,
            nickname,
            order,
            skin: order.rem_euclid(PLAYER_SKINS) as usize,
            player,
            interaction: Interaction::default(),
            carrying: None,
            transfer: None,
            cashier: None,
            computer_open: false,
            build: None,
            menu_open: false,
            work: Work::default(),
            offline: false,
            input_seq: 0,
            input_owed: 0,
            ping: None,
        }
    }

    /// Компьютером пользуется один игрок; строительство — тоже за компьютером.
    fn uses_computer(&self) -> bool {
        self.computer_open || self.build.is_some()
    }

    pub fn close_computer(&mut self) {
        self.computer_open = false;
        self.build = None;
    }
}

/// Итоги закончившегося дня, пока они на экране.
pub struct DaySummary {
    pub day: i64,
    pub stats: DayStats,
    pub reputation: (f64, f64),
    pub goal_done: bool,
    /// Новая звезда: сколько их стало.
    pub star: Option<i64>,
    /// Кто что сделал: только в совместной игре.
    pub players: Vec<(String, Work)>,
    pub remaining: f64,
}

/// Поражение: денег не хватило на аренду.
pub struct Defeat {
    pub day: i64,
    pub reason: Cow<'static, str>,
    pub stats: DayStats,
}

/// Надпись над полкой: «+16», «-1».
pub struct Popup {
    pub scene: SceneId,
    pub object: Id,
    pub slot: usize,
    pub text: String,
    pub remaining: f64,
}

/// Попытка задержать вора за текущий шаг: кого, какой игрок и с какого расстояния.
struct Catch {
    thief: Id,
    session: usize,
    distance: f64,
}

pub struct Game {
    pub rng: Rng,
    pub ids: ObjectIds,
    pub scenes: [Scene; SCENES.len()],
    /// Игроки по порядку входа; первый — Host.
    pub sessions: Vec<Session>,
    pub ledger: Ledger,
    pub market: Market,
    pub discounts: Discounts,
    pub progression: Progression,
    pub events: DayEvents,
    pub stats: Stats,
    pub stars: Stars,
    /// Открытые помещения, в порядке rooms::Room.
    pub rooms: [bool; ROOM_COUNT],
    pub regulars: Regulars,
    /// Шаг обучения первого дня; stars::TUTORIAL_DONE — пройдено.
    pub tutorial: i64,
    pub achievements: Vec<Card>,
    achievement_timer: f64,
    pub rep: Reputation,
    pub day: Day,
    /// Купленные расширения по помещениям.
    pub expansions_by: [i64; SCENES.len()],
    pub staff: Staff,
    pub day_summary: Option<DaySummary>,
    pub defeat: Option<Defeat>,
    pub shop_name: Option<String>,
    pub customers: Customers,
    /// Сколько ещё секунд мигают антикражные ворота.
    pub alarm_seconds: f64,
    pub notifications: Notifications,
    /// Изменения баланса для надписи у него: сумма и сколько ещё видна.
    pub balance_changes: Vec<(i64, f64)>,
    pub popups: Vec<Popup>,
    history: History,
}

impl Game {
    pub fn new(rng: Rng, host: Id) -> Game {
        let mut ids = ObjectIds { next: 1 };
        let mut scenes = SCENES.map(|id| Scene::new(id, &mut ids));
        let mop = Item::new(&mut ids, ItemKind::Mop);
        let (x, y) = floor_point(MOP_HOME);
        scenes[OFFICE].drop_item(mop, x, y);
        Game {
            rng,
            ids,
            scenes,
            sessions: vec![Session::new(host, String::new(), 0, Player::at(SceneId::Office, tile(4, 6)))],
            ledger: Ledger::new(),
            market: Market::new(),
            discounts: Discounts::default(),
            progression: Progression::default(),
            events: DayEvents::new(),
            stats: Stats::default(),
            stars: Stars::default(),
            rooms: [false; ROOM_COUNT],
            regulars: Regulars::default(),
            tutorial: 0,
            achievements: Vec::new(),
            achievement_timer: 0.0,
            rep: Reputation::new(),
            day: Day::new(),
            expansions_by: [0; SCENES.len()],
            staff: Staff::default(),
            day_summary: None,
            defeat: None,
            shop_name: None,
            customers: Customers { next_id: 1, quarrel_in: QUARREL_CHECK_SECONDS, ..Customers::default() },
            alarm_seconds: 0.0,
            notifications: Notifications::default(),
            balance_changes: Vec::new(),
            popups: Vec::new(),
            history: History::default(),
        }
    }

    // ---------- игроки ----------

    pub fn session_mut(&mut self, id: &str) -> Option<&mut Session> {
        self.sessions.iter_mut().find(|s| &*s.id == id)
    }

    pub fn add_session(&mut self, id: Id, nickname: String, order: i64) {
        self.sessions.push(Session::new(id, nickname, order, Player::at(SceneId::Hall, DAY_START_TILE)));
    }

    /// Связь потеряна: швабра — в кабинет, начатая оплата на кассе отменяется, перекладывание прерывается.
    /// Компьютер и коробка остаются за игроком.
    pub fn set_offline(&mut self, id: &str, offline: bool) {
        let Some(session) = self.sessions.iter_mut().find(|s| &*s.id == id) else { return };
        session.offline = offline;
        if !offline {
            return;
        }
        session.transfer = None;
        if let Some(customer) = session.cashier.take().and_then(|checkout| self.customers.at_register(&checkout)) {
            customer.scanned = 0;
        }
        if session.carrying.as_ref().is_some_and(Item::is_mop) {
            self.return_mop();
        }
    }

    /// Игрок ушёл: швабра возвращается в кабинет, коробка остаётся на полу. Host удалить нельзя.
    pub fn remove_session(&mut self, id: &str) {
        let Some(index) = self.sessions.iter().position(|s| &*s.id == id).filter(|i| *i > 0) else { return };
        if self.sessions[index].carrying.as_ref().is_some_and(Item::is_mop) {
            self.return_mop();
        }
        self.drop_carried(index);
        self.sessions.remove(index);
    }

    fn drop_carried(&mut self, index: usize) {
        let Session { carrying, player, .. } = &mut self.sessions[index];
        if let Some(item) = carrying.take() {
            self.scenes[player.scene as usize].drop_item(item, player.x, player.y);
        }
    }

    fn player_at_checkout(&self, checkout: &Id) -> bool {
        self.sessions.iter().any(|s| s.cashier.as_ref() == Some(checkout))
    }

    /// Оборудование переносят в режиме строительства: взаимодействовать с ним нельзя.
    fn is_moving(&self, object: &Id) -> bool {
        self.sessions.iter().any(|s| s.build.as_ref().and_then(|b| b.held.as_ref()).is_some_and(|h| h.id == *object))
    }

    fn is_cleaned_by_player(&self, dirt: &Id) -> bool {
        self.sessions.iter().any(|s| matches!(&s.interaction.hold, Some((Target { about: About::Dirt(id), .. }, _)) if id == dirt))
    }

    fn computer_taken_by_other(&self, index: usize) -> bool {
        self.sessions.iter().enumerate().any(|(i, s)| i != index && s.uses_computer())
    }

    // ---------- деньги и рабочий день ----------

    fn apply_money(&mut self, category: Category, cents: i64) {
        if cents == 0 {
            return;
        }
        self.ledger.record(category, cents);
        self.balance_changes.push((cents, BALANCE_CHANGE_SECONDS));
        match category {
            Category::Sales => self.progression.update(self.ledger.gross_revenue),
            Category::Boxes => self.stats.boxes_trashed += 1,
            _ => {}
        }
    }

    /// Аренда за день; улучшение «Договор аренды» делает её дешевле.
    fn rent(&self) -> i64 {
        let full = BASE_RENT_CENTS + RENT_PER_EXPANSION_CENTS * self.expansions();
        round((full * (100 - RENT_PERCENT * self.progression.step(Upgrade::Rent))) as f64 / 100.0) as i64
    }

    /// Сколько товара помещается в один слот полки.
    pub fn slot_capacity(&self) -> i64 {
        SLOT_CAPACITY_STEPS[self.progression.step(Upgrade::ShelfCapacity) as usize]
    }

    fn player_speed(&self) -> f64 {
        PLAYER_SPEED * (1.0 + SHOES_SPEED * self.progression.step(Upgrade::Shoes) as f64)
    }

    fn start_work_day(&mut self) -> Outcome {
        self.day.start()?;
        self.market.start_day();
        self.plan_breakdowns();
        self.plan_customers();
        self.start_day_regulars();
        self.start_day_events();
        self.rep.start_day(self.day.minutes);
        Ok(())
    }

    /// Закрытие магазина: после 22:00 и без покупателей. Списывается аренда; не хватает денег — поражение (true).
    fn end_work_day(&mut self) -> Result<bool, &'static str> {
        self.day.can_end(self.customers.list.len())?;
        for session in &mut self.sessions {
            session.close_computer();
        }
        let rent = self.rent();
        if !self.ledger.can_afford(rent) {
            self.day.phase = Phase::Defeat;
            self.defeat = Some(Defeat { day: self.day.day, reason: "Не хватило денег на аренду".into(), stats: self.ledger.day_stats() });
            return Ok(true);
        }
        self.apply_money(Category::Rent, -rent);
        let tax = economy::tax_cents(self.ledger.day_stats().revenue).min(self.ledger.balance);
        if tax > 0 {
            self.apply_money(Category::Tax, -tax);
        }
        // Неподобранный брошенный товар исчезает, швабра возвращается в кабинет, коробки из рук — на пол.
        for scene in &mut self.scenes {
            scene.items.retain(|it| !it.is_goods());
        }
        self.return_mop();
        for index in 0..self.sessions.len() {
            if self.sessions[index].carrying.as_ref().is_some_and(Item::is_box) {
                self.sessions[index].transfer = None;
                self.drop_carried(index);
            }
        }
        let rep = self.rep.end_day(self.progression.step(Upgrade::Courtesy) as f64, traded_products(&self.scenes[HALL]).len());
        self.end_day_events();
        let star = self.end_day_stars().then_some(self.stars.count);
        if rep.missing_amount != 0.0 {
            let text = format!("Репутация {}: нет товара ({})", rep.missing_amount, rep.missing);
            self.notifications.push(text, NoticeKind::Warning);
        }
        self.day.phase = Phase::Summary;
        let stats = self.ledger.day_stats();
        self.stats.history.push(economy::DayRecord {
            day: self.day.day,
            revenue: stats.revenue,
            expenses: stats.expenses_total(),
            profit: stats.profit(),
            units_sold: stats.units_sold,
            customers: self.stats.served_today,
            reputation: self.rep.value,
        });
        self.achievement_timer = ACHIEVEMENT_CHECK_SECONDS;
        self.announce_achievements();
        self.day_summary = Some(DaySummary {
            day: self.day.day,
            stats,
            reputation: (self.rep.day_start_value, self.rep.value),
            goal_done: self.events.goal.done,
            star,
            players: self.sessions.iter().filter(|_| self.sessions.len() > 1).map(|s| (s.nickname.clone(), s.work.clone())).collect(),
            remaining: DAY_SUMMARY_SECONDS,
        });
        Ok(false)
    }

    /// Утро: новые закупочные цены, скидки сняты, зарплаты списаны; игроки — в зале.
    fn begin_next_day(&mut self) {
        self.day_summary = None;
        self.day.next_day();
        self.ledger.new_day();
        self.stats.served_today = 0;
        self.market.new_day();
        self.discounts.new_day();
        let (deficit, fired) = self.pay_salaries();
        if fired > 0 {
            let dollars = (deficit as f64 / 100.0).ceil();
            self.notifications.push(format!("Не хватило ${dollars} на зарплаты. Уволено: {fired}"), NoticeKind::Error);
        }
        self.new_day_events();
        for session in &mut self.sessions {
            session.work = Work::default();
            session.transfer = None;
            session.cashier = None;
            session.player.place(SceneId::Hall, DAY_START_TILE);
        }
    }

    /// Швабра одна: из рук или с пола любой сцены — на место в кабинете.
    fn return_mop(&mut self) {
        let held = self.sessions.iter_mut().find_map(|s| s.carrying.take_if(|it| it.is_mop()));
        let mop = held.or_else(|| {
            self.scenes.iter_mut().find_map(|s| s.items.iter().position(Item::is_mop).map(|i| s.items.remove(i)))
        });
        if let Some(mop) = mop {
            let (x, y) = floor_point(MOP_HOME);
            self.scenes[OFFICE].drop_item(mop, x, y);
        }
    }

    // ---------- шаг ----------

    /// Шаг симуляции: общий мир, затем игроки по порядку входа — в споре за предмет или кассу побеждает первый.
    /// `intents` — по одному на игрока, в том же порядке.
    pub fn update(&mut self, dt: f64, intents: &[Intent]) {
        // Поражение: игра стоит.
        if self.defeat.is_some() {
            return;
        }
        self.update_world(dt);
        let idle = Intent::default();
        let mut caught = Vec::new();
        for index in 0..self.sessions.len() {
            let intent = if self.sessions[index].offline { &idle } else { intents.get(index).unwrap_or(&idle) };
            self.update_session(dt, index, intent, &mut caught);
        }
        // Одного вора могут задержать сразу несколько игроков — после шагов всех: засчитывается ближайшему.
        let mut winners: Vec<Catch> = Vec::new();
        for attempt in caught {
            match winners.iter_mut().find(|w| w.thief == attempt.thief) {
                Some(best) if attempt.distance < best.distance => *best = attempt,
                Some(_) => {}
                None => winners.push(attempt),
            }
        }
        for Catch { thief, session, .. } in winners {
            if self.detain(&thief) {
                self.sessions[session].work.caught += 1;
            }
        }
    }

    fn update_world(&mut self, dt: f64) {
        if let Some(summary) = &mut self.day_summary {
            summary.remaining -= dt;
            if summary.remaining <= 0.0 {
                self.begin_next_day();
            }
        }
        self.day.update(dt);
        for change in &mut self.balance_changes {
            change.1 -= dt;
        }
        self.balance_changes.retain(|c| c.1 > 0.0);
        self.alarm_seconds = (self.alarm_seconds - dt).max(0.0);
        for popup in &mut self.popups {
            popup.remaining -= dt;
        }
        self.popups.retain(|p| p.remaining > 0.0);
        self.achievement_timer -= dt;
        if self.achievement_timer <= 0.0 {
            self.achievement_timer = ACHIEVEMENT_CHECK_SECONDS;
            self.announce_achievements();
        }
        self.update_reputation(dt);
        self.update_customers(dt);
        self.update_staff(dt);
        self.update_robots(dt);
        self.update_breakdowns(dt);
        self.update_bakery(dt);
        self.update_events();
        self.update_tutorial();
        self.notifications.update(dt, self.sessions[0].computer_open);
    }

    fn update_session(&mut self, dt: f64, index: usize, intent: &Intent, caught: &mut Vec<Catch>) {
        const STAND: (f64, f64) = (0.0, 0.0);
        let speed = self.player_speed();
        let parking = self.is_open(Room::Parking);
        let session = &mut self.sessions[index];
        if session.computer_open || session.menu_open {
            return session.player.update(dt, STAND, speed, &self.scenes, parking);
        }
        if let Some(mut build) = session.build.take() {
            session.player.update(dt, STAND, speed, &self.scenes, parking);
            self.update_build(dt, index, &mut build, intent);
            let session = &mut self.sessions[index];
            session.build = (!session.computer_open).then_some(build);
            return;
        }
        if session.cashier.is_some() {
            return self.update_cashier(dt, index, intent);
        }
        // Во время действия и перекладывания игрок неподвижен.
        let busy = session.interaction.is_holding() || session.transfer.is_some();
        session.player.update(dt, if busy { STAND } else { intent.direction }, speed, &self.scenes, parking);

        let targets = self.targets(index);
        let session = &mut self.sessions[index];
        let player = &session.player;
        let scene = &self.scenes[player.scene as usize];
        let done =
            session.interaction.update(dt, (player.x, player.y), player.is_moving, (scene.id, &scene.map), targets, &intent.press);
        if let Some(target) = done {
            self.interact(index, target, caught);
        }
        if self.sessions[index].transfer.is_none() {
            if intent.drop_pressed && !self.sessions[index].interaction.is_holding() {
                self.drop_carried(index);
            }
            if intent.take_pressed {
                self.start_transfer(index);
            }
        }
        self.update_transfer(dt, index, intent.take_held);
    }

    /// За кассой: E сканирует товар покупателя, после последнего он платит; Q — выйти.
    fn update_cashier(&mut self, dt: f64, index: usize, intent: &Intent) {
        let session = &mut self.sessions[index];
        session.player.update(dt, (0.0, 0.0), PLAYER_SPEED, &self.scenes, false);
        // Целей нет: выбор сбрасывается, сообщения продолжают гаснуть.
        let player = &session.player;
        let scene = &self.scenes[player.scene as usize];
        session.interaction.update(dt, (player.x, player.y), false, (scene.id, &scene.map), Vec::new(), &Press::default());
        if intent.drop_pressed {
            session.cashier = None;
        } else if intent.press.pressed || intent.press.point_click {
            let Some(checkout) = session.cashier.clone() else { return };
            match self.scan(&checkout) {
                None => self.sessions[index].interaction.show_message("Нет покупателя"),
                Some(customers::Scan::Paid) => self.sessions[index].work.served += 1,
                Some(customers::Scan::Item) => {}
            }
        }
    }

    // ---------- цели ----------

    /// Цели рядом с игроком. Вор с товаром — единственная: полки и коробки рядом не мешают.
    fn targets(&self, index: usize) -> Vec<Target> {
        let session = &self.sessions[index];
        let player = &session.player;
        let scene = &self.scenes[player.scene as usize];
        let target = |id: String, rect: Rect, refusal, about| Target { id, scene: scene.id, rect, hold_seconds: 0.0, refusal, about };

        if scene.id == SceneId::Hall {
            let body = |x: f64, y: f64| Rect { x: x - TILE * 0.4, y: y - TILE * 1.4, w: TILE * 0.8, h: TILE * 1.4 };
            let thieves = self.customers.list.iter().filter(|c| c.is_detainable()).map(|c| (c, body(c.body.x, c.body.y)));
            let near: Vec<Target> = thieves
                .filter(|(_, rect)| rect.distance(player.x, player.y) <= INTERACT_RADIUS)
                .map(|(c, rect)| target(format!("thief:{}", c.id), rect, None, About::Thief(c.id.clone())))
                .collect();
            if !near.is_empty() {
                return near;
            }
        }

        // Далёкие цели отсеял бы и выбор, но так для них не создаются строки.
        let is_near = |rect: &Rect| rect.distance(player.x, player.y - FOOT / 2.0) <= INTERACT_RADIUS;
        let mut targets = Vec::new();
        let pickup = |x: f64, y: f64| Rect { x: x - PICKUP_SIZE / 2.0, y: y - PICKUP_SIZE, w: PICKUP_SIZE, h: PICKUP_SIZE };
        if scene.items.iter().any(|it| is_near(&pickup(it.x, it.y))) {
            for item in scene.top_items() {
                let rect = pickup(item.x, item.y);
                if is_near(&rect) {
                    targets.push(target(item.id.to_string(), rect, None, About::Item(item.id.clone())));
                }
            }
        }
        for object in &scene.objects {
            let (x, y) = (f64::from(object.col) * TILE, f64::from(object.row) * TILE);
            let rect = Rect { x, y, w: f64::from(object.equip.info().cols) * TILE, h: TILE };
            if is_near(&rect) {
                self.object_targets(index, object, rect, &mut targets, &target);
            }
        }
        let mop = session.carrying.as_ref().map(Item::is_mop);
        if mop != Some(false) {
            for spot in &scene.dirt {
                let (x, y) = (f64::from(spot.at.col) * TILE + 4.0, f64::from(spot.at.row) * TILE + 4.0);
                let rect = Rect { x, y, w: TILE - 8.0, h: TILE - 8.0 };
                if !is_near(&rect) {
                    continue;
                }
                let refusal = if self.staff.is_cleaning(&spot.id) {
                    Some("Убирает уборщик")
                } else {
                    mop.is_none().then_some("Нужна швабра")
                };
                let id = format!("dirt:{}", spot.id);
                targets.push(Target { hold_seconds: CLEAN_SECONDS, ..target(id, rect, refusal, About::Dirt(spot.id.clone())) });
            }
        }
        // Гости кафе, которые ждут заказ, и ссора в очереди: удерживать E рядом.
        let around = |x: f64, y: f64| Rect { x: x - TILE * 0.4, y: y - TILE * 0.9, w: TILE * 0.8, h: TILE * 0.9 };
        if scene.id == SceneId::Cafe {
            for guest in self.customers.list.iter().filter(|c| c.state == State::Waiting) {
                let rect = around(guest.body.x, guest.body.y);
                if !is_near(&rect) {
                    continue;
                }
                let refusal = if self.staff.is_serving(&guest.id) {
                    Some("Подаёт бариста")
                } else {
                    session.carrying.as_ref().map(|_| "Руки заняты")
                };
                let about = About::Guest(guest.id.clone());
                targets.push(Target { hold_seconds: SERVE_SECONDS, ..target(format!("guest:{}", guest.id), rect, refusal, about) });
            }
        }
        if let Some(q) = self.customers.quarrel.as_ref().filter(|_| scene.id == SceneId::Hall) {
            if let (Some(a), Some(b)) = (self.customers.get(&q.a), self.customers.get(&q.b)) {
                let rect = around((a.body.x + b.body.x) / 2.0, (a.body.y + b.body.y) / 2.0);
                targets.push(Target { hold_seconds: CALM_SECONDS, ..target("quarrel".to_owned(), rect, None, About::Quarrel) });
            }
        }
        targets
    }

    /// Цели одного оборудования — по тому, что в руках. У стеллажа целью становится отдельная полка или место.
    fn object_targets(
        &self,
        index: usize,
        object: &Object,
        rect: Rect,
        targets: &mut Vec<Target>,
        target: &impl Fn(String, Rect, Option<&'static str>, About) -> Target,
    ) {
        let carrying = self.sessions[index].carrying.as_ref();
        let id = &object.id;
        let mut whole = |refusal, about| targets.push(target(id.to_string(), rect, refusal, about));
        let is_rack = object.equip.has_cells();
        if self.is_moving(id) {
            let reason = if object.is_shelf() || is_rack { "Стеллаж переносят" } else { "Оборудование переносят" };
            return whole(Some(reason), About::Object(id.clone()));
        }
        if self.staff.is_busy(id) {
            let reason = if object.equip == Equip::Checkout { "Касса занята" } else { "Занято сотрудником" };
            return whole(Some(reason), About::Object(id.clone()));
        }
        if object.broken.is_some() && carrying.is_none() {
            // Чинят с пустыми руками; с коробкой товар можно забрать и из сломанного.
            let repair = target(format!("repair:{id}"), rect, None, About::Repair(id.clone()));
            return targets.push(Target { hold_seconds: REPAIR_SECONDS, ..repair });
        }
        // Часть стеллажа шириной rect.w / columns: ближайшая к игроку выбирается первой.
        let part = |i: usize, columns: usize| {
            let w = rect.w / columns as f64;
            Rect { x: rect.x + (i % columns) as f64 * w, w, ..rect }
        };
        let grid = |i: usize, columns: usize, priority| Grid { group: id.clone(), row: (i / columns) as i32, col: (i % columns) as i32, priority };
        match object.equip {
            Equip::ComputerDesk => {
                let taken = self.computer_taken_by_other(index);
                whole(taken.then_some("Компьютер занят"), About::Computer);
            }
            Equip::Checkout => {
                let refusal = if self.player_at_checkout(id) { Some("Касса занята") } else { carrying.map(|_| "Руки заняты") };
                whole(refusal, About::Checkout(id.clone()));
            }
            Equip::WarehouseRack => {
                // С коробкой — свободные места, с пустыми руками — занятые.
                if carrying.is_some_and(|it| !it.is_box()) {
                    return;
                }
                let before = targets.len();
                for (i, _) in object.cells.iter().enumerate().filter(|(_, cell)| cell.is_some() != carrying.is_some()) {
                    let about = About::Cell { object: id.clone(), index: i, grid: grid(i, RACK_COLUMNS, 0) };
                    targets.push(target(format!("{id}@{i}"), part(i, RACK_COLUMNS), None, about));
                }
                if targets.len() == before && carrying.is_some() {
                    targets.push(target(id.to_string(), rect, Some("На стеллаже нет места"), About::Object(id.clone())));
                }
            }
            Equip::Oven => {
                let refusal = if object.baking.is_some() { Some("Ещё печётся") } else { carrying.map(|_| "Руки заняты") };
                if refusal.is_some() || object.ready.is_some() {
                    return whole(refusal, About::Oven(id.clone()));
                }
                for (i, product) in Product::baked().enumerate() {
                    let about = About::Bake { oven: id.clone(), product, grid: grid(i, BAKE_COLUMNS, 0) };
                    targets.push(target(format!("bake:{id}:{i}"), part(i, BAKE_COLUMNS), None, about));
                }
            }
            Equip::TrashCan => {
                if let Some(count) = carrying.and_then(Item::box_count) {
                    whole((count > 0).then_some("Выбросить можно только пустую коробку"), About::Object(id.clone()));
                }
            }
            _ if object.is_shelf() => {
                let Some((item, count)) = carrying.and_then(|it| Some((it, it.box_count()?))) else { return };
                let before = targets.len();
                let columns = object.equip.info().slot_columns;
                let capacity = self.slot_capacity();
                for (i, slot) in object.slots.iter().enumerate() {
                    let (put, take) = (can_stock(object, i, item, capacity), can_take(object, i, item));
                    if !put && !take {
                        continue;
                    }
                    // Сначала — полка с тем же товаром или та, где он стоял, потом свободная.
                    let other = count > 0 && slot.count == 0 && slot.assigned != item.box_product();
                    let about = About::Slot { object: id.clone(), index: i, grid: grid(i, columns, i32::from(other)), put, take };
                    targets.push(target(format!("{id}#{i}"), part(i, columns), None, about));
                }
                if targets.len() == before {
                    let reason = if count > 0 { "Нет места для этого товара" } else { "Стеллаж пуст" };
                    targets.push(target(id.to_string(), rect, Some(reason), About::Object(id.clone())));
                }
            }
            _ => {}
        }
    }

    // ---------- действия ----------

    fn interact(&mut self, index: usize, target: Target, caught: &mut Vec<Catch>) {
        let capacity = self.slot_capacity();
        let session = &mut self.sessions[index];
        let scene = &mut self.scenes[session.player.scene as usize];
        match target.about {
            About::Dirt(id) => {
                if session.carrying.as_ref().is_some_and(Item::is_mop) && scene.remove_dirt(&id) {
                    self.stats.dirt_cleaned += 1;
                    session.work.cleaned += 1;
                }
            }
            About::Repair(id) => {
                if self.repair(&id) {
                    self.sessions[index].work.repaired += 1;
                }
            }
            About::Thief(thief) => {
                let distance = self.customers.get(&thief).map_or(0.0, |c| hypot(session.player.x - c.body.x, session.player.y - c.body.y));
                caught.push(Catch { thief, session: index, distance });
            }
            About::Item(id) => {
                if scene.items.iter().any(|it| it.id == id && it.is_goods()) {
                    // Брошенный вором товар: сразу на полку, руки для этого не нужны.
                    let scene = scene.id;
                    if !self.return_goods(scene, &id) {
                        self.sessions[index].interaction.show_message("Нет места на полках");
                    }
                } else if session.carrying.is_some() {
                    session.interaction.show_message("Руки заняты");
                } else {
                    session.carrying = scene.take_item(&id);
                }
            }
            About::Computer => {
                if self.computer_taken_by_other(index) {
                    self.sessions[index].interaction.show_message("Компьютер занят");
                } else {
                    self.sessions[index].computer_open = true;
                    self.sessions[index].transfer = None;
                }
            }
            About::Checkout(id) => {
                if let Some(checkout) = scene.object(&id) {
                    session.player.place(scene.id, checkout.cashier_spot());
                    session.player.dir = Dir::Down;
                    session.transfer = None;
                    session.cashier = Some(id);
                }
            }
            About::Bake { oven, product, .. } => {
                if let Err(reason) = self.start_baking(&oven, product) {
                    self.sessions[index].interaction.show_message(reason);
                }
            }
            About::Oven(id) => {
                if session.carrying.is_none() {
                    session.carrying = scene.object_mut(&id).and_then(|oven| oven.ready.take());
                }
            }
            About::Guest(guest) => {
                if self.serve_guest(&guest) {
                    self.sessions[index].work.served += 1;
                }
            }
            About::Quarrel => self.calm_quarrel(),
            // Мусорка: пустая коробка пропадает, +$8.
            About::Object(_) => {
                session.carrying = None;
                self.apply_money(Category::Boxes, EMPTY_BOX_REWARD_CENTS);
            }
            About::Cell { object, index: cell, .. } => {
                if let Some(cell) = scene.object_mut(&object).and_then(|rack| rack.cells.get_mut(cell)) {
                    std::mem::swap(cell, &mut session.carrying);
                }
            }
            About::Slot { object, index: slot, .. } => {
                let (Some(shelf), Some(item)) = (scene.object_mut(&object), &mut session.carrying) else { return };
                let moved = stock_to_slot(shelf, slot, item, capacity);
                if moved > 0 {
                    session.work.stocked += moved;
                    let scene = scene.id;
                    self.popup(scene, &object, slot, format!("+{moved}"));
                }
            }
        }
    }

    fn popup(&mut self, scene: SceneId, object: &Id, slot: usize, text: String) {
        self.popups.push(Popup { scene, object: object.clone(), slot, text, remaining: POPUP_SECONDS });
    }

    /// Кнопка «забрать»: пока зажата, товар с выбранной полки переходит в коробку.
    fn start_transfer(&mut self, index: usize) {
        let session = &mut self.sessions[index];
        let Some(count) = session.carrying.as_ref().and_then(Item::box_count) else { return };
        if session.player.is_moving || session.interaction.is_holding() {
            return;
        }
        let Some(About::Slot { object, index: slot, take, .. }) = session.interaction.hint().map(|t| &t.about) else { return };
        if *take {
            session.transfer = Some(Transfer { shelf: object.clone(), slot: *slot, timer: TransferTimer::default() });
        } else {
            session.interaction.show_message(if count >= BOX_CAPACITY { "Коробка полная" } else { "Слот пуст" });
        }
    }

    fn update_transfer(&mut self, dt: f64, index: usize, held: bool) {
        let Some(mut transfer) = self.sessions[index].transfer.take() else { return };
        if !held || self.is_moving(&transfer.shelf) {
            return;
        }
        let session = &mut self.sessions[index];
        let scene = &mut self.scenes[session.player.scene as usize];
        let (Some(shelf), Some(item)) = (scene.object_mut(&transfer.shelf), &mut session.carrying) else { return };
        let units = transfer.timer.step(dt);
        let mut moved = 0;
        if units > 0 {
            moved = take_from_slot(shelf, transfer.slot, item, units);
            // Останавливается сам: коробка полная или полка пуста.
            if item.box_count().is_some_and(|n| n >= BOX_CAPACITY) {
                session.interaction.show_message("Коробка полная");
            } else if !can_take(shelf, transfer.slot, item) {
                session.interaction.show_message("Слот пуст");
            } else {
                session.transfer = Some(Transfer { shelf: transfer.shelf.clone(), ..transfer });
            }
        } else {
            session.transfer = Some(Transfer { shelf: transfer.shelf.clone(), ..transfer });
        }
        if moved > 0 {
            let scene = scene.id;
            self.popup(scene, &transfer.shelf, transfer.slot, format!("-{moved}"));
        }
    }
}
