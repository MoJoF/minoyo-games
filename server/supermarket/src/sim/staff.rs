//! Персонал: найм, зарплаты и работа. Клиент: staff/staff.js, roles.js.
//!
//! Кассир сидит за свободной кассой; грузчик носит коробки с улицы на складские стеллажи; продавец пополняет
//! полки со склада; охранник ловит воров, мирит покупателей и подбирает брошенный товар; уборщик моет пятна; техник
//! чинит оборудование; пекарь печёт и носит выпечку на витрины; бариста подаёт заказы в кафе.
//! Нет задачи — ждут в кабинете, охранник патрулирует тротуар, пекарь и бариста ждут у себя.

use super::breakdowns::REPAIR_SECONDS;
use super::catalog::{Equip, Product};
use super::customers::{stand_goals, Scan, State, SKINS};
use super::economy::{Category, Phase};
use super::items::{can_stock, stock_to_slot, Item, ItemKind, EMPTY_BOX_REWARD_CENTS};
use super::math::hypot;
use super::quarrel::CALM_SECONDS;
use super::rooms::{Room, BAKE_BATCH};
use super::upgrades::{Upgrade, TRAINING_SPEED};
use super::walk::{Body, Dir, Route, PLAYER_SPEED};
use super::world::{tile, Id, Kind, Object, Scene, SceneId, Tile, ENTRANCE, SCENES};
use super::{Game, Outcome, CLEAN_SECONDS, HALL, WAREHOUSE};

const STAFF_SPEED: f64 = PLAYER_SPEED * 0.8;
const LOADER_CARRY_SPEED: f64 = PLAYER_SPEED * 1.2;
const GUARD_CHASE_SPEED: f64 = PLAYER_SPEED;

const PICK_SECONDS: f64 = 0.5;
const STOCK_SECONDS: f64 = 1.0;
const SCAN_SECONDS: f64 = 1.0;
const TRASH_SECONDS: f64 = 0.5;
/// Бариста: приготовить заказ за стойкой и подать.
const BREW_SECONDS: f64 = 2.0;
const HAND_SECONDS: f64 = 0.5;

/// Охранник преследует только в этом радиусе от входа, клеток.
const GUARD_RADIUS_TILES: f64 = 20.0;
/// Подойдя на это расстояние, задерживает вора, px.
const CATCH_DISTANCE: f64 = 24.0;
const PATROL_ROUTE: [Tile; 2] = [tile(21, 3), tile(21, 11)];
const PATROL_PAUSE: f64 = 2.0;

/// Места ожидания в кабинете.
const WAIT_TILES: [Tile; 12] = [
    tile(1, 8), tile(2, 8), tile(3, 8), tile(6, 8), tile(7, 8), tile(8, 8),
    tile(1, 7), tile(2, 7), tile(7, 7), tile(8, 7), tile(3, 7), tile(6, 7),
];

/// Пекарь без задачи ждёт в пекарне, бариста — за стойкой: там же готовит.
const BAKER_WAIT: Tile = tile(5, 6);
const BARISTA_WAIT: Tile = tile(6, 3);

// ---------- должности ----------

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Role {
    #[default]
    Cashier,
    Guard,
    Loader,
    Seller,
    Technician,
    Cleaner,
    Baker,
    Barista,
}

pub struct RoleInfo {
    pub role: Role,
    pub id: &'static str,
    pub salary: i64,
    /// Нанимают, когда открыто это помещение.
    room: Option<Room>,
}

pub const ROLES: [RoleInfo; 8] = [
    RoleInfo { role: Role::Cashier, id: "cashier", salary: 100_00, room: None },
    RoleInfo { role: Role::Guard, id: "guard", salary: 100_00, room: None },
    RoleInfo { role: Role::Loader, id: "loader", salary: 100_00, room: None },
    RoleInfo { role: Role::Seller, id: "seller", salary: 100_00, room: None },
    RoleInfo { role: Role::Technician, id: "technician", salary: 75_00, room: None },
    RoleInfo { role: Role::Cleaner, id: "cleaner", salary: 75_00, room: None },
    RoleInfo { role: Role::Baker, id: "baker", salary: 100_00, room: Some(Room::Bakery) },
    RoleInfo { role: Role::Barista, id: "barista", salary: 100_00, room: Some(Room::Cafe) },
];

impl Role {
    pub fn parse(id: &str) -> Option<Role> {
        ROLES.iter().find(|r| r.id == id).map(|r| r.role)
    }
    pub fn id(self) -> &'static str {
        ROLES[self as usize].id
    }
    fn salary(self) -> i64 {
        ROLES[self as usize].salary
    }
    /// Найм — три дневные зарплаты.
    fn hire_cost(self) -> i64 {
        self.salary() * 3
    }
}

pub const START_EFFICIENCY: i64 = 100;
pub const MAX_EFFICIENCY: i64 = 200;
const MAX_STAFF_NAME_LENGTH: usize = 12;

// ---------- сотрудник и задача ----------

/// Место складского стеллажа.
#[derive(Clone, Debug, PartialEq)]
pub struct CellRef {
    pub rack: Id,
    pub index: usize,
}

/// Откуда продавец берёт коробку: место стеллажа или пол склада (cell — None).
#[derive(Clone)]
pub struct Source {
    pub item: Id,
    pub cell: Option<CellRef>,
}

#[derive(Clone)]
pub enum BreadFrom {
    Oven(Id),
    Floor(SceneId),
}

pub enum Job {
    Checkout { checkout: Id, serving: bool },
    Deliver { item: Id },
    Restock { shelf: Id, product: Product, source: Source },
    Chase { thief: Id },
    Collect { item: Id },
    Clean { dirt: Id, scene: SceneId },
    Repair { target: Id },
    /// Выпечка — на витрину: из печи или с пола помещения.
    Bread { from: BreadFrom, item: Id, shelf: Id },
    Bake { oven: Id, product: Product },
    Guest { guest: Id },
    /// Помирить покупателей в очереди.
    Calm,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Step {
    Walk,
    Work,
    Chase,
    Clean,
    ToBox,
    Pick,
    ToRack,
    Put,
    ToSource,
    ToShelf,
    Stock,
    Dispose,
    ToTrash,
    Trash,
    Repair,
    Calm,
    ToOven,
    Load,
    ToCounter,
    Brew,
    ToGuest,
    Hand,
}

impl Step {
    pub fn id(self) -> &'static str {
        match self {
            Step::Walk => "walk",
            Step::Work => "work",
            Step::Chase => "chase",
            Step::Clean => "clean",
            Step::ToBox => "to-box",
            Step::Pick => "pick",
            Step::ToRack => "to-rack",
            Step::Put => "put",
            Step::ToSource => "to-source",
            Step::ToShelf => "to-shelf",
            Step::Stock => "stock",
            Step::Dispose => "dispose",
            Step::ToTrash => "to-trash",
            Step::Trash => "trash",
            Step::Repair => "repair",
            Step::Calm => "calm",
            Step::ToOven => "to-oven",
            Step::Load => "load",
            Step::ToCounter => "to-counter",
            Step::Brew => "brew",
            Step::ToGuest => "to-guest",
            Step::Hand => "hand",
        }
    }
}

pub struct Task {
    pub job: Job,
    pub step: Step,
    /// Сколько секунд осталось до конца действия; 0 — не действует.
    pub timer: f64,
    /// Объект, с которым сейчас работает: игроку он недоступен.
    pub object: Option<Id>,
    /// Место склада, обещанное коробке.
    pub cell: Option<CellRef>,
}

#[derive(Default)]
pub struct Member {
    pub id: Id,
    pub role: Role,
    /// Имя от игрока; пустое — над головой должность.
    pub name: String,
    pub pending_role: Option<Role>,
    pub skin: usize,
    pub salary: i64,
    pub raised: bool,
    /// Проценты: 100–200.
    pub efficiency: i64,
    pub hired_day: i64,
    pub hire_seq: i64,
    pub scene: SceneId,
    pub body: Body,
    pub carrying: Option<Item>,
    pub task: Option<Task>,
    /// Касса, за которой сидит.
    pub seated_at: Option<Id>,
    /// Патруль охранника: точка маршрута и остаток паузы.
    pub patrol: (usize, f64),
    /// Прибавка к скорости от улучшения «Обучение»; обновляется каждый шаг.
    pub training: f64,
}

impl Member {
    /// Действие быстрее с опытом и повышением, но не больше чем вдвое; обучение — сверх этого.
    fn task_seconds(&self, base: f64) -> f64 {
        base / ((self.efficiency as f64 / 100.0 + if self.raised { 0.3 } else { 0.0 }).min(2.0) + self.training)
    }

    fn release(&mut self) {
        self.task = None;
        self.seated_at = None;
        self.body.stop();
    }

    /// Задача завершена: +1% эффективности.
    fn completed(&mut self) {
        self.efficiency = (self.efficiency + 1).min(MAX_EFFICIENCY);
    }

    fn start_action(&mut self, step: Step, base_seconds: f64, object: Option<&Id>) {
        let timer = self.task_seconds(base_seconds);
        if let Some(task) = &mut self.task {
            task.step = step;
            task.timer = timer;
            task.object = object.cloned();
        }
    }

    /// Шаг действия на месте; true — закончилось.
    fn tick_action(&mut self, dt: f64) -> bool {
        let Some(task) = &mut self.task else { return false };
        task.timer -= dt;
        if task.timer > 0.0 {
            return false;
        }
        task.timer = 0.0;
        task.object = None;
        true
    }

    fn set_step(&mut self, step: Step) {
        if let Some(task) = &mut self.task {
            task.step = step;
        }
    }

    /// Неделимую задачу доделывает: с коробкой в руках, во время действия и оплаты.
    fn can_switch_role(&self) -> bool {
        let Some(task) = &self.task else { return true };
        self.carrying.is_none() && task.timer <= 0.0 && !matches!(task.job, Job::Checkout { serving: true, .. })
    }

    fn works_at_checkout(&self, id: &Id) -> bool {
        matches!(&self.task, Some(Task { job: Job::Checkout { checkout, .. }, .. }) if checkout == id)
    }
}

pub struct Staff {
    pub members: Vec<Member>,
    pub next_id: i64,
    /// Мест по должностям, в порядке ROLES.
    pub slots: [i64; ROLES.len()],
}

impl Default for Staff {
    fn default() -> Staff {
        Staff { members: Vec::new(), next_id: 1, slots: [1; ROLES.len()] }
    }
}

const NO_MEMBER: &str = "Нет такого сотрудника";

impl Staff {
    /// С учётом тех, кто переходит на должность после текущей задачи.
    pub(super) fn count_role(&self, role: Role) -> i64 {
        self.members.iter().filter(|m| m.pending_role.unwrap_or(m.role) == role).count() as i64
    }

    fn has_free_slot(&self, role: Role) -> bool {
        self.count_role(role) < self.slots[role as usize]
    }

    fn get_mut(&mut self, id: &str) -> Result<&mut Member, &'static str> {
        self.members.iter_mut().find(|m| &*m.id == id).ok_or(NO_MEMBER)
    }

    pub(super) fn tasks(&self) -> impl Iterator<Item = &Task> {
        self.members.iter().filter_map(|m| m.task.as_ref())
    }

    /// С объектом сейчас работает сотрудник: игрок с ним взаимодействовать не может.
    pub fn is_busy(&self, object: &Id) -> bool {
        self.tasks().any(|t| match &t.job {
            Job::Checkout { checkout, .. } => checkout == object,
            _ => t.timer > 0.0 && t.object.as_ref() == Some(object),
        })
    }

    /// Уборщик уже моет это пятно.
    pub fn is_cleaning(&self, dirt: &Id) -> bool {
        self.tasks().any(|t| t.timer > 0.0 && matches!(&t.job, Job::Clean { dirt: d, .. } if d == dirt))
    }

    /// Гостю кафе бариста уже готовит или несёт заказ.
    pub fn is_serving(&self, guest: &Id) -> bool {
        self.tasks().any(|t| t.step != Step::ToCounter && matches!(&t.job, Job::Guest { guest: g } if g == guest))
    }

    /// Кассу переставили или продали: кассир встаёт и выбирает задачу заново.
    pub fn release_checkout(&mut self, id: &Id) {
        for m in &mut self.members {
            if m.seated_at.as_ref() == Some(id) || m.works_at_checkout(id) {
                m.release();
            }
        }
    }

    /// Имя сотрудника: пробелы схлопываются, лишнее обрезается.
    pub fn rename(&mut self, id: &str, name: &str) -> Outcome {
        let member = self.get_mut(id)?;
        let words: Vec<&str> = name.split(crate::wire::is_js_space).filter(|w| !w.is_empty()).collect();
        member.name = crate::wire::truncate_utf16(&words.join(" "), MAX_STAFF_NAME_LENGTH).trim_end_matches(' ').to_owned();
        Ok(())
    }

    /// Повышение: один раз, оклад — вдвое выше стандартного.
    pub fn raise_salary(&mut self, id: &str) -> Outcome {
        let member = self.get_mut(id)?;
        if member.raised {
            return Err("Зарплату уже повышали");
        }
        member.salary = member.salary.max(member.role.salary() * 2) / 100 * 100;
        member.raised = true;
        Ok(())
    }
}

fn staff_passable(scene: &Scene) -> impl Fn(Tile) -> bool + '_ {
    |t| !scene.map.is_solid(t) && matches!(scene.map.kind(t), Kind::Floor | Kind::Door | Kind::Sidewalk)
}

/// Клетка и соседние: встать рядом с предметом или пятном.
fn beside(t: Tile) -> [Tile; 5] {
    [t, t.shift((0, 1)), t.shift((-1, 0)), t.shift((1, 0)), t.shift((0, -1))]
}

fn in_guard_radius(t: Tile) -> bool {
    let center = |f: fn(&Tile) -> i32| ENTRANCE.iter().map(|t| f64::from(f(t))).sum::<f64>() / ENTRANCE.len() as f64;
    hypot(f64::from(t.col) - center(|t| t.col), f64::from(t.row) - center(|t| t.row)) <= GUARD_RADIUS_TILES
}

// ---------- кадры ----------

impl Game {
    pub fn change_role(&mut self, id: &str, role: Role) -> Outcome {
        let free = self.staff.has_free_slot(role);
        let room = self.check_room(ROLES[role as usize].room);
        let member = self.staff.get_mut(id).map_err(|_| "Нет такой должности")?;
        if member.pending_role.unwrap_or(member.role) == role {
            return Ok(());
        }
        room?;
        if role != member.role && !free {
            return Err("Нет свободного слота");
        }
        member.pending_role = (role != member.role).then_some(role);
        Ok(())
    }

    pub fn hire(&mut self, role: Role) -> Result<Id, &'static str> {
        self.check_room(ROLES[role as usize].room)?;
        if !self.staff.has_free_slot(role) {
            return Err("Нет свободного слота");
        }
        if !self.ledger.can_afford(role.hire_cost()) {
            return Err("Недостаточно средств");
        }
        self.apply_money(Category::Hiring, -role.hire_cost());
        let id: Id = format!("staff-{:06}", self.staff.next_id).into();
        self.staff.members.push(Member {
            id: id.clone(),
            role,
            skin: self.rng.below(SKINS),
            salary: role.salary(),
            efficiency: START_EFFICIENCY,
            hired_day: self.day.day,
            hire_seq: self.staff.next_id,
            scene: SceneId::Office,
            body: Body::at(WAIT_TILES[self.staff.members.len() % WAIT_TILES.len()], Dir::Down),
            ..Member::default()
        });
        self.staff.next_id += 1;
        self.stats.staff_hired += 1;
        Ok(id)
    }

    /// Увольнение: коробка из рук остаётся на полу.
    pub fn fire(&mut self, id: &str) -> Outcome {
        let index = self.staff.members.iter().position(|m| &*m.id == id).ok_or(NO_MEMBER)?;
        let mut member = self.staff.members.remove(index);
        self.drop_from_member(&mut member);
        Ok(())
    }

    /// Зарплаты в начале дня, по порядку найма. Кому не хватило — уволен вместе со всеми нанятыми позже.
    /// Возвращает, сколько не хватило и сколько человек уволено.
    pub(super) fn pay_salaries(&mut self) -> (i64, usize) {
        let mut order: Vec<&Member> = self.staff.members.iter().collect();
        order.sort_by_key(|m| (m.hired_day, -m.efficiency, m.hire_seq));
        let mut balance = self.ledger.balance;
        let mut paid = 0;
        let mut unpaid: Vec<(Id, i64)> = Vec::new();
        for m in order {
            if unpaid.is_empty() && balance >= m.salary {
                balance -= m.salary;
                paid += m.salary;
            } else {
                unpaid.push((m.id.clone(), m.salary));
            }
        }
        self.apply_money(Category::Salaries, -paid);
        let deficit = unpaid.iter().map(|u| u.1).sum::<i64>() - balance.max(0);
        for (id, _) in &unpaid {
            let _ = self.fire(id);
        }
        (deficit, unpaid.len())
    }

    fn drop_from_member(&mut self, m: &mut Member) {
        if let Some(item) = m.carrying.take() {
            self.scenes[m.scene as usize].drop_item(item, m.body.x, m.body.y);
        }
    }

    // ---------- работа ----------

    pub(super) fn update_staff(&mut self, dt: f64) {
        let works = matches!(self.day.phase, Phase::Open | Phase::Closed);
        let training = TRAINING_SPEED * self.progression.step(Upgrade::Training) as f64;
        for index in 0..self.staff.members.len() {
            // На время шага сотрудник вынут из списка: остальные видят на его месте пустого.
            let mut m = std::mem::take(&mut self.staff.members[index]);
            m.body.is_moving = false;
            m.training = training;
            // Стоят только во время итогов дня и после поражения.
            if works {
                self.update_member(dt, index, &mut m);
            }
            self.staff.members[index] = m;
        }
    }

    fn update_member(&mut self, dt: f64, index: usize, m: &mut Member) {
        if let Some(role) = m.pending_role.filter(|_| m.can_switch_role()) {
            m.role = role;
            m.pending_role = None;
            m.release();
        }
        if m.task.is_none() {
            m.task = self.choose_task(m);
        }
        match (m.role, m.task.is_some()) {
            (Role::Cashier, true) => self.cashier(dt, m),
            (Role::Loader, true) => self.loader(dt, m),
            (Role::Seller, true) => self.seller(dt, m),
            (Role::Guard, true) => self.guard(dt, m),
            (Role::Cleaner, true) => self.cleaner(dt, m),
            (Role::Technician, true) => self.technician(dt, m),
            (Role::Baker, true) => self.baker(dt, m),
            (Role::Barista, true) => self.barista(dt, m),
            (Role::Guard, false) => self.patrol(dt, m),
            _ => {
                // Без задачи — в кабинет, на своё место.
                m.seated_at = None;
                let (scene, spot) = match m.role {
                    Role::Baker => (SceneId::Bakery, BAKER_WAIT),
                    Role::Barista => (SceneId::Cafe, BARISTA_WAIT),
                    _ => (SceneId::Office, WAIT_TILES[index % WAIT_TILES.len()]),
                };
                if self.go_to(dt, m, scene, &[spot], Route::to("wait"), STAFF_SPEED) {
                    m.body.dir = Dir::Down;
                }
            }
        }
    }

    fn choose_task(&self, m: &Member) -> Option<Task> {
        let hall = &self.scenes[HALL];
        let task = |job, step| Task { job, step, timer: 0.0, object: None, cell: None };
        match m.role {
            Role::Cashier => {
                let taken = |o: &Object| self.player_at_checkout(&o.id) || self.staff.members.iter().any(|x| x.works_at_checkout(&o.id));
                let free = hall.objects.iter().find(|o| o.equip == Equip::Checkout && !taken(o))?;
                Some(task(Job::Checkout { checkout: free.id.clone(), serving: false }, Step::Walk))
            }
            Role::Loader => {
                // Ближайшая коробка с товаром на улице; на складе нет места — ждать.
                let cell = self.free_cell()?;
                let from = if m.scene == SceneId::Hall { m.body.tile() } else { hall.doors[0].at };
                let boxes = hall.items.iter().filter(|it| {
                    it.box_count().is_some_and(|n| n > 0) && !self.is_reserved(&it.id) && hall.map.kind(it.tile()) == Kind::Sidewalk
                });
                let item = boxes.min_by_key(|it| it.tile().distance(from))?;
                Some(Task { cell: Some(cell), ..task(Job::Deliver { item: item.id.clone() }, Step::ToBox) })
            }
            Role::Seller => self.choose_restock().map(|job| task(job, Step::ToSource)),
            Role::Guard => self.choose_guard_job(m),
            Role::Baker => self.choose_bread(),
            Role::Barista => self.choose_guest().map(|job| task(job, Step::ToCounter)),
            Role::Cleaner => {
                // Ближайшее свободное пятно; в других помещениях — после своих.
                let here = m.body.tile();
                let taken = |id: &Id| self.staff.tasks().any(|t| matches!(&t.job, Job::Clean { dirt, .. } if dirt == id));
                let spots = self.scenes.iter().flat_map(|s| s.dirt.iter().map(move |d| (s.id, d)));
                let (scene, spot) = spots
                    .filter(|(_, d)| !taken(&d.id) && !self.is_taken_by_robot(&d.id) && !self.is_cleaned_by_player(&d.id))
                    .min_by_key(|(scene, d)| d.at.distance(here) + if *scene == m.scene { 0 } else { 1000 })?;
                Some(task(Job::Clean { dirt: spot.id.clone(), scene }, Step::Walk))
            }
            Role::Technician => {
                // Ближайшее сломанное оборудование зала, которое ещё не чинят.
                let here = if m.scene == SceneId::Hall { m.body.tile() } else { tile(0, 0) };
                let taken = |id: &Id| self.staff.tasks().any(|t| matches!(&t.job, Job::Repair { target } if target == id));
                let broken = hall.objects.iter().filter(|o| o.broken.is_some() && !taken(&o.id) && !self.is_repaired_by_player(&o.id));
                let object = broken.min_by_key(|o| tile(o.col, o.row).distance(here))?;
                Some(task(Job::Repair { target: object.id.clone() }, Step::Walk))
            }
        }
    }

    // ---------- уборщик ----------

    fn cleaner(&mut self, dt: f64, m: &mut Member) {
        let Some(Task { job: Job::Clean { dirt, scene }, step, .. }) = &m.task else { return m.release() };
        let (dirt, scene, walking) = (dirt.clone(), *scene, *step == Step::Walk);
        let spot = self.scenes[scene as usize].dirt.iter().find(|d| d.id == dirt).map(|d| d.at);
        // Пятно убрал игрок или начал убирать, пока уборщик шёл, — выбрать другое.
        let Some(at) = spot.filter(|_| !(walking && self.is_cleaned_by_player(&dirt))) else { return m.release() };
        if walking {
            if self.go_to(dt, m, scene, &beside(at), Route::object("dirt", &dirt), STAFF_SPEED) {
                m.start_action(Step::Clean, CLEAN_SECONDS, None);
            }
        } else if m.tick_action(dt) {
            if self.scenes[scene as usize].remove_dirt(&dirt) {
                self.stats.dirt_cleaned += 1;
            }
            m.completed();
            m.release();
        }
    }

    // ---------- техник ----------

    fn technician(&mut self, dt: f64, m: &mut Member) {
        let Some(Task { job: Job::Repair { target }, step, .. }) = &m.task else { return m.release() };
        let (id, walking) = (target.clone(), *step == Step::Walk);
        let hall = &self.scenes[HALL];
        // Починил или уже чинит игрок, оборудование продали — выбрать другое.
        let broken = hall.object(&id).filter(|o| o.broken.is_some() && !(walking && self.is_repaired_by_player(&id)));
        let Some(object) = broken else { return m.release() };
        if walking {
            let goals = stand_goals(object, staff_passable(hall));
            if self.go_to(dt, m, SceneId::Hall, &goals, Route::object("repair", &id), STAFF_SPEED) {
                m.body.dir = Dir::Up;
                m.start_action(Step::Repair, REPAIR_SECONDS, Some(&id));
            }
        } else if m.tick_action(dt) {
            self.repair(&id);
            m.completed();
            m.release();
        }
    }

    // ---------- пекарь ----------

    /// Место на витрине для выпечки: полка с этим товаром, где есть место, иначе свободная.
    fn bread_case(&self, product: Product) -> Option<Id> {
        let is_case = |o: &&Object| o.equip == Equip::BakeryCase && !self.is_moving(&o.id);
        let cases: Vec<&Object> = self.scenes[HALL].open_shelves().filter(is_case).collect();
        let capacity = self.slot_capacity();
        let own = cases.iter().find(|o| o.slots.iter().any(|s| s.assigned == Some(product) && s.has_room(capacity)));
        let free = || cases.iter().find(|o| o.slots.iter().any(|s| s.count == 0 && s.assigned.is_none()));
        own.or_else(free).map(|o| o.id.clone())
    }

    /// Готовая коробка, для которой есть место на витрине; нет — что испечь.
    fn choose_bread(&self) -> Option<Task> {
        if !self.is_open(Room::Bakery) {
            return None;
        }
        let task = |job, step| Some(Task { job, step, timer: 0.0, object: None, cell: None });
        let to_case = |item: &Item, from| {
            let shelf = self.bread_case(item.box_product()?)?;
            task(Job::Bread { from, item: item.id.clone(), shelf }, Step::ToOven)
        };
        let bakery = &self.scenes[SceneId::Bakery as usize];
        let ready = bakery.objects.iter().filter_map(|o| Some((o, o.ready.as_ref()?))).filter(|(_, item)| !self.is_reserved(&item.id));
        for (oven, item) in ready {
            if let Some(task) = to_case(item, BreadFrom::Oven(oven.id.clone())) {
                return Some(task);
            }
        }
        for scene in [bakery, &self.scenes[HALL]] {
            let is_bread = |it: &&Item| it.box_product().is_some_and(Product::is_baked) && !self.is_reserved(&it.id);
            if let Some(task) = scene.items.iter().find(is_bread).and_then(|item| to_case(item, BreadFrom::Floor(scene.id))) {
                return Some(task);
            }
        }
        let taken = |id: &Id| self.staff.tasks().any(|t| matches!(&t.job, Job::Bake { oven, .. } if oven == id));
        let oven = bakery.objects.iter().find(|o| o.is_idle_oven() && !taken(&o.id))?;
        task(Job::Bake { oven: oven.id.clone(), product: self.next_bread()? }, Step::Walk)
    }

    /// Что испечь: самая пустая полка витрин, куда поместится вся партия; пустая полка — новый вид выпечки.
    fn next_bread(&self) -> Option<Product> {
        // Уже печётся, готово или в руках.
        let ovens = self.scenes[SceneId::Bakery as usize].objects.iter();
        let mut coming: Vec<Product> =
            ovens.filter_map(|o| o.baking.as_ref().map(|b| b.product).or(o.ready.as_ref().and_then(Item::box_product))).collect();
        for m in &self.staff.members {
            if let Some(Task { job: Job::Bake { product, .. }, .. }) = &m.task {
                coming.push(*product);
            }
            coming.extend(m.carrying.as_ref().and_then(Item::box_product));
        }
        let slots = || self.scenes[HALL].objects.iter().filter(|o| o.equip == Equip::BakeryCase).flat_map(|o| &o.slots);
        let fresh = Product::baked().find(|p| !coming.contains(p) && !slots().any(|s| s.assigned == Some(*p)));
        let capacity = self.slot_capacity();
        let wanted = slots().filter_map(|s| Some((s.count, s.assigned.or(fresh)?)));
        let fits = wanted.filter(|(count, product)| !coming.contains(product) && count + BAKE_BATCH <= capacity);
        fits.min_by_key(|(count, _)| *count).map(|(_, product)| product)
    }

    fn baker(&mut self, dt: f64, m: &mut Member) {
        let Some(Task { job, step, .. }) = &m.task else { return m.release() };
        let step = *step;
        match job {
            Job::Bake { oven, product } => {
                let (oven, product) = (oven.clone(), *product);
                self.bake(dt, m, &oven, product, step);
            }
            Job::Bread { from, item, shelf } => {
                let (from, item, shelf) = (from.clone(), item.clone(), shelf.clone());
                match step {
                    Step::ToOven | Step::Pick => self.take_bread(dt, m, &from, &item, step),
                    Step::ToShelf | Step::Stock => self.stock_bread(dt, m, &shelf, step),
                    _ => self.throw_box(dt, m, step),
                }
            }
            _ => m.release(),
        }
    }

    fn bake(&mut self, dt: f64, m: &mut Member, id: &Id, product: Product, step: Step) {
        let bakery = &self.scenes[SceneId::Bakery as usize];
        // Печь занял игрок — выбрать другое.
        let Some(oven) = bakery.object(id).filter(|o| o.is_idle_oven()) else { return m.release() };
        if step == Step::Walk {
            let goals = stand_goals(oven, staff_passable(bakery));
            if self.go_to(dt, m, SceneId::Bakery, &goals, Route::object("oven", id), STAFF_SPEED) {
                m.body.dir = Dir::Up;
                m.start_action(Step::Load, PICK_SECONDS, Some(id));
            }
        } else if m.tick_action(dt) {
            // Нет денег на продукты — подойдёт снова.
            if self.start_baking(id, product).is_ok() {
                m.completed();
            }
            m.release();
        }
    }

    /// Дойти до готовой коробки и взять её.
    fn take_bread(&mut self, dt: f64, m: &mut Member, from: &BreadFrom, id: &Id, step: Step) {
        let (scene, oven) = match from {
            BreadFrom::Oven(oven) => (SceneId::Bakery, Some(oven)),
            BreadFrom::Floor(scene) => (*scene, None),
        };
        let place = &self.scenes[scene as usize];
        let goals = match oven {
            Some(oven) => {
                let is_there = |o: &&Object| o.ready.as_ref().is_some_and(|it| it.id == *id);
                place.object(oven).filter(is_there).map(|o| stand_goals(o, staff_passable(place)))
            }
            None => place.items.iter().find(|it| it.id == *id).map(|it| beside(it.tile()).to_vec()),
        };
        // Коробку забрали — выбрать другое.
        let Some(goals) = goals else { return m.release() };
        if step == Step::ToOven {
            if self.go_to(dt, m, scene, &goals, Route::object("bread", id), STAFF_SPEED) {
                m.start_action(Step::Pick, PICK_SECONDS, oven);
            }
        } else if m.tick_action(dt) {
            let place = &mut self.scenes[scene as usize];
            m.carrying = match oven {
                Some(oven) => place.object_mut(oven).and_then(|o| o.ready.take()),
                None => place.take_item(id),
            };
            m.set_step(Step::ToShelf);
        }
    }

    /// Дойти до витрины и выложить; не поместилось — коробка остаётся рядом, пекарь вернётся за ней.
    fn stock_bread(&mut self, dt: f64, m: &mut Member, id: &Id, step: Step) {
        let hall = &self.scenes[HALL];
        let Some(shelf) = hall.object(id) else {
            self.drop_from_member(m);
            return m.release();
        };
        if step == Step::ToShelf {
            let goals = stand_goals(shelf, staff_passable(hall));
            if self.go_to(dt, m, SceneId::Hall, &goals, Route::object("shelf", id), STAFF_SPEED) {
                m.body.dir = Dir::Up;
                m.start_action(Step::Stock, STOCK_SECONDS, Some(id));
            }
            return;
        }
        if self.is_moving(id) || !m.tick_action(dt) {
            return;
        }
        let capacity = self.slot_capacity();
        if let (Some(shelf), Some(item)) = (self.scenes[HALL].object_mut(id), &mut m.carrying) {
            let product = item.box_product();
            let place = |wanted: Option<Product>| {
                (0..shelf.slots.len()).find(|i| shelf.slots[*i].assigned == wanted && can_stock(shelf, *i, item, capacity))
            };
            if let Some(slot) = place(product).or_else(|| place(None)) {
                let moved = stock_to_slot(shelf, slot, item, capacity);
                self.popup(SceneId::Hall, id, slot, format!("+{moved}"));
                m.completed();
            }
        }
        if m.carrying.as_ref().and_then(Item::box_count).is_some_and(|n| n > 0) {
            self.drop_from_member(m);
            m.release();
        } else {
            m.set_step(Step::ToTrash);
        }
    }

    // ---------- бариста ----------

    /// Гость, который ждёт дольше всех и которого ещё не обслуживают.
    fn choose_guest(&self) -> Option<Job> {
        let taken = |id: &Id| self.staff.tasks().any(|t| matches!(&t.job, Job::Guest { guest } if guest == id));
        let waiting = self.customers.list.iter().filter(|c| c.state == State::Waiting && !taken(&c.id));
        let guest = waiting.reduce(|best, c| if c.timer > best.timer { c } else { best })?;
        Some(Job::Guest { guest: guest.id.clone() })
    }

    fn barista(&mut self, dt: f64, m: &mut Member) {
        let Some(Task { job: Job::Guest { guest }, step, .. }) = &m.task else { return m.release() };
        let (id, step) = (guest.clone(), *step);
        // Не дождался, или подал игрок.
        let guest = self.customers.get(&id).filter(|c| c.state == State::Waiting);
        let Some(at) = guest.map(|c| c.body.tile()) else { return m.release() };
        match step {
            Step::ToCounter => {
                if self.go_to(dt, m, SceneId::Cafe, &[BARISTA_WAIT], Route::to("counter"), STAFF_SPEED) {
                    m.body.dir = Dir::Down;
                    m.start_action(Step::Brew, BREW_SECONDS, None);
                }
            }
            Step::Brew => {
                if m.tick_action(dt) {
                    m.set_step(Step::ToGuest);
                }
            }
            Step::ToGuest => {
                let goals = [at.shift((0, 1)), at.shift((0, -1))];
                if self.go_to(dt, m, SceneId::Cafe, &goals, Route::object("guest", &id), STAFF_SPEED) {
                    m.start_action(Step::Hand, HAND_SECONDS, None);
                }
            }
            _ => {
                if m.tick_action(dt) {
                    self.serve_guest(&id);
                    m.completed();
                    m.release();
                }
            }
        }
    }

    // ---------- охранник ----------

    /// Ближайший вор с товаром, которого не ловит другой охранник; воров нет — ссора в очереди, потом брошенный
    /// товар рядом со входом.
    fn choose_guard_job(&self, m: &Member) -> Option<Task> {
        let here = if m.scene == SceneId::Hall { m.body.tile() } else { PATROL_ROUTE[0] };
        let task = |job, step| Some(Task { job, step, timer: 0.0, object: None, cell: None });
        let chased = |id: &Id| self.staff.tasks().any(|t| matches!(&t.job, Job::Chase { thief } if thief == id));
        let thieves = self.customers.list.iter().filter(|c| c.is_detainable() && !chased(&c.id));
        if let Some(thief) = thieves.min_by_key(|c| c.body.tile().distance(here)) {
            return task(Job::Chase { thief: thief.id.clone() }, Step::Chase);
        }
        if self.customers.quarrel.is_some() && !self.staff.tasks().any(|t| matches!(t.job, Job::Calm)) {
            return task(Job::Calm, Step::Walk);
        }
        let taken = |id: &Id| self.staff.tasks().any(|t| matches!(&t.job, Job::Collect { item } if item == id));
        let goods = self.scenes[HALL].items.iter().filter(|it| it.is_goods() && !taken(&it.id) && in_guard_radius(it.tile()));
        let item = goods.min_by_key(|it| it.tile().distance(here))?;
        task(Job::Collect { item: item.id.clone() }, Step::Walk)
    }

    fn guard(&mut self, dt: f64, m: &mut Member) {
        match m.task.as_ref().map(|t| &t.job) {
            Some(Job::Collect { item }) => {
                let id = item.clone();
                let Some(at) = self.scenes[HALL].items.iter().find(|it| it.id == id).map(Item::tile) else { return m.release() };
                if self.go_to(dt, m, SceneId::Hall, &beside(at), Route::object("goods", &id), STAFF_SPEED) {
                    self.return_goods(&id);
                    m.release();
                }
            }
            Some(Job::Calm) => {
                // Помирил игрок или всё закончилось.
                let first = self.customers.quarrel.as_ref().and_then(|q| self.customers.get(&q.a));
                let Some(at) = first.map(|c| c.body.tile()) else { return m.release() };
                if m.task.as_ref().is_some_and(|t| t.step == Step::Walk) {
                    if self.go_to(dt, m, SceneId::Hall, &beside(at), Route::to("quarrel"), GUARD_CHASE_SPEED) {
                        m.start_action(Step::Calm, CALM_SECONDS, None);
                    }
                } else if m.tick_action(dt) {
                    self.calm_quarrel();
                    m.completed();
                    m.release();
                }
            }
            Some(Job::Chase { thief }) => {
                let id = thief.clone();
                // Вора задержал игрок или он ушёл — выбрать следующего.
                let Some(thief) = self.customers.get(&id).filter(|c| c.is_detainable()) else { return m.release() };
                let target = thief.body.tile();
                if !in_guard_radius(target) {
                    return self.patrol(dt, m);
                }
                let distance = hypot(thief.body.x - m.body.x, thief.body.y - m.body.y);
                if m.scene == SceneId::Hall && distance <= CATCH_DISTANCE {
                    self.detain(&id);
                    m.completed();
                    return m.release();
                }
                self.go_to(dt, m, SceneId::Hall, &[target], Route::object("chase", &id), GUARD_CHASE_SPEED);
            }
            _ => m.release(),
        }
    }

    /// Патруль тротуара: от точки к точке, у каждой — пауза лицом к магазину.
    fn patrol(&self, dt: f64, m: &mut Member) {
        m.seated_at = None;
        let (index, pause) = m.patrol;
        if pause > 0.0 {
            let pause = (pause - dt).max(0.0);
            m.patrol = (if pause == 0.0 { (index + 1) % PATROL_ROUTE.len() } else { index }, pause);
        } else if self.go_to(dt, m, SceneId::Hall, &[PATROL_ROUTE[index]], Route::to("patrol"), STAFF_SPEED) {
            m.body.dir = Dir::Left;
            m.patrol.1 = PATROL_PAUSE;
        }
    }

    // ---------- кассир ----------

    fn cashier(&mut self, dt: f64, m: &mut Member) {
        let Some(Task { job: Job::Checkout { checkout, .. }, step, .. }) = &m.task else { return m.release() };
        let (id, walking) = (checkout.clone(), *step == Step::Walk);
        let Some(spot) = self.scenes[HALL].object(&id).map(Object::cashier_spot) else { return m.release() };
        if walking {
            if self.player_at_checkout(&id) {
                return m.release();
            }
            if self.go_to(dt, m, SceneId::Hall, &[spot], Route::object("seat", &id), STAFF_SPEED) {
                m.set_step(Step::Work);
                m.seated_at = Some(id);
                m.body.dir = Dir::Down;
            }
            return;
        }
        m.body.dir = Dir::Down;
        let has_customer = self.customers.at_register(&id).is_some();
        let seconds = m.task_seconds(SCAN_SECONDS);
        let Some(Task { job: Job::Checkout { serving, .. }, timer, .. }) = &mut m.task else { return };
        *serving = has_customer;
        *timer = if has_customer { *timer + dt } else { 0.0 };
        if !has_customer || *timer < seconds {
            return;
        }
        *timer = 0.0;
        if matches!(self.scan(&id), Some(Scan::Paid)) {
            *serving = false;
            m.completed();
        }
    }

    // ---------- грузчик ----------

    fn loader(&mut self, dt: f64, m: &mut Member) {
        let Some(Task { job: Job::Deliver { item }, step, .. }) = &m.task else { return m.release() };
        let (id, step) = (item.clone(), *step);
        if !matches!(step, Step::ToBox | Step::Pick) {
            return self.carry_to_rack(dt, m, LOADER_CARRY_SPEED, true);
        }
        // Коробку уже забрали — новая задача.
        let Some(at) = self.scenes[HALL].items.iter().find(|it| it.id == id).map(Item::tile) else { return m.release() };
        if step == Step::ToBox {
            if self.go_to(dt, m, SceneId::Hall, &beside(at), Route::object("box", &id), STAFF_SPEED) {
                m.start_action(Step::Pick, PICK_SECONDS, None);
            }
        } else if m.tick_action(dt) {
            m.carrying = self.scenes[HALL].take_item(&id);
            m.set_step(Step::ToRack);
        }
    }

    // ---------- продавец ----------

    /// По порядку стеллажей и полок: первая неполная полка, товар которой есть на складе.
    /// Самое пустое место, для которого на складе есть товар; при равенстве — первое по порядку.
    fn choose_restock(&self) -> Option<Job> {
        let taken = |shelf: &Id, product: Product| {
            self.staff.tasks().any(|t| matches!(&t.job, Job::Restock { shelf: s, product: p, .. } if s == shelf && *p == product))
        };
        let mut limit = self.slot_capacity();
        let mut best = None;
        for shelf in self.scenes[HALL].open_shelves().filter(|o| !self.is_moving(&o.id)) {
            for slot in &shelf.slots {
                let Some(product) = slot.assigned.filter(|_| slot.count < limit) else { continue };
                if (slot.count > 0 && slot.product != Some(product)) || taken(&shelf.id, product) {
                    continue;
                }
                if let Some(source) = self.find_box(product) {
                    limit = slot.count;
                    best = Some(Job::Restock { shelf: shelf.id.clone(), product, source });
                }
            }
        }
        best
    }

    /// Коробка с товаром на складе: сначала на стеллажах, потом на полу.
    fn find_box(&self, product: Product) -> Option<Source> {
        let warehouse = &self.scenes[WAREHOUSE];
        let fits = |it: &Item| it.has_product(product) && !self.is_reserved(&it.id);
        for rack in &warehouse.objects {
            let stored = rack.cells.iter().enumerate().find_map(|(i, c)| c.as_ref().filter(|it| fits(it)).map(|it| (i, it)));
            if let Some((index, item)) = stored {
                return Some(Source { item: item.id.clone(), cell: Some(CellRef { rack: rack.id.clone(), index }) });
            }
        }
        warehouse.items.iter().find(|it| fits(it)).map(|it| Source { item: it.id.clone(), cell: None })
    }

    fn seller(&mut self, dt: f64, m: &mut Member) {
        let Some(Task { job: Job::Restock { shelf, product, source }, step, .. }) = &m.task else { return m.release() };
        let (shelf, product, step) = (shelf.clone(), *product, *step);
        match step {
            Step::ToSource | Step::Pick => {
                let source = source.clone();
                self.take_source(dt, m, &source, step);
            }
            Step::ToShelf | Step::Stock => self.stock_shelf(dt, m, &shelf, product, step),
            _ => self.dispose_box(dt, m, step),
        }
    }

    /// Дойти до коробки на складе и взять её.
    fn take_source(&mut self, dt: f64, m: &mut Member, source: &Source, step: Step) {
        let warehouse = &mut self.scenes[WAREHOUSE];
        let (goals, route, rack) = match &source.cell {
            Some(cell) => {
                let stored = |rack: &Object| rack.cells[cell.index].as_ref().is_some_and(|it| it.id == source.item);
                let Some(rack) = warehouse.object(&cell.rack).filter(|r| stored(r)) else { return m.release() };
                (stand_goals(rack, staff_passable(warehouse)), Route::object("rack", &cell.rack), Some(&cell.rack))
            }
            None => {
                let Some(item) = warehouse.items.iter().find(|it| it.id == source.item) else { return m.release() };
                (beside(item.tile()).to_vec(), Route::object("box", &source.item), None)
            }
        };
        if step == Step::Pick {
            if m.tick_action(dt) {
                m.carrying = match &source.cell {
                    Some(cell) => warehouse.object_mut(&cell.rack).and_then(|rack| rack.cells[cell.index].take()),
                    None => warehouse.take_item(&source.item),
                };
                m.set_step(Step::ToShelf);
            }
        } else if self.go_to(dt, m, SceneId::Warehouse, &goals, route, STAFF_SPEED) {
            if rack.is_some() {
                m.body.dir = Dir::Up;
            }
            m.start_action(Step::Pick, PICK_SECONDS, rack);
        }
    }

    fn stock_shelf(&mut self, dt: f64, m: &mut Member, id: &Id, product: Product, step: Step) {
        let hall = &self.scenes[HALL];
        let Some(shelf) = hall.object(id) else { return m.set_step(Step::Dispose) };
        if step == Step::ToShelf {
            let goals = stand_goals(shelf, staff_passable(hall));
            if self.go_to(dt, m, SceneId::Hall, &goals, Route::object("shelf", id), STAFF_SPEED) {
                m.body.dir = Dir::Up;
                m.start_action(Step::Stock, STOCK_SECONDS, Some(id));
            }
            return;
        }
        // Стеллаж переносят — подождать, пока его поставят.
        if self.is_moving(id) || !m.tick_action(dt) {
            return;
        }
        // Только на полки с тем же товаром: ассортимент продавец не меняет.
        let capacity = self.slot_capacity();
        let mut moved = 0;
        if let (Some(shelf), Some(item)) = (self.scenes[HALL].object_mut(id), &mut m.carrying) {
            for index in 0..shelf.slots.len() {
                if shelf.slots[index].assigned == Some(product) && can_stock(shelf, index, item, capacity) {
                    moved += stock_to_slot(shelf, index, item, capacity);
                }
            }
            if moved > 0 {
                let slot = shelf.slots.iter().position(|s| s.product == Some(product)).unwrap_or(0);
                self.popup(SceneId::Hall, id, slot, format!("+{moved}"));
                m.completed();
            }
        }
        m.set_step(Step::Dispose);
    }

    /// Пустую коробку — в мусорку, с товаром — обратно на склад.
    fn dispose_box(&mut self, dt: f64, m: &mut Member, mut step: Step) {
        if step == Step::Dispose {
            let has_goods = m.carrying.as_ref().and_then(Item::box_count).is_some_and(|n| n > 0);
            step = if has_goods { Step::ToRack } else { Step::ToTrash };
            m.set_step(step);
        }
        if matches!(step, Step::ToTrash | Step::Trash) {
            self.throw_box(dt, m, step);
        } else {
            self.carry_to_rack(dt, m, STAFF_SPEED, false);
        }
    }

    /// Пустую коробку из рук — в мусорку зала.
    fn throw_box(&mut self, dt: f64, m: &mut Member, step: Step) {
        let hall = &self.scenes[HALL];
        let Some(trash) = hall.objects.iter().find(|o| o.equip == Equip::TrashCan) else {
            self.drop_from_member(m);
            return m.release();
        };
        let id = trash.id.clone();
        if step == Step::ToTrash {
            let goals = stand_goals(trash, staff_passable(hall));
            if self.go_to(dt, m, SceneId::Hall, &goals, Route::object("trash", &id), STAFF_SPEED) {
                m.start_action(Step::Trash, TRASH_SECONDS, Some(&id));
            }
        } else if m.tick_action(dt) {
            m.carrying = None;
            self.apply_money(Category::Boxes, EMPTY_BOX_REWARD_CENTS);
            m.release();
        }
    }

    // ---------- общее ----------

    /// Отнести коробку из рук на обещанное место стеллажа; место заняли — на другое, мест нет — на пол рядом.
    fn carry_to_rack(&mut self, dt: f64, m: &mut Member, speed: f64, counts: bool) {
        let Some(task) = &mut m.task else { return };
        let warehouse = &self.scenes[WAREHOUSE];
        let is_free = |c: &CellRef| warehouse.object(&c.rack).is_some_and(|rack| rack.cells.get(c.index).is_some_and(Option::is_none));
        if !task.cell.as_ref().is_some_and(is_free) {
            task.cell = self.free_cell();
            task.timer = 0.0;
            task.step = Step::ToRack;
        }
        let step = task.step;
        let rack = task.cell.clone().and_then(|cell| warehouse.object(&cell.rack).map(|rack| (rack, cell)));
        let Some((rack, cell)) = rack else {
            if m.scene != SceneId::Warehouse {
                if let Some(rack) = warehouse.objects.iter().find(|o| o.equip.has_cells()) {
                    let goals = stand_goals(rack, staff_passable(warehouse));
                    if !self.go_to(dt, m, SceneId::Warehouse, &goals, Route::to("rack-full"), speed) {
                        return;
                    }
                }
            }
            self.drop_from_member(m);
            return self.box_delivered(m, counts);
        };
        if step == Step::ToRack {
            let goals = stand_goals(rack, staff_passable(warehouse));
            if self.go_to(dt, m, SceneId::Warehouse, &goals, Route::object("rack", &cell.rack), speed) {
                m.body.dir = Dir::Up;
                m.start_action(Step::Put, PICK_SECONDS, Some(&cell.rack));
            }
        } else if m.tick_action(dt) {
            if let Some(rack) = self.scenes[WAREHOUSE].object_mut(&cell.rack) {
                rack.cells[cell.index] = m.carrying.take();
            }
            self.box_delivered(m, counts);
        }
    }

    fn box_delivered(&self, m: &mut Member, counts: bool) {
        if counts {
            m.completed();
        }
        m.release();
    }

    /// Свободное место склада, не обещанное другому сотруднику.
    fn free_cell(&self) -> Option<CellRef> {
        let reserved = |rack: &Id, index| self.staff.tasks().any(|t| t.cell.as_ref().is_some_and(|c| c.index == index && c.rack == *rack));
        self.scenes[WAREHOUSE].objects.iter().find_map(|rack| {
            let index = (0..rack.cells.len()).find(|i| rack.cells[*i].is_none() && !reserved(&rack.id, *i))?;
            Some(CellRef { rack: rack.id.clone(), index })
        })
    }

    /// За коробкой уже идёт другой сотрудник.
    fn is_reserved(&self, item: &Id) -> bool {
        self.staff.tasks().any(|t| match &t.job {
            Job::Deliver { item: id } | Job::Bread { item: id, .. } => id == item,
            Job::Restock { source, .. } => source.item == *item,
            _ => false,
        })
    }

    /// Дойти до клеток goals в сцене target: в другую сцену — через двери, как игрок.
    fn go_to(&self, dt: f64, m: &mut Member, target: SceneId, goals: &[Tile], route: Route, speed: f64) -> bool {
        let scene = &self.scenes[m.scene as usize];
        if m.scene == target {
            return m.body.walk_to(dt, &scene.map, staff_passable(scene), goals, route, speed);
        }
        // Все помещения соединены через зал, склад — через кабинет.
        let next = match (m.scene, target) {
            (SceneId::Warehouse, _) | (SceneId::Hall, SceneId::Warehouse) => SceneId::Office,
            (SceneId::Office, SceneId::Warehouse) | (SceneId::Hall, _) => target,
            _ => SceneId::Hall,
        };
        let Some(door) = scene.doors.iter().find(|d| d.to == next) else { return false };
        if m.body.walk_to(dt, &scene.map, staff_passable(scene), &[door.at], Route::to("door"), speed) {
            m.scene = door.to;
            m.body.place(door.spawn);
        }
        false
    }

    /// Подбор брошенного вором товара: на баланс — текущая закупочная цена, предмет исчезает.
    pub(super) fn return_goods(&mut self, id: &Id) {
        for scene in SCENES {
            let items = &mut self.scenes[scene as usize].items;
            let goods = items.iter().position(|it| it.id == *id && it.is_goods());
            if let Some(Item { kind: ItemKind::Goods { product, .. }, .. }) = goods.map(|i| items.remove(i)) {
                return self.apply_money(Category::Returns, self.market.price(product).purchase);
            }
        }
    }
}
