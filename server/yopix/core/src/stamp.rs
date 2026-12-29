//! Поднятый кусок картинки: его отражают, растягивают, поворачивают и кладут обратно.

use crate::color::Pixel;
use crate::command::Place;
use crate::mask::{cells, Mask};
use crate::Rect;

/// Синусы целых градусов от 0 до 90, умноженные на 65536. Таблица, а не `f64::sin`: сервер и браузер обязаны совпасть.
#[rustfmt::skip]
const SINES: [i64; 91] = [
    0, 1144, 2287, 3430, 4572, 5712, 6850, 7987, 9121, 10252, 11380, 12505, 13626,
    14742, 15855, 16962, 18064, 19161, 20252, 21336, 22415, 23486, 24550, 25607, 26656, 27697,
    28729, 29753, 30767, 31772, 32768, 33754, 34729, 35693, 36647, 37590, 38521, 39441, 40348,
    41243, 42126, 42995, 43852, 44695, 45525, 46341, 47143, 47930, 48703, 49461, 50203, 50931,
    51643, 52339, 53020, 53684, 54332, 54963, 55578, 56175, 56756, 57319, 57865, 58393, 58903,
    59396, 59870, 60326, 60764, 61183, 61584, 61966, 62328, 62672, 62997, 63303, 63589, 63856,
    64104, 64332, 64540, 64729, 64898, 65048, 65177, 65287, 65376, 65446, 65496, 65526, 65536,
];
const UNIT: i64 = 65_536;

/// Во сколько раз увеличивают картинку перед плавным поворотом.
pub(crate) const SMOOTH: u32 = 8;

/// Кусок картинки: где нет пикселя, там None.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Stamp {
    pub rect: Rect,
    pub cells: Vec<Option<Pixel>>,
}

impl Stamp {
    pub fn new(rect: Rect, value: impl Fn(i32, i32) -> Option<Pixel>) -> Self {
        Stamp { rect, cells: cells(rect).map(|(x, y)| value(x, y)).collect() }
    }

    /// Пиксель в координатах холста, внутри `rect`.
    pub fn at(&self, x: i32, y: i32) -> Option<Pixel> {
        self.cells[(y - self.rect.y) as usize * self.rect.width as usize + (x - self.rect.x) as usize]
    }

    /// Ставит пиксель внутри `rect`.
    pub fn set(&mut self, x: i32, y: i32, value: Pixel) {
        self.cells[(y - self.rect.y) as usize * self.rect.width as usize + (x - self.rect.x) as usize] = Some(value);
    }

    /// Какие пиксели холста закрывает кусок.
    pub fn mask(&self, canvas: Rect) -> Mask {
        Mask::new(canvas, |x, y| self.rect.contains(&Rect::new(x, y, 1, 1)) && self.at(x, y).is_some())
    }

    /// Выполняет `place` по порядку: отражение, размер, поворот, сдвиг. Середина куска остаётся на месте.
    pub fn placed(self, place: &Place) -> Stamp {
        let Rect { width, height, .. } = self.rect;
        let (new_width, new_height) = (place.width.unwrap_or(width), place.height.unwrap_or(height));
        let source = |at: u32, new: u32, old: u32, flip: bool| {
            let found = ((2 * u64::from(at) + 1) * u64::from(old) / (2 * u64::from(new))) as u32;
            if flip { old - 1 - found } else { found }
        };
        let sized = if (new_width, new_height) == (width, height) && !place.flip_x && !place.flip_y {
            self
        } else {
            // Размер меняется от левого верхнего угла: так тянут рамку за правый нижний.
            let rect = Rect::new(self.rect.x, self.rect.y, new_width, new_height);
            Stamp {
                rect,
                cells: (0..new_height)
                    .flat_map(|y| (0..new_width).map(move |x| (x, y)))
                    .map(|(x, y)| self.cells[(source(y, new_height, height, place.flip_y) * width + source(x, new_width, width, place.flip_x)) as usize])
                    .collect(),
            }
        };
        let mut turned = sized.turned(place.angle.rem_euclid(360) as u32, place.smooth);
        (turned.rect.x, turned.rect.y) = (turned.rect.x + place.dx, turned.rect.y + place.dy);
        turned
    }

    /// Поворот вокруг середины по часовой стрелке. Прямые углы без потерь, остальные выбирают ближайший пиксель.
    fn turned(self, angle: u32, smooth: bool) -> Stamp {
        let Rect { x, y, width, height } = self.rect;
        // Деление с отбрасыванием дроби: четыре поворота на 90° возвращают кусок ровно на место.
        let centered = |w: u32, h: u32| Rect::new(x + (width as i32 - w as i32) / 2, y + (height as i32 - h as i32) / 2, w, h);
        let cell = |x: u32, y: u32| self.cells[(y * width + x) as usize];
        match angle {
            0 => self,
            90 => Stamp { rect: centered(height, width), cells: grid(height, width, |x, y| cell(y, height - 1 - x)) },
            180 => Stamp { rect: self.rect, cells: grid(width, height, |x, y| cell(width - 1 - x, height - 1 - y)) },
            270 => Stamp { rect: centered(height, width), cells: grid(height, width, |x, y| cell(width - 1 - y, x)) },
            _ => {
                let (sin, cos) = (sine(angle), sine(angle + 90));
                let (w, h) = (i64::from(width), i64::from(height));
                let side = |a: i64, b: i64| ((a + b) as u64).div_ceil(UNIT as u64) as u32;
                let (new_width, new_height) = (side(w * cos.abs(), h * sin.abs()), side(w * sin.abs(), h * cos.abs()));
                let scale = if smooth { SMOOTH } else { 1 };
                let mut large = Stamp { rect: Rect::new(0, 0, width, height), cells: self.cells };
                while large.rect.width < width * scale {
                    large = large.doubled();
                }
                let (large_width, large_height) = (w * i64::from(scale), h * i64::from(scale));
                let turned = grid(new_width, new_height, |x, y| {
                    // Середина нового пикселя относительно общей середины, в половинах пикселя.
                    let (dx, dy) = (2 * i64::from(x) + 1 - i64::from(new_width), 2 * i64::from(y) + 1 - i64::from(new_height));
                    let back = |turned: i64, side: i64| (turned * i64::from(scale) + side * UNIT).div_euclid(2 * UNIT);
                    let (from_x, from_y) = (back(dx * cos + dy * sin, large_width), back(dy * cos - dx * sin, large_height));
                    let inside = (0..large_width).contains(&from_x) && (0..large_height).contains(&from_y);
                    inside.then(|| large.cells[(from_y * large_width + from_x) as usize]).flatten()
                });
                Stamp { rect: centered(new_width, new_height), cells: turned }
            }
        }
    }

    /// Вдвое больше, со сглаженными ступеньками и без новых цветов (алгоритм Scale2x).
    fn doubled(&self) -> Stamp {
        let Rect { x, y, width, height } = self.rect;
        let near = |x: i64, y: i64| self.cells[(y.clamp(0, i64::from(height) - 1) * i64::from(width) + x.clamp(0, i64::from(width) - 1)) as usize];
        let cells = grid(width * 2, height * 2, |at_x, at_y| {
            let (cx, cy) = (i64::from(at_x / 2), i64::from(at_y / 2));
            let (side, up) = (if at_x % 2 == 0 { -1 } else { 1 }, if at_y % 2 == 0 { -1 } else { 1 });
            let (beside, above) = (near(cx + side, cy), near(cx, cy + up));
            if beside == above && above != near(cx - side, cy) && beside != near(cx, cy - up) { beside } else { near(cx, cy) }
        });
        Stamp { rect: Rect::new(x, y, width * 2, height * 2), cells }
    }
}

/// Синус угла от 0 до 449 градусов, умноженный на 65536.
fn sine(angle: u32) -> i64 {
    match angle % 360 {
        a @ 0..=90 => SINES[a as usize],
        a @ 91..=180 => SINES[180 - a as usize],
        a @ 181..=270 => -SINES[a as usize - 180],
        a => -SINES[360 - a as usize],
    }
}

fn grid(width: u32, height: u32, value: impl Fn(u32, u32) -> Option<Pixel>) -> Vec<Option<Pixel>> {
    (0..height).flat_map(|y| (0..width).map(move |x| (x, y))).map(|(x, y)| value(x, y)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stamp(rows: &[&str]) -> Stamp {
        let rect = Rect::new(10, 20, rows[0].len() as u32, rows.len() as u32);
        Stamp { rect, cells: rows.iter().flat_map(|r| r.bytes()).map(|b| (b != b'.').then_some([b, 0, 0, 0])).collect() }
    }

    fn rows(stamp: &Stamp) -> Vec<String> {
        stamp.cells.chunks(stamp.rect.width as usize).map(|row| row.iter().map(|c| c.map_or('.', |p| p[0] as char)).collect()).collect()
    }

    fn with(change: impl Fn(&mut Place)) -> Vec<String> {
        let mut place = Place::default();
        change(&mut place);
        rows(&stamp(&["abc", "d.."]).placed(&place))
    }

    #[test]
    fn flips_turns_and_sizes() {
        assert_eq!(with(|p| p.flip_x = true), ["cba", "..d"]);
        assert_eq!(with(|p| p.flip_y = true), ["d..", "abc"]);
        assert_eq!(with(|p| p.angle = 90), ["da", ".b", ".c"]);
        assert_eq!(with(|p| p.angle = -90), ["c.", "b.", "ad"]);
        assert_eq!(with(|p| p.angle = 540), ["..d", "cba"]);
        assert_eq!(with(|p| (p.width, p.height) = (Some(6), Some(1))), ["aabbcc"].map(|_| "dd....".to_string()));
        assert_eq!(with(|p| p.height = Some(4)), ["abc", "abc", "d..", "d.."]);
    }

    #[test]
    fn four_quarters_return_home() {
        let start = stamp(&["abc", "d.."]);
        let quarter = Place { angle: 90, ..Place::default() };
        let end = (0..4).fold(start.clone(), |s, _| s.placed(&quarter));
        assert_eq!(end, start);
        assert_eq!(start.clone().placed(&Place { dx: -3, dy: 4, ..Place::default() }).rect, Rect::new(7, 24, 3, 2));
    }

    #[test]
    fn slanted_turn_keeps_colors_and_area() {
        let square = Stamp { rect: Rect::new(0, 0, 20, 20), cells: vec![Some([7; 4]); 400] };
        for smooth in [false, true] {
            for angle in [1, 30, 45, 133, 271] {
                let turned = square.clone().placed(&Place { angle, smooth, ..Place::default() });
                let filled = turned.cells.iter().flatten().count();
                assert!((370..=430).contains(&filled), "{angle}° {smooth}: {filled}");
                assert!(turned.cells.iter().flatten().all(|&p| p == [7; 4]));
            }
        }
    }

    #[test]
    fn sines() {
        assert_eq!([0, 30, 90, 180, 210, 270, 360, 449].map(sine), [0, 32_768, 65_536, 0, -32_768, -65_536, 0, SINES[89]]);
    }
}
