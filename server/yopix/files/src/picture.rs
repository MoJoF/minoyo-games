//! Картинка RGBA в памяти и простые действия с ней.

use yopix_core::{Error, Rect};

use crate::FileError;

/// Больше этого пикселей в одной готовой картинке не бывает.
const MAX_PIXELS: u64 = 64 << 20;
/// Наибольшая сторона: дальше картинку не открывает часть игровых движков и видеокарт.
pub const MAX_SIDE: u32 = 16_384;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Picture {
    pub width: u32,
    pub height: u32,
    pub bytes: Vec<u8>,
}

impl Picture {
    pub fn empty(width: u32, height: u32) -> Result<Self, FileError> {
        let pixels = u64::from(width) * u64::from(height);
        if width.max(height) > MAX_SIDE {
            return Err(Error::Limit { what: "сторона картинки", max: u64::from(MAX_SIDE) }.into());
        }
        if pixels > MAX_PIXELS {
            return Err(Error::Limit { what: "пиксели картинки", max: MAX_PIXELS }.into());
        }
        Ok(Picture { width, height, bytes: vec![0; pixels as usize * 4] })
    }

    pub fn pixels(&self) -> &[[u8; 4]] {
        self.bytes.as_chunks().0
    }

    fn at(&self, x: u32, y: u32) -> usize {
        (y as usize * self.width as usize + x as usize) * 4
    }

    /// Увеличивает в целое число раз. Пиксели остаются квадратами.
    pub fn scaled(self, scale: u32) -> Result<Self, FileError> {
        if scale == 1 {
            return Ok(self);
        }
        let side = |length: u32| length.saturating_mul(scale);
        let mut big = Picture::empty(side(self.width), side(self.height))?;
        let row = big.width as usize * 4;
        for y in 0..self.height {
            let source = &self.pixels()[self.at(0, y) / 4..][..self.width as usize];
            let line: Vec<u8> = source.iter().flat_map(|pixel| pixel.repeat(scale as usize)).collect();
            for copy in 0..scale {
                let start = (y * scale + copy) as usize * row;
                big.bytes[start..start + row].copy_from_slice(&line);
            }
        }
        Ok(big)
    }

    /// Кладёт сюда часть `area` другой картинки левым верхним углом в (x, y). Всё должно поместиться.
    pub fn paste(&mut self, from: &Picture, area: Rect, x: u32, y: u32) {
        let row = area.width as usize * 4;
        for line in 0..area.height {
            let (source, target) = (from.at(area.x as u32, area.y as u32 + line), self.at(x, y + line));
            self.bytes[target..target + row].copy_from_slice(&from.bytes[source..source + row]);
        }
    }

    /// Пиксели части `area`, строка за строкой.
    pub fn cut(&self, area: Rect) -> Vec<u8> {
        let row = |line: u32| { let start = self.at(area.x as u32, area.y as u32 + line); &self.bytes[start..start + area.width as usize * 4] };
        (0..area.height).flat_map(row).copied().collect()
    }

    /// Самый маленький прямоугольник со всеми непрозрачными пикселями; None, если картинка пуста.
    pub fn drawn(&self) -> Option<Rect> {
        let mut found: Option<(u32, u32, u32, u32)> = None;
        for (index, _) in self.pixels().iter().enumerate().filter(|(_, pixel)| pixel[3] > 0) {
            let (x, y) = (index as u32 % self.width, index as u32 / self.width);
            let (left, top, right, bottom) = found.unwrap_or((x, y, x, y));
            found = Some((left.min(x), top.min(y), right.max(x), bottom.max(y)));
        }
        found.map(|(left, top, right, bottom)| Rect::new(left as i32, top as i32, right - left + 1, bottom - top + 1))
    }
}
