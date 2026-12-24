//! Вещи на улице у зала: через что нельзя пройти. Клиент: world/street-decor.js — таблицы одинаковые.

use super::world::{tile, Tile, TileMap, TILE};

/// Какие вещи на улице видит игрок (его настройки графики).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Street {
    pub decor: bool,
    pub holiday: bool,
}

impl Default for Street {
    fn default() -> Street {
        Street { decor: true, holiday: true }
    }
}

/// Основание вещи на земле, px.
pub struct Solid {
    pub left: f64,
    pub right: f64,
    pub top: f64,
    pub bottom: f64,
}

impl Solid {
    pub fn hits(&self, x: f64, y: f64, w: f64, h: f64) -> bool {
        x + w > self.left && x < self.right && y + h > self.top && y < self.bottom
    }
}

/// Ширина и глубина основания.
type Base = (f64, f64);
const PLANT: Base = (20.0, 10.0);
const SIGN: Base = (26.0, 10.0);
const LAMP: Base = (12.0, 8.0);
const FIR: Base = (28.0, 14.0);
const BIG_FIR: Base = (44.0, 20.0);
const SNOWMAN: Base = (36.0, 14.0);
const BENCH: Base = (60.0, 18.0);
const GIFTS: Base = (52.0, 20.0);
const CANDY_CANE: Base = (12.0, 8.0);
const BOARD: Base = (148.0, 10.0);
const PARKING_SIGN: Base = (10.0, 8.0);

/// Основание, клетка и сдвиг по X.
type Thing = (Base, i32, i32, f64);

/// Под Новый год на месте растений — ёлки.
const PLANTS: [Thing; 2] = [(PLANT, 20, 3, 0.0), (PLANT, 20, 11, 0.0)];
const DECOR: [Thing; 4] = [(SIGN, 20, 6, 0.0), (LAMP, 21, 2, 8.0), (LAMP, 21, 7, 8.0), (LAMP, 21, 12, 8.0)];
const HOLIDAY: [Thing; 14] = [
    (FIR, 20, 3, 0.0),
    (FIR, 20, 11, 0.0),
    (LAMP, 27, 3, 0.0),
    (LAMP, 35, 3, 0.0),
    (FIR, 28, 1, 4.0),
    (FIR, 34, 1, 4.0),
    (SNOWMAN, 28, 5, 4.0),
    (BENCH, 34, 5, 2.0),
    (GIFTS, 30, 6, -14.0),
    (GIFTS, 32, 6, 16.0),
    (CANDY_CANE, 28, 8, 8.0),
    (CANDY_CANE, 34, 8, -8.0),
    (BIG_FIR, 31, 6, 0.0),
    (BOARD, 31, 8, 0.0),
];
/// Стоят, пока парковка не открыта.
const BEFORE_PARKING: [Thing; 3] = [(FIR, 28, 11, 0.0), (FIR, 34, 10, 0.0), (FIR, 32, 12, 8.0)];
const PARKING: [Thing; 1] = [(PARKING_SIGN, 27, 8, -4.0)];

/// Нижний край вещи — чуть выше нижнего края клетки.
const GROUND_INSET: f64 = 2.0;

/// Сквозь что не пройти: только то, что игрок видит при своих настройках.
pub fn solids(map: &TileMap, shown: Street, parking: bool) -> Vec<Solid> {
    let groups: [(bool, &[Thing]); 5] = [
        (shown.decor && !shown.holiday, &PLANTS),
        (shown.decor, &DECOR),
        (shown.holiday, &HOLIDAY),
        (shown.holiday && !parking, &BEFORE_PARKING),
        (parking, &PARKING),
    ];
    let things = groups.into_iter().filter(|(on, _)| *on).flat_map(|(_, things)| things);
    things
        .filter(|(_, col, row, _)| !map.is_blocked(tile(*col, *row)))
        .map(|&((w, h), col, row, dx)| {
            let left = (f64::from(col) + 0.5) * TILE + dx - w / 2.0;
            let bottom = f64::from(row + 1) * TILE - GROUND_INSET;
            Solid { left, right: left + w, top: bottom - h, bottom }
        })
        .collect()
}

/// Покупатели и сотрудники обходят вещи на тротуаре; если рядом стоит оборудование — идут как раньше.
pub fn taken(map: &TileMap, t: Tile) -> bool {
    t.col == 20 && matches!(t.row, 3 | 6 | 11) && !map.is_blocked(tile(21, t.row))
}
