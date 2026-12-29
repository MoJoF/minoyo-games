//! Кадры, связанные Cel, копии, слияние слоёв и теги.

use serde_json::{from_value, json, Value};
use yopix_core::{compose, ColorMode, Document, Editor, Failure, FrameId, LayerId, Limits, Outcome, TagId};

/// Слой 2, кадр 1, холст 3×1. Палитра: прозрачный, красный, синий.
fn editor(mode: ColorMode) -> Editor {
    let palette = vec![[0; 4], [255, 0, 0, 255], [0, 0, 255, 255]];
    let mut e = Editor::new(Document::new("Проба", 3, 1, mode, palette, &Limits::default()).unwrap(), Limits::default());
    apply(&mut e, json!([{"type": "create_layer", "name": "Слой"}])).unwrap();
    e
}

fn apply(e: &mut Editor, commands: Value) -> Result<Outcome, Failure> {
    let result = e.apply(e.document().revision(), &from_value::<Vec<_>>(commands).unwrap());
    e.document().check().unwrap();
    result
}

fn code(e: &mut Editor, commands: Value) -> &'static str {
    apply(e, commands).unwrap_err().error.code()
}

fn dot(layer: u32, frame: Value, x: i32, color: Value) -> Value {
    json!({"type": "draw_path", "layer": layer, "frame": frame, "points": [[x, 0]], "color": color})
}

/// Все кадры буквами.
fn film(e: &Editor) -> String {
    let doc = e.document();
    let row = |frame: FrameId| -> String {
        let bytes = compose(doc, frame, doc.canvas()).unwrap();
        bytes.chunks(4).map(|p| match p { [0, 0, 0, 0] => '.', [255, 0, 0, 255] => 'r', [0, 0, 255, 255] => 'b', _ => '?' }).collect()
    };
    doc.frames().iter().map(|f| row(f.id)).collect::<Vec<_>>().join(" ")
}

/// Четыре кадра: в каждом следующем точка правее, последний пуст. Номера кадров: 1, 3, 4, 5.
fn walk() -> Editor {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([{"type": "create_frame"}, {"type": "create_frame"}, {"type": "create_frame"}])).unwrap();
    apply(&mut e, json!([dot(2, json!(1), 0, json!(1)), dot(2, json!(3), 1, json!(1)), dot(2, json!(4), 2, json!(1))])).unwrap();
    assert_eq!(film(&e), "r.. .r. ..r ...");
    e
}

#[test]
fn copies_of_frames() {
    let mut e = walk();
    apply(&mut e, json!([{"type": "duplicate_frame", "frame": 3, "as": "$copy"}, dot(2, json!("$copy"), 0, json!(2)),
        {"type": "duplicate_frame", "frame": 1, "link": true, "as": "$linked"}, dot(2, json!("$linked"), 2, json!(2))])).unwrap();
    assert_eq!(film(&e), "r.b r.b .r. br. ..r ...", "связанный кадр меняется вместе с образцом, копия нет");
}

#[test]
fn copies_of_layers_keep_links() {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([dot(2, json!(1), 0, json!(1)), {"type": "duplicate_frame", "frame": 1, "link": true}])).unwrap();
    let copy = apply(&mut e, json!([{"type": "set_layer", "layer": 2, "locked": true}, {"type": "duplicate_layer", "layer": 2}])).unwrap().created[0].id;
    assert_eq!(e.document().layers()[1].name, "Слой 2");
    assert!(!e.document().layers()[1].locked);
    apply(&mut e, json!([dot(copy, json!(1), 2, json!(2))])).unwrap();
    assert_eq!(film(&e), "r.b r.b");
    let data = |layer, frame| e.document().cel(LayerId(layer), FrameId(frame)).unwrap().0;
    assert_ne!(data(2, 1), data(copy, 1));
}

#[test]
fn cels_move_and_copy() {
    let mut e = walk();
    apply(&mut e, json!([{"type": "copy_cel", "layer": 2, "frame": 1, "to_frame": 5}])).unwrap();
    assert_eq!(film(&e), "r.. .r. ..r r..");
    apply(&mut e, json!([{"type": "copy_cel", "layer": 2, "frame": 3, "to_frame": 1, "move": true}])).unwrap();
    assert_eq!(film(&e), ".r. ... ..r r..");
    assert_eq!(code(&mut e, json!([{"type": "copy_cel", "layer": 2, "frame": 3, "to_frame": 1}])), "no_cel");
    apply(&mut e, json!([{"type": "copy_cel", "layer": 2, "frame": 1, "move": true}])).unwrap();
    assert_eq!(film(&e), ".r. ... ..r r..", "на то же место: ничего");
}

#[test]
fn merging_looks_the_same() {
    for mode in [ColorMode::Rgba, ColorMode::Indexed { transparent: 0 }] {
        let mut e = editor(mode);
        apply(&mut e, json!([dot(2, json!(1), 0, json!(1)), dot(2, json!(1), 1, json!(1)), {"type": "duplicate_frame", "frame": 1, "link": true},
            {"type": "create_layer", "name": "Верх", "as": "$t"}, {"type": "draw_path", "layer": "$t", "frame": 1, "points": [[1, 0], [2, 0]], "color": 2}])).unwrap();
        assert_eq!(film(&e), "rbb rr.");
        let top = e.document().layers()[1].id.0;
        if mode == ColorMode::Rgba {
            apply(&mut e, json!([{"type": "set_layer", "layer": top, "opacity": 128}, {"type": "set_cel", "layer": 2, "frame": 1, "opacity": 200}])).unwrap();
        }
        let before: Vec<_> = e.document().frames().iter().map(|f| compose(e.document(), f.id, e.document().canvas()).unwrap()).collect();
        assert_eq!(code(&mut e, json!([{"type": "merge_layer_down", "layer": 2}])), "nothing_below");
        apply(&mut e, json!([{"type": "merge_layer_down", "layer": top}])).unwrap();
        assert_eq!(e.document().layers().len(), 1);
        let after: Vec<_> = e.document().frames().iter().map(|f| compose(e.document(), f.id, e.document().canvas()).unwrap()).collect();
        assert_eq!(after, before);
        e.undo(e.document().revision()).unwrap();
        assert_eq!(e.document().layers().len(), 2);
    }
}

#[test]
fn tags_follow_frames() {
    let mut e = walk();
    let tag = apply(&mut e, json!([{"type": "create_tag", "name": "Шаг", "from": 1, "to": 4, "direction": "ping_pong", "repeat": 2}])).unwrap().created[0].id;
    let order = |e: &Editor| e.document().play_order(Some(TagId(tag))).unwrap().iter().map(|f| f.0).collect::<Vec<_>>();
    assert_eq!(order(&e), [1, 3, 4, 3]);
    apply(&mut e, json!([{"type": "set_tag", "tag": tag, "direction": "reverse"}])).unwrap();
    assert_eq!(order(&e), [4, 3, 1]);
    apply(&mut e, json!([{"type": "set_tag", "tag": tag, "direction": "forward"}, {"type": "move_frame", "frame": 1, "index": 1}])).unwrap();
    assert_eq!(order(&e), [3, 1, 4], "перестановка внутри тега");
    apply(&mut e, json!([{"type": "move_frame", "frame": 3, "index": 3}])).unwrap();
    assert_eq!(order(&e), [1, 4], "кадр вынесли из тега");
    apply(&mut e, json!([{"type": "move_frame", "frame": 5, "index": 1}])).unwrap();
    assert_eq!(order(&e), [1, 5, 4], "кадр внесли внутрь");
    let longer = apply(&mut e, json!([{"type": "duplicate_frame", "frame": 4}])).unwrap().created[0].id;
    assert_eq!(order(&e), [1, 5, 4, longer], "копия последнего кадра осталась в теге");
    apply(&mut e, json!([{"type": "delete_frame", "frame": 1}, {"type": "delete_frame", "frame": longer}])).unwrap();
    assert_eq!(order(&e), [5, 4]);
    apply(&mut e, json!([{"type": "delete_frame", "frame": 5}, {"type": "delete_frame", "frame": 4}])).unwrap();
    assert!(e.document().tags().is_empty(), "тег без кадров исчезает");
    e.undo(e.document().revision()).unwrap();
    assert_eq!(order(&e), [5, 4]);
    assert_eq!(e.document().play_order(None).unwrap().len(), 3);

    assert_eq!(code(&mut e, json!([{"type": "create_tag", "name": "Х", "from": 4, "to": 5}])), "bad_range");
    assert_eq!(code(&mut e, json!([{"type": "set_tag", "tag": 1, "repeat": 0}])), "unknown_tag");
    assert_eq!(code(&mut e, json!([{"type": "create_tag", "name": "", "from": 4, "to": 4}])), "bad_name");
}
