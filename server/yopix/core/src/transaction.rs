//! Пакет в работе. Любое изменение документа проходит здесь и сразу записывается для отмены.

use std::collections::HashMap;

use crate::color::{over, Ink, Pixel, Rgba};
use crate::document::{CelData, DataId, Document, FrameId, LayerId, Structure};
use crate::history::{Change, Entry};
use crate::dither::Dither;
use crate::mask::{cells, Mask};
use crate::symmetry::Symmetry;
use crate::tiles::{Cell, TilesetId};
use crate::{Error, Limits, Pixels, Rect};

/// Что уже записано о содержимом в этом пакете.
enum Recorded {
    /// Содержимое сохранено целиком, дальше записывать нечего.
    Whole,
    /// Сохранены отдельные области, всего столько байт.
    Areas(usize),
}

pub(crate) struct Transaction<'a> {
    doc: &'a mut Document,
    pub limits: &'a Limits,
    entry: Entry,
    recorded: HashMap<DataId, Recorded>,
    work: u64,
    pub layer_names: HashMap<String, LayerId>,
    pub frame_names: HashMap<String, FrameId>,
    pub tileset_names: HashMap<String, TilesetId>,
    /// Что выделено: маска размером с холст. None: рисовать можно везде.
    pub selection: Option<Mask>,
    /// Как повторять нарисованное.
    pub symmetry: Symmetry,
    /// Узор для фигур и линий.
    pub texture: Option<Texture>,
    /// Ряд цветов для теней: вместо закраски пиксель берёт следующий цвет ряда.
    pub ramp: Vec<Rgba>,
}

/// Узор: `share` пикселей из 64 красится основным цветом, остальные вторым или никак.
#[derive(Clone, Copy)]
pub(crate) struct Texture {
    pub pattern: Dither,
    pub share: i64,
    pub second: Option<Pixel>,
}

impl<'a> Transaction<'a> {
    pub fn new(doc: &'a mut Document, limits: &'a Limits) -> Self {
        Transaction {
            doc,
            limits,
            entry: Entry::default(),
            recorded: HashMap::new(),
            work: 0,
            layer_names: HashMap::new(),
            frame_names: HashMap::new(),
            tileset_names: HashMap::new(),
            selection: None,
            symmetry: Symmetry::default(),
            texture: None,
            ramp: Vec::new(),
        }
    }

    pub fn doc(&self) -> &Document {
        self.doc
    }

    /// Часть плоскости, где рисование может попасть на холст: сам холст и всё, что на него отражается.
    pub fn reach(&self) -> Rect {
        self.symmetry.reach(self.doc.canvas())
    }

    /// Что записано для отмены.
    pub fn entry(&self) -> &Entry {
        &self.entry
    }

    /// Всё, кроме пикселей, для изменения.
    pub fn structure(&mut self) -> &mut Structure {
        if !self.entry.changes_structure() {
            self.entry.changes.push(Change::Structure(Box::new(self.doc.structure.clone())));
        }
        &mut self.doc.structure
    }

    /// Свободный номер.
    pub fn next_id(&mut self) -> Result<u32, Error> {
        let structure = self.structure();
        let id = structure.next_id;
        structure.next_id = id.checked_add(1).ok_or(Error::Limit { what: "номера слоёв и кадров", max: u64::from(u32::MAX) })?;
        Ok(id)
    }

    /// Учитывает работу и останавливает слишком долгий пакет.
    pub fn spend(&mut self, pixels: u64) -> Result<(), Error> {
        self.work = self.work.saturating_add(pixels);
        if self.work > self.limits.work {
            return Err(Error::Limit { what: "пикселей в одном пакете", max: self.limits.work });
        }
        Ok(())
    }

    /// Ставит новое содержимое или заменяет прежнее.
    pub fn put(&mut self, id: DataId, data: CelData) {
        let old = self.doc.data.insert(id, data);
        self.record_whole(id, old);
    }

    /// Удаляет содержимое, на которое не указывает больше ни один Cel и ни один тайл.
    pub fn release(&mut self, id: DataId) {
        let structure = &self.doc.structure;
        if structure.cels.values().any(|&used| used == id) || structure.tilesets.iter().any(|set| set.tiles.iter().any(|tile| tile.data == id)) {
            return;
        }
        if let Some(old) = self.doc.data.remove(&id) {
            self.record_whole(id, Some(old));
        }
    }

    /// Отмечает место, которое надо перерисовать, хотя содержимое заменили целиком.
    pub fn touch(&mut self, id: DataId, area: Rect) {
        let before = self.doc.data.get(&id).map(CelData::rect);
        self.entry.touched.push((id, before.map_or(area, |rect| rect.union(&area))));
    }

    /// Двигает содержимое и меняет его непрозрачность.
    pub fn place(&mut self, id: DataId, x: i32, y: i32, opacity: u8) {
        let Some(data) = self.doc.data.get_mut(&id) else { return };
        if (data.x, data.y, data.opacity) == (x, y, opacity) {
            return;
        }
        let before = data.rect();
        let change = Change::Place { id, x: data.x, y: data.y, opacity: data.opacity };
        (data.x, data.y, data.opacity) = (x, y, opacity);
        self.entry.touched.push((id, before.union(&data.rect())));
        if !matches!(self.recorded.get(&id), Some(Recorded::Whole)) {
            self.entry.changes.push(change);
        }
    }

    /// Проверяет, что в документ влезет ещё одно содержимое такого размера, и создаёт пустые пиксели для него.
    pub fn allocate(&self, rect: Rect, replaces: Option<DataId>) -> Result<Pixels, Error> {
        let mode = self.doc.structure.mode;
        self.blank(rect.width, rect.height, &mode.blank()[..mode.bytes_per_pixel()], replaces)
    }

    /// То же для карты: столько-то пустых клеток.
    pub fn allocate_map(&self, columns: u32, rows: u32, replaces: Option<DataId>) -> Result<Pixels, Error> {
        self.blank(columns, rows, &Cell::default().write(), replaces)
    }

    fn blank(&self, width: u32, height: u32, value: &[u8], replaces: Option<DataId>) -> Result<Pixels, Error> {
        let freed = replaces.and_then(|id| self.doc.data.get(&id)).map_or(0, |d| d.pixels.bytes().len());
        self.reserve((self.doc.pixel_bytes() - freed) as u64 + u64::from(width) * u64::from(height) * value.len() as u64)?;
        Ok(Pixels::filled(width, height, value))
    }

    /// Ошибка, если документ с таким числом байт не помещается в предел.
    pub fn reserve(&self, total: u64) -> Result<(), Error> {
        let max = self.limits.pixel_bytes as u64;
        if total > max { Err(Error::Limit { what: "байт под пиксели", max }) } else { Ok(()) }
    }

    /// Расширяет содержимое так, чтобы в него вошла область холста `area`. У карты область состоит из целых клеток.
    pub fn grow(&mut self, id: DataId, area: Rect) -> Result<(), Error> {
        let Some(old) = self.doc.data.get(&id) else { return Ok(()) };
        if old.rect().contains(&area) {
            return Ok(());
        }
        let rect = old.rect().union(&area);
        let (width, height) = old.tile.unwrap_or((1, 1));
        let mut pixels = if old.tile.is_some() { self.allocate_map(rect.width / width, rect.height / height, Some(id))? } else { self.allocate(rect, Some(id))? };
        let whole = Rect::new(0, 0, old.pixels.width(), old.pixels.height());
        let inner = Rect::new((old.x - rect.x) / width as i32, (old.y - rect.y) / height as i32, whole.width, whole.height);
        pixels.swap(inner, &mut old.pixels.read(whole));
        let (opacity, tile) = (old.opacity, old.tile);
        self.put(id, CelData { x: rect.x, y: rect.y, opacity, pixels, tile });
        Ok(())
    }

    /// Красит содержимое внутри `area`: `value` говорит, какой пиксель поставить; None оставляет прежний.
    /// Что вне содержимого, пропускается.
    pub fn paint(&mut self, id: DataId, area: Rect, ink: Ink, value: impl Fn(i32, i32) -> Option<Pixel>) {
        let mode = self.doc.structure.mode;
        let Some(data) = self.doc.data.get_mut(&id) else { return };
        let Some(area) = area.intersect(&data.rect()) else { return };
        let local = area.relative_to(data.x, data.y);
        let before = data.pixels.read(local);
        for (x, y) in cells(area) {
            let Some(new) = value(x, y) else { continue };
            let (at_x, at_y) = ((x - data.x) as u32, (y - data.y) as u32);
            let new = if ink == Ink::Over && !mode.is_indexed() { over(data.pixels.pixel(at_x, at_y), new) } else { new };
            data.pixels.set(at_x, at_y, new);
        }
        if data.pixels.read(local) != before {
            self.entry.touched.push((id, area));
            self.record_area(id, local, before);
        }
    }

    /// Меняет клетки карты внутри `area`; `value` получает угол клетки на холсте.
    pub fn place_cells(&mut self, id: DataId, area: Rect, value: impl Fn(i32, i32) -> Option<Cell>) {
        let Some(data) = self.doc.data.get_mut(&id) else { return };
        let (Some((width, height)), Some(area)) = (data.tile, area.intersect(&data.rect())) else { return };
        let local = Rect::new((area.x - data.x) / width as i32, (area.y - data.y) / height as i32, area.width / width, area.height / height);
        let before = data.pixels.read(local);
        for (column, row) in cells(local) {
            if let Some(new) = value(data.x + column * width as i32, data.y + row * height as i32) {
                data.pixels.set(column as u32, row as u32, new.write());
            }
        }
        if data.pixels.read(local) != before {
            self.entry.touched.push((id, area));
            self.record_area(id, local, before);
        }
    }

    /// Заканчивает пакет. None, если документ остался прежним.
    pub fn finish(mut self) -> Option<Entry> {
        let current = &self.doc.structure;
        self.entry.changes.retain(|change| !matches!(change, Change::Structure(before) if **before == *current));
        (!self.entry.changes.is_empty()).then_some(self.entry)
    }

    /// Возвращает документ к началу пакета.
    pub fn roll_back(mut self) {
        self.entry.revert(self.doc);
    }

    fn record_whole(&mut self, id: DataId, old: Option<CelData>) {
        if !matches!(self.recorded.insert(id, Recorded::Whole), Some(Recorded::Whole)) {
            self.entry.changes.push(Change::Data(id, old));
        }
    }

    /// Записывает область. Когда областей набирается больше, чем пикселей в содержимом, дешевле сохранить его целиком.
    fn record_area(&mut self, id: DataId, area: Rect, mut bytes: Vec<u8>) {
        let saved = match self.recorded.get(&id) {
            Some(Recorded::Whole) => return,
            Some(Recorded::Areas(saved)) => *saved,
            None => 0,
        };
        let total = saved + bytes.len();
        let data = &self.doc.data[&id];
        if total > data.pixels.bytes().len() {
            let mut old = data.clone();
            old.pixels.swap(area, &mut bytes);
            self.record_whole(id, Some(old));
        } else {
            self.recorded.insert(id, Recorded::Areas(total));
            self.entry.changes.push(Change::Pixels { id, area, bytes });
        }
    }
}
