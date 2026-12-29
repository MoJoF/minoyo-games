//! Команды: единственный способ изменить документ. Их одинаково шлют редактор, HTTP и MCP.
//!
//! В JSON команда это объект с полем `type`: `{"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0], [7, 3]],
//! "color": "#ff8000"}`. Незнакомое поле считается ошибкой, чтобы опечатка не прошла незаметно.

use std::collections::BTreeMap;

use serde::Deserialize;

use crate::color::{Color, Hex, Ink};
use crate::document::Direction;
use crate::mask::Brush;

/// Ссылка на слой или кадр: номер либо временное имя вида `$hair`, данное полем `as` раньше в том же пакете.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(untagged, expecting = "номер или временное имя вида \"$имя\"")]
pub enum Ref {
    Id(u32),
    Alias(String),
}

/// Одна команда. Поля без пояснений говорят сами за себя; «Option» можно не указывать.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(tag = "type", rename_all = "snake_case", deny_unknown_fields)]
pub enum Command {
    /// Новый слой. Без `index` встаёт на самый верх.
    CreateLayer {
        name: String,
        index: Option<usize>,
        #[serde(rename = "as")]
        alias: Option<String>,
    },
    /// Меняет только то, что указано. Работает и на заблокированном слое: иначе его не разблокировать.
    SetLayer { layer: Ref, name: Option<String>, visible: Option<bool>, locked: Option<bool>, opacity: Option<u8> },
    /// Ставит слой на место `index`, считая снизу.
    MoveLayer { layer: Ref, index: usize },
    /// Копия слоя сразу над ним. Кадры, которые были связаны, связаны и в копии.
    DuplicateLayer {
        layer: Ref,
        name: Option<String>,
        #[serde(rename = "as")]
        alias: Option<String>,
    },
    /// Сливает слой с тем, что под ним, во всех кадрах. Остаётся нижний слой.
    MergeLayerDown { layer: Ref },
    /// Удаляет слой вместе с его содержимым во всех кадрах.
    DeleteLayer { layer: Ref },

    /// Новый пустой кадр. Без `index` встаёт в конец, без `duration_ms` длится 100 мс.
    CreateFrame {
        index: Option<usize>,
        duration_ms: Option<u32>,
        #[serde(rename = "as")]
        alias: Option<String>,
    },
    /// Копия кадра сразу после него. `link: true` не копирует содержимое, а связывает его.
    DuplicateFrame {
        frame: Ref,
        #[serde(default)]
        link: bool,
        #[serde(rename = "as")]
        alias: Option<String>,
    },
    SetFrame { frame: Ref, duration_ms: u32 },
    MoveFrame { frame: Ref, index: usize },
    /// Удаляет кадр вместе с содержимым всех слоёв в нём. Последний кадр удалить нельзя.
    DeleteFrame { frame: Ref },

    /// Двигает Cel и меняет его непрозрачность. У связанных Cel это общее.
    SetCel { layer: Ref, frame: Ref, x: Option<i32>, y: Option<i32>, opacity: Option<u8> },
    DeleteCel { layer: Ref, frame: Ref },
    /// Копирует Cel на другое место, на другой слой или в другой кадр. `move: true` убирает его с прежнего места.
    /// Что было на новом месте, удаляется.
    CopyCel {
        layer: Ref,
        frame: Ref,
        to_layer: Option<Ref>,
        to_frame: Option<Ref>,
        #[serde(default, rename = "move")]
        moves: bool,
    },
    /// Показывает в кадре `to` то же содержимое, что в кадре `frame`. Правка одного видна в обоих. Прежнее содержимое `to` удаляется.
    LinkCel { layer: Ref, frame: Ref, to: Ref },
    /// Даёт Cel собственную копию содержимого.
    UnlinkCel { layer: Ref, frame: Ref },

    /// Именованный отрезок анимации от кадра `from` до кадра `to` включительно. `repeat`: 0 значит без конца.
    CreateTag {
        name: String,
        from: Ref,
        to: Ref,
        #[serde(default)]
        direction: Direction,
        #[serde(default)]
        repeat: u16,
    },
    SetTag { tag: u32, name: Option<String>, from: Option<Ref>, to: Option<Ref>, direction: Option<Direction>, repeat: Option<u16> },
    DeleteTag { tag: u32 },

    /// Ломаная: мазок карандаша, отрезок (две точки) или один пиксель (одна точка). `size` это толщина от 1 до 64.
    /// `pixel_perfect` убирает лишние угловые пиксели. Стирание: `"color": "#00000000", "ink": "replace"`.
    DrawPath {
        layer: Ref,
        frame: Ref,
        points: Vec<[i32; 2]>,
        #[serde(default)]
        closed: bool,
        #[serde(default = "one")]
        size: u32,
        #[serde(default)]
        brush: Brush,
        #[serde(default)]
        pixel_perfect: bool,
        color: Color,
        #[serde(default)]
        ink: Ink,
    },
    DrawRectangle {
        layer: Ref,
        frame: Ref,
        x: i32,
        y: i32,
        width: u32,
        height: u32,
        #[serde(default)]
        filled: bool,
        color: Color,
        #[serde(default)]
        ink: Ink,
    },

    /// Эллипс, вписанный в прямоугольник.
    DrawEllipse {
        layer: Ref,
        frame: Ref,
        x: i32,
        y: i32,
        width: u32,
        height: u32,
        #[serde(default)]
        filled: bool,
        color: Color,
        #[serde(default)]
        ink: Ink,
    },
    /// Замкнутый многоугольник. Самопересечения внутри остаются пустыми.
    DrawPolygon {
        layer: Ref,
        frame: Ref,
        points: Vec<[i32; 2]>,
        #[serde(default)]
        filled: bool,
        color: Color,
        #[serde(default)]
        ink: Ink,
    },
    /// Рисунок строками: один знак это один пиксель, `legend` говорит, какой знак какого цвета.
    /// Точка и пробел ничего не меняют. Самый удобный способ нарисовать форму целиком.
    DrawRows {
        layer: Ref,
        frame: Ref,
        #[serde(default)]
        x: i32,
        #[serde(default)]
        y: i32,
        rows: Vec<String>,
        legend: BTreeMap<char, Color>,
        #[serde(default)]
        ink: Ink,
    },
    /// Готовые пиксели в base64, строками сверху вниз. После команды выделено то, что легло на холст.
    /// В индексном документе цвета RGBA ищутся в палитре: `nearest` разрешает взять ближайший.
    DrawBitmap {
        layer: Ref,
        frame: Ref,
        x: i32,
        y: i32,
        width: u32,
        height: u32,
        #[serde(default)]
        format: BitmapFormat,
        data: String,
        #[serde(default)]
        nearest: bool,
        #[serde(default)]
        place: Place,
        #[serde(default)]
        ink: Ink,
    },
    /// Красит всё выделенное, а без выделения весь холст.
    Fill {
        layer: Ref,
        frame: Ref,
        color: Color,
        #[serde(default)]
        ink: Ink,
    },
    /// Ведро: красит место того же цвета, что в точке (x, y). `tolerance` это допустимая разница по каналу,
    /// `contiguous: false` красит такой цвет везде, `all_layers` ищет границы по всей картинке, а не по одному слою.
    FillArea {
        layer: Ref,
        frame: Ref,
        x: i32,
        y: i32,
        color: Color,
        #[serde(default)]
        tolerance: u8,
        #[serde(default = "yes")]
        contiguous: bool,
        #[serde(default)]
        all_layers: bool,
        #[serde(default)]
        ink: Ink,
    },
    /// Меняет один цвет на другой. Без `layer` на всех незаблокированных слоях, без `frame` во всех кадрах.
    ReplaceColor {
        from: Color,
        to: Color,
        #[serde(default)]
        tolerance: u8,
        layer: Option<Ref>,
        frame: Option<Ref>,
    },

    /// Выделяет часть холста. Действует до конца пакета: следующие команды рисуют только внутри выделения.
    Select {
        area: Area,
        #[serde(default)]
        mode: SelectMode,
    },
    /// Зеркальное рисование до конца пакета: линии, фигуры и ведро повторяются с другой стороны оси.
    /// Число это сумма координат двух зеркальных пикселей: для середины холста шириной 64 нужно `"x": 63`.
    Mirror { x: Option<i32>, y: Option<i32> },
    /// Поднимает выделенные пиксели (без выделения весь Cel), меняет и кладёт обратно. `copy` оставляет прежние на месте.
    /// Выделение переезжает вместе с пикселями.
    Transform {
        layer: Ref,
        frame: Ref,
        #[serde(default)]
        place: Place,
        #[serde(default)]
        copy: bool,
    },

    /// Меняет размер холста, не трогая пиксели. (x, y): где на новом холсте окажется прежний левый верхний угол.
    /// Обрезать: меньший размер и отрицательные x, y. Что оказалось за краем, не теряется.
    ResizeCanvas {
        width: u32,
        height: u32,
        #[serde(default)]
        x: i32,
        #[serde(default)]
        y: i32,
    },
    /// Растягивает или сжимает всю картинку во всех кадрах, без сглаживания.
    ScaleSprite { width: u32, height: u32 },
    RenameSprite { name: String },

    /// Заменяет палитру целиком. В индексном режиме нельзя убрать цвет, которым что-то нарисовано.
    SetPalette { colors: Vec<Hex> },
}

/// Чем записаны пиксели в `draw_bitmap`.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum BitmapFormat {
    /// Четыре байта на пиксель.
    #[default]
    Rgba,
    /// Один байт: номер цвета в палитре. Прозрачный номер ничего не меняет.
    Indexed,
}

/// Что сделать с поднятыми пикселями. Порядок: отразить, растянуть, повернуть вокруг середины, сдвинуть.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default, deny_unknown_fields)]
pub struct Place {
    pub dx: i32,
    pub dy: i32,
    /// Отразить слева направо.
    pub flip_x: bool,
    /// Отразить сверху вниз.
    pub flip_y: bool,
    /// Новый размер до поворота.
    pub width: Option<u32>,
    pub height: Option<u32>,
    /// Градусы по часовой стрелке. Прямые углы поворачивают без потерь.
    pub angle: i32,
    /// При косом повороте сохранять ровные края (медленнее). Без него берётся ближайший пиксель.
    pub smooth: bool,
}

/// Что выделить.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(tag = "shape", rename_all = "snake_case", deny_unknown_fields)]
pub enum Area {
    /// Весь холст.
    All,
    /// Снять выделение: снова можно рисовать везде.
    None,
    /// Всё, что не было выделено.
    Invert,
    Rectangle { x: i32, y: i32, width: u32, height: u32 },
    Ellipse { x: i32, y: i32, width: u32, height: u32 },
    Polygon { points: Vec<[i32; 2]> },
    /// Волшебная палочка: место того же цвета, что в точке (x, y).
    Color {
        layer: Ref,
        frame: Ref,
        x: i32,
        y: i32,
        #[serde(default)]
        tolerance: u8,
        #[serde(default = "yes")]
        contiguous: bool,
        #[serde(default)]
        all_layers: bool,
    },
    /// Всё, что нарисовано на слое в кадре.
    Cel { layer: Ref, frame: Ref },
    /// Отрезки `[x, y, длина]`: так редактор передаёт выделение любой формы.
    Runs { runs: Vec<[i32; 3]> },
    /// Расширить нынешнее выделение на столько пикселей, отрицательное число сужает.
    Grow { by: i32 },
}

/// Как новое выделение сочетается с прежним.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum SelectMode {
    #[default]
    Replace,
    Add,
    Subtract,
    Intersect,
}

fn one() -> u32 {
    1
}

fn yes() -> bool {
    true
}
