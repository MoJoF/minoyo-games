//! Формат `.yopix`: обычный ZIP.
//!
//! ```text
//! project.json          {"format": "yopix", "version": 1, "revision": 12}
//! document.json         слои, кадры, палитра, теги, клетки и список содержимого без пикселей
//! pixels/<номер>.rgba   пиксели строками, четыре байта на каждый
//! pixels/<номер>.idx    то же в индексном режиме, один байт на каждый
//! pixels/<номер>.map    клетки карты: номер тайла (два байта, младший первым), поворот и ноль
//! thumbnail.png         первый кадр, не больше 256 пикселей по стороне
//! ```
//!
//! Одинаковые документы дают одинаковые файлы: времени и имени машины внутри нет.
//! Имена внутри архива никогда не становятся путями на диске, лишние записи не читаются.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};
use yopix_core::{compose_final, CelData, ColorMode, DataId, Document, Error, Limits, Pixels, Structure};

use crate::archive::{Reader, Writer};
use crate::picture::Picture;
use crate::raster::write_png;
use crate::FileError;

/// Версия формата. Растёт, когда старый YoPix уже не смог бы открыть новый файл.
pub const VERSION: u32 = 1;
/// Описание документа без пикселей больше не бывает: 64 слоя на 256 кадров это около мегабайта.
const MAX_JSON: u64 = 8 << 20;
const THUMBNAIL: u32 = 256;

#[derive(Serialize, Deserialize)]
struct Project {
    format: String,
    version: u32,
    revision: u64,
}

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Written<S> {
    document: S,
    contents: Vec<Content>,
}

/// Содержимое Cel без пикселей.
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Content {
    id: DataId,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    opacity: u8,
    /// Размер тайла, если это карта; тогда ширина и высота в клетках.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    tile: Option<(u32, u32)>,
}

impl Content {
    fn entry_name(&self, mode: ColorMode) -> String {
        let kind = if self.tile.is_some() { "map" } else if mode.is_indexed() { "idx" } else { "rgba" };
        format!("pixels/{}.{kind}", self.id.0)
    }

    fn bytes_per_pixel(&self, mode: ColorMode) -> usize {
        if self.tile.is_some() { 4 } else { mode.bytes_per_pixel() }
    }

    fn size(&self, mode: ColorMode) -> u64 {
        (u64::from(self.width) * u64::from(self.height)).saturating_mul(self.bytes_per_pixel(mode) as u64)
    }
}

/// Записывает документ.
pub fn save(doc: &Document) -> Result<Vec<u8>, FileError> {
    let contents = doc.contents().iter().map(|(&id, data)| {
        Content { id, x: data.x, y: data.y, width: data.pixels.width(), height: data.pixels.height(), opacity: data.opacity, tile: data.tile }
    });
    let written = Written { document: doc.structure(), contents: contents.collect() };
    let project = Project { format: "yopix".into(), version: VERSION, revision: doc.revision() };
    let mut archive = Writer::default();
    archive.add("project.json", &serde_json::to_vec_pretty(&project).map_err(FileError::broken)?)?;
    archive.add("document.json", &serde_json::to_vec(&written).map_err(FileError::broken)?)?;
    for (content, data) in written.contents.iter().zip(doc.contents().values()) {
        archive.add(&content.entry_name(doc.mode()), data.pixels.bytes())?;
    }
    archive.add_packed("thumbnail.png", &thumbnail(doc)?)?;
    archive.finish()
}

/// Первый кадр в PNG: если он больше 256 пикселей, уменьшенный в целое число раз.
pub fn thumbnail(doc: &Document) -> Result<Vec<u8>, FileError> {
    let canvas = doc.canvas();
    let full = Picture { width: canvas.width, height: canvas.height, bytes: compose_final(doc, doc.frames()[0].id, canvas)? };
    let step = canvas.width.max(canvas.height).div_ceil(THUMBNAIL);
    let mut small = Picture::empty(canvas.width.div_ceil(step), canvas.height.div_ceil(step))?;
    let width = small.width;
    for (index, pixel) in small.bytes.as_chunks_mut::<4>().0.iter_mut().enumerate() {
        let (x, y) = (index as u32 % width * step, index as u32 / width * step);
        *pixel = full.pixels()[(y * full.width + x) as usize];
    }
    write_png(&small, &[])
}

/// Что видно в списке рисунков.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Summary {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub frames: usize,
    pub layers: usize,
    pub revision: u64,
}

/// Кратко о документе.
pub fn summary(doc: &Document) -> Summary {
    let canvas = doc.canvas();
    Summary { name: doc.name().into(), width: canvas.width, height: canvas.height, frames: doc.frames().len(), layers: doc.layers().len(), revision: doc.revision() }
}

/// То же из файла, не распаковывая пиксели.
pub fn peek(bytes: &[u8]) -> Result<Summary, FileError> {
    let (project, written, _) = describe(bytes)?;
    let s = written.document;
    Ok(Summary { name: s.name, width: s.width, height: s.height, frames: s.frames.len(), layers: s.layers.len(), revision: project.revision })
}

/// Похоже ли на `.yopix`: первые байты архива.
pub fn looks_like(bytes: &[u8]) -> bool {
    bytes.starts_with(b"PK\x03\x04")
}

/// Читает всё, кроме пикселей.
fn describe(bytes: &[u8]) -> Result<(Project, Written<Structure>, Reader<'_>), FileError> {
    let archive = Reader::new(bytes)?;
    let project: Project = serde_json::from_slice(&archive.read("project.json", MAX_JSON)?).map_err(FileError::broken)?;
    if project.format != "yopix" || project.version == 0 {
        return Err(FileError::UnknownFormat);
    }
    if project.version > VERSION {
        return Err(FileError::Newer(project.version));
    }
    let written = serde_json::from_slice(&archive.read("document.json", MAX_JSON)?).map_err(FileError::broken)?;
    Ok((project, written, archive))
}

/// Читает документ. Любая неправильность в файле это ошибка, а не испорченный документ.
pub fn load(bytes: &[u8], limits: &Limits) -> Result<Document, FileError> {
    let (project, written, archive) = describe(bytes)?;
    let mode = written.document.mode;
    // Сначала пределы, потом чтение: обещанный размер мог бы занять всю память.
    let promised: u64 = written.contents.iter().map(|c| c.size(mode)).fold(0, u64::saturating_add);
    if promised > limits.pixel_bytes as u64 {
        return Err(Error::Limit { what: "пиксели документа", max: limits.pixel_bytes as u64 }.into());
    }
    if written.contents.iter().map(|c| c.id).collect::<BTreeSet<_>>().len() != written.contents.len() {
        return Err(FileError::broken("содержимое записано дважды"));
    }
    let mut data = BTreeMap::new();
    for content in &written.contents {
        let bytes = archive.read(&content.entry_name(mode), content.size(mode))?;
        let pixels = Pixels::from_bytes(content.width, content.height, content.bytes_per_pixel(mode), bytes).ok_or_else(|| FileError::broken("не хватает пикселей"))?;
        data.insert(content.id, CelData { x: content.x, y: content.y, opacity: content.opacity, pixels, tile: content.tile });
    }
    Ok(Document::restore(written.document, project.revision, data, limits)?)
}
