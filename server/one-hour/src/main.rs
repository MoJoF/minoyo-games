//! Сервер игры «Буквально на час» по сети: комнаты, протокол и защита — в `server/shared/src/rooms.rs`.

use shared::rooms::{self, Game, HOLD_SEAT};

#[tokio::main]
async fn main() {
    rooms::serve(Game { name: "one-hour-server", port: 8088, max_players: 4, hold_seat: Some(HOLD_SEAT) }).await;
}
