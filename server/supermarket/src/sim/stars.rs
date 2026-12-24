//! Звёзды магазина 1–5 и обучение первого дня. Клиент: economy/stars.js и tutorial.js (там описаны правила).

use super::economy::Category;
use super::events::traded_categories;
use super::items::Item;
use super::progress::{NoticeKind, DIRT_SPOTS};
use super::{Game, Outcome, HALL};

pub const MAX_STARS: i64 = 5;
/// Пятая звезда: на столько больше покупателей.
const FIVE_STAR_FLOW: f64 = 0.15;

/// Что нужно для следующей звезды.
struct Goal {
    categories: usize,
    reputation: f64,
    clean_days: i64,
    expansions: i64,
}

/// Для второй, третьей, четвёртой и пятой звезды.
const GOALS: [Goal; MAX_STARS as usize - 1] = [
    Goal { categories: 3, reputation: 50.0, clean_days: 2, expansions: 0 },
    Goal { categories: 5, reputation: 60.0, clean_days: 7, expansions: 1 },
    Goal { categories: 7, reputation: 70.0, clean_days: 15, expansions: 2 },
    Goal { categories: 9, reputation: 80.0, clean_days: 25, expansions: 4 },
];

pub struct Stars {
    pub count: i64,
    /// Дней, закрытых с чистым залом.
    pub clean_days: i64,
}

impl Default for Stars {
    fn default() -> Stars {
        Stars { count: 1, clean_days: 0 }
    }
}

impl Stars {
    /// Прибавка к дневному потоку.
    pub fn flow(&self) -> f64 {
        if self.count == MAX_STARS { FIVE_STAR_FLOW } else { 0.0 }
    }
}

/// Шаги обучения: заказать товар, взять коробку, выложить, открыть магазин, обслужить покупателей.
pub const TUTORIAL_DONE: i64 = 5;
const TUTORIAL_CUSTOMERS: i64 = 3;
const TUTORIAL_REWARD_CENTS: i64 = 100_00;

impl Game {
    /// Конец дня; true — получена звезда.
    pub(super) fn end_day_stars(&mut self) -> bool {
        let hall = &self.scenes[HALL];
        self.stars.clean_days += i64::from(hall.dirt.len() < DIRT_SPOTS);
        let Some(goal) = GOALS.get(self.stars.count as usize - 1) else { return false };
        let reached = traded_categories(hall).len() >= goal.categories
            && self.rep.value >= goal.reputation
            && self.stars.clean_days >= goal.clean_days
            && self.expansions_by[HALL] >= goal.expansions;
        if reached {
            self.stars.count += 1;
            self.notifications.push(format!("Новая звезда! Теперь у магазина: {}", self.stars.count), NoticeKind::Success);
        }
        reached
    }

    /// Игрок пропускает обучение: подсказок больше нет, но и подарка тоже.
    pub(super) fn skip_tutorial(&mut self) -> Outcome {
        if self.tutorial >= TUTORIAL_DONE {
            return Err("Обучение уже закончено");
        }
        self.tutorial = TUTORIAL_DONE;
        self.notifications.push("Обучение пропущено", NoticeKind::Info);
        Ok(())
    }

    /// Шаг обучения засчитывается, как только сделан; в конце — награда.
    pub(super) fn update_tutorial(&mut self) {
        let stocked = || self.day.is_open() || self.scenes[HALL].products_on_shelves() > 0;
        let carries = |item: Option<&Item>| item.and_then(Item::box_count).is_some_and(|n| n > 0);
        let done = match self.tutorial {
            0 => stocked() || self.boxes_in_world() > 0,
            1 => stocked() || self.sessions.iter().any(|s| carries(s.carrying.as_ref())),
            2 => stocked(),
            3 => self.day.is_open(),
            4 => self.stats.customers_served >= TUTORIAL_CUSTOMERS,
            _ => false,
        };
        if !done {
            return;
        }
        self.tutorial += 1;
        if self.tutorial == TUTORIAL_DONE {
            self.apply_money(Category::Reward, TUTORIAL_REWARD_CENTS);
            let text = format!("Первые покупатели обслужены! Подарок: ${}", TUTORIAL_REWARD_CENTS / 100);
            self.notifications.push(text, NoticeKind::Success);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::catalog::Product;
    use super::super::math::Rng;
    use super::super::world::Dirt;
    use super::super::world::tile;
    use super::*;

    #[test]
    fn stars_need_all_goals() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        assert!(!game.end_day_stars());
        let slots = &mut game.scenes[HALL].objects[0].slots;
        slots[0].assigned = Product::parse("bread");
        slots[1].assigned = Product::parse("soap");
        slots[2].assigned = Product::parse("milk");
        game.rep.value = 49.0;
        assert!(!game.end_day_stars());
        game.rep.value = 50.0;
        assert!(game.end_day_stars());
        assert_eq!((game.stars.count, game.stars.clean_days), (2, 3));
        game.scenes[HALL].dirt = (0..3).map(|i| Dirt { id: format!("d{i}").into(), at: tile(5 + i, 8) }).collect();
        assert!(!game.end_day_stars());
        assert_eq!(game.stars.clean_days, 3);
    }

    #[test]
    fn tutorial_steps() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        game.update_tutorial();
        assert_eq!(game.tutorial, 0);
        game.day.start().unwrap();
        for _ in 0..9 {
            game.update_tutorial();
        }
        assert_eq!(game.tutorial, 4);
        game.stats.customers_served = 3;
        game.update_tutorial();
        assert_eq!((game.tutorial, game.ledger.balance), (5, 1500_00 + 100_00));
    }

    #[test]
    fn skipped_tutorial_gives_nothing() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        assert!(game.skip_tutorial().is_ok() && game.skip_tutorial().is_err());
        game.update_tutorial();
        assert_eq!((game.tutorial, game.ledger.balance), (TUTORIAL_DONE, 1500_00));
    }
}
