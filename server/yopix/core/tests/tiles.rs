//! Наборы тайлов, карты и именованные области.

use serde_json::{from_value, json, Value};
use yopix_core::{compose, info, repeats, seams, ColorMode, Document, Editor, FrameId, LayerId, Limits, Outcome, Rect};

fn editor(mode: ColorMode) -> Editor {
    let palette = vec![[0; 4], [255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255]];
    Editor::new(Document::new("Карта", 6, 4, mode, palette, &Limits::default()).unwrap(), Limits::default())
}

fn apply(e: &mut Editor, commands: Value) -> Result<Outcome, String> {
    let commands: Vec<_> = from_value(commands).unwrap();
    let result = e.apply(e.document().revision(), &commands).map_err(|failure| failure.error.code().to_string());
    e.document().check().unwrap();
    result
}

/// Кадр строками: r, g, b и точка на пустом месте.
fn picture(e: &Editor, frame: u32) -> Vec<String> {
    let canvas = e.document().canvas();
    let bytes = compose(e.document(), FrameId(frame), canvas).unwrap();
    let sign = |p: &[u8]| match p { [_, _, _, 0] => '.', [255, ..] => 'r', [_, 255, ..] => 'g', _ => 'b' };
    bytes.chunks(4).map(sign).collect::<Vec<_>>().chunks(canvas.width as usize).map(|row| row.iter().collect()).collect()
}

fn map(e: &Editor, layer: u32) -> Value {
    serde_json::to_value(e.document().map(LayerId(layer), FrameId(1)).unwrap().rows).unwrap()
}

/// Набор 2 с тайлами «rg/.b» и «gg/gg» и пустая карта 5.
fn town(mode: ColorMode) -> Editor {
    let mut e = editor(mode);
    apply(&mut e, json!([
        {"type": "create_tileset", "name": "Город", "width": 2, "height": 2, "as": "$t"},
        {"type": "add_tile", "tileset": "$t", "rows": ["rg", ".b"], "legend": {"r": 1, "g": 2, "b": 3}},
        {"type": "add_tile", "tileset": "$t", "rows": ["gg", "gg"], "legend": {"g": 2}},
        {"type": "create_layer", "name": "Земля", "kind": "tilemap", "tileset": "$t"},
    ])).unwrap();
    assert_eq!(serde_json::to_value(&info(e.document()).tilesets).unwrap(), json!([{"id": 2, "name": "Город", "width": 2, "height": 2, "tiles": [1, 2]}]));
    e
}

#[test]
fn tiles_stand_and_turn() {
    for mode in [ColorMode::Rgba, ColorMode::Indexed { transparent: 0 }] {
        let mut e = town(mode);
        apply(&mut e, json!([{"type": "place_tiles", "layer": 5, "frame": 1, "x": 0, "y": 0, "rows": [[1, {"tile": 1, "flip_x": true}, {"tile": 1, "flip_y": true}], [{"tile": 1, "turn": true}, 0, 2]]}])).unwrap();
        assert_eq!(picture(&e, 1), ["rggr.b", ".bb.rg", "r...gg", "gb..gg"]);
        assert_eq!(map(&e, 5), json!([[1, {"tile": 1, "flip_x": true}, {"tile": 1, "flip_y": true}], [{"tile": 1, "turn": true}, 0, 2]]));
        // Узор на всю карту, null не трогает.
        apply(&mut e, json!([{"type": "place_tiles", "layer": 5, "frame": 1, "x": 1, "y": 0, "rows": [[2, null]], "width": 5, "height": 9}])).unwrap();
        assert_eq!(map(&e, 5), json!([[1, 2, {"tile": 1, "flip_y": true}], [{"tile": 1, "turn": true}, 2, 2]]));
        // Заливка меняет соседей с тем же тайлом.
        apply(&mut e, json!([{"type": "place_tiles", "layer": 5, "frame": 1, "x": 1, "y": 0, "rows": [[0]], "flood": true}])).unwrap();
        assert_eq!(map(&e, 5), json!([[1, 0, {"tile": 1, "flip_y": true}], [{"tile": 1, "turn": true}, 0, 0]]));
        // Выделение не пускает.
        apply(&mut e, json!([{"type": "select", "area": {"shape": "rectangle", "x": 0, "y": 0, "width": 2, "height": 2}}, {"type": "place_tiles", "layer": 5, "frame": 1, "x": 0, "y": 0, "rows": [[2]], "width": 3, "height": 2}])).unwrap();
        assert_eq!(map(&e, 5)[0], json!([2, 0, {"tile": 1, "flip_y": true}]));
    }
}

#[test]
fn drawing_on_a_map_changes_tiles() {
    let mut e = town(ColorMode::Rgba);
    apply(&mut e, json!([{"type": "place_tiles", "layer": 5, "frame": 1, "x": 0, "y": 0, "rows": [[1, {"tile": 1, "flip_x": true}]]}])).unwrap();
    let done = apply(&mut e, json!([{"type": "draw_path", "layer": 5, "frame": 1, "points": [[3, 0]], "color": 3}])).unwrap();
    assert_eq!(picture(&e, 1)[..2], ["bggb..", ".bb..."], "правка видна в обоих местах");
    assert_eq!((done.structure, done.areas[0].rect), (false, Rect::new(0, 0, 4, 2)));
    // На пустом месте заводится новый тайл, одинаковые только раз.
    apply(&mut e, json!([{"type": "draw_rectangle", "layer": 5, "frame": 1, "x": 0, "y": 2, "width": 6, "height": 2, "filled": true, "color": 1}])).unwrap();
    assert_eq!(map(&e, 5)[1], json!([3, 3, 3]));
    assert_eq!(e.document().tilesets()[0].tiles.len(), 3);
    // Уже известный тайл берётся из набора.
    apply(&mut e, json!([{"type": "draw_rectangle", "layer": 5, "frame": 1, "x": 4, "y": 0, "width": 2, "height": 2, "filled": true, "color": 2}])).unwrap();
    assert_eq!(map(&e, 5)[0][2], json!(2));
    for _ in 0..5 { e.undo(e.document().revision()).unwrap(); }
    assert_eq!(e.document().tilesets().len(), 0);
}

#[test]
fn layers_become_maps_and_back() {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([
        {"type": "create_layer", "name": "Рисунок"},
        {"type": "draw_rows", "layer": 2, "frame": 1, "x": 0, "y": 0, "rows": ["rggrrg", ".bb..b", "..gg.b", "....rg"], "legend": {"r": 1, "g": 2, "b": 3}},
        {"type": "duplicate_frame", "frame": 1, "link": true},
        {"type": "create_tileset", "name": "Набор", "width": 2, "height": 2},
    ])).unwrap();
    let (before, set) = (picture(&e, 1), e.document().tilesets()[0].id.0);
    apply(&mut e, json!([{"type": "layer_to_tiles", "layer": 2, "tileset": set, "mirrored": true}])).unwrap();
    assert_eq!(picture(&e, 1), before);
    assert_eq!(map(&e, 2), json!([[1, {"tile": 1, "flip_x": true}, 1], [0, 2, {"tile": 1, "flip_y": true}]]));
    assert_eq!(e.document().cels().count(), 2);
    apply(&mut e, json!([{"type": "layer_to_pixels", "layer": 2}])).unwrap();
    assert_eq!(picture(&e, 1), before);
    assert_eq!(e.document().contents().len(), 1 + 2, "кадры остались связаны, тайлы на месте");
    apply(&mut e, json!([{"type": "delete_tileset", "tileset": set}])).unwrap();
    assert_eq!(e.document().contents().len(), 1);
}

#[test]
fn repeats_are_joined() {
    let mut e = town(ColorMode::Rgba);
    apply(&mut e, json!([
        {"type": "add_tile", "tileset": 2, "like": {"tile": 1, "flip_x": true, "turn": true}},
        {"type": "add_tile", "tileset": 2, "index": 0, "like": 1},
        {"type": "place_tiles", "layer": 5, "frame": 1, "x": 0, "y": 0, "rows": [[1, 3, {"tile": 3, "flip_y": true}], [4, {"tile": 3, "turn": true}, {"tile": 4, "flip_x": true}]]},
    ])).unwrap();
    let before = picture(&e, 1);
    let set = &e.document().tilesets()[0];
    assert_eq!(repeats(e.document(), set, false).iter().map(|r| r.0).collect::<Vec<_>>(), [1]);
    assert_eq!(repeats(e.document(), set, true).iter().map(|r| r.0).collect::<Vec<_>>(), [1, 3]);
    apply(&mut e, json!([{"type": "merge_tiles", "tileset": 2, "mirrored": true}])).unwrap();
    assert_eq!(picture(&e, 1), before);
    assert_eq!(e.document().tilesets()[0].tiles.iter().map(|t| t.id).collect::<Vec<_>>(), [4, 2]);
    // Удаление с заменой и без.
    apply(&mut e, json!([{"type": "delete_tile", "tileset": 2, "tile": 4, "replace": 2}])).unwrap();
    assert_eq!(picture(&e, 1), ["gggggg"; 4]);
    apply(&mut e, json!([{"type": "delete_tile", "tileset": 2, "tile": 2}])).unwrap();
    assert_eq!(picture(&e, 1), ["......"; 4]);
}

#[test]
fn pictures_are_cut() {
    use base64::prelude::{Engine, BASE64_STANDARD};
    let mut e = editor(ColorMode::Rgba);
    // Рамка 1, промежуток 1: тайлы «1», пустой, «1», «2».
    let rows = ["-------", "-11-..-", "-11-..-", "-------", "-11-22-", "-11-22-", "-------"];
    let bytes: Vec<u8> = rows.concat().bytes().flat_map(|b| match b { b'1' => [1, 0, 0, 255], b'2' => [2, 0, 0, 255], b'.' => [0; 4], _ => [9, 9, 9, 255] }).collect();
    let cut = |unique: bool| json!([{"type": "create_tileset", "name": "Т", "width": 2, "height": 2, "as": "$t"},
        {"type": "cut_tiles", "tileset": "$t", "width": 7, "height": 7, "format": "rgba", "data": BASE64_STANDARD.encode(&bytes), "margin": 1, "gap": 1, "unique": unique}]);
    apply(&mut e, cut(true)).unwrap();
    apply(&mut e, cut(false)).unwrap();
    let count: Vec<usize> = e.document().tilesets().iter().map(|set| set.tiles.len()).collect();
    assert_eq!(count, [2, 4]);
    let set = &e.document().tilesets()[0];
    assert_eq!(e.document().tile_picture(set, 2).unwrap()[..4], [2, 0, 0, 255]);
}

#[test]
fn seams_are_seen() {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([
        {"type": "create_tileset", "name": "Т", "width": 4, "height": 4},
        {"type": "add_tile", "tileset": 2, "rows": ["aabb", "aabb", "aabb", "aabb"], "legend": {"a": "#404040", "b": "#a0a0a0"}},
        {"type": "add_tile", "tileset": 2, "rows": ["abab", "baba", "abab", "baba"], "legend": {"a": "#404040", "b": "#a0a0a0"}},
    ])).unwrap();
    let found = seams(e.document(), &e.document().tilesets()[0]).unwrap();
    assert_eq!((found[0].across, found[0].down, found[0].visible), ([96, 32], [0, 0], true));
    assert!(!found[1].visible);
}

#[test]
fn maps_move_and_copy() {
    let mut e = town(ColorMode::Rgba);
    apply(&mut e, json!([
        {"type": "place_tiles", "layer": 5, "frame": 1, "x": 0, "y": 0, "rows": [[2]]},
        {"type": "transform", "layer": 5, "frame": 1, "place": {"dx": 1, "dy": 1}},
        {"type": "place_tiles", "layer": 5, "frame": 1, "x": 1, "y": 0, "rows": [[1]]},
    ])).unwrap();
    assert_eq!(picture(&e, 1), ["......", ".ggrg.", ".gg.b.", "......"], "сетка сдвинулась вместе с картой");
    let seen = e.document().map(LayerId(5), FrameId(1)).unwrap();
    assert_eq!((seen.x, seen.y, seen.column, seen.row), (-1, -1, -1, -1));
    assert_eq!(seen.rows[1][1].tile, 2);
    apply(&mut e, json!([{"type": "duplicate_layer", "layer": 5}, {"type": "create_layer", "name": "Обычный", "as": "$a"}])).unwrap();
    let plain = e.document().layers()[2].id.0;
    for (commands, code) in [
        (json!([{"type": "copy_cel", "layer": 5, "frame": 1, "to_layer": plain}]), "other_tiles"),
        (json!([{"type": "transform", "layer": 5, "frame": 1, "place": {"flip_x": true}}]), "not_for_map"),
        (json!([{"type": "merge_layer_down", "layer": plain}]), "not_for_map"),
        (json!([{"type": "scale_sprite", "width": 12, "height": 8}]), "not_for_map"),
        (json!([{"type": "set_layer", "layer": 5, "reference": true}]), "not_for_map"),
        (json!([{"type": "place_tiles", "layer": plain, "frame": 1, "x": 0, "y": 0, "rows": [[1]]}]), "not_map"),
        (json!([{"type": "place_tiles", "layer": 5, "frame": 1, "x": 0, "y": 0, "rows": [[77]]}]), "unknown_tile"),
        (json!([{"type": "delete_tileset", "tileset": 2}]), "tileset_in_use"),
        (json!([{"type": "create_layer", "name": "Б", "kind": "tilemap"}]), "not_map"),
        (json!([{"type": "create_tileset", "name": "Б", "width": 2, "height": 3, "as": "$b"}, {"type": "add_tile", "tileset": "$b"}, {"type": "add_tile", "tileset": "$b", "like": {"tile": 1, "turn": true}}]), "bad_turn"),
        (json!([{"type": "set_layer", "layer": 5, "locked": true}, {"type": "delete_tile", "tileset": 2, "tile": 1}]), "layer_locked"),
    ] {
        assert_eq!(apply(&mut e, commands).unwrap_err(), code);
    }
    let before = picture(&e, 1);
    apply(&mut e, json!([{"type": "flatten"}])).unwrap();
    assert_eq!(picture(&e, 1), before);
}

#[test]
fn slices_follow_the_canvas() {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([{"type": "create_slice", "name": "Кнопка", "x": 1, "y": 1, "width": 4, "height": 3, "center": [1, 1, 2, 1], "pivot": [2, 3]}])).unwrap();
    let slice = |e: &Editor| serde_json::to_value(&e.document().slices()[0]).unwrap();
    apply(&mut e, json!([{"type": "resize_canvas", "width": 8, "height": 8, "x": 2, "y": 1}, {"type": "scale_sprite", "width": 16, "height": 16}])).unwrap();
    assert_eq!(slice(&e), json!({"id": 2, "name": "Кнопка", "x": 6, "y": 4, "width": 8, "height": 6, "center": [2, 2, 4, 2], "pivot": [4, 6]}));
    apply(&mut e, json!([{"type": "set_slice", "slice": 2, "name": "Окно", "center": null}])).unwrap();
    assert_eq!((slice(&e)["center"].clone(), slice(&e)["pivot"].clone(), slice(&e)["name"].clone()), (json!(null), json!([4, 6]), json!("Окно")));
    assert_eq!(apply(&mut e, json!([{"type": "set_slice", "slice": 2, "center": [0, 0, 9, 1]}])).unwrap_err(), "bad_center");
    assert_eq!(apply(&mut e, json!([{"type": "delete_slice", "slice": 9}])).unwrap_err(), "unknown_slice");
    apply(&mut e, json!([{"type": "delete_slice", "slice": 2}])).unwrap();
    assert!(e.document().slices().is_empty());
}
