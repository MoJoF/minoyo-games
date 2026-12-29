//! Ошибки ядра: код для программ и понятный текст для человека и для Claude.

use std::fmt;

/// Почему команда не выполнена.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Error {
    /// Документ успел измениться после того, как клиент его видел.
    Conflict { expected: u64, actual: u64 },
    /// Превышен предел из [`crate::Limits`].
    Limit { what: &'static str, max: u64 },
    UnknownLayer(String),
    UnknownFrame(String),
    UnknownTag(u32),
    /// Первый кадр тега стоит после последнего.
    BadRange,
    /// Сливать не с чем: слой самый нижний.
    NothingBelow,
    /// На этом слое в этом кадре ничего нет.
    NoCel,
    LayerLocked,
    /// Это группа: рисуют на слоях внутри неё.
    LayerIsGroup,
    /// Группу кладут в саму себя или в слой, который не группа.
    BadGroup,
    LastFrame,
    BadSize,
    BadName,
    BadAlias(String),
    BadIndex { max: usize },
    BadCoordinate,
    BadDuration,
    EmptyPath,
    BadBrush,
    BadTurns,
    UnknownTileset(String),
    UnknownTile(u16),
    EmptyTileset,
    UnknownSlice(u32),
    TilesetInUse,
    BadTileSize,
    BadTurn,
    NotMap,
    /// Команда для обычных слоёв.
    NotForMap,
    OtherTiles,
    BadCenter,
    /// В градиенте или ряду теней меньше двух цветов.
    FewColors,
    /// Знак в строках рисунка, которого нет в `legend`.
    UnknownSign(char),
    /// Такого знака нет во встроенном шрифте.
    NoGlyph(char),
    BadText,
    BadBitmap(&'static str),
    ColorNotInPalette,
    /// Палитра пуста, длиннее 256 цветов или в ней нет прозрачного номера.
    BadPalette,
    /// Из палитры убирают цвет, которым что-то нарисовано.
    PaletteColorInUse(u8),
    OutsideCanvas,
    /// Сохранённый документ повреждён.
    Broken(String),
    NothingToUndo,
    NothingToRedo,
}

impl Error {
    /// Постоянный код ошибки: по нему редактор берёт свой текст, а клиент решает, что делать.
    pub fn code(&self) -> &'static str {
        match self {
            Error::Conflict { .. } => "conflict",
            Error::Limit { .. } => "limit",
            Error::UnknownLayer(_) => "unknown_layer",
            Error::UnknownFrame(_) => "unknown_frame",
            Error::UnknownTag(_) => "unknown_tag",
            Error::BadRange => "bad_range",
            Error::NothingBelow => "nothing_below",
            Error::Broken(_) => "broken_document",
            Error::NoCel => "no_cel",
            Error::LayerLocked => "layer_locked",
            Error::LayerIsGroup => "layer_is_group",
            Error::BadGroup => "bad_group",
            Error::LastFrame => "last_frame",
            Error::BadSize => "bad_size",
            Error::BadName => "bad_name",
            Error::BadAlias(_) => "bad_alias",
            Error::UnknownTileset(_) => "unknown_tileset",
            Error::EmptyTileset => "empty_tileset",
            Error::UnknownTile(_) => "unknown_tile",
            Error::UnknownSlice(_) => "unknown_slice",
            Error::TilesetInUse => "tileset_in_use",
            Error::BadTileSize => "bad_tile_size",
            Error::BadTurn => "bad_turn",
            Error::NotMap => "not_map",
            Error::NotForMap => "not_for_map",
            Error::OtherTiles => "other_tiles",
            Error::BadCenter => "bad_center",
            Error::BadIndex { .. } => "bad_index",
            Error::BadCoordinate => "bad_coordinate",
            Error::BadDuration => "bad_duration",
            Error::EmptyPath => "empty_path",
            Error::BadBrush => "bad_brush",
            Error::BadTurns => "bad_turns",
            Error::FewColors => "few_colors",
            Error::UnknownSign(_) => "unknown_sign",
            Error::NoGlyph(_) => "no_glyph",
            Error::BadText => "bad_text",
            Error::BadBitmap(_) => "bad_bitmap",
            Error::ColorNotInPalette => "color_not_in_palette",
            Error::BadPalette => "bad_palette",
            Error::PaletteColorInUse(_) => "palette_color_in_use",
            Error::OutsideCanvas => "outside_canvas",
            Error::NothingToUndo => "nothing_to_undo",
            Error::NothingToRedo => "nothing_to_redo",
        }
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Error::Conflict { expected, actual } => write!(f, "Документ изменился: у вас версия {expected}, сейчас {actual}"),
            Error::Limit { what, max } => write!(f, "Слишком много: {what}, предел {max}"),
            Error::UnknownLayer(name) => write!(f, "Нет слоя {name}"),
            Error::UnknownFrame(name) => write!(f, "Нет кадра {name}"),
            Error::UnknownTag(id) => write!(f, "Нет тега {id}"),
            Error::BadRange => f.write_str("Первый кадр отрезка стоит после последнего"),
            Error::NothingBelow => f.write_str("Прямо под этим слоем нет другого слоя, слить его не с чем"),
            Error::Broken(why) => write!(f, "Документ повреждён: {why}"),
            Error::NoCel => f.write_str("На этом слое в этом кадре ничего нет"),
            Error::LayerLocked => f.write_str("Слой заблокирован"),
            Error::LayerIsGroup => f.write_str("Это группа: рисовать и ставить пиксели можно только на слоях внутри неё"),
            Error::BadGroup => f.write_str("Положить слой можно только в группу, и не в саму себя"),
            Error::LastFrame => f.write_str("Последний кадр удалить нельзя"),
            Error::BadSize => f.write_str("Ширина и высота должны быть не меньше 1"),
            Error::BadName => f.write_str("Имя должно быть от 1 до 100 знаков, без переводов строки и управляющих знаков"),
            Error::BadAlias(name) => write!(f, "Временное имя {name} занято или не начинается с «$»"),
            Error::BadIndex { max } => write!(f, "Место должно быть от 0 до {max}"),
            Error::BadCoordinate => write!(f, "Координаты должны быть от -{0} до {0}", crate::MAX_COORDINATE),
            Error::BadDuration => f.write_str("Кадр длится от 1 до 65535 мс"),
            Error::EmptyPath => f.write_str("В линии нет ни одной точки"),
            Error::UnknownTileset(set) => write!(f, "Нет набора тайлов {set}"),
            Error::EmptyTileset => f.write_str("В рисунке нет набора с тайлами"),
            Error::UnknownTile(tile) => write!(f, "Нет тайла {tile} в наборе"),
            Error::UnknownSlice(slice) => write!(f, "Нет области {slice}"),
            Error::TilesetInUse => f.write_str("Набор тайлов ещё нужен слою-карте: сначала удалите слой или превратите его в обычный"),
            Error::BadTileSize => f.write_str("Сторона тайла от 2 до 256 пикселей, а картинка для него не больше самого тайла"),
            Error::BadTurn => f.write_str("Набок (turn) ложатся только квадратные тайлы"),
            Error::NotMap => f.write_str("Это не слой-карта"),
            Error::NotForMap => f.write_str("Со слоем-картой так нельзя: превратите его в обычный командой layer_to_pixels"),
            Error::OtherTiles => f.write_str("У слоёв разные наборы тайлов"),
            Error::BadCenter => f.write_str("Середина области должна лежать внутри неё"),
            Error::BadBrush => f.write_str("Толщина линии от 1 до 64"),
            Error::BadTurns => f.write_str("Поворотов может быть 1, 2 или 4"),
            Error::FewColors => f.write_str("Нужно хотя бы два цвета"),
            Error::UnknownSign(sign) => write!(f, "Знака «{sign}» нет в legend"),
            Error::NoGlyph(sign) => write!(f, "Знака «{sign}» нет в шрифте"),
            Error::BadText => f.write_str("Надпись до 1000 знаков, увеличение от 1 до 16"),
            Error::BadBitmap(why) => write!(f, "Пиксели не подходят: {why}"),
            Error::ColorNotInPalette => f.write_str("Такого цвета нет в палитре"),
            Error::BadPalette => f.write_str("В палитре от 1 до 256 цветов, и прозрачный номер должен быть среди них"),
            Error::PaletteColorInUse(index) => write!(f, "Цветом {index} что-то нарисовано, убрать его из палитры нельзя"),
            Error::OutsideCanvas => f.write_str("Область выходит за холст"),
            Error::NothingToUndo => f.write_str("Отменять нечего"),
            Error::NothingToRedo => f.write_str("Повторять нечего"),
        }
    }
}

impl std::error::Error for Error {}

/// Отказ целого пакета: документ остался таким, каким был.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Failure {
    /// Номер команды в пакете, с нуля. None: дело не в отдельной команде.
    pub command: Option<usize>,
    pub error: Error,
}

impl From<Error> for Failure {
    fn from(error: Error) -> Self {
        Failure { command: None, error }
    }
}

impl fmt::Display for Failure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self.command {
            Some(index) => write!(f, "Команда {index}: {}", self.error),
            None => self.error.fmt(f),
        }
    }
}

impl std::error::Error for Failure {}
