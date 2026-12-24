//! Поломки оборудования. Клиент: world/breakdowns.js.
//!
//! Утром у каждого холодильника, кофемашины и робота есть небольшой шанс сломаться сегодня. Сломанный холодильник
//! без ремонта начинает портить товар: по штуке с каждой полки. Чинит игрок с пустыми руками или техник.

use super::progress::NoticeKind;
use super::upgrades::Upgrade;
use super::world::Id;
use super::{Game, HALL};

/// Шанс поломки за день по ступеням улучшения «Надёжная техника».
const BREAK_CHANCES: [f64; 4] = [0.15, 0.1, 0.06, 0.03];
/// Поломки случаются с 09:00 до 20:00.
const BREAK_FROM_MINUTES: i64 = 9 * 60;
const BREAK_SPAN_MINUTES: usize = 11 * 60;
pub const REPAIR_SECONDS: f64 = 4.0;
const SPOIL_AFTER_SECONDS: f64 = 60.0;
const SPOIL_EVERY_SECONDS: f64 = 10.0;

/// Сколько раз товар уже портился за столько секунд поломки.
fn spoil_ticks(seconds: f64) -> i64 {
    if seconds < SPOIL_AFTER_SECONDS { 0 } else { ((seconds - SPOIL_AFTER_SECONDS) / SPOIL_EVERY_SECONDS).floor() as i64 + 1 }
}

impl Game {
    /// Утро: что сегодня сломается.
    pub(super) fn plan_breakdowns(&mut self) {
        let chance = BREAK_CHANCES[self.progression.step(Upgrade::Maintenance) as usize];
        for object in self.scenes[HALL].objects.iter_mut().filter(|o| o.equip.is_breakable()) {
            object.break_at = None;
            if object.broken.is_none() && self.rng.unit() < chance {
                object.break_at = Some(BREAK_FROM_MINUTES + self.rng.below(BREAK_SPAN_MINUTES) as i64);
            }
        }
    }

    pub(super) fn update_breakdowns(&mut self, dt: f64) {
        if !self.day.is_open() || self.day.is_after_hours() {
            return;
        }
        for object in &mut self.scenes[HALL].objects {
            if object.break_at.is_some_and(|at| self.day.minutes >= at as f64) {
                object.break_at = None;
                object.broken = Some(0.0);
                self.notifications.push(format!("Сломалось: {}", object.equip.name()), NoticeKind::Error);
                continue;
            }
            let Some(broken) = &mut object.broken else { continue };
            let before = spoil_ticks(*broken);
            *broken += dt;
            for tick in before..spoil_ticks(*broken) {
                let units = object.slots.iter_mut().filter_map(|slot| slot.take_unit()).count() as i64;
                self.stats.units_spoiled += units;
                if units > 0 && tick == 0 {
                    self.notifications.push(format!("Портится товар: {}", object.equip.name()), NoticeKind::Warning);
                }
            }
        }
    }

    /// Починить; false — чинить нечего.
    pub(super) fn repair(&mut self, id: &Id) -> bool {
        let repaired = self.scenes[HALL].object_mut(id).and_then(|o| o.broken.take()).is_some();
        self.stats.repaired += i64::from(repaired);
        repaired
    }

    /// Игрок сейчас чинит это оборудование.
    pub(super) fn is_repaired_by_player(&self, id: &Id) -> bool {
        use super::interaction::{About, Target};
        self.sessions.iter().any(|s| matches!(&s.interaction.hold, Some((Target { about: About::Repair(o), .. }, _)) if o == id))
    }
}

#[cfg(test)]
mod tests {
    use super::super::catalog::{Equip, Product};
    use super::super::items::Batch;
    use super::super::math::Rng;
    use super::super::world::{Object, Slot};
    use super::*;

    #[test]
    fn broken_fridge_spoils_goods() {
        let mut game = Game::new(Rng::seeded(1), "p1".into());
        let mut fridge = Object::new("f".into(), Equip::MeatFridge, 5, 8);
        let milk = Product::parse("milk");
        fridge.slots[0] = Slot { product: milk, assigned: milk, count: 3, batches: vec![Batch { count: 3, unit_cost: 100 }] };
        fridge.break_at = Some(540);
        game.scenes[HALL].objects.push(fridge);
        game.day.start().unwrap();
        game.day.minutes = 540.0;
        for _ in 0..62 {
            game.update_breakdowns(1.0);
        }
        assert_eq!((game.stats.units_spoiled, game.scenes[HALL].object("f").unwrap().slots[0].count), (1, 2));
        assert!(game.repair(&"f".into()));
        assert!(!game.repair(&"f".into()));
        assert_eq!(game.stats.repaired, 1);
    }
}
