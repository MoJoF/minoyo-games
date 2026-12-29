//! Наборы тайлов и карты в формате редактора Tiled (`.tsj` и `.tmj`): его читают Phaser, Godot, LDtk и многие другие.

use serde::Deserialize;
use serde_json::{json, Value};
use yopix_core::{Cell, Document, Error, FrameId, LayerId, Tileset, TilesetId};

use crate::export::check_scale;
use crate::picture::Picture;
use crate::sheet::extrude;
use crate::FileError;
use yopix_core::Rect;

/// Как разложить тайлы на картинке.
#[derive(Clone, Debug, Default, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct TileOptions {
    /// Тайлов в строке; 0 значит поровну по ширине и высоте.
    pub columns: u32,
    /// Промежуток между тайлами.
    pub spacing: u32,
    /// На сколько пикселей повторить край каждого тайла наружу: спасает от щелей на карте.
    pub extrude: u32,
}

fn tileset(doc: &Document, id: Option<u32>) -> Result<&Tileset, FileError> {
    let set = match id {
        Some(id) => doc.tileset(TilesetId(id))?,
        None => doc.tilesets().first().ok_or(Error::EmptyTileset)?,
    };
    if set.tiles.is_empty() { Err(Error::EmptyTileset.into()) } else { Ok(set) }
}

/// Набор по номеру (без него первый): картинка и описание.
pub fn build_tileset(doc: &Document, id: Option<u32>, scale: u32, options: &TileOptions, image: &str) -> Result<(Picture, Value), FileError> {
    check_scale(scale)?;
    let set = tileset(doc, id)?;
    let count = set.tiles.len() as u32;
    let columns = if options.columns == 0 { count.isqrt() + u32::from(count.isqrt().pow(2) < count) } else { options.columns.min(count) };
    let (width, height) = (set.width * scale, set.height * scale);
    let gap = options.extrude.saturating_mul(2).saturating_add(options.spacing);
    // Общая рамка вокруг: в ней помещается повтор края.
    let side = |cells: u32, size: u32| cells.saturating_mul(size.saturating_add(gap)).saturating_sub(options.spacing);
    let mut picture = Picture::empty(side(columns, width), side(count.div_ceil(columns), height))?;
    for (index, tile) in set.tiles.iter().enumerate() {
        let shot = Picture { width: set.width, height: set.height, bytes: doc.tile_picture(set, tile.id)? }.scaled(scale)?;
        let start = |cell: u32, size: u32| options.extrude + cell * (size + gap);
        let (x, y) = (start(index as u32 % columns, width), start(index as u32 / columns, height));
        picture.paste(&shot, Rect::new(0, 0, width, height), x, y);
        extrude(&mut picture, Rect::new(x as i32, y as i32, width, height), options.extrude);
    }
    let description = json!({
        "type": "tileset", "version": "1.10", "name": set.name, "image": image, "imagewidth": picture.width, "imageheight": picture.height,
        "tilewidth": width, "tileheight": height, "tilecount": count, "columns": columns, "margin": options.extrude, "spacing": gap,
    });
    Ok((picture, description))
}

/// Номера наборов, из которых сложены выбранные карты, без повторов.
fn maps(doc: &Document, layer: Option<u32>) -> Result<Vec<(LayerId, &Tileset)>, FileError> {
    let chosen: Vec<_> = doc.layers().iter().filter(|l| layer.is_none_or(|id| l.id.0 == id)).filter_map(|l| doc.tileset_of(l.id).map(|set| (l.id, set))).collect();
    let Some((_, first)) = chosen.first() else { return Err(Error::NotMap.into()) };
    // В формате Tiled у карты одна сетка на все слои.
    if chosen.iter().any(|(_, set)| set.size() != first.size()) { Err(Error::OtherTiles.into()) } else { Ok(chosen) }
}

/// Карта из одного слоя или из всех слоёв-карт кадра. Возвращает описание и картинки наборов.
pub fn build_map(doc: &Document, frame: FrameId, layer: Option<u32>, scale: u32, options: &TileOptions, image: impl Fn(&Tileset) -> String) -> Result<(Value, Vec<(String, Picture)>), FileError> {
    let chosen = maps(doc, layer)?;
    let (mut sets, mut pictures, mut next) = (Vec::new(), Vec::new(), 1);
    let mut first_numbers: Vec<(TilesetId, u32)> = Vec::new();
    for (_, set) in &chosen {
        if set.tiles.is_empty() || first_numbers.iter().any(|(id, _)| *id == set.id) {
            continue;
        }
        let name = image(set);
        let (picture, mut description) = build_tileset(doc, Some(set.id.0), scale, options, &name)?;
        description["firstgid"] = json!(next);
        for word in ["type", "version"] {
            description.as_object_mut().map(|fields| fields.remove(word));
        }
        first_numbers.push((set.id, next));
        next += set.tiles.len() as u32;
        sets.push(description);
        pictures.push((name, picture));
    }
    let drawn = chosen.iter().map(|&(layer, set)| Ok((layer, set, doc.map(layer, frame)?))).collect::<Result<Vec<_>, Error>>()?;
    let width = drawn.iter().flat_map(|(.., map)| map.rows.first()).map(Vec::len).max().unwrap_or(0);
    let height = drawn.iter().map(|(.., map)| map.rows.len()).max().unwrap_or(0);
    let layers: Vec<Value> = drawn.iter().enumerate().map(|(index, (id, set, map))| {
        let first = first_numbers.iter().find(|(other, _)| *other == set.id).map_or(0, |(_, first)| *first);
        let number = |column: usize, row: usize| map.rows.get(row).and_then(|line| line.get(column)).map_or(0, |cell| gid(set, *cell, first));
        let data: Vec<u32> = (0..height).flat_map(|row| (0..width).map(move |column| (column, row))).map(|(column, row)| number(column, row)).collect();
        let layer = doc.layers().iter().find(|l| l.id == *id);
        let strength = layer.map_or(255, |l| u32::from(l.opacity)) * doc.cel(*id, frame).map_or(255, |(_, cel)| u32::from(cel.opacity));
        json!({
            "type": "tilelayer", "id": index + 1, "name": layer.map_or("", |l| &l.name), "x": 0, "y": 0, "width": width, "height": height, "data": data,
            "visible": layer.is_some_and(|l| l.visible && doc.structure().ancestors(l).all(|group| group.visible)),
            "opacity": f64::from(strength) / 65_025.0, "offsetx": map.x * scale as i32, "offsety": map.y * scale as i32,
        })
    }).collect();
    let (_, set) = chosen[0];
    let description = json!({
        "type": "map", "version": "1.10", "orientation": "orthogonal", "renderorder": "right-down", "infinite": false, "compressionlevel": -1,
        "width": width, "height": height, "tilewidth": set.width * scale, "tileheight": set.height * scale,
        "nextlayerid": layers.len() + 1, "nextobjectid": 1, "layers": layers, "tilesets": sets,
    });
    Ok((description, pictures))
}

/// Номер клетки, как его пишет Tiled: место тайла в наборе и поворот в трёх старших битах.
fn gid(set: &Tileset, cell: Cell, first: u32) -> u32 {
    let Some(place) = set.tiles.iter().position(|tile| tile.id == cell.tile) else { return 0 };
    let turns = [(cell.flip_x, 31), (cell.flip_y, 30), (cell.turn, 29)];
    turns.iter().fold(first + place as u32, |number, &(on, bit)| number | (u32::from(on) << bit))
}
