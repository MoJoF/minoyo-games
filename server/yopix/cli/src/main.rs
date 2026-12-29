//! YoPix из командной строки. Работает с файлами на диске, сервер и браузер не нужны.

use std::io::Read;
use std::path::Path;
use std::process::ExitCode;

use serde_json::{json, Map, Value};
use yopix_core::{info, Command, Document, Editor, Kind, Limits};
use yopix_files::{export, open, Export, Opened};

const HELP: &str = "\
yopix info <файл>                          что внутри: слои, кадры, палитра, теги (JSON)
yopix new <файл.yopix> <32x32> [mode=…] [palette=…]
                                           пустой рисунок с одним слоем
yopix apply <файл> <команды.json> [куда]   выполнить пакет команд; «-» вместо файла команд читает их со входа
yopix export <файл> <куда> [параметр=…]    сохранить в другом формате

Открывает .yopix, .aseprite, PNG и GIF. Формат выгрузки виден по расширению: .yopix, .aseprite, .png, .gif, .zip (кадры
отдельными картинками). У листа кадров и тайлов файлов несколько, поэтому <куда> это папка, а формат указывают:
format=sheet, format=tileset, format=tilemap.

Параметры те же, что у инструмента export: scale=4, tag=Ходьба, layer=Тело, frame=2, columns=8, trim=true.
Слой, тег и набор тайлов можно назвать по имени. Команды описаны в docs/commands.md.";

type Done = Result<(), String>;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let done = match args[..] {
        ["info", file] => describe(file),
        ["new", file, size, ref options @ ..] => create(file, size, options),
        ["apply", file, commands] => apply(file, commands, file),
        ["apply", file, commands, to] => apply(file, commands, to),
        ["export", file, to, ref options @ ..] => save_as(file, to, options),
        ["help" | "--help" | "-h"] => {
            println!("{HELP}");
            Ok(())
        }
        _ => {
            eprintln!("{HELP}");
            return ExitCode::from(2);
        }
    };
    match done {
        Ok(()) => ExitCode::SUCCESS,
        Err(why) => {
            eprintln!("yopix: {why}");
            ExitCode::FAILURE
        }
    }
}

/// Открывает файл и предупреждает о том, чего YoPix из него не перенял.
fn load(file: &str) -> Result<Document, String> {
    let bytes = std::fs::read(file).map_err(|e| format!("{file}: {e}"))?;
    let name = Path::new(file).file_name().unwrap_or_default().to_string_lossy();
    let Opened { doc, lost } = open(&bytes, &name, "Слой 1", None, &Limits::default()).map_err(|e| format!("{file}: {e}"))?;
    let lost: Vec<String> = lost.iter().map(ToString::to_string).collect();
    if !lost.is_empty() {
        eprintln!("yopix: в {file} есть то, чего YoPix не хранит: {}", lost.join("; "));
    }
    Ok(doc)
}

/// Пишет рядом и переименовывает: если что-то пойдёт не так, прежний файл останется целым.
fn write(file: &Path, bytes: &[u8]) -> Done {
    let mut temporary = file.as_os_str().to_owned();
    temporary.push(".new");
    std::fs::write(&temporary, bytes).and_then(|()| std::fs::rename(&temporary, file)).map_err(|e| format!("{}: {e}", file.display()))
}

fn extension(file: &str) -> String {
    Path::new(file).extension().unwrap_or_default().to_string_lossy().to_lowercase()
}

/// Параметры вида `scale=4`. Что похоже на JSON, то и читается как JSON, остальное строка.
fn options(written: &[&str]) -> Result<Map<String, Value>, String> {
    written.iter().map(|option| {
        let (key, value) = option.split_once('=').ok_or_else(|| format!("нужно параметр=значение, а не «{option}»"))?;
        Ok((key.to_string(), serde_json::from_str(value).unwrap_or_else(|_| json!(value))))
    }).collect()
}

fn describe(file: &str) -> Done {
    let doc = load(file)?;
    println!("{}", serde_json::to_string_pretty(&info(&doc)).map_err(|e| e.to_string())?);
    Ok(())
}

fn create(file: &str, size: &str, written: &[&str]) -> Done {
    if extension(file) != "yopix" {
        return Err(format!("{file}: новый рисунок сохраняется в .yopix"));
    }
    if Path::new(file).exists() {
        return Err(format!("{file} уже есть"));
    }
    let sides = size.split_once('x').and_then(|(w, h)| Some((w.parse::<u32>().ok()?, h.parse::<u32>().ok()?)));
    let (width, height) = sides.ok_or_else(|| format!("размер пишут так: 32x32, а не «{size}»"))?;
    // Разбором режима и палитры занимается сам формат документа.
    let mut structure = json!({ "name": Path::new(file).file_stem().unwrap_or_default().to_string_lossy(), "width": width, "height": height,
        "mode": "rgba", "palette": [], "layers": [], "frames": [{ "id": 1, "duration_ms": 100 }], "cels": [], "tags": [], "next_id": 2 });
    for (key, value) in options(written)? {
        if !["mode", "palette", "name"].contains(&key.as_str()) {
            return Err(format!("нет параметра {key}: бывают name, mode и palette"));
        }
        structure[key] = value;
    }
    let limits = Limits::default();
    let structure = serde_json::from_value(structure).map_err(|e| e.to_string())?;
    let mut editor = Editor::new(Document::restore(structure, 0, Default::default(), &limits).map_err(|e| e.to_string())?, limits);
    let layer = Command::CreateLayer { name: "Слой 1".into(), index: None, parent: None, kind: Kind::Paint, tileset: None, alias: None };
    editor.apply(0, &[layer]).map_err(|e| e.to_string())?;
    save(editor.document(), file)
}

fn save(doc: &Document, to: &str) -> Done {
    let what = match extension(to).as_str() {
        "yopix" => Export::Yopix,
        "aseprite" | "ase" => Export::Aseprite,
        _ => return Err(format!("{to}: со слоями сохраняются только .yopix и .aseprite")),
    };
    for file in export(doc, &what).map_err(|e| e.to_string())? {
        write(Path::new(to), &file.bytes)?;
    }
    Ok(())
}

fn apply(file: &str, commands: &str, to: &str) -> Done {
    // Чужой файл молча не переписываем: в нём могло быть то, чего YoPix не хранит.
    if file == to && extension(file) != "yopix" {
        return Err("на месте меняется только .yopix: укажите, куда сохранить".into());
    }
    let mut text = String::new();
    if commands == "-" {
        std::io::stdin().read_to_string(&mut text).map_err(|e| e.to_string())?;
    } else {
        text = std::fs::read_to_string(commands).map_err(|e| format!("{commands}: {e}"))?;
    }
    let commands: Vec<Command> = serde_json::from_str(&text).map_err(|e| format!("команды: {e}"))?;
    let doc = load(file)?;
    let revision = doc.revision();
    let mut editor = Editor::new(doc, Limits::default());
    let outcome = editor.apply(revision, &commands).map_err(|e| e.to_string())?;
    save(editor.document(), to)?;
    println!("{}", json!(outcome));
    Ok(())
}

/// Номер вместо имени: в самом экспорте слои, теги и наборы называют номерами.
fn number(doc: &Document, key: &str, value: Value) -> Result<Value, String> {
    let Value::String(name) = &value else { return Ok(value) };
    let found = match key {
        "layer" => doc.layers().iter().find(|l| l.name == *name).map(|l| l.id.0),
        "tag" => doc.tags().iter().find(|t| t.name == *name).map(|t| t.id.0),
        "tileset" => doc.tilesets().iter().find(|t| t.name == *name).map(|t| t.id.0),
        _ => return Ok(value),
    };
    found.map(|id| json!(id)).ok_or_else(|| format!("{key}={name}: в рисунке такого нет"))
}

fn save_as(file: &str, to: &str, written: &[&str]) -> Done {
    let doc = load(file)?;
    let mut what = Map::new();
    for (key, value) in options(written)? {
        let value = number(&doc, &key, value)?;
        what.insert(key, value);
    }
    let folder = what.contains_key("format");
    if !folder {
        let format = match extension(to).as_str() {
            "yopix" => "yopix",
            "aseprite" | "ase" => "aseprite",
            "png" => "png",
            "gif" => "gif",
            "zip" => "sequence",
            _ => return Err(format!("{to}: формат по расширению не понять, укажите format=…")),
        };
        what.insert("format".into(), json!(format));
    }
    let what: Export = serde_json::from_value(what.into()).map_err(|e| e.to_string())?;
    let files = export(&doc, &what).map_err(|e| e.to_string())?;
    if folder {
        std::fs::create_dir_all(to).map_err(|e| format!("{to}: {e}"))?;
    }
    for file in files {
        let path = if folder { Path::new(to).join(&file.name) } else { to.into() };
        write(&path, &file.bytes)?;
        println!("{}", path.display());
    }
    Ok(())
}
