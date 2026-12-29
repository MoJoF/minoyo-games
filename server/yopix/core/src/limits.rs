//! Пределы: защищают сервер от слишком больших документов и слишком долгих пакетов.

use crate::Error;

/// Дальше этой координаты от начала холста рисовать и ставить Cel нельзя.
pub const MAX_COORDINATE: i32 = 16_384;

/// Пределы документа и одного пакета. Сервер берёт их из настроек.
#[derive(Clone, Debug)]
pub struct Limits {
    /// Наибольшая сторона холста в пикселях.
    pub side: u32,
    pub layers: usize,
    pub frames: usize,
    pub tags: usize,
    pub tilesets: usize,
    /// Тайлов во всех наборах вместе.
    pub tiles: usize,
    pub slices: usize,
    /// Команд в одном пакете.
    pub commands: usize,
    /// Память под пиксели всех Cel документа, в байтах.
    pub pixel_bytes: usize,
    /// Сколько пикселей может обойти один пакет: ограничивает время его выполнения.
    pub work: u64,
    /// Память под историю отмены, в байтах. Последний шаг остаётся всегда, даже если он больше.
    pub history_bytes: usize,
    pub history_steps: usize,
}

impl Limits {
    /// Ошибка, если `value` больше предела.
    pub(crate) fn check(&self, what: &'static str, value: u64, max: u64) -> Result<(), Error> {
        if value > max { Err(Error::Limit { what, max }) } else { Ok(()) }
    }
}

impl Default for Limits {
    fn default() -> Self {
        Limits {
            side: 1024,
            layers: 64,
            frames: 256,
            tags: 64,
            tilesets: 16,
            tiles: 2048,
            slices: 128,
            commands: 512,
            pixel_bytes: 64 << 20,
            work: 64 << 20,
            history_bytes: 64 << 20,
            history_steps: 500,
        }
    }
}
