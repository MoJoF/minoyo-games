//! Копии слоёв, кадров и Cel, слияние слоёв.

use std::collections::HashMap;

use super::layers::below;
use super::{check_name, check_place, delete_cels, editable_cell, frame_at, layer_at, paintable, remember};
use crate::blend::{blend, Blend};
use crate::color::{scale, ColorMode, Pixel};
use crate::command::Ref;
use crate::document::{CelData, DataId, Frame, FrameId, Kind, Layer, LayerId};
use crate::mask::cells;
use crate::transaction::Transaction;
use crate::{Error, Rect};

const MAX_NAME: usize = 100;

pub fn duplicate_layer(tx: &mut Transaction, layer: &Ref, name: Option<&str>, alias: Option<&str>) -> Result<u32, Error> {
    let at = layer_at(tx, layer)?;
    let source: Vec<Layer> = tx.doc().layers()[tx.doc().structure.family(at)].to_vec();
    let copied: String = format!("{} 2", tx.doc().layers()[at].name).chars().take(MAX_NAME).collect();
    let name = check_name(name.unwrap_or(&copied))?;
    check_place(None, tx.doc().layers().len() + source.len() - 1, tx.limits.layers, "слои")?;
    let mut ids: HashMap<LayerId, LayerId> = HashMap::new();
    for layer in &source {
        ids.insert(layer.id, LayerId(tx.next_id()?));
    }
    let id = ids[&tx.doc().layers()[at].id];
    remember(&mut tx.layer_names, alias, id)?;
    let old = tx.doc().cels().filter_map(|(l, frame, data, _)| ids.get(&l).map(|&new| (new, frame, data))).collect::<Vec<_>>();
    let copies = source.into_iter().map(|layer| Layer {
        id: ids[&layer.id],
        name: if ids[&layer.id] == id { name.clone() } else { layer.name },
        locked: false,
        parent: layer.parent.map(|parent| ids.get(&parent).copied().unwrap_or(parent)),
        ..layer
    });
    let copies: Vec<Layer> = copies.collect();
    tx.structure().layers.splice(at + 1..at + 1, copies);
    let mut done: HashMap<DataId, DataId> = HashMap::new();
    for (layer, frame, data) in old {
        let copy = match done.get(&data) {
            Some(&copy) => copy,
            None => {
                let copy = duplicate_data(tx, data)?;
                done.insert(data, copy);
                copy
            }
        };
        tx.structure().cels.insert((layer, frame), copy);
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
    super::tiles::same_tiles(tx, from.0, to.0)?;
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
    let top = paintable(tx, at)?;
    let under = below(&tx.doc().structure, at).filter(|&at| tx.doc().layers()[at].kind != Kind::Group).ok_or(Error::NothingBelow)?;
    let bottom = paintable(tx, under)?;
    if [at, under].iter().any(|&at| tx.doc().layers()[at].kind == Kind::Tilemap) {
        return Err(Error::NotForMap);
    }
    let (strength, mode) = (tx.doc().layers()[at].opacity, tx.doc().layers()[at].blend);
    let frames: Vec<FrameId> = tx.doc().frames().iter().map(|f| f.id).collect();
    // Одинаковые пары содержимого сливаются один раз: связанные Cel остаются связанными.
    let mut merged: HashMap<(DataId, Option<DataId>), DataId> = HashMap::new();
    for frame in frames {
        let Some(upper) = tx.doc().cel(top, frame).map(|(id, _)| id) else { continue };
        let lower = tx.doc().cel(bottom, frame).map(|(id, _)| id);
        let id = match merged.get(&(upper, lower)) {
            Some(&id) => id,
            None => {
                let data = flatten(tx, upper, lower, strength, mode)?;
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
fn flatten(tx: &mut Transaction, upper: DataId, lower: Option<DataId>, strength: u8, how: Blend) -> Result<CelData, Error> {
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
        if !mode.is_indexed() {
            pixel[3] = scale(pixel[3], opacity);
        }
        pixel
    };
    for (x, y) in cells(rect) {
        let under = bottom.as_ref().map_or(blank, |b| read(b, x, y, b.opacity));
        let above = read(&top, x, y, scale(top.opacity, strength));
        let result = match mode {
            ColorMode::Rgba | ColorMode::Grayscale => mode.stored(blend(how, under, above)),
            ColorMode::Indexed { .. } if above == blank => under,
            ColorMode::Indexed { .. } => above,
        };
        pixels.set((x - rect.x) as u32, (y - rect.y) as u32, result);
    }
    Ok(CelData { x: rect.x, y: rect.y, opacity: 255, pixels, tile: None })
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
