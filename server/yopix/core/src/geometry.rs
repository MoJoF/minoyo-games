//! Прямоугольники в пикселях.

use serde::{Deserialize, Serialize};

/// Прямоугольник: левый верхний угол и размер. Правый и нижний край в него не входят.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

impl Rect {
    pub fn new(x: i32, y: i32, width: u32, height: u32) -> Self {
        Rect { x, y, width, height }
    }

    /// Правый край. В i64, чтобы сумма не переполнилась ни при каких входных числах.
    pub fn right(&self) -> i64 {
        i64::from(self.x) + i64::from(self.width)
    }

    /// Нижний край.
    pub fn bottom(&self) -> i64 {
        i64::from(self.y) + i64::from(self.height)
    }

    pub fn area(&self) -> u64 {
        u64::from(self.width) * u64::from(self.height)
    }

    /// Общая часть двух прямоугольников; None, если её нет.
    pub fn intersect(&self, other: &Rect) -> Option<Rect> {
        let (x, y) = (self.x.max(other.x), self.y.max(other.y));
        let width = self.right().min(other.right()) - i64::from(x);
        let height = self.bottom().min(other.bottom()) - i64::from(y);
        (width > 0 && height > 0).then(|| Rect::new(x, y, width as u32, height as u32))
    }

    /// Наименьший прямоугольник, в который входят оба. Стороны в пределах u32 при координатах до `MAX_COORDINATE`.
    pub fn union(&self, other: &Rect) -> Rect {
        let (x, y) = (self.x.min(other.x), self.y.min(other.y));
        let width = self.right().max(other.right()) - i64::from(x);
        let height = self.bottom().max(other.bottom()) - i64::from(y);
        Rect::new(x, y, width as u32, height as u32)
    }

    pub fn contains(&self, other: &Rect) -> bool {
        other.x >= self.x && other.y >= self.y && other.right() <= self.right() && other.bottom() <= self.bottom()
    }

    /// Тот же прямоугольник относительно точки (x, y).
    pub fn relative_to(&self, x: i32, y: i32) -> Rect {
        Rect::new(self.x - x, self.y - y, self.width, self.height)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn intersect_and_union() {
        let a = Rect::new(0, 0, 4, 4);
        assert_eq!(a.intersect(&Rect::new(2, 3, 9, 9)), Some(Rect::new(2, 3, 2, 1)));
        assert_eq!(a.intersect(&Rect::new(4, 0, 1, 1)), None, "соседние не пересекаются");
        assert_eq!(a.union(&Rect::new(-2, 5, 1, 1)), Rect::new(-2, 0, 6, 6));
        assert!(a.contains(&a) && !a.contains(&Rect::new(1, 1, 4, 1)));
    }

    #[test]
    fn extreme_numbers_do_not_overflow() {
        let huge = Rect::new(i32::MAX, i32::MIN, u32::MAX, u32::MAX);
        assert_eq!(huge.intersect(&Rect::new(0, 0, 8, 8)), None);
        assert!(!Rect::new(0, 0, 8, 8).contains(&huge));
    }
}
