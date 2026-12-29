//! Дизеринг: узор из точек вместо промежуточного цвета.

use serde::Deserialize;

use crate::color::{nearest, Rgba};

/// Узор. Чем он крупнее, тем больше ступеней между двумя цветами.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Dither {
    /// Без узора: резкая граница.
    #[default]
    None,
    /// Клетка 2×2, на половине это шахматная доска.
    Bayer2,
    Bayer4,
    Bayer8,
    /// Горизонтальные полосы.
    Lines,
}

/// Во сколько частей делится доля цвета.
pub(crate) const STEPS: i64 = 64;

impl Dither {
    /// Порог пикселя от 0 до 63: пиксель закрашен, если доля цвета из 64 больше порога.
    pub(crate) fn threshold(self, x: i32, y: i32) -> i64 {
        let bayer = |bits: u32| {
            let (x, y) = (x as u32, y as u32);
            let value = (0..bits).fold(0, |value, i| value << 2 | ((x ^ y) >> i & 1) << 1 | (y >> i & 1));
            let size = 64 >> (2 * bits);
            i64::from(value * size + size / 2)
        };
        match self {
            Dither::None => STEPS / 2,
            Dither::Bayer2 => bayer(1),
            Dither::Bayer4 => bayer(2),
            Dither::Bayer8 => bayer(3),
            Dither::Lines => [8, 40, 24, 56][(y & 3) as usize],
        }
    }

    /// Номер цвета палитры для пикселя. Узор сдвигает цвет туда и сюда, `strength` это сила от 0 до 100.
    pub(crate) fn pick(self, palette: &[Rgba], transparent: Option<u8>, color: Rgba, strength: u8, [x, y]: [i32; 2]) -> Option<u8> {
        let shift = if self == Dither::None { 0 } else { (self.threshold(x, y) - STEPS / 2) * i64::from(strength.min(100)) / 50 };
        let moved = |channel: u8| (i64::from(channel) + shift).clamp(0, 255) as u8;
        nearest(palette, transparent, [moved(color[0]), moved(color[1]), moved(color[2]), color[3]])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn patterns_cover_their_share() {
        for pattern in [Dither::Bayer2, Dither::Bayer4, Dither::Bayer8, Dither::Lines] {
            for share in [0, 16, 32, 48, 64] {
                let covered = (0..64).filter(|i| share > pattern.threshold(i % 8, i / 8)).count() as i64;
                assert_eq!(covered, share, "{pattern:?}");
            }
        }
        let half: Vec<bool> = (0..4).map(|i| 32 > Dither::Bayer2.threshold(i % 2, i / 2)).collect();
        assert_eq!(half, [true, false, false, true], "половина это шахматная доска");
        assert_eq!(Dither::Bayer4.threshold(-1, -1), Dither::Bayer4.threshold(3, 3), "слева от начала узор тот же");
    }
}
