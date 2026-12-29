//! Чтение. Чужому файлу не верит: каждый размер сверяется с тем, что осталось в файле, и с пределами документа.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::io::Read;

use flate2::read::ZlibDecoder;
use yopix_core::{Blend, Cell, CelData, ColorMode, DataId, Direction, Document, Error, Frame, FrameId, Kind, Layer, LayerId, Limits, Pixels, Rgba, Slice, SliceId, Structure, Tag, TagId, Tile, Tileset, TilesetId};

use super::{chunk, flag, Lost, BLENDS, FRAME_MAGIC, MAGIC};
use crate::import::title;
use crate::FileError;

/// Похоже ли на файл Aseprite: метка стоит после размера файла.
pub fn looks_like(bytes: &[u8]) -> bool {
    bytes.get(4..6) == Some(&MAGIC.to_le_bytes()) && bytes.len() >= 128
}

/// Кусок байт, который читают по порядку.
#[derive(Clone, Copy)]
struct Bytes<'a>(&'a [u8]);

impl<'a> Bytes<'a> {
    fn take(&mut self, count: usize) -> Result<&'a [u8], FileError> {
        let (head, rest) = self.0.split_at_checked(count).ok_or_else(|| FileError::broken("файл оборвался"))?;
        self.0 = rest;
        Ok(head)
    }
    fn part(&mut self, count: usize) -> Result<Bytes<'a>, FileError> {
        self.take(count).map(Bytes)
    }
    fn array<const N: usize>(&mut self) -> Result<[u8; N], FileError> {
        let mut out = [0; N];
        out.copy_from_slice(self.take(N)?);
        Ok(out)
    }
    fn u8(&mut self) -> Result<u8, FileError> {
        Ok(self.array::<1>()?[0])
    }
    fn u16(&mut self) -> Result<u16, FileError> {
        self.array().map(u16::from_le_bytes)
    }
    fn i16(&mut self) -> Result<i16, FileError> {
        self.array().map(i16::from_le_bytes)
    }
    fn u32(&mut self) -> Result<u32, FileError> {
        self.array().map(u32::from_le_bytes)
    }
    fn i32(&mut self) -> Result<i32, FileError> {
        self.array().map(i32::from_le_bytes)
    }
    fn text(&mut self) -> Result<String, FileError> {
        let length = self.u16()?;
        Ok(String::from_utf8_lossy(self.take(length.into())?).into_owned())
    }
}

/// Слой, как он записан: у вложенного глубина больше, чем у группы над ним.
struct RawLayer {
    flags: u16,
    kind: u16,
    depth: u16,
    blend: Blend,
    opacity: u8,
    name: String,
    tileset: u32,
}

struct RawTileset {
    id: u32,
    name: String,
    size: (u32, u32),
    count: u32,
    /// Пиксели всех тайлов столбиком. Пусто, если тайлы лежат в другом файле.
    pixels: Vec<u8>,
    /// Нулевой тайл пустой. В самых старых файлах он настоящий, а пустота это все единицы.
    zero_is_empty: bool,
}

/// Содержимое клетки таймлайна.
enum RawCel {
    Image(CelData),
    Map { x: i32, y: i32, opacity: u8, size: (u32, u32), cells: Vec<u32>, masks: [u32; 4] },
    /// То же, что в этом кадре.
    Linked(usize),
}

/// Всё, что прочитано из файла.
#[derive(Default)]
struct Found {
    durations: Vec<u32>,
    layers: Vec<RawLayer>,
    cels: BTreeMap<(usize, usize), RawCel>,
    palette: Vec<Rgba>,
    new_palette: bool,
    tags: Vec<(String, usize, usize, Direction, u16)>,
    slices: Vec<Slice>,
    tilesets: Vec<RawTileset>,
    lost: BTreeSet<Lost>,
}

struct Reader<'a> {
    depth: u16,
    /// Сколько байт пикселей ещё можно распаковать.
    room: u64,
    limits: &'a Limits,
    found: Found,
    /// Слой и кадр последнего прочитанного содержимого.
    last: Option<(usize, usize)>,
}

/// Читает документ и список того, чему в YoPix места не нашлось. `name` это имя файла.
pub fn read(bytes: &[u8], name: &str, limits: &Limits) -> Result<(Document, Vec<Lost>), FileError> {
    let mut all = Bytes(bytes);
    let mut head = all.part(128)?;
    let _size = head.u32()?;
    if head.u16()? != MAGIC {
        return Err(FileError::UnknownFormat);
    }
    let (frames, width, height, depth, flags, speed) = (head.u16()?, head.u16()?, head.u16()?, head.u16()?, head.u32()?, head.u16()?);
    head.take(8)?;
    let transparent = head.u8()?;
    head.take(5)?;
    let ratio = (head.u8()?, head.u8()?);
    if ![8, 16, 32].contains(&depth) {
        return Err(FileError::broken(format!("глубина цвета {depth}")));
    }
    if usize::from(frames) > limits.frames {
        return Err(Error::Limit { what: "кадры", max: limits.frames as u64 }.into());
    }
    let mut reader = Reader { depth, room: limits.pixel_bytes as u64, limits, found: Found::default(), last: None };
    if ratio.0 != ratio.1 && ratio.0 > 0 && ratio.1 > 0 {
        reader.found.lost.insert(Lost::PixelRatio);
    }
    for index in 0..usize::from(frames) {
        let size = all.clone().u32()? as usize;
        let mut frame = all.part(size)?;
        frame.take(4)?;
        if frame.u16()? != FRAME_MAGIC {
            return Err(FileError::broken("нет метки кадра"));
        }
        let (old, duration) = (frame.u16()?, frame.u16()?);
        frame.take(2)?;
        let new = frame.u32()?;
        reader.found.durations.push(u32::from(if duration > 0 { duration } else { speed }).max(1));
        for _ in 0..if new > 0 { new } else { old.into() } {
            let size = frame.clone().u32()? as usize;
            let mut data = frame.part(size)?;
            data.take(4)?;
            let kind = data.u16()?;
            reader.chunk(kind, data, index)?;
        }
    }
    let mode = match depth {
        8 => ColorMode::Indexed { transparent },
        16 => ColorMode::Grayscale,
        _ => ColorMode::Rgba,
    };
    let sheet = Sheet { name: title(name), size: (width.into(), height.into()), mode, layer_opacity: flags & 1 != 0, group_opacity: flags & 2 != 0 };
    let mut found = reader.found;
    let lost = std::mem::take(&mut found.lost);
    build(found, sheet, lost, limits)
}

impl Reader<'_> {
    fn chunk(&mut self, kind: u16, mut data: Bytes, frame: usize) -> Result<(), FileError> {
        let found = &mut self.found;
        match kind {
            chunk::LAYER => {
                if found.layers.len() >= self.limits.layers {
                    return Err(Error::Limit { what: "слои", max: self.limits.layers as u64 }.into());
                }
                let (flags, kind, depth) = (data.u16()?, data.u16()?, data.u16()?);
                data.take(4)?;
                let (blend, opacity) = (data.u16()?, data.u8()?);
                data.take(3)?;
                let name = data.text()?;
                let tileset = if kind == 2 { data.u32()? } else { 0 };
                let blend = *BLENDS.get(usize::from(blend)).ok_or_else(|| FileError::broken(format!("режим наложения {blend}")))?;
                found.layers.push(RawLayer { flags, kind, depth, blend, opacity, name, tileset });
            }
            chunk::CEL => self.cel(data, frame)?,
            // Точные границы образца, 16 бит после запятой. Стоят сразу за его содержимым; у растянутого отличаются от пикселей.
            chunk::CEL_EXTRA => {
                if data.u32()? & 1 == 0 {
                    return Ok(());
                }
                let exact = [data.i32()?, data.i32()?, data.i32()?, data.i32()?].map(i64::from);
                if let Some(RawCel::Image(cel)) = self.last.and_then(|place| found.cels.get(&place)) {
                    let own = [i64::from(cel.x), i64::from(cel.y), cel.pixels.width().into(), cel.pixels.height().into()];
                    if own.map(|n| n << 16) != exact {
                        found.lost.insert(Lost::ReferenceSize);
                    }
                }
            }
            // У документа YoPix палитра одна.
            chunk::PALETTE | chunk::OLD_PALETTE | chunk::OLDEST_PALETTE if frame > 0 => {
                found.lost.insert(Lost::Palettes);
            }
            chunk::PALETTE => {
                let (size, first, last) = (data.u32()?, data.u32()?, data.u32()?);
                data.take(8)?;
                if size > 256 || last >= size.max(1) || first > last {
                    return Err(Error::Limit { what: "цвета палитры", max: 256 }.into());
                }
                found.new_palette = true;
                found.palette.resize(size as usize, [0, 0, 0, 255]);
                for index in first..=last {
                    let named = data.u16()? & 1 != 0;
                    found.palette[index as usize] = data.array()?;
                    if named {
                        data.text()?;
                    }
                }
            }
            chunk::OLD_PALETTE | chunk::OLDEST_PALETTE if !found.new_palette => {
                let (packets, mut at) = (data.u16()?, 0usize);
                for _ in 0..packets {
                    at += usize::from(data.u8()?);
                    let count = match data.u8()? { 0 => 256, count => usize::from(count) };
                    for _ in 0..count {
                        let [r, g, b] = data.array()?;
                        // В самом старом виде у канала шесть бит.
                        let color = if kind == chunk::OLDEST_PALETTE { [r, g, b].map(|c| (c << 2) | (c >> 4)) } else { [r, g, b] };
                        if at >= 256 {
                            return Err(Error::Limit { what: "цвета палитры", max: 256 }.into());
                        }
                        if found.palette.len() <= at {
                            found.palette.resize(at + 1, [0, 0, 0, 255]);
                        }
                        found.palette[at] = [color[0], color[1], color[2], 255];
                        at += 1;
                    }
                }
            }
            chunk::TAGS => {
                let count = data.u16()?;
                data.take(8)?;
                for _ in 0..count {
                    let (from, to, direction, repeat) = (data.u16()?, data.u16()?, data.u8()?, data.u16()?);
                    data.take(10)?;
                    let direction = match direction {
                        0 => Direction::Forward,
                        1 => Direction::Reverse,
                        2 => Direction::PingPong,
                        _ => {
                            found.lost.insert(Lost::ReversePingPong);
                            Direction::PingPong
                        }
                    };
                    found.tags.push((data.text()?, from.into(), to.into(), direction, repeat));
                }
            }
            chunk::SLICE => {
                let (keys, flags) = (data.u32()?, data.u32()?);
                data.take(4)?;
                let name = data.text()?;
                if keys == 0 {
                    return Ok(());
                }
                if keys > 1 {
                    found.lost.insert(Lost::MovingSlices);
                }
                data.take(4)?;
                let (x, y, width, height) = (data.i32()?, data.i32()?, data.u32()?, data.u32()?);
                let center = if flags & 1 != 0 { Some([data.u32()?, data.u32()?, data.u32()?, data.u32()?]) } else { None };
                let pivot = if flags & 2 != 0 { Some([data.i32()?, data.i32()?]) } else { None };
                // Середина может быть пустой или торчать наружу: YoPix такого не хранит.
                let fits = |[x, y, w, h]: &[u32; 4]| *w > 0 && *h > 0 && x.saturating_add(*w) <= width && y.saturating_add(*h) <= height;
                // Область нулевого размера означает, что в первом кадре её нет.
                if width > 0 && height > 0 {
                    found.slices.push(Slice { id: SliceId(0), name, x, y, width, height, center: center.filter(fits), pivot });
                }
            }
            chunk::TILESET => self.tileset(data)?,
            chunk::EXTERNAL_FILES => {
                found.lost.insert(Lost::ExternalFiles);
            }
            chunk::USER_DATA => {
                // Пустая запись стоит после каждого слоя и тега: терять в ней нечего.
                if data.u32()? != 0 {
                    found.lost.insert(Lost::UserData);
                }
            }
            // Два значит свой профиль ICC, меньшие числа это sRGB или ничего.
            chunk::COLOR_PROFILE if data.u16()? == 2 => {
                found.lost.insert(Lost::ColorProfile);
            }
            _ => {}
        }
        Ok(())
    }

    fn cel(&mut self, mut data: Bytes, frame: usize) -> Result<(), FileError> {
        let (layer, x, y, opacity, kind, order) = (data.u16()?, data.i16()?, data.i16()?, data.u8()?, data.u16()?, data.i16()?);
        data.take(5)?;
        if order != 0 {
            self.found.lost.insert(Lost::CelOrder);
        }
        let (x, y) = (x.into(), y.into());
        let cel = match kind {
            1 => RawCel::Linked(data.u16()?.into()),
            0 | 2 => {
                let (width, height) = (u32::from(data.u16()?), u32::from(data.u16()?));
                if width == 0 || height == 0 {
                    return Ok(());
                }
                let bytes = self.pixels(data, (width, height), kind == 2)?;
                let pixels = Pixels::from_bytes(width, height, bytes.len() / (width * height) as usize, bytes).ok_or_else(|| FileError::broken("не хватает пикселей"))?;
                RawCel::Image(CelData { x, y, opacity, pixels, tile: None })
            }
            3 => {
                let (width, height, bits) = (u32::from(data.u16()?), u32::from(data.u16()?), data.u16()?);
                let masks = [data.u32()?, data.u32()?, data.u32()?, data.u32()?];
                data.take(10)?;
                if bits != 32 {
                    return Err(FileError::broken(format!("клетка карты в {bits} бит")));
                }
                if width == 0 || height == 0 {
                    return Ok(());
                }
                let bytes = self.unpack(data, u64::from(width) * u64::from(height) * 4)?;
                RawCel::Map { x, y, opacity, size: (width, height), cells: bytes.as_chunks::<4>().0.iter().map(|b| u32::from_le_bytes(*b)).collect(), masks }
            }
            _ => return Err(FileError::broken(format!("содержимое вида {kind}"))),
        };
        self.found.cels.insert((layer.into(), frame), cel);
        self.last = Some((layer.into(), frame));
        Ok(())
    }

    /// Пиксели в том виде, как их хранит YoPix: у серых два байта превращаются в четыре.
    fn pixels(&mut self, mut data: Bytes, (width, height): (u32, u32), packed: bool) -> Result<Vec<u8>, FileError> {
        let size = u64::from(width) * u64::from(height) * u64::from(self.depth / 8);
        let bytes = if packed { self.unpack(data, size)? } else { self.spend(size)?; data.take(size as usize)?.to_vec() };
        if self.depth != 16 {
            return Ok(bytes);
        }
        self.spend(size)?;
        Ok(bytes.as_chunks::<2>().0.iter().flat_map(|&[value, alpha]| [value, value, value, alpha]).collect())
    }

    fn spend(&mut self, bytes: u64) -> Result<(), FileError> {
        self.room = self.room.checked_sub(bytes).ok_or(Error::Limit { what: "пиксели документа", max: self.limits.pixel_bytes as u64 })?;
        Ok(())
    }

    /// Распаковывает ровно `size` байт.
    fn unpack(&mut self, data: Bytes, size: u64) -> Result<Vec<u8>, FileError> {
        self.spend(size)?;
        let mut out = Vec::new();
        ZlibDecoder::new(data.0).take(size + 1).read_to_end(&mut out).map_err(FileError::broken)?;
        if out.len() as u64 == size { Ok(out) } else { Err(FileError::broken("пикселей не столько, сколько обещано")) }
    }

    fn tileset(&mut self, mut data: Bytes) -> Result<(), FileError> {
        let (id, flags, count) = (data.u32()?, data.u32()?, data.u32()?);
        let size = (u32::from(data.u16()?), u32::from(data.u16()?));
        data.take(16)?;
        let name = data.text()?;
        if flags & 1 != 0 {
            data.take(8)?;
            self.found.lost.insert(Lost::ExternalFiles);
        }
        if count > self.limits.tiles as u32 + 1 {
            return Err(Error::Limit { what: "тайлы", max: self.limits.tiles as u64 }.into());
        }
        let pixels = if flags & 2 != 0 && count > 0 && size.0 > 0 && size.1 > 0 {
            let length = data.u32()? as usize;
            let packed = data.part(length)?;
            self.pixels(packed, (size.0, size.1.checked_mul(count).ok_or(Error::BadTileSize)?), true)?
        } else {
            Vec::new()
        };
        self.found.tilesets.push(RawTileset { id, name, size, count, pixels, zero_is_empty: flags & 4 != 0 });
        Ok(())
    }
}

/// То, что написано в заголовке.
struct Sheet {
    name: String,
    size: (u32, u32),
    mode: ColorMode,
    layer_opacity: bool,
    group_opacity: bool,
}

/// Годное имя: без управляющих знаков, не длиннее 100. Пустое заменяется.
fn clean(name: &str, instead: &str) -> String {
    let name: String = name.trim().chars().filter(|c| !c.is_control()).take(100).collect();
    if name.trim().is_empty() { instead.into() } else { name.trim().into() }
}

/// Собирает документ из прочитанного.
fn build(mut found: Found, sheet: Sheet, mut lost: BTreeSet<Lost>, limits: &Limits) -> Result<(Document, Vec<Lost>), FileError> {
    let mut last = 0;
    let mut next = || { last += 1; last };
    let frames: Vec<Frame> = found.durations.iter().map(|&duration_ms| Frame { id: FrameId(next()), duration_ms }).collect();
    let ids: Vec<LayerId> = found.layers.iter().map(|_| LayerId(next())).collect();
    let mut mode = sheet.mode;
    if let ColorMode::Indexed { transparent } = &mut mode {
        found.palette.resize(found.palette.len().max(1), [0, 0, 0, 255]);
        if usize::from(*transparent) >= found.palette.len() {
            found.palette.resize(usize::from(*transparent) + 1, [0, 0, 0, 255]);
        }
    }
    let mut data = BTreeMap::new();
    let mut tilesets = Vec::new();
    for raw in &found.tilesets {
        let id = TilesetId(next());
        let bytes = raw.size.0 as usize * raw.size.1 as usize * mode.bytes_per_pixel();
        let mut tiles = Vec::new();
        for (place, picture) in raw.pixels.chunks_exact(bytes.max(1)).enumerate().skip(usize::from(raw.zero_is_empty)) {
            let tile = Tile { id: (place + usize::from(!raw.zero_is_empty)) as u16, data: DataId(next()) };
            let pixels = Pixels::from_bytes(raw.size.0, raw.size.1, mode.bytes_per_pixel(), picture.to_vec()).ok_or_else(|| FileError::broken("тайл"))?;
            data.insert(tile.data, CelData { x: 0, y: 0, opacity: 255, pixels, tile: None });
            tiles.push(tile);
        }
        tilesets.push(Tileset { id, name: clean(&raw.name, "Тайлы"), width: raw.size.0, height: raw.size.1, next: raw.count as u16 + 1, tiles });
    }

    let (parents, order) = tree(&found.layers)?;
    let layer = |at: usize| -> Result<Layer, FileError> {
        let raw = &found.layers[at];
        let set = found.tilesets.iter().position(|set| set.id == raw.tileset);
        let kind = match raw.kind {
            1 => Kind::Group,
            2 => Kind::Tilemap,
            _ if raw.flags & flag::REFERENCE != 0 => Kind::Reference,
            _ => Kind::Paint,
        };
        let tileset = if kind == Kind::Tilemap { Some(tilesets[set.ok_or_else(|| FileError::broken("у карты нет набора тайлов"))?].id) } else { None };
        let plain = if kind == Kind::Group { !sheet.group_opacity } else { !sheet.layer_opacity };
        Ok(Layer {
            id: ids[at], name: clean(&raw.name, "Слой"), visible: raw.flags & flag::VISIBLE != 0, locked: raw.flags & flag::EDITABLE == 0,
            opacity: if plain { 255 } else { raw.opacity }, blend: if kind == Kind::Group && plain { Blend::Normal } else { raw.blend }, kind, parent: parents[at].map(|p| ids[p]), tileset,
        })
    };
    let layers = order.iter().map(|&at| layer(at)).collect::<Result<Vec<_>, _>>()?;

    // Связанное содержимое может ссылаться на такую же ссылку: идём до настоящего.
    let mut cels = BTreeMap::new();
    let mut placed: HashMap<(usize, usize), DataId> = HashMap::new();
    for &(at, frame) in found.cels.keys() {
        let mut source = frame;
        for _ in 0..=frames.len() {
            match found.cels.get(&(at, source)) {
                Some(RawCel::Linked(to)) => source = *to,
                _ => break,
            }
        }
        if at >= ids.len() || !matches!(found.cels.get(&(at, source)), Some(RawCel::Image(_) | RawCel::Map { .. })) {
            // Ссылка на пустой кадр: в Aseprite там тоже пусто.
            continue;
        }
        let id = *placed.entry((at, source)).or_insert_with(|| DataId(next()));
        cels.insert((ids[at], frames[frame].id), id);
    }
    for (&(at, frame), &id) in &placed {
        let raw = &found.layers[at];
        let set = found.tilesets.iter().find(|set| set.id == raw.tileset);
        let content = match found.cels.remove(&(at, frame)) {
            Some(RawCel::Image(content)) if raw.kind == 0 => content,
            Some(RawCel::Map { x, y, opacity, size, cells, masks }) if raw.kind == 2 => {
                let set = set.ok_or_else(|| FileError::broken("у карты нет набора тайлов"))?;
                let bytes = cells.into_iter().flat_map(|value| cell(value, masks, set, &mut lost).write()).collect();
                let pixels = Pixels::from_bytes(size.0, size.1, 4, bytes).ok_or_else(|| FileError::broken("карта"))?;
                CelData { x, y, opacity, pixels, tile: Some(set.size) }
            }
            _ => return Err(FileError::broken("содержимое не подходит слою")),
        };
        data.insert(id, content);
    }
    if let ColorMode::Indexed { transparent } = mode {
        let backgrounds: BTreeSet<DataId> = placed.iter().filter(|((at, _), _)| found.layers[*at].flags & flag::BACKGROUND != 0).map(|(_, id)| *id).collect();
        fix_indexes(&mut data, &backgrounds, &mut found.palette, transparent)?;
    }

    let place = |at: usize| frames.get(at.min(frames.len().saturating_sub(1))).map(|frame| frame.id);
    let tags = found.tags.into_iter().filter_map(|(name, from, to, direction, repeat)| {
        Some(Tag { id: TagId(next()), name: clean(&name, "Тег"), from: place(from.min(to))?, to: place(from.max(to))?, direction, repeat })
    }).collect();
    let slices = found.slices.into_iter().map(|slice| Slice { id: SliceId(next()), name: clean(&slice.name, "Область"), ..slice }).collect();
    let structure = Structure { name: sheet.name, width: sheet.size.0, height: sheet.size.1, mode, palette: found.palette, layers, frames, cels, tags, tilesets, slices, next_id: last + 1 };
    Ok((Document::restore(structure, 0, data, limits)?, lost.into_iter().collect()))
}

/// Родитель каждого слоя и порядок YoPix: содержимое группы стоит под ней, а не после неё.
fn tree(layers: &[RawLayer]) -> Result<(Vec<Option<usize>>, Vec<usize>), FileError> {
    let (mut parents, mut open): (Vec<Option<usize>>, Vec<usize>) = (Vec::new(), Vec::new());
    let mut order = Vec::new();
    for (at, layer) in layers.iter().enumerate() {
        let depth = usize::from(layer.depth);
        if depth > open.len() {
            return Err(FileError::broken("слой лежит в группе, которой нет"));
        }
        // Группа закрывается, когда начался слой не глубже её: тут она и встаёт над содержимым.
        order.extend(open.drain(depth..).rev());
        parents.push(open.last().copied());
        if layer.kind == 1 { open.push(at) } else { order.push(at) }
    }
    order.extend(open.into_iter().rev());
    Ok((parents, order))
}

/// Клетка карты из числа Aseprite.
fn cell(value: u32, [id, flip_x, flip_y, turn]: [u32; 4], set: &RawTileset, lost: &mut BTreeSet<Lost>) -> Cell {
    let empty = if set.zero_is_empty { value & id == 0 } else { value & id == id };
    let number = (value & id).saturating_add(u32::from(!set.zero_is_empty));
    // Тайлы из другого файла не прочитаны: их места остаются пустыми.
    if empty || set.pixels.is_empty() || number >= set.count + u32::from(!set.zero_is_empty) {
        return Cell::default();
    }
    let on = |mask: u32| value & mask != 0;
    let turned = on(turn) && set.size.0 == set.size.1;
    if on(turn) && !turned {
        lost.insert(Lost::TurnedTiles);
    }
    Cell { tile: number as u16, flip_x: on(flip_x), flip_y: on(flip_y), turn: turned }
}

/// Приводит номера цветов в порядок. Номера мимо палитры становятся прозрачными: цвета у них нет. А на слое-фоне
/// прозрачный номер виден как цвет палитры: ему нужен двойник с другим номером.
fn fix_indexes(data: &mut BTreeMap<DataId, CelData>, backgrounds: &BTreeSet<DataId>, palette: &mut Vec<Rgba>, transparent: u8) -> Result<(), FileError> {
    let count = palette.len();
    let needs = backgrounds.iter().any(|id| data[id].pixels.bytes().contains(&transparent));
    let color = palette[usize::from(transparent)];
    let twin = if needs {
        let known = (0..count).find(|&i| i != usize::from(transparent) && palette[i] == color);
        if known.is_none() && count == 256 {
            return Err(Error::Limit { what: "цвета палитры", max: 256 }.into());
        }
        if known.is_none() {
            palette.push(color);
        }
        known.unwrap_or(count) as u8
    } else {
        transparent
    };
    for (id, content) in data.iter_mut().filter(|(_, content)| content.tile.is_none()) {
        let background = backgrounds.contains(id);
        if !background && content.pixels.bytes().iter().all(|&i| usize::from(i) < count) {
            continue;
        }
        let bytes = content.pixels.bytes().iter().map(|&i| if usize::from(i) >= count { transparent } else if background && i == transparent { twin } else { i }).collect();
        content.pixels = Pixels::from_bytes(content.pixels.width(), content.pixels.height(), 1, bytes).ok_or_else(|| FileError::broken("пиксели"))?;
    }
    Ok(())
}
