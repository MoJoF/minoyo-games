//! Именованные области.

use super::{check_name, check_place, shape};
use crate::tiles::{Slice, SliceId};
use crate::transaction::Transaction;
use crate::{Error, Rect, MAX_COORDINATE};

pub fn create(tx: &mut Transaction, name: &str, rect: Rect, center: Option<[u32; 4]>, pivot: Option<[i32; 2]>) -> Result<u32, Error> {
    let name = check_name(name)?;
    check_place(None, tx.doc().slices().len(), tx.limits.slices, "области")?;
    let id = SliceId(tx.next_id()?);
    let slice = checked(Slice { id, name, x: rect.x, y: rect.y, width: rect.width, height: rect.height, center, pivot })?;
    tx.structure().slices.push(slice);
    Ok(id.0)
}

pub fn slice_at(tx: &Transaction, slice: u32) -> Result<usize, Error> {
    tx.doc().slices().iter().position(|s| s.id.0 == slice).ok_or(Error::UnknownSlice(slice))
}

/// Проверяет числа области.
pub fn checked(slice: Slice) -> Result<Slice, Error> {
    let rect = shape(slice.x, slice.y, slice.width, slice.height)?;
    if let Some([x, y, width, height]) = slice.center {
        let fits = |start: u32, length: u32, side: u32| length > 0 && u64::from(start) + u64::from(length) <= u64::from(side);
        if !fits(x, width, rect.width) || !fits(y, height, rect.height) {
            return Err(Error::BadCenter);
        }
    }
    if slice.pivot.is_some_and(|[x, y]| x.abs().max(y.abs()) > MAX_COORDINATE) { Err(Error::BadCoordinate) } else { Ok(slice) }
}

/// Двигает и растягивает все области вместе с рисунком: новое = старое × `to` / `from` + сдвиг.
pub fn follow(tx: &mut Transaction, from: Rect, to: Rect) {
    if tx.doc().slices().is_empty() {
        return;
    }
    let along = |at: i64, new: u32, old: u32, shift: i32| (at * i64::from(new)).div_euclid(i64::from(old)) as i32 + shift;
    for slice in &mut tx.structure().slices {
        let right = along(i64::from(slice.x) + i64::from(slice.width), to.width, from.width, to.x);
        let bottom = along(i64::from(slice.y) + i64::from(slice.height), to.height, from.height, to.y);
        (slice.x, slice.y) = (along(i64::from(slice.x), to.width, from.width, to.x), along(i64::from(slice.y), to.height, from.height, to.y));
        let old = (slice.width, slice.height);
        (slice.width, slice.height) = ((right - slice.x).max(1) as u32, (bottom - slice.y).max(1) as u32);
        let inner = |start: u32, length: u32, side: u32, whole: u32| {
            let from = (u64::from(start) * u64::from(side) / u64::from(whole)).min(u64::from(side) - 1) as u32;
            let end = (u64::from(start + length) * u64::from(side) / u64::from(whole)) as u32;
            (from, end.max(from + 1) - from)
        };
        slice.center = slice.center.map(|[x, y, w, h]| {
            let ((x, w), (y, h)) = (inner(x, w, slice.width, old.0), inner(y, h, slice.height, old.1));
            [x, y, w, h]
        });
        slice.pivot = slice.pivot.map(|[x, y]| [along(i64::from(x), to.width, from.width, 0), along(i64::from(y), to.height, from.height, 0)]);
    }
}
