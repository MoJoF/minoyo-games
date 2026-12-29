//! Документ: слои, кадры и их содержимое. Менять его можно только командами через [`crate::Editor`].

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

use crate::blend::Blend;
use crate::color::{ColorMode, Rgba};
use crate::limits::MAX_COORDINATE;
use crate::tiles::{Cell, Slice, Tileset, TilesetId};
use crate::{Error, Limits, Pixels, Rect};

pub(crate) const DEFAULT_DURATION: u32 = 100;
pub(crate) const MAX_DURATION: u32 = 65_535;
const MAX_NAME: usize = 100;

/// Номер слоя: не меняется и не повторяется, пока слой есть в документе или в истории.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct LayerId(pub u32);

/// Номер кадра. Это не место кадра по порядку.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct FrameId(pub u32);

/// Номер содержимого Cel. У связанных Cel он общий.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct DataId(pub u32);

/// Номер тега анимации.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct TagId(pub u32);

/// Как проигрывать кадры.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Direction {
    #[default]
    Forward,
    Reverse,
    /// Туда и обратно, крайние кадры по одному разу.
    PingPong,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Layer {
    pub id: LayerId,
    pub name: String,
    pub visible: bool,
    pub locked: bool,
    pub opacity: u8,
    #[serde(default)]
    pub blend: Blend,
    #[serde(default)]
    pub kind: Kind,
    /// Группа, в которой лежит слой. В списке содержимое группы стоит сразу под ней, без чужих слоёв внутри.
    #[serde(default)]
    pub parent: Option<LayerId>,
    /// Набор тайлов, из которых сложен слой-карта.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tileset: Option<TilesetId>,
}

/// Что это за слой.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    /// Обычный слой с пикселями.
    #[default]
    Paint,
    /// Образец для срисовывания: виден в редакторе, но не попадает в готовые файлы.
    Reference,
    /// Группа слоёв. Своих пикселей у неё нет.
    Group,
    /// Карта из тайлов.
    Tilemap,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Frame {
    pub id: FrameId,
    pub duration_ms: u32,
}

/// Именованный отрезок анимации: «ходьба», «прыжок».
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Tag {
    pub id: TagId,
    pub name: String,
    /// Первый и последний кадр, оба входят.
    pub from: FrameId,
    pub to: FrameId,
    pub direction: Direction,
    /// Сколько раз проиграть; 0 значит без конца.
    pub repeat: u16,
}

/// Содержимое Cel: место на холсте, непрозрачность и пиксели. Может выходить за холст.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CelData {
    pub x: i32,
    pub y: i32,
    pub opacity: u8,
    /// Пиксели, а у карты клетки: по четыре байта, номер тайла и поворот.
    pub pixels: Pixels,
    /// Размер тайла; None у обычного содержимого.
    pub tile: Option<(u32, u32)>,
}

impl CelData {
    /// Место и размер на холсте.
    pub fn rect(&self) -> Rect {
        let (width, height) = self.tile.unwrap_or((1, 1));
        Rect::new(self.x, self.y, self.pixels.width() * width, self.pixels.height() * height)
    }
}

/// Всё, кроме пикселей: занимает мало, поэтому для отмены копируется целиком. В таком же виде лежит в файле `.yopix`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Structure {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub mode: ColorMode,
    #[serde(with = "written::palette")]
    pub palette: Vec<Rgba>,
    /// Снизу вверх.
    pub layers: Vec<Layer>,
    pub frames: Vec<Frame>,
    /// Какое содержимое стоит на слое в кадре. Связанные Cel указывают на одно и то же, поэтому циклов не бывает.
    #[serde(with = "written::cels")]
    pub cels: BTreeMap<(LayerId, FrameId), DataId>,
    pub tags: Vec<Tag>,
    #[serde(default)]
    pub tilesets: Vec<Tileset>,
    #[serde(default)]
    pub slices: Vec<Slice>,
    /// Следующий свободный номер, общий для слоёв, кадров, тегов и содержимого.
    pub next_id: u32,
}

impl Structure {
    /// Слой, под которым лежит этот: сама группа, её группа и так далее.
    pub fn ancestors<'a>(&'a self, layer: &'a Layer) -> impl Iterator<Item = &'a Layer> {
        std::iter::successors(self.parent(layer), |group| self.parent(group))
    }

    fn parent(&self, layer: &Layer) -> Option<&Layer> {
        let id = layer.parent?;
        self.layers.iter().find(|l| l.id == id)
    }

    /// Места слоя вместе со всем, что лежит в нём, если это группа. Последнее место это сам слой.
    pub fn family(&self, at: usize) -> std::ops::RangeInclusive<usize> {
        let id = self.layers[at].id;
        let inside = self.layers[..at].iter().rev().take_while(|layer| self.ancestors(layer).any(|group| group.id == id)).count();
        at - inside..=at
    }

    /// Стоит ли замок на слое или на группе, где он лежит.
    pub fn is_locked(&self, layer: &Layer) -> bool {
        layer.locked || self.ancestors(layer).any(|group| group.locked)
    }

    /// Цело ли дерево групп: содержимое каждой группы стоит сразу под ней.
    fn check_groups(&self) -> Result<(), String> {
        let mut open: Vec<LayerId> = Vec::new();
        for layer in self.layers.iter().rev() {
            while open.last() != layer.parent.as_ref() {
                open.pop().ok_or_else(|| format!("слой {} лежит не в своей группе", layer.id.0))?;
            }
            if layer.kind == Kind::Group {
                open.push(layer.id);
            }
        }
        let group = |id: &LayerId| self.layers.iter().any(|l| l.id == *id && l.kind == Kind::Group);
        if self.cels.keys().any(|(layer, _)| group(layer)) { Err("у группы есть пиксели".into()) } else { Ok(()) }
    }

    /// Места первого и последнего кадра тега в списке кадров.
    pub fn span(&self, tag: &Tag) -> (usize, usize) {
        let place = |id: FrameId| self.frames.iter().position(|f| f.id == id).unwrap_or(0);
        (place(tag.from), place(tag.to))
    }
}

/// Графический документ.
#[derive(Clone, Debug)]
pub struct Document {
    pub(crate) structure: Structure,
    pub(crate) data: BTreeMap<DataId, CelData>,
    pub(crate) revision: u64,
}

impl Document {
    /// Пустой документ с одним кадром и без слоёв.
    ///
    /// В режиме RGBA палитра это просто набор образцов и может быть пустой. В индексном в ней от 1 до 256 цветов,
    /// и прозрачный номер должен быть среди них.
    pub fn new(name: &str, width: u32, height: u32, mode: ColorMode, palette: Vec<Rgba>, limits: &Limits) -> Result<Self, Error> {
        if width == 0 || height == 0 {
            return Err(Error::BadSize);
        }
        limits.check("сторона холста", u64::from(width.max(height)), u64::from(limits.side))?;
        check_palette(mode, &palette)?;
        let frame = Frame { id: FrameId(1), duration_ms: DEFAULT_DURATION };
        let structure = Structure {
            name: check_name(name)?,
            width,
            height,
            mode,
            palette,
            layers: Vec::new(),
            frames: vec![frame],
            cels: BTreeMap::new(),
            tags: Vec::new(),
            tilesets: Vec::new(),
            slices: Vec::new(),
            next_id: 2,
        };
        Ok(Document { structure, data: BTreeMap::new(), revision: 0 })
    }

    /// Собирает документ из сохранённых частей. Чужому файлу не верит: проверяет пределы и целостность.
    pub fn restore(structure: Structure, revision: u64, mut data: BTreeMap<DataId, CelData>, limits: &Limits) -> Result<Self, Error> {
        let broken = |reason: &str| Error::Broken(reason.to_string());
        let s = &structure;
        if s.width == 0 || s.height == 0 {
            return Err(Error::BadSize);
        }
        limits.check("сторона холста", u64::from(s.width.max(s.height)), u64::from(limits.side))?;
        limits.check("слои", s.layers.len() as u64, limits.layers as u64)?;
        limits.check("кадры", s.frames.len() as u64, limits.frames as u64)?;
        limits.check("теги", s.tags.len() as u64, limits.tags as u64)?;
        limits.check("наборы тайлов", s.tilesets.len() as u64, limits.tilesets as u64)?;
        limits.check("тайлы", s.tilesets.iter().map(|set| set.tiles.len() as u64).sum(), limits.tiles as u64)?;
        limits.check("области", s.slices.len() as u64, limits.slices as u64)?;
        let bytes: u64 = data.values().map(|d| d.pixels.bytes().len() as u64).sum();
        limits.check("пиксели документа", bytes, limits.pixel_bytes as u64)?;
        for name in [&s.name].into_iter().chain(s.layers.iter().map(|l| &l.name)).chain(s.tags.iter().map(|t| &t.name)).chain(s.tilesets.iter().map(|t| &t.name)).chain(s.slices.iter().map(|t| &t.name)) {
            check_name(name)?;
        }
        if s.frames.iter().any(|f| !(1..=MAX_DURATION).contains(&f.duration_ms)) {
            return Err(Error::BadDuration);
        }
        let reachable = -MAX_COORDINATE..=MAX_COORDINATE;
        // У повреждённого файла размер карты мог бы не поместиться и в u32.
        let side = |pixels: u32, tile: u32| u64::from(pixels) * u64::from(tile);
        let long = |d: &CelData| { let (w, h) = d.tile.unwrap_or((1, 1)); side(d.pixels.width(), w).max(side(d.pixels.height(), h)) > MAX_COORDINATE as u64 };
        if data.values().any(|d| !reachable.contains(&d.x) || !reachable.contains(&d.y) || long(d)) {
            return Err(Error::BadCoordinate);
        }
        if s.next_id > u32::MAX / 2 {
            return Err(broken("номера кончились"));
        }
        if !s.mode.is_indexed() {
            data.values_mut().filter(|d| d.tile.is_none()).for_each(|d| d.pixels.each(|color| s.mode.stored(color)));
        }
        let doc = Document { structure, data, revision };
        doc.check().map_err(Error::Broken)?;
        Ok(doc)
    }

    /// Готовый документ из одинаковых по размеру картинок RGBA: один слой, на каждую картинку кадр с её длительностью.
    pub fn from_pictures(name: &str, size: (u32, u32), palette: Vec<Rgba>, layer: &str, pictures: Vec<(u32, Vec<u8>)>, limits: &Limits) -> Result<Self, Error> {
        let mut doc = Document::new(name, size.0, size.1, ColorMode::Rgba, palette, limits)?;
        let layer = Layer { id: LayerId(2), name: check_name(layer)?, visible: true, locked: false, opacity: 255, blend: Blend::Normal, kind: Kind::Paint, parent: None, tileset: None };
        let (mut frames, mut cels, mut data, mut next_id) = (Vec::new(), BTreeMap::new(), BTreeMap::new(), 3);
        for (index, (duration_ms, bytes)) in pictures.into_iter().enumerate() {
            let pixels = Pixels::from_bytes(size.0, size.1, 4, bytes).ok_or(Error::BadBitmap("размер не сходится с числом байт"))?;
            let frame = FrameId(if index == 0 { 1 } else { next_id });
            frames.push(Frame { id: frame, duration_ms: duration_ms.clamp(1, MAX_DURATION) });
            if let Some(area) = pixels.drawn() {
                let cropped = Pixels::from_bytes(area.width, area.height, 4, pixels.read(area)).ok_or(Error::BadSize)?;
                cels.insert((layer.id, frame), DataId(next_id + 1));
                data.insert(DataId(next_id + 1), CelData { x: area.x, y: area.y, opacity: 255, pixels: cropped, tile: None });
            }
            next_id += 2;
        }
        doc.structure = Structure { layers: vec![layer], frames, cels, next_id, ..doc.structure };
        Document::restore(doc.structure, 0, data, limits)
    }

    /// Всё, кроме пикселей: для записи в файл.
    pub fn structure(&self) -> &Structure {
        &self.structure
    }

    /// Содержимое Cel по номерам.
    pub fn contents(&self) -> &BTreeMap<DataId, CelData> {
        &self.data
    }

    pub fn name(&self) -> &str {
        &self.structure.name
    }

    /// Холст: прямоугольник от нуля.
    pub fn canvas(&self) -> Rect {
        Rect::new(0, 0, self.structure.width, self.structure.height)
    }

    pub fn mode(&self) -> ColorMode {
        self.structure.mode
    }

    pub fn palette(&self) -> &[Rgba] {
        &self.structure.palette
    }

    /// Слои снизу вверх.
    pub fn layers(&self) -> &[Layer] {
        &self.structure.layers
    }

    /// Кадры по порядку.
    pub fn frames(&self) -> &[Frame] {
        &self.structure.frames
    }

    /// Теги анимации в порядке создания.
    pub fn tags(&self) -> &[Tag] {
        &self.structure.tags
    }

    /// Порядок показа кадров за один проход: всей анимации или одного тега.
    pub fn play_order(&self, tag: Option<TagId>) -> Result<Vec<FrameId>, Error> {
        let frames: Vec<FrameId> = self.frames().iter().map(|f| f.id).collect();
        let Some(id) = tag else { return Ok(frames) };
        let tag = self.tags().iter().find(|t| t.id == id).ok_or(Error::UnknownTag(id.0))?;
        let (from, to) = self.structure.span(tag);
        let mut order = frames[from..=to].to_vec();
        match tag.direction {
            Direction::Forward => {}
            Direction::Reverse => order.reverse(),
            Direction::PingPong => order.extend(frames[from..=to].iter().rev().skip(1).take((to - from).saturating_sub(1))),
        }
        Ok(order)
    }

    /// Растёт на единицу с каждым изменением, в том числе с отменой и повтором.
    pub fn revision(&self) -> u64 {
        self.revision
    }

    /// Тот же документ под другой версией: когда им заменяют другой, версия должна продолжать расти.
    pub fn with_revision(self, revision: u64) -> Self {
        Document { revision, ..self }
    }

    /// Содержимое слоя в кадре; None, если там пусто. У связанных Cel номер содержимого одинаковый.
    pub fn cel(&self, layer: LayerId, frame: FrameId) -> Option<(DataId, &CelData)> {
        let id = *self.structure.cels.get(&(layer, frame))?;
        self.data.get(&id).map(|data| (id, data))
    }

    /// Все занятые клетки: слой, кадр, номер содержимого, содержимое.
    pub fn cels(&self) -> impl Iterator<Item = (LayerId, FrameId, DataId, &CelData)> {
        self.structure.cels.iter().filter_map(|(&(layer, frame), &id)| self.data.get(&id).map(|data| (layer, frame, id, data)))
    }

    /// Сколько памяти занимают пиксели.
    pub fn pixel_bytes(&self) -> usize {
        self.data.values().map(|d| d.pixels.bytes().len()).sum()
    }

    /// Проверяет, что документ цел: номера не повторяются, ссылки ведут на существующее, палитры хватает.
    /// Возвращает описание первой поломки.
    pub fn check(&self) -> Result<(), String> {
        let s = &self.structure;
        let layers: BTreeSet<_> = s.layers.iter().map(|l| l.id).collect();
        let frames: BTreeSet<_> = s.frames.iter().map(|f| f.id).collect();
        let mut used: BTreeSet<_> = s.cels.values().copied().collect();
        self.check_tiles(&mut used)?;
        let ids: Vec<u32> = layers.iter().map(|l| l.0).chain(frames.iter().map(|f| f.0)).chain(self.data.keys().map(|d| d.0)).chain(s.tags.iter().map(|t| t.id.0)).chain(s.tilesets.iter().map(|t| t.id.0)).chain(s.slices.iter().map(|t| t.id.0)).collect();
        if layers.len() != s.layers.len() || frames.len() != s.frames.len() || ids.iter().collect::<BTreeSet<_>>().len() != ids.len() {
            return Err("номера повторяются".into());
        }
        if ids.iter().any(|&id| id >= s.next_id) {
            return Err("номер больше счётчика".into());
        }
        if frames.is_empty() {
            return Err("нет ни одного кадра".into());
        }
        if let Some(tag) = s.tags.iter().find(|t| !frames.contains(&t.from) || !frames.contains(&t.to) || s.span(t).0 > s.span(t).1) {
            return Err(format!("тег {:?} стоит на несуществующих кадрах", tag.id));
        }
        if let Some((cell, _)) = s.cels.iter().find(|((layer, frame), _)| !layers.contains(layer) || !frames.contains(frame)) {
            return Err(format!("Cel {cell:?} на несуществующем слое или кадре"));
        }
        s.check_groups()?;
        if used != self.data.keys().copied().collect() {
            return Err("содержимое потеряно или никому не нужно".into());
        }
        check_palette(s.mode, &s.palette).map_err(|e| e.to_string())?;
        for (id, data) in &self.data {
            let cells = data.pixels.width() as usize * data.pixels.height() as usize;
            let expected = cells * if data.tile.is_some() { 4 } else { s.mode.bytes_per_pixel() };
            if expected == 0 || data.pixels.bytes().len() != expected {
                return Err(format!("{id:?}: размер не сходится с числом байт"));
            }
        }
        match self.color_beyond(s.palette.len()) {
            Some(index) => Err(format!("цвета {index} нет в палитре")),
            None => Ok(()),
        }
    }

    /// Целы ли наборы тайлов, карты и области. Добавляет к `used` содержимое тайлов.
    fn check_tiles(&self, used: &mut BTreeSet<DataId>) -> Result<(), String> {
        let s = &self.structure;
        for set in &s.tilesets {
            let ids: BTreeSet<u16> = set.tiles.iter().map(|tile| tile.id).collect();
            if ids.len() != set.tiles.len() || ids.iter().any(|&id| id == 0 || id >= set.next) || set.width.min(set.height) < 2 {
                return Err(format!("набор тайлов {}: номера или размер", set.id.0));
            }
            for tile in &set.tiles {
                let whole = |d: &CelData| d.tile.is_none() && d.opacity == 255 && d.rect() == Rect::new(0, 0, set.width, set.height);
                if !used.insert(tile.data) || !self.data.get(&tile.data).is_some_and(whole) {
                    return Err(format!("тайл {} из набора {} испорчен", tile.id, set.id.0));
                }
            }
        }
        for layer in &s.layers {
            let set = layer.tileset.map(|id| s.tilesets.iter().find(|set| set.id == id).ok_or_else(|| format!("у карты {} нет набора тайлов", layer.id.0))).transpose()?;
            if set.is_some() != (layer.kind == Kind::Tilemap) {
                return Err(format!("слой {}: карта без тайлов или тайлы без карты", layer.id.0));
            }
            let known: BTreeSet<u16> = set.iter().flat_map(|set| &set.tiles).map(|tile| tile.id).collect();
            for (_, _, _, data) in self.cels().filter(|(id, ..)| *id == layer.id) {
                if data.tile != set.map(Tileset::size) {
                    return Err(format!("на слое {} чужое содержимое", layer.id.0));
                }
                let right = |&bytes: &[u8; 4]| {
                    let cell = Cell::read(bytes);
                    cell.write() == bytes && (cell.tile == 0 || known.contains(&cell.tile)) && (!cell.turn || data.tile.is_some_and(|(w, h)| w == h))
                };
                if data.tile.is_some() && !data.pixels.bytes().as_chunks::<4>().0.iter().all(right) {
                    return Err(format!("на карте {} клетка с неизвестным тайлом", layer.id.0));
                }
            }
        }
        match s.slices.iter().find(|slice| crate::execute::checked((*slice).clone()).is_err()) {
            Some(slice) => Err(format!("область {}: неверные размеры", slice.id.0)),
            None => Ok(()),
        }
    }

    /// Нарисованный номер цвета, которого нет среди первых `length`. В режиме RGBA такого не бывает.
    pub(crate) fn color_beyond(&self, length: usize) -> Option<u8> {
        match self.structure.mode {
            ColorMode::Rgba | ColorMode::Grayscale => None,
            ColorMode::Indexed { .. } => self.data.values().filter(|d| d.tile.is_none()).flat_map(|d| d.pixels.bytes()).copied().find(|&i| usize::from(i) >= length),
        }
    }
}

/// Имя документа или слоя без пробелов по краям.
pub(crate) fn check_name(name: &str) -> Result<String, Error> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > MAX_NAME || name.chars().any(char::is_control) {
        return Err(Error::BadName);
    }
    Ok(name.to_string())
}

/// Годится ли палитра для режима.
pub(crate) fn check_palette(mode: ColorMode, palette: &[Rgba]) -> Result<(), Error> {
    let enough = match mode {
        ColorMode::Rgba | ColorMode::Grayscale => true,
        ColorMode::Indexed { transparent } => usize::from(transparent) < palette.len(),
    };
    if enough && palette.len() <= 256 { Ok(()) } else { Err(Error::BadPalette) }
}

/// Как в файле записано то, для чего в JSON нет прямого вида.
mod written {
    use serde::{Deserialize, Deserializer, Serialize, Serializer};

    use super::{BTreeMap, DataId, FrameId, LayerId, Rgba};
    use crate::color::{hex, Hex};

    /// Палитра: строки `#rrggbb`.
    pub mod palette {
        use super::*;

        pub fn serialize<S: Serializer>(palette: &[Rgba], to: S) -> Result<S::Ok, S::Error> {
            to.collect_seq(palette.iter().map(|&color| hex(color)))
        }

        pub fn deserialize<'de, D: Deserializer<'de>>(from: D) -> Result<Vec<Rgba>, D::Error> {
            Ok(Vec::<Hex>::deserialize(from)?.into_iter().map(|hex| hex.0).collect())
        }
    }

    /// Занятые клетки: `[слой, кадр, содержимое]`.
    pub mod cels {
        use super::*;

        type Cels = BTreeMap<(LayerId, FrameId), DataId>;

        pub fn serialize<S: Serializer>(cels: &Cels, to: S) -> Result<S::Ok, S::Error> {
            cels.iter().map(|(&(layer, frame), &data)| (layer, frame, data)).collect::<Vec<_>>().serialize(to)
        }

        pub fn deserialize<'de, D: Deserializer<'de>>(from: D) -> Result<Cels, D::Error> {
            let list = Vec::<(LayerId, FrameId, DataId)>::deserialize(from)?;
            let count = list.len();
            let cels: Cels = list.into_iter().map(|(layer, frame, data)| ((layer, frame), data)).collect();
            if cels.len() == count { Ok(cels) } else { Err(serde::de::Error::custom("клетка занята дважды")) }
        }
    }
}
