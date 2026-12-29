//! Файлы: туда и обратно без потерь, испорченное не открывается.

use std::io::{Cursor, Read, Write};

use serde_json::{from_value, json, Value};
use yopix_core::{compose, info, ColorMode, Command, Document, Editor, Limits};
use yopix_files::{export, open, yopix, Cut, Export, Exported, FileError};

fn draw(mode: ColorMode, commands: Value) -> Document {
    let palette = vec![[0; 4], [255, 0, 0, 255], [0, 0, 255, 255], [10, 20, 30, 128]];
    let mut e = Editor::new(Document::new("Жаба: прыг/скок", 8, 6, mode, palette, &Limits::default()).unwrap(), Limits::default());
    e.apply(0, &from_value::<Vec<Command>>(commands).unwrap()).unwrap();
    e.into_document()
}

/// Два слоя, три кадра, связанный Cel, тег, содержимое за краем холста.
fn frog(mode: ColorMode) -> Document {
    draw(mode, json!([
        {"type": "create_layer", "name": "Тело", "as": "$a"}, {"type": "create_layer", "name": "Глаза", "as": "$b"},
        {"type": "draw_rectangle", "layer": "$a", "frame": 1, "x": 1, "y": 1, "width": 3, "height": 3, "filled": true, "color": 1},
        {"type": "duplicate_frame", "frame": 1, "link": true, "as": "$f"}, {"type": "create_frame", "duration_ms": 250, "as": "$g"},
        {"type": "draw_path", "layer": "$b", "frame": "$g", "points": [[7, 5], [6, 4]], "color": 2},
        {"type": "set_cel", "layer": "$b", "frame": "$g", "x": 5, "y": 4},
        {"type": "set_layer", "layer": "$b", "opacity": 200, "locked": true},
        {"type": "create_tag", "name": "Прыжок", "from": "$f", "to": "$g", "direction": "ping_pong", "repeat": 3},
    ]))
}

fn describe(doc: &Document) -> Value {
    serde_json::to_value(info(doc)).unwrap()
}

fn shots(doc: &Document) -> Vec<Vec<u8>> {
    doc.frames().iter().map(|f| compose(doc, f.id, doc.canvas()).unwrap()).collect()
}

fn read(bytes: &[u8]) -> Result<Document, FileError> {
    open(bytes, "прыжок.png", "Слой", None, &Limits::default()).map(|opened| opened.doc)
}

fn save(doc: &Document, what: Value) -> Vec<Exported> {
    export(doc, &from_value::<Export>(what).unwrap()).unwrap()
}

/// Группа с наложением и образец поверх лягушки.
fn grouping() -> Value {
    json!([
        {"type": "group_layers", "layers": [2, 3], "name": "Вся", "as": "$g"}, {"type": "set_layer", "layer": "$g", "blend": "overlay", "opacity": 99},
        {"type": "create_layer", "name": "Образец", "kind": "reference", "as": "$r"}, {"type": "fill", "layer": "$r", "frame": 1, "color": 2},
    ])
}

#[test]
fn references_stay_out_of_pictures() {
    let doc = frog(ColorMode::Rgba);
    let mut e = Editor::new(doc.clone(), Limits::default());
    e.apply(e.document().revision(), &from_value::<Vec<Command>>(grouping()).unwrap()[2..]).unwrap();
    let png = |doc: &Document| save(doc, json!({"format": "png", "frame": 1})).remove(0).bytes;
    assert_ne!(shots(e.document()), shots(&doc), "в редакторе образец виден");
    assert_eq!(png(e.document()), png(&doc), "а в файле его нет");
}

#[test]
fn torn_groups_are_refused() {
    let mut e = Editor::new(frog(ColorMode::Rgba), Limits::default());
    e.apply(e.document().revision(), &from_value::<Vec<Command>>(grouping()).unwrap()).unwrap();
    let bytes = yopix::save(e.document()).unwrap();
    for parent in ["2", "77"] {
        let broken = altered(&bytes, "document.json", |content| {
            let mut json: Value = serde_json::from_slice(&content).unwrap();
            json["document"]["layers"][1]["parent"] = parent.parse::<u32>().unwrap().into();
            Some(serde_json::to_vec(&json).unwrap())
        });
        assert!(read(&broken).is_err(), "группа {parent}");
    }
}

#[test]
fn yopix_round_trip() {
    for mode in [ColorMode::Rgba, ColorMode::Indexed { transparent: 0 }, ColorMode::Grayscale] {
        let mut e = Editor::new(frog(mode), Limits::default());
        e.apply(e.document().revision(), &from_value::<Vec<Command>>(grouping()).unwrap()).unwrap();
        let doc = e.into_document();
        let bytes = yopix::save(&doc).unwrap();
        let back = read(&bytes).unwrap();
        assert_eq!((describe(&back), shots(&back)), (describe(&doc), shots(&doc)));
        assert_eq!(back.structure(), doc.structure());
        assert_eq!(back.contents(), doc.contents());
        assert_eq!(yopix::save(&back).unwrap(), bytes, "тот же документ, тот же файл");
        // Новые номера после открытия не совпадают со старыми.
        let mut e = Editor::new(back, Limits::default());
        e.apply(e.document().revision(), &[Command::CreateLayer { name: "Ещё".into(), index: None, parent: None, kind: yopix_core::Kind::Paint, tileset: None, alias: None }]).unwrap();
        e.document().check().unwrap();
    }
}

/// Архив с подменённой записью: `None` убирает её.
fn altered(bytes: &[u8], name: &str, change: impl Fn(Vec<u8>) -> Option<Vec<u8>>) -> Vec<u8> {
    let mut from = zip::ZipArchive::new(Cursor::new(bytes)).unwrap();
    let mut to = zip::ZipWriter::new(Cursor::new(Vec::new()));
    for index in 0..from.len() {
        let mut entry = from.by_index(index).unwrap();
        let mut content = Vec::new();
        entry.read_to_end(&mut content).unwrap();
        let own = entry.name().unwrap().into_owned();
        let written = if own == name { change(content) } else { Some(content) };
        if let Some(written) = written {
            to.start_file(own, zip::write::SimpleFileOptions::default()).unwrap();
            to.write_all(&written).unwrap();
        }
    }
    to.finish().unwrap().into_inner()
}

#[test]
fn broken_files_are_refused() {
    let doc = frog(ColorMode::Rgba);
    let good = yopix::save(&doc).unwrap();
    let code = |bytes: &[u8]| read(bytes).unwrap_err().code();
    assert_eq!(code(b""), "unknown_format");
    assert_eq!(code(b"MZ"), "unknown_format");
    // Любой обрыв и любой испорченный байт: ошибка либо тот же самый документ, но не паника и не другой рисунок.
    for length in (0..good.len()).step_by(7) {
        assert!(read(&good[..length]).is_err());
    }
    for place in 0..good.len() {
        let mut bad = good.clone();
        bad[place] ^= 0x55;
        if let Ok(back) = read(&bad) {
            assert_eq!(shots(&back), shots(&doc), "байт {place}");
        }
    }
    let edit = |name: &str, from: &str, to: &str| altered(&good, name, |bytes| {
        let text = String::from_utf8(bytes).unwrap();
        assert!(text.contains(from), "{from}");
        Some(text.replacen(from, to, 1).into_bytes())
    });
    assert_eq!(code(&edit("project.json", "\"version\": 1", "\"version\": 2")), "newer_file");
    assert_eq!(code(&edit("project.json", "\"yopix\"", "\"other\"")), "unknown_format");
    assert_eq!(code(&edit("document.json", "\"width\":8", "\"width\":80000")), "limit");
    assert_eq!(code(&edit("document.json", "\"width\":8", "\"width\":0")), "bad_size");
    assert_eq!(code(&edit("document.json", "\"width\":8", "\"extra\":1,\"width\":8")), "broken_file");
    assert_eq!(code(&edit("document.json", "\"next_id\":", "\"next_id\":1,\"was\":")), "broken_file");
    assert_eq!(code(&edit("document.json", "\"name\":\"Тело\"", "\"name\":\"\"")), "bad_name");
    assert_eq!(code(&edit("document.json", "\"cels\":[[", "\"cels\":[[99,1,1],[")), "broken_document");
    // Обещаны гигабайты: отказ раньше, чем под них понадобится память.
    assert_eq!(code(&edit("document.json", "\"contents\":[{\"id\":", "\"contents\":[{\"id\":900,\"x\":0,\"y\":0,\"width\":4000000000,\"height\":4000000000,\"opacity\":1},{\"id\":")), "limit");
    let pixels = zip::ZipArchive::new(Cursor::new(&good)).unwrap().file_names().map(|name| name.unwrap().into_owned()).find(|name| name.starts_with("pixels/")).unwrap();
    assert_eq!(code(&altered(&good, &pixels, |_| None)), "broken_file");
    assert_eq!(code(&altered(&good, &pixels, |_| Some(vec![0; 50 << 20]))), "broken_file", "бомба из нулей");
    assert_eq!(code(&altered(&good, &pixels, |bytes| Some(bytes[1..].to_vec()))), "broken_file");
}

#[test]
fn png_keeps_pixels_and_palette() {
    let rgba = frog(ColorMode::Rgba);
    let png = save(&rgba, json!({"format": "png"}));
    assert_eq!(png[0].name, "Жаба- прыг-скок.png");
    let back = read(&png[0].bytes).unwrap();
    assert_eq!((back.name(), shots(&back)[0].clone()), ("прыжок", shots(&rgba)[0].clone()));

    let indexed = draw(ColorMode::Indexed { transparent: 0 }, json!([{"type": "create_layer", "name": "а"}, {"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0], [3, 0]], "color": 3}]));
    let png = save(&indexed, json!({"format": "png", "scale": 3})).remove(0).bytes;
    let back = read(&png).unwrap();
    assert_eq!((back.canvas().width, back.canvas().height), (24, 18));
    assert_eq!(back.palette(), indexed.palette(), "палитра и её порядок");
    assert_eq!(&shots(&back)[0][11 * 4..13 * 4], [10, 20, 30, 128, 0, 0, 0, 0], "увеличено втрое");

    let one = save(&rgba, json!({"format": "png", "frame": rgba.frames()[2].id.0, "layer": 3})).remove(0).bytes;
    assert_eq!(shots(&read(&one).unwrap())[0].chunks(4).filter(|p| p[3] > 0).count(), 2);
    let failed = |what: Value| export(&rgba, &from_value::<Export>(what).unwrap()).unwrap_err().code();
    assert_eq!(failed(json!({"format": "png", "scale": 0})), "limit");
    assert_eq!(failed(json!({"format": "png", "frame": 77})), "unknown_frame");
    assert_eq!(failed(json!({"format": "png", "layer": 77})), "unknown_layer");
    assert_eq!(failed(json!({"format": "gif", "tag": 77})), "unknown_tag");
}

#[test]
fn gif_round_trip() {
    let doc = draw(ColorMode::Rgba, json!([
        {"type": "create_layer", "name": "а"}, {"type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0], [3, 2]], "color": "#ff0000"},
        {"type": "create_frame", "duration_ms": 33, "as": "$b"}, {"type": "create_frame", "duration_ms": 33, "as": "$c"},
        {"type": "draw_path", "layer": 2, "frame": "$c", "points": [[7, 5]], "color": "#0000ff"},
        {"type": "create_tag", "name": "т", "from": "$b", "to": "$c", "direction": "reverse", "repeat": 2},
    ]));
    let gif = save(&doc, json!({"format": "gif"})).remove(0);
    assert_eq!((gif.mime, &gif.bytes[..6]), ("image/gif", &b"GIF89a"[..]));
    let back = read(&gif.bytes).unwrap();
    assert_eq!(shots(&back), shots(&doc), "пустой кадр остался пустым");
    assert_eq!(back.frames().iter().map(|f| f.duration_ms).collect::<Vec<_>>(), [100, 30, 40], "округление не копится");
    let tag = read(&save(&doc, json!({"format": "gif", "tag": doc.tags()[0].id.0})).remove(0).bytes).unwrap();
    assert_eq!(shots(&tag), [shots(&doc)[2].clone(), shots(&doc)[1].clone()], "тег задом наперёд");
}

#[test]
fn gif_with_too_many_colors_stays_close() {
    let mut e = Editor::new(Document::new("Радуга", 40, 40, ColorMode::Rgba, vec![], &Limits::default()).unwrap(), Limits::default());
    e.apply(0, &[Command::CreateLayer { name: "а".into(), index: None, parent: None, kind: yopix_core::Kind::Paint, tileset: None, alias: None }]).unwrap();
    let dots = (0..1600).map(|i| json!({"type": "draw_path", "layer": 2, "frame": 1, "points": [[i % 40, i / 40]], "color": format!("#{:02x}{:02x}80", i % 40 * 6, i / 40 * 6)}));
    for part in dots.collect::<Vec<_>>().chunks(500) {
        e.apply(e.document().revision(), &from_value::<Vec<Command>>(json!(part)).unwrap()).unwrap();
    }
    let back = read(&save(e.document(), json!({"format": "gif"})).remove(0).bytes).unwrap();
    let worst = shots(&back)[0].iter().zip(&shots(e.document())[0]).map(|(a, b)| a.abs_diff(*b)).max().unwrap();
    assert!(worst < 32, "самое большое отличие {worst}");
}

#[test]
fn sheet_and_back() {
    let doc = frog(ColorMode::Rgba);
    let files = save(&doc, json!({"format": "sheet", "columns": 2, "padding": 3, "spacing": 2}));
    let description: Value = serde_json::from_slice(&files[1].bytes).unwrap();
    assert_eq!(description["frames"].as_array().unwrap().len(), 3);
    assert_eq!(description["frames"][1]["frame"], json!({"x": 13, "y": 3, "w": 8, "h": 6}));
    assert_eq!(description["frames"][2]["duration"], 250);
    assert_eq!(description["meta"]["size"], json!({"w": 24, "h": 20}));
    assert_eq!(description["meta"]["frameTags"], json!([{"name": "Прыжок", "from": 1, "to": 2, "direction": "pingpong", "repeat": "3"}]));
    let cut = Cut { width: 8, height: 6, padding: 3, spacing: 2 };
    let back = open(&files[0].bytes, "лист.png", "Слой", Some(cut), &Limits::default()).unwrap().doc;
    assert_eq!(shots(&back), shots(&doc), "пустая клетка в конце кадром не стала");
    assert!(open(&files[0].bytes, "", "Слой", Some(Cut { width: 100, ..cut }), &Limits::default()).is_err());

    let files = save(&doc, json!({"format": "sheet", "trim": true, "extrude": 1, "scale": 2}));
    let description: Value = serde_json::from_slice(&files[1].bytes).unwrap();
    assert_eq!(description["frames"][0]["frame"], json!({"x": 1, "y": 1, "w": 6, "h": 6}));
    assert_eq!(description["frames"][0]["spriteSourceSize"], json!({"x": 2, "y": 2, "w": 6, "h": 6}));
    assert_eq!(description["frames"][0]["sourceSize"], json!({"w": 16, "h": 12}));
    let sheet = read(&files[0].bytes).unwrap();
    assert_eq!(sheet.canvas().width, 16);
    let at = |x: usize, y: usize| shots(&sheet)[0][(y * 16 + x) * 4..][..4].to_vec();
    assert_eq!((at(0, 0), at(7, 7)), (vec![255, 0, 0, 255], vec![255, 0, 0, 255]), "край повторён наружу");
}

#[test]
fn archives_are_ordinary_zip() {
    let doc = frog(ColorMode::Rgba);
    let good = yopix::save(&doc).unwrap();
    // Чужая программа читает наш файл, а мы читаем пересобранный ею.
    let mut theirs = zip::ZipArchive::new(Cursor::new(&good)).unwrap();
    for index in 0..theirs.len() {
        theirs.by_index(index).unwrap().read_to_end(&mut Vec::new()).unwrap();
    }
    assert_eq!(shots(&read(&altered(&good, "", Some)).unwrap()), shots(&doc));
    let with_comment = [&good[..good.len() - 2], &[5, 0], b"hello"].concat();
    assert_eq!(shots(&read(&with_comment).unwrap()), shots(&doc), "комментарий в конце");
}

#[test]
fn sequence_and_bundle() {
    let doc = frog(ColorMode::Rgba);
    let zipped = save(&doc, json!({"format": "sequence", "tag": doc.tags()[0].id.0})).remove(0).bytes;
    let mut archive = zip::ZipArchive::new(Cursor::new(&zipped[..])).unwrap();
    assert_eq!(archive.len(), 2);
    let mut second = Vec::new();
    archive.by_name("Жаба- прыг-скок-002.png").unwrap().read_to_end(&mut second).unwrap();
    assert_eq!(shots(&read(&second).unwrap())[0], shots(&doc)[2]);
    let both = yopix_files::export::bundle(save(&doc, json!({"format": "sheet"}))).unwrap();
    assert_eq!(both.name, "Жаба- прыг-скок.zip");
    assert_eq!(read(&both.bytes).unwrap_err().code(), "broken_file", "ZIP, но не проект");
}

#[test]
fn colors_become_a_palette() {
    let doc = read(&save(&frog(ColorMode::Rgba), json!({"format": "png"}))[0].bytes).unwrap();
    assert_eq!(doc.palette(), [[255, 0, 0, 255]]);
}

/// Набор 2 из двух тайлов 2×2 и карта на слое 5; обычный слой 8 под ней.
fn town(mode: ColorMode) -> Document {
    draw(mode, json!([
        {"type": "create_tileset", "name": "Город", "width": 2, "height": 2},
        {"type": "add_tile", "tileset": 2, "rows": ["rb", ".b"], "legend": {"r": 1, "b": 2}},
        {"type": "add_tile", "tileset": 2, "rows": ["bb", "bb"], "legend": {"b": 2}},
        {"type": "create_layer", "name": "Земля", "kind": "tilemap", "tileset": 2},
        {"type": "place_tiles", "layer": 5, "frame": 1, "x": 0, "y": 0, "rows": [[2, 1, {"tile": 1, "flip_x": true, "turn": true}], [0, 0, {"tile": 2, "flip_y": true}]]},
        {"type": "create_slice", "name": "Ноги", "x": 2, "y": 1, "width": 4, "height": 5, "center": [1, 1, 2, 3], "pivot": [2, 5]},
    ]))
}

#[test]
fn maps_and_slices_round_trip() {
    for mode in [ColorMode::Rgba, ColorMode::Indexed { transparent: 0 }] {
        let doc = town(mode);
        let bytes = yopix::save(&doc).unwrap();
        let back = read(&bytes).unwrap();
        assert_eq!((back.structure(), back.contents(), shots(&back)), (doc.structure(), doc.contents(), shots(&doc)));
        let spoil = |change: &dyn Fn(&mut Value)| {
            let broken = altered(&bytes, "document.json", |content| {
                let mut json: Value = serde_json::from_slice(&content).unwrap();
                change(&mut json["document"]);
                Some(serde_json::to_vec(&json).unwrap())
            });
            read(&broken).unwrap_err().code()
        };
        assert_eq!(spoil(&|doc| doc["tilesets"][0]["width"] = json!(3)), "broken_document");
        assert_eq!(spoil(&|doc| doc["tilesets"][0]["tiles"][0]["id"] = json!(9)), "broken_document");
        assert_eq!(spoil(&|doc| doc["layers"][0]["tileset"] = json!(null)), "broken_document");
        assert_eq!(spoil(&|doc| doc["slices"][0]["center"] = json!([0, 0, 90, 1])), "broken_document");
        let map = doc.contents().iter().find(|(_, data)| data.tile.is_some()).unwrap().0 .0;
        let stray = altered(&bytes, &format!("pixels/{map}.map"), |mut cells| { cells[0] = 77; Some(cells) });
        assert_eq!(read(&stray).unwrap_err().code(), "broken_document");
    }
}

#[test]
fn tiles_for_tiled() {
    let doc = town(ColorMode::Rgba);
    let files = save(&doc, json!({"format": "tileset", "columns": 1, "extrude": 1, "spacing": 1, "scale": 2}));
    assert_eq!(files.iter().map(|f| f.name.as_str()).collect::<Vec<_>>(), ["Жаба- прыг-скок-tiles.png", "Жаба- прыг-скок-tiles.tsj"]);
    let set: Value = serde_json::from_slice(&files[1].bytes).unwrap();
    assert_eq!((&set["tilewidth"], &set["tilecount"], &set["columns"], &set["margin"], &set["spacing"], &set["imagewidth"], &set["imageheight"]), (&json!(4), &json!(2), &json!(1), &json!(1), &json!(3), &json!(6), &json!(13)));
    let files = save(&doc, json!({"format": "tilemap"}));
    let map: Value = serde_json::from_slice(&files[0].bytes).unwrap();
    assert_eq!((&map["width"], &map["height"], &map["tilewidth"]), (&json!(4), &json!(3), &json!(2)));
    assert_eq!(map["layers"][0]["data"], json!([2, 1, 0x8000_0000u32 + 0x2000_0000 + 1, 0, 0, 0, 0x4000_0000 + 2, 0, 0, 0, 0, 0]));
    assert_eq!((&map["tilesets"][0]["firstgid"], map["tilesets"][0]["image"].as_str().unwrap()), (&json!(1), files[1].name.as_str()));
    assert_eq!(export(&frog(ColorMode::Rgba), &from_value(json!({"format": "tilemap"})).unwrap()).unwrap_err().code(), "not_map");
    assert_eq!(export(&frog(ColorMode::Rgba), &from_value(json!({"format": "tileset"})).unwrap()).unwrap_err().code(), "empty_tileset");
}

#[test]
fn dense_sheet_keeps_every_frame() {
    let doc = frog(ColorMode::Rgba);
    let files = save(&doc, json!({"format": "sheet", "layout": "packed", "extrude": 1, "spacing": 1, "padding": 2}));
    let description: Value = serde_json::from_slice(&files[1].bytes).unwrap();
    let sheet = read(&files[0].bytes).unwrap();
    let (pixels, width) = (&shots(&sheet)[0], sheet.canvas().width as usize);
    for (index, frame) in description["frames"].as_array().unwrap().iter().enumerate() {
        let number = |part: &str, name: &str| frame[part][name].as_u64().unwrap() as usize;
        // Кадр, собранный обратно по описанию, совпадает с исходным.
        let mut back = vec![0; 8 * 6 * 4];
        for (row, column) in (0..number("frame", "h")).flat_map(|row| (0..number("frame", "w")).map(move |column| (row, column))) {
            let from = ((number("frame", "y") + row) * width + number("frame", "x") + column) * 4;
            let to = ((number("spriteSourceSize", "y") + row) * 8 + number("spriteSourceSize", "x") + column) * 4;
            back[to..to + 4].copy_from_slice(&pixels[from..from + 4]);
        }
        assert_eq!(back, shots(&doc)[index], "кадр {index}");
    }
    assert_eq!(description["frames"][0]["frame"], description["frames"][1]["frame"], "одинаковые кадры лежат один раз");
    assert_eq!(save(&doc, json!({"format": "sheet", "layout": "packed", "extrude": 1, "spacing": 1, "padding": 2}))[0].bytes, files[0].bytes);
}

#[test]
fn sheet_tells_about_slices() {
    let doc = town(ColorMode::Rgba);
    let id = doc.slices()[0].id.0;
    let files = save(&doc, json!({"format": "sheet", "scale": 2, "pivot": id}));
    let description: Value = serde_json::from_slice(&files[1].bytes).unwrap();
    assert_eq!(description["frames"][0]["pivot"], json!({"x": 0.5, "y": 1.0}));
    assert_eq!(description["meta"]["slices"], json!([{"name": "Ноги", "keys": [{"frame": 0, "bounds": {"x": 4, "y": 2, "w": 8, "h": 10}, "center": {"x": 2, "y": 2, "w": 4, "h": 6}, "pivot": {"x": 4, "y": 10}}]}]));
}
