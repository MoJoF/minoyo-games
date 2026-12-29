//! Готовые файлы для игр и сайтов.

use serde::Deserialize;
use yopix_core::{compose_final, compose_layer, Document, Error, FrameId, LayerId, TagId};

use crate::archive::Writer;
use crate::aseprite;
use crate::picture::Picture;
use crate::raster::{write_gif, write_png};
use crate::sheet::{self, SheetOptions};
use crate::tiled::{build_map, build_tileset, TileOptions};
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
    /// Проект для Aseprite.
    Aseprite,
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
    /// Набор тайлов: картинка и описание для редактора Tiled. Без `tileset` первый.
    Tileset {
        tileset: Option<u32>,
        #[serde(default = "one")]
        scale: u32,
        #[serde(flatten)]
        options: TileOptions,
    },
    /// Карта для Tiled и движков, которые его понимают: описание и картинки её наборов. Без `layer` все слои-карты.
    Tilemap {
        frame: Option<u32>,
        layer: Option<u32>,
        #[serde(default = "one")]
        scale: u32,
        #[serde(flatten)]
        options: TileOptions,
    },
}

fn one() -> u32 {
    1
}

/// Готовый файл.
#[derive(Clone, Debug)]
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
        Export::Aseprite => one("aseprite", "application/octet-stream", aseprite::write(doc)?),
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
            vec![image(doc, format!("{name}.png"), &picture)?, described(format!("{name}.json"), &description)?]
        }
        Export::Tileset { tileset, scale, options } => {
            let name = format!("{name}-tiles");
            let (picture, description) = build_tileset(doc, *tileset, *scale, options, &format!("{name}.png"))?;
            vec![image(doc, format!("{name}.png"), &picture)?, described(format!("{name}.tsj"), &description)?]
        }
        Export::Tilemap { frame, layer, scale, options } => {
            let frame = frame.map_or(doc.frames()[0].id, FrameId);
            let (description, pictures) = build_map(doc, frame, *layer, *scale, options, |set| format!("{name}-tiles-{}.png", set.id.0))?;
            let pictures = pictures.into_iter().map(|(name, picture)| image(doc, name, &picture)).collect::<Result<Vec<_>, _>>()?;
            [vec![described(format!("{name}.tmj"), &description)?], pictures].concat()
        }
    })
}

fn image(doc: &Document, name: String, picture: &Picture) -> Result<Exported, FileError> {
    Ok(Exported { name, mime: "image/png", bytes: write_png(picture, png_palette(doc))? })
}

fn described(name: String, description: &impl serde::Serialize) -> Result<Exported, FileError> {
    Ok(Exported { name, mime: "application/json", bytes: serde_json::to_vec_pretty(description).map_err(FileError::broken)? })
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

pub fn check_scale(scale: u32) -> Result<(), FileError> {
    if (1..=MAX_SCALE).contains(&scale) { Ok(()) } else { Err(Error::Limit { what: "увеличение", max: u64::from(MAX_SCALE) }.into()) }
}

/// Кадр целиком. Без слоя складывает все видимые, кроме образцов.
pub fn shot(doc: &Document, frame: FrameId, layer: Option<LayerId>, scale: u32) -> Result<Picture, FileError> {
    check_scale(scale)?;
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
