//! Документ: слои, кадры и их содержимое. Менять его можно только командами через [`crate::Editor`].

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

use crate::color::{ColorMode, Rgba};
use crate::{Error, Limits, Pixels, Rect};

pub(crate) const DEFAULT_DURATION: u32 = 100;
pub(crate) const MAX_DURATION: u32 = 65_535;
const MAX_NAME: usize = 100;

/// Номер слоя: не меняется и не повторяется, пока слой есть в документе или в истории.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
pub struct LayerId(pub u32);

/// Номер кадра. Это не место кадра по порядку.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
pub struct FrameId(pub u32);

/// Номер содержимого Cel. У связанных Cel он общий.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
pub struct DataId(pub u32);

/// Номер тега анимации.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
pub struct TagId(pub u32);

/// Как проигрывать кадры.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Direction {
    #[default]
    Forward,
    Reverse,
    /// Туда и обратно, крайние кадры по одному разу.
    PingPong,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Layer {
    pub id: LayerId,
    pub name: String,
    pub visible: bool,
    pub locked: bool,
    pub opacity: u8,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Frame {
    pub id: FrameId,
    pub duration_ms: u32,
}

/// Именованный отрезок анимации: «ходьба», «прыжок».
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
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
    pub pixels: Pixels,
}

impl CelData {
    /// Место и размер на холсте.
    pub fn rect(&self) -> Rect {
        Rect::new(self.x, self.y, self.pixels.width(), self.pixels.height())
    }
}

/// Всё, кроме пикселей: занимает мало, поэтому для отмены копируется целиком.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Structure {
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub mode: ColorMode,
    pub palette: Vec<Rgba>,
    /// Снизу вверх.
    pub layers: Vec<Layer>,
    pub frames: Vec<Frame>,
    /// Какое содержимое стоит на слое в кадре. Связанные Cel указывают на одно и то же, поэтому циклов не бывает.
    pub cels: BTreeMap<(LayerId, FrameId), DataId>,
    pub tags: Vec<Tag>,
    /// Следующий свободный номер, общий для слоёв, кадров, тегов и содержимого.
    pub next_id: u32,
}

impl Structure {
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
        if width.max(height) > limits.side {
            return Err(Error::Limit { what: "сторона холста", max: u64::from(limits.side) });
        }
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
            next_id: 2,
        };
        Ok(Document { structure, data: BTreeMap::new(), revision: 0 })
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
        let used: BTreeSet<_> = s.cels.values().copied().collect();
        let ids: Vec<u32> = layers.iter().map(|l| l.0).chain(frames.iter().map(|f| f.0)).chain(self.data.keys().map(|d| d.0)).chain(s.tags.iter().map(|t| t.id.0)).collect();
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
        if used != self.data.keys().copied().collect() {
            return Err("содержимое потеряно или никому не нужно".into());
        }
        check_palette(s.mode, &s.palette).map_err(|e| e.to_string())?;
        for (id, data) in &self.data {
            let expected = data.rect().area() as usize * s.mode.bytes_per_pixel();
            if expected == 0 || data.pixels.bytes().len() != expected {
                return Err(format!("{id:?}: размер не сходится с числом байт"));
            }
        }
        match self.color_beyond(s.palette.len()) {
            Some(index) => Err(format!("цвета {index} нет в палитре")),
            None => Ok(()),
        }
    }

    /// Нарисованный номер цвета, которого нет среди первых `length`. В режиме RGBA такого не бывает.
    pub(crate) fn color_beyond(&self, length: usize) -> Option<u8> {
        match self.structure.mode {
            ColorMode::Rgba => None,
            ColorMode::Indexed { .. } => self.data.values().flat_map(|d| d.pixels.bytes()).copied().find(|&i| usize::from(i) >= length),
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
        ColorMode::Rgba => true,
        ColorMode::Indexed { transparent } => usize::from(transparent) < palette.len(),
    };
    if enough && palette.len() <= 256 { Ok(()) } else { Err(Error::BadPalette) }
}
