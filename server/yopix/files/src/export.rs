//! Готовые файлы для игр и сайтов.

use serde::Deserialize;
use yopix_core::{compose_final, compose_layer, Document, Error, FrameId, LayerId, TagId};

use crate::archive::Writer;
use crate::picture::Picture;
use crate::raster::{write_gif, write_png};
use crate::sheet::{self, SheetOptions};
use crate::yopix::save;
use crate::FileError;

const MAX_SCALE: u32 = 32;

/// Что сохранить. `tag` берёт только кадры этого тега, `scale` увеличивает в целое число раз.
#[derive(Clone, Debug, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(tag = "format", rename_all = "snake_case", deny_unknown_fields)]
pub enum Export {
    /// Проект целиком, без потерь.
    Yopix,
    /// Один кадр. Без `frame` это первый. С `layer` только один слой, даже скрытый.
    Png {
        frame: Option<u32>,
        layer: Option<u32>,
        #[serde(default = "one")]
        scale: u32,
    },
    Gif {
        tag: Option<u32>,
        #[serde(default = "one")]
        scale: u32,
    },
    /// Каждый кадр отдельной картинкой, все вместе в ZIP.
    Sequence {
        tag: Option<u32>,
        #[serde(default = "one")]
        scale: u32,
    },
    /// Все кадры на одной картинке и JSON с их местами и длительностью.
    Sheet {
        tag: Option<u32>,
        #[serde(default = "one")]
        scale: u32,
        #[serde(flatten)]
        options: SheetOptions,
    },
}

fn one() -> u32 {
    1
}

/// Готовый файл.
#[derive(Debug)]
pub struct Exported {
    pub name: String,
    pub mime: &'static str,
    pub bytes: Vec<u8>,
}

/// Готовит файлы. Лист кадров даёт два: картинку и описание.
pub fn export(doc: &Document, what: &Export) -> Result<Vec<Exported>, FileError> {
    let name = file_name(doc.name());
    let one = |extension: &str, mime: &'static str, bytes: Vec<u8>| vec![Exported { name: format!("{name}.{extension}"), mime, bytes }];
    Ok(match what {
        Export::Yopix => one("yopix", "application/zip", save(doc)?),
        Export::Png { frame, layer, scale } => {
            let frame = frame.map_or(doc.frames()[0].id, FrameId);
            let picture = shot(doc, frame, layer.map(LayerId), *scale)?;
            one("png", "image/png", write_png(&picture, png_palette(doc))?)
        }
        Export::Gif { tag, scale } => {
            let tag = tag.map(TagId);
            let repeat = doc.tags().iter().find(|t| Some(t.id) == tag).map_or(0, |t| t.repeat);
            let frames = doc.play_order(tag)?.into_iter().map(|frame| Ok((shot(doc, frame, None, *scale)?, duration(doc, frame)))).collect::<Result<Vec<_>, FileError>>()?;
            one("gif", "image/gif", write_gif(&frames, repeat)?)
        }
        Export::Sequence { tag, scale } => {
            let mut archive = Writer::default();
            for (index, frame) in frames_of(doc, tag.map(TagId))?.into_iter().enumerate() {
                let picture = shot(doc, frame, None, *scale)?;
                archive.add_packed(&format!("{name}-{:03}.png", index + 1), &write_png(&picture, png_palette(doc))?)?;
            }
            one("zip", "application/zip", archive.finish()?)
        }
        Export::Sheet { tag, scale, options } => {
            let (picture, description) = sheet::build(doc, tag.map(TagId), *scale, options, &name)?;
            let json = serde_json::to_vec_pretty(&description).map_err(FileError::broken)?;
            vec![
                Exported { name: format!("{name}.png"), mime: "image/png", bytes: write_png(&picture, png_palette(doc))? },
                Exported { name: format!("{name}.json"), mime: "application/json", bytes: json },
            ]
        }
    })
}

/// Несколько файлов одним ZIP; один файл остаётся как есть.
pub fn bundle(mut files: Vec<Exported>) -> Result<Exported, FileError> {
    if files.len() == 1 {
        return Ok(files.remove(0));
    }
    let name = files.first().map_or("yopix".into(), |file| file.name.rsplit_once('.').map_or(file.name.clone(), |(stem, _)| stem.to_string()));
    let mut archive = Writer::default();
    for file in &files {
        if file.mime.starts_with("image/") { archive.add_packed(&file.name, &file.bytes)? } else { archive.add(&file.name, &file.bytes)? }
    }
    Ok(Exported { name: format!("{name}.zip"), mime: "application/zip", bytes: archive.finish()? })
}

/// Кадр целиком. Без слоя складывает все видимые, кроме образцов.
pub fn shot(doc: &Document, frame: FrameId, layer: Option<LayerId>, scale: u32) -> Result<Picture, FileError> {
    if !(1..=MAX_SCALE).contains(&scale) {
        return Err(Error::Limit { what: "увеличение", max: u64::from(MAX_SCALE) }.into());
    }
    let canvas = doc.canvas();
    let bytes = match layer {
        Some(layer) => compose_layer(doc, layer, frame, canvas)?,
        None => compose_final(doc, frame, canvas)?,
    };
    Picture { width: canvas.width, height: canvas.height, bytes }.scaled(scale)
}

/// Кадры тега по порядку в документе, каждый один раз.
pub fn frames_of(doc: &Document, tag: Option<TagId>) -> Result<Vec<FrameId>, FileError> {
    let shown = doc.play_order(tag)?;
    Ok(doc.frames().iter().map(|frame| frame.id).filter(|id| shown.contains(id)).collect())
}

pub fn duration(doc: &Document, frame: FrameId) -> u32 {
    doc.frames().iter().find(|f| f.id == frame).map_or(100, |f| f.duration_ms)
}

/// С палитрой пишем только индексный документ: у обычного её порядок ни на что не влияет.
fn png_palette(doc: &Document) -> &[yopix_core::Rgba] {
    if doc.mode().is_indexed() { doc.palette() } else { &[] }
}

/// Имя файла из имени документа: без знаков, которые запрещает какая-нибудь система.
fn file_name(name: &str) -> String {
    let clean: String = name.chars().map(|c| if c.is_control() || "/\\:*?\"<>|".contains(c) { '-' } else { c }).collect();
    let clean = clean.trim_matches(|c: char| c == '.' || c.is_whitespace());
    if clean.is_empty() { "yopix".into() } else { clean.into() }
}
