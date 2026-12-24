//! Улучшения за очки развития. Клиент: economy/upgrades.js (там же названия и описания).

use super::economy::Progression;
use super::staff::Role;
use super::Game;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Upgrade {
    ShelfCapacity,
    Supplier,
    SlotsCashier,
    SlotsSeller,
    SlotsLoader,
    SlotsCleaner,
    SlotsGuard,
    Training,
    Rent,
    Scanner,
    Maintenance,
    Shoes,
    Advertising,
    Patience,
    Courtesy,
}

pub const UPGRADE_COUNT: usize = 15;

struct Info {
    upgrade: Upgrade,
    id: &'static str,
    /// Цена каждой ступени, очков.
    costs: &'static [i64],
    /// Должность, у которой становится на одно место больше.
    role: Option<Role>,
}

const fn u(upgrade: Upgrade, id: &'static str, costs: &'static [i64], role: Option<Role>) -> Info {
    Info { upgrade, id, costs, role }
}

const UPGRADES: [Info; UPGRADE_COUNT] = [
    u(Upgrade::ShelfCapacity, "shelf-capacity", &[2, 3, 4], None),
    u(Upgrade::Supplier, "supplier", &[1, 2, 2, 3, 3], None),
    u(Upgrade::SlotsCashier, "slots-cashier", &[1, 2, 3], Some(Role::Cashier)),
    u(Upgrade::SlotsSeller, "slots-seller", &[1, 2], Some(Role::Seller)),
    u(Upgrade::SlotsLoader, "slots-loader", &[1], Some(Role::Loader)),
    u(Upgrade::SlotsCleaner, "slots-cleaner", &[1], Some(Role::Cleaner)),
    u(Upgrade::SlotsGuard, "slots-guard", &[2], Some(Role::Guard)),
    u(Upgrade::Training, "training", &[1, 2, 3], None),
    u(Upgrade::Rent, "rent", &[1, 2, 2], None),
    u(Upgrade::Scanner, "scanner", &[3], None),
    u(Upgrade::Maintenance, "maintenance", &[1, 1, 2], None),
    u(Upgrade::Shoes, "shoes", &[2, 3], None),
    u(Upgrade::Advertising, "advertising", &[1, 1, 2, 2, 3], None),
    u(Upgrade::Patience, "patience", &[1, 2], None),
    u(Upgrade::Courtesy, "courtesy", &[1, 2], None),
];

// Эффект одной ступени.
pub const SUPPLIER_PERCENT: i64 = 2;
pub const RENT_PERCENT: i64 = 10;
pub const TRAINING_SPEED: f64 = 0.1;
pub const SHOES_SPEED: f64 = 0.1;
pub const ADVERTISING_BONUS: f64 = 0.05;
pub const PATIENCE_MINUTES: f64 = 20.0;
/// Скидка поставщика на категорию дня (events.rs), %.
pub const SALE_PERCENT: i64 = 20;

impl Upgrade {
    pub fn all() -> impl Iterator<Item = Upgrade> {
        UPGRADES.iter().map(|u| u.upgrade)
    }
    pub fn parse(id: &str) -> Option<Upgrade> {
        UPGRADES.iter().find(|u| u.id == id).map(|u| u.upgrade)
    }
    pub fn id(self) -> &'static str {
        UPGRADES[self as usize].id
    }
    pub fn max_step(self) -> i64 {
        UPGRADES[self as usize].costs.len() as i64
    }
}

impl Progression {
    /// Сколько ступеней улучшения куплено.
    pub fn step(&self, upgrade: Upgrade) -> i64 {
        self.upgrades[upgrade as usize]
    }
}

impl Game {
    /// Купить следующую ступень. Возвращает её номер.
    pub fn buy_upgrade(&mut self, upgrade: Upgrade) -> Result<i64, &'static str> {
        let info = &UPGRADES[upgrade as usize];
        let progression = &mut self.progression;
        let step = progression.step(upgrade);
        let cost = *info.costs.get(step as usize).ok_or("Уже куплено полностью")?;
        if progression.points < cost {
            return Err("Не хватает очков развития");
        }
        progression.points -= cost;
        progression.upgrades[upgrade as usize] += 1;
        if let Some(role) = info.role {
            self.staff.slots[role as usize] += 1;
        }
        Ok(step + 1)
    }
}

#[cfg(test)]
mod tests {
    use super::super::math::Rng;
    use super::*;

    #[test]
    fn order_matches_enum() {
        for u in Upgrade::all() {
            assert_eq!(Upgrade::parse(u.id()), Some(u));
        }
    }

    #[test]
    fn buying() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        assert_eq!(game.buy_upgrade(Upgrade::SlotsCashier), Err("Не хватает очков развития"));
        game.progression.points = 7;
        for step in 1..=3 {
            assert_eq!(game.buy_upgrade(Upgrade::SlotsCashier), Ok(step));
        }
        assert_eq!(game.buy_upgrade(Upgrade::SlotsCashier), Err("Уже куплено полностью"));
        assert_eq!((game.progression.points, game.staff.slots[Role::Cashier as usize]), (1, 4));
    }
}
