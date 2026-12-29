//! Цвета, цветовые режимы и наложение. Только целые числа: сервер и браузер обязаны считать одинаково.

use serde::{Deserialize, Serialize};

/// Красный, зелёный, синий, непрозрачность. Цвет не умножен на непрозрачность.
pub type Rgba = [u8; 4];

/// Пиксель в режиме документа: цвет RGBA либо номер в палитре в первом байте, остальные нули.
pub(crate) type Pixel = [u8; 4];

/// Чем хранится пиксель документа.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ColorMode {
    /// Четыре байта на пиксель.
    Rgba,
    /// Те же четыре байта, но красный, зелёный и синий всегда равны.
    Grayscale,
    /// Один байт: номер цвета в палитре. Номер `transparent` означает пустоту, какой бы цвет под ним ни стоял.
    Indexed { transparent: u8 },
}

impl ColorMode {
    pub fn bytes_per_pixel(self) -> usize {
        match self {
            ColorMode::Rgba | ColorMode::Grayscale => 4,
            ColorMode::Indexed { .. } => 1,
        }
    }

    /// Пустой пиксель.
    pub(crate) fn blank(self) -> Pixel {
        match self {
            ColorMode::Rgba | ColorMode::Grayscale => [0; 4],
            ColorMode::Indexed { transparent } => [transparent, 0, 0, 0],
        }
    }

    /// Хранятся номера палитры, а не сами цвета.
    pub fn is_indexed(self) -> bool {
        matches!(self, ColorMode::Indexed { .. })
    }

    /// Номер палитры, который означает пустоту.
    pub(crate) fn transparent(self) -> Option<u8> {
        if let ColorMode::Indexed { transparent } = self { Some(transparent) } else { None }
    }

    /// Цвет, каким его хранит неиндексный документ: в оттенках серого остаётся только светлота.
    pub(crate) fn stored(self, color: Rgba) -> Rgba {
        let color = tidy(color);
        if self == ColorMode::Grayscale { gray(color) } else { color }
    }
}

/// Цвет строкой: `#rrggbb` или `#rrggbbaa`. Полностью прозрачный всегда хранится как четыре нуля.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(try_from = "String")]
pub struct Hex(pub Rgba);

#[cfg(feature = "schema")]
impl schemars::JsonSchema for Hex {
    fn schema_name() -> std::borrow::Cow<'static, str> {
        "Hex".into()
    }

    fn json_schema(_: &mut schemars::SchemaGenerator) -> schemars::Schema {
        schemars::json_schema!({ "type": "string", "pattern": "^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$", "description": "#rrggbb или #rrggbbaa" })
    }
}

impl TryFrom<String> for Hex {
    type Error = &'static str;

    fn try_from(text: String) -> Result<Self, Self::Error> {
        const EXPECTED: &str = "цвет пишется как #rrggbb или #rrggbbaa";
        let digits = text.strip_prefix('#').ok_or(EXPECTED)?;
        if !matches!(digits.len(), 6 | 8) || !digits.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err(EXPECTED);
        }
        let mut color = [0, 0, 0, 255];
        for (i, byte) in color.iter_mut().enumerate().take(digits.len() / 2) {
            *byte = u8::from_str_radix(&digits[i * 2..i * 2 + 2], 16).map_err(|_| EXPECTED)?;
        }
        Ok(Hex(tidy(color)))
    }
}

/// Прозрачный цвет хранится одним способом: четыре нуля.
pub(crate) fn tidy(color: Rgba) -> Rgba {
    if color[3] == 0 { [0; 4] } else { color }
}

/// Серый той же светлоты. Веса как у глаза, сумма 256.
pub(crate) fn gray([r, g, b, a]: Rgba) -> Rgba {
    let value = ((u32::from(r) * 77 + u32::from(g) * 150 + u32::from(b) * 29 + 128) >> 8) as u8;
    [value, value, value, a]
}

/// Насколько цвета различаются: наибольшая разница по каналу.
pub(crate) fn difference(a: Rgba, b: Rgba) -> u8 {
    a.iter().zip(b).map(|(a, b)| a.abs_diff(b)).max().unwrap_or(0)
}

/// Номер ближайшего цвета палитры. Зелёный весит больше, синий меньше: примерно так видит глаз. None, если выбирать не из чего.
pub(crate) fn nearest(palette: &[Rgba], transparent: Option<u8>, color: Rgba) -> Option<u8> {
    let distance = |c: &Rgba| {
        let d = |i: usize| i32::from(c[i]).abs_diff(i32::from(color[i])).pow(2);
        d(0) * 3 + d(1) * 6 + d(2) * 2 + d(3) * 6
    };
    let usable = palette.iter().enumerate().filter(|&(i, _)| transparent.is_none_or(|t| i != usize::from(t)));
    usable.min_by_key(|(_, c)| distance(c)).map(|(i, _)| i as u8)
}

/// Цвет строкой `#rrggbbaa`; у непрозрачного короче, `#rrggbb`.
pub fn hex([r, g, b, a]: Rgba) -> String {
    if a == 255 { format!("#{r:02x}{g:02x}{b:02x}") } else { format!("#{r:02x}{g:02x}{b:02x}{a:02x}") }
}

/// Цвет в команде: номер в палитре или сам цвет.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(untagged, expecting = "цвет: номер в палитре от 0 до 255 или строка #rrggbb, #rrggbbaa")]
pub enum Color {
    Index(u8),
    Hex(Hex),
}

/// Как новый цвет ложится на старый.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Ink {
    /// Поверх, с учётом непрозрачности. Прозрачный цвет ничего не меняет.
    #[default]
    Over,
    /// Вместо старого. Прозрачный цвет стирает.
    Replace,
}

/// Произведение двух долей, где 255 это единица. С округлением к ближайшему.
pub fn scale(a: u8, b: u8) -> u8 {
    ((u32::from(a) * u32::from(b) + 127) / 255) as u8
}

/// Накладывает цвет `top` на `bottom` (обычное наложение, оба цвета не умножены на непрозрачность).
///
/// Веса точные: `top` весит `a·255`, `bottom` весит `b·(255 − a)`. Округление одно, в самом конце.
/// Там, где обе непрозрачности нулевые, результат `[0, 0, 0, 0]`.
pub fn over(bottom: Rgba, top: Rgba) -> Rgba {
    match top[3] {
        0 => return bottom,
        255 => return top,
        _ => {}
    }
    let top_weight = u32::from(top[3]) * 255;
    let bottom_weight = u32::from(bottom[3]) * (255 - u32::from(top[3]));
    let total = top_weight + bottom_weight;
    let mix = |i: usize| ((u32::from(top[i]) * top_weight + u32::from(bottom[i]) * bottom_weight + total / 2) / total) as u8;
    [mix(0), mix(1), mix(2), ((total + 127) / 255) as u8]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hex_colors() {
        let hex = |s: &str| Hex::try_from(s.to_string()).map(|h| h.0);
        assert_eq!(hex("#FF8000"), Ok([255, 128, 0, 255]));
        assert_eq!(hex("#ff800040"), Ok([255, 128, 0, 64]));
        assert_eq!(hex("#ff800000"), Ok([0; 4]), "прозрачный один");
        for bad in ["", "#", "ff8000", "#ff80", "#ff80000", "#gg0000", "#+10203", "#яяя"] {
            assert!(hex(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn over_edges() {
        let red = [255, 0, 0, 255];
        assert_eq!(over(red, [1, 2, 3, 0]), red, "прозрачный сверху не меняет");
        assert_eq!(over(red, [1, 2, 3, 255]), [1, 2, 3, 255], "непрозрачный закрывает");
        assert_eq!(over([0; 4], [10, 20, 30, 128]), [10, 20, 30, 128], "на пустом цвет не темнеет");
        assert_eq!(over([0, 0, 0, 255], [255, 255, 255, 128]), [128, 128, 128, 255]);
        assert_eq!(over([0, 0, 255, 128], [255, 0, 0, 128]), [170, 0, 85, 192]);
    }

    #[test]
    fn over_never_loses_opacity() {
        for a in 0..=255u8 {
            for b in 0..=255u8 {
                let out = over([9, 9, 9, b], [9, 9, 9, a]);
                assert!(out[3] >= a.max(b), "{a} на {b}");
                assert!(out[3] == 0 || out[..3] == [9, 9, 9], "свой цвет на своём не меняется");
            }
        }
    }

    #[test]
    fn scale_keeps_ends() {
        for v in 0..=255 {
            assert_eq!((scale(v, 255), scale(255, v), scale(v, 0)), (v, v, 0));
        }
    }
}
