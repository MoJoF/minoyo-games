//! Команды интерфейса: компьютер, меню, строительство. Клиент: game/commands.js.
//!
//! Повтор команды с тем же commandId не выполняется: возвращается прежний результат.

use std::collections::VecDeque;

use super::build::catalog;
use super::catalog::{Equip, Product};
use super::economy::{Category, Phase, MAX_PRICE_CENTS};
use super::events::Event;
use super::items::{Item, BOX_CAPACITY, EMPTY_BOX_REWARD_CENTS};
use super::math::round;
use super::rooms::Room;
use super::save::parse_skin;
use super::street::Street;
use super::staff::Role;
use super::upgrades::{Upgrade, SALE_PERCENT, SUPPLIER_PERCENT};
use super::world::{Id, SceneId};
use super::{Game, Outcome, HALL};
use crate::json::J;
use crate::obj;

/// Сколько последних результатов хранится для повторов.
const HISTORY_LIMIT: usize = 500;
const MAX_ID_LENGTH: usize = 64;
/// Товаров в одной команде — не больше.
const MAX_LINES: usize = 128;

/// Коробок одного товара в корзине.
const MAX_ORDER_BOXES: i64 = 99;
/// Пустая коробка: дороже награды за выброшенную, иначе на ней можно было бы заработать.
const EMPTY_BOX_COST_CENTS: i64 = 10_00;
const _: () = assert!(EMPTY_BOX_COST_CENTS > EMPTY_BOX_REWARD_CENTS);
/// Коробок в магазине.
pub(super) const MAX_BOXES: i64 = 500;
pub(super) const BOX_LIMIT: &str = "В магазине не больше 500 коробок";
/// Заказ появляется на тротуаре у входа покупателей.
const ORDER_POINT: (f64, f64) = (21.0 * 32.0 + 16.0, 11.0 * 32.0 + 24.0);

/// Выполненные команды: игрок, commandId и результат.
#[derive(Default)]
pub struct History(VecDeque<(Id, String, J)>);

/// Команда с проверенными параметрами.
enum Action {
    ToggleDay,
    CloseComputer,
    EnterBuild(SceneId, Option<Equip>),
    BuyExpansion(SceneId),
    PlaceOrder(Vec<(Product, i64)>),
    BuyEmptyBox,
    SetPrice(Product, i64),
    SetPercent(Vec<Product>, f64),
    ApplyDiscount(Product, f64),
    CancelDiscount(Product),
    Hire(Role),
    Fire(String),
    Raise(String),
    Rename(String, String),
    ChangeRole(String, Role),
    BuyUpgrade(Upgrade),
    TakeCourse,
    OpenRoom(Room),
    Deliver,
    SkipTutorial,
    SetSkin(usize),
    SetStreet(Street),
    OpenMenu(bool),
    CloseMenu,
}

const BAD: &str = "Неверная команда";
/// Оборудование с таким названием не продаётся: отказ правил игры, а не ошибка команды.
const NOT_SOLD: Equip = Equip::Mailbox;

fn parse(action: &str, p: &J) -> Result<Action, &'static str> {
    let text = |key: &str| p.get(key).and_then(J::str);
    let id = |key: &str| text(key).filter(|s| !s.is_empty() && s.encode_utf16().count() <= MAX_ID_LENGTH);
    let id_owned = |key: &str| id(key).map(str::to_owned);
    let product = |key: &str| id(key).and_then(Product::parse);
    let role = || id("role").and_then(Role::parse);
    let scene = || text("sceneId").and_then(SceneId::parse).filter(|s| !catalog(*s).is_empty());
    let number = |key: &str| p.get(key).and_then(J::num);
    let list = |key: &str| p.get(key).and_then(J::arr).filter(|list| list.len() <= MAX_LINES);
    let parsed = match action {
        "day.toggle" => Some(Action::ToggleDay),
        "computer.close" => Some(Action::CloseComputer),
        "build.enter" => match p.get("typeId") {
            Some(J::Null) => scene().map(|s| Action::EnterBuild(s, None)),
            _ => scene().zip(id("typeId")).map(|(s, t)| Action::EnterBuild(s, Some(Equip::parse(t).unwrap_or(NOT_SOLD)))),
        },
        "expansion.buy" => scene().map(Action::BuyExpansion),
        "order.place" => list("lines")
            .and_then(|lines| {
                let line = |l: &J| Some((Product::parse(l.get("productId")?.str()?)?, l.get("boxes")?.int()?));
                lines.iter().map(line).collect()
            })
            .map(Action::PlaceOrder),
        "box.buy" => Some(Action::BuyEmptyBox),
        "price.set" => product("productId").zip(p.get("cents").and_then(J::int)).map(|(p, c)| Action::SetPrice(p, c)),
        "price.percent" => list("productIds")
            .and_then(|ids| ids.iter().map(|id| id.str().and_then(Product::parse)).collect())
            .zip(number("percent"))
            .map(|(ids, percent)| Action::SetPercent(ids, percent)),
        "discount.apply" => product("productId").zip(number("percent")).map(|(p, percent)| Action::ApplyDiscount(p, percent)),
        "discount.cancel" => product("productId").map(Action::CancelDiscount),
        "staff.hire" => role().map(Action::Hire),
        "staff.fire" => id_owned("id").map(Action::Fire),
        "staff.raise" => id_owned("id").map(Action::Raise),
        "staff.rename" => id_owned("id")
            .zip(text("name").filter(|n| n.encode_utf16().count() <= 200))
            .map(|(id, name)| Action::Rename(id, name.to_owned())),
        "staff.role" => id_owned("id").zip(role()).map(|(id, role)| Action::ChangeRole(id, role)),
        "upgrade.buy" => id("id").and_then(Upgrade::parse).map(Action::BuyUpgrade),
        "upgrade.course" => Some(Action::TakeCourse),
        "room.open" => id("id").and_then(Room::parse).map(Action::OpenRoom),
        "event.deliver" => Some(Action::Deliver),
        "tutorial.skip" => Some(Action::SkipTutorial),
        "player.skin" => parse_skin(p).map(Action::SetSkin),
        "player.street" => flag(p, "decor").zip(flag(p, "holiday")).map(|(decor, holiday)| Action::SetStreet(Street { decor, holiday })),
        "menu.open" => match p.get("force") {
            None => Some(Action::OpenMenu(false)),
            Some(force) => force.bool().map(Action::OpenMenu),
        },
        "menu.close" => Some(Action::CloseMenu),
        _ => return Err("Неизвестная команда"),
    };
    parsed.ok_or(BAD)
}

fn flag(p: &J, key: &str) -> Option<bool> {
    p.get(key)?.bool()
}

fn refused(code: &'static str, reason: &'static str) -> J {
    obj! { "ok" => false, "code" => code, "reason" => reason }
}

impl Game {
    /// Выполняет команду игрока. Ошибки проверки (BAD_COMMAND) не запоминаются; выполненная команда —
    /// успешная или с отказом правил игры — запоминается вместе с результатом.
    pub fn execute(&mut self, session: &Id, command_id: Option<&str>, action: Option<&str>, payload: Option<&J>) -> J {
        let Some(command_id) = command_id.filter(|id| !id.is_empty() && id.encode_utf16().count() <= MAX_ID_LENGTH) else {
            return refused("BAD_COMMAND", "Нет ID команды");
        };
        if let Some((_, _, done)) = self.history.0.iter().find(|(s, id, _)| s == session && id == command_id) {
            let mut done = done.clone();
            done.push("repeated", true);
            return done;
        }
        let empty = J::Obj(Vec::new());
        let payload = payload.filter(|p| !p.is_null()).unwrap_or(&empty);
        let parsed = parse(action.unwrap_or(""), payload).and_then(|a| if payload.is_obj() { Ok(a) } else { Err(BAD) });
        let action = match parsed {
            Ok(action) => action,
            Err(reason) => return refused("BAD_COMMAND", reason),
        };
        let Some(index) = self.sessions.iter().position(|s| s.id == *session) else {
            return refused("NO_PLAYER", "Игрок не в комнате");
        };
        let free = matches!(action, Action::SkipTutorial | Action::SetSkin(_) | Action::SetStreet(_) | Action::OpenMenu(_) | Action::CloseMenu);
        if !free && !self.sessions[index].uses_computer() {
            return refused("NOT_ALLOWED", "Компьютер не открыт");
        }
        let result = match self.run(index, action) {
            Ok(mut result) => {
                result.push("ok", true);
                result.push("code", "OK");
                result
            }
            Err(reason) => refused("REFUSED", reason),
        };
        self.history.0.push_back((session.clone(), command_id.to_owned(), result.clone()));
        if self.history.0.len() > HISTORY_LIMIT {
            self.history.0.pop_front();
        }
        result
    }

    /// Возвращает поля результата действия.
    fn run(&mut self, index: usize, action: Action) -> Result<J, &'static str> {
        let done = |outcome: Outcome| outcome.map(|()| obj! {});
        match action {
            Action::ToggleDay if self.day.phase == Phase::Closed => done(self.start_work_day()),
            Action::ToggleDay => self.end_work_day().map(|defeat| obj! { "defeat" => defeat }),
            Action::CloseComputer => {
                self.sessions[index].computer_open = false;
                Ok(obj! {})
            }
            Action::EnterBuild(scene, equip) => done(self.enter_build(index, scene, equip)),
            Action::BuyExpansion(scene) => self.buy_expansion(scene).map(|rows| obj! { "rows" => rows }),
            Action::PlaceOrder(lines) => self.place_order(&lines),
            Action::BuyEmptyBox => done(self.buy_empty_box()),
            Action::SetPrice(product, cents) => done(self.market.set_retail(product, cents)),
            Action::SetPercent(products, percent) => done(self.market.set_retail_percent(&products, percent)),
            Action::ApplyDiscount(product, percent) => {
                self.discounts.apply(product, percent, self.scenes[HALL].products_on_shelves())?;
                self.stats.discounts_applied += 1;
                Ok(obj! {})
            }
            Action::CancelDiscount(product) => done(self.discounts.cancel(product)),
            Action::Hire(role) => self.hire(role).map(|id| obj! { "memberId" => &id }),
            Action::Fire(id) => done(self.fire(&id)),
            Action::Raise(id) => done(self.staff.raise_salary(&id)),
            Action::Rename(id, name) => done(self.staff.rename(&id, &name)),
            Action::ChangeRole(id, role) => done(self.change_role(&id, role)),
            Action::TakeCourse => done(self.take_course()),
            Action::BuyUpgrade(upgrade) => self.buy_upgrade(upgrade).map(|step| obj! { "step" => step }),
            Action::OpenRoom(room) => done(self.open_room(room)),
            Action::Deliver => self.deliver_wholesale().map(|cents| obj! { "rewardCents" => cents }),
            Action::SkipTutorial => done(self.skip_tutorial()),
            Action::SetSkin(skin) => {
                self.sessions[index].skin = skin;
                Ok(obj! {})
            }
            Action::SetStreet(street) => {
                self.sessions[index].player.street = street;
                Ok(obj! {})
            }
            Action::OpenMenu(force) => done(self.open_menu(index, force)),
            Action::CloseMenu => {
                self.sessions[index].menu_open = false;
                Ok(obj! {})
            }
        }
    }

    /// Меню паузы закрыто, пока идёт действие, открыт компьютер или игра окончена; force — открыть в любом случае.
    fn open_menu(&mut self, index: usize, force: bool) -> Outcome {
        let session = &mut self.sessions[index];
        if !force {
            if session.interaction.is_holding() {
                return Err("Сначала закончите действие");
            }
            if session.uses_computer() {
                return Err("Сначала закройте компьютер");
            }
            if self.defeat.is_some() {
                return Err("Игра окончена");
            }
        }
        session.menu_open = true;
        Ok(())
    }

    /// Цена единицы в заказе: договор с поставщиком и скидка на категорию дня. Закупочная цена магазина не меняется.
    fn order_unit_cents(&self, product: Product) -> i64 {
        let mut percent = 100 - SUPPLIER_PERCENT * self.progression.step(Upgrade::Supplier);
        if self.events.today == Some(Event::Sale { category: product.category() }) {
            percent -= SALE_PERCENT;
        }
        round((self.market.price(product).purchase * percent) as f64 / 100.0) as i64
    }

    /// Одна пустая коробка — туда же, куда заказы.
    fn buy_empty_box(&mut self) -> Outcome {
        if !self.ledger.can_afford(EMPTY_BOX_COST_CENTS) {
            return Err("Недостаточно средств");
        }
        if self.boxes_in_world() + 1 > MAX_BOXES {
            return Err(BOX_LIMIT);
        }
        self.apply_money(Category::Purchases, -EMPTY_BOX_COST_CENTS);
        let item = Item::empty_box(&mut self.ids);
        self.scenes[HALL].drop_item(item, ORDER_POINT.0, ORDER_POINT.1);
        Ok(())
    }

    /// Корзина: весь заказ или ничего — и по деньгам, и по лимиту коробок. Коробки появляются сразу.
    fn place_order(&mut self, lines: &[(Product, i64)]) -> Result<J, &'static str> {
        let filled: Vec<(Product, i64)> = lines.iter().copied().filter(|l| l.1 != 0).collect();
        if filled.is_empty() {
            return Err("Корзина пуста");
        }
        for (product, boxes) in &filled {
            if !(0..=MAX_ORDER_BOXES).contains(boxes) {
                return Err("Неверное количество");
            }
            if product.is_baked() {
                return Err("Неизвестный товар");
            }
        }
        const _: () = assert!(MAX_PRICE_CENTS < i64::MAX / (BOX_CAPACITY * MAX_ORDER_BOXES * MAX_LINES as i64));
        let cost = |game: &Game, (product, boxes): (Product, i64)| game.order_unit_cents(product) * BOX_CAPACITY * boxes;
        let total: i64 = filled.iter().map(|l| cost(self, *l)).sum();
        let boxes: i64 = filled.iter().map(|l| l.1).sum();
        if !self.ledger.can_afford(total) {
            return Err("Недостаточно средств");
        }
        if self.boxes_in_world() + boxes > MAX_BOXES {
            return Err(BOX_LIMIT);
        }
        for line in filled {
            self.apply_money(Category::Purchases, -cost(self, line));
            // Себестоимость партии — закупочная цена в момент заказа.
            let unit_cost = self.order_unit_cents(line.0);
            for _ in 0..line.1 {
                let item = Item::full_box(&mut self.ids, line.0, unit_cost);
                self.scenes[HALL].drop_item(item, ORDER_POINT.0, ORDER_POINT.1);
            }
        }
        Ok(obj! { "boxes" => boxes, "costCents" => total })
    }
}
