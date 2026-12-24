//! Деньги, цены, скидки, развитие, рабочий день, статистика. Все суммы — в центах.
//! Клиент: economy/ledger.js, pricing.js, discounts.js, progression.js, day-cycle.js, statistics.js.

use super::catalog::{Product, PRODUCTS};
use super::math::round;
use super::upgrades::UPGRADE_COUNT;

pub const STARTING_BALANCE_CENTS: i64 = 1500_00;

// ---------- журнал денег ----------

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Category {
    Sales,
    Coffee,
    Cafe,
    Wholesale,
    Reward,
    Boxes,
    Returns,
    EquipmentSale,
    Purchases,
    Rent,
    Tax,
    Salaries,
    Hiring,
    Equipment,
    Expansion,
    Rooms,
    Baking,
    Fine,
    Courses,
}

const CATEGORIES: [(Category, &str, &str); 19] = [
    (Category::Sales, "sales", "Выручка"),
    (Category::Coffee, "coffee", "Кофе"),
    (Category::Cafe, "cafe", "Кафе"),
    (Category::Wholesale, "wholesale", "Оптовый заказ"),
    (Category::Reward, "reward", "Награды"),
    (Category::Boxes, "boxes", "Пустые коробки"),
    (Category::Returns, "returns", "Возврат украденного"),
    (Category::EquipmentSale, "equipmentSale", "Продажа оборудования"),
    (Category::Purchases, "purchases", "Закупка товара"),
    (Category::Rent, "rent", "Аренда"),
    (Category::Tax, "tax", "Налог"),
    (Category::Salaries, "salaries", "Зарплаты"),
    (Category::Hiring, "hiring", "Найм"),
    (Category::Equipment, "equipment", "Оборудование"),
    (Category::Expansion, "expansion", "Расширение"),
    (Category::Rooms, "rooms", "Новые помещения"),
    (Category::Baking, "baking", "Продукты для пекарни"),
    (Category::Fine, "fine", "Штраф"),
    (Category::Courses, "courses", "Курсы"),
];

impl Category {
    pub fn id(self) -> &'static str {
        CATEGORIES[self as usize].1
    }
    pub fn label(self) -> &'static str {
        CATEGORIES[self as usize].2
    }
    pub fn parse(id: &str) -> Option<Category> {
        CATEGORIES.iter().find(|c| c.1 == id).map(|c| c.0)
    }
}

/// Налог: с выручки за день выше суммы — процент, с каждой части свой. Клиент: economy/tax.js.
const TAX_STEPS: [(i64, i64); 3] = [(3_000_00, 10), (6_000_00, 20), (12_000_00, 30)];

pub fn tax_cents(revenue: i64) -> i64 {
    let part = |i: usize| revenue.min(TAX_STEPS.get(i + 1).map_or(i64::MAX, |s| s.0)) - TAX_STEPS[i].0;
    (0..TAX_STEPS.len()).map(|i| part(i).max(0) * TAX_STEPS[i].1 / 100).sum()
}

pub struct Ledger {
    pub balance: i64,
    /// Валовая выручка за всё время (для уровней).
    pub gross_revenue: i64,
    pub units_sold_total: i64,
    pub units_sold_today: i64,
    /// Статья → сумма за день (доход +, расход −), в порядке появления.
    pub today: Vec<(Category, i64)>,
}

#[derive(Clone, Default)]
pub struct DayStats {
    pub revenue: i64,
    pub income: i64,
    pub expenses: Vec<(Category, i64)>,
    pub units_sold: i64,
}

impl DayStats {
    pub fn expenses_total(&self) -> i64 {
        self.expenses.iter().map(|e| e.1).sum()
    }
    pub fn profit(&self) -> i64 {
        self.income - self.expenses_total()
    }
}

impl Ledger {
    pub fn new() -> Ledger {
        Ledger { balance: STARTING_BALANCE_CENTS, gross_revenue: 0, units_sold_total: 0, units_sold_today: 0, today: Vec::new() }
    }

    pub fn record(&mut self, category: Category, cents: i64) {
        self.balance += cents;
        match self.today.iter_mut().find(|e| e.0 == category) {
            Some(entry) => entry.1 += cents,
            None => self.today.push((category, cents)),
        }
        if category == Category::Sales {
            self.gross_revenue += cents;
        }
    }

    pub fn can_afford(&self, cents: i64) -> bool {
        self.balance >= cents
    }

    pub fn day_stats(&self) -> DayStats {
        DayStats {
            revenue: self.today.iter().find(|e| e.0 == Category::Sales).map_or(0, |e| e.1),
            income: self.today.iter().filter(|e| e.1 >= 0).map(|e| e.1).sum(),
            expenses: self.today.iter().filter(|e| e.1 < 0).map(|e| (e.0, -e.1)).collect(),
            units_sold: self.units_sold_today,
        }
    }

    pub fn new_day(&mut self) {
        self.today.clear();
        self.units_sold_today = 0;
    }
}

// ---------- цены ----------

/// Больше этой цены поставить нельзя: дальше суммы теряли бы точность.
pub const MAX_PRICE_CENTS: i64 = 1_000_000_000_000;

#[derive(Clone, Copy)]
pub struct Price {
    pub purchase: i64,
    pub retail: i64,
    pub sold_today: i64,
    /// Сколько раз спросили товар, которым магазин не торгует.
    pub asked: i64,
}

pub struct Market {
    pub entries: [Price; PRODUCTS.len()],
}

impl Market {
    pub fn new() -> Market {
        Market { entries: std::array::from_fn(|i| Price { purchase: PRODUCTS[i].price, retail: PRODUCTS[i].price, sold_today: 0, asked: 0 }) }
    }

    pub fn price(&self, product: Product) -> &Price {
        &self.entries[product.0 as usize]
    }

    pub fn price_mut(&mut self, product: Product) -> &mut Price {
        &mut self.entries[product.0 as usize]
    }

    /// Покупатели берут товар, только если розничная цена не выше 200% закупочной.
    pub fn is_retail_allowed(&self, product: Product) -> bool {
        let price = self.price(product);
        price.retail <= price.purchase * 2
    }

    pub fn set_retail(&mut self, product: Product, cents: i64) -> Result<(), &'static str> {
        if !(0..=MAX_PRICE_CENTS).contains(&cents) {
            return Err("Неверная цена");
        }
        self.price_mut(product).retail = cents;
        Ok(())
    }

    /// Процент от текущей закупочной цены, с округлением до цента.
    pub fn set_retail_percent(&mut self, products: &[Product], percent: f64) -> Result<(), &'static str> {
        let retail = |market: &Market, product| round(market.price(product).purchase as f64 * percent / 100.0);
        let allowed = |cents: f64| (0.0..=MAX_PRICE_CENTS as f64).contains(&cents);
        if percent < 0.0 || !products.iter().all(|p| allowed(retail(self, *p))) {
            return Err("Неверный процент");
        }
        for &product in products {
            self.price_mut(product).retail = retail(self, product) as i64;
        }
        Ok(())
    }

    /// Начало рабочего дня: спросы считаются заново.
    pub fn start_day(&mut self) {
        for e in &mut self.entries {
            e.asked = 0;
        }
    }

    /// Начало нового дня: +1% и ещё 0,01% за каждую проданную вчера единицу; не продавался — без изменений.
    pub fn new_day(&mut self) {
        for e in &mut self.entries {
            if e.sold_today > 0 {
                let next = round(e.purchase as f64 * (1.0 + 0.01 + 0.0001 * e.sold_today as f64));
                e.purchase = (next as i64).min(MAX_PRICE_CENTS);
            }
            e.sold_today = 0;
        }
    }
}

// ---------- скидки ----------

pub const DISCOUNT_PERCENTS: [i64; 6] = [5, 10, 15, 20, 25, 50];

#[derive(Default)]
pub struct Discounts {
    /// Товар → процент, в порядке назначения.
    pub active: Vec<(Product, i64)>,
    pub cancelled_today: Vec<Product>,
}

impl Discounts {
    pub fn percent(&self, product: Product) -> i64 {
        self.active.iter().find(|d| d.0 == product).map_or(0, |d| d.1)
    }

    /// shelf_products — сколько разных товаров на полках: от них зависит лимит скидок (3 или 5).
    pub fn apply(&mut self, product: Product, percent: f64, shelf_products: i64) -> Result<(), &'static str> {
        let Some(&percent) = DISCOUNT_PERCENTS.iter().find(|p| **p as f64 == percent) else { return Err("Недопустимый размер скидки") };
        if self.active.iter().any(|d| d.0 == product) {
            return Err("Скидка уже назначена");
        }
        if self.cancelled_today.contains(&product) {
            return Err("Скидку на этот товар сегодня уже отменили");
        }
        if self.active.len() >= if shelf_products <= 10 { 3 } else { 5 } {
            return Err("Достигнут лимит скидок");
        }
        self.active.push((product, percent));
        Ok(())
    }

    pub fn cancel(&mut self, product: Product) -> Result<(), &'static str> {
        let index = self.active.iter().position(|d| d.0 == product).ok_or("Скидки нет")?;
        self.active.remove(index);
        if !self.cancelled_today.contains(&product) {
            self.cancelled_today.push(product);
        }
        Ok(())
    }

    pub fn new_day(&mut self) {
        self.active.clear();
        self.cancelled_today.clear();
    }
}

/// Цена со скидкой, округлённая до цента.
pub fn discounted_price(retail: i64, percent: i64) -> i64 {
    round((retail * (100 - percent)) as f64 / 100.0) as i64
}

// ---------- развитие ----------

pub const MAX_LEVEL: i64 = 100;

#[derive(Default)]
pub struct Progression {
    pub level: i64,
    /// Очки развития: 1 за уровень.
    pub points: i64,
    /// Купленные ступени улучшений (upgrades.rs).
    pub upgrades: [i64; UPGRADE_COUNT],
}

/// Уровень при накопленной выручке: первый — $1,000, каждый следующий дороже предыдущего на $250.
pub fn level_for_revenue(gross_revenue: i64) -> i64 {
    let mut threshold = 0;
    for level in 0..MAX_LEVEL {
        threshold += 1_000_00 + 250_00 * level;
        if gross_revenue < threshold {
            return level;
        }
    }
    MAX_LEVEL
}

impl Progression {
    pub fn update(&mut self, gross_revenue: i64) {
        let gained = level_for_revenue(gross_revenue) - self.level;
        if gained > 0 {
            self.level += gained;
            self.points += gained;
        }
    }
}

// ---------- рабочий день ----------

pub const DAY_START_MINUTES: f64 = 480.0;
pub const DAY_END_MINUTES: f64 = 1320.0;
/// Сколько секунд видны итоги дня.
pub const DAY_SUMMARY_SECONDS: f64 = 5.0;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Phase {
    Closed,
    Open,
    Summary,
    Defeat,
}

const PHASES: [(Phase, &str); 4] =
    [(Phase::Closed, "closed"), (Phase::Open, "open"), (Phase::Summary, "summary"), (Phase::Defeat, "defeat")];

impl Phase {
    pub fn id(self) -> &'static str {
        PHASES[self as usize].1
    }
    pub fn parse(id: &str) -> Option<Phase> {
        PHASES.iter().find(|p| p.1 == id).map(|p| p.0)
    }
}

pub struct Day {
    pub day: i64,
    /// Игровые минуты от полуночи; 1 минута = 1 реальная секунда.
    pub minutes: f64,
    pub phase: Phase,
}

impl Day {
    pub fn new() -> Day {
        Day { day: 1, minutes: DAY_START_MINUTES, phase: Phase::Closed }
    }

    pub fn is_open(&self) -> bool {
        self.phase == Phase::Open
    }

    pub fn update(&mut self, dt: f64) {
        if self.is_open() {
            self.minutes = (self.minutes + dt).min(DAY_END_MINUTES);
        }
    }

    /// После 22:00 время стоит.
    pub fn is_after_hours(&self) -> bool {
        self.minutes >= DAY_END_MINUTES
    }

    pub fn start(&mut self) -> Result<(), &'static str> {
        match self.phase {
            Phase::Open => Err("Рабочий день уже идёт"),
            Phase::Closed => {
                self.phase = Phase::Open;
                Ok(())
            }
            _ => Err("Дождитесь начала следующего дня"),
        }
    }

    pub fn can_end(&self, customers_inside: usize) -> Result<(), &'static str> {
        if !self.is_open() {
            Err("Рабочий день не начат")
        } else if self.minutes < DAY_END_MINUTES {
            Err("Рабочий день идёт до 22:00")
        } else if customers_inside > 0 {
            Err("В магазине есть покупатели")
        } else {
            Ok(())
        }
    }

    pub fn next_day(&mut self) {
        self.day += 1;
        self.minutes = DAY_START_MINUTES;
        self.phase = Phase::Closed;
    }
}

// ---------- статистика ----------

#[derive(Clone)]
pub struct DayRecord {
    pub day: i64,
    pub revenue: i64,
    pub expenses: i64,
    pub profit: i64,
    pub units_sold: i64,
    pub customers: i64,
    pub reputation: f64,
}

#[derive(Default)]
pub struct Stats {
    pub history: Vec<DayRecord>,
    pub customers_served: i64,
    pub served_today: i64,
    pub thieves_caught: i64,
    pub staff_hired: i64,
    pub dirt_cleaned: i64,
    pub boxes_trashed: i64,
    pub discounts_applied: i64,
    pub repaired: i64,
    pub units_spoiled: i64,
    pub goals_done: i64,
    pub coffee_sold: i64,
    pub baked: i64,
    pub cafe_served: i64,
    pub quarrels_calmed: i64,
}

impl Stats {
    pub fn best_profit(&self) -> i64 {
        self.history.iter().map(|d| d.profit).fold(0, i64::max)
    }
    pub fn best_reputation(&self) -> f64 {
        self.history.iter().map(|d| d.reputation).fold(0.0, f64::max)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn levels() {
        assert_eq!(level_for_revenue(99_999), 0);
        assert_eq!(level_for_revenue(100_000), 1);
        assert_eq!(level_for_revenue(2_125_000), 10);
        assert_eq!(level_for_revenue(i64::MAX), 100);
    }

    #[test]
    fn tax_grows_by_steps() {
        let cases = [(0, 0), (3_000_00, 0), (3_000_99, 9), (6_000_00, 300_00), (12_000_00, 1_500_00), (20_000_00, 3_900_00)];
        for (revenue, tax) in cases {
            assert_eq!(tax_cents(revenue), tax);
        }
    }

    #[test]
    fn prices() {
        let mut market = Market::new();
        let bread = Product(0);
        market.price_mut(bread).sold_today = 100;
        market.new_day();
        assert_eq!(market.price(bread).purchase, 102);
        market.set_retail(bread, 204).unwrap();
        assert!(market.is_retail_allowed(bread));
        market.set_retail(bread, 205).unwrap();
        assert!(!market.is_retail_allowed(bread));
        assert!(market.set_retail_percent(&[bread], 1e300).is_err());
        assert_eq!(discounted_price(205, 50), 103);
    }

    #[test]
    fn discount_limits() {
        let mut d = Discounts::default();
        assert!(d.apply(Product(0), 7.0, 5).is_err());
        for i in 0..3 {
            d.apply(Product(i), 10.0, 10).unwrap();
        }
        assert_eq!(d.apply(Product(3), 10.0, 10), Err("Достигнут лимит скидок"));
        d.apply(Product(3), 10.0, 11).unwrap();
        d.cancel(Product(0)).unwrap();
        assert!(d.apply(Product(0), 5.0, 11).is_err());
    }
}
