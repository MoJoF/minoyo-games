//! Группы, режимы наложения, образцы, палитра и цветовые режимы.

use serde_json::{from_value, json, Value};
use yopix_core::{compose, compose_final, compose_layer, info, ColorMode, Document, Editor, Failure, FrameId, LayerId, Limits, Outcome, Rect};

const F: FrameId = FrameId(1);
const INDEXED: ColorMode = ColorMode::Indexed { transparent: 0 };

fn editor(mode: ColorMode) -> Editor {
    let palette = vec![[0; 4], [255, 0, 0, 255], [0, 0, 255, 255], [0, 255, 0, 255]];
    Editor::new(Document::new("Проба", 4, 1, mode, palette, &Limits::default()).unwrap(), Limits::default())
}

fn apply(e: &mut Editor, commands: Value) -> Result<Outcome, Failure> {
    let done = e.apply(e.document().revision(), &from_value::<Vec<_>>(commands).unwrap());
    e.document().check().unwrap();
    done
}

fn code(result: Result<Outcome, Failure>) -> &'static str {
    result.unwrap_err().error.code()
}

/// Слои сверху вниз, как их видно в панели: отступ показывает группу.
fn tree(e: &Editor) -> Vec<String> {
    let doc = e.document();
    let depth = |layer| doc.structure().ancestors(layer).count();
    doc.layers().iter().rev().map(|l| format!("{}{}", "-".repeat(depth(l)), l.name)).collect()
}

/// Слои a, b, c, d снизу вверх, номера 2…5.
fn four(mode: ColorMode) -> Editor {
    let mut e = editor(mode);
    apply(&mut e, json!(["a", "b", "c", "d"].map(|name| json!({"type": "create_layer", "name": name})))).unwrap();
    e
}

fn dot(layer: u32, x: i32, color: &str) -> Value {
    json!({"type": "draw_path", "layer": layer, "frame": 1, "points": [[x, 0]], "color": color})
}

fn pixel(e: &Editor, x: i32) -> [u8; 4] {
    compose(e.document(), F, Rect::new(x, 0, 1, 1)).unwrap().try_into().unwrap()
}

#[test]
fn groups_move_as_one() {
    let mut e = four(ColorMode::Rgba);
    let made = apply(&mut e, json!([{"type": "group_layers", "layers": [2, 4], "name": "G", "as": "$g"}, {"type": "create_layer", "name": "e", "parent": "$g"}])).unwrap();
    let g = made.created[0].id;
    assert_eq!(tree(&e), ["d", "G", "-e", "-c", "-a", "b"]);
    apply(&mut e, json!([{"type": "move_layer", "layer": g, "index": 0}])).unwrap();
    assert_eq!(tree(&e), ["d", "b", "G", "-e", "-c", "-a"]);
    apply(&mut e, json!([{"type": "move_layer", "layer": 5, "index": 1, "parent": g}])).unwrap();
    assert_eq!(tree(&e), ["b", "G", "-e", "-c", "-d", "-a"]);
    apply(&mut e, json!([{"type": "move_layer", "layer": 2, "index": 1, "parent": 0}])).unwrap();
    assert_eq!(tree(&e), ["b", "a", "G", "-e", "-c", "-d"]);
    // Группа в группе, копия и удаление целиком.
    apply(&mut e, json!([{"type": "group_layers", "layers": [g, 4, 3], "name": "H", "as": "$h"}, {"type": "duplicate_layer", "layer": "$h", "name": "H2"}])).unwrap();
    assert_eq!(tree(&e), ["H2", "-b", "-G", "--e", "--c", "--d", "H", "-b", "-G", "--e", "--c", "--d", "a"]);
    let copy = e.document().layers().last().unwrap().id.0;
    apply(&mut e, json!([{"type": "delete_layer", "layer": copy}, {"type": "ungroup", "layer": g}])).unwrap();
    assert_eq!(tree(&e), ["H", "-b", "-e", "-c", "-d", "a"]);
    for _ in 0..6 {
        e.undo(e.document().revision()).unwrap();
    }
    assert_eq!(tree(&e), ["d", "c", "b", "a"]);
}

#[test]
fn groups_refuse_nonsense() {
    let mut e = four(ColorMode::Rgba);
    let g = apply(&mut e, json!([{"type": "group_layers", "layers": [2, 3], "name": "G"}])).unwrap().created[0].id;
    let inner = apply(&mut e, json!([{"type": "create_layer", "name": "I", "kind": "group", "parent": g}])).unwrap().created[0].id;
    assert_eq!(code(apply(&mut e, json!([{"type": "move_layer", "layer": g, "index": 0, "parent": inner}]))), "bad_group", "группа в самой себе");
    assert_eq!(code(apply(&mut e, json!([{"type": "move_layer", "layer": 5, "index": 0, "parent": 4}]))), "bad_group");
    assert_eq!(code(apply(&mut e, json!([{"type": "move_layer", "layer": 5, "index": 9, "parent": g}]))), "bad_index");
    assert_eq!(code(apply(&mut e, json!([dot(g, 0, "#ffffff")]))), "layer_is_group");
    assert_eq!(code(apply(&mut e, json!([{"type": "group_layers", "layers": [], "name": "Пусто"}]))), "bad_group");
    assert_eq!(code(apply(&mut e, json!([{"type": "merge_layer_down", "layer": 4}]))), "nothing_below", "под слоем стоит группа");
    assert_eq!(code(apply(&mut e, json!([{"type": "set_layer", "layer": g, "reference": true}]))), "layer_is_group");
    apply(&mut e, json!([{"type": "set_layer", "layer": g, "locked": true}])).unwrap();
    assert_eq!(code(apply(&mut e, json!([dot(2, 0, "#ffffff")]))), "layer_locked", "замок группы действует на слои в ней");
}

#[test]
fn groups_blend_together() {
    let mut e = four(ColorMode::Rgba);
    let g = apply(&mut e, json!([dot(2, 0, "#808080"), dot(3, 0, "#ff0000"), dot(4, 0, "#0000ff"), {"type": "group_layers", "layers": [3, 4], "name": "G"}])).unwrap().created[0].id;
    apply(&mut e, json!([{"type": "set_layer", "layer": 4, "blend": "multiply"}])).unwrap();
    assert_eq!(pixel(&e, 0), [0, 0, 0, 255], "красный на синий");
    apply(&mut e, json!([{"type": "set_layer", "layer": 3, "visible": false}])).unwrap();
    assert_eq!(pixel(&e, 0), [0, 0, 128, 255], "простая группа не отделяет слой от того, что под ней");
    apply(&mut e, json!([{"type": "set_layer", "layer": g, "opacity": 128}])).unwrap();
    assert_eq!(pixel(&e, 0), [64, 64, 192, 255], "полупрозрачная сначала складывается сама");
    let alone = compose_layer(e.document(), LayerId(g), F, Rect::new(0, 0, 1, 1)).unwrap();
    assert_eq!(alone, [0, 0, 255, 128]);
    apply(&mut e, json!([{"type": "set_layer", "layer": g, "visible": false}])).unwrap();
    assert_eq!(pixel(&e, 0), [128, 128, 128, 255]);
}

#[test]
fn flattening_keeps_the_picture() {
    for mode in [ColorMode::Rgba, INDEXED] {
        let mut e = four(mode);
        let g = apply(&mut e, json!([dot(2, 0, "#ff0000"), dot(3, 1, "#0000ff"), dot(4, 1, "#00ff00"), dot(4, 2, "#00ff00"), dot(5, 3, "#ff0000"),
            {"type": "group_layers", "layers": [3, 4], "name": "G"}, {"type": "duplicate_frame", "frame": 1, "link": true}])).unwrap().created[0].id;
        let shown = |e: &Editor| compose(e.document(), F, e.document().canvas()).unwrap();
        let before = shown(&e);
        apply(&mut e, json!([{"type": "flatten", "layer": g}])).unwrap();
        assert_eq!((tree(&e), shown(&e)), (vec!["d".to_string(), "G".into(), "a".into()], before.clone()));
        let data: Vec<_> = e.document().frames().iter().map(|f| e.document().cel(LayerId(g), f.id).unwrap().0).collect();
        assert_eq!(data[0], data[1], "связанные кадры остались связанными");
        apply(&mut e, json!([{"type": "set_layer", "layer": 5, "reference": true}, {"type": "flatten"}])).unwrap();
        assert_eq!(tree(&e), ["d", "a"]);
        assert_eq!(shown(&e), before, "образец виден в редакторе");
        assert_eq!(&compose_final(e.document(), F, e.document().canvas()).unwrap()[12..], [0; 4], "но не в готовой картинке");
        assert_eq!(code(apply(&mut e, json!([{"type": "flatten", "layer": 5}]))), "bad_group");
        for _ in 0..3 {
            e.undo(e.document().revision()).unwrap();
            e.document().check().unwrap();
        }
    }
}

#[test]
fn merging_uses_the_blend() {
    let mut e = four(ColorMode::Rgba);
    apply(&mut e, json!([dot(2, 0, "#c86432"), dot(3, 0, "#808080"), {"type": "set_layer", "layer": 3, "blend": "multiply"}])).unwrap();
    let before = pixel(&e, 0);
    assert_eq!(before, [100, 50, 25, 255]);
    apply(&mut e, json!([{"type": "merge_layer_down", "layer": 3}])).unwrap();
    assert_eq!(pixel(&e, 0), before);
}

#[test]
fn modes_change_and_return() {
    let mut e = four(ColorMode::Rgba);
    apply(&mut e, json!([dot(2, 0, "#ff0000"), dot(2, 1, "#f00a0a"), dot(2, 2, "#0000ff")])).unwrap();
    apply(&mut e, json!([{"type": "convert_mode", "mode": "indexed"}])).unwrap();
    assert_eq!(e.document().mode(), INDEXED);
    assert_eq!([0, 1, 2, 3].map(|x| pixel(&e, x)), [[255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255], [0; 4]]);
    apply(&mut e, json!([{"type": "convert_mode", "mode": "grayscale"}])).unwrap();
    assert_eq!(pixel(&e, 0), [77, 77, 77, 255]);
    apply(&mut e, json!([dot(2, 3, "#00ff00"), {"type": "draw_path", "layer": 2, "frame": 1, "points": [[1, 0]], "color": 2}])).unwrap();
    assert_eq!((pixel(&e, 3), pixel(&e, 1)), ([149, 149, 149, 255], [29, 29, 29, 255]), "и новые цвета становятся серыми");
    apply(&mut e, json!([{"type": "convert_mode", "mode": "rgba"}])).unwrap();
    assert_eq!(info(e.document()).mode, ColorMode::Rgba);
    for _ in 0..4 {
        e.undo(e.document().revision()).unwrap();
        e.document().check().unwrap();
    }
    assert_eq!(pixel(&e, 1), [240, 10, 10, 255], "отмена вернула прежние цвета");
}

#[test]
fn palettes_are_collected_applied_and_remapped() {
    let mut e = four(ColorMode::Rgba);
    apply(&mut e, json!([dot(2, 0, "#101010"), dot(2, 1, "#202020"), dot(3, 2, "#e0e0e0"), {"type": "collect_palette", "max": 2}, {"type": "apply_palette", "layer": 2}])).unwrap();
    let palette = info(e.document()).palette;
    assert_eq!(palette.len(), 2);
    assert!([pixel(&e, 0), pixel(&e, 1)].iter().all(|p| palette.contains(&yopix_core::hex(*p))));

    let mut e = four(INDEXED);
    apply(&mut e, json!([dot(2, 0, "#ff0000"), dot(2, 1, "#00ff00")])).unwrap();
    let short = json!(["#00000000", "#00ff00", "#ff1010"]);
    assert_eq!(code(apply(&mut e, json!([{"type": "set_palette", "colors": short}]))), "palette_color_in_use");
    apply(&mut e, json!([{"type": "set_palette", "colors": short, "remap": true}])).unwrap();
    assert_eq!((pixel(&e, 0), pixel(&e, 1)), ([255, 16, 16, 255], [0, 255, 0, 255]), "свой цвет или ближайший");
    apply(&mut e, json!([{"type": "collect_palette", "max": 8}])).unwrap();
    assert_eq!(info(e.document()).palette, ["#00000000", "#ff1010", "#00ff00"].map(String::from), "лишнее ушло");
    assert_eq!(pixel(&e, 0), [255, 16, 16, 255]);
    let mut empty = editor(ColorMode::Rgba);
    apply(&mut empty, json!([{"type": "create_layer", "name": "a"}, {"type": "set_palette", "colors": []}, {"type": "convert_mode", "mode": "indexed"}])).unwrap();
    assert_eq!(info(empty.document()).palette.len(), 1, "у пустого рисунка только прозрачный цвет");
}
