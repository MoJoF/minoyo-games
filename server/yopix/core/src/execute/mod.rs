//! Выполнение одной команды: проверка входных данных и изменение документа через [`Transaction`].

mod copies;
mod draw;
mod select;
mod sprite;
mod tags;
mod transform;

pub(crate) use draw::{bounds, color_source};

use std::collections::HashMap;

use crate::command::{Command, Ref};
use crate::document::{check_name, check_palette, Frame, FrameId, Layer, LayerId, DEFAULT_DURATION, MAX_DURATION};
use crate::mask::Mask;
use crate::transaction::Transaction;
use crate::{Error, Rect, MAX_COORDINATE};

/// Выполняет команду. Возвращает номер созданного слоя или кадра. После ошибки пакет надо откатить.
pub(crate) fn execute(tx: &mut Transaction, command: &Command) -> Result<Option<u32>, Error> {
    match command {
        Command::CreateLayer { name, index, alias } => return create_layer(tx, name, *index, alias.as_deref()).map(Some),
        Command::SetLayer { layer, name, visible, locked, opacity } => {
            let at = layer_at(tx, layer)?;
            let name = name.as_deref().map(check_name).transpose()?;
            let layer = &mut tx.structure().layers[at];
            layer.name = name.unwrap_or_else(|| std::mem::take(&mut layer.name));
            layer.visible = visible.unwrap_or(layer.visible);
            layer.locked = locked.unwrap_or(layer.locked);
            layer.opacity = opacity.unwrap_or(layer.opacity);
        }
        Command::MoveLayer { layer, index } => {
            let at = layer_at(tx, layer)?;
            shift(&mut tx.structure().layers, at, *index)?;
        }
        Command::DeleteLayer { layer } => {
            let at = layer_at(tx, layer)?;
            let id = unlocked(tx, at)?;
            tx.structure().layers.remove(at);
            delete_cels(tx, |cell| cell.0 == id);
        }
        Command::DuplicateLayer { layer, name, alias } => return copies::duplicate_layer(tx, layer, name.as_deref(), alias.as_deref()).map(Some),
        Command::MergeLayerDown { layer } => copies::merge_down(tx, layer)?,
        Command::CreateFrame { index, duration_ms, alias } => return create_frame(tx, *index, *duration_ms, alias.as_deref()).map(Some),
        Command::DuplicateFrame { frame, link, alias } => return copies::duplicate_frame(tx, frame, *link, alias.as_deref()).map(Some),
        Command::SetFrame { frame, duration_ms } => {
            let at = frame_at(tx, frame)?;
            tx.structure().frames[at].duration_ms = check_duration(*duration_ms)?;
        }
        Command::MoveFrame { frame, index } => {
            let at = frame_at(tx, frame)?;
            tags::follow_move(tx, at, *index)?;
        }
        Command::DeleteFrame { frame } => {
            let at = frame_at(tx, frame)?;
            if tx.doc().frames().len() == 1 {
                return Err(Error::LastFrame);
            }
            tags::before_delete(tx, at);
            let id = tx.structure().frames.remove(at).id;
            delete_cels(tx, |cell| cell.1 == id);
        }
        Command::SetCel { layer, frame, x, y, opacity } => {
            let cell = editable_cell(tx, layer, frame)?;
            let (id, data) = tx.doc().cel(cell.0, cell.1).ok_or(Error::NoCel)?;
            let (x, y, opacity) = (x.unwrap_or(data.x), y.unwrap_or(data.y), opacity.unwrap_or(data.opacity));
            check_point([x, y])?;
            tx.place(id, x, y, opacity);
        }
        Command::DeleteCel { layer, frame } => {
            let cell = editable_cell(tx, layer, frame)?;
            tx.doc().cel(cell.0, cell.1).ok_or(Error::NoCel)?;
            delete_cels(tx, |other| other == cell);
        }
        Command::CopyCel { layer, frame, to_layer, to_frame, moves } => copies::copy_cel(tx, layer, frame, to_layer.as_ref(), to_frame.as_ref(), *moves)?,
        Command::LinkCel { layer, frame, to } => {
            let from = editable_cell(tx, layer, frame)?;
            let to = editable_cell(tx, layer, to)?;
            let (id, _) = tx.doc().cel(from.0, from.1).ok_or(Error::NoCel)?;
            if let Some(old) = tx.structure().cels.insert(to, id) {
                tx.release(old);
            }
        }
        Command::UnlinkCel { layer, frame } => {
            let cell = editable_cell(tx, layer, frame)?;
            let (id, _) = tx.doc().cel(cell.0, cell.1).ok_or(Error::NoCel)?;
            if tx.doc().structure.cels.values().filter(|&&other| other == id).count() > 1 {
                let copy = copies::duplicate_data(tx, id)?;
                tx.structure().cels.insert(cell, copy);
            }
        }
        Command::CreateTag { name, from, to, direction, repeat } => return tags::create(tx, name, from, to, *direction, *repeat).map(Some),
        Command::SetTag { tag, name, from, to, direction, repeat } => tags::set(tx, *tag, name.as_deref(), from.as_ref(), to.as_ref(), *direction, *repeat)?,
        Command::DeleteTag { tag } => {
            let at = tags::tag_at(tx, *tag)?;
            tx.structure().tags.remove(at);
        }
        Command::DrawPath { layer, frame, points, closed, size, brush, pixel_perfect, color, ink } => {
            let mask = draw::path(tx, points, *closed, *size, *brush, *pixel_perfect)?;
            draw::stroke(tx, layer, frame, mask, color, *ink)?;
        }
        Command::DrawRectangle { layer, frame, x, y, width, height, filled, color, ink } => {
            let mask = Mask::rectangle(shape(*x, *y, *width, *height)?, *filled, tx.reach());
            draw::stroke(tx, layer, frame, mask, color, *ink)?;
        }
        Command::DrawEllipse { layer, frame, x, y, width, height, filled, color, ink } => {
            let mask = Mask::ellipse(shape(*x, *y, *width, *height)?, *filled, tx.reach());
            draw::stroke(tx, layer, frame, mask, color, *ink)?;
        }
        Command::DrawPolygon { layer, frame, points, filled, color, ink } => {
            let mask = draw::polygon(tx, points, *filled)?;
            draw::stroke(tx, layer, frame, mask, color, *ink)?;
        }
        Command::DrawRows { layer, frame, x, y, rows, legend, ink } => draw::rows(tx, layer, frame, [*x, *y], rows, legend, *ink)?,
        Command::DrawBitmap { layer, frame, x, y, width, height, format, data, nearest, place, ink } => {
            let stamp = draw::bitmap(tx, shape(*x, *y, *width, *height)?, *format, data, *nearest)?;
            let stamp = transform::placed(tx, stamp, place)?;
            let cell = editable_cell(tx, layer, frame)?;
            draw::lay(tx, cell, stamp.rect, *ink, |x, y| stamp.at(x, y))?;
            tx.selection = Some(stamp.mask(tx.doc().canvas()));
        }
        Command::Fill { layer, frame, color, ink } => {
            let mask = Mask::rectangle(tx.doc().canvas(), true, tx.doc().canvas());
            draw::stroke(tx, layer, frame, mask, color, *ink)?;
        }
        Command::FillArea { layer, frame, x, y, color, tolerance, contiguous, all_layers, ink } => {
            let cell = editable_cell(tx, layer, frame)?;
            let mask = select::similar(tx, cell, [*x, *y], *tolerance, *contiguous, *all_layers)?;
            draw::stroke(tx, layer, frame, mask, color, *ink)?;
        }
        Command::ReplaceColor { from, to, tolerance, layer, frame } => draw::replace_color(tx, from, to, *tolerance, layer.as_ref(), frame.as_ref())?,
        Command::Select { area, mode } => select::select(tx, area, *mode)?,
        Command::Mirror { x, y } => tx.mirror = (*x, *y),
        Command::Transform { layer, frame, place, copy } => transform::transform(tx, layer, frame, place, *copy)?,
        Command::ResizeCanvas { width, height, x, y } => sprite::resize_canvas(tx, *width, *height, *x, *y)?,
        Command::ScaleSprite { width, height } => sprite::scale(tx, *width, *height)?,
        Command::RenameSprite { name } => {
            let name = check_name(name)?;
            tx.structure().name = name;
        }
        Command::SetPalette { colors } => {
            let palette: Vec<_> = colors.iter().map(|hex| hex.0).collect();
            check_palette(tx.doc().mode(), &palette)?;
            if let Some(index) = tx.doc().color_beyond(palette.len()) {
                return Err(Error::PaletteColorInUse(index));
            }
            tx.structure().palette = palette;
        }
    }
    Ok(None)
}

fn create_layer(tx: &mut Transaction, name: &str, index: Option<usize>, alias: Option<&str>) -> Result<u32, Error> {
    let name = check_name(name)?;
    let index = check_place(index, tx.doc().layers().len(), tx.limits.layers, "слои")?;
    let id = LayerId(tx.next_id()?);
    remember(&mut tx.layer_names, alias, id)?;
    tx.structure().layers.insert(index, Layer { id, name, visible: true, locked: false, opacity: 255 });
    Ok(id.0)
}

fn create_frame(tx: &mut Transaction, index: Option<usize>, duration_ms: Option<u32>, alias: Option<&str>) -> Result<u32, Error> {
    let duration_ms = check_duration(duration_ms.unwrap_or(DEFAULT_DURATION))?;
    let index = check_place(index, tx.doc().frames().len(), tx.limits.frames, "кадры")?;
    let id = FrameId(tx.next_id()?);
    remember(&mut tx.frame_names, alias, id)?;
    tx.structure().frames.insert(index, Frame { id, duration_ms });
    Ok(id.0)
}

/// Убирает Cel, которые подходят под условие, и их содержимое, если оно больше никому не нужно.
fn delete_cels(tx: &mut Transaction, doomed: impl Fn((LayerId, FrameId)) -> bool) {
    let mut freed = Vec::new();
    tx.structure().cels.retain(|&cell, &mut id| {
        let stays = !doomed(cell);
        if !stays {
            freed.push(id);
        }
        stays
    });
    freed.into_iter().for_each(|id| tx.release(id));
}

/// Слой и кадр, если слой не заблокирован.
fn editable_cell(tx: &Transaction, layer: &Ref, frame: &Ref) -> Result<(LayerId, FrameId), Error> {
    let layer = unlocked(tx, layer_at(tx, layer)?)?;
    Ok((layer, tx.doc().frames()[frame_at(tx, frame)?].id))
}

fn unlocked(tx: &Transaction, at: usize) -> Result<LayerId, Error> {
    let layer = &tx.doc().layers()[at];
    if layer.locked { Err(Error::LayerLocked) } else { Ok(layer.id) }
}

/// Место слоя в списке по ссылке из команды.
fn layer_at(tx: &Transaction, layer: &Ref) -> Result<usize, Error> {
    let id = match layer {
        Ref::Id(id) => Some(LayerId(*id)),
        Ref::Alias(name) => tx.layer_names.get(name).copied(),
    };
    tx.doc().layers().iter().position(|l| Some(l.id) == id).ok_or_else(|| Error::UnknownLayer(spell(layer)))
}

/// Место кадра в списке по ссылке из команды.
fn frame_at(tx: &Transaction, frame: &Ref) -> Result<usize, Error> {
    let id = match frame {
        Ref::Id(id) => Some(FrameId(*id)),
        Ref::Alias(name) => tx.frame_names.get(name).copied(),
    };
    tx.doc().frames().iter().position(|f| Some(f.id) == id).ok_or_else(|| Error::UnknownFrame(spell(frame)))
}

fn spell(reference: &Ref) -> String {
    match reference {
        Ref::Id(id) => id.to_string(),
        Ref::Alias(name) => name.clone(),
    }
}

/// Запоминает временное имя, если команда его даёт.
fn remember<T>(names: &mut HashMap<String, T>, alias: Option<&str>, id: T) -> Result<(), Error> {
    let Some(alias) = alias else { return Ok(()) };
    if alias.len() < 2 || !alias.starts_with('$') || names.contains_key(alias) {
        return Err(Error::BadAlias(alias.to_string()));
    }
    names.insert(alias.to_string(), id);
    Ok(())
}

/// Место для нового элемента в списке из `length`; без указания в конец.
fn check_place(index: Option<usize>, length: usize, max: usize, what: &'static str) -> Result<usize, Error> {
    if length >= max {
        return Err(Error::Limit { what, max: max as u64 });
    }
    let index = index.unwrap_or(length);
    if index > length { Err(Error::BadIndex { max: length }) } else { Ok(index) }
}

/// Переставляет элемент на новое место, остальные сдвигаются.
fn shift<T>(list: &mut Vec<T>, from: usize, to: usize) -> Result<(), Error> {
    if to >= list.len() {
        return Err(Error::BadIndex { max: list.len() - 1 });
    }
    let item = list.remove(from);
    list.insert(to, item);
    Ok(())
}

fn check_point(point: [i32; 2]) -> Result<(), Error> {
    let near = point.iter().all(|c| (-MAX_COORDINATE..=MAX_COORDINATE).contains(c));
    if near { Ok(()) } else { Err(Error::BadCoordinate) }
}

fn check_duration(ms: u32) -> Result<u32, Error> {
    if (1..=MAX_DURATION).contains(&ms) { Ok(ms) } else { Err(Error::BadDuration) }
}

/// Прямоугольник фигуры из команды.
fn shape(x: i32, y: i32, width: u32, height: u32) -> Result<Rect, Error> {
    if width == 0 || height == 0 {
        return Err(Error::BadSize);
    }
    check_point([x, y])?;
    let longest = 2 * MAX_COORDINATE as u32;
    if width.max(height) > longest { Err(Error::BadCoordinate) } else { Ok(Rect::new(x, y, width, height)) }
}
