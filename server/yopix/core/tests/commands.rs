//! Команды и отмена. Команды идут из JSON: это тот же вид, в котором их шлют редактор и Claude.

use serde_json::{from_value, json, Value};
use yopix_core::{compose, Area, ColorMode, Command, Document, Editor, Error, Failure, FrameId, LayerId, Limits, Outcome, Rect};

const RED: [u8; 4] = [255, 0, 0, 255];
const BLUE: [u8; 4] = [0, 0, 255, 255];
const INDEXED: ColorMode = ColorMode::Indexed { transparent: 0 };

fn editor_with(mode: ColorMode, limits: Limits) -> Editor {
    let doc = Document::new("Проба", 6, 4, mode, vec![[0; 4], RED, BLUE], &limits).unwrap();
    Editor::new(doc, limits)
}

fn editor() -> Editor {
    editor_with(ColorMode::Rgba, Limits::default())
}

fn parse(commands: Value) -> Vec<Command> {
    from_value(commands).unwrap()
}

fn apply(editor: &mut Editor, commands: Value) -> Result<Outcome, Failure> {
    editor.apply(editor.document().revision(), &parse(commands))
}

/// Один слой с номером 2 в единственном кадре 1.
fn with_layer() -> Editor {
    let mut e = editor();
    let made = apply(&mut e, json!([{"type": "create_layer", "name": "Тело"}])).unwrap();
    assert_eq!((made.created[0].command, made.created[0].id), (0, 2));
    e
}

/// Кадр буквами: «.» пусто, r красный, b синий, ? остальное.
fn picture(e: &Editor, frame: u32) -> Vec<String> {
    let doc = e.document();
    let bytes = compose(doc, FrameId(frame), doc.canvas()).unwrap();
    let letter = |p: &[u8]| match p {
        [0, 0, 0, 0] => '.',
        p if p == RED => 'r',
        p if p == BLUE => 'b',
        _ => '?',
    };
    bytes.chunks(6 * 4).map(|row| row.chunks(4).map(letter).collect()).collect()
}

fn error(result: Result<Outcome, Failure>) -> (Option<usize>, &'static str) {
    let failure = result.unwrap_err();
    assert!(!failure.to_string().is_empty());
    (failure.command, failure.error.code())
}

#[test]
fn draws_in_layers_and_undoes() {
    let mut e = editor();
    let made = apply(&mut e, json!([
        {"type": "create_layer", "name": "Низ", "as": "$low"},
        {"type": "create_layer", "name": "Верх", "as": "$top"},
        {"type": "draw_rectangle", "layer": "$low", "frame": 1, "x": 0, "y": 0, "width": 4, "height": 3, "filled": true, "color": "#ff0000"},
        {"type": "draw_path", "layer": "$top", "frame": 1, "points": [[0, 0], [3, 3]], "color": 2},
    ])).unwrap();
    assert_eq!((made.revision, made.structure, made.created.len()), (1, true, 2));
    let drawn = ["brrr..", "rbrr..", "rrbr..", "...b.."];
    assert_eq!(picture(&e, 1), drawn);

    apply(&mut e, json!([{"type": "set_layer", "layer": 3, "visible": false}])).unwrap();
    assert_eq!(picture(&e, 1), ["rrrr..", "rrrr..", "rrrr..", "......"]);
    apply(&mut e, json!([{"type": "set_layer", "layer": 3, "visible": true}, {"type": "move_layer", "layer": 3, "index": 0}])).unwrap();
    assert_eq!(picture(&e, 1), ["rrrr..", "rrrr..", "rrrr..", "...b.."]);

    e.undo(3).unwrap();
    e.undo(4).unwrap();
    assert_eq!(picture(&e, 1), drawn);
    assert_eq!(e.undo(5).unwrap().revision, 6, "версия растёт и при отмене");
    assert_eq!((e.document().layers().len(), e.steps()), (0, (0, 3)));
    assert_eq!(e.undo(6), Err(Error::NothingToUndo));
    e.redo(6).unwrap();
    assert_eq!(picture(&e, 1), drawn);
}

#[test]
fn new_step_forgets_undone_ones() {
    let mut e = with_layer();
    e.undo(1).unwrap();
    apply(&mut e, json!([{"type": "create_layer", "name": "Другой"}])).unwrap();
    assert_eq!(e.redo(3), Err(Error::NothingToRedo));
    assert_eq!(e.document().layers()[0].name, "Другой");
}

#[test]
fn failed_batch_changes_nothing() {
    let mut e = with_layer();
    apply(&mut e, json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[1, 1]], "color": "#ff0000"}])).unwrap();
    let before = picture(&e, 1);
    let batch = json!([
        {"type": "draw_rectangle", "layer": 2, "frame": 1, "x": 0, "y": 0, "width": 6, "height": 4, "filled": true, "color": "#0000ff"},
        {"type": "create_frame"},
        {"type": "delete_layer", "layer": 2},
        {"type": "set_layer", "layer": 2, "name": "Поздно"},
    ]);
    assert_eq!(error(apply(&mut e, batch)), (Some(3), "unknown_layer"));
    assert_eq!((picture(&e, 1), e.document().revision(), e.steps()), (before, 2, (2, 0)));
    assert_eq!((e.document().frames().len(), e.document().check()), (1, Ok(())));
}

#[test]
fn stale_version_is_refused() {
    let mut e = with_layer();
    let failure = e.apply(0, &parse(json!([{"type": "create_frame"}]))).unwrap_err();
    assert_eq!(failure, Failure { command: None, error: Error::Conflict { expected: 0, actual: 1 } });
    assert_eq!(e.undo(0), Err(Error::Conflict { expected: 0, actual: 1 }));
    assert_eq!(e.document().revision(), 1);
}

#[test]
fn dry_run_leaves_no_trace() {
    let mut e = with_layer();
    let good = parse(json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0]], "color": 1}]));
    let bad = parse(json!([{"type": "create_frame"}, {"type": "delete_cel", "layer": 2, "frame": 1}]));
    assert_eq!(e.dry_run(1, &good), Ok(()));
    assert_eq!(e.dry_run(1, &bad), Err(Failure { command: Some(1), error: Error::NoCel }));
    assert_eq!((e.document().revision(), e.steps(), e.document().frames().len()), (1, (1, 0), 1));
    assert_eq!(picture(&e, 1).concat().replace('.', ""), "");
}

#[test]
fn batch_without_effect_is_not_a_step() {
    let mut e = with_layer();
    for commands in [
        json!([]),
        json!([{"type": "set_layer", "layer": 2, "opacity": 255}]),
        json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[50, 50]], "color": 1}]),
        json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[1, 1]], "color": "#00000000", "ink": "replace"}]),
    ] {
        assert_eq!(apply(&mut e, commands).unwrap().revision, 1);
    }
    assert_eq!(e.steps(), (1, 0));
    assert!(e.document().cel(LayerId(2), FrameId(1)).is_none(), "стирание по пустому не создаёт Cel");
}

#[test]
fn outcome_names_only_changed_area() {
    let mut e = with_layer();
    apply(&mut e, json!([{"type": "draw_rectangle", "layer": 2, "frame": 1, "x": 0, "y": 0, "width": 6, "height": 4, "filled": true, "color": 1}])).unwrap();
    let done = apply(&mut e, json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[1, 2], [3, 2], [9, 2]], "color": 2}])).unwrap();
    let area = Area { frame: FrameId(1), rect: Rect::new(1, 2, 5, 1) };
    assert_eq!((done.structure, &done.areas[..]), (false, &[area][..]));
    assert_eq!(e.undo(3).unwrap().areas, [area]);
}

#[test]
fn stroke_over_itself_is_even_and_eraser_erases() {
    let mut e = with_layer();
    apply(&mut e, json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0], [5, 0], [0, 0]], "color": "#ff000080"}])).unwrap();
    let pixels = compose(e.document(), FrameId(1), Rect::new(0, 0, 6, 1)).unwrap();
    assert!(pixels.chunks(4).all(|p| p == [255, 0, 0, 128]));
    apply(&mut e, json!([{"type": "draw_rectangle", "layer": 2, "frame": 1, "x": 1, "y": -3, "width": 99, "height": 99, "filled": true, "color": "#00000000", "ink": "replace"}])).unwrap();
    assert_eq!(picture(&e, 1)[0], "?.....");
    assert_eq!(e.document().cel(LayerId(2), FrameId(1)).unwrap().1.rect(), Rect::new(0, 0, 6, 1), "ластик не расширяет Cel");
}

#[test]
fn opacity_of_layer_and_cel_multiply() {
    let mut e = with_layer();
    apply(&mut e, json!([
        {"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0]], "color": "#ff0000"},
        {"type": "set_layer", "layer": 2, "opacity": 128},
        {"type": "set_cel", "layer": 2, "frame": 1, "opacity": 128},
    ])).unwrap();
    assert_eq!(compose(e.document(), FrameId(1), Rect::new(0, 0, 1, 1)).unwrap(), [255, 0, 0, 64]);
}

#[test]
fn moved_cel_keeps_pixels_outside_canvas() {
    let mut e = with_layer();
    apply(&mut e, json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0], [5, 0]], "color": 1}])).unwrap();
    apply(&mut e, json!([{"type": "set_cel", "layer": 2, "frame": 1, "x": -4, "y": 1}])).unwrap();
    assert_eq!(picture(&e, 1), ["......", "rr....", "......", "......"]);
    apply(&mut e, json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[3, 3]], "color": 2}, {"type": "set_cel", "layer": 2, "frame": 1, "x": 0, "y": 0}])).unwrap();
    assert_eq!(picture(&e, 1), ["rrrrrr", "......", "......", "......"], "точка уехала за правый край");
    e.undo(4).unwrap();
    e.undo(5).unwrap();
    assert_eq!(picture(&e, 1)[0], "rrrrrr");
}

#[test]
fn linked_cels_share_until_unlinked() {
    let mut e = with_layer();
    apply(&mut e, json!([
        {"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0]], "color": 1},
        {"type": "create_frame", "as": "$next"},
        {"type": "draw_path", "layer": 2, "frame": "$next", "points": [[5, 3]], "color": 2},
        {"type": "link_cel", "layer": 2, "frame": 1, "to": "$next"},
    ])).unwrap();
    let second = e.document().frames()[1].id.0;
    let done = apply(&mut e, json!([{"type": "draw_path", "layer": 2, "frame": second, "points": [[0, 0]], "color": 2}])).unwrap();
    assert_eq!(done.areas.len(), 2, "перерисовать надо оба кадра");
    assert_eq!((picture(&e, 1), picture(&e, second)[0].as_str()), (picture(&e, second), "b....."));

    apply(&mut e, json!([{"type": "unlink_cel", "layer": 2, "frame": second}, {"type": "draw_path", "layer": 2, "frame": second, "points": [[0, 0]], "color": 1}])).unwrap();
    assert_eq!((picture(&e, 1)[0].as_str(), picture(&e, second)[0].as_str()), ("b.....", "r....."));
    apply(&mut e, json!([{"type": "delete_frame", "frame": 1}])).unwrap();
    assert_eq!((picture(&e, second)[0].as_str(), e.document().check()), ("r.....", Ok(())));
    e.undo(5).unwrap();
    assert_eq!(picture(&e, 1)[0], "b.....");
}

#[test]
fn frames_keep_order_and_duration() {
    let mut e = editor();
    apply(&mut e, json!([{"type": "create_frame", "index": 0, "duration_ms": 40}, {"type": "create_frame"}, {"type": "move_frame", "frame": 1, "index": 2}])).unwrap();
    let frames: Vec<_> = e.document().frames().iter().map(|f| (f.id.0, f.duration_ms)).collect();
    assert_eq!(frames, [(2, 40), (3, 100), (1, 100)]);
    assert_eq!(error(apply(&mut e, json!([{"type": "set_frame", "frame": 1, "duration_ms": 0}]))), (Some(0), "bad_duration"));
    assert_eq!(error(apply(&mut e, json!([{"type": "move_frame", "frame": 1, "index": 3}]))), (Some(0), "bad_index"));
    let all = json!([{"type": "delete_frame", "frame": 1}, {"type": "delete_frame", "frame": 2}, {"type": "delete_frame", "frame": 3}]);
    assert_eq!(error(apply(&mut e, all)), (Some(2), "last_frame"));
}

#[test]
fn locked_layer_refuses_edits() {
    let mut e = with_layer();
    let dot = json!({"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0]], "color": 1});
    apply(&mut e, json!([dot, {"type": "set_layer", "layer": 2, "locked": true}])).unwrap();
    for command in [dot, json!({"type": "delete_layer", "layer": 2}), json!({"type": "delete_cel", "layer": 2, "frame": 1}), json!({"type": "set_cel", "layer": 2, "frame": 1, "x": 1})] {
        assert_eq!(error(apply(&mut e, json!([command]))), (Some(0), "layer_locked"));
    }
    apply(&mut e, json!([{"type": "set_layer", "layer": 2, "locked": false}, {"type": "delete_layer", "layer": 2}])).unwrap();
}

#[test]
fn indexed_colors_follow_palette() {
    let mut e = editor_with(INDEXED, Limits::default());
    apply(&mut e, json!([
        {"type": "create_layer", "name": "А"},
        {"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0], [2, 0]], "color": 1},
        {"type": "draw_path", "layer": 2, "frame": 1, "points": [[2, 0]], "color": "#0000ff"},
        {"type": "draw_path", "layer": 2, "frame": 1, "points": [[1, 0]], "color": "#00000000", "ink": "replace"},
    ])).unwrap();
    assert_eq!(picture(&e, 1)[0], "r.b...");
    assert_eq!(e.document().pixel_bytes(), 3, "байт на пиксель");
    apply(&mut e, json!([{"type": "set_palette", "colors": ["#ffffff", "#0000ff", "#ff0000"]}])).unwrap();
    assert_eq!(picture(&e, 1)[0], "b.r...", "под прозрачным номером цвет не виден");

    let draw = |color: Value| json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0]], "color": color}]);
    assert_eq!(error(apply(&mut e, draw(json!("#123456")))), (Some(0), "color_not_in_palette"));
    assert_eq!(error(apply(&mut e, draw(json!("#ffffff")))), (Some(0), "color_not_in_palette"), "этот цвет занят пустотой");
    assert_eq!(error(apply(&mut e, draw(json!(3)))), (Some(0), "color_not_in_palette"));
    assert_eq!(error(apply(&mut e, json!([{"type": "set_palette", "colors": ["#000000", "#ff0000"]}]))), (Some(0), "palette_color_in_use"));
    assert_eq!(error(apply(&mut e, json!([{"type": "set_palette", "colors": []}]))), (Some(0), "bad_palette"));
    e.undo(2).unwrap();
    assert_eq!(picture(&e, 1)[0], "r.b...");
}

#[test]
fn limits_stop_heavy_batches() {
    let limits = Limits { layers: 1, frames: 2, commands: 3, pixel_bytes: 40, work: 100, ..Limits::default() };
    let mut e = editor_with(ColorMode::Rgba, limits);
    apply(&mut e, json!([{"type": "create_layer", "name": "А"}, {"type": "create_frame"}])).unwrap();
    let path = |points: Value| json!({"type": "draw_path", "layer": 2, "frame": 1, "points": points, "color": 1});
    for (commands, at) in [
        (json!([{"type": "create_layer", "name": "Б"}]), Some(0)),
        (json!([{"type": "create_frame"}]), Some(0)),
        (json!([path(json!([[0, 0]])), path(json!([[0, 0]])), path(json!([[0, 0]])), path(json!([[0, 0]]))]), None),
        (json!([path(json!([[0, 0], [2, 3]]))]), Some(0)),
        (json!([path(json!([[0, 0]])), path(json!([[5, 0], [5, 3]]))]), Some(1)),
        (json!([path(json!([[0, 0], [16000, 0]]))]), Some(0)),
    ] {
        assert_eq!(error(apply(&mut e, commands.clone())), (at, "limit"), "{commands}");
    }
    apply(&mut e, json!([path(json!([[0, 0], [5, 0]]))])).unwrap();
    assert_eq!(e.document().pixel_bytes(), 24, "после отказов документ рабочий");
}

#[test]
fn history_is_bounded() {
    let mut e = editor_with(ColorMode::Rgba, Limits { history_steps: 3, ..Limits::default() });
    for i in 0..5 {
        apply(&mut e, json!([{"type": "create_layer", "name": format!("Слой {i}")}])).unwrap();
    }
    assert_eq!(e.steps(), (3, 0));
    let mut e = editor_with(ColorMode::Rgba, Limits { history_bytes: 0, ..Limits::default() });
    apply(&mut e, json!([{"type": "create_frame"}])).unwrap();
    apply(&mut e, json!([{"type": "create_frame"}])).unwrap();
    assert_eq!(e.steps(), (1, 0), "последний шаг можно отменить всегда");
}

#[test]
fn bad_input_is_refused() {
    let limits = Limits::default();
    let new = |name, w, h, mode, palette| Document::new(name, w, h, mode, palette, &limits).map(|_| ()).map_err(|e| e.code());
    assert_eq!(new("А", 0, 4, ColorMode::Rgba, vec![]), Err("bad_size"));
    assert_eq!(new("А", 1025, 4, ColorMode::Rgba, vec![]), Err("limit"));
    assert_eq!(new(" \t", 4, 4, ColorMode::Rgba, vec![]), Err("bad_name"));
    assert_eq!(new("А", 4, 4, INDEXED, vec![]), Err("bad_palette"));
    assert_eq!(new("А", 4, 4, ColorMode::Rgba, vec![RED; 257]), Err("bad_palette"));
    assert_eq!(new("А", 1024, 1, INDEXED, vec![RED; 256]), Ok(()));

    let mut e = with_layer();
    for (command, code) in [
        (json!({"type": "create_layer", "name": "а\nб"}), "bad_name"),
        (json!({"type": "create_layer", "name": "а", "index": 2}), "bad_index"),
        (json!({"type": "create_layer", "name": "а", "as": "hair"}), "bad_alias"),
        (json!({"type": "delete_layer", "layer": "$nobody"}), "unknown_layer"),
        (json!({"type": "delete_layer", "layer": 1}), "unknown_layer"),
        (json!({"type": "delete_frame", "frame": 2}), "unknown_frame"),
        (json!({"type": "draw_path", "layer": 2, "frame": 1, "points": [], "color": 1}), "empty_path"),
        (json!({"type": "draw_path", "layer": 2, "frame": 1, "points": [[2147483647, 0]], "color": 1}), "bad_coordinate"),
        (json!({"type": "draw_rectangle", "layer": 2, "frame": 1, "x": 0, "y": 0, "width": 0, "height": 1, "color": 1}), "bad_size"),
        (json!({"type": "draw_rectangle", "layer": 2, "frame": 1, "x": 0, "y": 0, "width": u32::MAX, "height": 1, "color": 1}), "bad_coordinate"),
        (json!({"type": "set_cel", "layer": 2, "frame": 1, "x": 1}), "no_cel"),
    ] {
        assert_eq!(error(apply(&mut e, json!([command]))), (Some(0), code), "{command}");
    }
    let huge = json!([{"type": "draw_rectangle", "layer": 2, "frame": 1, "x": -5, "y": -5, "width": 32_768, "height": 32_768, "filled": true, "color": 1}]);
    apply(&mut e, huge).unwrap();
    assert_eq!(picture(&e, 1), ["rrrrrr"; 4]);

    for (command, hint) in [
        (json!({"type": "explode"}), "unknown variant"),
        (json!({"type": "create_frame", "duration": 5}), "unknown field"),
        (json!({"type": "delete_layer", "layer": -1}), "номер или временное имя"),
        (json!({"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0]], "color": 256}), "номер в палитре"),
        (json!({"type": "set_palette", "colors": ["red"]}), "#rrggbb"),
    ] {
        let message = from_value::<Command>(command).unwrap_err().to_string();
        assert!(message.contains(hint), "{message}");
    }
}

#[test]
fn compose_checks_region() {
    let e = editor();
    for bad in [Rect::new(0, 0, 0, 1), Rect::new(0, 0, 7, 1), Rect::new(-1, 0, 2, 1), Rect::new(i32::MAX, 0, u32::MAX, 1)] {
        assert_eq!(compose(e.document(), FrameId(1), bad), Err(Error::OutsideCanvas));
    }
    assert_eq!(compose(e.document(), FrameId(9), Rect::new(0, 0, 1, 1)).unwrap_err().code(), "unknown_frame");
}
