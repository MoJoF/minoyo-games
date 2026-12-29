//! Прямоугольник пикселей в памяти. Что значат байты, решает [`crate::ColorMode`].

use crate::color::Pixel;
use crate::Rect;

/// Пиксели строками сверху вниз, без промежутков между строками.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Pixels {
    width: u32,
    height: u32,
    bytes_per_pixel: usize,
    bytes: Vec<u8>,
}

impl Pixels {
    /// Прямоугольник, залитый одним пикселем `blank`; его длина и есть число байт на пиксель.
    pub fn filled(width: u32, height: u32, blank: &[u8]) -> Self {
        let count = width as usize * height as usize;
        Pixels { width, height, bytes_per_pixel: blank.len(), bytes: blank.repeat(count) }
    }

    /// Готовые байты строками сверху вниз. None, если их не столько, сколько нужно, или прямоугольник пуст.
    pub fn from_bytes(width: u32, height: u32, bytes_per_pixel: usize, bytes: Vec<u8>) -> Option<Self> {
        let expected = u64::from(width) * u64::from(height) * bytes_per_pixel as u64;
        (expected > 0 && bytes.len() as u64 == expected).then_some(Pixels { width, height, bytes_per_pixel, bytes })
    }

    /// Самый маленький прямоугольник со всеми непрозрачными пикселями RGBA; None, если их нет.
    pub(crate) fn drawn(&self) -> Option<Rect> {
        crate::execute::bounds(Rect::new(0, 0, self.width, self.height), |x, y| self.at(x as u32, y as u32)[3] > 0)
    }

    /// Меняет каждый пиксель RGBA.
    pub(crate) fn each(&mut self, change: impl Fn(crate::Rgba) -> crate::Rgba) {
        for pixel in self.bytes.as_chunks_mut::<4>().0 {
            *pixel = change(*pixel);
        }
    }

    pub fn width(&self) -> u32 {
        self.width
    }

    pub fn height(&self) -> u32 {
        self.height
    }

    pub fn bytes(&self) -> &[u8] {
        &self.bytes
    }

    /// Байты пикселя. Координаты внутри прямоугольника.
    pub fn at(&self, x: u32, y: u32) -> &[u8] {
        let start = self.offset(x, y);
        &self.bytes[start..start + self.bytes_per_pixel]
    }

    /// Пиксель вместе с дополнением до четырёх байт. Координаты внутри прямоугольника.
    pub(crate) fn pixel(&self, x: u32, y: u32) -> Pixel {
        match *self.at(x, y) {
            [r, g, b, a] => [r, g, b, a],
            [index] => [index, 0, 0, 0],
            _ => unreachable!("в пикселе один байт или четыре"),
        }
    }

    pub(crate) fn set(&mut self, x: u32, y: u32, value: Pixel) {
        let start = self.offset(x, y);
        self.bytes[start..start + self.bytes_per_pixel].copy_from_slice(&value[..self.bytes_per_pixel]);
    }

    /// Копия области, строка за строкой. Область целиком внутри.
    pub fn read(&self, area: Rect) -> Vec<u8> {
        let row = area.width as usize * self.bytes_per_pixel;
        let mut out = Vec::with_capacity(row * area.height as usize);
        for y in 0..area.height {
            let start = self.offset(area.x as u32, area.y as u32 + y);
            out.extend_from_slice(&self.bytes[start..start + row]);
        }
        out
    }

    /// Меняет область местами с `other` (того же размера). Второй такой же вызов возвращает всё назад.
    pub(crate) fn swap(&mut self, area: Rect, other: &mut [u8]) {
        let row = area.width as usize * self.bytes_per_pixel;
        for (y, line) in other.chunks_exact_mut(row).enumerate() {
            let start = self.offset(area.x as u32, area.y as u32 + y as u32);
            self.bytes[start..start + row].swap_with_slice(line);
        }
    }

    fn offset(&self, x: u32, y: u32) -> usize {
        (y as usize * self.width as usize + x as usize) * self.bytes_per_pixel
    }
}
