//! Режимы наложения слоёв. Формулы из W3C Compositing and Blending, но в целых числах.

use serde::{Deserialize, Serialize};

use crate::color::{over, scale, Rgba};

/// Как цвет слоя смешивается с тем, что под ним.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Blend {
    #[default]
    Normal,
    Multiply,
    Screen,
    Overlay,
    Darken,
    Lighten,
    ColorDodge,
    ColorBurn,
    HardLight,
    SoftLight,
    Difference,
    Exclusion,
    Hue,
    Saturation,
    Color,
    Luminosity,
    Addition,
    Subtract,
    Divide,
}

/// Накладывает `top` на `bottom` в режиме `mode`. Над пустотой любой режим это обычный цвет.
pub(crate) fn blend(mode: Blend, bottom: Rgba, top: Rgba) -> Rgba {
    if mode == Blend::Normal || bottom[3] == 0 || top[3] == 0 {
        return over(bottom, top);
    }
    let (below, above) = ([bottom[0], bottom[1], bottom[2]], [top[0], top[1], top[2]]);
    let mixed = mix(mode, below, above);
    // Чем прозрачнее нижний цвет, тем меньше он влияет.
    let part = |i: usize| ((u32::from(above[i]) * u32::from(255 - bottom[3]) + u32::from(mixed[i]) * u32::from(bottom[3]) + 127) / 255) as u8;
    over(bottom, [part(0), part(1), part(2), top[3]])
}

fn mix(mode: Blend, below: [u8; 3], above: [u8; 3]) -> [u8; 3] {
    let each = |f: fn(u8, u8) -> u8| [f(below[0], above[0]), f(below[1], above[1]), f(below[2], above[2])];
    match mode {
        Blend::Normal => above,
        Blend::Multiply => each(scale),
        Blend::Screen => each(screen),
        Blend::Overlay => each(|b, s| hard_light(s, b)),
        Blend::Darken => each(u8::min),
        Blend::Lighten => each(u8::max),
        Blend::ColorDodge => each(|b, s| if b == 0 { 0 } else { ratio(b, 255 - s) }),
        Blend::ColorBurn => each(|b, s| if b == 255 { 255 } else { 255 - ratio(255 - b, s) }),
        Blend::HardLight => each(hard_light),
        Blend::SoftLight => each(soft_light),
        Blend::Difference => each(u8::abs_diff),
        Blend::Exclusion => each(|b, s| (u16::from(b) + u16::from(s) - 2 * u16::from(scale(b, s))).min(255) as u8),
        Blend::Addition => each(u8::saturating_add),
        Blend::Subtract => each(u8::saturating_sub),
        Blend::Divide => each(|b, s| if b == 0 { 0 } else { ratio(b, s) }),
        Blend::Hue => with_light(with_spread(wide(above), spread(wide(below))), light(wide(below))),
        Blend::Saturation => with_light(with_spread(wide(below), spread(wide(above))), light(wide(below))),
        Blend::Color => with_light(wide(above), light(wide(below))),
        Blend::Luminosity => with_light(wide(below), light(wide(above))),
    }
}

/// a / b, где 255 это единица; не больше единицы.
fn ratio(a: u8, b: u8) -> u8 {
    if a >= b { 255 } else { ((u32::from(a) * 255 + u32::from(b) / 2) / u32::from(b)) as u8 }
}

fn screen(b: u8, s: u8) -> u8 {
    (u16::from(b) + u16::from(s) - u16::from(scale(b, s))) as u8
}

fn hard_light(b: u8, s: u8) -> u8 {
    if s < 128 { scale(b, 2 * s) } else { screen(b, (2 * u16::from(s) - 255) as u8) }
}

fn soft_light(b: u8, s: u8) -> u8 {
    let (b, s) = (i64::from(b), i64::from(s));
    // Доли от 255³ и 255: дробь появляется один раз, в самом конце.
    const ONE: i64 = 255;
    let value = if 2 * s <= ONE {
        b * ONE * ONE - (ONE - 2 * s) * b * (ONE - b)
    } else {
        let curve = if 4 * b <= ONE { ((16 * b - 12 * ONE) * b + 4 * ONE * ONE) * b / ONE } else { ((b * ONE * ONE * ONE) as u64).isqrt() as i64 };
        b * ONE * ONE + (2 * s - ONE) * (curve - b * ONE)
    };
    ((value + ONE * ONE / 2) / (ONE * ONE)).clamp(0, 255) as u8
}

fn wide(color: [u8; 3]) -> [i32; 3] {
    color.map(i32::from)
}

/// Светлота, как её видит глаз.
fn light([r, g, b]: [i32; 3]) -> i32 {
    (30 * r + 59 * g + 11 * b + 50).div_euclid(100)
}

fn spread(color: [i32; 3]) -> i32 {
    color.iter().max().unwrap_or(&0) - color.iter().min().unwrap_or(&0)
}

fn with_spread(color: [i32; 3], wanted: i32) -> [i32; 3] {
    let (low, range) = (*color.iter().min().unwrap_or(&0), spread(color));
    color.map(|c| if range == 0 { 0 } else { ((c - low) * wanted + range / 2) / range })
}

/// Тот же оттенок с другой светлотой. Что вышло за пределы, подтягивается к серому, а не обрезается.
fn with_light(color: [i32; 3], wanted: i32) -> [u8; 3] {
    let shift = wanted - light(color);
    let mut out = color.map(|c| c + shift);
    let middle = light(out);
    let (low, high) = (*out.iter().min().unwrap_or(&0), *out.iter().max().unwrap_or(&0));
    if low < 0 && middle > low {
        out = out.map(|c| middle + (c - middle) * middle / (middle - low));
    }
    if high > 255 && high > middle {
        out = out.map(|c| middle + (c - middle) * (255 - middle) / (high - middle));
    }
    out.map(|c| c.clamp(0, 255) as u8)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ALL: [Blend; 19] = [
        Blend::Normal, Blend::Multiply, Blend::Screen, Blend::Overlay, Blend::Darken, Blend::Lighten, Blend::ColorDodge, Blend::ColorBurn, Blend::HardLight, Blend::SoftLight,
        Blend::Difference, Blend::Exclusion, Blend::Hue, Blend::Saturation, Blend::Color, Blend::Luminosity, Blend::Addition, Blend::Subtract, Blend::Divide,
    ];

    #[test]
    fn known_values() {
        let on = |mode, b: u8, s: u8| blend(mode, [b, b, b, 255], [s, s, s, 255])[0];
        assert_eq!((on(Blend::Multiply, 200, 128), on(Blend::Multiply, 77, 255), on(Blend::Multiply, 77, 0)), (100, 77, 0));
        assert_eq!((on(Blend::Screen, 200, 0), on(Blend::Screen, 100, 100)), (200, 161));
        assert_eq!((on(Blend::Overlay, 64, 128), on(Blend::HardLight, 128, 64)), (64, 64));
        assert_eq!((on(Blend::ColorDodge, 100, 128), on(Blend::ColorBurn, 100, 128), on(Blend::ColorBurn, 255, 0)), (201, 0, 255));
        assert_eq!((on(Blend::Difference, 10, 200), on(Blend::Addition, 200, 100), on(Blend::Subtract, 100, 200), on(Blend::Divide, 100, 200)), (190, 255, 0, 128));
        // Мягкий свет по формуле W3C в дробях.
        for (b, s) in [(10u8, 200u8), (64, 90), (128, 128), (200, 250), (30, 255), (255, 0), (0, 255)] {
            let (x, y) = (f64::from(b) / 255.0, f64::from(s) / 255.0);
            let d = if x <= 0.25 { ((16.0 * x - 12.0) * x + 4.0) * x } else { x.sqrt() };
            let wanted = if y <= 0.5 { x - (1.0 - 2.0 * y) * x * (1.0 - x) } else { x + (2.0 * y - 1.0) * (d - x) };
            assert!((f64::from(on(Blend::SoftLight, b, s)) - wanted * 255.0).abs() <= 1.0, "{b} {s}");
        }
        // Режим «цвет» берёт оттенок у верхнего и светлоту у нижнего.
        let painted = blend(Blend::Color, [120, 120, 120, 255], [255, 0, 0, 255]);
        assert!(painted[0] > painted[1] && (light(wide([painted[0], painted[1], painted[2]])) - 120).abs() <= 2, "{painted:?}");
    }

    #[test]
    fn every_mode_is_calm() {
        for mode in ALL {
            assert_eq!(blend(mode, [0; 4], [10, 20, 30, 40]), [10, 20, 30, 40], "{mode:?} над пустотой");
            assert_eq!(blend(mode, [10, 20, 30, 40], [0; 4]), [10, 20, 30, 40], "{mode:?}: прозрачный сверху");
            for b in (0..=255u8).step_by(15) {
                for s in (0..=255u8).step_by(15) {
                    let out = blend(mode, [b, 255 - b, b / 2, 255], [s, s / 3, 255 - s, 255]);
                    assert_eq!(out[3], 255);
                    let gray = blend(mode, [b, b, b, 200], [s, s, s, 90]);
                    assert!(gray[0] == gray[1] && gray[1] == gray[2], "{mode:?}: серый остаётся серым");
                }
            }
        }
    }
}
