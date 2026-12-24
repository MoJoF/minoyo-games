//! Ссоры в очереди: в длинной очереди двое соседей могут поспорить. Мирит игрок или охранник; не помирили —
//! один бросает покупки и уходит. Клиент: customers/quarrel.js.

use super::customers::{Say, State};
use super::progress::NoticeKind;
use super::world::Id;
use super::Game;

/// С какой длины очереди спорят, как часто проверяется и с каким шансом.
const QUARREL_QUEUE: usize = 5;
pub const QUARREL_CHECK_SECONDS: f64 = 10.0;
const QUARREL_CHANCE: f64 = 0.2;
const QUARREL_SECONDS: f64 = 30.0;
/// Помирить: столько держать E; охраннику — столько же, делённое на скорость.
pub const CALM_SECONDS: f64 = 1.5;

pub struct Quarrel {
    pub a: Id,
    pub b: Id,
    pub checkout: Id,
    /// Секунд до ухода.
    pub left: f64,
}

impl Game {
    fn is_in_queue(&self, id: &Id, checkout: &Id) -> bool {
        let waits = |state| matches!(state, State::Queued | State::AtRegister);
        self.customers.get(id).is_some_and(|c| c.checkout.as_ref() == Some(checkout) && waits(c.state))
    }

    pub(super) fn update_quarrel(&mut self, dt: f64) {
        if let Some(mut q) = self.customers.quarrel.take() {
            // Подошла очередь одного из них — спорить не о чем.
            if !self.is_in_queue(&q.a, &q.checkout) || !self.is_in_queue(&q.b, &q.checkout) {
                return;
            }
            q.left -= dt;
            if q.left > 0.0 {
                self.customers.quarrel = Some(q);
                return;
            }
            self.walk_out(&q.b);
            self.rep.change(-1.0);
            self.notifications.push("Ссора в очереди: покупатель ушёл", NoticeKind::Warning);
            return;
        }
        self.customers.quarrel_in -= dt;
        if self.customers.quarrel_in > 0.0 {
            return;
        }
        self.customers.quarrel_in = QUARREL_CHECK_SECONDS;
        for index in 0..self.customers.queues.len() {
            let length = self.customers.queues[index].1.len();
            if length < QUARREL_QUEUE || self.rng.unit() >= QUARREL_CHANCE {
                continue;
            }
            // Первого уже обслуживают; спорят двое соседей за ним.
            let first = 1 + self.rng.below(length - 2);
            let (checkout, queue) = &self.customers.queues[index];
            let (checkout, a, b) = (checkout.clone(), queue[first].clone(), queue[first + 1].clone());
            let is_regular = self.customers.get(&b).is_some_and(|c| c.regular.is_some());
            if !self.is_in_queue(&a, &checkout) || !self.is_in_queue(&b, &checkout) || is_regular {
                continue;
            }
            self.customers.quarrel = Some(Quarrel { a, b, checkout, left: QUARREL_SECONDS });
            self.notifications.push("В очереди ссорятся", NoticeKind::Warning);
            return;
        }
    }

    /// Помирить.
    pub(super) fn calm_quarrel(&mut self) {
        let Some(q) = self.customers.quarrel.take() else { return };
        for id in [&q.a, &q.b] {
            if let Some(c) = self.customers.get_mut(id) {
                c.say(Say::Peace);
            }
        }
        self.rep.change(1.0);
        self.stats.quarrels_calmed += 1;
    }

    /// Бросил покупки в очереди и уходит; товар возвращается на полки.
    fn walk_out(&mut self, id: &Id) {
        let Some(c) = self.customers.get_mut(id) else { return };
        let basket = std::mem::take(&mut c.basket);
        c.scanned = 0;
        let checkout = c.checkout.take();
        c.set(State::Leaving);
        if let Some(checkout) = checkout {
            self.customers.queue_mut(&checkout).retain(|q| q != id);
        }
        self.customers.plan.left_empty += 1;
        for unit in basket {
            self.return_to_shelves(unit);
        }
    }
}
