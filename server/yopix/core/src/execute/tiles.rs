//! Команды для наборов тайлов и карт.

use std::collections::HashMap;

use super::{bounds, check_name, check_place, check_point, editable_cell, layer_at, layers, remember, shift, unlocked};
use crate::color::{Ink, Pixel};
use crate::command::Ref;
use crate::document::{CelData, DataId, FrameId, Kind, LayerId};
use crate::mask::cells;
use crate::stamp::Stamp;
use crate::tiles::{repeats, turned, variants, Cell, Grid, Tile, Tileset, TilesetId};
use crate::transaction::Transaction;
use crate::{Error, Pixels, Rect};

const MAX_SIDE: u32 = 256;

pub fn create(tx: &mut Transaction, name: &str, (width, height): (u32, u32), alias: Option<&str>) -> Result<u32, Error> {
    let name = check_name(name)?;
    if !(2..=MAX_SIDE).contains(&width) || !(2..=MAX_SIDE).contains(&height) {
        return Err(Error::BadTileSize);
    }
    check_place(None, tx.doc().tilesets().len(), tx.limits.tilesets, "наборы тайлов")?;
    let id = TilesetId(tx.next_id()?);
    remember(&mut tx.tileset_names, alias, id)?;
    tx.structure().tilesets.push(Tileset { id, name, width, height, tiles: Vec::new(), next: 1 });
    Ok(id.0)
}

pub fn rename(tx: &mut Transaction, set: &Ref, name: &str) -> Result<(), Error> {
    let (at, name) = (set_at(tx, set)?, check_name(name)?);
    tx.structure().tilesets[at].name = name;
    Ok(())
}

pub fn delete(tx: &mut Transaction, set: &Ref) -> Result<(), Error> {
    let at = set_at(tx, set)?;
    let id = tx.doc().tilesets()[at].id;
    if tx.doc().layers().iter().any(|l| l.tileset == Some(id)) {
        return Err(Error::TilesetInUse);
    }
    let gone = tx.structure().tilesets.remove(at);
    gone.tiles.iter().for_each(|tile| tx.release(tile.data));
    Ok(())
}

/// Новый тайл: пустой, копия другого или из картинки.
pub fn add(tx: &mut Transaction, set: &Ref, index: Option<usize>, like: Option<Cell>, picture: Option<Stamp>) -> Result<u32, Error> {
    let at = set_at(tx, set)?;
    let mut pixels = match like {
        Some(like) => turned(&tx.doc().data[&check_cell(&tx.doc().tilesets()[at], like)?.ok_or(Error::UnknownTile(0))?.data].pixels, like.turns()),
        None => empty(tx, at)?,
    };
    if let Some(picture) = picture {
        lay_picture(&mut pixels, &picture)?;
    }
    insert(tx, at, index, pixels).map(u32::from)
}

pub fn set(tx: &mut Transaction, set: &Ref, tile: u16, index: Option<usize>, picture: Option<Stamp>) -> Result<(), Error> {
    let at = set_at(tx, set)?;
    let place = tile_at(&tx.doc().tilesets()[at], tile)?;
    if let Some(picture) = picture {
        let mut pixels = empty(tx, at)?;
        lay_picture(&mut pixels, &picture)?;
        let data = tx.doc().tilesets()[at].tiles[place].data;
        let area = Rect::new(0, 0, pixels.width(), pixels.height());
        tx.paint(data, area, Ink::Replace, |x, y| Some(pixels.pixel(x as u32, y as u32)));
    }
    if let Some(index) = index {
        shift(&mut tx.structure().tilesets[at].tiles, place, index)?;
    }
    Ok(())
}

/// Удаляет тайл. На картах вместо него встаёт `replace` или пустота.
pub fn remove(tx: &mut Transaction, set: &Ref, tile: u16, replace: Cell) -> Result<(), Error> {
    let at = set_at(tx, set)?;
    let place = tile_at(&tx.doc().tilesets()[at], tile)?;
    check_cell(&tx.doc().tilesets()[at], replace)?;
    if replace.tile == tile {
        return Err(Error::UnknownTile(tile));
    }
    exchange(tx, at, &HashMap::from([(tile, replace)]))?;
    let gone = tx.structure().tilesets[at].tiles.remove(place);
    tx.release(gone.data);
    Ok(())
}

/// Оставляет по одному тайлу из одинаковых.
pub fn merge(tx: &mut Transaction, set: &Ref, mirrored: bool) -> Result<(), Error> {
    let at = set_at(tx, set)?;
    let count = tx.doc().tilesets()[at].tiles.len() as u64;
    tx.spend(count * area_of(&tx.doc().tilesets()[at]) * 8)?;
    let found: HashMap<u16, Cell> = repeats(tx.doc(), &tx.doc().tilesets()[at], mirrored).into_iter().collect();
    exchange(tx, at, &found)?;
    let (gone, stay): (Vec<Tile>, Vec<Tile>) = tx.doc().tilesets()[at].tiles.iter().partition(|tile| found.contains_key(&tile.id));
    tx.structure().tilesets[at].tiles = stay;
    gone.iter().for_each(|tile| tx.release(tile.data));
    Ok(())
}

/// Режет картинку на тайлы. Возвращает номер первого нового.
pub fn cut(tx: &mut Transaction, set: &Ref, picture: &Stamp, (margin, gap): (u32, u32), unique: bool) -> Result<Option<u32>, Error> {
    let at = set_at(tx, set)?;
    let (width, height) = tx.doc().tilesets()[at].size();
    let fit = |whole: u32, side: u32| (u64::from(whole) + u64::from(gap)).saturating_sub(2 * u64::from(margin)) / (u64::from(side) + u64::from(gap));
    let (columns, rows) = (fit(picture.rect.width, width), fit(picture.rect.height, height));
    if columns * rows == 0 {
        return Err(Error::BadTileSize);
    }
    let mut known = Known::new(tx, at, false);
    let mut first = None;
    for index in 0..columns * rows {
        let start = |cell: u64, side: u32| (u64::from(margin) + cell * u64::from(side + gap)) as i32;
        let (x, y) = (start(index % columns, width), start(index / columns, height));
        let mut pixels = empty(tx, at)?;
        for (u, v) in cells(Rect::new(0, 0, width, height)) {
            if let Some(pixel) = picture.at(x + u, y + v) {
                pixels.set(u as u32, v as u32, pixel);
            }
        }
        let new = if unique { known.find_or_add(tx, at, pixels)?.1 } else { Some(insert(tx, at, None, pixels)?) };
        first = first.or(new);
    }
    Ok(first.map(u32::from))
}

/// Что и куда ставить на карту.
pub struct Layout<'a> {
    pub x: i32,
    pub y: i32,
    /// Узор: None оставляет клетку прежней, 0 стирает.
    pub rows: &'a [Vec<Option<Cell>>],
    /// Сколько клеток заполнить узором; без них один раз.
    pub size: (Option<u32>, Option<u32>),
    /// Залить от точки все соседние клетки с тем же тайлом.
    pub flood: bool,
}

pub fn place(tx: &mut Transaction, layer: &Ref, frame: &Ref, layout: &Layout) -> Result<(), Error> {
    let cell = editable_cell(tx, layer, frame)?;
    let set = tx.doc().tileset_of(cell.0).ok_or(Error::NotMap)?.clone();
    check_point([layout.x, layout.y])?;
    for tile in layout.rows.iter().flatten().flatten() {
        check_cell(&set, *tile)?;
    }
    let (columns, rows) = (layout.rows.iter().map(Vec::len).max().unwrap_or(0) as u32, layout.rows.len() as u32);
    if columns == 0 {
        return Err(Error::BadSize);
    }
    let grid = Grid::of(tx.doc(), cell.0, cell.1, set.size());
    let area = if layout.flood { grid.columns() } else { Rect::new(layout.x, layout.y, layout.size.0.unwrap_or(columns), layout.size.1.unwrap_or(rows)) };
    let Some(area) = area.intersect(&grid.columns()) else { return Ok(()) };
    let old = grid.at(layout.x, layout.y);
    let flooded = layout.flood.then(|| crate::mask::Mask::flood(area, [layout.x, layout.y], (false, false), |x, y| grid.at(x, y) == old));
    let pattern = |x: i32, y: i32| {
        let (column, row) = ((x - layout.x).rem_euclid(columns as i32), (y - layout.y).rem_euclid(rows as i32));
        let value = layout.rows[row as usize].get(column as usize).copied().flatten()?;
        // Клетка выделена, если выделена её середина.
        let place = grid.place(x, y);
        let middle = (place.x + (set.width / 2) as i32, place.y + (set.height / 2) as i32);
        let allowed = flooded.as_ref().is_none_or(|mask| mask.covers(x, y)) && tx.selection.as_ref().is_none_or(|mask| mask.covers(middle.0, middle.1));
        allowed.then_some(value)
    };
    let planned: HashMap<(i32, i32), Cell> = cells(area).filter_map(|(x, y)| pattern(x, y).map(|value| ((x, y), value))).collect();
    tx.spend(area.area())?;
    put(tx, cell, &set, &planned)
}

/// Записывает клетки. Карты в кадре ещё нет: создаёт её.
fn put(tx: &mut Transaction, cell: (LayerId, FrameId), set: &Tileset, planned: &HashMap<(i32, i32), Cell>) -> Result<(), Error> {
    let grid = Grid::of(tx.doc(), cell.0, cell.1, set.size());
    let start = grid.start;
    let changed: Vec<(i32, i32)> = planned.iter().filter(|(&(x, y), &new)| grid.at(x, y) != new).map(|(&at, _)| at).collect();
    let area = |wanted: &dyn Fn(&(i32, i32)) -> bool| changed.iter().filter(|at| wanted(at)).map(|&(x, y)| grid.place(x, y)).reduce(|a, b| a.union(&b));
    let (all, filled) = (area(&|_| true), area(&|at| planned[at].tile > 0));
    let Some(all) = all else { return Ok(()) };
    let id = match (tx.doc().cel(cell.0, cell.1).map(|(id, _)| id), filled) {
        (Some(id), filled) => {
            filled.map_or(Ok(()), |filled| tx.grow(id, filled))?;
            id
        }
        (None, None) => return Ok(()),
        (None, Some(filled)) => {
            let pixels = tx.allocate_map(filled.width / set.width, filled.height / set.height, None)?;
            let id = DataId(tx.next_id()?);
            tx.put(id, CelData { x: filled.x, y: filled.y, opacity: 255, pixels, tile: Some(set.size()) });
            tx.structure().cels.insert(cell, id);
            id
        }
    };
    tx.place_cells(id, all, |x, y| planned.get(&((x - start.0).div_euclid(set.width as i32), (y - start.1).div_euclid(set.height as i32))).copied());
    Ok(())
}

/// Рисование по карте меняет сами тайлы: правка видна сразу везде, где такой тайл стоит. На пустом месте появляются новые тайлы.
pub fn draw(tx: &mut Transaction, cell: (LayerId, FrameId), area: Rect, ink: Ink, value: impl Fn(i32, i32) -> Option<Pixel>) -> Result<(), Error> {
    let Some(set) = tx.doc().tileset_of(cell.0).cloned() else { return Ok(()) };
    let (size, whole) = (set.size(), Rect::new(0, 0, set.width, set.height));
    let grid = Grid::of(tx.doc(), cell.0, cell.1, size);
    let touched: Vec<((i32, i32), Rect, Cell)> = cells(grid.over(area)).map(|(x, y)| ((x, y), grid.place(x, y), grid.at(x, y))).collect();
    let inside = |x: i32, y: i32| if area.contains(&Rect::new(x, y, 1, 1)) { value(x, y) } else { None };
    for (_, place, old) in touched.iter().filter(|(.., old)| old.tile > 0) {
        let Some(tile) = set.tile(old.tile) else { continue };
        tx.paint(tile.data, whole, ink, |a, b| {
            let (u, v) = old.target((a as u32, b as u32), size);
            inside(place.x + u as i32, place.y + v as i32)
        });
    }
    let at = tx.doc().tilesets().iter().position(|other| other.id == set.id).unwrap_or(0);
    let blank = tx.doc().mode().blank();
    let mut known = None;
    let mut planned = HashMap::new();
    for (column, place, _) in touched.iter().filter(|(.., old)| old.tile == 0) {
        let mut pixels = empty(tx, at)?;
        for (u, v) in cells(whole) {
            if let Some(pixel) = inside(place.x + u, place.y + v).filter(|&pixel| pixel != blank) {
                pixels.set(u as u32, v as u32, pixel);
            }
        }
        let known = known.get_or_insert_with(|| Known::new(tx, at, false));
        planned.insert(*column, known.find_or_add(tx, at, pixels)?.0);
    }
    put(tx, cell, &set, &planned)
}

/// Режет слой на тайлы: он становится картой.
pub fn from_pixels(tx: &mut Transaction, layer: &Ref, set: &Ref, mirrored: bool) -> Result<(), Error> {
    let (layer, at) = (layer_at(tx, layer)?, set_at(tx, set)?);
    let id = unlocked(tx, layer)?;
    match tx.doc().layers()[layer].kind {
        Kind::Paint => {}
        Kind::Group => return Err(Error::LayerIsGroup),
        Kind::Tilemap | Kind::Reference => return Err(Error::NotForMap),
    }
    let (set, size) = (tx.doc().tilesets()[at].id, tx.doc().tilesets()[at].size());
    let mut known = Known::new(tx, at, mirrored);
    let mut data: Vec<DataId> = tx.doc().cels().filter(|(l, ..)| *l == id).map(|(_, _, data, _)| data).collect();
    data.sort_unstable();
    data.dedup();
    for data in data {
        let old = tx.doc().data[&data].clone();
        // Сетка идёт от угла холста, а рисунок может начинаться где угодно.
        let (w, h) = (size.0 as i32, size.1 as i32);
        let (left, top) = (old.x.div_euclid(w), old.y.div_euclid(h));
        let (right, bottom) = ((old.rect().right() as i32 - 1).div_euclid(w), (old.rect().bottom() as i32 - 1).div_euclid(h));
        let grid = Rect::new(0, 0, (right - left + 1) as u32, (bottom - top + 1) as u32);
        tx.spend(grid.area() * u64::from(size.0) * u64::from(size.1))?;
        check_point([left * w, top * h])?;
        let mut map = tx.allocate_map(grid.width, grid.height, Some(data))?;
        for (column, row) in cells(grid) {
            let mut pixels = empty(tx, at)?;
            for (u, v) in cells(Rect::new(0, 0, size.0, size.1)) {
                let (x, y) = ((left + column) * w + u, (top + row) * h + v);
                if old.rect().contains(&Rect::new(x, y, 1, 1)) {
                    pixels.set(u as u32, v as u32, old.pixels.pixel((x - old.x) as u32, (y - old.y) as u32));
                }
            }
            map.set(column as u32, row as u32, known.find_or_add(tx, at, pixels)?.0.write());
        }
        tx.put(data, CelData { x: left * w, y: top * h, opacity: old.opacity, pixels: map, tile: Some(size) });
    }
    let layer = &mut tx.structure().layers[layer];
    (layer.kind, layer.tileset) = (Kind::Tilemap, Some(set));
    Ok(())
}

/// Обратно: карта становится обычным слоем, набор тайлов остаётся.
pub fn to_pixels(tx: &mut Transaction, layer: &Ref) -> Result<(), Error> {
    let at = layer_at(tx, layer)?;
    let id = unlocked(tx, at)?;
    if tx.doc().layers()[at].kind != Kind::Tilemap {
        return Err(Error::NotMap);
    }
    let old: Vec<(FrameId, DataId)> = tx.doc().cels().filter(|(l, ..)| *l == id).map(|(_, frame, data, _)| (frame, data)).collect();
    let mut done: HashMap<DataId, DataId> = HashMap::new();
    for (frame, data) in old {
        let new = match done.get(&data) {
            Some(&new) => new,
            None => {
                let new = layers::plain(tx, id, frame)?;
                done.insert(data, new);
                new
            }
        };
        tx.structure().cels.insert((id, frame), new);
        tx.release(data);
    }
    let layer = &mut tx.structure().layers[at];
    (layer.kind, layer.tileset) = (Kind::Paint, None);
    Ok(())
}

/// Уже известные картинки тайлов: одинаковые не заводятся дважды.
struct Known {
    cells: HashMap<Vec<u8>, Cell>,
    variants: u8,
}

impl Known {
    fn new(tx: &Transaction, at: usize, mirrored: bool) -> Self {
        let set = &tx.doc().tilesets()[at];
        let mut known = Known { cells: HashMap::new(), variants: if mirrored { variants(set.size()) } else { 1 } };
        for tile in &set.tiles {
            known.remember(tile.id, &tx.doc().data[&tile.data].pixels);
        }
        known
    }

    fn remember(&mut self, tile: u16, pixels: &Pixels) {
        for turns in 0..self.variants {
            self.cells.entry(turned(pixels, turns).bytes().to_vec()).or_insert(Cell::new(tile, turns));
        }
    }

    /// Клетка с такой картинкой и номер тайла, если его пришлось добавить. Пустой картинке отвечает пустая клетка.
    fn find_or_add(&mut self, tx: &mut Transaction, at: usize, pixels: Pixels) -> Result<(Cell, Option<u16>), Error> {
        let blank = tx.doc().mode().blank();
        if pixels.bytes().chunks(tx.doc().mode().bytes_per_pixel()).all(|pixel| *pixel == blank[..pixel.len()]) {
            return Ok((Cell::default(), None));
        }
        if let Some(&cell) = self.cells.get(pixels.bytes()) {
            return Ok((cell, None));
        }
        let id = insert(tx, at, None, pixels.clone())?;
        self.remember(id, &pixels);
        Ok((Cell::new(id, 0), Some(id)))
    }
}

/// Меняет клетки всех карт набора. Заблокированный слой не даёт этого сделать.
fn exchange(tx: &mut Transaction, at: usize, new: &HashMap<u16, Cell>) -> Result<(), Error> {
    let set = tx.doc().tilesets()[at].id;
    let maps: Vec<LayerId> = tx.doc().layers().iter().filter(|l| l.tileset == Some(set)).map(|l| l.id).collect();
    let mut data: Vec<(LayerId, DataId)> = tx.doc().cels().filter(|(l, ..)| maps.contains(l)).map(|(l, _, data, _)| (l, data)).collect();
    data.sort_unstable();
    data.dedup();
    for (layer, id) in data {
        let map = tx.doc().data[&id].clone();
        let whole = Rect::new(0, 0, map.pixels.width(), map.pixels.height());
        tx.spend(whole.area())?;
        let swapped = |x: i32, y: i32| {
            let old = Cell::read(map.pixels.pixel(x as u32, y as u32));
            new.get(&old.tile).map(|&other| old.through(other))
        };
        let Some(area) = bounds(whole, |x, y| swapped(x, y).is_some()) else { continue };
        let place = tx.doc().layers().iter().position(|l| l.id == layer).unwrap_or(0);
        unlocked(tx, place)?;
        let (w, h) = (map.rect().width / whole.width, map.rect().height / whole.height);
        let on_canvas = Rect::new(map.x + area.x * w as i32, map.y + area.y * h as i32, area.width * w, area.height * h);
        tx.place_cells(id, on_canvas, |x, y| swapped((x - map.x) / w as i32, (y - map.y) / h as i32));
    }
    Ok(())
}

fn insert(tx: &mut Transaction, at: usize, index: Option<usize>, pixels: Pixels) -> Result<u16, Error> {
    let total = tx.doc().tilesets().iter().map(|set| set.tiles.len()).sum();
    check_place(None, total, tx.limits.tiles, "тайлы")?;
    let count = tx.doc().tilesets()[at].tiles.len();
    let index = check_place(index, count, tx.limits.tiles, "тайлы")?;
    tx.reserve((tx.doc().pixel_bytes() + pixels.bytes().len()) as u64)?;
    let id = tx.doc().tilesets()[at].next;
    let next = id.checked_add(1).ok_or(Error::Limit { what: "номера тайлов", max: u64::from(u16::MAX) })?;
    let data = DataId(tx.next_id()?);
    tx.put(data, CelData { x: 0, y: 0, opacity: 255, pixels, tile: None });
    let set = &mut tx.structure().tilesets[at];
    set.next = next;
    set.tiles.insert(index, Tile { id, data });
    Ok(id)
}

fn empty(tx: &mut Transaction, at: usize) -> Result<Pixels, Error> {
    let set = &tx.doc().tilesets()[at];
    let (width, height, blank, size) = (set.width, set.height, tx.doc().mode().blank(), tx.doc().mode().bytes_per_pixel());
    tx.spend(u64::from(width) * u64::from(height))?;
    Ok(Pixels::filled(width, height, &blank[..size]))
}

fn lay_picture(pixels: &mut Pixels, picture: &Stamp) -> Result<(), Error> {
    if picture.rect.width > pixels.width() || picture.rect.height > pixels.height() {
        return Err(Error::BadTileSize);
    }
    for (x, y) in cells(picture.rect) {
        if let Some(pixel) = picture.at(x, y) {
            pixels.set(x as u32, y as u32, pixel);
        }
    }
    Ok(())
}

fn area_of(set: &Tileset) -> u64 {
    u64::from(set.width) * u64::from(set.height)
}

/// Есть ли такой тайл и можно ли его так повернуть. None: клетка пустая.
fn check_cell(set: &Tileset, cell: Cell) -> Result<Option<Tile>, Error> {
    if cell.tile == 0 {
        return Ok(None);
    }
    if cell.turn && set.width != set.height {
        return Err(Error::BadTurn);
    }
    set.tile(cell.tile).map(Some).ok_or(Error::UnknownTile(cell.tile))
}

fn tile_at(set: &Tileset, tile: u16) -> Result<usize, Error> {
    set.tiles.iter().position(|other| other.id == tile).ok_or(Error::UnknownTile(tile))
}

/// Место набора в списке по ссылке из команды.
pub fn set_at(tx: &Transaction, set: &Ref) -> Result<usize, Error> {
    let id = match set {
        Ref::Id(id) => Some(TilesetId(*id)),
        Ref::Alias(name) => tx.tileset_names.get(name).copied(),
    };
    tx.doc().tilesets().iter().position(|s| Some(s.id) == id).ok_or_else(|| Error::UnknownTileset(super::spell(set)))
}

/// Можно ли переложить содержимое с одного слоя на другой.
pub fn same_tiles(tx: &Transaction, from: LayerId, to: LayerId) -> Result<(), Error> {
    let set = |id: LayerId| tx.doc().layers().iter().find(|l| l.id == id).and_then(|l| l.tileset);
    if set(from) == set(to) { Ok(()) } else { Err(Error::OtherTiles) }
}
