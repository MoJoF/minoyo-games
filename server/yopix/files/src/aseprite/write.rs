//! Запись. Пишет то же, что понимает чтение: слои, связанное содержимое, карты, теги, области, палитру.

use std::collections::HashMap;
use std::io::Write;

use flate2::write::ZlibEncoder;
use flate2::Compression;
use yopix_core::{Cell, CelData, ColorMode, Direction, Document, Error, Kind, LayerId, Tileset};

use super::{chunk, flag, tile, BLENDS, FRAME_MAGIC, MAGIC};
use crate::FileError;

/// Байты, которые дописывают по порядку.
#[derive(Default)]
struct Out(Vec<u8>);

impl Out {
    fn bytes(&mut self, bytes: &[u8]) -> &mut Self {
        self.0.extend_from_slice(bytes);
        self
    }
    fn zeros(&mut self, count: usize) -> &mut Self {
        self.0.resize(self.0.len() + count, 0);
        self
    }
    fn u8(&mut self, value: u8) -> &mut Self {
        self.bytes(&[value])
    }
    fn u16(&mut self, value: u16) -> &mut Self {
        self.bytes(&value.to_le_bytes())
    }
    fn u32(&mut self, value: u32) -> &mut Self {
        self.bytes(&value.to_le_bytes())
    }
    fn i32(&mut self, value: i32) -> &mut Self {
        self.bytes(&value.to_le_bytes())
    }
    /// Имя не длиннее 100 знаков, поэтому длина всегда помещается.
    fn text(&mut self, text: &str) -> &mut Self {
        self.u16(text.len() as u16).bytes(text.as_bytes())
    }
    /// Кусок целиком: размер, вид, содержимое.
    fn chunk(&mut self, kind: u16, fill: impl FnOnce(&mut Out)) -> &mut Self {
        let mut data = Out::default();
        fill(&mut data);
        self.u32(data.0.len() as u32 + 6).u16(kind).bytes(&data.0)
    }
}

fn pack(bytes: &[u8]) -> Result<Vec<u8>, FileError> {
    let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
    encoder.write_all(bytes).and_then(|()| encoder.finish()).map_err(FileError::broken)
}

/// Пиксели, как их хранит Aseprite: у серых два байта, яркость и непрозрачность.
fn pixels(data: &CelData, mode: ColorMode) -> Vec<u8> {
    match mode {
        ColorMode::Grayscale => data.pixels.bytes().as_chunks::<4>().0.iter().flat_map(|&[value, _, _, alpha]| [value, alpha]).collect(),
        _ => data.pixels.bytes().to_vec(),
    }
}

/// Записывает документ в файл `.aseprite`.
pub fn write(doc: &Document) -> Result<Vec<u8>, FileError> {
    let order = file_order(doc);
    let frames = doc.frames().iter().enumerate().map(|(index, _)| frame(doc, &order, index)).collect::<Result<Vec<_>, _>>()?.concat();
    let canvas = doc.canvas();
    let (depth, transparent) = match doc.mode() {
        ColorMode::Rgba => (32, 0),
        ColorMode::Grayscale => (16, 0),
        ColorMode::Indexed { transparent } => (8, transparent),
    };
    let mut out = Out::default();
    out.u32(128 + frames.len() as u32).u16(MAGIC).u16(doc.frames().len() as u16).u16(canvas.width as u16).u16(canvas.height as u16).u16(depth);
    // Непрозрачность действует и у слоёв (1), и у групп (2).
    out.u32(3).u16(100).zeros(8).u8(transparent).zeros(3).u16(doc.palette().len().max(1) as u16).u8(1).u8(1);
    out.zeros(4).u16(16).u16(16).zeros(84).bytes(&frames);
    Ok(out.0)
}

/// Слои в порядке Aseprite: группа перед своим содержимым, рядом глубина вложенности.
fn file_order(doc: &Document) -> Vec<(usize, u16)> {
    fn add(doc: &Document, parent: Option<LayerId>, depth: u16, order: &mut Vec<(usize, u16)>) {
        for (at, layer) in doc.layers().iter().enumerate().filter(|(_, layer)| layer.parent == parent) {
            order.push((at, depth));
            if layer.kind == Kind::Group {
                add(doc, Some(layer.id), depth + 1, order);
            }
        }
    }
    let mut order = Vec::new();
    add(doc, None, 0, &mut order);
    order
}

fn frame(doc: &Document, order: &[(usize, u16)], index: usize) -> Result<Vec<u8>, FileError> {
    let mut chunks = Out::default();
    if index == 0 {
        header_chunks(&mut chunks, doc, order)?;
    }
    for (place, &(at, _)) in order.iter().enumerate() {
        let layer = &doc.layers()[at];
        let Some((id, data)) = doc.cel(layer.id, doc.frames()[index].id) else { continue };
        let (Ok(x), Ok(y)) = (i16::try_from(data.x), i16::try_from(data.y)) else { return Err(Error::BadCoordinate.into()) };
        let first = doc.frames().iter().position(|frame| doc.cel(layer.id, frame.id).is_some_and(|(other, _)| other == id)).unwrap_or(index);
        let set = layer.tileset.and_then(|id| doc.tilesets().iter().find(|set| set.id == id));
        let kind = if first < index { 1 } else if set.is_some() { 3 } else { 2 };
        let body = match set {
            _ if kind == 1 => (first as u16).to_le_bytes().to_vec(),
            Some(set) => map(data, set)?,
            None => {
                let mut body = Out::default();
                body.u16(data.pixels.width() as u16).u16(data.pixels.height() as u16).bytes(&pack(&pixels(data, doc.mode()))?);
                body.0
            }
        };
        chunks.chunk(chunk::CEL, |out| {
            out.u16(place as u16).bytes(&x.to_le_bytes()).bytes(&y.to_le_bytes()).u8(data.opacity).u16(kind).zeros(7).bytes(&body);
        });
    }
    let count = count(&chunks.0);
    let mut out = Out::default();
    out.u32(chunks.0.len() as u32 + 16).u16(FRAME_MAGIC).u16(count.min(0xffff) as u16).u16(doc.frames()[index].duration_ms as u16).zeros(2).u32(count).bytes(&chunks.0);
    Ok(out.0)
}

/// Сколько кусков записано.
fn count(mut chunks: &[u8]) -> u32 {
    let mut count = 0;
    while let Some(size) = chunks.first_chunk::<4>() {
        chunks = &chunks[u32::from_le_bytes(*size) as usize..];
        count += 1;
    }
    count
}

/// Клетки карты. Номера тайлов идут по порядку показа: в файле у них других нет.
fn map(data: &CelData, set: &Tileset) -> Result<Vec<u8>, FileError> {
    let places: HashMap<u16, u32> = set.tiles.iter().zip(1..).map(|(tile, place)| (tile.id, place)).collect();
    let cells = data.pixels.bytes().as_chunks::<4>().0.iter().flat_map(|&bytes| {
        let cell = Cell::read(bytes);
        let turns = [(cell.flip_x, tile::FLIP_X), (cell.flip_y, tile::FLIP_Y), (cell.turn, tile::TURN)];
        turns.iter().fold(places.get(&cell.tile).copied().unwrap_or(0), |value, &(on, mask)| if on { value | mask } else { value }).to_le_bytes()
    });
    let mut out = Out::default();
    out.u16(data.pixels.width() as u16).u16(data.pixels.height() as u16).u16(32).u32(tile::ID).u32(tile::FLIP_X).u32(tile::FLIP_Y).u32(tile::TURN).zeros(10);
    out.bytes(&pack(&cells.collect::<Vec<u8>>())?);
    Ok(out.0)
}

/// Всё, что описывает рисунок целиком.
fn header_chunks(out: &mut Out, doc: &Document, order: &[(usize, u16)]) -> Result<(), FileError> {
    // Цвета в sRGB, как на экране.
    out.chunk(chunk::COLOR_PROFILE, |out| { out.u16(1).zeros(14); });
    let palette = if doc.palette().is_empty() { &[[0, 0, 0, 255]] } else { doc.palette() };
    out.chunk(chunk::PALETTE, |out| {
        out.u32(palette.len() as u32).u32(0).u32(palette.len() as u32 - 1).zeros(8);
        palette.iter().for_each(|color| { out.u16(0).bytes(color); });
    });
    for (place, set) in doc.tilesets().iter().enumerate() {
        // Нулевой тайл пустой, он тоже лежит среди картинок.
        let blank = match doc.mode() { ColorMode::Rgba => vec![0; 4], ColorMode::Grayscale => vec![0; 2], ColorMode::Indexed { transparent } => vec![transparent] };
        let mut pictures = blank.repeat((set.width * set.height) as usize);
        set.tiles.iter().for_each(|tile| pictures.extend(pixels(&doc.contents()[&tile.data], doc.mode())));
        let packed = pack(&pictures)?;
        out.chunk(chunk::TILESET, |out| {
            // Тайлы внутри файла (2), нулевой пустой (4). Первый тайл показывается под номером 1.
            out.u32(place as u32).u32(2 | 4).u32(set.tiles.len() as u32 + 1).u16(set.width as u16).u16(set.height as u16).u16(1).zeros(14).text(&set.name);
            out.u32(packed.len() as u32).bytes(&packed);
        });
    }
    for &(at, depth) in order {
        let layer = &doc.layers()[at];
        let kind = match layer.kind { Kind::Group => 1, Kind::Tilemap => 2, Kind::Paint | Kind::Reference => 0 };
        let flags = [(layer.visible, flag::VISIBLE), (!layer.locked, flag::EDITABLE), (layer.kind == Kind::Reference, flag::REFERENCE)];
        let blend = BLENDS.iter().position(|&blend| blend == layer.blend).unwrap_or(0) as u16;
        let set = doc.tilesets().iter().position(|set| Some(set.id) == layer.tileset);
        out.chunk(chunk::LAYER, |out| {
            out.u16(flags.iter().filter(|(on, _)| *on).map(|(_, flag)| flag).sum()).u16(kind).u16(depth).zeros(4).u16(blend).u8(layer.opacity).zeros(3).text(&layer.name);
            if let Some(set) = set {
                out.u32(set as u32);
            }
        });
    }
    if !doc.tags().is_empty() {
        out.chunk(chunk::TAGS, |out| {
            out.u16(doc.tags().len() as u16).zeros(8);
            for tag in doc.tags() {
                let (from, to) = doc.structure().span(tag);
                let direction = match tag.direction { Direction::Forward => 0, Direction::Reverse => 1, Direction::PingPong => 2 };
                out.u16(from as u16).u16(to as u16).u8(direction).u16(tag.repeat).zeros(10).text(&tag.name);
            }
        });
    }
    for slice in doc.slices() {
        out.chunk(chunk::SLICE, |out| {
            out.u32(1).u32(u32::from(slice.center.is_some()) | u32::from(slice.pivot.is_some()) << 1).zeros(4).text(&slice.name);
            out.u32(0).i32(slice.x).i32(slice.y).u32(slice.width).u32(slice.height);
            slice.center.iter().flatten().for_each(|&n| { out.u32(n); });
            slice.pivot.iter().flatten().for_each(|&n| { out.i32(n); });
        });
    }
    Ok(())
}
