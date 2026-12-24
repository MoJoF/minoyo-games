//! Звёзды магазина 1–5 и обучение первого дня. Клиент: economy/stars.js и tutorial.js (там описаны правила).

use super::economy::Category;
use super::customers::Visitor;
use super::events::traded_categories;
use super::items::{Item, ItemKind};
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
pub const TUTORIAL_DONE: i64 = 8;
const TUTORIAL_CUSTOMERS: i64 = 3;
/// Учебный вор берёт немного.
const TUTORIAL_STEAL: usize = 3;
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
            3 => stocked() && self.is_priced(),
            4 => self.day.is_open(),
            5 => self.stats.customers_served >= TUTORIAL_CUSTOMERS,
            6 => self.stats.thieves_caught > 0,
            7 => !self.scenes[HALL].items.iter().any(|i| matches!(i.kind, ItemKind::Goods { product, .. } if self.return_slot(product).is_some())),
            _ => return,
        };
        if !done {
            if self.tutorial == 6 {
                self.send_thief();
            }
            return;
        }
        self.tutorial += 1;
        if self.tutorial == TUTORIAL_DONE {
            self.apply_money(Category::Reward, TUTORIAL_REWARD_CENTS);
            let text = format!("Обучение пройдено! Подарок: ${}", TUTORIAL_REWARD_CENTS / 100);
            self.notifications.push(text, NoticeKind::Success);
            self.notifications.push("Воров ловит и охранник: его можно нанять на компьютере", NoticeKind::Info);
        }
    }

    /// Всё, что на полках, дороже закупки, и покупатели это возьмут.
    fn is_priced(&self) -> bool {
        let good = |product| self.market.price(product).retail > self.market.price(product).purchase && self.market.is_retail_allowed(product);
        self.scenes[HALL].shelves().flat_map(|o| &o.slots).filter(|s| s.count > 0).filter_map(|s| s.product).all(good)
    }

    /// Учебный вор приходит, пока его не поймают: в рабочее время и если есть что украсть.
    fn send_thief(&mut self) {
        let is_time = self.day.is_open() && !self.day.is_after_hours();
        if !is_time || self.scenes[HALL].products_on_shelves() == 0 || self.customers.list.iter().any(|c| c.is_thief) {
            return;
        }
        self.spawn_customer(Visitor::Thief);
        if let Some(thief) = self.customers.list.last_mut() {
            thief.quota = TUTORIAL_STEAL;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::catalog::Product;
    use super::super::math::Rng;
    use super::super::world::Dirt;
    use super::super::world::{tile, SceneId};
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
        assert_eq!(game.tutorial, 5);
        game.stats.customers_served = 3;
        game.update_tutorial();
        // Красть нечего — вор не приходит.
        game.update_tutorial();
        assert_eq!((game.tutorial, game.customers.list.len()), (6, 0));
        let bread = Product::parse("bread").unwrap();
        let slot = game.scenes[HALL].objects.iter_mut().find_map(|o| o.slots.first_mut()).unwrap();
        (slot.product, slot.count) = (Some(bread), 5);
        game.update_tutorial();
        game.update_tutorial();
        assert_eq!(game.customers.list.iter().map(|c| (c.is_thief, c.quota)).collect::<Vec<_>>(), [(true, TUTORIAL_STEAL)]);
        game.stats.thieves_caught = 1;
        game.update_tutorial();
        game.update_tutorial();
        assert_eq!((game.tutorial, game.ledger.balance), (TUTORIAL_DONE, 1500_00 + 100_00));
    }

    #[test]
    fn dropped_goods_go_back_to_shelves() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        let bread = Product::parse("bread").unwrap();
        let capacity = game.slot_capacity();
        let slots = |game: &mut Game| game.scenes[HALL].objects.iter_mut().flat_map(|o| &mut o.slots).for_each(|s| (s.product, s.assigned, s.count) = (Some(bread), Some(bread), capacity));
        slots(&mut game);
        let goods = Item::new(&mut game.ids, ItemKind::Goods { product: bread, unit_cost: 77 });
        let id = goods.id.clone();
        game.scenes[HALL].drop_item(goods, 100.0, 100.0);
        // Полки заняты: товар лежит дальше.
        assert!(!game.return_goods(SceneId::Hall, &id));
        assert!(game.scenes[HALL].items.iter().any(|i| i.id == id));
        let money = game.ledger.balance;
        game.scenes[HALL].objects.iter_mut().flat_map(|o| &mut o.slots).next().unwrap().count = 4;
        assert!(game.return_goods(SceneId::Hall, &id));
        let slot = &game.scenes[HALL].objects.iter().flat_map(|o| &o.slots).next().unwrap();
        assert_eq!((slot.count, slot.batches.last().unwrap().unit_cost, game.ledger.balance), (5, 77, money));
        assert!(!game.scenes[HALL].items.iter().any(|i| i.id == id));
    }

    #[test]
    fn prices_must_beat_purchase() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        let bread = Product::parse("bread").unwrap();
        let slot = game.scenes[HALL].objects.iter_mut().find_map(|o| o.slots.first_mut()).unwrap();
        (slot.product, slot.count) = (Some(bread), 5);
        for (percent, step) in [(100.0, 3), (250.0, 3), (150.0, 4)] {
            game.market.set_retail_percent(&[bread], percent).unwrap();
            for _ in 0..9 {
                game.update_tutorial();
            }
            assert_eq!(game.tutorial, step);
        }
    }

    #[test]
    fn skipped_tutorial_gives_nothing() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        assert!(game.skip_tutorial().is_ok() && game.skip_tutorial().is_err());
        game.update_tutorial();
        assert_eq!((game.tutorial, game.ledger.balance), (TUTORIAL_DONE, 1500_00));
    }
}
