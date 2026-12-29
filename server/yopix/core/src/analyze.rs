//! Числа о рисунке, которые трудно увидеть глазами: цвета, одинокие пиксели, границы нарисованного.

use std::collections::btree_map::{BTreeMap, Entry};

use serde::Serialize;

use crate::color::{difference, hex, Rgba};
use crate::compose::{compose_final, compose_layer};
use crate::document::{Document, FrameId, LayerId};
use crate::error::Error;
use crate::geometry::Rect;

/// Сколько цветов и точек перечислять: дальше список никто не прочтёт.
const MAX_COLORS: usize = 64;
const MAX_POINTS: usize = 40;
const MAX_PAIRS: usize = 12;
/// Цвета, которые отличаются меньше чем на столько по каждому каналу, глаз почти не различает.
const ALMOST_SAME: u8 = 10;
/// Знаки для пикселей. Точка занята пустотой, кавычек и обратной черты нет: им нужно экранирование в JSON.
const SIGNS: &str = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+-/:;<=>?@^_|~!";

/// Один цвет картинки.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct ColorUse {
    pub color: String,
    pub pixels: u64,
    /// Номер в палитре, если он там есть.
    pub palette: Option<usize>,
}

/// Описание кадра или одного слоя в нём.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Analysis {
    /// Где есть хоть что-то нарисованное; None, если пусто.
    pub drawn: Option<Rect>,
    pub empty_pixels: u64,
    pub half_transparent_pixels: u64,
    pub color_count: usize,
    /// Частые первыми, не больше 64.
    pub colors: Vec<ColorUse>,
    /// Пары почти одинаковых цветов: возможно, один из них лишний.
    pub similar_colors: Vec<[String; 2]>,
    /// Пиксели, у которых среди восьми соседей нет ни одного такого же цвета. Часто это мусор, но бывает и блик.
    pub lone_pixel_count: usize,
    pub lone_pixels: Vec<[i32; 2]>,
    /// Цвета палитры, которых на картинке нет.
    pub unused_palette: Vec<String>,
}

fn picture(doc: &Document, frame: FrameId, layer: Option<LayerId>, region: Rect) -> Result<Vec<u8>, Error> {
    match layer {
        Some(layer) => compose_layer(doc, layer, frame, region),
        None => compose_final(doc, frame, region),
    }
}

/// Осматривает кадр: готовую картинку или один слой.
pub fn analyze(doc: &Document, frame: FrameId, layer: Option<LayerId>) -> Result<Analysis, Error> {
    let canvas = doc.canvas();
    let bytes = picture(doc, frame, layer, canvas)?;
    let pixels: &[Rgba] = bytes.as_chunks().0;
    let (width, height) = (canvas.width as usize, canvas.height as usize);
    let mut counts: BTreeMap<Rgba, u64> = BTreeMap::new();
    let mut drawn: Option<Rect> = None;
    let (mut lone_pixels, mut lone_pixel_count) = (Vec::new(), 0);
    for (index, &pixel) in pixels.iter().enumerate().filter(|(_, pixel)| pixel[3] > 0) {
        *counts.entry(pixel).or_default() += 1;
        let (x, y) = (index % width, index / width);
        let here = Rect::new(x as i32, y as i32, 1, 1);
        drawn = Some(drawn.map_or(here, |rect| rect.union(&here)));
        let around = |across: usize, length: usize| across.saturating_sub(1)..(across + 2).min(length);
        let friend = around(y, height).flat_map(|v| around(x, width).map(move |u| (u, v))).any(|(u, v)| (u, v) != (x, y) && pixels[v * width + u] == pixel);
        if !friend {
            lone_pixel_count += 1;
            if lone_pixels.len() < MAX_POINTS {
                lone_pixels.push([x as i32, y as i32]);
            }
        }
    }
    let mut colors: Vec<(Rgba, u64)> = counts.into_iter().collect();
    colors.sort_by_key(|&(color, count)| (std::cmp::Reverse(count), color));
    let common = &colors[..colors.len().min(MAX_COLORS)];
    let pairs = common.iter().enumerate().flat_map(|(i, a)| common[i + 1..].iter().map(move |b| (a.0, b.0)));
    let similar = pairs.filter(|&(a, b)| difference(a, b) < ALMOST_SAME).take(MAX_PAIRS).map(|(a, b)| [hex(a), hex(b)]).collect();
    let place = |color: Rgba| doc.palette().iter().position(|&other| other == color);
    Ok(Analysis {
        drawn,
        empty_pixels: pixels.iter().filter(|pixel| pixel[3] == 0).count() as u64,
        half_transparent_pixels: colors.iter().filter(|(color, _)| color[3] < 255).map(|(_, count)| count).sum(),
        color_count: colors.len(),
        colors: common.iter().map(|&(color, pixels)| ColorUse { color: hex(color), pixels, palette: place(color) }).collect(),
        similar_colors: similar,
        lone_pixel_count,
        lone_pixels,
        unused_palette: doc.palette().iter().filter(|color| color[3] > 0 && !colors.iter().any(|(used, _)| used == *color)).map(|&color| hex(color)).collect(),
    })
}

/// Пиксели строками: то же, что понимает команда `draw_rows`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Rows {
    pub x: i32,
    pub y: i32,
    pub rows: Vec<String>,
    pub legend: BTreeMap<char, String>,
}

/// Записывает часть кадра строками: точка это пустой пиксель, остальные знаки объясняет `legend`.
pub fn rows(doc: &Document, frame: FrameId, layer: Option<LayerId>, region: Rect) -> Result<Rows, Error> {
    let bytes = picture(doc, frame, layer, region)?;
    let pixels: &[Rgba] = bytes.as_chunks().0;
    let mut signs: BTreeMap<Rgba, char> = BTreeMap::new();
    let mut free = SIGNS.chars();
    for &pixel in pixels.iter().filter(|pixel| pixel[3] > 0) {
        if let Entry::Vacant(place) = signs.entry(pixel) {
            place.insert(free.next().ok_or(Error::Limit { what: "цвета в одной области", max: SIGNS.len() as u64 })?);
        }
    }
    let rows = pixels.chunks(region.width as usize).map(|line| line.iter().map(|pixel| signs.get(pixel).copied().unwrap_or('.')).collect());
    Ok(Rows { x: region.x, y: region.y, rows: rows.collect(), legend: signs.iter().map(|(&color, &sign)| (sign, hex(color))).collect() })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Color, ColorMode, Command, Editor, Hex, Ink, Limits, Ref};

    fn drawn(rows: &[&str]) -> Editor {
        let limits = Limits::default();
        let palette = vec![[255, 0, 0, 255], [0, 0, 255, 255]];
        let mut editor = Editor::new(Document::new("Проба", 6, 4, ColorMode::Rgba, palette, &limits).unwrap(), limits);
        let color = |c: Rgba| Color::Hex(Hex(c));
        let legend = BTreeMap::from([('r', color([255, 0, 0, 255])), ('n', color([250, 0, 0, 255])), ('h', color([0, 255, 0, 128]))]);
        let layer = Command::CreateLayer { name: "Слой".into(), index: None, parent: None, kind: crate::Kind::Paint, tileset: None, alias: Some("$a".into()) };
        let draw = Command::DrawRows { layer: Ref::Alias("$a".into()), frame: Ref::Id(1), x: 1, y: 0, rows: rows.iter().map(|r| r.to_string()).collect(), legend, ink: Ink::Over };
        editor.apply(0, &[layer, draw]).unwrap();
        editor
    }

    #[test]
    fn finds_what_is_wrong() {
        let editor = drawn(&["rr.n", "r...", "..h"]);
        let found = analyze(editor.document(), FrameId(1), None).unwrap();
        assert_eq!(found.drawn, Some(Rect::new(1, 0, 4, 3)));
        assert_eq!((found.empty_pixels, found.half_transparent_pixels, found.color_count), (19, 1, 3));
        assert_eq!(found.colors[0], ColorUse { color: "#ff0000".into(), pixels: 3, palette: Some(0) });
        assert_eq!(found.similar_colors, [["#ff0000".to_string(), "#fa0000".into()]]);
        assert_eq!((found.lone_pixel_count, found.lone_pixels), (2, vec![[4, 0], [3, 2]]));
        assert_eq!(found.unused_palette, ["#0000ff"]);
        assert_eq!(analyze(&Document::new("Пусто", 2, 2, ColorMode::Rgba, vec![], &Limits::default()).unwrap(), FrameId(1), None).unwrap().drawn, None);
    }

    #[test]
    fn rows_can_be_drawn_back() {
        let editor = drawn(&["rr.n", "r...", "..h"]);
        let read = rows(editor.document(), FrameId(1), None, Rect::new(1, 0, 4, 3)).unwrap();
        assert_eq!(read.rows, ["aa.b", "a...", "..c."]);
        assert_eq!(read.legend[&'c'], "#00ff0080");
        assert!(rows(editor.document(), FrameId(9), None, Rect::new(0, 0, 1, 1)).is_err());
    }
}
