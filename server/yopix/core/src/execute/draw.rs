//! Рисование: маска или готовые пиксели ложатся на слой в кадре.

use std::collections::BTreeMap;

use base64::prelude::{Engine, BASE64_STANDARD};

use super::layers::frame_id;
use super::{tiles, check_point, editable_cell, layer_at};
use crate::color::{difference, nearest, Color, ColorMode, Ink, Pixel, Rgba};
use crate::command::{BitmapFormat, Ref};
use crate::compose::{color_of, compose_final};
use crate::document::{CelData, DataId, Document, FrameId, Layer, LayerId};
use crate::font;
use crate::mask::{cells, path_length, trace, Brush, Line, Mask};
use crate::stamp::Stamp;
use crate::transaction::{Texture, Transaction};
use crate::{Error, Rect};

const MAX_BRUSH: u32 = 64;
/// Самая длинная надпись.
const MAX_TEXT: usize = 1000;

pub fn path(tx: &mut Transaction, points: &[[i32; 2]], closed: bool, size: u32, brush: Brush, pixel_perfect: bool) -> Result<Option<Mask>, Error> {
    if !(1..=MAX_BRUSH).contains(&size) {
        return Err(Error::BadBrush);
    }
    check_points(points)?;
    tx.spend(path_length(points, closed) * u64::from(size * size))?;
    Ok(Mask::path(points, closed, Line { size, brush, pixel_perfect }, tx.reach()))
}

pub fn polygon(tx: &mut Transaction, points: &[[i32; 2]], filled: bool) -> Result<Option<Mask>, Error> {
    check_points(points)?;
    // Каждая строка холста проверяет каждую сторону.
    tx.spend(path_length(points, true) + points.len() as u64 * u64::from(tx.reach().height))?;
    Ok(Mask::polygon(points, filled, tx.reach()))
}

fn check_points(points: &[[i32; 2]]) -> Result<(), Error> {
    if points.is_empty() {
        return Err(Error::EmptyPath);
    }
    points.iter().try_for_each(|&point| check_point(point))
}

/// Красит маску одним цветом, вместе с её повторами: зеркалами, поворотами и краями без шва.
pub fn stroke(tx: &mut Transaction, layer: &Ref, frame: &Ref, mask: Option<Mask>, color: &Color, ink: Ink) -> Result<(), Error> {
    let cell = editable_cell(tx, layer, frame)?;
    let value = pixel(tx, *color)?;
    let Some(mask) = mask else { return Ok(()) };
    tx.spend(mask.rect().area())?;
    let Some(mask) = tx.symmetry.mask(mask, tx.doc().canvas()) else { return Ok(()) };
    let texture = tx.texture;
    let textured = move |x: i32, y: i32| match texture {
        Some(Texture { pattern, share, second }) if share <= pattern.threshold(x, y) => second,
        _ => Some(value),
    };
    if tx.ramp.is_empty() {
        return lay(tx, cell, mask.rect(), ink, |x, y| if mask.covers(x, y) { textured(x, y) } else { None });
    }
    // Тени: цвет берётся не из команды, а из ряда, по тому пикселю, что уже нарисован.
    let Some(data) = tx.doc().source(cell.0, cell.1) else { return Ok(()) };
    let Some(area) = mask.rect().intersect(&data.rect()) else { return Ok(()) };
    let shaded = Stamp::new(area, |x, y| {
        let old = data.at(x, y);
        let place = tx.ramp.iter().position(|&color| color == old)?;
        let next = tx.ramp.get(place + 1).copied()?;
        (mask.covers(x, y) && textured(x, y) == Some(value)).then_some(next)
    });
    lay(tx, cell, area, Ink::Replace, |x, y| shaded.at(x, y))
}

/// Форма надписи. None, если в тексте одни пробелы.
pub fn text(tx: &mut Transaction, at: [i32; 2], text: &str, scale: u32) -> Result<Option<Mask>, Error> {
    check_point(at)?;
    if !(1..=16).contains(&scale) || text.chars().count() > MAX_TEXT {
        return Err(Error::BadText);
    }
    let dots = font::dots(text).map_err(Error::NoGlyph)?;
    let side = scale as i32;
    let squares: Vec<Rect> = dots.iter().map(|[x, y]| Rect::new(at[0] + x * side, at[1] + y * side, scale, scale)).collect();
    let Some(area) = squares.iter().copied().reduce(|a, b| a.union(&b)).and_then(|area| area.intersect(&tx.reach())) else { return Ok(None) };
    tx.spend(area.area() + squares.len() as u64 * Rect::new(0, 0, scale, scale).area())?;
    let mut shape = Stamp::new(area, |_, _| None);
    for (x, y) in squares.iter().filter_map(|square| square.intersect(&area)).flat_map(cells) {
        shape.set(x, y, [0; 4]);
    }
    Ok(Some(shape.mask(area)))
}

/// Ставит картинку в точки, а со `spacing` и по пути между ними. С `color` от картинки остаётся только форма.
#[allow(clippy::too_many_arguments)]
pub fn brush(tx: &mut Transaction, layer: &Ref, frame: &Ref, points: &[[i32; 2]], brush: Stamp, spacing: u32, color: Option<&Color>, ink: Ink) -> Result<(), Error> {
    check_points(points)?;
    let cell = editable_cell(tx, layer, frame)?;
    let Rect { width, height, .. } = brush.rect;
    if width.max(height) > MAX_BRUSH {
        return Err(Error::BadBrush);
    }
    let color = color.map(|&color| pixel(tx, color)).transpose()?;
    let places = if spacing == 0 {
        points.to_vec()
    } else {
        tx.spend(path_length(points, false))?;
        trace(points, false).into_iter().step_by(spacing as usize).collect()
    };
    tx.spend(places.len() as u64 * brush.rect.area())?;
    let corner = |[x, y]: [i32; 2]| Rect::new(x - (width / 2) as i32, y - (height / 2) as i32, width, height);
    let area = places.iter().map(|&place| corner(place)).reduce(|a, b| a.union(&b)).and_then(|area| area.intersect(&tx.reach()));
    let Some(area) = area else { return Ok(()) };
    tx.spend(area.area())?;
    let mut trail = Stamp::new(area, |_, _| None);
    for place in places {
        let at = corner(place);
        for (x, y) in at.intersect(&area).into_iter().flat_map(cells) {
            if let Some(value) = brush.at(x - at.x, y - at.y) {
                trail.set(x, y, color.unwrap_or(value));
            }
        }
    }
    let Some(trail) = tx.symmetry.stamp(trail, tx.doc().canvas()) else { return Ok(()) };
    lay(tx, cell, trail.rect, ink, |x, y| trail.at(x, y))
}

/// Кладёт пиксели на слой в кадре, внутри холста и выделения. Если там пусто, создаёт Cel; если не хватает места, расширяет его.
pub fn lay(tx: &mut Transaction, cell: (LayerId, FrameId), area: Rect, ink: Ink, value: impl Fn(i32, i32) -> Option<Pixel>) -> Result<(), Error> {
    let Some(area) = area.intersect(&tx.doc().canvas()) else { return Ok(()) };
    tx.spend(area.area())?;
    let blank = tx.doc().mode().blank();
    let selection = tx.selection.clone();
    let value = |x: i32, y: i32| {
        let allowed = selection.as_ref().is_none_or(|mask| mask.covers(x, y));
        // Прозрачное поверх ничего не меняет.
        if allowed { value(x, y).filter(|&pixel| ink == Ink::Replace || pixel != blank) } else { None }
    };
    if tx.doc().tileset_of(cell.0).is_some() {
        return tiles::draw(tx, cell, area, ink, value);
    }
    let id = match (tx.doc().cel(cell.0, cell.1).map(|(id, _)| id), bounds(area, |x, y| value(x, y).is_some_and(|pixel| pixel != blank))) {
        (Some(id), None) => id,
        (None, None) => return Ok(()),
        (Some(id), Some(colored)) => {
            tx.grow(id, colored)?;
            id
        }
        (None, Some(rect)) => {
            let pixels = tx.allocate(rect, None)?;
            let id = DataId(tx.next_id()?);
            tx.put(id, CelData { x: rect.x, y: rect.y, opacity: 255, pixels, tile: None });
            tx.structure().cels.insert(cell, id);
            id
        }
    };
    if let Some(changed) = bounds(area, |x, y| value(x, y).is_some()) {
        tx.paint(id, changed, ink, value);
    }
    Ok(())
}

/// Наименьший прямоугольник внутри `area`, вне которого условие не выполняется нигде.
pub fn bounds(area: Rect, wanted: impl Fn(i32, i32) -> bool) -> Option<Rect> {
    let mut found: Option<(i32, i32, i32, i32)> = None;
    for (x, y) in cells(area).filter(|&(x, y)| wanted(x, y)) {
        let (left, top, right, _) = found.unwrap_or((x, y, x, y));
        found = Some((left.min(x), top, right.max(x), y));
    }
    found.map(|(left, top, right, bottom)| Rect::new(left, top, (right - left + 1) as u32, (bottom - top + 1) as u32))
}

/// Пиксель для цвета из команды в режиме документа.
pub fn pixel(tx: &Transaction, color: Color) -> Result<Pixel, Error> {
    let palette = tx.doc().palette();
    match (tx.doc().mode(), color) {
        (mode @ (ColorMode::Rgba | ColorMode::Grayscale), Color::Hex(hex)) => Ok(mode.stored(hex.0)),
        (mode @ (ColorMode::Rgba | ColorMode::Grayscale), Color::Index(index)) => palette.get(usize::from(index)).map(|&color| mode.stored(color)).ok_or(Error::ColorNotInPalette),
        (ColorMode::Indexed { .. }, Color::Index(index)) if usize::from(index) < palette.len() => Ok([index, 0, 0, 0]),
        (ColorMode::Indexed { transparent }, Color::Hex(hex)) => in_palette(palette, transparent, hex.0, false),
        (ColorMode::Indexed { .. }, Color::Index(_)) => Err(Error::ColorNotInPalette),
    }
}

/// Номер цвета в палитре: такой же цвет, а если можно, то ближайший.
fn in_palette(palette: &[Rgba], transparent: u8, color: Rgba, any: bool) -> Result<Pixel, Error> {
    if color[3] == 0 {
        return Ok([transparent, 0, 0, 0]);
    }
    let exact = palette.iter().enumerate().position(|(i, c)| *c == color && i != usize::from(transparent)).map(|i| i as u8);
    let found = exact.or_else(|| if any { nearest(palette, Some(transparent), color) } else { None });
    found.map(|index| [index, 0, 0, 0]).ok_or(Error::ColorNotInPalette)
}

/// Картинка из строк, с левым верхним углом в начале холста.
pub fn picture(tx: &mut Transaction, rows: &[String], legend: &BTreeMap<char, Color>) -> Result<Stamp, Error> {
    let width = rows.iter().map(|row| row.chars().count()).max().unwrap_or(0);
    tx.spend(width as u64 * rows.len() as u64)?;
    if width == 0 {
        return Err(Error::BadSize);
    }
    let colors: BTreeMap<char, Pixel> = legend.iter().map(|(&sign, &color)| pixel(tx, color).map(|value| (sign, value))).collect::<Result<_, _>>()?;
    let mut picture = vec![None; width * rows.len()];
    for (row, line) in rows.iter().zip(picture.chunks_mut(width)) {
        for (sign, target) in row.chars().zip(line) {
            *target = match colors.get(&sign) {
                Some(&value) => Some(value),
                None if sign == '.' || sign == ' ' => None,
                None => return Err(Error::UnknownSign(sign)),
            };
        }
    }
    Ok(Stamp { rect: Rect::new(0, 0, width as u32, rows.len() as u32), cells: picture })
}

pub fn rows(tx: &mut Transaction, layer: &Ref, frame: &Ref, [x, y]: [i32; 2], rows: &[String], legend: &BTreeMap<char, Color>, ink: Ink) -> Result<(), Error> {
    check_point([x, y])?;
    let cell = editable_cell(tx, layer, frame)?;
    if rows.iter().all(String::is_empty) {
        return Ok(());
    }
    let mut stamp = picture(tx, rows, legend)?;
    (stamp.rect.x, stamp.rect.y) = (x, y);
    let Some(stamp) = tx.symmetry.stamp(stamp, tx.doc().canvas()) else { return Ok(()) };
    lay(tx, cell, stamp.rect, ink, |x, y| stamp.at(x, y))
}

/// Разбирает присланные пиксели. Прозрачные считаются пустыми.
pub fn bitmap(tx: &mut Transaction, rect: Rect, format: BitmapFormat, data: &str, any: bool) -> Result<Stamp, Error> {
    tx.spend(rect.area())?;
    let size = if format == BitmapFormat::Rgba { 4 } else { 1 };
    let expected = rect.area() * size as u64;
    // Длину проверяем до разбора: чужое огромное поле не должно занять память.
    if data.len() as u64 > expected.div_ceil(3) * 4 {
        return Err(Error::BadBitmap("байт больше, чем нужно для такого размера"));
    }
    let bytes = BASE64_STANDARD.decode(data).map_err(|_| Error::BadBitmap("это не base64"))?;
    if bytes.len() as u64 != expected {
        return Err(Error::BadBitmap("число байт не равно ширине, умноженной на высоту и на байты пикселя"));
    }
    let (mode, palette) = (tx.doc().mode(), tx.doc().palette());
    let mut known: BTreeMap<Rgba, Pixel> = BTreeMap::new();
    let mut read = |chunk: &[u8]| -> Result<Option<Pixel>, Error> {
        let value = match (mode, chunk) {
            (ColorMode::Rgba | ColorMode::Grayscale, &[r, g, b, a]) => mode.stored([r, g, b, a]),
            (ColorMode::Indexed { transparent }, &[r, g, b, a]) => match known.get(&[r, g, b, a]) {
                Some(&value) => value,
                None => *known.entry([r, g, b, a]).or_insert(in_palette(palette, transparent, [r, g, b, a], any)?),
            },
            (ColorMode::Rgba | ColorMode::Grayscale, &[index]) => palette.get(usize::from(index)).map(|&color| mode.stored(color)).ok_or(Error::ColorNotInPalette)?,
            (ColorMode::Indexed { .. }, &[index]) if usize::from(index) < palette.len() => [index, 0, 0, 0],
            _ => return Err(Error::ColorNotInPalette),
        };
        Ok((value != mode.blank()).then_some(value))
    };
    let cells = bytes.chunks_exact(size).map(&mut read).collect::<Result<_, _>>()?;
    Ok(Stamp { rect, cells })
}

/// Содержимое незаблокированных слоёв: всё или только названный слой и кадр. Вместо карт берёт их тайлы.
pub fn editable(tx: &Transaction, layer: Option<&Ref>, frame: Option<&Ref>) -> Result<Vec<DataId>, Error> {
    let doc = tx.doc();
    let layer = layer.map(|layer| layer_at(tx, layer)).transpose()?.map(|at| &doc.layers()[at]);
    if layer.is_some_and(|layer| doc.structure.is_locked(layer)) {
        return Err(Error::LayerLocked);
    }
    let frame = frame.map(|frame| frame_id(tx, frame)).transpose()?;
    // Группа в команде значит все слои в ней.
    let wanted = |l: &Layer| layer.is_none_or(|w| w.id == l.id || doc.structure.ancestors(l).any(|group| group.id == w.id));
    let layers: Vec<LayerId> = doc.layers().iter().filter(|l| !doc.structure.is_locked(l) && wanted(l)).map(|l| l.id).collect();
    let chosen = doc.cels().filter(|(l, f, ..)| layers.contains(l) && frame.is_none_or(|wanted| wanted == *f));
    let mut found: Vec<DataId> = chosen.filter(|(.., data)| data.tile.is_none()).map(|(_, _, id, _)| id).collect();
    // Пока выделена часть холста, тайлы не трогаем: у них своих мест на холсте нет.
    let sets = doc.tilesets().iter().filter(|set| tx.selection.is_none() && {
        let mut maps = doc.layers().iter().filter(|l| l.tileset == Some(set.id)).peekable();
        if maps.peek().is_none() { layer.is_none() } else { maps.all(|l| layers.contains(&l.id)) }
    });
    found.extend(sets.flat_map(|set| &set.tiles).map(|tile| tile.data));
    found.sort_unstable();
    found.dedup();
    Ok(found)
}

pub fn replace_color(tx: &mut Transaction, from: &Color, to: &Color, tolerance: u8, layer: Option<&Ref>, frame: Option<&Ref>) -> Result<(), Error> {
    let targets = editable(tx, layer, frame)?;
    let (from, to) = (pixel(tx, *from)?, pixel(tx, *to)?);
    let wanted = color_of(tx.doc(), from);
    for id in targets {
        let old = tx.doc().data[&id].clone();
        tx.spend(old.rect().area())?;
        let selection = tx.selection.clone();
        let doc = tx.doc();
        let stamp = Stamp::new(old.rect(), |x, y| {
            let pixel = old.pixels.pixel((x - old.x) as u32, (y - old.y) as u32);
            let same = pixel == from || (tolerance > 0 && difference(color_of(doc, pixel), wanted) <= tolerance);
            (same && selection.as_ref().is_none_or(|mask| mask.covers(x, y))).then_some(to)
        });
        tx.paint(id, stamp.rect, Ink::Replace, |x, y| stamp.at(x, y));
    }
    Ok(())
}

/// Цвет пикселя холста на одном слое или на готовой картинке из всех слоёв.
pub fn color_source(doc: &Document, cell: (LayerId, FrameId), all_layers: bool) -> Result<Box<dyn Fn(i32, i32) -> Rgba + '_>, Error> {
    let canvas = doc.canvas();
    if all_layers {
        let picture = compose_final(doc, cell.1, canvas)?;
        return Ok(Box::new(move |x, y| {
            let at = (y as usize * canvas.width as usize + x as usize) * 4;
            [picture[at], picture[at + 1], picture[at + 2], picture[at + 3]]
        }));
    }
    let data = doc.source(cell.0, cell.1);
    Ok(Box::new(move |x, y| match &data {
        Some(data) if data.rect().contains(&Rect::new(x, y, 1, 1)) => color_of(doc, data.at(x, y)),
        _ => [0; 4],
    }))
}
