//! Файлы Aseprite (`.aseprite`, `.ase`): чтение и запись.
//!
//! Формат: заголовок 128 байт, потом кадры, в каждом кадре куски (chunk) с размером и видом. Все числа младшим байтом
//! вперёд. Слои, палитра, теги, области и наборы тайлов лежат в первом кадре. Проверено на файлах из `tests/aseprite`.

mod read;
mod write;

use serde::Serialize;
use yopix_core::Blend;

pub use read::{looks_like, read};
pub use write::write;

const MAGIC: u16 = 0xA5E0;
const FRAME_MAGIC: u16 = 0xF1FA;

/// Виды кусков.
mod chunk {
    pub const OLD_PALETTE: u16 = 0x0004;
    pub const OLDEST_PALETTE: u16 = 0x0011;
    pub const LAYER: u16 = 0x2004;
    pub const CEL: u16 = 0x2005;
    pub const CEL_EXTRA: u16 = 0x2006;
    pub const COLOR_PROFILE: u16 = 0x2007;
    pub const EXTERNAL_FILES: u16 = 0x2008;
    pub const TAGS: u16 = 0x2018;
    pub const PALETTE: u16 = 0x2019;
    pub const USER_DATA: u16 = 0x2020;
    pub const SLICE: u16 = 0x2022;
    pub const TILESET: u16 = 0x2023;
}

/// Флаги слоя.
mod flag {
    pub const VISIBLE: u16 = 1;
    pub const EDITABLE: u16 = 2;
    pub const BACKGROUND: u16 = 8;
    pub const REFERENCE: u16 = 64;
}

/// Поворот тайла и его номер в одном числе.
mod tile {
    pub const ID: u32 = 0x1fff_ffff;
    pub const FLIP_X: u32 = 0x8000_0000;
    pub const FLIP_Y: u32 = 0x4000_0000;
    pub const TURN: u32 = 0x2000_0000;
}

/// Режимы наложения в том порядке, как их нумерует Aseprite.
const BLENDS: [Blend; 19] = [
    Blend::Normal, Blend::Multiply, Blend::Screen, Blend::Overlay, Blend::Darken, Blend::Lighten, Blend::ColorDodge, Blend::ColorBurn, Blend::HardLight, Blend::SoftLight,
    Blend::Difference, Blend::Exclusion, Blend::Hue, Blend::Saturation, Blend::Color, Blend::Luminosity, Blend::Addition, Blend::Subtract, Blend::Divide,
];

/// Что было в файле Aseprite, но в документ YoPix не попало.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Lost {
    /// Порядок клетки по z-index.
    CelOrder,
    /// Палитра менялась по кадрам: осталась первая.
    Palettes,
    /// Заметки, цвета меток и свойства.
    UserData,
    /// Область менялась по кадрам: осталась первая.
    MovingSlices,
    /// Внешние файлы и тайлы из них.
    ExternalFiles,
    /// Размер слоя-образца, растянутого в Aseprite.
    ReferenceSize,
    /// Направление «туда и обратно» с конца.
    ReversePingPong,
    /// Неквадратные пиксели.
    PixelRatio,
    /// Поворот неквадратного тайла набок.
    TurnedTiles,
    /// Свой цветовой профиль.
    ColorProfile,
}

impl std::fmt::Display for Lost {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        f.write_str(match self {
            Lost::CelOrder => "порядок содержимого по z-index",
            Lost::Palettes => "смена палитры по кадрам, осталась первая",
            Lost::UserData => "заметки, цвета меток и свойства",
            Lost::MovingSlices => "движение областей по кадрам, осталось первое место",
            Lost::ExternalFiles => "внешние файлы и тайлы из них",
            Lost::ReferenceSize => "размер растянутого слоя-образца",
            Lost::ReversePingPong => "тег «туда и обратно с конца» стал обычным «туда и обратно»",
            Lost::PixelRatio => "неквадратные пиксели",
            Lost::TurnedTiles => "поворот неквадратных тайлов набок",
            Lost::ColorProfile => "цветовой профиль",
        })
    }
}
