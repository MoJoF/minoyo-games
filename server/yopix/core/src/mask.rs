//! Растеризация фигур. Фигура сначала превращается в маску, потом маска красится один раз:
//! полупрозрачный мазок не темнеет там, где он пересёк сам себя.

use crate::Rect;

/// Какие пиксели холста закрывает фигура.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Mask {
    rect: Rect,
    bits: Vec<bool>,
}

impl Mask {
    /// Прямоугольник, вне которого маска пуста.
    pub fn rect(&self) -> Rect {
        self.rect
    }

    /// Закрыт ли пиксель. Координаты холста, внутри `rect`.
    pub fn covers(&self, x: i32, y: i32) -> bool {
        self.bits[self.offset(x, y)]
    }

    /// Ломаная через точки по порядку; одна точка даёт один пиксель. None, если на холст `clip` ничего не попало.
    pub fn path(points: &[[i32; 2]], closed: bool, clip: Rect) -> Option<Mask> {
        let bounds = points.iter().map(|&[x, y]| Rect::new(x, y, 1, 1)).reduce(|a, b| a.union(&b))?;
        let mut mask = Mask::empty(bounds.intersect(&clip)?);
        let (first, last) = (*points.first()?, *points.last()?);
        mask.line(first, first);   // одна точка тоже линия
        for pair in points.windows(2) {
            mask.line(pair[0], pair[1]);
        }
        if closed {
            mask.line(last, first);
        }
        mask.bits.contains(&true).then_some(mask)
    }

    /// Прямоугольник, залитый или контуром в один пиксель. None, если на холст `clip` ничего не попало.
    pub fn rectangle(shape: Rect, filled: bool, clip: Rect) -> Option<Mask> {
        let mut mask = Mask::empty(shape.intersect(&clip)?);
        let rect = mask.rect;
        for (bit, (x, y)) in mask.bits.iter_mut().zip(cells(rect)) {
            let edge = x == shape.x || y == shape.y || i64::from(x) + 1 == shape.right() || i64::from(y) + 1 == shape.bottom();
            *bit = filled || edge;
        }
        mask.bits.contains(&true).then_some(mask)
    }

    fn empty(rect: Rect) -> Mask {
        Mask { rect, bits: vec![false; rect.area() as usize] }
    }

    /// Отрезок по алгоритму Брезенхэма, оба конца включены. Что не попало в `rect`, пропускается.
    fn line(&mut self, [mut x, mut y]: [i32; 2], [to_x, to_y]: [i32; 2]) {
        let (dx, dy) = ((to_x - x).abs(), -(to_y - y).abs());
        let (step_x, step_y) = ((to_x - x).signum(), (to_y - y).signum());
        let mut error = dx + dy;
        loop {
            if self.rect.contains(&Rect::new(x, y, 1, 1)) {
                let at = self.offset(x, y);
                self.bits[at] = true;
            }
            if x == to_x && y == to_y {
                return;
            }
            let doubled = 2 * error;
            if doubled >= dy {
                error += dy;
                x += step_x;
            }
            if doubled <= dx {
                error += dx;
                y += step_y;
            }
        }
    }

    fn offset(&self, x: i32, y: i32) -> usize {
        (y - self.rect.y) as usize * self.rect.width as usize + (x - self.rect.x) as usize
    }
}

/// Сколько пикселей обойдёт растеризация ломаной: по этому числу пакет ограничивают по времени.
pub fn path_length(points: &[[i32; 2]], closed: bool) -> u64 {
    let length = |a: &[i32; 2], b: &[i32; 2]| u64::from(a[0].abs_diff(b[0]).max(a[1].abs_diff(b[1]))) + 1;
    let closing = match (closed, points.first(), points.last()) {
        (true, Some(first), Some(last)) => length(first, last),
        _ => 0,
    };
    points.windows(2).map(|pair| length(&pair[0], &pair[1])).sum::<u64>() + closing + 1
}

/// Все пиксели прямоугольника строками сверху вниз.
pub fn cells(rect: Rect) -> impl Iterator<Item = (i32, i32)> {
    (0..rect.height as i32).flat_map(move |y| (0..rect.width as i32).map(move |x| (rect.x + x, rect.y + y)))
}

#[cfg(test)]
mod tests {
    use super::*;

    const CANVAS: Rect = Rect { x: 0, y: 0, width: 6, height: 4 };

    fn draw(mask: Option<Mask>) -> Vec<String> {
        let covers = |x, y| mask.as_ref().is_some_and(|m| m.rect().contains(&Rect::new(x, y, 1, 1)) && m.covers(x, y));
        (0..4).map(|y| (0..6).map(|x| if covers(x, y) { '#' } else { '.' }).collect()).collect()
    }

    #[test]
    fn lines() {
        assert_eq!(draw(Mask::path(&[[0, 0], [5, 3]], false, CANVAS)), ["#.....", ".##...", "...##.", ".....#"]);
        assert_eq!(draw(Mask::path(&[[2, 1]], false, CANVAS)), ["......", "..#...", "......", "......"]);
        assert_eq!(draw(Mask::path(&[[0, 0], [3, 0], [3, 3]], false, CANVAS)), ["####..", "...#..", "...#..", "...#.."]);
        assert_eq!(draw(Mask::path(&[[0, 0], [3, 0], [3, 3]], true, CANVAS)), ["####..", ".#.#..", "..##..", "...#.."]);
    }

    #[test]
    fn rectangles() {
        assert_eq!(draw(Mask::rectangle(Rect::new(1, 0, 4, 3), false, CANVAS)), [".####.", ".#..#.", ".####.", "......"]);
        assert_eq!(draw(Mask::rectangle(Rect::new(4, 2, 9, 9), true, CANVAS)), ["......", "......", "....##", "....##"]);
        assert_eq!(draw(Mask::rectangle(Rect::new(-1, -1, 4, 4), false, CANVAS)), ["..#...", "..#...", "###...", "......"], "обрезан холстом");
    }

    #[test]
    fn nothing_on_canvas() {
        assert_eq!(Mask::path(&[], false, CANVAS), None);
        assert_eq!(Mask::path(&[[9, 9]], false, CANVAS), None);
        assert_eq!(Mask::path(&[[-9, 1], [1, -9]], false, CANVAS), None, "рамка задевает холст, сама линия нет");
        assert_eq!(Mask::rectangle(Rect::new(-1, -1, 9, 9), false, CANVAS), None, "контур целиком снаружи");
    }

    #[test]
    fn length_counts_work() {
        assert_eq!(path_length(&[[5, 5]], false), 1);
        assert_eq!(path_length(&[[0, 0], [9, 3]], false), 11);
        assert_eq!(path_length(&[[0, 0], [9, 3]], true), 21);
    }
}
