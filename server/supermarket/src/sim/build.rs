//! Режим строительства: купить, переставить, продать, отменить и повторить; расширения помещений.
//! Клиент: building/build-mode.js, expansion.js.

use super::catalog::Equip;
use super::economy::Category;
use super::math::sign;
use super::world::{floor_point, nearest_free_tile, tile, Id, Kind, Object, SceneId, Tile, SCENES};
use super::{Game, Intent, Outcome, OFFICE};

/// Что можно купить в каждой сцене; кабинет фиксирован.
const HALL_CATALOG: &[Equip] = &[
    Equip::ShelfSmall,
    Equip::WallShelf,
    Equip::VegRackScales,
    Equip::VegBasket,
    Equip::MeatFridge,
    Equip::MeatSemiFridge,
    Equip::FrozenFridge,
    Equip::BakeryCase,
    Equip::Checkout,
    Equip::CoffeeMachine,
    Equip::RobotVacuum,
    Equip::VideoCamera,
];
const WAREHOUSE_CATALOG: &[Equip] = &[Equip::WarehouseRack];

const HISTORY_LIMIT: usize = 20;
/// Курсор при зажатом направлении — клетка раз в это время, с.
const CURSOR_REPEAT_SECONDS: f64 = 0.15;
/// Оборудования в магазине — не больше.
const MAX_EQUIPMENT: usize = 160;

const EXPANSION_COST_CENTS: i64 = 2000_00;
/// Расширений одного помещения — не больше: предел нужен серверу, играть до него никто не будет.
pub const MAX_EXPANSIONS: i64 = 1000;

const NO_MONEY: &str = "Не хватает денег";
const CHECKOUT_BUSY: &str = "Касса занята";
const NOT_EMPTY: &str = "Сначала уберите товар";
const GONE: &str = "Объект больше недоступен";
const EQUIPMENT_LIMIT: &str = "Достигнут лимит оборудования";

pub fn catalog(scene: SceneId) -> &'static [Equip] {
    match scene {
        SceneId::Hall => HALL_CATALOG,
        SceneId::Warehouse => WAREHOUSE_CATALOG,
        _ => &[],
    }
}

/// Объект, который переносят, и откуда он взят.
#[derive(Clone)]
pub struct Held {
    pub id: Id,
    pub equip: Equip,
    pub from: Tile,
}

/// Действие в истории отмены.
#[derive(Clone)]
pub enum Entry {
    Buy { object: Object, cost: i64 },
    Sell { object: Object, refund: i64 },
    Move { id: Id, from: Tile, to: Tile },
}

pub struct Build {
    pub scene: SceneId,
    /// Что покупается; None — «Переставить / продать».
    pub equip: Option<Equip>,
    pub held: Option<Held>,
    pub cursor: Tile,
    pub repeat: f64,
    pub undo: Vec<Entry>,
    pub redo: Vec<Entry>,
    /// Последний отказ — для панели режима.
    pub message: &'static str,
}

impl Build {
    fn remember(&mut self, entry: Entry) {
        self.undo.push(entry);
        if self.undo.len() > HISTORY_LIMIT {
            self.undo.remove(0);
        }
        self.redo.clear();
    }

    fn move_cursor(&mut self, (cols, rows): (i32, i32), dc: f64, dr: f64) {
        self.message = "";
        self.cursor.col = (self.cursor.col + dc as i32).clamp(0, cols - 1);
        self.cursor.row = (self.cursor.row + dr as i32).clamp(0, rows - 1);
    }

    /// Крестовина, стик с повтором при удержании, указание мышью или касанием.
    fn update_cursor(&mut self, dt: f64, size: (i32, i32), intent: &Intent) {
        if let Some(at) = intent.build_tile.filter(|t| *t != self.cursor && t.col >= 0 && t.row >= 0 && t.col < size.0 && t.row < size.1) {
            self.cursor = at;
            self.message = "";
        }
        let (nx, ny) = intent.press.nav;
        if nx != 0.0 || ny != 0.0 {
            self.move_cursor(size, nx, ny);
        }
        let step = |v: f64| if v.abs() >= 0.5 { sign(v) } else { 0.0 };
        let (dx, dy) = (step(intent.direction.0), step(intent.direction.1));
        if dx == 0.0 && dy == 0.0 {
            self.repeat = 0.0;
            return;
        }
        self.repeat -= dt;
        if self.repeat <= 0.0 {
            self.move_cursor(size, dx, dy);
            self.repeat = CURSOR_REPEAT_SECONDS;
        }
    }
}

impl Game {
    /// Вкладка «Строительство»: компьютер скрывается, на сцене — курсор.
    pub fn enter_build(&mut self, index: usize, scene: SceneId, equip: Option<Equip>) -> Outcome {
        if equip.is_some_and(|e| !catalog(scene).contains(&e)) {
            return Err("Это оборудование здесь не продаётся");
        }
        let map = &self.scenes[scene as usize].map;
        let cursor = tile(map.cols / 2, map.rows / 2);
        let session = &mut self.sessions[index];
        session.build =
            Some(Build { scene, equip, held: None, cursor, repeat: 0.0, undo: Vec::new(), redo: Vec::new(), message: "" });
        session.computer_open = false;
        session.transfer = None;
        Ok(())
    }

    /// Шаг режима: E — купить, взять, поставить; R — продать; Q — отменить перенос или выйти; Z / X — отмена и повтор.
    pub(super) fn update_build(&mut self, dt: f64, index: usize, build: &mut Build, intent: &Intent) {
        let map = &self.scenes[build.scene as usize].map;
        build.update_cursor(dt, (map.cols, map.rows), intent);
        let result = if intent.undo_pressed {
            self.build_undo(build)
        } else if intent.redo_pressed {
            self.build_redo(build)
        } else if intent.press.pressed {
            self.build_interact(build)
        } else if intent.take_pressed {
            self.build_sell(build)
        } else {
            if intent.drop_pressed {
                match build.held.take() {
                    Some(held) => {
                        build.cursor = held.from;
                        build.message = "";
                    }
                    // Обратно к компьютеру; история отмены сбрасывается.
                    None => self.sessions[index].computer_open = true,
                }
            }
            return;
        };
        build.message = result.err().unwrap_or("");
    }

    fn build_interact(&mut self, build: &mut Build) -> Outcome {
        let at = build.cursor;
        if let Some(equip) = build.equip {
            let cost = equip.cost_cents().unwrap_or(0);
            self.check_limit(equip)?;
            if !self.ledger.can_afford(cost) {
                return Err(NO_MONEY);
            }
            let scene = &mut self.scenes[build.scene as usize];
            scene.can_place(equip, at.col, at.row, None, false)?;
            let object = scene.place_new(&mut self.ids, equip, at.col, at.row);
            self.apply_money(Category::Equipment, -cost);
            self.after_layout_change(build.scene, &object);
            build.remember(Entry::Buy { object, cost });
            return Ok(());
        }
        let scene = &mut self.scenes[build.scene as usize];
        if let Some(Held { id, from, .. }) = build.held.clone() {
            if scene.object(&id).is_none() {
                return Err(GONE);
            }
            if from == at {
                // Поставил на то же место: ничего не изменилось.
                build.held = None;
                return Ok(());
            }
            let object = scene.move_object(&id, at.col, at.row)?;
            self.after_layout_change(build.scene, &object);
            build.remember(Entry::Move { id, from, to: at });
            build.held = None;
            return Ok(());
        }
        let Some(object) = scene.object_at(at) else { return Err("") };
        let held = Held { id: object.id.clone(), equip: object.equip, from: tile(object.col, object.row) };
        if held.equip.info().fixed {
            return Err("Этот объект нельзя перемещать");
        }
        self.check_checkout_free(&held.id)?;
        build.cursor = held.from;
        build.held = Some(held);
        Ok(())
    }

    fn build_sell(&mut self, build: &mut Build) -> Outcome {
        const NOTHING: &str = "Здесь нечего продать";
        if build.equip.is_some() || build.held.is_some() {
            return Err(NOTHING);
        }
        // Робот-пылесос после отмены продажи начинает с базы.
        let object = Object { bot: None, ..self.scenes[build.scene as usize].object_at(build.cursor).cloned().ok_or(NOTHING)? };
        let info = object.equip.info();
        let refund = object.equip.sell_cents().filter(|_| !info.fixed && info.sellable).ok_or("Этот объект нельзя продать")?;
        self.take_away(build.scene, &object.id)?;
        self.apply_money(Category::EquipmentSale, refund);
        build.remember(Entry::Sell { object, refund });
        Ok(())
    }

    /// Отмена — полный возврат: и денег, и объекта.
    fn build_undo(&mut self, build: &mut Build) -> Outcome {
        let entry = build.undo.last().cloned().ok_or("Нечего отменять")?;
        match &entry {
            Entry::Move { id, from, .. } => self.move_back(build.scene, id, *from)?,
            Entry::Buy { object, cost } => {
                self.take_away(build.scene, &object.id)?;
                self.apply_money(Category::Equipment, *cost);
            }
            Entry::Sell { object, refund } => self.put_back(build.scene, object, *refund, Category::EquipmentSale)?,
        }
        build.undo.pop();
        build.redo.push(entry);
        Ok(())
    }

    /// Повтор отменённого, если это по-прежнему допустимо.
    fn build_redo(&mut self, build: &mut Build) -> Outcome {
        let entry = build.redo.last().cloned().ok_or("Нечего повторять")?;
        match &entry {
            Entry::Move { id, to, .. } => self.move_back(build.scene, id, *to)?,
            Entry::Buy { object, cost } => self.put_back(build.scene, object, *cost, Category::Equipment)?,
            Entry::Sell { object, refund } => {
                self.take_away(build.scene, &object.id)?;
                self.apply_money(Category::EquipmentSale, *refund);
            }
        }
        build.redo.pop();
        build.undo.push(entry);
        Ok(())
    }

    fn move_back(&mut self, scene: SceneId, id: &Id, to: Tile) -> Outcome {
        if self.scenes[scene as usize].object(id).is_none() {
            return Err(GONE);
        }
        self.check_checkout_free(id)?;
        let object = self.scenes[scene as usize].move_object(id, to.col, to.row)?;
        self.after_layout_change(scene, &object);
        Ok(())
    }

    fn take_away(&mut self, scene: SceneId, id: &Id) -> Outcome {
        let object = self.scenes[scene as usize].object(id).ok_or(GONE)?;
        if !object.is_empty() {
            return Err(NOT_EMPTY);
        }
        self.check_checkout_free(id)?;
        self.scenes[scene as usize].remove_object(id);
        self.staff.release_checkout(id);
        Ok(())
    }

    fn put_back(&mut self, scene: SceneId, object: &Object, price: i64, category: Category) -> Outcome {
        if !self.ledger.can_afford(price) {
            return Err(NO_MONEY);
        }
        self.check_limit(object.equip)?;
        self.scenes[scene as usize].restore_object(object.clone())?;
        self.after_layout_change(scene, object);
        self.apply_money(category, -price);
        Ok(())
    }

    /// Лимиты на магазин: всего оборудования и такого же; закрытое помещение.
    fn check_limit(&self, equip: Equip) -> Outcome {
        let objects = || self.scenes.iter().flat_map(|s| &s.objects);
        let limit = equip.info().limit;
        if objects().count() >= MAX_EQUIPMENT {
            return Err(EQUIPMENT_LIMIT);
        }
        self.check_room(equip.info().room)?;
        if limit > 0 && objects().filter(|o| o.equip == equip).count() >= limit {
            Err("Больше таких не нужно")
        } else {
            Ok(())
        }
    }

    /// Очередь у кассы или игрок за ней: двигать и продавать нельзя. Кассир не мешает — встанет сам.
    fn check_checkout_free(&self, id: &Id) -> Outcome {
        if self.customers.queue(id).is_empty() && !self.player_at_checkout(id) { Ok(()) } else { Err(CHECKOUT_BUSY) }
    }

    /// Объект встал на новые клетки: люди, предметы и пятна под ним переносятся в ближайшую свободную клетку.
    fn after_layout_change(&mut self, id: SceneId, object: &Object) {
        self.staff.release_checkout(&object.id);
        if object.equip.info().passable {
            return;
        }
        let covered = |t: Tile| object.tiles().any(|own| own == t);
        let scene = &mut self.scenes[id as usize];
        let map = &scene.map;
        let is_free = |t: Tile| !map.is_blocked(t) && map.kind(t) == Kind::Floor && !covered(t);
        let place_for = |t: Tile| if covered(t) { nearest_free_tile(map, t, is_free) } else { None };

        let customers = self.customers.list.iter_mut().filter(|c| c.scene == id).map(|c| &mut c.body);
        let staff = self.staff.members.iter_mut().filter(|m| m.scene == id).map(|m| &mut m.body);
        for body in customers.chain(staff) {
            if let Some(to) = place_for(body.tile()) {
                body.place(to);
            }
        }
        for player in self.sessions.iter_mut().map(|s| &mut s.player).filter(|p| p.scene == id) {
            if let Some(to) = place_for(super::world::tile_of(player.x, player.y)) {
                player.place(id, to);
            }
        }
        let mut homeless = Vec::new();
        for item in &mut scene.items {
            if !covered(item.tile()) {
                continue;
            }
            match place_for(item.tile()) {
                Some(to) => (item.x, item.y) = floor_point(to),
                None => homeless.push(item.id.clone()),
            }
        }
        for i in 0..scene.dirt.len() {
            let at = scene.dirt[i].at;
            if covered(at) {
                let clean = |t: Tile| is_free(t) && !scene.dirt.iter().any(|d| d.at == t);
                if let Some(to) = nearest_free_tile(map, at, clean) {
                    scene.dirt[i].at = to;
                }
            }
        }
        // Свободной клетки нет — предмет возвращается в кабинет.
        for item in homeless {
            if let Some(item) = self.scenes[id as usize].take_item(&item) {
                let (x, y) = floor_point(tile(4, 6));
                self.scenes[OFFICE].drop_item(item, x, y);
            }
        }
    }

    // ---------- расширения ----------

    /// +2 ряда пола снизу; аренда растёт. Возвращает новое число рядов.
    pub fn buy_expansion(&mut self, scene: SceneId) -> Result<i32, &'static str> {
        if !self.ledger.can_afford(EXPANSION_COST_CENTS) {
            return Err(NO_MONEY);
        }
        if self.expansions_by[scene as usize] >= MAX_EXPANSIONS {
            return Err("Это помещение больше не расширить");
        }
        self.scenes[scene as usize].grow(1);
        self.apply_money(Category::Expansion, -EXPANSION_COST_CENTS);
        self.expansions_by[scene as usize] += 1;
        if scene == SceneId::Hall && self.day.is_open() {
            self.replan_customers();
        }
        Ok(self.scenes[scene as usize].map.rows)
    }

    pub fn expansions(&self) -> i64 {
        SCENES.iter().map(|s| self.expansions_by[*s as usize]).sum()
    }
}
