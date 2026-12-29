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
        if kind.starts_with("draw_") || kind.starts_with("fill") || ["transform", "outline"].contains(&&kind[..]) {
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

#[test]
fn symmetry_and_seamless() {
    let blank = ["......"; 4];
    let dot = json!({"type": "draw_path", "points": [[1, 0]], "color": 1});
    assert_eq!(after(blank, json!([{"type": "mirror", "turns": 2}, dot])), [".r....", "......", "......", "....r."]);
    assert_eq!(after(blank, json!([{"type": "tile", "x": true}, {"type": "draw_path", "points": [[5, 1], [7, 1]], "color": 1}])), ["......", "rr...r", "......", "......"]);
    assert_eq!(after(blank, json!([{"type": "tile", "x": true, "y": true}, {"type": "draw_rectangle", "x": -1, "y": -1, "width": 2, "height": 2, "filled": true, "color": 1}])), ["r....r", "......", "......", "r....r"]);
    assert_eq!(after(blank, json!([{"type": "tile", "x": true}, {"type": "mirror"}, {"type": "draw_rows", "x": 5, "rows": ["rb"], "legend": {"r": 1, "b": 2}}])), ["b....r", "......", "......", "......"]);
    // Ведро без шва проходит сквозь край, но не сквозь стенку.
    assert_eq!(after(["..r.r.", "..r.r.", "..r.r.", "..r.r."], json!([{"type": "tile", "x": true}, {"type": "fill_area", "x": 0, "y": 0, "color": 2}])), ["bbr.rb"; 4]);
    let mut e = editor(ColorMode::Rgba);
    assert_eq!(apply(&mut e, json!([{"type": "mirror", "turns": 3}])).unwrap_err().error.code(), "bad_turns");
}

#[test]
fn textures_and_shades() {
    let blank = ["......"; 4];
    let fill = json!({"type": "fill", "color": 1});
    assert_eq!(after(blank, json!([{"type": "dither", "pattern": "bayer2"}, fill])), ["r.r.r.", ".r.r.r", "r.r.r.", ".r.r.r"]);
    assert_eq!(after(blank, json!([{"type": "dither", "pattern": "bayer2", "level": 25, "second": 2}, fill])), ["rbrbrb", "bbbbbb", "rbrbrb", "bbbbbb"]);
    assert_eq!(after(blank, json!([{"type": "dither", "pattern": "lines"}, {"type": "dither", "pattern": "none"}, fill])), ["rrrrrr"; 4]);
    let shade = |colors: Value| json!([{"type": "shade", "colors": colors}, {"type": "draw_rectangle", "x": 0, "y": 0, "width": 4, "height": 4, "filled": true, "color": 1}]);
    assert_eq!(after(["rgb.r.", "......", "......", "r....."], shade(json!([1, 2, 3]))), ["bgg.r.", "......", "......", "b....."], "последний цвет ряда и чужие цвета остаются");
    let mut e = editor(ColorMode::Rgba);
    assert_eq!(apply(&mut e, json!([{"type": "shade", "colors": [1]}])).unwrap_err().error.code(), "few_colors");
}

#[test]
fn picture_brushes() {
    let blank = ["......"; 4];
    let brush = |more: Value| {
        let mut command = json!({"type": "draw_brush", "points": [[1, 1], [4, 1]], "rows": ["r.", ".b"], "legend": {"r": 1, "b": 2}});
        command.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        json!([command])
    };
    assert_eq!(after(blank, brush(json!({}))), ["r..r..", ".b..b.", "......", "......"]);
    assert_eq!(after(blank, brush(json!({"color": 3}))), ["g..g..", ".g..g.", "......", "......"]);
    assert_eq!(after(blank, brush(json!({"spacing": 1}))), ["rrrr..", ".bbbb.", "......", "......"]);
    let mirrored = json!([{"type": "mirror", "x": 5}, {"type": "draw_brush", "points": [[1, 1]], "rows": ["r.", ".b"], "legend": {"r": 1, "b": 2}}]);
    assert_eq!(after(blank, mirrored), ["r....r", ".b..b.", "......", "......"], "отпечаток отражается вместе с рисунком");
    let mut e = editor(ColorMode::Rgba);
    let wide = json!([{"type": "draw_brush", "points": [[1, 1]], "rows": ["r".repeat(65)], "legend": {"r": 1}}]);
    assert_eq!(apply(&mut e, wide).unwrap_err().error.code(), "bad_brush");
}

#[test]
fn gradients() {
    let blank = ["......"; 4];
    let gradient = |more: Value| {
        let mut command = json!({"type": "draw_gradient", "from": [0, 0], "to": [6, 0], "colors": [1, 2, 3]});
        command.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        command
    };
    assert_eq!(after(blank, json!([gradient(json!({}))])), ["rrbbgg"; 4]);
    assert_eq!(after(blank, json!([{"type": "select", "area": {"shape": "rectangle", "x": 1, "y": 1, "width": 4, "height": 2}}, gradient(json!({}))])), ["......", ".rbbg.", ".rbbg.", "......"]);
    assert_eq!(after(blank, json!([gradient(json!({"colors": [1, 2], "from": [1, 1], "to": [4, 1], "radial": true}))]))[1], "rrrbbb");
    let woven = after(blank, json!([gradient(json!({"colors": [1, 2], "dither": "bayer4"}))])).concat();
    let blue = |part: &str| part.matches('b').count();
    let columns: Vec<usize> = (0..6).map(|x| (0..4).filter(|y| woven.as_bytes()[y * 6 + x] == b'b').count()).collect();
    assert!(columns[0] == 0 && columns[5] >= 3 && blue(&woven) > 6 && blue(&woven) < 14, "{columns:?}");

    let mut e = editor(ColorMode::Rgba);
    apply(&mut e, json!([gradient(json!({"colors": ["#ff000000", "#0064c8"], "smooth": true, "to": [5, 0]}))])).unwrap();
    let row = compose(e.document(), FrameId(1), Rect::new(0, 0, 6, 1)).unwrap();
    assert_eq!((&row[..4], &row[20..]), (&[0, 0, 0, 0][..], &[0, 100, 200, 255][..]));
    assert!(row.chunks(4).skip(1).all(|p| p[..3] == [0, 100, 200]), "прозрачный конец не затемняет цвет");
    assert_eq!(apply(&mut e, json!([gradient(json!({"colors": [1]}))])).unwrap_err().error.code(), "few_colors");
}

#[test]
fn outlines() {
    let spot = ["......", "..rr..", "......", "......"];
    assert_eq!(after(spot, json!([{"type": "outline", "color": 2}])), ["..bb..", ".brrb.", "..bb..", "......"]);
    assert_eq!(after(spot, json!([{"type": "outline", "color": 2, "corners": true}])), [".bbbb.", ".brrb.", ".bbbb.", "......"]);
    let block = [".rrrr.", ".rrrr.", ".rrrr.", "......"];
    assert_eq!(after(block, json!([{"type": "outline", "color": 2, "inside": true}])), [".bbbb.", ".brrb.", ".bbbb.", "......"]);
    let half = json!({"type": "select", "area": {"shape": "rectangle", "x": 0, "y": 0, "width": 3, "height": 4}});
    assert_eq!(after(spot, json!([half, {"type": "outline", "color": 2}])), ["..b...", ".brr..", "..b...", "......"], "вокруг выделенной части, соседнее не закрывает");
    let frame = json!({"type": "select", "area": {"shape": "rectangle", "x": 1, "y": 1, "width": 4, "height": 3}});
    assert_eq!(after(spot, json!([frame, {"type": "outline", "color": 3, "inside": true, "selection": true}])), ["......", ".gggg.", ".g..g.", ".gggg."]);
}

#[test]
fn letters() {
    let text = |more: Value| {
        let mut command = json!({"type": "draw_text", "x": 0, "y": -3, "text": "г.", "color": 1});
        command.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        json!([command])
    };
    assert_eq!(after(["......"; 4], text(json!({}))), ["r.....", "r.....", "r.....", "r...r."].map(|row| row.to_string()));
    assert_eq!(after(["......"; 4], text(json!({"text": ".", "y": -12, "scale": 2}))), ["rr....", "rr....", "......", "......"]);
    assert_eq!(after(["g....."; 4], json!([{"type": "mirror", "x": 5}, text(json!({"text": "I", "y": 0}))[0]])), ["rrrrrr", "gr..r.", "gr..r.", "gr..r."]);
    let mut e = editor(ColorMode::Rgba);
    let before = e.document().revision();
    assert_eq!(apply(&mut e, text(json!({"text": "漢"}))).unwrap_err().error.code(), "no_glyph");
    assert_eq!(apply(&mut e, text(json!({"scale": 99}))).unwrap_err().error.code(), "bad_text");
    apply(&mut e, text(json!({"text": "  "}))).unwrap();
    assert_eq!(e.document().revision(), before);
}
