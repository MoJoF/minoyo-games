//! Событие дня и задание дня. Клиент: economy/events.js (там описаны правила).

use super::catalog::{Product, ProductCategory};
use super::economy::Category;
use super::items::{Item, BOX_CAPACITY};
use super::math::round;
use super::progress::{NoticeKind, DIRT_SPOTS};
use super::world::Scene;
use super::{Game, HALL, WAREHOUSE};

/// Доля дней без события.
const QUIET_DAY_CHANCE: f64 = 0.35;
pub const RUSH_MINUTES: i64 = 120;
/// Во сколько раз больше или меньше покупателей за весь день.
pub const RUSH_FLOW: f64 = 1.35;
const RAIN_FLOW: f64 = 0.7;
pub const RAIN_DIRT: f64 = 2.0;
const INSPECTION_REWARD_CENTS: i64 = 150_00;
const INSPECTION_REPUTATION: f64 = 3.0;
const INSPECTION_FINE_CENTS: i64 = 100_00;
/// Репутация за каждое замечание проверки.
const INSPECTION_PENALTY: f64 = 2.0;
const WHOLESALE_PERCENT: i64 = 160;
const WHOLESALE_MAX_BOXES: usize = 3;
const MIN_GOAL_REWARD_CENTS: i64 = 50_00;
const GOAL_REPUTATION: f64 = 1.0;
/// Какую долю покупателей дня нужно обслужить, чтобы выполнить задание.
const GOAL_PLAN_SHARE: f64 = 0.9;

#[derive(Clone, Debug, PartialEq)]
pub enum Event {
    /// Час пик: два часа подряд покупателей больше.
    Rush { from: i64 },
    /// Праздник: каждый берёт больше товаров категории.
    Holiday { category: ProductCategory },
    /// Проверка в минуту `at`.
    Inspection { at: i64, done: bool },
    /// Отдать полные коробки со склада.
    Wholesale { product: Product, boxes: i64, reward: i64, done: bool },
    /// Поставщик продаёт категорию дешевле.
    Sale { category: ProductCategory },
    /// Покупателей меньше, грязи больше.
    Rain,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GoalKind {
    Serve,
    Sell,
    Revenue,
    /// День без штрафов к репутации.
    Clean,
}

const GOALS: [(GoalKind, &str); 4] =
    [(GoalKind::Serve, "serve"), (GoalKind::Sell, "sell"), (GoalKind::Revenue, "revenue"), (GoalKind::Clean, "clean")];

impl GoalKind {
    pub fn id(self) -> &'static str {
        GOALS[self as usize].1
    }
    pub fn parse(id: &str) -> Option<GoalKind> {
        GOALS.iter().find(|g| g.1 == id).map(|g| g.0)
    }
}

#[derive(Clone, Debug)]
pub struct Goal {
    pub kind: GoalKind,
    pub target: i64,
    pub reward: i64,
    pub done: bool,
}

pub struct DayEvents {
    pub today: Option<Event>,
    pub goal: Goal,
}

impl DayEvents {
    /// Первый день: без события, задание известно.
    pub fn new() -> DayEvents {
        DayEvents { today: None, goal: Goal { kind: GoalKind::Serve, target: 30, reward: 100_00, done: false } }
    }

    pub fn is_rain(&self) -> bool {
        self.today == Some(Event::Rain)
    }

    /// Во сколько раз меняется дневной поток.
    pub fn flow(&self) -> f64 {
        match self.today {
            Some(Event::Rush { .. }) => RUSH_FLOW,
            Some(Event::Rain) => RAIN_FLOW,
            _ => 1.0,
        }
    }
}

/// Товары, у которых есть место на полках зала, в порядке полок.
/// Товары, у которых есть место на полках зала.
pub fn traded_products(hall: &Scene) -> Vec<Product> {
    let mut list = Vec::new();
    for product in hall.shelves().flat_map(|o| &o.slots).flat_map(|s| [s.product, s.assigned]).flatten() {
        if !list.contains(&product) {
            list.push(product);
        }
    }
    list
}

/// Категории, которыми торгует магазин.
pub fn traded_categories(hall: &Scene) -> Vec<ProductCategory> {
    let products = traded_products(hall);
    ProductCategory::all().filter(|c| products.iter().any(|p| p.category() == *c)).collect()
}

fn dollars(cents: i64) -> String {
    format!("${}", cents / 100)
}

fn clock(minutes: i64) -> String {
    format!("{:02}:{:02}", minutes / 60, minutes % 60)
}

fn title(event: &Event) -> String {
    match event {
        Event::Rush { from } => format!("Час пик с {} до {}", clock(*from), clock(from + RUSH_MINUTES)),
        Event::Holiday { category } => format!("Праздник: спрашивают «{}»", category.name()),
        Event::Inspection { .. } => "Сегодня придёт проверка".into(),
        Event::Wholesale { product, boxes, .. } => format!("Оптовый заказ: {}, {boxes} кор.", product.name()),
        Event::Sale { category } => format!("Дешевле у поставщика: «{}»", category.name()),
        Event::Rain => "Дождь: людей меньше, грязи больше".into(),
    }
}

fn is_full_box(item: &Item, product: Product) -> bool {
    item.box_count() == Some(BOX_CAPACITY) && item.box_product() == Some(product)
}

impl Game {
    fn create_event(&mut self) -> Option<Event> {
        let hall = &self.scenes[HALL];
        match self.rng.below(6) {
            0 => Some(Event::Rush { from: (12 + self.rng.below(6) as i64) * 60 }),
            1 => {
                let categories = traded_categories(hall);
                (!categories.is_empty()).then(|| Event::Holiday { category: categories[self.rng.below(categories.len())] })
            }
            2 => Some(Event::Inspection { at: (10 + self.rng.below(10) as i64) * 60, done: false }),
            3 => {
                let products: Vec<Product> = traded_products(hall).into_iter().filter(|p| !p.is_baked()).collect();
                if products.is_empty() {
                    return None;
                }
                let product = products[self.rng.below(products.len())];
                let boxes = 1 + self.rng.below(WHOLESALE_MAX_BOXES) as i64;
                let unit = round((self.market.price(product).purchase * WHOLESALE_PERCENT) as f64 / 100.0) as i64;
                Some(Event::Wholesale { product, boxes, reward: unit * BOX_CAPACITY * boxes, done: false })
            }
            4 => {
                let category = self.rng.below(ProductCategory::supplied().count());
                ProductCategory::supplied().nth(category).map(|category| Event::Sale { category })
            }
            _ => Some(Event::Rain),
        }
    }

    /// Цель от вчерашнего дня, умноженного на factor.
    fn goal_target(&self, kind: GoalKind, factor: f64) -> i64 {
        let last = self.stats.history.last();
        let (customers, units, revenue) = last.map_or((0, 0, 0), |d| (d.customers, d.units_sold, d.revenue));
        match kind {
            GoalKind::Serve => (round(customers as f64 * factor) as i64).max(20),
            GoalKind::Sell => (round(units as f64 * factor) as i64).max(30),
            GoalKind::Revenue => (round((revenue as f64 * factor) / 1000.0) as i64 * 1000).max(200_00),
            GoalKind::Clean => 1,
        }
    }

    fn create_goal(&mut self) -> Goal {
        let revenue = self.stats.history.last().map_or(0, |d| d.revenue);
        let kind = GOALS[self.rng.below(GOALS.len())].0;
        // Чуть больше, чем вчера; в дождь — меньше.
        let factor = if self.events.is_rain() { RAIN_FLOW } else { 1.1 };
        let target = self.goal_target(kind, factor);
        // Десятая часть вчерашней выручки, с точностью до $10.
        let reward = (revenue / 10_000 * 1000).max(MIN_GOAL_REWARD_CENTS);
        Goal { kind, target, reward, done: false }
    }

    /// Начало следующего дня.
    pub(super) fn new_day_events(&mut self) {
        self.events.today = if self.rng.unit() < QUIET_DAY_CHANCE { None } else { self.create_event() };
        self.events.goal = self.create_goal();
        if let Some(event) = &self.events.today {
            self.notifications.push(title(event), NoticeKind::Info);
        }
    }

    /// Магазин открылся, известно число покупателей: придёт меньше, чем вчера, — цель ниже.
    pub(super) fn start_day_events(&mut self) {
        let yesterday = self.stats.history.last().map_or(0, |d| d.customers);
        if yesterday == 0 {
            return;
        }
        let factor = (self.customers.plan.total as f64 * GOAL_PLAN_SHARE) / yesterday as f64;
        let target = self.goal_target(self.events.goal.kind, factor);
        self.events.goal.target = self.events.goal.target.min(target);
    }

    pub(super) fn update_events(&mut self) {
        if !self.day.is_open() {
            return;
        }
        if let Some(Event::Inspection { at, done: done @ false }) = &mut self.events.today {
            if self.day.minutes >= *at as f64 {
                *done = true;
                self.inspect();
            }
        }
        let goal = &self.events.goal;
        let value = match goal.kind {
            GoalKind::Serve => self.stats.served_today,
            GoalKind::Sell => self.ledger.units_sold_today,
            GoalKind::Revenue => self.ledger.day_stats().revenue,
            GoalKind::Clean => return,
        };
        if !goal.done && value >= goal.target {
            self.reward_goal();
        }
    }

    /// Конец дня: день без штрафов к репутации.
    pub(super) fn end_day_events(&mut self) {
        if !self.events.goal.done && self.events.goal.kind == GoalKind::Clean && !self.rep.penalized_today {
            self.reward_goal();
        }
    }

    fn reward_goal(&mut self) {
        let goal = &mut self.events.goal;
        goal.done = true;
        let reward = goal.reward;
        self.stats.goals_done += 1;
        self.apply_money(Category::Reward, reward);
        self.rep.change(GOAL_REPUTATION);
        self.notifications.push(format!("Задание выполнено: +{}", dollars(reward)), NoticeKind::Success);
    }

    /// Замечания проверки сейчас.
    fn inspection_problems(&self) -> Vec<&'static str> {
        let hall = &self.scenes[HALL];
        let overpriced = |s: &super::world::Slot| s.count > 0 && s.product.is_some_and(|p| !self.market.is_retail_allowed(p));
        let mut problems = Vec::new();
        if hall.dirt.len() >= DIRT_SPOTS {
            problems.push("грязь");
        }
        if hall.objects.iter().any(|o| o.broken.is_some()) {
            problems.push("поломки");
        }
        if hall.shelves().flat_map(|o| &o.slots).any(overpriced) {
            problems.push("цены");
        }
        problems
    }

    fn inspect(&mut self) {
        let problems = self.inspection_problems();
        if problems.is_empty() {
            self.rep.change(INSPECTION_REPUTATION);
            self.apply_money(Category::Reward, INSPECTION_REWARD_CENTS);
            self.notifications.push(format!("Проверка пройдена: +{}", dollars(INSPECTION_REWARD_CENTS)), NoticeKind::Success);
            return;
        }
        // Штраф не больше, чем есть денег.
        let fine = (INSPECTION_FINE_CENTS * problems.len() as i64).min(self.ledger.balance.max(0));
        self.rep.change(-INSPECTION_PENALTY * problems.len() as f64);
        self.rep.penalized_today = true;
        self.apply_money(Category::Fine, -fine);
        self.notifications.push(format!("Проверка: {}. Штраф {}", problems.join(", "), dollars(fine)), NoticeKind::Error);
    }

    /// Отдать оптовый заказ: полные коробки уходят со стеллажей склада, потом с пола. Возвращает плату.
    pub(super) fn deliver_wholesale(&mut self) -> Result<i64, &'static str> {
        let Some(Event::Wholesale { product, boxes, reward, done: done @ false }) = &mut self.events.today else {
            return Err("Сегодня нет оптового заказа");
        };
        let (product, reward, mut left) = (*product, *reward, *boxes);
        let warehouse = &mut self.scenes[WAREHOUSE];
        let stored = warehouse.objects.iter().flat_map(|o| o.cells.iter().flatten());
        if (stored.chain(&warehouse.items).filter(|it| is_full_box(it, product)).count() as i64) < left {
            return Err("На складе не хватает полных коробок");
        }
        *done = true;
        for cell in warehouse.objects.iter_mut().flat_map(|o| &mut o.cells) {
            if left > 0 && cell.as_ref().is_some_and(|it| is_full_box(it, product)) {
                *cell = None;
                left -= 1;
            }
        }
        warehouse.items.retain(|it| {
            let taken = left > 0 && is_full_box(it, product);
            left -= i64::from(taken);
            !taken
        });
        self.apply_money(Category::Wholesale, reward);
        Ok(reward)
    }
}

#[cfg(test)]
mod tests {
    use super::super::math::Rng;
    use super::*;

    #[test]
    fn wholesale_takes_only_full_boxes() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        let bread = Product(0);
        game.events.today = Some(Event::Wholesale { product: bread, boxes: 2, reward: 500, done: false });
        let add = |game: &mut Game, product| {
            let item = Item::full_box(&mut game.ids, product, 100);
            game.scenes[WAREHOUSE].drop_item(item, 100.0, 200.0);
        };
        add(&mut game, bread);
        add(&mut game, Product(1));
        assert!(game.deliver_wholesale().is_err());
        add(&mut game, bread);
        let before = game.ledger.balance;
        assert_eq!(game.deliver_wholesale(), Ok(500));
        assert_eq!((game.ledger.balance - before, game.scenes[WAREHOUSE].items.len()), (500, 1));
        assert!(game.deliver_wholesale().is_err());
    }

    #[test]
    fn inspection() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        game.day.start().unwrap();
        game.rep.value = 50.0;
        game.events.today = Some(Event::Inspection { at: 480, done: false });
        game.update_events();
        game.update_events();
        assert_eq!((game.rep.value, game.ledger.balance), (53.0, 1500_00 + 150_00));
        assert_eq!(game.events.today, Some(Event::Inspection { at: 480, done: true }));
    }
}
