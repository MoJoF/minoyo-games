//! Палитра и цветовые режимы.

use std::collections::HashMap;

use super::draw::editable;
use crate::color::{ColorMode, Pixel, Rgba};
use crate::command::{Mode, Ref};
use crate::compose::color_of;
use crate::dither::Dither;
use crate::document::{check_palette, CelData, DataId};
use crate::mask::cells;
use crate::transaction::Transaction;
use crate::{color_counts, reduce, Error, Pixels};

/// Узор и его сила от 0 до 100.
type Pattern = (Dither, u8);
const PLAIN: Pattern = (Dither::None, 0);

pub fn set(tx: &mut Transaction, palette: Vec<Rgba>, remap: bool) -> Result<(), Error> {
    let mode = tx.doc().mode();
    check_palette(mode, &palette)?;
    if remap && mode.is_indexed() {
        return repaint(tx, all(tx), mode, palette, PLAIN);
    }
    if let Some(index) = tx.doc().color_beyond(palette.len()) {
        return Err(Error::PaletteColorInUse(index));
    }
    tx.structure().palette = palette;
    Ok(())
}

pub fn collect(tx: &mut Transaction, max: usize) -> Result<(), Error> {
    if !(1..=256).contains(&max) {
        return Err(Error::BadPalette);
    }
    let colors = used(tx, if tx.doc().mode().is_indexed() { max.max(2) - 1 } else { max })?;
    if !tx.doc().mode().is_indexed() {
        tx.structure().palette = colors;
        return Ok(());
    }
    let palette = [vec![[0; 4]], colors].concat();
    repaint(tx, all(tx), ColorMode::Indexed { transparent: 0 }, palette, PLAIN)
}

pub fn apply(tx: &mut Transaction, layer: Option<&Ref>, frame: Option<&Ref>, pattern: Pattern) -> Result<(), Error> {
    let targets = editable(tx, layer, frame)?;
    let (mode, palette) = (tx.doc().mode(), tx.doc().palette().to_vec());
    if mode.is_indexed() {
        return Ok(());   // там и так только цвета палитры
    }
    if !palette.iter().any(|color| color[3] > 0) {
        return Err(Error::BadPalette);
    }
    for id in targets {
        change(tx, id, mode, |color, at| pattern.0.pick(&palette, None, color, pattern.1, at).map_or(color, |index| mode.stored(palette[usize::from(index)])))?;
    }
    Ok(())
}

pub fn convert(tx: &mut Transaction, mode: Mode, pattern: Pattern) -> Result<(), Error> {
    let (old, palette) = (tx.doc().mode(), tx.doc().palette().to_vec());
    match mode {
        Mode::Rgba if old != ColorMode::Rgba => repaint(tx, all(tx), ColorMode::Rgba, palette, PLAIN),
        Mode::Grayscale if old != ColorMode::Grayscale => repaint(tx, all(tx), ColorMode::Grayscale, palette, PLAIN),
        Mode::Indexed if !old.is_indexed() => {
            let mut palette = if palette.iter().any(|color| color[3] > 0) { palette } else { used(tx, 255)? };
            let transparent = match palette.iter().position(|color| color[3] == 0) {
                Some(index) => index as u8,
                None if palette.len() > 255 => return Err(Error::BadPalette),
                None => {
                    palette.insert(0, [0; 4]);
                    0
                }
            };
            repaint(tx, all(tx), ColorMode::Indexed { transparent }, palette, pattern)
        }
        _ => Ok(()),
    }
}

fn all(tx: &Transaction) -> Vec<DataId> {
    tx.doc().data.iter().filter(|(_, data)| data.tile.is_none()).map(|(&id, _)| id).collect()
}

/// Не больше `max` цветов, которыми нарисован весь рисунок.
fn used(tx: &mut Transaction, max: usize) -> Result<Vec<Rgba>, Error> {
    tx.spend(tx.doc().pixel_bytes() as u64)?;
    let doc = tx.doc();
    let colors: Vec<Vec<u8>> = doc.data.values().filter(|data| data.tile.is_none()).map(|data| cells(data.rect()).flat_map(|(x, y)| color_of(doc, data.pixels.pixel((x - data.x) as u32, (y - data.y) as u32))).collect()).collect();
    Ok(reduce(&color_counts(colors.iter().map(|bytes| &bytes[..])), max))
}

/// Переводит содержимое в другой режим и палитру: цвет остаётся прежним, а если его нет в палитре, берётся ближайший.
fn repaint(tx: &mut Transaction, targets: Vec<DataId>, mode: ColorMode, palette: Vec<Rgba>, pattern: Pattern) -> Result<(), Error> {
    check_palette(mode, &palette)?;
    let transparent = mode.transparent();
    if transparent.is_some() && palette.len() < 2 && targets.iter().any(|id| tx.doc().data[id].pixels.bytes().iter().any(|&b| b > 0)) {
        return Err(Error::BadPalette);
    }
    for id in targets {
        change(tx, id, mode, |color, at| match transparent {
            None => mode.stored(color),
            Some(index) if color[3] == 0 => [index, 0, 0, 0],
            Some(index) => {
                let exact = palette.iter().enumerate().position(|(i, c)| *c == color && i != usize::from(index)).map(|i| i as u8);
                [exact.or_else(|| pattern.0.pick(&palette, transparent, color, pattern.1, at)).unwrap_or(index), 0, 0, 0]
            }
        })?;
    }
    let structure = tx.structure();
    (structure.mode, structure.palette) = (mode, palette);
    Ok(())
}

/// Пересчитывает каждый пиксель содержимого. `pick` получает цвет и место на холсте, а отдаёт пиксель нового режима.
fn change(tx: &mut Transaction, id: DataId, mode: ColorMode, pick: impl Fn(Rgba, [i32; 2]) -> Pixel) -> Result<(), Error> {
    let old = tx.doc().data[&id].clone();
    let rect = old.rect();
    tx.spend(rect.area() * 4)?;
    let mut pixels = Pixels::filled(rect.width, rect.height, &mode.blank()[..mode.bytes_per_pixel()]);
    // Одинаковых цветов много, а поиск по палитре долгий. Узор повторяется через 8 пикселей.
    let mut known: HashMap<(Rgba, i32, i32), Pixel> = HashMap::new();
    for (x, y) in cells(rect) {
        let color = color_of(tx.doc(), old.pixels.pixel((x - old.x) as u32, (y - old.y) as u32));
        let new = *known.entry((color, x & 7, y & 7)).or_insert_with(|| if color[3] == 0 { mode.blank() } else { pick(color, [x, y]) });
        pixels.set((x - rect.x) as u32, (y - rect.y) as u32, new);
    }
    let data = CelData { pixels, ..old };
    if tx.doc().data[&id] != data {
        tx.touch(id, rect);
        tx.put(id, data);
    }
    Ok(())
}
