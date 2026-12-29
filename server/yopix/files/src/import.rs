//! Открытие файла: по содержимому, а не по имени.

use serde::Deserialize;
use yopix_core::{color_counts, Document, Limits, Rect, Rgba};

use crate::picture::Picture;
use crate::raster::{read_gif, read_png};
use crate::aseprite::{self, Lost};
use crate::{yopix, FileError};

/// Как разрезать картинку на кадры: размер клетки, отступ от края и промежуток между клетками.
#[derive(Clone, Copy, Debug, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Cut {
    pub width: u32,
    pub height: u32,
    #[serde(default)]
    pub padding: u32,
    #[serde(default)]
    pub spacing: u32,
}

/// Открытый файл.
#[derive(Debug)]
pub struct Opened {
    pub doc: Document,
    /// Чему из файла не нашлось места в документе. Бывает только у файлов Aseprite.
    pub lost: Vec<Lost>,
}

impl From<Document> for Opened {
    fn from(doc: Document) -> Self {
        Opened { doc, lost: Vec::new() }
    }
}

/// Открывает `.yopix`, `.aseprite`, PNG или GIF. `name` и `layer` нужны картинкам: у них нет своих имён.
pub fn open(bytes: &[u8], name: &str, layer: &str, cut: Option<Cut>, limits: &Limits) -> Result<Opened, FileError> {
    if yopix::looks_like(bytes) {
        return Ok(yopix::load(bytes, limits)?.into());
    }
    if aseprite::looks_like(bytes) {
        let (doc, lost) = aseprite::read(bytes, name, limits)?;
        return Ok(Opened { doc, lost });
    }
    let (frames, palette) = if bytes.starts_with(b"\x89PNG") {
        let (picture, palette) = read_png(bytes, limits)?;
        let frames = match cut {
            Some(cut) => pieces(&picture, cut, limits)?,
            None => vec![picture],
        };
        (frames.into_iter().map(|picture| (picture, 100)).collect(), palette)
    } else if bytes.starts_with(b"GIF8") {
        (read_gif(bytes, limits)?, Vec::new())
    } else {
        return Err(FileError::UnknownFormat);
    };
    let size = frames.first().map_or((0, 0), |(picture, _): &(Picture, u32)| (picture.width, picture.height));
    let palette = if palette.is_empty() { few_colors(&frames) } else { palette };
    let pictures = frames.into_iter().map(|(picture, duration)| (duration, picture.bytes)).collect();
    Ok(Document::from_pictures(&title(name), size, palette, layer, pictures, limits)?.into())
}

/// Имя документа из имени файла: без расширения и недопустимых знаков.
pub(crate) fn title(file: &str) -> String {
    let stem = file.rsplit_once('.').map_or(file, |(stem, _)| stem);
    let clean: String = stem.chars().filter(|c| !c.is_control()).take(100).collect();
    if clean.trim().is_empty() { "Рисунок".into() } else { clean }
}

/// Цвета картинки, если их не больше 256: тогда это и есть её палитра.
fn few_colors(frames: &[(Picture, u32)]) -> Vec<Rgba> {
    let counts = color_counts(frames.iter().map(|(picture, _)| &picture.bytes[..]));
    if counts.len() <= 256 { yopix_core::reduce(&counts, 256) } else { Vec::new() }
}

/// Клетки слева направо и сверху вниз. Пустые клетки в конце это обрезок листа, а не кадры.
fn pieces(picture: &Picture, cut: Cut, limits: &Limits) -> Result<Vec<Picture>, FileError> {
    let count = |length: u32, cell: u32| {
        let room = length.saturating_sub(cut.padding.saturating_mul(2)).saturating_add(cut.spacing);
        if cell == 0 { 0 } else { room / cell.saturating_add(cut.spacing) }
    };
    let (columns, rows) = (count(picture.width, cut.width), count(picture.height, cut.height));
    if columns == 0 || rows == 0 {
        return Err(yopix_core::Error::BadSize.into());
    }
    let mut frames = Vec::new();
    for (row, column) in (0..rows).flat_map(|row| (0..columns).map(move |column| (row, column))) {
        let place = |index: u32, cell: u32| (cut.padding + index * (cell + cut.spacing)) as i32;
        let mut piece = Picture::empty(cut.width, cut.height)?;
        piece.paste(picture, Rect::new(place(column, cut.width), place(row, cut.height), cut.width, cut.height), 0, 0);
        frames.push(piece);
        // Не копим кадры сверх предела: их всё равно не примет документ, но пустой хвост ещё может кончиться.
        if frames.len() > limits.frames && frames.last().is_some_and(|piece| piece.drawn().is_some()) {
            return Err(yopix_core::Error::Limit { what: "кадры", max: limits.frames as u64 }.into());
        }
    }
    while frames.len() > 1 && frames.last().is_some_and(|piece| piece.drawn().is_none()) {
        frames.pop();
    }
    Ok(frames)
}
