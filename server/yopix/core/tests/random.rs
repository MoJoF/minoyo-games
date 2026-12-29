//! Тысячи случайных пакетов: документ всегда цел, сорванный пакет ничего не меняет, отмена и повтор возвращают всё точно.

use serde_json::{from_value, json, Value};
use yopix_core::{compose, ColorMode, Document, Editor, Limits};

/// Простой генератор случайных чисел: одно зерно всегда даёт одну и ту же последовательность.
struct Dice(u64);

impl Dice {
    fn roll(&mut self, sides: u64) -> u64 {
        self.0 = self.0.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
        (self.0 >> 33) % sides
    }

    fn near(&mut self) -> i64 {
        self.roll(24) as i64 - 6
    }

    fn color(&mut self) -> Value {
        match self.roll(4) {
            0 => json!("#00000000"),
            n => json!(n),
        }
    }

    fn pick(&mut self, ids: &[u32]) -> u32 {
        // Изредка номер, которого нет: пакет должен сорваться и откатиться.
        if ids.is_empty() || self.roll(25) == 0 { 99_999 } else { ids[self.roll(ids.len() as u64) as usize] }
    }

    fn command(&mut self, doc: &Document) -> Value {
        let layer = self.pick(&doc.layers().iter().map(|l| l.id.0).collect::<Vec<_>>());
        let frames: Vec<_> = doc.frames().iter().map(|f| f.id.0).collect();
        let (frame, to) = (self.pick(&frames), self.pick(&frames));
        let ink = if self.roll(2) == 0 { "over" } else { "replace" };
        match self.roll(40) {
            0 => json!({"type": "create_layer", "name": "Слой", "index": 0}),
            1 => json!({"type": "create_frame"}),
            2 => json!({"type": "delete_layer", "layer": layer}),
            3 => json!({"type": "delete_frame", "frame": frame}),
            4 => json!({"type": "set_layer", "layer": layer, "opacity": self.roll(256), "locked": self.roll(8) == 0, "visible": self.roll(4) > 0}),
            5 => json!({"type": "move_layer", "layer": layer, "index": self.roll(3)}),
            6 => json!({"type": "move_frame", "frame": frame, "index": self.roll(3)}),
            7 | 8 => json!({"type": "set_cel", "layer": layer, "frame": frame, "x": self.near(), "opacity": self.roll(256)}),
            9 => json!({"type": "delete_cel", "layer": layer, "frame": frame}),
            10 | 11 => json!({"type": "link_cel", "layer": layer, "frame": frame, "to": to}),
            12 => json!({"type": "unlink_cel", "layer": layer, "frame": frame}),
            13 => json!({"type": "set_palette", "colors": (0..3 + self.roll(3)).map(|_| format!("#{:08x}", self.roll(1 << 31))).collect::<Vec<_>>()}),
            14 | 15 => json!({"type": "draw_rectangle", "layer": layer, "frame": frame, "x": self.near(), "y": self.near(), "width": 1 + self.roll(9),
                "height": 1 + self.roll(9), "filled": self.roll(2) == 0, "color": self.color(), "ink": ink}),
            16 => json!({"type": "draw_ellipse", "layer": layer, "frame": frame, "x": self.near(), "y": self.near(), "width": 1 + self.roll(9),
                "height": 1 + self.roll(9), "filled": self.roll(2) == 0, "color": self.color(), "ink": ink}),
            17 => json!({"type": "fill_area", "layer": layer, "frame": frame, "x": self.near(), "y": self.near(), "color": self.color(), "ink": ink,
                "contiguous": self.roll(2) == 0, "all_layers": self.roll(2) == 0, "tolerance": self.roll(100)}),
            18 => json!({"type": "draw_rows", "layer": layer, "frame": frame, "x": self.near(), "y": self.near(), "rows": ["ab.", ".ba"],
                "legend": {"a": self.color(), "b": self.color()}, "ink": ink}),
            19 => json!({"type": "replace_color", "from": self.color(), "to": self.color(), "layer": if self.roll(2) == 0 { json!(layer) } else { json!(null) }}),
            20 => json!({"type": "select", "area": {"shape": "rectangle", "x": self.near(), "y": self.near(), "width": 1 + self.roll(9), "height": 1 + self.roll(9)}}),
            21 => json!({"type": "select", "area": {"shape": "invert"}}),
            22 => json!({"type": "mirror", "x": self.near(), "y": if self.roll(2) == 0 { json!(self.near()) } else { json!(null) }}),
            23 | 24 => json!({"type": "transform", "layer": layer, "frame": frame, "copy": self.roll(3) == 0, "place": {"dx": self.near(), "dy": self.near(),
                "flip_x": self.roll(2) == 0, "angle": self.roll(12) * 30, "smooth": self.roll(2) == 0, "width": if self.roll(3) == 0 { json!(1 + self.roll(9)) } else { json!(null) }}}),
            25 => json!({"type": "resize_canvas", "width": 8 + self.roll(8), "height": 8 + self.roll(8), "x": self.near(), "y": self.near()}),
            26 if self.roll(3) == 0 => json!({"type": "scale_sprite", "width": 6 + self.roll(10), "height": 6 + self.roll(10)}),
            28 => json!({"type": "duplicate_layer", "layer": layer}),
            29 => json!({"type": "duplicate_frame", "frame": frame, "link": self.roll(2) == 0}),
            30 => json!({"type": "merge_layer_down", "layer": layer}),
            31 | 32 => json!({"type": "copy_cel", "layer": layer, "frame": frame, "to_frame": to, "move": self.roll(2) == 0}),
            33 => json!({"type": "create_tag", "name": "Шаг", "from": frame, "to": to, "direction": "ping_pong"}),
            34 => json!({"type": "delete_tag", "tag": doc.tags().first().map_or(1, |t| t.id.0)}),
            35 => json!({"type": "set_tag", "tag": doc.tags().first().map_or(1, |t| t.id.0), "to": to}),
            27 => json!({"type": "fill", "layer": layer, "frame": frame, "color": self.color(), "ink": ink}),
            _ => json!({"type": "draw_path", "size": 1 + self.roll(4), "brush": if self.roll(2) == 0 { "round" } else { "square" }, "layer": layer, "frame": frame, "points": (0..1 + self.roll(5)).map(|_| [self.near(), self.near()]).collect::<Vec<_>>(),
                "closed": self.roll(2) == 0, "color": self.color(), "ink": ink}),
        }
    }
}

/// Всё, что видно снаружи, кроме версии: слои, кадры, палитра, содержимое и картинка каждого кадра.
fn portrait(doc: &Document) -> String {
    let cels: Vec<_> = doc.layers().iter().flat_map(|l| doc.frames().iter().map(move |f| doc.cel(l.id, f.id))).collect();
    let pictures: Vec<_> = doc.frames().iter().map(|f| compose(doc, f.id, doc.canvas()).unwrap()).collect();
    format!("{:?} {:?} {:?} {:?} {cels:?} {pictures:?}", doc.tags(), doc.layers(), doc.frames(), doc.palette())
}

fn play(seed: u64, mode: ColorMode) -> (usize, usize) {
    let limits = Limits { layers: 5, frames: 5, ..Limits::default() };
    let palette = vec![[0; 4], [255, 0, 0, 255], [0, 80, 255, 90], [9, 9, 9, 255]];
    let mut e = Editor::new(Document::new("Проба", 12, 10, mode, palette, &limits).unwrap(), limits);
    let mut dice = Dice(seed);
    let mut states = vec![portrait(e.document())];
    let mut failed = 0;
    e.apply(0, &from_value::<Vec<_>>(json!([{"type": "create_layer", "name": "Первый"}])).unwrap()).unwrap();
    states.push(portrait(e.document()));

    for _ in 0..160 {
        let batch: Vec<Value> = (0..1 + dice.roll(4)).map(|_| dice.command(e.document())).collect();
        let commands: Vec<_> = from_value(json!(batch)).unwrap();
        let (revision, before) = (e.document().revision(), states.last().unwrap().clone());
        let promised = e.dry_run(revision, &commands);
        assert_eq!(portrait(e.document()), before, "проверка изменила документ: {batch:?}");
        let result = e.apply(revision, &commands);
        assert_eq!(promised, result.as_ref().map(|_| ()).map_err(Clone::clone));
        e.document().check().unwrap_or_else(|broken| panic!("{broken}: {batch:?}"));
        let after = portrait(e.document());
        match result {
            Ok(done) if done.revision > revision => states.push(after),
            Ok(_) => assert_eq!(after, before, "изменение прошло мимо истории: {batch:?}"),
            Err(_) => {
                assert_eq!(after, before, "сорванный пакет оставил след: {batch:?}");
                failed += 1;
            }
        }
    }

    for _ in 0..2 {
        for state in states.iter().rev().skip(1) {
            e.undo(e.document().revision()).unwrap();
            assert_eq!(&portrait(e.document()), state);
            e.document().check().unwrap();
        }
        assert_eq!(e.steps(), (0, states.len() - 1));
        for state in states.iter().skip(1) {
            e.redo(e.document().revision()).unwrap();
            assert_eq!(&portrait(e.document()), state);
        }
    }
    (states.len(), failed)
}

#[test]
fn random_batches_keep_document_whole() {
    let (mut done, mut failed) = (0, 0);
    for seed in 0..40 {
        for mode in [ColorMode::Rgba, ColorMode::Indexed { transparent: 0 }] {
            let (d, f) = play(seed, mode);
            done += d;
            failed += f;
        }
    }
    assert!(done > 2000 && failed > 500, "проверка почти ничего не проверила: {done} удачных, {failed} сорванных");
}
