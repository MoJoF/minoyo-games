//! Постоянные покупатели: люди с именами и привычками. Клиент: customers/regulars.js (там описаны правила).

use super::catalog::Product;
use super::customers::SKINS;
use super::economy::Category;
use super::progress::NoticeKind;
use super::Game;

pub const MAX_HEARTS: i64 = 5;
/// Шанс, что знакомый зайдёт сегодня, и на сколько минут он может опоздать.
const VISIT_CHANCE: f64 = 0.65;
const VISIT_SPREAD_MINUTES: usize = 60;
/// Подарок на пяти сердечках.
const GIFT_CENTS: i64 = 100_00;
const GIFT_REPUTATION: f64 = 2.0;
/// Каждый друг магазина приводит ещё покупателей.
const FRIEND_FLOW: f64 = 0.02;

pub struct Person {
    pub id: &'static str,
    name: &'static str,
    pub skin: usize,
    /// С какого дня заходит и во сколько.
    day: i64,
    hour: i64,
    likes: [&'static str; 3],
}

const FEMALE: usize = SKINS / 2;

const fn person(id: &'static str, name: &'static str, skin: usize, day: i64, hour: i64, likes: [&'static str; 3]) -> Person {
    Person { id, name, skin, day, hour, likes }
}

pub const REGULARS: [Person; 8] = [
    person("zina", "Баба Зина", FEMALE + 17, 2, 8, ["bread", "eggs", "buckwheat"]),
    person("pasha", "Студент Паша", 16, 3, 20, ["pasta", "ketchup", "chips"]),
    person("olga", "Мама Оля", FEMALE + 5, 5, 17, ["corn-flakes", "apple-juice", "butter"]),
    person("kolya", "Дядя Коля", 18, 7, 9, ["bread", "mustard", "sausages"]),
    person("nina", "Учительница Нина", FEMALE + 16, 9, 16, ["sugar", "cookies", "milk"]),
    person("max", "Спортсмен Макс", 9, 11, 11, ["bananas", "water", "chicken"]),
    person("artur", "Повар Артур", 15, 13, 10, ["tomatoes", "cheese", "steak"]),
    person("liza", "Художница Лиза", FEMALE + 19, 15, 14, ["ice-cream", "oranges", "chocolate"]),
];

/// Отношения с постоянным покупателем; порядок — как в REGULARS.
#[derive(Clone, Default)]
pub struct Regular {
    pub visits: i64,
    pub hearts: i64,
    /// Что просит привезти.
    pub wish: Option<Product>,
    pub gifted: bool,
    /// Игровая минута сегодняшнего прихода.
    pub comes_at: Option<i64>,
}

#[derive(Default)]
pub struct Regulars {
    pub list: [Regular; REGULARS.len()],
}

impl Regulars {
    pub fn friends(&self) -> i64 {
        self.list.iter().filter(|r| r.gifted).count() as i64
    }

    pub fn flow(&self) -> f64 {
        FRIEND_FLOW * self.friends() as f64
    }

    /// Кому пора прийти (каждый — один раз за день).
    pub fn arriving(&mut self, minutes: f64) -> Vec<usize> {
        let come = |r: &mut Regular| r.comes_at.take_if(|at| *at as f64 <= minutes).is_some();
        self.list.iter_mut().enumerate().filter_map(|(i, r)| come(r).then_some(i)).collect()
    }

    /// За чем придёт: любимое и то, о чём просил.
    pub fn list_for(&self, index: usize) -> Vec<Product> {
        let mut list: Vec<Product> = REGULARS[index].likes.iter().filter_map(|id| Product::parse(id)).collect();
        list.extend(self.list[index].wish.filter(|w| !list.contains(w)));
        list
    }
}

impl Game {
    /// Магазин открылся: кто сегодня зайдёт.
    pub(super) fn start_day_regulars(&mut self) {
        for (person, regular) in REGULARS.iter().zip(&mut self.regulars.list) {
            regular.comes_at = None;
            if self.day.day >= person.day && self.rng.unit() < VISIT_CHANCE {
                regular.comes_at = Some(person.hour * 60 + self.rng.below(VISIT_SPREAD_MINUTES) as i64);
            }
        }
    }

    /// Уходит: bought — что купил из list.
    pub(super) fn regular_visited(&mut self, index: usize, list: &[Product], bought: &[Product]) {
        let regular = &mut self.regulars.list[index];
        let name = REGULARS[index].name;
        let missing = list.iter().copied().find(|p| !bought.contains(p));
        regular.visits += 1;
        let mut hearts = i64::from(missing.is_none());
        match regular.wish {
            Some(wish) if bought.contains(&wish) => {
                hearts += 1;
                regular.wish = None;
                self.notifications.push(format!("{name}: «Привезли! Спасибо!»"), NoticeKind::Success);
            }
            Some(_) => hearts -= 1,
            None => {}
        }
        if let (None, Some(product)) = (regular.wish, missing) {
            regular.wish = Some(product);
            self.notifications.push(format!("{name} просит: {}", product.name()), NoticeKind::Info);
        }
        regular.hearts = (regular.hearts + hearts).clamp(0, MAX_HEARTS);
        if regular.hearts < MAX_HEARTS || regular.gifted {
            return;
        }
        regular.gifted = true;
        self.apply_money(Category::Reward, GIFT_CENTS);
        self.rep.change(GIFT_REPUTATION);
        self.notifications.push(format!("{name} теперь ваш друг. Подарок: ${}", GIFT_CENTS / 100), NoticeKind::Success);
    }
}

#[cfg(test)]
mod tests {
    use super::super::math::Rng;
    use super::*;

    #[test]
    fn wishes_and_friendship() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        let list = game.regulars.list_for(0);
        assert_eq!(list.len(), 3);
        game.regular_visited(0, &list, &list[..2]);
        assert_eq!((game.regulars.list[0].hearts, game.regulars.list[0].wish), (0, Some(list[2])));
        game.regular_visited(0, &list, &list);
        assert_eq!((game.regulars.list[0].hearts, game.regulars.list[0].wish), (2, None));
        for _ in 0..3 {
            game.regular_visited(0, &list, &list);
        }
        assert_eq!((game.regulars.list[0].hearts, game.regulars.friends()), (5, 1));
        assert_eq!(game.ledger.balance, 1500_00 + 100_00);
    }
}
