//! Программа `yopix` целиком: запускаем и смотрим на файлы.

use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Output, Stdio};

use serde_json::{json, Value};

/// Своя пустая папка на каждую проверку.
struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Self {
        let path = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(format!("cli-{name}-{}", std::process::id()));
        std::fs::create_dir_all(&path).unwrap();
        Folder(path)
    }

    fn run_with(&self, args: &[&str], input: &str) -> Output {
        let mut child = Command::new(env!("CARGO_BIN_EXE_yopix")).args(args).current_dir(&self.0)
            .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().unwrap();
        // Программа могла закончить, не дочитав вход: это не ошибка проверки.
        let _ = child.stdin.take().unwrap().write_all(input.as_bytes());
        child.wait_with_output().unwrap()
    }

    fn run(&self, args: &[&str]) -> String {
        let output = self.run_with(args, "");
        assert!(output.status.success(), "{args:?}: {}", String::from_utf8_lossy(&output.stderr));
        String::from_utf8(output.stdout).unwrap()
    }

    fn info(&self, file: &str) -> Value {
        serde_json::from_str(&self.run(&["info", file])).unwrap()
    }

    fn refuses(&self, args: &[&str]) -> String {
        let output = self.run_with(args, "[]");
        assert_eq!(output.status.code(), Some(1), "{args:?}");
        String::from_utf8(output.stderr).unwrap()
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        std::fs::remove_dir_all(&self.0).unwrap();
    }
}

#[test]
fn draws_and_converts() {
    let folder = Folder::new("draw");
    folder.run(&["new", "Герой.yopix", "16x12"]);
    let commands = json!([
        { "type": "create_frame", "duration_ms": 80, "as": "$b" },
        { "type": "draw_rectangle", "layer": 2, "frame": 1, "x": 2, "y": 2, "width": 5, "height": 5, "color": "#ff0000" },
        { "type": "draw_rectangle", "layer": 2, "frame": "$b", "x": 4, "y": 2, "width": 5, "height": 5, "color": "#ff0000" },
        { "type": "create_tag", "name": "Шаг", "from": 1, "to": "$b" },
    ]);
    let done = folder.run_with(&["apply", "Герой.yopix", "-"], &commands.to_string());
    assert!(done.status.success(), "{}", String::from_utf8_lossy(&done.stderr));
    let info = folder.info("Герой.yopix");
    assert_eq!((&info["name"], &info["width"], &info["revision"]), (&json!("Герой"), &json!(16), &json!(2)));

    folder.run(&["export", "Герой.yopix", "hero.aseprite"]);
    let again = folder.info("hero.aseprite");
    assert_eq!(again["tags"][0]["name"], "Шаг");
    assert_eq!(again["frames"].as_array().unwrap().len(), 2);
    folder.run(&["export", "hero.aseprite", "hero.gif", "tag=Шаг", "scale=2"]);
    assert_eq!(folder.info("hero.gif")["width"], 32);
    folder.run(&["export", "Герой.yopix", "one.png", "layer=Слой 1"]);
    assert_eq!(folder.info("one.png")["frames"].as_array().unwrap().len(), 1);
    // Лист это картинка и описание, поэтому сохраняется в папку.
    let made = folder.run(&["export", "Герой.yopix", "sheet", "format=sheet", "columns=1"]);
    assert_eq!(made.lines().count(), 2);
    assert_eq!(folder.info("sheet/Герой.png")["height"], 24);
}

#[test]
fn indexed_picture() {
    let folder = Folder::new("indexed");
    folder.run(&["new", "a.yopix", "8x8", r#"mode={"indexed":{"transparent":0}}"#, r##"palette=["#000000","#ff0000"]"##]);
    let info = folder.info("a.yopix");
    assert_eq!((&info["mode"], info["palette"].as_array().unwrap().len()), (&json!({ "indexed": { "transparent": 0 } }), 2));
}

#[test]
fn refuses_and_keeps_files() {
    let folder = Folder::new("refuse");
    folder.run(&["new", "a.yopix", "8x8"]);
    let before = std::fs::read(folder.0.join("a.yopix")).unwrap();
    assert!(folder.refuses(&["new", "a.yopix", "8x8"]).contains("уже есть"));
    folder.refuses(&["new", "b.yopix", "0x8"]);
    folder.refuses(&["new", "b.yopix", "8"]);
    folder.refuses(&["info", "нет.yopix"]);
    folder.refuses(&["export", "a.yopix", "a.bmp"]);
    assert!(folder.refuses(&["export", "a.yopix", "a.gif", "tag=Бег"]).contains("Бег"));
    folder.refuses(&["export", "a.yopix", "a.png", "scale=1000"]);
    folder.run(&["export", "a.yopix", "a.aseprite"]);
    assert!(folder.refuses(&["apply", "a.aseprite", "-"]).contains("куда сохранить"));
    let bad = folder.run_with(&["apply", "a.yopix", "-"], r#"[{"type":"delete_layer","layer":77}]"#);
    assert_eq!(bad.status.code(), Some(1));
    assert_eq!(std::fs::read(folder.0.join("a.yopix")).unwrap(), before);
    assert_eq!(folder.run_with(&["рисуй"], "").status.code(), Some(2));
}
