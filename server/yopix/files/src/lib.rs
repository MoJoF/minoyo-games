//! Файлы YoPix. Всё в памяти: байты приходят и уходят, а куда их положить, решает сервер или браузер.
//!
//! - [`yopix`]: свой формат, в нём документ хранится без потерь.
//! - [`import`]: PNG, GIF и файлы Aseprite превращаются в новый документ.
//! - [`aseprite`]: слои, кадры, теги, области и тайлы Aseprite, в обе стороны.
//! - [`view`]: картинки для проверки глазами, с фоном и линейкой.
//! - [`export`]: картинка, анимация, последовательность и лист кадров с описанием.

mod archive;
pub mod aseprite;
mod error;
pub mod export;
pub mod import;
mod pack;
mod picture;
mod raster;
mod sheet;
mod tiled;
pub mod view;
pub mod yopix;

pub use error::FileError;
pub use export::{export, Export, Exported};
pub use import::{open, Cut, Opened};
