//! Действия со всей картинкой сразу.

use std::collections::BTreeSet;

use super::{check_point, slices};
use crate::document::{CelData, DataId};
use crate::mask::cells;
use crate::transaction::Transaction;
use crate::{Error, Rect};

pub fn resize_canvas(tx: &mut Transaction, width: u32, height: u32, x: i32, y: i32) -> Result<(), Error> {
    check_side(tx, width, height)?;
    check_point([x, y])?;
    let ids = placed(tx);
    for id in ids {
        let data = &tx.doc().data[&id];
        let (at, opacity) = ([data.x + x, data.y + y], data.opacity);
        check_point(at)?;
        tx.place(id, at[0], at[1], opacity);
    }
    let canvas = tx.doc().canvas();
    slices::follow(tx, canvas, Rect { x, y, ..canvas });
    set_size(tx, width, height);
    Ok(())
}

pub fn scale(tx: &mut Transaction, width: u32, height: u32) -> Result<(), Error> {
    check_side(tx, width, height)?;
    if tx.doc().layers().iter().any(|l| l.tileset.is_some()) {
        return Err(Error::NotForMap);
    }
    let canvas = tx.doc().canvas();
    // Пиксель нового холста берёт цвет из той точки прежнего, на которую пришлась его середина.
    let source = |at: i32, new: u32, old: u32| ((2 * i64::from(at) + 1) * i64::from(old)).div_euclid(2 * i64::from(new)) as i32;
    let edge = |at: i64, new: u32, old: u32| (at * i64::from(new)).div_euclid(i64::from(old));
    let ids = placed(tx);
    for id in ids {
        let old = tx.doc().data[&id].clone();
        let from = old.rect();
        let (left, top) = (edge(i64::from(from.x), width, canvas.width), edge(i64::from(from.y), height, canvas.height));
        let (right, bottom) = (edge(from.right(), width, canvas.width) + 1, edge(from.bottom(), height, canvas.height) + 1);
        let rect = Rect::new(left as i32, top as i32, (right - left) as u32, (bottom - top) as u32);
        check_point([rect.x, rect.y])?;
        tx.spend(rect.area())?;
        let mut pixels = tx.allocate(rect, Some(id))?;
        for (x, y) in cells(rect) {
            let (old_x, old_y) = (source(x, width, canvas.width), source(y, height, canvas.height));
            if from.contains(&Rect::new(old_x, old_y, 1, 1)) {
                pixels.set((x - rect.x) as u32, (y - rect.y) as u32, old.pixels.pixel((old_x - from.x) as u32, (old_y - from.y) as u32));
            }
        }
        tx.put(id, CelData { x: rect.x, y: rect.y, opacity: old.opacity, pixels, tile: None });
    }
    slices::follow(tx, canvas, Rect::new(0, 0, width, height));
    set_size(tx, width, height);
    Ok(())
}

/// Всё, что стоит на холсте. Тайлы сами по себе на нём не стоят.
fn placed(tx: &Transaction) -> BTreeSet<DataId> {
    tx.doc().structure.cels.values().copied().collect()
}

fn check_side(tx: &Transaction, width: u32, height: u32) -> Result<(), Error> {
    if width == 0 || height == 0 {
        return Err(Error::BadSize);
    }
    let max = tx.limits.side;
    if width.max(height) > max { Err(Error::Limit { what: "сторона холста", max: u64::from(max) }) } else { Ok(()) }
}

fn set_size(tx: &mut Transaction, width: u32, height: u32) {
    let structure = tx.structure();
    (structure.width, structure.height) = (width, height);
    // Прежнее выделение было размером с прежний холст.
    tx.selection = None;
}
