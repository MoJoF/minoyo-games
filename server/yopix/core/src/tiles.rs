//! Наборы тайлов и карты из них.
//!
//! Тайл хранится так же, как содержимое Cel, поэтому рисование и отмена у них общие. Карта тоже лежит в Cel, но вместо пикселей
//! в ней клетки: номер тайла и как он повёрнут.

use serde::{Deserialize, Serialize};

use crate::color::{Pixel, Rgba};
use crate::compose::color_of;
use crate::document::{CelData, DataId, Document, FrameId, LayerId};
use crate::{Error, Pixels, Rect};

/// Номер набора тайлов.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct TilesetId(pub u32);

/// Набор тайлов одного размера.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Tileset {
    pub id: TilesetId,
    pub name: String,
    pub width: u32,
    pub height: u32,
    /// В порядке показа.
    pub tiles: Vec<Tile>,
    /// Следующий номер тайла. Номера не повторяются, даже когда тайл удалили.
    pub next: u16,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Tile {
    /// Номер внутри набора, с единицы. От перестановки не меняется.
    pub id: u16,
    pub data: DataId,
}

impl Tileset {
    pub fn tile(&self, id: u16) -> Option<Tile> {
        self.tiles.iter().copied().find(|tile| tile.id == id)
    }

    pub fn size(&self) -> (u32, u32) {
        (self.width, self.height)
    }
}

/// Именованная область: кнопка, рамка окна, голова персонажа.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Slice {
    pub id: SliceId,
    pub name: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    /// Середина, которая тянется, когда рамку растягивают: `[x, y, ширина, высота]` от угла области.
    pub center: Option<[u32; 4]>,
    /// Точка опоры от угла области.
    pub pivot: Option<[i32; 2]>,
}

/// Номер именованной области.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct SliceId(pub u32);

/// Клетка карты. Тайл сначала поворачивается вокруг диагонали (`turn`), потом отражается.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(from = "Written")]
pub struct Cell {
    /// Номер тайла; 0 значит пусто.
    pub tile: u16,
    pub flip_x: bool,
    pub flip_y: bool,
    pub turn: bool,
}

/// Как клетку пишут в JSON: просто номер или номер с поворотом.
#[derive(Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(untagged, expecting = "номер тайла или {\"tile\": 3, \"flip_x\": true}")]
enum Written {
    Tile(u16),
    Turned {
        tile: u16,
        #[serde(default)]
        flip_x: bool,
        #[serde(default)]
        flip_y: bool,
        #[serde(default)]
        turn: bool,
    },
}

impl From<Written> for Cell {
    fn from(written: Written) -> Self {
        match written {
            Written::Tile(tile) => Cell::new(tile, 0),
            Written::Turned { tile, flip_x, flip_y, turn } => Cell::new(tile, Cell { tile, flip_x, flip_y, turn }.turns()),
        }
    }
}

impl Serialize for Cell {
    fn serialize<S: serde::Serializer>(&self, to: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeMap;
        if self.turns() == 0 {
            return to.serialize_u16(self.tile);
        }
        let mut map = to.serialize_map(None)?;
        map.serialize_entry("tile", &self.tile)?;
        for (name, _) in [("flip_x", self.flip_x), ("flip_y", self.flip_y), ("turn", self.turn)].iter().filter(|(_, on)| *on) {
            map.serialize_entry(name, &true)?;
        }
        map.end()
    }
}

impl Cell {
    /// Пустая клетка не бывает повёрнутой, иначе одинаковые карты отличались бы.
    pub(crate) fn new(tile: u16, turns: u8) -> Self {
        let turns = if tile == 0 { 0 } else { turns };
        Cell { tile, flip_x: turns & 1 > 0, flip_y: turns & 2 > 0, turn: turns & 4 > 0 }
    }

    /// Поворот одним числом от 0 до 7.
    pub fn turns(&self) -> u8 {
        u8::from(self.flip_x) | u8::from(self.flip_y) << 1 | u8::from(self.turn) << 2
    }

    pub(crate) fn read(bytes: Pixel) -> Self {
        Cell::new(u16::from_le_bytes([bytes[0], bytes[1]]), bytes[2])
    }

    pub(crate) fn write(self) -> Pixel {
        let [low, high] = self.tile.to_le_bytes();
        [low, high, self.turns(), 0]
    }

    /// Какой пиксель тайла виден в точке клетки `(u, v)`. Поворот бывает только у квадратных тайлов.
    pub(crate) fn source(&self, (u, v): (u32, u32), (width, height): (u32, u32)) -> (u32, u32) {
        let u = if self.flip_x { width - 1 - u } else { u };
        let v = if self.flip_y { height - 1 - v } else { v };
        if self.turn { (v, u) } else { (u, v) }
    }

    /// Обратное к `source`: в какой точке клетки виден пиксель тайла.
    pub(crate) fn target(&self, (a, b): (u32, u32), (width, height): (u32, u32)) -> (u32, u32) {
        let (u, v) = if self.turn { (b, a) } else { (a, b) };
        (if self.flip_x { width - 1 - u } else { u }, if self.flip_y { height - 1 - v } else { v })
    }

    /// Чем заменить клетку, если её тайл выглядит как `other`.
    pub(crate) fn through(&self, other: Cell) -> Cell {
        let corners = [(0, 0), (0, 1), (1, 0), (1, 1)];
        let same = |turns: &u8| corners.iter().all(|&at| Cell::new(1, *turns).source(at, (2, 2)) == other.source(self.source(at, (2, 2)), (2, 2)));
        Cell::new(other.tile, (0..8).find(same).unwrap_or(0))
    }
}

/// Содержимое слоя в кадре, из которого можно брать пиксели, будь то рисунок или карта.
pub(crate) struct Source<'a> {
    data: &'a CelData,
    /// Пиксели тайлов по их номерам; у обычного слоя пусто.
    tiles: Vec<Option<&'a Pixels>>,
    blank: Pixel,
}

impl Source<'_> {
    pub fn rect(&self) -> Rect {
        self.data.rect()
    }

    pub fn opacity(&self) -> u8 {
        self.data.opacity
    }

    /// Пиксель в точке холста, внутри `rect`.
    pub fn at(&self, x: i32, y: i32) -> Pixel {
        let (x, y) = ((x - self.data.x) as u32, (y - self.data.y) as u32);
        let Some((width, height)) = self.data.tile else { return self.data.pixels.pixel(x, y) };
        let cell = Cell::read(self.data.pixels.pixel(x / width, y / height));
        let Some(Some(tile)) = self.tiles.get(usize::from(cell.tile)) else { return self.blank };
        let (u, v) = cell.source((x % width, y % height), (width, height));
        tile.pixel(u, v)
    }
}

impl Document {
    pub fn tilesets(&self) -> &[Tileset] {
        &self.structure.tilesets
    }

    pub fn slices(&self) -> &[Slice] {
        &self.structure.slices
    }

    pub fn tileset(&self, id: TilesetId) -> Result<&Tileset, Error> {
        self.tilesets().iter().find(|set| set.id == id).ok_or_else(|| Error::UnknownTileset(id.0.to_string()))
    }

    /// Набор тайлов слоя-карты.
    pub fn tileset_of(&self, layer: LayerId) -> Option<&Tileset> {
        let id = self.layers().iter().find(|l| l.id == layer)?.tileset?;
        self.tileset(id).ok()
    }

    pub(crate) fn source(&self, layer: LayerId, frame: FrameId) -> Option<Source<'_>> {
        let (_, data) = self.cel(layer, frame)?;
        let mut tiles = Vec::new();
        if data.tile.is_some() {
            let set = self.tileset_of(layer)?;
            tiles.resize(usize::from(set.next), None);
            for tile in &set.tiles {
                tiles[usize::from(tile.id)] = self.data.get(&tile.data).map(|data| &data.pixels);
            }
        }
        Some(Source { data, tiles, blank: self.mode().blank() })
    }

    /// Пиксели тайла RGBA.
    pub fn tile_picture(&self, set: &Tileset, tile: u16) -> Result<Vec<u8>, Error> {
        let data = set.tile(tile).and_then(|tile| self.data.get(&tile.data)).ok_or(Error::UnknownTile(tile))?;
        let size = Rect::new(0, 0, set.width, set.height);
        Ok(crate::mask::cells(size).flat_map(|(x, y)| color_of(self, data.pixels.pixel(x as u32, y as u32))).collect())
    }

    /// Клетки карты, которые видны на холсте, строками; место первой в пикселях. Пустые края остаются нулями.
    pub fn map(&self, layer: LayerId, frame: FrameId) -> Result<Map, Error> {
        let set = self.tileset_of(layer).ok_or(Error::NotMap)?;
        let grid = Grid::of(self, layer, frame, set.size());
        let columns = grid.columns();
        let rows = (0..columns.height as i32).map(|row| (0..columns.width as i32).map(|column| grid.at(columns.x + column, columns.y + row)).collect());
        Ok(Map { x: grid.start.0 + columns.x * set.width as i32, y: grid.start.1 + columns.y * set.height as i32, column: columns.x, row: columns.y, rows: rows.collect() })
    }

    /// Где на холсте виден тайл в этом содержимом карты.
    pub(crate) fn shown(&self, map: &CelData, tile: u16) -> Option<Rect> {
        let (width, height) = map.tile?;
        let whole = Rect::new(0, 0, map.pixels.width(), map.pixels.height());
        let used = crate::execute::bounds(whole, |x, y| Cell::read(map.pixels.pixel(x as u32, y as u32)).tile == tile)?;
        Some(Rect::new(map.x + used.x * width as i32, map.y + used.y * height as i32, used.width * width, used.height * height))
    }
}

/// Карта для записи в файл и для чтения.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Map {
    /// Угол первой клетки на холсте, в пикселях.
    pub x: i32,
    pub y: i32,
    /// Её место в клетках: такие же числа понимает `place_tiles`.
    pub column: i32,
    pub row: i32,
    pub rows: Vec<Vec<Cell>>,
}

/// Сетка карты поверх холста: клетка (0, 0) начинается в `start`.
pub(crate) struct Grid<'a> {
    data: Option<&'a CelData>,
    size: (u32, u32),
    canvas: Rect,
    pub start: (i32, i32),
}

impl<'a> Grid<'a> {
    pub fn of(doc: &'a Document, layer: LayerId, frame: FrameId, size: (u32, u32)) -> Self {
        let data = doc.cel(layer, frame).map(|(_, data)| data);
        // Карту можно сдвинуть не на целую клетку, тогда сдвинута и сетка.
        let start = data.map_or((0, 0), |data| (data.x.rem_euclid(size.0 as i32), data.y.rem_euclid(size.1 as i32)));
        Grid { data, size, canvas: doc.canvas(), start }
    }

    /// Клетки, которых касается прямоугольник холста.
    pub fn over(&self, area: Rect) -> Rect {
        let (width, height) = (self.size.0 as i32, self.size.1 as i32);
        let (left, top) = ((area.x - self.start.0).div_euclid(width), (area.y - self.start.1).div_euclid(height));
        let (right, bottom) = ((area.right() as i32 - 1 - self.start.0).div_euclid(width), (area.bottom() as i32 - 1 - self.start.1).div_euclid(height));
        Rect::new(left, top, (right - left + 1) as u32, (bottom - top + 1) as u32)
    }

    /// Все клетки, видные на холсте.
    pub fn columns(&self) -> Rect {
        self.over(self.canvas)
    }

    /// Место клетки на холсте.
    pub fn place(&self, column: i32, row: i32) -> Rect {
        Rect::new(self.start.0 + column * self.size.0 as i32, self.start.1 + row * self.size.1 as i32, self.size.0, self.size.1)
    }

    pub fn at(&self, column: i32, row: i32) -> Cell {
        let Some(data) = self.data else { return Cell::default() };
        let place = self.place(column, row);
        if !data.rect().contains(&place) {
            return Cell::default();
        }
        Cell::read(data.pixels.pixel((place.x - data.x) as u32 / self.size.0, (place.y - data.y) as u32 / self.size.1))
    }
}

/// Пиксели тайла после поворота.
pub(crate) fn turned(tile: &Pixels, turns: u8) -> Pixels {
    let size = (tile.width(), tile.height());
    let mut out = tile.clone();
    for (x, y) in crate::mask::cells(Rect::new(0, 0, size.0, size.1)) {
        let (u, v) = Cell::new(1, turns).source((x as u32, y as u32), size);
        out.set(x as u32, y as u32, tile.pixel(u, v));
    }
    out
}

/// Сколько поворотов бывает у тайла: на бок ложатся только квадратные.
pub(crate) fn variants((width, height): (u32, u32)) -> u8 {
    if width == height { 8 } else { 4 }
}

/// Тайлы, которые можно заменить более ранними: номер и чем заменить.
pub fn repeats(doc: &Document, set: &Tileset, mirrored: bool) -> Vec<(u16, Cell)> {
    let mut known: std::collections::HashMap<Vec<u8>, u16> = std::collections::HashMap::new();
    let mut found = Vec::new();
    for tile in &set.tiles {
        let Some(data) = doc.data.get(&tile.data) else { continue };
        // Ищем, как повернуть прежний тайл, чтобы он стал этим: значит, этот надо повернуть обратно.
        let same = (0..if mirrored { variants(set.size()) } else { 1 }).find_map(|turns| {
            let earlier = *known.get(turned(&data.pixels, turns).bytes())?;
            let back = (0..8).find(|&back| Cell::new(1, back).through(Cell::new(1, turns)) == Cell::new(1, 0))?;
            Some(Cell::new(earlier, back))
        });
        match same {
            Some(cell) => found.push((tile.id, cell)),
            None => drop(known.insert(data.pixels.bytes().to_vec(), tile.id)),
        }
    }
    found
}

/// Насколько виден шов, если тайл повторять: перепад цвета через край рядом с обычным перепадом внутри.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Seam {
    pub tile: u16,
    /// Слева направо: [через край, внутри], от 0 до 255.
    pub across: [u32; 2],
    /// Сверху вниз.
    pub down: [u32; 2],
    /// Край выделяется заметно сильнее, чем рисунок внутри.
    pub visible: bool,
}

/// Проверяет, повторяются ли тайлы без шва.
pub fn seams(doc: &Document, set: &Tileset) -> Result<Vec<Seam>, Error> {
    set.tiles.iter().map(|tile| {
        let bytes = doc.tile_picture(set, tile.id)?;
        let pixels: &[Rgba] = bytes.as_chunks().0;
        let at = |x: u32, y: u32| pixels[(y * set.width + x) as usize];
        let jump = |a: Rgba, b: Rgba| if a[3] == 0 && b[3] == 0 { 0 } else { u32::from(crate::color::difference(a, b)) };
        // Средний перепад между соседними полосами и между последней и первой.
        let measure = |length: u32, side: u32, get: &dyn Fn(u32, u32) -> Rgba| {
            let between = |a: u32, b: u32| (0..side).map(|i| jump(get(a, i), get(b, i))).sum::<u32>() / side;
            let inside: u32 = (1..length).map(|i| between(i - 1, i)).sum();
            [between(length - 1, 0), inside / (length - 1).max(1)]
        };
        let (across, down) = (measure(set.width, set.height, &at), measure(set.height, set.width, &|a, b| at(b, a)));
        let visible = |[edge, inside]: [u32; 2]| edge > inside * 2 + 24;
        Ok(Seam { tile: tile.id, across, down, visible: visible(across) || visible(down) })
    }).collect()
}
