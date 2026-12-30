//! Общее для игровых серверов. Правила игр сюда не попадают: здесь только сеть.

pub mod outbox;
#[cfg(feature = "rooms")]
pub mod rooms;
