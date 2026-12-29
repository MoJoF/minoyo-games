//! Перемещение, отражение, растяжение и поворот пикселей.

use super::{draw, editable_cell};
use crate::color::Ink;
use crate::command::{Place, Ref};
use crate::document::{CelData, FrameId, LayerId};
use crate::stamp::{Stamp, SMOOTH};
use crate::transaction::Transaction;
use crate::{Error, Rect, MAX_COORDINATE};

/// Проверяет числа и выполняет превращение.
pub fn placed(tx: &mut Transaction, stamp: Stamp, place: &Place) -> Result<Stamp, Error> {
    let (width, height) = (place.width.unwrap_or(stamp.rect.width), place.height.unwrap_or(stamp.rect.height));
    if width == 0 || height == 0 {
        return Err(Error::BadSize);
    }
    let far = 2 * MAX_COORDINATE;
    if width.max(height) > far as u32 || place.dx.abs().max(place.dy.abs()) > far {
        return Err(Error::BadCoordinate);
    }
    let (straight, area) = (place.angle % 90 == 0, u64::from(width) * u64::from(height));
    // При косом повороте прямоугольник вокруг куска вырастает не больше чем вдвое по каждой стороне.
    tx.spend(if straight { area } else { u64::from(width + height).pow(2) + if place.smooth { area * u64::from(SMOOTH * SMOOTH) * 2 } else { 0 } })?;
    Ok(stamp.placed(place))
}

pub fn transform(tx: &mut Transaction, layer: &Ref, frame: &Ref, place: &Place, copy: bool) -> Result<(), Error> {
    let cell = editable_cell(tx, layer, frame)?;
    if tx.doc().tileset_of(cell.0).is_some() {
        return shift_map(tx, cell, place, copy);
    }
    let (id, data) = tx.doc().cel(cell.0, cell.1).ok_or(Error::NoCel)?;
    let (rect, blank, opacity) = (data.rect(), tx.doc().mode().blank(), data.opacity);
    tx.spend(rect.area())?;
    let data = tx.doc().data[&id].clone();
    let selection = tx.selection.clone();
    let lifted = Stamp::new(rect, |x, y| {
        let pixel = data.pixels.pixel((x - data.x) as u32, (y - data.y) as u32);
        (pixel != blank && selection.as_ref().is_none_or(|mask| mask.covers(x, y))).then_some(pixel)
    });
    // Рамка вокруг выделения, а не вокруг пикселей: растягивают именно её.
    let frame_rect = selection.as_ref().and_then(|mask| draw::bounds(mask.rect(), |x, y| mask.covers(x, y)));
    let lifted = match frame_rect {
        Some(outer) => Stamp::new(outer, |x, y| if rect.contains(&Rect::new(x, y, 1, 1)) { lifted.at(x, y) } else { None }),
        None if selection.is_some() => return Ok(()),
        None => lifted,
    };
    let moved = placed(tx, lifted, place)?;

    let Some(selection) = selection else {
        if !copy {
            // Без выделения превращается весь Cel, вместе с тем, что осталось за краем холста.
            check_corner(moved.rect)?;
            let mut pixels = tx.allocate(moved.rect, Some(id))?;
            for (x, y) in crate::mask::cells(moved.rect) {
                if let Some(pixel) = moved.at(x, y) {
                    pixels.set((x - moved.rect.x) as u32, (y - moved.rect.y) as u32, pixel);
                }
            }
            let data = CelData { x: moved.rect.x, y: moved.rect.y, opacity, pixels, tile: None };
            if tx.doc().data[&id] != data {
                tx.touch(id, data.rect());
                tx.put(id, data);
            }
            return Ok(());
        }
        return draw::lay(tx, cell, moved.rect, Ink::Over, |x, y| moved.at(x, y));
    };
    if !copy {
        tx.paint(id, rect, Ink::Replace, |x, y| selection.covers(x, y).then_some(blank));
    }
    // Кладём туда, где выделения раньше не было: рисовать мешает только сам холст.
    tx.selection = None;
    draw::lay(tx, cell, moved.rect, Ink::Over, |x, y| moved.at(x, y))?;
    let outline = Stamp::new(frame_rect.unwrap_or(rect), |x, y| selection.covers(x, y).then_some([0; 4])).placed(place);
    tx.selection = Some(outline.mask(tx.doc().canvas()));
    Ok(())
}

/// Карту можно только сдвинуть целиком.
fn shift_map(tx: &mut Transaction, cell: (LayerId, FrameId), place: &Place, copy: bool) -> Result<(), Error> {
    let only_shift = Place { dx: place.dx, dy: place.dy, ..Place::default() } == *place;
    if !only_shift || copy || tx.selection.is_some() {
        return Err(Error::NotForMap);
    }
    let (id, data) = tx.doc().cel(cell.0, cell.1).ok_or(Error::NoCel)?;
    let (rect, opacity) = (data.rect(), data.opacity);
    let (x, y) = (rect.x.saturating_add(place.dx), rect.y.saturating_add(place.dy));
    check_corner(Rect { x, y, ..rect })?;
    tx.place(id, x, y, opacity);
    Ok(())
}

fn check_corner(rect: Rect) -> Result<(), Error> {
    super::check_point([rect.x, rect.y])
}
