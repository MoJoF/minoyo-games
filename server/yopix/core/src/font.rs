//! Встроенный пиксельный шрифт: латиница, кириллица, цифры и знаки. Нарисован для YoPix, сглаживания нет.

use std::collections::HashMap;
use std::sync::LazyLock;

/// От строки до строки: прописная буква в 7 пикселей, место для хвостов вниз и просвет.
const LINE: i32 = 11;
/// Ширина пробела.
const SPACE: i32 = 2;

/// Знак: строки по 7, у букв с хвостом до 9.
type Glyph = Vec<Vec<bool>>;

static GLYPHS: LazyLock<HashMap<char, Glyph>> = LazyLock::new(|| {
    let shapes = include_str!("font.txt").lines().filter_map(|line| {
        let mut parts = line.split(' ');
        let sign = parts.next()?.chars().next()?;
        Some((sign, parts.map(|row| row.bytes().map(|dot| dot == b'#').collect()).collect()))
    });
    let mut all: HashMap<char, Glyph> = shapes.collect();
    // Одинаковые на вид буквы и знаки нарисованы один раз.
    for (same, sign) in "АВЕКМНОРСТХаеорсухкКІіЅЈј–‑“”„’`".chars().zip("ABEKMHOPCTXaeopcyxкKIiSJj--\"\"\"''".chars()) {
        if let Some(glyph) = all.get(&sign).cloned() {
            all.entry(same).or_insert(glyph);
        }
    }
    all
});

/// Точки надписи от левого верхнего угла. None у знака, которого в шрифте нет.
pub(crate) fn dots(text: &str) -> Result<Vec<[i32; 2]>, char> {
    let mut found = Vec::new();
    let (mut x, mut y) = (0, 0);
    for sign in text.chars() {
        match sign {
            '\n' => (x, y) = (0, y + LINE),
            ' ' | '\u{a0}' => x += SPACE + 1,
            _ => {
                let glyph = GLYPHS.get(&sign).ok_or(sign)?;
                for (row, line) in glyph.iter().enumerate() {
                    found.extend(line.iter().enumerate().filter(|(_, on)| **on).map(|(column, _)| [x + column as i32, y + row as i32]));
                }
                x += glyph[0].len() as i32 + 1;
            }
        }
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_glyph_is_whole() {
        for (sign, glyph) in GLYPHS.iter() {
            assert!((7..=9).contains(&glyph.len()), "{sign}: {} строк", glyph.len());
            assert!(glyph.iter().all(|row| row.len() == glyph[0].len()), "{sign}: строки разной длины");
            assert!(glyph.iter().flatten().any(|&dot| dot), "{sign}: пусто");
        }
        let letters = ('a'..='z').chain('A'..='Z').chain('0'..='9').chain('а'..='я').chain('А'..='Я').chain("ёЁ.,!?:;'\"-—+*=/\\()[]<>_#%&@$«»№…×°".chars());
        assert_eq!(letters.filter(|sign| !GLYPHS.contains_key(sign)).collect::<String>(), "");
        // Разные буквы одного алфавита не должны совпасть.
        for alphabet in ["abcdefghijklmnopqrstuvwxyz", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "абвгдеёжзийклмнопрстуфхцчшщъыьэюя", "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ", "0123456789"] {
            let mut seen = HashMap::new();
            for sign in alphabet.chars() {
                assert_eq!(seen.insert(&GLYPHS[&sign], sign), None, "{sign}");
            }
        }
    }

    #[test]
    fn lines_and_unknown_signs() {
        assert_eq!(dots("."), Ok(vec![[0, 6]]));
        assert_eq!(dots(". .\n."), Ok(vec![[0, 6], [5, 6], [0, 6 + LINE]]));
        assert_eq!(dots("ы漢"), Err('漢'));
    }
}
