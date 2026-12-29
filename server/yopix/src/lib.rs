//! Сервер YoPix. Хранит рисунки и отдаёт их двум клиентам: редактору в браузере (HTTP API) и Claude (MCP).
//! Рисует и считает только ядро, здесь нет ни одного алгоритма над пикселями.

pub mod api;
pub mod config;
mod error;
pub mod guard;
pub mod projects;
mod links;
mod mcp;
mod store;

pub use error::Problem;
