//! Повторение нарисованного: зеркала, повороты вокруг середины и рисование без шва.

use crate::color::Pixel;
use crate::mask::Mask;
use crate::stamp::Stamp;
use crate::Rect;

/// Перенос точки в точку: `[x, y] → [a·x + b·y + c, d·x + e·y + f]`, где a, b, d, e это 0, 1 или −1.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Turn([i32; 6]);

impl Turn {
    const STAY: Turn = Turn([1, 0, 0, 0, 1, 0]);

    fn apply(&self, [x, y]: [i32; 2]) -> [i32; 2] {
        let [a, b, c, d, e, f] = self.0;
        [a * x + b * y + c, d * x + e * y + f]
    }

    /// Сначала этот перенос, потом `next`.
    fn then(&self, next: Turn) -> Turn {
        let [c, f] = next.apply([self.0[2], self.0[5]]);
        let [a, d] = [next.0[0] * self.0[0] + next.0[1] * self.0[3], next.0[3] * self.0[0] + next.0[4] * self.0[3]];
        let [b, e] = [next.0[0] * self.0[1] + next.0[1] * self.0[4], next.0[3] * self.0[1] + next.0[4] * self.0[4]];
        Turn([a, b, c, d, e, f])
    }

    /// Обратный перенос: поворот и отражение обращаются простой перестановкой.
    fn back(&self) -> Turn {
        let [a, b, c, d, e, f] = self.0;
        Turn([a, d, -(a * c + d * f), b, e, -(b * c + e * f)])
    }

    fn rect(&self, rect: Rect) -> Rect {
        let [ax, ay] = self.apply([rect.x, rect.y]);
        let [bx, by] = self.apply([rect.right() as i32 - 1, rect.bottom() as i32 - 1]);
        Rect::new(ax.min(bx), ay.min(by), ax.abs_diff(bx) + 1, ay.abs_diff(by) + 1)
    }
}

/// Что повторять. Задаётся командами `mirror` и `tile` до конца пакета.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Symmetry {
    /// Оси: сумма координат двух зеркальных пикселей.
    pub x: Option<i32>,
    pub y: Option<i32>,
    /// Сколько раз повторить поворотом вокруг середины: 1, 2 или 4.
    pub turns: u8,
    /// Что ушло за край, появляется с другой стороны.
    pub tile: (bool, bool),
}

impl Symmetry {
    pub fn is_off(&self) -> bool {
        *self == Symmetry { turns: self.turns.min(1), ..Symmetry::default() }
    }

    /// Часть плоскости, откуда нарисованное может попасть на холст.
    pub fn reach(&self, canvas: Rect) -> Rect {
        self.all(canvas).iter().map(|turn| turn.back().rect(canvas)).fold(canvas, |area, rect| area.union(&rect))
    }

    /// Все переносы, первый оставляет точку на месте.
    fn all(&self, canvas: Rect) -> Vec<Turn> {
        let mut all = vec![Turn::STAY];
        let mut add = |more: &[Turn]| {
            let old = all.clone();
            all.extend(more.iter().flat_map(|next| old.iter().map(move |turn| turn.then(*next))));
        };
        let center = [self.x.unwrap_or(canvas.width as i32 - 1), self.y.unwrap_or(canvas.height as i32 - 1)];
        if let Some(sum) = self.x {
            add(&[Turn([-1, 0, sum, 0, 1, 0])]);
        }
        if let Some(sum) = self.y {
            add(&[Turn([1, 0, 0, 0, -1, sum])]);
        }
        let half = Turn([-1, 0, center[0], 0, -1, center[1]]);
        if self.turns >= 2 {
            add(&[half]);
        }
        if self.turns >= 4 {
            let [sum, gap] = [(center[0] + center[1]).div_euclid(2), (center[1] - center[0]).div_euclid(2)];
            add(&[Turn([0, -1, sum, 1, 0, gap])]);
        }
        let (width, height) = (canvas.width as i32, canvas.height as i32);
        if self.tile.0 {
            add(&[Turn([1, 0, width, 0, 1, 0]), Turn([1, 0, -width, 0, 1, 0])]);
        }
        if self.tile.1 {
            add(&[Turn([1, 0, 0, 0, 1, height]), Turn([1, 0, 0, 0, 1, -height])]);
        }
        let mut unique: Vec<Turn> = Vec::with_capacity(all.len());
        all.into_iter().for_each(|turn| if !unique.contains(&turn) { unique.push(turn) });
        unique
    }

    /// Куда на холсте попадёт прямоугольник и откуда брать каждую точку.
    fn plan(&self, rect: Rect, canvas: Rect) -> Option<(Rect, Vec<Turn>)> {
        let landed: Vec<(Rect, Turn)> = self.all(canvas).into_iter().filter_map(|turn| turn.rect(rect).intersect(&canvas).map(|area| (area, turn.back()))).collect();
        let area = landed.iter().map(|(area, _)| *area).reduce(|a, b| a.union(&b))?;
        Some((area, landed.into_iter().map(|(_, back)| back).collect()))
    }

    /// Маска вместе со всеми повторами, обрезанная холстом.
    pub fn mask(&self, mask: Mask, canvas: Rect) -> Option<Mask> {
        if self.is_off() {
            return Some(mask);
        }
        let (area, sources) = self.plan(mask.rect(), canvas)?;
        Some(Mask::new(area, |x, y| sources.iter().any(|turn| { let [x, y] = turn.apply([x, y]); mask.covers(x, y) })))
    }

    /// Картинка вместе со всеми повторами. Где повторы пересекаются, сверху первый.
    pub fn stamp(&self, stamp: Stamp, canvas: Rect) -> Option<Stamp> {
        if self.is_off() {
            return Some(stamp);
        }
        let (area, sources) = self.plan(stamp.rect, canvas)?;
        let find = |x: i32, y: i32| -> Option<Pixel> {
            sources.iter().map(|turn| turn.apply([x, y])).filter(|&[x, y]| stamp.rect.contains(&Rect::new(x, y, 1, 1))).find_map(|[x, y]| stamp.at(x, y))
        };
        Some(Stamp::new(area, find))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mask::cells;

    const CANVAS: Rect = Rect { x: 0, y: 0, width: 6, height: 6 };

    fn draw(symmetry: Symmetry, points: &[[i32; 2]]) -> Vec<String> {
        let bounds = points.iter().map(|&[x, y]| Rect::new(x, y, 1, 1)).reduce(|a, b| a.union(&b)).unwrap();
        let mask = symmetry.mask(Mask::new(bounds, |x, y| points.contains(&[x, y])), CANVAS);
        (0..6).map(|y| (0..6).map(|x| if mask.as_ref().is_some_and(|m| m.covers(x, y)) { '#' } else { '.' }).collect()).collect()
    }

    #[test]
    fn mirrors_and_turns() {
        let one = [[1, 0]];
        assert_eq!(draw(Symmetry { x: Some(5), ..Default::default() }, &one)[0], ".#..#.");
        assert_eq!(draw(Symmetry { y: Some(5), ..Default::default() }, &one)[5], ".#....");
        assert_eq!(draw(Symmetry { turns: 2, ..Default::default() }, &one)[5], "....#.");
        assert_eq!(draw(Symmetry { turns: 4, ..Default::default() }, &one), [".#....", ".....#", "......", "......", "#.....", "....#."]);
        let full = draw(Symmetry { x: Some(5), y: Some(5), turns: 4, ..Default::default() }, &one);
        assert_eq!(full, [".#..#.", "#....#", "......", "......", "#....#", ".#..#."]);
    }

    #[test]
    fn seamless() {
        let both = Symmetry { tile: (true, true), ..Default::default() };
        assert_eq!(draw(both, &[[5, 5], [6, 5], [6, 6]]), ["#.....", "......", "......", "......", "......", "#....#"]);
        assert_eq!(draw(Symmetry { tile: (true, false), ..both }, &[[-1, 6]]), ["......"; 6], "по вертикали не повторяется");
        assert_eq!(both.reach(CANVAS), Rect::new(-6, -6, 18, 18));
    }

    #[test]
    fn back_undoes_turn() {
        let all = Symmetry { x: Some(5), y: Some(4), turns: 4, tile: (true, true) }.all(CANVAS);
        assert_eq!(all[0], Turn::STAY);
        for turn in all {
            assert!(cells(CANVAS).all(|(x, y)| turn.back().apply(turn.apply([x, y])) == [x, y]), "{turn:?}");
        }
    }
}
