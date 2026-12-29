//! Команды: единственный способ изменить документ. Их одинаково шлют редактор, HTTP и MCP.
//!
//! В JSON команда это объект с полем `type`: `{"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0], [7, 3]],
//! "color": "#ff8000"}`. Незнакомое поле считается ошибкой, чтобы опечатка не прошла незаметно.

use std::collections::BTreeMap;

use serde::Deserialize;

use crate::blend::Blend;
use crate::color::{Color, Hex, Ink};
use crate::dither::Dither;
use crate::document::{Direction, Kind};
use crate::mask::Brush;
use crate::tiles::Cell;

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
    /// Новый слой. `parent` кладёт его в группу. Без `index` встаёт там на самый верх.
    /// `kind`: paint это обычный слой, group группа, reference образец, который не попадает в готовые файлы,
    /// tilemap карта из набора `tileset`.
    CreateLayer {
        name: String,
        index: Option<usize>,
        parent: Option<Ref>,
        #[serde(default)]
        kind: Kind,
        tileset: Option<Ref>,
        #[serde(rename = "as")]
        alias: Option<String>,
    },
    /// Меняет только то, что указано. Работает и на заблокированном слое: иначе его не разблокировать.
    /// `blend` это режим наложения, `reference` делает слой образцом или снова обычным.
    /// Замок, видимость и непрозрачность группы действуют на всё, что в ней.
    SetLayer { layer: Ref, name: Option<String>, visible: Option<bool>, locked: Option<bool>, opacity: Option<u8>, blend: Option<Blend>, reference: Option<bool> },
    /// Ставит слой на место `index`, считая снизу среди слоёв той же группы. Группа переезжает со всем, что в ней.
    /// `parent` переносит слой в другую группу, 0 выносит из всех групп.
    MoveLayer { layer: Ref, index: usize, parent: Option<Ref> },
    /// Складывает слои в новую группу. Она встаёт на место верхнего из них.
    GroupLayers {
        layers: Vec<Ref>,
        name: String,
        #[serde(rename = "as")]
        alias: Option<String>,
    },
    /// Разбирает группу: слои остаются на том же месте.
    Ungroup { layer: Ref },
    /// Сводит группу в один обычный слой с её именем и настройками. Без `layer` сводит весь рисунок, образцы остаются отдельно.
    /// Скрытые слои при этом пропадают.
    Flatten { layer: Option<Ref> },
    /// Копия слоя или группы сразу сверху. Кадры, которые были связаны, связаны и в копии.
    DuplicateLayer {
        layer: Ref,
        name: Option<String>,
        #[serde(rename = "as")]
        alias: Option<String>,
    },
    /// Сливает слой с тем, что под ним в той же группе, во всех кадрах. Остаётся нижний слой.
    MergeLayerDown { layer: Ref },
    /// Удаляет слой вместе с его содержимым во всех кадрах, а группу вместе со слоями в ней.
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
    /// Рисует маленькой картинкой вместо карандаша: она ставится серединой в каждую точку. `spacing` повторяет её и по пути
    /// между точками, через столько пикселей. С `color` от картинки берётся только форма. Сторона картинки до 64.
    DrawBrush {
        layer: Ref,
        frame: Ref,
        points: Vec<[i32; 2]>,
        rows: Vec<String>,
        legend: BTreeMap<char, Color>,
        #[serde(default)]
        spacing: u32,
        color: Option<Color>,
        #[serde(default)]
        ink: Ink,
    },
    /// Надпись встроенным пиксельным шрифтом: прописная буква 7 пикселей в высоту. `x`, `y` это левый верхний угол, строки через \n.
    /// Есть латиница, кириллица, цифры и знаки.
    DrawText {
        layer: Ref,
        frame: Ref,
        x: i32,
        y: i32,
        text: String,
        color: Color,
        /// Во сколько раз крупнее, до 16.
        #[serde(default = "one")]
        scale: u32,
        #[serde(default)]
        ink: Ink,
    },
    /// Переход между цветами от точки `from` до точки `to`, внутри выделения. `dither` смешивает соседние цвета узором,
    /// `smooth` добавляет настоящие промежуточные цвета (в палитре не действует), без них получаются ровные полосы.
    DrawGradient {
        layer: Ref,
        frame: Ref,
        from: [i32; 2],
        to: [i32; 2],
        colors: Vec<Color>,
        /// Кругами от точки `from`, а не полосами.
        #[serde(default)]
        radial: bool,
        #[serde(default)]
        dither: Dither,
        #[serde(default)]
        smooth: bool,
        #[serde(default)]
        ink: Ink,
    },
    /// Обводит нарисованное на слое снаружи, а с `inside` по внутреннему краю. Если что-то выделено, обводит только это.
    /// `corners` добавляет пиксели на углах. `selection` обводит само выделение, что бы в нём ни было.
    Outline {
        layer: Ref,
        frame: Ref,
        color: Color,
        #[serde(default)]
        inside: bool,
        #[serde(default)]
        corners: bool,
        #[serde(default)]
        selection: bool,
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
    /// Зеркальное рисование до конца пакета: линии, фигуры, ведро, строки и кисть повторяются с другой стороны оси.
    /// Число это сумма координат двух зеркальных пикселей: для середины холста шириной 64 нужно `"x": 63`.
    /// `turns` 2 или 4 повторяет ещё и поворотом вокруг середины. Пустая команда всё выключает.
    Mirror { x: Option<i32>, y: Option<i32>, turns: Option<u8> },
    /// Рисование без шва до конца пакета: что ушло за край холста, появляется с другой стороны.
    Tile {
        #[serde(default)]
        x: bool,
        #[serde(default)]
        y: bool,
    },
    /// Узор до конца пакета: линии, фигуры и ведро закрашивают только `level` процентов пикселей, а остальные красят цветом `second`
    /// или не трогают. `none` выключает.
    Dither {
        pattern: Dither,
        #[serde(default = "half")]
        level: u8,
        second: Option<Color>,
    },
    /// Тени до конца пакета: линии, фигуры и ведро не красят своим цветом, а сдвигают каждый пиксель на следующий цвет ряда `colors`.
    /// Чтобы осветлять, дайте ряд от тёмного к светлому, чтобы затемнять, наоборот. Пустой ряд выключает.
    Shade { colors: Vec<Color> },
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

    /// Заменяет палитру целиком. В индексном режиме рисунок перекрашивается вслед за номерами, а с `remap` каждый пиксель
    /// ищет в новой палитре свой прежний цвет или ближайший. Без `remap` нельзя убрать цвет, которым что-то нарисовано.
    SetPalette {
        colors: Vec<Hex>,
        #[serde(default)]
        remap: bool,
    },
    /// Собирает палитру из цветов рисунка, не больше `max`. Похожие объединяет.
    CollectPalette { max: u16 },
    /// Заменяет каждый цвет ближайшим из палитры. Без `layer` на всех незаблокированных слоях, без `frame` во всех кадрах.
    ApplyPalette {
        layer: Option<Ref>,
        frame: Option<Ref>,
        #[serde(default)]
        dither: Dither,
        #[serde(default = "half")]
        strength: u8,
    },
    /// Меняет цветовой режим всего рисунка. Для indexed берётся нынешняя палитра, а если она пуста, собирается из рисунка.
    ConvertMode {
        mode: Mode,
        #[serde(default)]
        dither: Dither,
        #[serde(default = "half")]
        strength: u8,
    },
    /// Новый набор тайлов одного размера, сторона от 2 до 256. Тайлы в нём получают номера 1, 2, 3 и дальше.
    CreateTileset {
        name: String,
        width: u32,
        height: u32,
        #[serde(rename = "as")]
        alias: Option<String>,
    },
    SetTileset { tileset: Ref, name: String },
    /// Удаляет набор, если он не нужен ни одной карте.
    DeleteTileset { tileset: Ref },
    /// Новый тайл: пустой, нарисованный строками как в `draw_rows` или копия другого (`like`), можно повёрнутая.
    AddTile {
        tileset: Ref,
        index: Option<usize>,
        like: Option<Cell>,
        #[serde(default)]
        rows: Vec<String>,
        #[serde(default)]
        legend: BTreeMap<char, Color>,
    },
    /// Перерисовывает тайл строками или ставит на место `index`. Номер тайла не меняется.
    SetTile {
        tileset: Ref,
        tile: u16,
        index: Option<usize>,
        #[serde(default)]
        rows: Vec<String>,
        #[serde(default)]
        legend: BTreeMap<char, Color>,
    },
    /// Удаляет тайл. На картах его место займёт `replace` или пустота.
    DeleteTile {
        tileset: Ref,
        tile: u16,
        #[serde(default)]
        replace: Cell,
    },
    /// Оставляет один тайл из одинаковых, карты поправятся сами. `mirrored` считает одинаковыми и повёрнутые.
    MergeTiles {
        tileset: Ref,
        #[serde(default)]
        mirrored: bool,
    },
    /// Режет присланную картинку на тайлы слева направо, сверху вниз. `data` как в `draw_bitmap`.
    /// `margin` это рамка вокруг, `gap` промежуток. С `unique` пустые и уже известные тайлы пропускаются.
    CutTiles {
        tileset: Ref,
        width: u32,
        height: u32,
        format: BitmapFormat,
        data: String,
        #[serde(default)]
        nearest: bool,
        #[serde(default)]
        margin: u32,
        #[serde(default)]
        gap: u32,
        #[serde(default = "yes")]
        unique: bool,
    },
    /// Ставит тайлы на слой-карту. `x`, `y` считаются в клетках. В `rows` номера тайлов: 0 стирает, null оставляет как было,
    /// `{"tile": 3, "flip_x": true}` поворачивает (`turn` меняет местами строки и столбцы, потом отражения).
    /// С `width` и `height` узор повторяется на столько клеток. `flood` заливает соседние клетки с тем же тайлом, что в точке.
    PlaceTiles {
        layer: Ref,
        frame: Ref,
        x: i32,
        y: i32,
        rows: Vec<Vec<Option<Cell>>>,
        width: Option<u32>,
        height: Option<u32>,
        #[serde(default)]
        flood: bool,
    },
    /// Режет нарисованный слой на тайлы набора и делает его картой. Повторы не заводятся; с `mirrored` и повёрнутые.
    LayerToTiles {
        layer: Ref,
        tileset: Ref,
        #[serde(default)]
        mirrored: bool,
    },
    /// Карта становится обычным слоем с пикселями. Набор тайлов остаётся.
    LayerToPixels { layer: Ref },
    /// Именованная область рисунка. `center` это середина, которая тянется (рамки окон и кнопки): `[x, y, ширина, высота]`
    /// от угла области. `pivot` точка опоры, тоже от угла.
    CreateSlice { name: String, x: i32, y: i32, width: u32, height: u32, center: Option<[u32; 4]>, pivot: Option<[i32; 2]> },
    /// Меняет только то, что указано. `center` или `pivot`, равные null, убирают их.
    SetSlice {
        slice: u32,
        name: Option<String>,
        x: Option<i32>,
        y: Option<i32>,
        width: Option<u32>,
        height: Option<u32>,
        #[serde(default, deserialize_with = "written")]
        center: Option<Option<[u32; 4]>>,
        #[serde(default, deserialize_with = "written")]
        pivot: Option<Option<[i32; 2]>>,
    },
    DeleteSlice { slice: u32 },
}

/// Цветовой режим в `convert_mode`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Mode {
    Rgba,
    /// Только цвета палитры.
    Indexed,
    /// Оттенки серого.
    Grayscale,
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

fn half() -> u8 {
    50
}

/// Отличает `null` от поля, которого нет.
fn written<'de, T: Deserialize<'de>, D: serde::Deserializer<'de>>(from: D) -> Result<Option<Option<T>>, D::Error> {
    Option::deserialize(from).map(Some)
}

fn yes() -> bool {
    true
}
