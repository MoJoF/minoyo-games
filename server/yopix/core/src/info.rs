//! Описание документа без пикселей: его показывает редактор и читает Claude. Одинаковое в браузере и на сервере.

use serde::Serialize;

use crate::color::{hex, ColorMode};
use crate::document::{DataId, Document, Frame, FrameId, Layer, LayerId, Tag};
use crate::tiles::{Slice, TilesetId};

/// Документ целиком, кроме пикселей.
#[derive(Serialize)]
pub struct Info<'a> {
    pub name: &'a str,
    pub width: u32,
    pub height: u32,
    pub mode: ColorMode,
    pub revision: u64,
    pub palette: Vec<String>,
    /// Снизу вверх.
    pub layers: &'a [Layer],
    pub frames: &'a [Frame],
    pub tags: &'a [Tag],
    pub cels: Vec<CelInfo>,
    pub tilesets: Vec<TilesetInfo<'a>>,
    pub slices: &'a [Slice],
}

#[derive(Serialize)]
pub struct TilesetInfo<'a> {
    pub id: TilesetId,
    pub name: &'a str,
    pub width: u32,
    pub height: u32,
    /// Номера тайлов в порядке показа.
    pub tiles: Vec<u16>,
}

/// Одна занятая клетка таймлайна.
#[derive(Serialize)]
pub struct CelInfo {
    pub layer: LayerId,
    pub frame: FrameId,
    /// Одинаковое у связанных Cel.
    pub data: DataId,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub opacity: u8,
}

/// Описывает документ.
pub fn info(doc: &Document) -> Info<'_> {
    let cels = doc.cels().map(|(layer, frame, data, cel)| {
        let rect = cel.rect();
        CelInfo { layer, frame, data, x: rect.x, y: rect.y, width: rect.width, height: rect.height, opacity: cel.opacity }
    });
    Info {
        name: doc.name(),
        width: doc.canvas().width,
        height: doc.canvas().height,
        mode: doc.mode(),
        revision: doc.revision(),
        palette: doc.palette().iter().map(|&color| hex(color)).collect(),
        layers: doc.layers(),
        frames: doc.frames(),
        tags: doc.tags(),
        cels: cels.collect(),
        tilesets: doc.tilesets().iter().map(|set| TilesetInfo { id: set.id, name: &set.name, width: set.width, height: set.height, tiles: set.tiles.iter().map(|tile| tile.id).collect() }).collect(),
        slices: doc.slices(),
    }
}
