//! Файлы YoPix. Всё в памяти: байты приходят и уходят, а куда их положить, решает сервер или браузер.
//!
//! - [`yopix`]: свой формат, в нём документ хранится без потерь.
//! - [`import`]: PNG и GIF превращаются в новый документ.
//! - [`export`]: картинка, анимация, последовательность и лист кадров с описанием.

mod archive;
mod error;
pub mod export;
pub mod import;
mod picture;
mod raster;
mod sheet;
pub mod yopix;

pub use error::FileError;
pub use export::{export, Export, Exported};
pub use import::{open, Cut};
