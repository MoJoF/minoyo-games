//! Сервер Supermarket Paradise.
//!
//! `sim` — игра, `room` — комната с игроками, `server` — соединения и комнаты, `net` — HTTP и WebSocket,
//! `store` — снимки магазинов на диске, `wire` — проверка сообщений, `delta` — изменения состояния, `json` — JSON.

pub mod delta;
pub mod json;
pub mod net;
pub mod room;
pub mod server;
pub mod sim;
pub mod store;
pub mod wire;
