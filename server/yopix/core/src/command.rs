//! Команды: единственный способ изменить документ. Их одинаково шлют редактор, HTTP и MCP.
//!
//! В JSON команда это объект с полем `type`: `{"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0], [7, 3]],
//! "color": "#ff8000"}`. Незнакомое поле считается ошибкой, чтобы опечатка не прошла незаметно.

use serde::Deserialize;

use crate::color::{Color, Hex, Ink};

/// Ссылка на слой или кадр: номер либо временное имя вида `$hair`, данное полем `as` раньше в том же пакете.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[serde(untagged, expecting = "номер или временное имя вида \"$имя\"")]
pub enum Ref {
    Id(u32),
    Alias(String),
}

/// Одна команда. Поля без пояснений говорят сами за себя; «Option» можно не указывать.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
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
    /// Удаляет слой вместе с его содержимым во всех кадрах.
    DeleteLayer { layer: Ref },

    /// Новый пустой кадр. Без `index` встаёт в конец, без `duration_ms` длится 100 мс.
    CreateFrame {
        index: Option<usize>,
        duration_ms: Option<u32>,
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
    /// Показывает в кадре `to` то же содержимое, что в кадре `frame`. Правка одного видна в обоих. Прежнее содержимое `to` удаляется.
    LinkCel { layer: Ref, frame: Ref, to: Ref },
    /// Даёт Cel собственную копию содержимого.
    UnlinkCel { layer: Ref, frame: Ref },

    /// Ломаная толщиной в пиксель: мазок карандаша, отрезок (две точки) или один пиксель (одна точка).
    /// Стирание: `"color": "#00000000", "ink": "replace"`.
    DrawPath {
        layer: Ref,
        frame: Ref,
        points: Vec<[i32; 2]>,
        #[serde(default)]
        closed: bool,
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

    /// Заменяет палитру целиком. В индексном режиме нельзя убрать цвет, которым что-то нарисовано.
    SetPalette { colors: Vec<Hex> },
}
