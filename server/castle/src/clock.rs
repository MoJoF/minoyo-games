//! Один шаг всегда равен 100 мс игрового времени, независимо от задержки сети.
use std::time::Duration;

pub const STEP: Duration = Duration::from_millis(100);

#[derive(Default, Clone, Copy, Debug)]
pub struct Clock {
    tick: u64,
}

impl Clock {
    /// Продвигает симуляцию ровно на один шаг.
    pub fn advance(&mut self) {
        self.tick += 1;
    }

    /// Число завершённых шагов с начала матча.
    pub fn tick(self) -> u64 {
        self.tick
    }

    /// Игровые миллисекунды, без накопления ошибки округления.
    pub fn elapsed_ms(self) -> u64 {
        self.tick * STEP.as_millis() as u64
    }
}

#[test]
fn thirty_minutes_are_exact() {
    let mut clock = Clock::default();
    assert_eq!(clock.tick(), 0);
    for _ in 0..18_000 {
        clock.advance();
    }
    assert_eq!(clock.elapsed_ms(), 1_800_000);
}
