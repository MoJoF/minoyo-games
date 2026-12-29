//! Ядро YoPix. Одно и то же для сервера и для браузера (WASM).
//!
//! Документ меняется только командами через [`Editor`]: пакет выполняется целиком или не выполняется совсем.
//! Ядро не знает про сеть, диск, время и случайность, а цвета считает в целых числах, поэтому одинаковые команды
//! на любой машине дают одинаковые пиксели и одинаковые номера слоёв и кадров.

mod analyze;
mod blend;
mod color;
mod command;
mod compose;
mod dither;
mod document;
mod editor;
mod error;
mod execute;
mod font;
mod geometry;
mod history;
mod info;
mod limits;
mod mask;
mod pixels;
mod quantize;
mod stamp;
mod symmetry;
mod tiles;
mod transaction;

pub use analyze::{analyze, rows, Analysis, Rows};
pub use blend::Blend;
pub use color::{hex, over, Color, ColorMode, Hex, Ink, Rgba};
pub use command::{Area as Shape, BitmapFormat, Command, Place, Ref, SelectMode};
pub use compose::{compose, compose_final, compose_layer};
pub use dither::Dither;
pub use document::{CelData, DataId, Direction, Document, Frame, FrameId, Kind, Layer, LayerId, Structure, Tag, TagId};
pub use editor::{Area, Created, Editor, Outcome};
pub use error::{Error, Failure};
pub use geometry::Rect;
pub use info::{info, CelInfo, Info};
pub use limits::{Limits, MAX_COORDINATE};
pub use mask::Brush;
pub use pixels::Pixels;
pub use quantize::{color_counts, reduce};
pub use tiles::{repeats, seams, Cell, Map, Seam, Slice, SliceId, Tile, Tileset, TilesetId};
