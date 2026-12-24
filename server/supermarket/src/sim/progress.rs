//! Репутация, достижения и уведомления.
//! Клиент: reputation/reputation.js, achievements/achievements.js, notifications.js.

use std::borrow::Cow;

use super::catalog::Product;
use super::staff::ROLES;
use super::{Game, HALL};

// ---------- уведомления ----------

const NOTIFICATION_SECONDS: f64 = 3.0;
const MAX_VISIBLE_NOTIFICATIONS: usize = 3;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NoticeKind {
    Info,
    Success,
    Warning,
    Error,
}

impl NoticeKind {
    pub fn id(self) -> &'static str {
        ["info", "success", "warning", "error"][self as usize]
    }
    /// Обходит очередь и видно при открытом компьютере.
    fn is_critical(self) -> bool {
        matches!(self, NoticeKind::Warning | NoticeKind::Error)
    }
}

pub struct Notice {
    pub text: Cow<'static, str>,
    pub kind: NoticeKind,
    pub remaining: f64,
}

#[derive(Default)]
pub struct Notifications {
    pub visible: Vec<Notice>,
    pub queue: Vec<Notice>,
}

impl Notifications {
    /// Одинаковое уведомление, которое уже видно или ждёт, не повторяется.
    pub fn push(&mut self, text: impl Into<Cow<'static, str>>, kind: NoticeKind) {
        let text = text.into();
        if let Some(shown) = self.visible.iter_mut().find(|n| n.text == text) {
            shown.remaining = NOTIFICATION_SECONDS;
        } else if !self.queue.iter().any(|n| n.text == text) {
            let normal = self.queue.iter().position(|n| !n.kind.is_critical()).filter(|_| kind.is_critical());
            let at = normal.unwrap_or(self.queue.len());
            self.queue.insert(at, Notice { text, kind, remaining: NOTIFICATION_SECONDS });
        }
    }

    pub fn update(&mut self, dt: f64, computer_open: bool) {
        for n in &mut self.visible {
            n.remaining -= dt;
        }
        self.visible.retain(|n| n.remaining > 0.0);
        while self.visible.len() < MAX_VISIBLE_NOTIFICATIONS {
            let Some(next) = self.queue.iter().position(|n| !computer_open || n.kind.is_critical()) else { return };
            self.visible.push(self.queue.remove(next));
        }
    }
}

// ---------- репутация ----------

pub const REPUTATION_MAX: f64 = 100.0;
/// Штраф в конце дня за каждый отсутствующий товар.
const MISSING_PENALTY: f64 = 1.0;
/// Больше этого за день отсутствующие товары не отнимут.
const MISSING_PENALTY_MAX: f64 = 5.0;
/// Один такой товар на каждые столько видов в зале прощается.
const MISSING_FREE_STEP: usize = 10;
/// Столько пятен в зале — проблема.
pub const DIRT_SPOTS: usize = 3;
/// Поломка без ремонта дольше — проблема, с.
const BROKEN_SECONDS: f64 = 60.0;
/// Сколько секунд у шкалы видно изменение.
const CHANGE_SECONDS: f64 = 2.0;

/// Причины ежечасного штрафа, по убыванию важности.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reason {
    Queue,
    Dirt,
    Broken,
    Price,
}

impl Reason {
    /// Очередь — проблема, если кто-то ждёт у кассы дольше (игровые минуты).
    pub const QUEUE_WAIT_MINUTES: f64 = 60.0;

    fn penalty(self) -> f64 {
        if self == Reason::Queue { 4.0 } else { 3.0 }
    }
    fn text(self) -> &'static str {
        ["очередь", "грязь", "сломано оборудование", "высокие цены"][self as usize]
    }
}

pub struct Reputation {
    pub value: f64,
    /// За этот час кто-то не купил товар из-за цены.
    pub price_event: bool,
    /// Час последней проверки; None — день не идёт.
    pub checked_hour: Option<i64>,
    pub penalized_today: bool,
    pub day_start_value: f64,
    /// Товары, которых покупатели не нашли за день.
    pub missing: Vec<Product>,
    /// Изменения для надписи у шкалы: сколько и сколько ещё видно.
    pub changes: Vec<(f64, f64)>,
}

/// Итоги дня для репутации: сколько товаров отсутствовало и что это стоило.
pub struct ReputationDayEnd {
    pub missing: usize,
    pub missing_amount: f64,
}

impl Reputation {
    pub fn new() -> Reputation {
        Reputation {
            value: REPUTATION_MAX,
            price_event: false,
            checked_hour: None,
            penalized_today: false,
            day_start_value: REPUTATION_MAX,
            missing: Vec::new(),
            changes: Vec::new(),
        }
    }

    pub fn note_price(&mut self) {
        self.price_event = true;
    }

    pub fn note_missing(&mut self, product: Product) {
        if !self.missing.contains(&product) {
            self.missing.push(product);
        }
    }

    pub fn start_day(&mut self, minutes: f64) {
        self.checked_hour = Some((minutes / 60.0).floor() as i64);
        self.day_start_value = self.value;
        self.price_event = false;
        self.missing.clear();
        self.penalized_today = false;
    }

    /// Конец дня: штраф за отсутствующие товары, а без штрафов за день — восстановление.
    /// `recovery_bonus` — прибавка от улучшения «Вежливый персонал», `traded` — видов товара в зале.
    pub fn end_day(&mut self, recovery_bonus: f64, traded: usize) -> ReputationDayEnd {
        self.checked_hour = None;
        self.price_event = false;
        let missing = std::mem::take(&mut self.missing).len();
        let mut missing_amount = 0.0;
        let counted = missing.saturating_sub(traded / MISSING_FREE_STEP);
        if counted > 0 {
            self.penalized_today = true;
            missing_amount = self.change(-(MISSING_PENALTY * counted as f64).min(MISSING_PENALTY_MAX));
        }
        if !self.penalized_today {
            self.change(if self.value < 50.0 { 4.0 } else { 2.0 } + recovery_bonus);
        }
        ReputationDayEnd { missing, missing_amount }
    }

    /// Возвращает изменение с учётом границ 0–100.
    pub(super) fn change(&mut self, delta: f64) -> f64 {
        let before = self.value;
        self.value = (self.value + delta).clamp(0.0, REPUTATION_MAX);
        let actual = self.value - before;
        if actual != 0.0 {
            self.changes.push((actual, CHANGE_SECONDS));
        }
        actual
    }
}

impl Game {
    /// Каждый шаг; наступил новый игровой час — штраф за самую сильную причину.
    pub(super) fn update_reputation(&mut self, dt: f64) {
        for change in &mut self.rep.changes {
            change.1 -= dt;
        }
        self.rep.changes.retain(|c| c.1 > 0.0);
        // Товар выставили или убрали его место с полок — он больше не отсутствует.
        let hall = &self.scenes[HALL];
        self.rep.missing.retain(|p| !hall.has_product(*p) && hall.has_place_for(*p));
        let hour = (self.day.minutes / 60.0).floor() as i64;
        if !self.day.is_open() || self.rep.checked_hour.is_none_or(|checked| hour <= checked) {
            return;
        }
        self.rep.checked_hour = Some(hour);
        let price_event = std::mem::take(&mut self.rep.price_event);
        let reason = if self.has_long_queue() {
            Reason::Queue
        } else if hall.dirt.len() >= DIRT_SPOTS {
            Reason::Dirt
        } else if hall.objects.iter().any(|o| o.broken.is_some_and(|s| s >= BROKEN_SECONDS)) {
            Reason::Broken
        } else if price_event {
            Reason::Price
        } else {
            return;
        };
        self.rep.penalized_today = true;
        let amount = self.rep.change(-reason.penalty());
        if amount != 0.0 {
            self.notifications.push(format!("Репутация {amount}: {}", reason.text()), NoticeKind::Warning);
        }
    }
}

// ---------- достижения ----------

struct Achievement {
    id: &'static str,
    name: &'static str,
    steps: &'static [i64],
    value: fn(&Game) -> i64,
}

const fn usd(dollars: i64) -> i64 {
    dollars * 100
}

const ACHIEVEMENTS: [Achievement; 26] = [
    Achievement { id: "first-day", name: "Первый день", steps: &[1], value: |g| g.stats.history.len() as i64 },
    Achievement { id: "days", name: "Стаж", steps: &[7, 30, 100], value: |g| g.stats.history.len() as i64 },
    Achievement {
        id: "revenue",
        name: "Касса звенит",
        steps: &[usd(1_000), usd(10_000), usd(100_000), usd(1_000_000)],
        value: |g| g.ledger.gross_revenue,
    },
    Achievement { id: "units", name: "Ходовой товар", steps: &[100, 1_000, 10_000], value: |g| g.ledger.units_sold_total },
    Achievement { id: "customers", name: "Довольные покупатели", steps: &[50, 500, 5_000], value: |g| g.stats.customers_served },
    Achievement { id: "day-profit", name: "Удачный день", steps: &[usd(500), usd(2_000), usd(5_000)], value: |g| g.stats.best_profit() },
    Achievement { id: "level", name: "Рост", steps: &[5, 10, 25, 50], value: |g| g.progression.level },
    Achievement { id: "max-level", name: "Вершина", steps: &[100], value: |g| g.progression.level },
    Achievement { id: "reputation", name: "Репутация", steps: &[60, 80, 100], value: |g| g.stats.best_reputation().floor() as i64 },
    Achievement { id: "thieves", name: "Стоп, вор!", steps: &[1, 10, 50], value: |g| g.stats.thieves_caught },
    Achievement { id: "hired", name: "Команда", steps: &[1, 5], value: |g| g.stats.staff_hired },
    Achievement {
        id: "full-staff",
        name: "Полный штат",
        steps: &[6],
        value: |g| ROLES.iter().filter(|r| g.staff.members.iter().any(|m| m.role == r.role)).count() as i64,
    },
    Achievement { id: "expansions", name: "Простор", steps: &[1, 3], value: |g| g.expansions() },
    Achievement { id: "clean", name: "Чистота", steps: &[10, 100], value: |g| g.stats.dirt_cleaned },
    Achievement { id: "boxes", name: "Ни одной лишней коробки", steps: &[10, 100, 500], value: |g| g.stats.boxes_trashed },
    Achievement { id: "discounts", name: "Распродажа", steps: &[1, 20], value: |g| g.stats.discounts_applied },
    Achievement { id: "assortment", name: "Есть всё", steps: &[3, 5, 9], value: |g| g.scenes[HALL].categories_on_shelves() },
    Achievement { id: "repairs", name: "Мастер на все руки", steps: &[1, 25], value: |g| g.stats.repaired },
    Achievement { id: "goals", name: "План выполнен", steps: &[1, 10, 50], value: |g| g.stats.goals_done },
    Achievement { id: "upgrades", name: "Развитие", steps: &[1, 10, 30], value: |g| g.progression.upgrades.iter().sum() },
    Achievement { id: "coffee", name: "Бариста", steps: &[100], value: |g| g.stats.coffee_sold },
    Achievement { id: "stars", name: "Звёздный магазин", steps: &[2, 3, 5], value: |g| g.stars.count },
    Achievement { id: "baked", name: "Свежий хлеб", steps: &[100, 1_000], value: |g| g.stats.baked },
    Achievement { id: "cafe", name: "Уютное место", steps: &[25, 250], value: |g| g.stats.cafe_served },
    Achievement { id: "friends", name: "Свои люди", steps: &[1, 4, 8], value: |g| g.regulars.friends() },
    Achievement { id: "peace", name: "Миротворец", steps: &[1, 20], value: |g| g.stats.quarrels_calmed },
];
const CARD_COUNT: usize = 64;

/// Карточка достижения: по одной на каждую ступень.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Card {
    achievement: usize,
    step: usize,
}

impl Card {
    fn all() -> impl Iterator<Item = Card> {
        ACHIEVEMENTS.iter().enumerate().flat_map(|(achievement, a)| (0..a.steps.len()).map(move |step| Card { achievement, step }))
    }

    pub fn id(self) -> String {
        format!("{}:{}", ACHIEVEMENTS[self.achievement].id, self.step + 1)
    }

    pub fn parse(id: &str) -> Option<Card> {
        Card::all().find(|c| c.id() == id)
    }

    fn name(self) -> String {
        let a = &ACHIEVEMENTS[self.achievement];
        if a.steps.len() > 1 { format!("{} {}", a.name, ["I", "II", "III", "IV"][self.step]) } else { a.name.to_owned() }
    }
}

impl Game {
    /// Начисляет выполненные карточки и возвращает новые. После поражения не начисляются.
    pub(super) fn earn_achievements(&mut self) -> Vec<Card> {
        if self.defeat.is_some() || self.achievements.len() == CARD_COUNT {
            return Vec::new();
        }
        let gained: Vec<Card> = Card::all()
            .filter(|c| !self.achievements.contains(c))
            .filter(|c| (ACHIEVEMENTS[c.achievement].value)(self) >= ACHIEVEMENTS[c.achievement].steps[c.step])
            .collect();
        self.achievements.extend(&gained);
        gained
    }

    pub(super) fn announce_achievements(&mut self) {
        let gained = self.earn_achievements();
        for card in &gained {
            self.notifications.push(format!("Достижение: {}", card.name()), NoticeKind::Success);
        }
        if !gained.is_empty() && self.achievements.len() == CARD_COUNT {
            self.notifications.push("Все достижения получены!", NoticeKind::Success);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cards() {
        assert_eq!(Card::all().count(), CARD_COUNT);
        let card = Card::parse("revenue:4").unwrap();
        assert_eq!((card.id(), card.name()), ("revenue:4".into(), "Касса звенит IV".into()));
        assert_eq!(Card::parse("max-level:1").unwrap().name(), "Вершина");
        assert!(Card::parse("нет:1").is_none());
    }

    #[test]
    fn notification_queue() {
        let mut n = Notifications::default();
        for i in 0..4 {
            n.push(format!("{i}"), NoticeKind::Info);
        }
        n.push("важно", NoticeKind::Error);
        n.push("важно", NoticeKind::Error);
        n.update(0.05, false);
        let texts: Vec<&str> = n.visible.iter().map(|v| &*v.text).collect();
        assert_eq!(texts, ["важно", "0", "1"]);
        assert_eq!(n.queue.len(), 2);
    }
}
