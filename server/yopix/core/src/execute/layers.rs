//! Слои и группы. Содержимое группы стоит в списке сразу под ней, поэтому переезжает и удаляется одним куском.

use std::collections::HashMap;

use super::tiles::set_at;
use super::{check_name, check_place, delete_cels, frame_at, layer_at, remember, unlocked};
use crate::blend::Blend;
use crate::color::ColorMode;
use crate::command::Ref;
use crate::compose::stack;
use crate::document::{CelData, DataId, FrameId, Kind, Layer, LayerId, Structure};
use crate::mask::cells;
use crate::transaction::Transaction;
use crate::{Error, Pixels};

pub struct New<'a> {
    pub name: &'a str,
    pub index: Option<usize>,
    pub parent: Option<&'a Ref>,
    pub kind: Kind,
    /// Набор тайлов: нужен карте и только ей.
    pub tileset: Option<&'a Ref>,
    pub alias: Option<&'a str>,
}

pub fn create(tx: &mut Transaction, new: New) -> Result<u32, Error> {
    let name = check_name(new.name)?;
    let parent = new.parent.map_or(Ok(None), |parent| group(tx, parent))?;
    check_place(None, tx.doc().layers().len(), tx.limits.layers, "слои")?;
    let at = place(&tx.doc().structure, parent, new.index)?;
    if new.tileset.is_some() != (new.kind == Kind::Tilemap) {
        return Err(Error::NotMap);
    }
    let tileset = new.tileset.map(|set| set_at(tx, set).map(|at| tx.doc().tilesets()[at].id)).transpose()?;
    let id = LayerId(tx.next_id()?);
    remember(&mut tx.layer_names, new.alias, id)?;
    tx.structure().layers.insert(at, Layer { id, name, visible: true, locked: false, opacity: 255, blend: Blend::Normal, kind: new.kind, parent, tileset });
    Ok(id.0)
}

pub fn move_to(tx: &mut Transaction, layer: &Ref, index: usize, parent: Option<&Ref>) -> Result<(), Error> {
    let at = layer_at(tx, layer)?;
    let parent = match parent {
        Some(parent) => group(tx, parent)?,
        None => tx.doc().layers()[at].parent,
    };
    let family = tx.doc().structure.family(at);
    let inside = tx.doc().layers()[family.clone()].iter().any(|l| Some(l.id) == parent);
    if inside {
        return Err(Error::BadGroup);
    }
    let structure = tx.structure();
    let mut block: Vec<Layer> = structure.layers.drain(family).collect();
    if let Some(top) = block.last_mut() {
        top.parent = parent;
    }
    let at = place(structure, parent, Some(index))?;
    structure.layers.splice(at..at, block);
    Ok(())
}

pub fn gather(tx: &mut Transaction, layers: &[Ref], name: &str, alias: Option<&str>) -> Result<u32, Error> {
    let name = check_name(name)?;
    let chosen: Vec<LayerId> = layers.iter().map(|layer| layer_at(tx, layer).map(|at| tx.doc().layers()[at].id)).collect::<Result<_, _>>()?;
    check_place(None, tx.doc().layers().len(), tx.limits.layers, "слои")?;
    // Слой, чья группа тоже выбрана, поедет вместе с ней.
    let doc = tx.doc();
    let tops: Vec<LayerId> = doc.layers().iter().filter(|l| chosen.contains(&l.id) && !doc.structure.ancestors(l).any(|g| chosen.contains(&g.id))).map(|l| l.id).collect();
    let highest = tops.last().and_then(|id| doc.layers().iter().position(|l| l.id == *id)).ok_or(Error::BadGroup)?;
    let parent = doc.layers()[highest].parent;
    let id = LayerId(tx.next_id()?);
    remember(&mut tx.layer_names, alias, id)?;
    let structure = tx.structure();
    structure.layers.insert(highest + 1, Layer { id, name, visible: true, locked: false, opacity: 255, blend: Blend::Normal, kind: Kind::Group, parent, tileset: None });
    let mut block = Vec::new();
    for top in tops {
        let Some(at) = structure.layers.iter().position(|l| l.id == top) else { continue };
        structure.layers[at].parent = Some(id);
        let family = structure.family(at);
        block.extend(structure.layers.drain(family));
    }
    let at = structure.layers.iter().position(|l| l.id == id).unwrap_or(0);
    structure.layers.splice(at..at, block);
    Ok(id.0)
}

pub fn ungroup(tx: &mut Transaction, layer: &Ref) -> Result<(), Error> {
    let at = layer_at(tx, layer)?;
    let header = tx.doc().layers()[at].clone();
    if header.kind != Kind::Group {
        return Err(Error::BadGroup);
    }
    let structure = tx.structure();
    structure.layers.remove(at);
    structure.layers.iter_mut().filter(|l| l.parent == Some(header.id)).for_each(|l| l.parent = header.parent);
    Ok(())
}

pub fn delete(tx: &mut Transaction, layer: &Ref) -> Result<(), Error> {
    let at = layer_at(tx, layer)?;
    let family = tx.doc().structure.family(at);
    for at in family.clone() {
        unlocked(tx, at)?;
    }
    let gone: Vec<LayerId> = tx.structure().layers.drain(family).map(|l| l.id).collect();
    delete_cels(tx, |cell| gone.contains(&cell.0));
    Ok(())
}

/// Сводит видимое содержимое группы или всего рисунка в один слой.
pub fn flatten(tx: &mut Transaction, layer: Option<&Ref>) -> Result<(), Error> {
    let header = match layer {
        Some(layer) => {
            let at = layer_at(tx, layer)?;
            let header = tx.doc().layers()[at].clone();
            if header.kind != Kind::Group {
                return Err(Error::BadGroup);
            }
            Some(header)
        }
        None => None,
    };
    let inside = |l: &Layer, s: &Structure| header.as_ref().map_or(l.kind != Kind::Reference, |header| s.ancestors(l).any(|g| g.id == header.id));
    let doc = tx.doc();
    let old: Vec<Layer> = doc.layers().iter().filter(|l| inside(l, &doc.structure)).cloned().collect();
    if old.iter().any(|l| doc.structure.is_locked(l)) {
        return Err(Error::LayerLocked);
    }
    let shown: Vec<LayerId> = old.iter().filter(|l| l.visible && l.kind != Kind::Group && doc.structure.ancestors(l).all(|g| g.visible || Some(g.id) == header.as_ref().map(|h| h.id))).map(|l| l.id).collect();
    let frames: Vec<FrameId> = doc.frames().iter().map(|f| f.id).collect();
    let id = LayerId(tx.next_id()?);
    // Кадры, где на всех слоях стоит одно и то же, сводятся один раз и остаются связанными.
    let mut done: HashMap<Vec<Option<DataId>>, Option<DataId>> = HashMap::new();
    let mut cels = Vec::new();
    for frame in frames {
        let key: Vec<Option<DataId>> = shown.iter().map(|&layer| tx.doc().cel(layer, frame).map(|(id, _)| id)).collect();
        let data = match done.get(&key) {
            Some(&data) => data,
            None => {
                let data = picture(tx, header.as_ref().map(|h| h.id), &shown, frame)?;
                done.insert(key, data);
                data
            }
        };
        cels.extend(data.map(|data| ((id, frame), data)));
    }
    let gone: Vec<LayerId> = old.iter().map(|l| l.id).collect();
    let structure = tx.structure();
    let at = structure.layers.iter().position(|l| gone.contains(&l.id)).unwrap_or(0);
    structure.layers.retain(|l| !gone.contains(&l.id));
    // Образцы, лежавшие в исчезнувших группах, остаются, но уже вне групп.
    structure.layers.iter_mut().filter(|l| l.parent.is_some_and(|p| gone.contains(&p))).for_each(|l| l.parent = None);
    match &header {
        Some(header) => {
            // Слой занимает место группы и её номер: ссылки на неё остаются верны.
            structure.layers.iter_mut().filter(|l| l.id == header.id).for_each(|l| l.kind = Kind::Paint);
            structure.cels.extend(cels.into_iter().map(|((_, frame), data)| ((header.id, frame), data)));
        }
        None => {
            let name = old.first().map_or_else(|| structure.name.clone(), |l| l.name.clone());
            structure.layers.insert(at.min(structure.layers.len()), Layer { id, name, visible: true, locked: false, opacity: 255, blend: Blend::Normal, kind: Kind::Paint, parent: None, tileset: None });
            structure.cels.extend(cels);
        }
    }
    delete_cels(tx, |cell| gone.contains(&cell.0));
    Ok(())
}

/// Одна картинка из слоёв `shown`, вместе с тем, что за холстом. None, если там пусто.
fn picture(tx: &mut Transaction, parent: Option<LayerId>, shown: &[LayerId], frame: FrameId) -> Result<Option<DataId>, Error> {
    let doc = tx.doc();
    let Some(rect) = shown.iter().filter_map(|&layer| doc.cel(layer, frame)).map(|(_, data)| data.rect()).reduce(|a, b| a.union(&b)) else { return Ok(None) };
    tx.spend(rect.area() * (shown.len() as u64 + 1))?;
    let mut pixels = tx.allocate(rect, None)?;
    let doc = tx.doc();
    if let ColorMode::Indexed { transparent } = doc.mode() {
        // В палитре нет полупрозрачных смесей: виден верхний непустой пиксель.
        for data in shown.iter().filter_map(|&layer| doc.source(layer, frame)) {
            for (x, y) in cells(data.rect()) {
                let pixel = data.at(x, y);
                if pixel[0] != transparent {
                    pixels.set((x - rect.x) as u32, (y - rect.y) as u32, pixel);
                }
            }
        }
    } else {
        let bytes = stack(doc, frame, rect, parent, &|layer| layer.kind != Kind::Reference || parent.is_some());
        pixels = Pixels::from_bytes(rect.width, rect.height, 4, bytes).ok_or(Error::BadSize)?;
        pixels.each(|color| doc.mode().stored(color));
    }
    let id = DataId(tx.next_id()?);
    tx.put(id, CelData { x: rect.x, y: rect.y, opacity: 255, pixels, tile: None });
    Ok(Some(id))
}

/// Карта в виде обычных пикселей; непрозрачность Cel остаётся у Cel.
pub fn plain(tx: &mut Transaction, layer: LayerId, frame: FrameId) -> Result<DataId, Error> {
    let source = tx.doc().source(layer, frame).ok_or(Error::NoCel)?;
    let (rect, opacity) = (source.rect(), source.opacity());
    let mut pixels = tx.allocate(rect, None)?;
    for (x, y) in cells(rect) {
        pixels.set((x - rect.x) as u32, (y - rect.y) as u32, source.at(x, y));
    }
    tx.spend(rect.area())?;
    let id = DataId(tx.next_id()?);
    tx.put(id, CelData { x: rect.x, y: rect.y, opacity, pixels, tile: None });
    Ok(id)
}

/// Группа по ссылке из команды; 0 значит вне групп.
fn group(tx: &Transaction, parent: &Ref) -> Result<Option<LayerId>, Error> {
    if *parent == Ref::Id(0) {
        return Ok(None);
    }
    let layer = &tx.doc().layers()[layer_at(tx, parent)?];
    if layer.kind == Kind::Group { Ok(Some(layer.id)) } else { Err(Error::BadGroup) }
}

/// Место в общем списке для слоя, который станет `index`-м снизу внутри группы.
fn place(structure: &Structure, parent: Option<LayerId>, index: Option<usize>) -> Result<usize, Error> {
    let siblings: Vec<usize> = (0..structure.layers.len()).filter(|&at| structure.layers[at].parent == parent).collect();
    let index = index.unwrap_or(siblings.len());
    match siblings.get(index) {
        Some(&at) => Ok(*structure.family(at).start()),
        None if index > siblings.len() => Err(Error::BadIndex { max: siblings.len() }),
        // Верх группы это место прямо под самой группой.
        None => Ok(parent.and_then(|id| structure.layers.iter().position(|l| l.id == id)).unwrap_or(structure.layers.len())),
    }
}

/// Слой под этим в той же группе.
pub fn below(structure: &Structure, at: usize) -> Option<usize> {
    (0..*structure.family(at).start()).rev().find(|&other| structure.layers[other].parent == structure.layers[at].parent)
}

/// Кадр по ссылке из команды.
pub fn frame_id(tx: &Transaction, frame: &Ref) -> Result<FrameId, Error> {
    Ok(tx.doc().frames()[frame_at(tx, frame)?].id)
}
