//! Сервер онлайн-режима Арканоида: комнаты, протокол и защита — в `server/shared/src/rooms.rs`.

use shared::rooms::{self, Game};

#[tokio::main]
async fn main() {
    rooms::serve(Game { name: "arkanoid-server", port: 8082, max_players: 4, hold_seat: None }).await;
}
