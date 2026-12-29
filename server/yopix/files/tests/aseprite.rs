//! Файлы Aseprite: чтение сверяется с двумя чужими читалками, запись ими же и нашей.

use aseprite::{AsepriteFile, CelKind, LayerKind, TilesetData};
use yopix_core::{compose_final, ColorMode, Command, Document, Editor, Kind, Limits, Rgba};
use yopix_files::aseprite::{read, write, Lost};
use yopix_files::FileError;

/// Настоящие файлы из папки `aseprite`.
fn samples() -> Vec<(String, Vec<u8>)> {
    let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/aseprite");
    let mut files: Vec<_> = std::fs::read_dir(folder).unwrap().map(|entry| entry.unwrap().path()).filter(|path| path.extension().is_some_and(|e| e == "aseprite")).collect();
    files.sort();
    assert!(files.len() >= 13);
    files.into_iter().map(|path| (path.file_name().unwrap().to_string_lossy().into_owned(), std::fs::read(&path).unwrap())).collect()
}

fn sample(name: &str) -> (Document, Vec<Lost>) {
    let bytes = samples().into_iter().find(|(file, _)| file == &format!("{name}.aseprite")).unwrap().1;
    read(&bytes, name, &Limits::default()).unwrap()
}

/// Самое большое расхождение каналов; у полностью прозрачных цвет не важен.
fn distance(ours: &[u8], theirs: &[u8]) -> u8 {
    assert_eq!(ours.len(), theirs.len());
    let apart = |(a, b): (&Rgba, &Rgba)| if a[3] == 0 && b[3] == 0 { 0 } else { (0..4).map(|i| a[i].abs_diff(b[i])).max().unwrap_or(0) };
    ours.as_chunks::<4>().0.iter().zip(theirs.as_chunks::<4>().0).map(apart).max().unwrap_or(0)
}

/// Кадры, нарисованные `asefile`, против наших. Группы у него непрозрачности не имеют, а образцы он рисует.
fn same_picture(name: &str, doc: &Document, bytes: &[u8]) {
    let other = asefile::AsepriteFile::read(bytes).unwrap_or_else(|e| panic!("{name}: {e}"));
    assert_eq!((other.width() as u32, other.height() as u32, other.num_frames() as usize), (doc.canvas().width, doc.canvas().height, doc.frames().len()), "{name}");
    for (index, frame) in doc.frames().iter().enumerate() {
        let theirs = other.frame(index as u32);
        assert_eq!(theirs.duration(), frame.duration_ms, "{name}");
        let apart = distance(&compose_final(doc, frame.id, doc.canvas()).unwrap(), theirs.image().as_raw());
        assert!(apart <= 1, "{name}, кадр {index}: цвета расходятся на {apart}");
    }
}

/// Строение против `aseprite-io`: слои, содержимое, теги, области, палитра и тайлы.
fn same_structure(name: &str, doc: &Document, bytes: &[u8]) {
    let other = AsepriteFile::from_reader(bytes).unwrap_or_else(|e| panic!("{name}: {e}"));
    let named = |id| doc.layers().iter().find(|l| l.id == id).unwrap();
    assert_eq!(other.layers().len(), doc.layers().len(), "{name}");
    for theirs in other.layers() {
        // Имена в примерах у слоёв одной группы не повторяются.
        let parent = theirs.parent.map(|at| other.layers()[at].name.as_str());
        let ours = doc.layers().iter().find(|l| l.name == theirs.name && l.parent.map(|p| named(p).name.as_str()) == parent).unwrap_or_else(|| panic!("{name}: нет слоя {}", theirs.name));
        // Без флага в заголовке непрозрачность группы не действует, а в поле стоит что придётся.
        let opacity = if theirs.kind == LayerKind::Group && other.flags() & 2 == 0 { 255 } else { theirs.opacity };
        assert_eq!((ours.visible, ours.locked, ours.opacity), (theirs.visible, !theirs.editable, opacity), "{name}");
        assert_eq!(format!("{:?}", ours.blend), format!("{:?}", theirs.blend_mode), "{name}");
        let kind = match theirs.kind { LayerKind::Group => Kind::Group, LayerKind::Tilemap { .. } => Kind::Tilemap, _ if theirs.reference_layer => Kind::Reference, _ => Kind::Paint };
        assert_eq!(ours.kind, kind, "{name}");
    }
    for (at, theirs) in other.layers().iter().enumerate() {
        let Some(layer) = other.layer_ref(at) else { continue };
        for (index, frame) in doc.frames().iter().enumerate() {
            let parent = theirs.parent.map(|at| other.layers()[at].name.as_str());
            let ours = doc.layers().iter().find(|l| l.name == theirs.name && l.parent.map(|p| named(p).name.as_str()) == parent).unwrap();
            let Some(cel) = other.resolve_cel(layer, index) else { assert!(doc.cel(ours.id, frame.id).is_none(), "{name}"); continue };
            let (_, content) = doc.cel(ours.id, frame.id).unwrap_or_else(|| panic!("{name}: пусто в кадре {index}"));
            let (place, size) = match &cel.kind {
                CelKind::Raw { pixels, x, y } | CelKind::Compressed { pixels, x, y, .. } => ((*x, *y), (pixels.width, pixels.height)),
                CelKind::Tilemap { width, height, x, y, .. } => ((*x, *y), (*width, *height)),
                other => panic!("{other:?}"),
            };
            assert_eq!((content.x, content.y, content.opacity), (place.0.into(), place.1.into(), cel.opacity), "{name}");
            assert_eq!((content.pixels.width(), content.pixels.height()), (size.0.into(), size.1.into()), "{name}");
        }
    }
    let tags: Vec<_> = doc.tags().iter().map(|tag| (tag.name.clone(), doc.structure().span(tag), tag.repeat)).collect();
    assert_eq!(tags, other.tags().iter().map(|t| (t.name.clone(), (t.from_frame, t.to_frame), t.repeat)).collect::<Vec<_>>(), "{name}");
    for (ours, theirs) in doc.slices().iter().zip(other.slices()) {
        let key = &theirs.keys[0];
        assert_eq!((&ours.name, ours.x, ours.y, ours.width, ours.height), (&theirs.name, key.x, key.y, key.width, key.height), "{name}");
        assert_eq!(ours.center, key.nine_patch.as_ref().map(|c| [c.center_x as u32, c.center_y as u32, c.center_width, c.center_height]), "{name}");
        assert_eq!(ours.pivot, key.pivot.map(|(x, y)| [x, y]), "{name}");
    }
    assert_eq!(doc.slices().len(), other.slices().len(), "{name}");
    // Непрозрачность цветов он теряет: читает поверх палитры ещё и её старый вид.
    let palette: Vec<_> = other.palette().iter().map(|c| [c.r, c.g, c.b]).collect();
    assert_eq!(doc.palette().iter().take(palette.len()).map(|c| [c[0], c[1], c[2]]).collect::<Vec<_>>(), palette, "{name}");
    for (ours, theirs) in doc.tilesets().iter().zip(other.tilesets()) {
        // Безымянному набору мы даём имя: в YoPix пустых имён не бывает.
        assert!(theirs.name.is_empty() || ours.name == theirs.name, "{name}");
        assert_eq!((ours.size(), ours.tiles.len() as u32 + 1), ((theirs.tile_width.into(), theirs.tile_height.into()), theirs.tile_count), "{name}");
        assert!(matches!(theirs.data, TilesetData::Embedded { .. }));
    }
}

#[test]
fn reads_like_others() {
    for (name, bytes) in samples() {
        let (doc, _) = read(&bytes, &name, &Limits::default()).unwrap_or_else(|e| panic!("{name}: {e}"));
        assert_eq!(doc.name(), name.trim_end_matches(".aseprite"));
        same_structure(&name, &doc, &bytes);
        same_picture(&name, &doc, &bytes);
    }
}

/// Записанное нами читают чужие программы и мы сами, и видят в нём то же самое.
#[test]
fn writes_for_others() {
    for (name, bytes) in samples() {
        let (doc, _) = read(&bytes, &name, &Limits::default()).unwrap();
        let written = write(&doc).unwrap();
        same_structure(&name, &doc, &written);
        same_picture(&name, &doc, &written);
        let (again, lost) = read(&written, &name, &Limits::default()).unwrap();
        assert_eq!(lost, [], "{name}");
        same_document(&doc, &again);
    }
}

/// Номера внутри документов могут отличаться, всё остальное нет.
fn same_document(a: &Document, b: &Document) {
    let layers = |d: &Document| d.layers().iter().map(|l| (l.name.clone(), l.visible, l.locked, l.opacity, l.blend, l.kind, l.parent.map(|p| d.layers().iter().position(|o| o.id == p)))).collect::<Vec<_>>();
    assert_eq!(layers(a), layers(b));
    assert_eq!((a.mode(), a.palette(), a.canvas()), (b.mode(), b.palette(), b.canvas()));
    let frames = |d: &Document| d.frames().iter().map(|f| f.duration_ms).collect::<Vec<_>>();
    assert_eq!(frames(a), frames(b));
    let tags = |d: &Document| d.tags().iter().map(|t| (t.name.clone(), d.structure().span(t), t.direction, t.repeat)).collect::<Vec<_>>();
    assert_eq!(tags(a), tags(b));
    let slices = |d: &Document| d.slices().iter().map(|s| (s.name.clone(), s.x, s.y, s.width, s.height, s.center, s.pivot)).collect::<Vec<_>>();
    assert_eq!(slices(a), slices(b));
    // Содержимое и то, какие кадры делят его между собой.
    let grid = |d: &Document| d.layers().iter().map(|l| {
        let mut seen = Vec::new();
        d.frames().iter().map(|f| d.cel(l.id, f.id).map(|(id, data)| {
            if !seen.contains(&id) { seen.push(id); }
            (seen.iter().position(|s| *s == id), data.x, data.y, data.opacity, data.tile, if data.tile.is_none() { data.pixels.bytes().to_vec() } else { Vec::new() })
        })).collect::<Vec<_>>()
    }).collect::<Vec<_>>();
    assert_eq!(grid(a), grid(b));
    for (x, y) in a.frames().iter().zip(b.frames()) {
        assert_eq!(compose_final(a, x.id, a.canvas()).unwrap(), compose_final(b, y.id, b.canvas()).unwrap());
    }
}

/// Фон в индексном режиме непрозрачен весь: и там, где стоит прозрачный номер.
#[test]
fn background_keeps_transparent_color() {
    let (doc, _) = sample("slices");
    let picture = compose_final(&doc, doc.frames()[0].id, doc.canvas()).unwrap();
    assert!(picture.as_chunks::<4>().0.iter().all(|color| color[3] == 255));
    assert_eq!(doc.mode(), ColorMode::Indexed { transparent: 0 });
    // Цвет под номером 0 получил непрозрачного двойника.
    assert!(doc.palette()[1..].contains(&doc.palette()[0]));
}

/// Рисунок со всем, что умеет YoPix, без потерь проходит туда и обратно.
#[test]
fn round_trip_of_ours() {
    for mode in [ColorMode::Rgba, ColorMode::Grayscale, ColorMode::Indexed { transparent: 2 }] {
        let doc = Document::new("Уровень", 32, 24, mode, vec![[10, 10, 10, 255], [200, 200, 200, 255], [0, 0, 0, 0]], &Limits::default()).unwrap();
        let mut editor = Editor::new(doc, Limits::default());
        let commands: Vec<Command> = serde_json::from_value(serde_json::json!([
            { "type": "create_layer", "name": "Фон", "as": "$back" },
            { "type": "create_layer", "name": "Герой", "kind": "group", "as": "$hero" },
            { "type": "create_layer", "name": "Тело", "parent": "$hero", "as": "$body" },
            { "type": "create_layer", "name": "Эскиз", "kind": "reference", "as": "$sketch" },
            { "type": "set_layer", "layer": "$hero", "opacity": 128, "blend": "multiply" },
            { "type": "create_frame", "duration_ms": 250, "as": "$second" },
            { "type": "create_tileset", "name": "Земля", "width": 8, "height": 8, "as": "$ground" },
            { "type": "add_tile", "tileset": "$ground", "rows": ["dddddd", "d", "d", "", "dd"], "legend": { "d": "#0a0a0a" } },
            { "type": "add_tile", "tileset": "$ground", "rows": ["", "ll"], "legend": { "l": "#c8c8c8" } },
            { "type": "create_layer", "name": "Карта", "kind": "tilemap", "tileset": "$ground", "as": "$map" },
            { "type": "draw_rectangle", "layer": "$back", "frame": 1, "x": 0, "y": 0, "width": 32, "height": 24, "color": "#c8c8c8", "filled": true },
            { "type": "draw_path", "layer": "$body", "frame": 1, "points": [[3, 3], [20, 14]], "color": "#0a0a0a" },
            { "type": "draw_path", "layer": "$sketch", "frame": 1, "points": [[1, 1]], "color": "#0a0a0a" },
            { "type": "place_tiles", "layer": "$map", "frame": "$second", "x": 0, "y": 0,
              "rows": [[1, { "tile": 1, "flip_x": true }, { "tile": 1, "turn": true }], [{ "tile": 1, "flip_y": true, "turn": true }, 0, 2]] },
            { "type": "create_tag", "name": "Шаг", "from": 1, "to": "$second", "direction": "ping_pong", "repeat": 3 },
            { "type": "create_slice", "name": "Рамка", "x": 2, "y": 2, "width": 12, "height": 12, "center": [3, 3, 4, 4], "pivot": [6, 11] },
            { "type": "link_cel", "layer": "$back", "frame": 1, "to": "$second" },
        ])).unwrap_or_else(|e| panic!("{e}"));
        editor.apply(editor.document().revision(), &commands).unwrap_or_else(|e| panic!("{e:?}"));
        let doc = editor.document();
        let written = write(doc).unwrap();
        let (again, lost) = read(&written, "Уровень.aseprite", &Limits::default()).unwrap();
        assert_eq!(lost, []);
        same_document(doc, &again);
        same_structure("наш", doc, &written);
    }
}

#[test]
fn tells_what_is_lost() {
    assert_eq!(sample("slices-moving").1, [Lost::UserData, Lost::MovingSlices]);
    assert!(sample("file-tests-props").1.contains(&Lost::UserData));
    assert_eq!(sample("link").1, []);
}

/// Обрезанные и испорченные файлы дают ошибку или другой рисунок, но не роняют программу и не занимают память.
#[test]
fn survives_damage() {
    let limits = Limits { pixel_bytes: 1 << 20, ..Limits::default() };
    for (name, bytes) in samples() {
        for length in (0..bytes.len()).step_by(3) {
            assert!(read(&bytes[..length], &name, &limits).is_err(), "{name}: {length}");
        }
        for at in 0..bytes.len() {
            for value in [0, 0xff, bytes[at] ^ 1, bytes[at] ^ 0x80] {
                let mut damaged = bytes.clone();
                damaged[at] = value;
                if let Ok((doc, _)) = read(&damaged, &name, &limits) {
                    doc.check().unwrap();
                }
            }
        }
    }
    assert!(matches!(read(&[0; 200], "", &limits), Err(FileError::UnknownFormat)));
}
