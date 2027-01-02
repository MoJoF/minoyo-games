//! Сервер игры «Могильщик» по сети: комнаты, протокол и защита — в `server/shared/src/rooms.rs`.

use shared::rooms::{self, Game, HOLD_SEAT};

#[tokio::main]
async fn main() {
    rooms::serve(Game {
        name: "gravedigger-server",
        port: 8094,
        max_players: 4,
        hold_seat: Some(HOLD_SEAT),
    })
    .await;
}
