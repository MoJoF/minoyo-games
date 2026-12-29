//! Копии слоёв, кадров и Cel, слияние слоёв.

use std::collections::HashMap;

use super::{check_name, check_place, delete_cels, editable_cell, frame_at, layer_at, remember, unlocked};
use crate::color::{over, scale, ColorMode, Pixel};
use crate::command::Ref;
use crate::document::{CelData, DataId, Frame, FrameId, Layer, LayerId};
use crate::mask::cells;
use crate::transaction::Transaction;
use crate::{Error, Rect};

const MAX_NAME: usize = 100;

pub fn duplicate_layer(tx: &mut Transaction, layer: &Ref, name: Option<&str>, alias: Option<&str>) -> Result<u32, Error> {
    let at = layer_at(tx, layer)?;
    let source = tx.doc().layers()[at].clone();
    let copied: String = format!("{} 2", source.name).chars().take(MAX_NAME).collect();
    let name = check_name(name.unwrap_or(&copied))?;
    let index = check_place(Some(at + 1), tx.doc().layers().len(), tx.limits.layers, "слои")?;
    let id = LayerId(tx.next_id()?);
    remember(&mut tx.layer_names, alias, id)?;
    let old = tx.doc().cels().filter(|(l, ..)| *l == source.id).map(|(_, frame, data, _)| (frame, data)).collect::<Vec<_>>();
    tx.structure().layers.insert(index, Layer { id, name, locked: false, ..source });
    let mut copies: HashMap<DataId, DataId> = HashMap::new();
    for (frame, data) in old {
        let copy = match copies.get(&data) {
            Some(&copy) => copy,
            None => {
                let copy = duplicate_data(tx, data)?;
                copies.insert(data, copy);
                copy
            }
        };
        tx.structure().cels.insert((id, frame), copy);
    }
    Ok(id.0)
}

pub fn duplicate_frame(tx: &mut Transaction, frame: &Ref, link: bool, alias: Option<&str>) -> Result<u32, Error> {
    let at = frame_at(tx, frame)?;
    let source = tx.doc().frames()[at].clone();
    let index = check_place(Some(at + 1), tx.doc().frames().len(), tx.limits.frames, "кадры")?;
    let id = FrameId(tx.next_id()?);
    remember(&mut tx.frame_names, alias, id)?;
    tx.structure().frames.insert(index, Frame { id, duration_ms: source.duration_ms });
    // Копия последнего кадра тега остаётся в теге: иначе цикл ходьбы не удлинить.
    tx.structure().tags.iter_mut().filter(|tag| tag.to == source.id).for_each(|tag| tag.to = id);
    let old = tx.doc().cels().filter(|(_, f, ..)| *f == source.id).map(|(layer, _, data, _)| (layer, data)).collect::<Vec<_>>();
    for (layer, data) in old {
        let copy = if link { data } else { duplicate_data(tx, data)? };
        tx.structure().cels.insert((layer, id), copy);
    }
    Ok(id.0)
}

pub fn copy_cel(tx: &mut Transaction, layer: &Ref, frame: &Ref, to_layer: Option<&Ref>, to_frame: Option<&Ref>, moves: bool) -> Result<(), Error> {
    // Копировать можно и с заблокированного слоя: он не меняется.
    let from = if moves { editable_cell(tx, layer, frame)? } else { (tx.doc().layers()[layer_at(tx, layer)?].id, tx.doc().frames()[frame_at(tx, frame)?].id) };
    let to = editable_cell(tx, to_layer.unwrap_or(layer), to_frame.unwrap_or(frame))?;
    let (data, _) = tx.doc().cel(from.0, from.1).ok_or(Error::NoCel)?;
    if from == to {
        return Ok(());
    }
    let put = if moves { data } else { duplicate_data(tx, data)? };
    if moves {
        tx.structure().cels.remove(&from);
    }
    if let Some(old) = tx.structure().cels.insert(to, put) {
        tx.release(old);
    }
    Ok(())
}

pub fn merge_down(tx: &mut Transaction, layer: &Ref) -> Result<(), Error> {
    let at = layer_at(tx, layer)?;
    if at == 0 {
        return Err(Error::NothingBelow);
    }
    let (top, bottom) = (unlocked(tx, at)?, unlocked(tx, at - 1)?);
    let strength = tx.doc().layers()[at].opacity;
    let frames: Vec<FrameId> = tx.doc().frames().iter().map(|f| f.id).collect();
    // Одинаковые пары содержимого сливаются один раз: связанные Cel остаются связанными.
    let mut merged: HashMap<(DataId, Option<DataId>), DataId> = HashMap::new();
    for frame in frames {
        let Some(upper) = tx.doc().cel(top, frame).map(|(id, _)| id) else { continue };
        let lower = tx.doc().cel(bottom, frame).map(|(id, _)| id);
        let id = match merged.get(&(upper, lower)) {
            Some(&id) => id,
            None => {
                let data = flatten(tx, upper, lower, strength)?;
                let id = DataId(tx.next_id()?);
                tx.put(id, data);
                merged.insert((upper, lower), id);
                id
            }
        };
        tx.structure().cels.insert((bottom, frame), id);
        if let Some(old) = lower {
            tx.release(old);
        }
    }
    tx.structure().layers.remove(at);
    delete_cels(tx, |cell| cell.0 == top);
    Ok(())
}

/// Одно содержимое из двух. Непрозрачность Cel и верхнего слоя переходит в пиксели; в палитре полупрозрачности нет.
fn flatten(tx: &mut Transaction, upper: DataId, lower: Option<DataId>, strength: u8) -> Result<CelData, Error> {
    let (mode, blank) = (tx.doc().mode(), tx.doc().mode().blank());
    let top = tx.doc().data[&upper].clone();
    let bottom = lower.map(|id| tx.doc().data[&id].clone());
    let rect = bottom.as_ref().map_or(top.rect(), |b| b.rect().union(&top.rect()));
    tx.spend(rect.area())?;
    let mut pixels = tx.allocate(rect, None)?;
    let read = |data: &CelData, x: i32, y: i32, opacity: u8| -> Pixel {
        if !data.rect().contains(&Rect::new(x, y, 1, 1)) {
            return blank;
        }
        let mut pixel = data.pixels.pixel((x - data.x) as u32, (y - data.y) as u32);
        if mode == ColorMode::Rgba {
            pixel[3] = scale(pixel[3], opacity);
        }
        pixel
    };
    for (x, y) in cells(rect) {
        let under = bottom.as_ref().map_or(blank, |b| read(b, x, y, b.opacity));
        let above = read(&top, x, y, scale(top.opacity, strength));
        let result = match mode {
            ColorMode::Rgba => crate::color::tidy(over(under, above)),
            ColorMode::Indexed { .. } if above == blank => under,
            ColorMode::Indexed { .. } => above,
        };
        pixels.set((x - rect.x) as u32, (y - rect.y) as u32, result);
    }
    Ok(CelData { x: rect.x, y: rect.y, opacity: 255, pixels })
}

/// Копия содержимого под новым номером.
pub fn duplicate_data(tx: &mut Transaction, id: DataId) -> Result<DataId, Error> {
    let copy = tx.doc().data[&id].clone();
    tx.reserve((tx.doc().pixel_bytes() + copy.pixels.bytes().len()) as u64)?;
    tx.spend(copy.rect().area())?;
    let new = DataId(tx.next_id()?);
    tx.put(new, copy);
    Ok(new)
}
