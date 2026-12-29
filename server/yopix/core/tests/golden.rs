//! Образцы: пакеты команд и отпечатки картинок. Те же образцы проверяет yopix/tests/core.test.js на core.wasm,
//! поэтому сервер и браузер не могут незаметно разойтись.
//!
//! Новый образец: добавить в golden.json с пустым "frames" и запустить UPDATE_GOLDEN=1 cargo test --test golden.

use serde_json::{from_value, json, Value};
use yopix_core::{compose, Command, Document, Editor, Hex, Limits};

const FILE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/golden.json");

/// Отпечаток FNV-1a: такой же легко посчитать в браузере.
fn print(bytes: &[u8]) -> String {
    let hash = bytes.iter().fold(0x811c_9dc5_u32, |hash, &byte| (hash ^ u32::from(byte)).wrapping_mul(0x0100_0193));
    format!("{hash:08x}")
}

fn play(case: &Value) -> Vec<String> {
    let new = &case["document"];
    let side = |name: &str| new[name].as_u64().unwrap() as u32;
    let palette: Vec<Hex> = from_value(new["palette"].clone()).unwrap();
    let palette = palette.iter().map(|hex| hex.0).collect();
    let doc = Document::new("Образец", side("width"), side("height"), from_value(new["mode"].clone()).unwrap(), palette, &Limits::default()).unwrap();
    let mut editor = Editor::new(doc, Limits::default());
    let first = json!([{"type": "create_layer", "name": "Слой"}]);
    for batch in std::iter::once(&first).chain(case["batches"].as_array().unwrap()) {
        let commands: Vec<Command> = from_value(batch.clone()).unwrap();
        editor.apply(editor.document().revision(), &commands).unwrap_or_else(|e| panic!("{}: {e}", case["name"]));
    }
    editor.document().check().unwrap();
    editor.document().frames().iter().map(|f| print(&compose(editor.document(), f.id, editor.document().canvas()).unwrap())).collect()
}

#[test]
fn pictures_match_samples() {
    let mut cases: Vec<Value> = serde_json::from_str(&std::fs::read_to_string(FILE).unwrap()).unwrap();
    let update = std::env::var_os("UPDATE_GOLDEN").is_some();
    for case in &mut cases {
        let frames = json!(play(case));
        if update {
            case["frames"] = frames;
        } else {
            assert_eq!(case["frames"], frames, "{}", case["name"]);
        }
    }
    if update {
        let lines: Vec<String> = cases.iter().map(|case| format!("  {case}")).collect();
        std::fs::write(FILE, format!("[\n{}\n]\n", lines.join(",\n"))).unwrap();
    }
}
