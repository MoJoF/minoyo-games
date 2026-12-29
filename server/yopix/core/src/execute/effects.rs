//! Градиенты и обводка.

use super::draw::{color_source, lay, pixel};
use super::{check_point, editable_cell};
use crate::color::{tidy, Color, Ink, Pixel, Rgba};
use crate::command::Ref;
use crate::dither::{Dither, STEPS};
use crate::mask::Mask;
use crate::transaction::Transaction;
use crate::Error;

pub struct Gradient<'a> {
    pub from: [i32; 2],
    pub to: [i32; 2],
    pub colors: &'a [Color],
    pub radial: bool,
    pub dither: Dither,
    pub smooth: bool,
}

/// На сколько частей делится переход между двумя соседними цветами.
const UNIT: i64 = 4096;

pub fn gradient(tx: &mut Transaction, layer: &Ref, frame: &Ref, g: &Gradient, ink: Ink) -> Result<(), Error> {
    let cell = editable_cell(tx, layer, frame)?;
    check_point(g.from)?;
    check_point(g.to)?;
    let colors: Vec<Pixel> = g.colors.iter().map(|&color| pixel(tx, color)).collect::<Result<_, _>>()?;
    if colors.len() < 2 {
        return Err(Error::FewColors);
    }
    let canvas = tx.doc().canvas();
    tx.spend(canvas.area() * 2)?;
    let smooth = g.smooth && !tx.doc().mode().is_indexed();
    let (dx, dy) = (i64::from(g.to[0] - g.from[0]), i64::from(g.to[1] - g.from[1]));
    let length = dx * dx + dy * dy;
    // Где пиксель на пути от начала до конца: от 0 до `parts` частей по UNIT.
    let along = |x: i32, y: i32, parts: i64| -> i64 {
        let (px, py) = (i64::from(x - g.from[0]), i64::from(y - g.from[1]));
        let whole = parts * UNIT;
        if length == 0 {
            whole
        } else if g.radial {
            // Корни из чисел, увеличенных в 2^20 раз: дробной части хватает, а i64 не переполняется.
            let root = |v: i64| ((v << 20) as u64).isqrt() as i64;
            (root(px * px + py * py) * whole / root(length)).min(whole)
        } else {
            ((px * dx + py * dy) * whole).div_euclid(length).clamp(0, whole)
        }
    };
    let last = colors.len() - 1;
    let value = |x: i32, y: i32| -> Option<Pixel> {
        if !smooth && g.dither == Dither::None {
            // Полосы одинаковой ширины.
            let at = along(x, y, colors.len() as i64) / UNIT;
            return Some(colors[(at as usize).min(last)]);
        }
        let at = along(x, y, last as i64);
        let (index, part) = ((at / UNIT) as usize, at % UNIT);
        let (near, far) = (colors[index.min(last)], colors[(index + 1).min(last)]);
        if smooth { Some(between(near, far, part)) } else { Some(if part * STEPS > g.dither.threshold(x, y) * UNIT { far } else { near }) }
    };
    lay(tx, cell, canvas, ink, value)
}

/// Цвет между двумя. Прозрачный конец не подмешивает свой чёрный цвет.
fn between(a: Rgba, b: Rgba, part: i64) -> Rgba {
    let (near, far) = (i64::from(a[3]) * (UNIT - part), i64::from(b[3]) * part);
    let total = near + far;
    if total == 0 {
        return [0; 4];
    }
    let mix = |i: usize| ((i64::from(a[i]) * near + i64::from(b[i]) * far + total / 2) / total) as u8;
    tidy([mix(0), mix(1), mix(2), ((total + UNIT / 2) / UNIT) as u8])
}

pub fn outline(tx: &mut Transaction, layer: &Ref, frame: &Ref, color: &Color, [inside, corners, of_selection]: [bool; 3], ink: Ink) -> Result<(), Error> {
    let cell = editable_cell(tx, layer, frame)?;
    let value = pixel(tx, *color)?;
    let canvas = tx.doc().canvas();
    tx.spend(canvas.area() * 4)?;
    let selection = tx.selection.take();
    let chosen = |x: i32, y: i32| selection.as_ref().is_none_or(|mask| mask.covers(x, y));
    let drawn = {
        let color = color_source(tx.doc(), cell, false)?;
        Mask::new(canvas, |x, y| color(x, y)[3] > 0)
    };
    let body = Mask::new(canvas, |x, y| chosen(x, y) && (of_selection || drawn.covers(x, y)));
    let around: &[[i32; 2]] = &[[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]][..if corners { 8 } else { 4 }];
    let edge = |x: i32, y: i32| {
        let touches = around.iter().any(|[dx, dy]| body.covers(x + dx, y + dy) != inside);
        // Снаружи обводка не закрывает то, что уже нарисовано рядом.
        body.covers(x, y) == inside && touches && (inside || of_selection || !drawn.covers(x, y))
    };
    let result = lay(tx, cell, canvas, ink, |x, y| edge(x, y).then_some(value));
    tx.selection = selection;
    result
}
