//! Почему файл не открылся или не сохранился.

use std::fmt;

/// Ошибка работы с файлом. Исходный документ при ней не меняется: читаем всегда в новый.
#[derive(Debug)]
pub enum FileError {
    /// Ни один из форматов, которые мы читаем.
    UnknownFormat,
    /// Файл повреждён; внутри подробность.
    Broken(String),
    /// Файл сохранён более новой версией YoPix.
    Newer(u32),
    Core(yopix_core::Error),
}

impl FileError {
    /// Постоянный код для программ.
    pub fn code(&self) -> &'static str {
        match self {
            FileError::UnknownFormat => "unknown_format",
            FileError::Broken(_) => "broken_file",
            FileError::Newer(_) => "newer_file",
            FileError::Core(error) => error.code(),
        }
    }

    pub(crate) fn broken(why: impl fmt::Display) -> Self {
        FileError::Broken(why.to_string())
    }
}

impl fmt::Display for FileError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            FileError::UnknownFormat => f.write_str("Такой файл YoPix не открывает: нужен .yopix, .aseprite, PNG или GIF"),
            FileError::Broken(why) => write!(f, "Файл повреждён: {why}"),
            FileError::Newer(version) => write!(f, "Файл сохранён более новой версией YoPix (формат {version})"),
            FileError::Core(error) => error.fmt(f),
        }
    }
}

impl std::error::Error for FileError {}

impl From<yopix_core::Error> for FileError {
    fn from(error: yopix_core::Error) -> Self {
        FileError::Core(error)
    }
}
