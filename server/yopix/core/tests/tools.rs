//! Фигуры, заливка, выделение и превращения. Команды идут из JSON, как от редактора и от Claude.

use serde_json::{from_value, json, Value};
use yopix_core::{compose, ColorMode, Command, Document, Editor, Failure, FrameId, LayerId, Limits, Outcome, Rect};

const INDEXED: ColorMode = ColorMode::Indexed { transparent: 0 };

/// Холст 6×4: слой 2 в кадре 1. Палитра: прозрачный, красный r, синий b, зелёный g.
fn editor(mode: ColorMode) -> Editor {
    let palette = vec![[0; 4], [255, 0, 0, 255], [0, 0, 255, 255], [0, 255, 0, 255]];
    let mut e = Editor::new(Document::new("Проба", 6, 4, mode, palette, &Limits::default()).unwrap(), Limits::default());
    apply(&mut e, json!([{"type": "create_layer", "name": "Слой"}])).unwrap();
    e
}

fn parse(commands: Value) -> Vec<Command> {
    from_value(commands).unwrap()
}

/// Слой 2 и кадр 1 подставляются сами.
fn fill_in(mut commands: Value) -> Value {
    for command in commands.as_array_mut().unwrap() {
        let kind = command["type"].as_str().unwrap().to_string();
        if kind.starts_with("draw_") || kind.starts_with("fill") || kind == "transform" {
            let fields = command.as_object_mut().unwrap();
            fields.entry("layer").or_insert(json!(2));
            fields.entry("frame").or_insert(json!(1));
        }
    }
    commands
}

fn apply(e: &mut Editor, commands: Value) -> Result<Outcome, Failure> {
    e.apply(e.document().revision(), &parse(fill_in(commands)))
}

fn picture(e: &Editor) -> Vec<String> {
    let doc = e.document();
    let bytes = compose(doc, FrameId(1), doc.canvas()).unwrap();
    let letter = |p: &[u8]| match p {
        [0, 0, 0, 0] => '.',
        [255, 0, 0, 255] => 'r',
        [0, 0, 255, 255] => 'b',
        [0, 255, 0, 255] => 'g',
        _ => '?',
    };
    bytes.chunks(doc.canvas().width as usize * 4).map(|row| row.chunks(4).map(letter).collect()).collect()
}

/// Рисует строками, выполняет команды и отдаёт картинку. Одинаково для RGBA и для палитры.
fn after(rows: [&str; 4], commands: Value) -> Vec<String> {
    let [rgba, indexed] = [ColorMode::Rgba, INDEXED].map(|mode| {
        let mut e = editor(mode);
        apply(&mut e, json!([{"type": "draw_rows", "rows": rows, "legend": {"r": 1, "b": "#0000ff", "g": 3}}])).unwrap();
        assert_eq!(picture(&e), rows);
        let before = e.document().revision();
        apply(&mut e, commands.clone()).unwrap();
        let result = picture(&e);
        e.document().check().unwrap();
        if e.document().revision() > before {
            e.undo(e.document().revision()).unwrap();
        }
        assert_eq!(picture(&e), rows, "отмена");
        result
    });
    assert_eq!(rgba, indexed);
    rgba
}

fn code(e: &mut Editor, commands: Value) -> &'static str {
    let before = picture(e);
    let code = apply(e, commands).unwrap_err().error.code();
    assert_eq!(picture(e), before);
    code
}

#[test]
fn bucket_stops_at_borders() {
    let rows = ["..r...", "..r...", "rrr...", "......"];
    assert_eq!(after(rows, json!([{"type": "fill_area", "x": 0, "y": 0, "color": 2}])), ["bbr...", "bbr...", "rrr...", "......"]);
    assert_eq!(after(rows, json!([{"type": "fill_area", "x": 5, "y": 3, "color": 2, "contiguous": false}])), ["bbrbbb", "bbrbbb", "rrrbbb", "bbbbbb"]);
    assert_eq!(after(rows, json!([{"type": "fill_area", "x": 2, "y": 1, "color": "#00000000", "ink": "replace"}])), ["......"; 4]);
    assert_eq!(after(rows, json!([{"type": "fill_area", "x": 9, "y": 1, "color": 2}])), rows, "мимо холста");
}

#[test]
fn bucket_tolerance_and_layers() {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([{"type": "fill", "color": "#646464"}, {"type": "draw_rectangle", "x": 0, "y": 0, "width": 3, "height": 4, "filled": true, "color": "#6e6464"}])).unwrap();
    let blue = |e: &Editor| picture(e).concat().matches('b').count();
    apply(&mut e, json!([{"type": "fill_area", "x": 0, "y": 0, "color": 2, "tolerance": 9}])).unwrap();
    assert_eq!(blue(&e), 12);
    e.undo(e.document().revision()).unwrap();
    apply(&mut e, json!([{"type": "fill_area", "x": 0, "y": 0, "color": 2, "tolerance": 10}])).unwrap();
    assert_eq!(blue(&e), 24);

    apply(&mut e, json!([{"type": "draw_path", "points": [[3, 0], [3, 3]], "color": 1}, {"type": "create_layer", "name": "Верх", "as": "$top"},
        {"type": "fill_area", "layer": "$top", "x": 0, "y": 0, "color": 3, "all_layers": true}])).unwrap();
    assert_eq!(picture(&e), ["gggrbb"; 4], "границы видны с нижнего слоя");
}

#[test]
fn selection_limits_drawing_until_batch_ends() {
    let blank = ["......"; 4];
    let square = json!({"type": "select", "area": {"shape": "rectangle", "x": 1, "y": 1, "width": 2, "height": 2}});
    assert_eq!(after(blank, json!([square, {"type": "fill", "color": 1}])), ["......", ".rr...", ".rr...", "......"]);
    assert_eq!(after(blank, json!([square, {"type": "select", "area": {"shape": "invert"}}, {"type": "fill", "color": 1}])), ["rrrrrr", "r..rrr", "r..rrr", "rrrrrr"]);
    assert_eq!(after(blank, json!([square, {"type": "select", "area": {"shape": "grow", "by": 1}}, {"type": "fill", "color": 1}])), [".rr...", "rrrr..", "rrrr..", ".rr..."]);
    assert_eq!(after(blank, json!([square, {"type": "select", "area": {"shape": "none"}}, {"type": "draw_path", "points": [[0, 0]], "color": 1}])), ["r.....", "......", "......", "......"]);
    let with = |mode: &str| after(blank, json!([square, {"type": "select", "area": {"shape": "runs", "runs": [[2, 2, 3], [-5, 0, 6]]}, "mode": mode}, {"type": "fill", "color": 1}]));
    assert_eq!(with("add"), ["r.....", ".rr...", ".rrrr.", "......"]);
    assert_eq!(with("subtract"), ["......", ".rr...", ".r....", "......"]);
    assert_eq!(with("intersect"), ["......", "......", "..r...", "......"]);

    let wand = json!([{"type": "select", "area": {"shape": "color", "layer": 2, "frame": 1, "x": 0, "y": 0}}, {"type": "fill", "color": 2}]);
    assert_eq!(after(["rr..rr", "r...r.", "......", "......"], wand), ["bb..rr", "b...r.", "......", "......"]);

    let mut e = editor(ColorMode::Rgba);
    let commands = parse(json!([square]));
    assert_eq!(e.selection(&commands).unwrap(), Some(vec![[1, 1, 2], [1, 2, 2]]));
    assert_eq!(e.selection(&[]).unwrap(), None);
    apply(&mut e, json!([square])).unwrap();
    assert_eq!(e.document().revision(), 1, "само выделение документ не меняет");
}

#[test]
fn moves_and_turns_selected_pixels() {
    let rows = ["rb....", "gb....", "......", "......"];
    let corner = json!({"type": "select", "area": {"shape": "rectangle", "x": 0, "y": 0, "width": 2, "height": 2}});
    let go = |place: Value, copy: bool| after(rows, json!([corner, {"type": "transform", "place": place, "copy": copy}, {"type": "fill_area", "x": 5, "y": 3, "color": 3}]));
    assert_eq!(go(json!({"dx": 3, "dy": 1}), false), ["......", "...rb.", "...gb.", "......"], "выделение уехало с пикселями, угол закрасить нельзя");
    assert_eq!(go(json!({"dx": 4, "dy": 2}), true), ["rb....", "gb....", "....rg", "....gg"]);
    assert_eq!(go(json!({"flip_x": true}), false), ["br....", "bg....", "......", "......"]);
    assert_eq!(go(json!({"angle": 90}), false), ["gr....", "bb....", "......", "......"]);
    assert_eq!(go(json!({"width": 4, "height": 1}), false), ["ggbb..", "......", "......", "......"]);
    assert_eq!(go(json!({"dx": -1}), false), ["b.....", "b.....", "......", "......"], "за краем пропало");
}

#[test]
fn whole_cel_keeps_pixels_beyond_canvas() {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([{"type": "draw_rows", "rows": ["rb", "gb"], "legend": {"r": 1, "b": 2, "g": 3}}])).unwrap();
    let out = apply(&mut e, json!([{"type": "transform", "place": {"dx": -1, "flip_y": true}}])).unwrap();
    assert_eq!(picture(&e), ["b.....", "b.....", "......", "......"]);
    assert_eq!((out.areas[0].rect, out.structure), (Rect::new(0, 0, 2, 2), false));
    apply(&mut e, json!([{"type": "transform", "place": {"dx": 1}}])).unwrap();
    assert_eq!(picture(&e), ["gb....", "rb....", "......", "......"]);
    assert_eq!(code(&mut e, json!([{"type": "transform", "place": {"width": 0}}])), "bad_size");
    assert_eq!(code(&mut e, json!([{"type": "transform", "place": {"dx": 99_999}}])), "bad_coordinate");
}

#[test]
fn rows_and_bitmaps() {
    let mut e = editor(INDEXED);
    assert_eq!(code(&mut e, json!([{"type": "draw_rows", "rows": ["x"], "legend": {"r": 1}}])), "unknown_sign");
    assert_eq!(code(&mut e, json!([{"type": "draw_rows", "rows": ["r"], "legend": {"r": 9}}])), "color_not_in_palette");
    apply(&mut e, json!([{"type": "draw_rows", "x": -1, "y": 3, "rows": ["rrb", "bbb"], "legend": {"r": 1, "b": 2}}])).unwrap();
    assert_eq!(picture(&e), ["......", "......", "......", "rb...."]);

    // Два пикселя: почти красный и прозрачный.
    let bitmap = |more: Value| {
        let mut command = json!({"type": "draw_bitmap", "x": 2, "y": 0, "width": 2, "height": 1, "data": "8AAA/wECAwA="});
        command.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        json!([command])
    };
    assert_eq!(code(&mut e, bitmap(json!({}))), "color_not_in_palette");
    assert_eq!(code(&mut e, bitmap(json!({"height": 2}))), "bad_bitmap");
    assert_eq!(code(&mut e, bitmap(json!({"width": 1}))), "bad_bitmap");
    assert_eq!(code(&mut e, bitmap(json!({"data": "привет"}))), "bad_bitmap");
    apply(&mut e, bitmap(json!({"nearest": true, "place": {"flip_x": true}}))).unwrap();
    assert_eq!(picture(&e)[0], "...r..");
    apply(&mut e, bitmap(json!({"format": "indexed", "data": "AgM=", "ink": "replace"}))).unwrap();
    assert_eq!(picture(&e)[0], "..bg..");
    let runs = e.selection(&parse(fill_in(bitmap(json!({"nearest": true}))))).unwrap();
    assert_eq!(runs, Some(vec![[2, 0, 1]]), "вставленное выделено");
}

#[test]
fn copies_selected() {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([{"type": "draw_rows", "rows": ["rb", "gb"], "legend": {"r": 1, "b": 2, "g": 3}}, {"type": "create_layer", "name": "Верх", "as": "$top"},
        {"type": "draw_path", "layer": "$top", "points": [[0, 0]], "color": 3}])).unwrap();
    let left = parse(json!([{"type": "select", "area": {"shape": "rectangle", "x": 0, "y": 0, "width": 1, "height": 4}}]));
    let (rect, pixels) = e.copy(&left, FrameId(1), Some(LayerId(2))).unwrap().unwrap();
    assert_eq!((rect, &pixels[..]), (Rect::new(0, 0, 1, 2), &[255, 0, 0, 255, 0, 255, 0, 255][..]));
    let (_, merged) = e.copy(&left, FrameId(1), None).unwrap().unwrap();
    assert_eq!(merged[..4], [0, 255, 0, 255], "со всех слоёв виден верхний");
    let empty = parse(json!([{"type": "select", "area": {"shape": "rectangle", "x": 5, "y": 0, "width": 1, "height": 1}}]));
    assert_eq!(e.copy(&empty, FrameId(1), None).unwrap(), None);
    assert_eq!(e.document().revision(), 2);
}

#[test]
fn recolors_everywhere_except_locked() {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([{"type": "draw_rows", "rows": ["rb"], "legend": {"r": 1, "b": 2}}, {"type": "create_layer", "name": "Замок", "as": "$l"},
        {"type": "draw_path", "layer": "$l", "points": [[3, 0]], "color": 1}, {"type": "set_layer", "layer": "$l", "locked": true}])).unwrap();
    apply(&mut e, json!([{"type": "replace_color", "from": 1, "to": 3}])).unwrap();
    assert_eq!(picture(&e)[0], "gb.r..");
    assert_eq!(code(&mut e, json!([{"type": "replace_color", "from": 1, "to": 3, "layer": 4}])), "layer_locked");
}

#[test]
fn mirrors_strokes() {
    let blank = ["......"; 4];
    assert_eq!(after(blank, json!([{"type": "mirror", "x": 5}, {"type": "draw_path", "points": [[0, 0], [1, 1]], "color": 1}])), ["r....r", ".r..r.", "......", "......"]);
    assert_eq!(after(blank, json!([{"type": "mirror", "x": 5, "y": 3}, {"type": "draw_path", "points": [[0, 0]], "color": 1}])), ["r....r", "......", "......", "r....r"]);
    assert_eq!(after(blank, json!([{"type": "mirror", "x": 8}, {"type": "draw_path", "points": [[7, 0], [8, 0]], "color": 1}])), ["rr....", "......", "......", "......"],
        "черта за краем видна отражением");
}

#[test]
fn resizes_canvas_and_scales() {
    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([{"type": "draw_rows", "x": 1, "y": 1, "rows": ["rb", "gb"], "legend": {"r": 1, "b": 2, "g": 3}}])).unwrap();
    apply(&mut e, json!([{"type": "resize_canvas", "width": 3, "height": 2, "x": -1, "y": -1}])).unwrap();
    assert_eq!(picture(&e), ["rb.", "gb."]);
    apply(&mut e, json!([{"type": "scale_sprite", "width": 6, "height": 4}])).unwrap();
    assert_eq!(picture(&e), ["rrbb..", "rrbb..", "ggbb..", "ggbb.."]);
    apply(&mut e, json!([{"type": "scale_sprite", "width": 3, "height": 2}, {"type": "rename_sprite", "name": " Кот "}])).unwrap();
    assert_eq!((picture(&e), e.document().name()), (vec!["rb.".to_string(), "gb.".into()], "Кот"));
    assert_eq!(code(&mut e, json!([{"type": "scale_sprite", "width": 3, "height": 0}])), "bad_size");
    assert_eq!(code(&mut e, json!([{"type": "resize_canvas", "width": 3000, "height": 1}])), "limit");
    for _ in 0..3 {
        e.undo(e.document().revision()).unwrap();
    }
    assert_eq!(picture(&e), ["......", ".rb...", ".gb...", "......"]);
}

#[test]
fn heavy_commands_are_stopped() {
    let limits = Limits { work: 5000, ..Limits::default() };
    let mut e = Editor::new(Document::new("Проба", 40, 40, ColorMode::Rgba, vec![], &limits).unwrap(), limits);
    apply(&mut e, json!([{"type": "create_layer", "name": "Слой"}, {"type": "draw_path", "points": [[1, 1]], "color": "#ff0000"}])).unwrap();
    for heavy in [
        json!([{"type": "draw_path", "points": [[0, 0], [30, 30]], "size": 64, "color": "#ff0000"}]),
        json!([{"type": "draw_polygon", "points": vec![[0, 0]; 300], "filled": true, "color": "#ff0000"}]),
        json!([{"type": "select", "area": {"shape": "grow", "by": 1000}}]),
        json!([{"type": "transform", "place": {"width": 9000, "height": 9000}}]),
        json!([{"type": "transform", "place": {"angle": 45, "width": 30, "height": 30, "smooth": true}}]),
    ] {
        assert_eq!(code(&mut e, heavy.clone()), "limit", "{heavy}");
    }
    assert_eq!(code(&mut e, json!([{"type": "draw_path", "points": [[0, 0]], "size": 65, "color": "#ff0000"}])), "bad_brush");
    assert_eq!(code(&mut e, json!([{"type": "draw_ellipse", "x": 0, "y": 0, "width": 4_000_000_000u32, "height": 2, "color": "#ff0000"}])), "bad_coordinate");
}
