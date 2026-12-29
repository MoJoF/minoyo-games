//! Выделение: маска размером с холст, которая живёт до конца пакета.

use super::{draw::color_source, editable_cell, frame_at, layer_at, shape};
use crate::color::difference;
use crate::command::{Area, Ref, SelectMode};
use crate::document::{FrameId, LayerId};
use crate::execute::draw::polygon;
use crate::mask::Mask;
use crate::transaction::Transaction;
use crate::{Error, Rect};

pub fn select(tx: &mut Transaction, area: &Area, mode: SelectMode) -> Result<(), Error> {
    let canvas = tx.doc().canvas();
    tx.spend(canvas.area())?;
    let old = tx.selection.take();
    let new = match area {
        Area::None => return Ok(()),
        Area::All => whole(canvas),
        Area::Invert => {
            let old = old.unwrap_or_else(|| whole(canvas));
            tx.selection = Some(Mask::new(canvas, |x, y| !old.covers(x, y)));
            return Ok(());
        }
        Area::Grow { by } => {
            let by = (*by).clamp(-(tx.limits.side as i32), tx.limits.side as i32);
            tx.spend(canvas.area() * u64::from(by.unsigned_abs()))?;
            tx.selection = Some(old.unwrap_or_else(|| whole(canvas)).grown(by));
            return Ok(());
        }
        Area::Rectangle { x, y, width, height } => on_canvas(Mask::rectangle(shape(*x, *y, *width, *height)?, true, canvas), canvas),
        Area::Ellipse { x, y, width, height } => on_canvas(Mask::ellipse(shape(*x, *y, *width, *height)?, true, canvas), canvas),
        Area::Polygon { points } => on_canvas(polygon(tx, points, true)?, canvas),
        Area::Color { layer, frame, x, y, tolerance, contiguous, all_layers } => {
            // Выделять можно и на заблокированном слое: он не меняется.
            let cell = (tx.doc().layers()[layer_at(tx, layer)?].id, tx.doc().frames()[frame_at(tx, frame)?].id);
            on_canvas(similar(tx, cell, [*x, *y], *tolerance, *contiguous, *all_layers)?, canvas)
        }
        Area::Cel { layer, frame } => painted(tx, layer, frame)?,
        Area::Runs { runs } => from_runs(runs, canvas),
    };
    tx.selection = Some(match (mode, old) {
        (SelectMode::Replace, _) | (SelectMode::Add, None) => new,
        (SelectMode::Intersect, old) => old.map_or(new.clone(), |old| Mask::new(canvas, |x, y| old.covers(x, y) && new.covers(x, y))),
        (SelectMode::Add, Some(old)) => Mask::new(canvas, |x, y| old.covers(x, y) || new.covers(x, y)),
        (SelectMode::Subtract, old) => Mask::new(canvas, |x, y| old.as_ref().is_none_or(|old| old.covers(x, y)) && !new.covers(x, y)),
    });
    Ok(())
}

/// Пиксели того же цвета, что в точке. None, если точка за холстом.
pub fn similar(tx: &mut Transaction, cell: (LayerId, FrameId), [x, y]: [i32; 2], tolerance: u8, contiguous: bool, all_layers: bool) -> Result<Option<Mask>, Error> {
    let canvas = tx.doc().canvas();
    if !canvas.contains(&Rect::new(x, y, 1, 1)) {
        return Ok(None);
    }
    tx.spend(canvas.area() * 2)?;
    let color = color_source(tx.doc(), cell, all_layers)?;
    let wanted = color(x, y);
    let (selection, around) = (tx.selection.as_ref(), tx.symmetry.tile);
    let same = |x: i32, y: i32| selection.is_none_or(|mask| mask.covers(x, y)) && difference(color(x, y), wanted) <= tolerance;
    Ok(Some(if contiguous { Mask::flood(canvas, [x, y], around, same) } else { Mask::new(canvas, same) }))
}

/// Всё непустое на слое в кадре.
fn painted(tx: &mut Transaction, layer: &Ref, frame: &Ref) -> Result<Mask, Error> {
    let cell = editable_cell(tx, layer, frame)?;
    let color = color_source(tx.doc(), cell, false)?;
    Ok(Mask::new(tx.doc().canvas(), |x, y| color(x, y)[3] > 0))
}

fn from_runs(runs: &[[i32; 3]], canvas: Rect) -> Mask {
    let mut bits = vec![false; canvas.area() as usize];
    for &[x, y, length] in runs {
        let Some(part) = Rect::new(x, y, length.max(0) as u32, 1).intersect(&canvas) else { continue };
        let start = part.y as usize * canvas.width as usize + part.x as usize;
        bits[start..start + part.width as usize].fill(true);
    }
    Mask::new(canvas, |x, y| bits[y as usize * canvas.width as usize + x as usize])
}

fn whole(canvas: Rect) -> Mask {
    Mask::new(canvas, |_, _| true)
}

/// Маска размером с холст, на которой закрыто то же, что на `mask`.
fn on_canvas(mask: Option<Mask>, canvas: Rect) -> Mask {
    Mask::new(canvas, |x, y| mask.as_ref().is_some_and(|mask| mask.covers(x, y)))
}
