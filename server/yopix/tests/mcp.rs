//! MCP через настоящий HTTP: так же, как его видит Claude.

mod common;

use base64::prelude::{Engine, BASE64_STANDARD};
use common::{Server, TOKEN};
use serde_json::{json, Value};

struct Client<'a>(&'a Server);

impl Client<'_> {
    async fn ask(&self, method: &str, params: Value) -> Value {
        let body = json!({ "jsonrpc": "2.0", "id": 1, "method": method, "params": params }).to_string();
        let auth = format!("Bearer {TOKEN}");
        let headers = [("Authorization", auth.as_str()), ("Content-Type", "application/json"), ("Accept", "application/json, text/event-stream"), ("MCP-Protocol-Version", "2025-06-18")];
        let answer = self.0.raw("POST", "/mcp", &headers, body.as_bytes()).await.json();
        assert!(answer["error"].is_null(), "{method}: {answer}");
        answer["result"].clone()
    }

    /// Вызывает инструмент. Возвращает первый текст как JSON и все блоки ответа.
    async fn call(&self, tool: &str, arguments: Value) -> (Value, Vec<Value>) {
        let result = self.ask("tools/call", json!({ "name": tool, "arguments": arguments })).await;
        let blocks = result["content"].as_array().unwrap().clone();
        let first = serde_json::from_str(blocks[0]["text"].as_str().unwrap()).unwrap();
        (first, blocks)
    }
}

fn image(block: &Value) -> Vec<u8> {
    assert_eq!((&block["type"], &block["mimeType"]), (&json!("image"), &json!("image/png")));
    let bytes = BASE64_STANDARD.decode(block["data"].as_str().unwrap()).unwrap();
    assert!(bytes.starts_with(b"\x89PNG"));
    bytes
}

/// Ширина и высота PNG.
fn size(png: &[u8]) -> (u32, u32) {
    let side = |at: usize| u32::from_be_bytes(png[at..at + 4].try_into().unwrap());
    (side(16), side(20))
}

#[tokio::test]
async fn introduces_itself() {
    let s = Server::start("mcp-hello").await;
    let c = Client(&s);
    let hello = c.ask("initialize", json!({ "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": { "name": "test", "version": "1" } })).await;
    assert_eq!(hello["serverInfo"]["name"], "yopix");
    assert!(hello["instructions"].as_str().unwrap().chars().count() <= 4096, "Claude Code обрезает дальше");
    let tools = c.ask("tools/list", json!({})).await["tools"].as_array().unwrap().clone();
    let names: Vec<&str> = tools.iter().map(|tool| tool["name"].as_str().unwrap()).collect();
    for name in ["list_projects", "create_project", "get_project", "duplicate_project", "delete_project", "apply_batch", "undo", "redo", "preview", "preview_animation",
        "read_pixels", "inspect", "inspect_animation", "prepare_upload", "import_file", "place_image", "import_tiles", "inspect_tiles", "read_map", "export"] {
        assert!(names.contains(&name), "нет {name}");
    }
    let schema = tools.iter().find(|tool| tool["name"] == "apply_batch").unwrap()["inputSchema"].to_string();
    for command in ["draw_rows", "merge_layer_down", "replace_color", "create_tag", "place_tiles"] {
        assert!(schema.contains(command), "{command} нет в схеме");
    }
    println!("описания инструментов: {} знаков", serde_json::to_string(&tools).unwrap().chars().count());
    let prompts = c.ask("prompts/list", json!({})).await["prompts"].as_array().unwrap().len();
    assert!(prompts >= 8);
    let prompt = c.ask("prompts/get", json!({ "name": "create_item_sprite", "arguments": { "description": "зелье" } })).await;
    assert!(prompt["messages"][0]["content"]["text"].as_str().unwrap().contains("зелье"));
    let docs = c.ask("resources/read", json!({ "uri": "yopix://docs/commands" })).await;
    assert!(docs["contents"][0]["text"].as_str().unwrap().contains("draw_rows"));
}

#[tokio::test]
async fn draws_looks_fixes_and_exports() {
    let s = Server::start("mcp-draw").await;
    let c = Client(&s);
    let (made, _) = c.call("create_project", json!({ "name": "Зелье", "width": 16, "height": 16, "palette": ["#2b2137", "#c43f4b"], "layer": "Бутылка" })).await;
    let (id, revision) = (made["id"].as_str().unwrap(), &made["revision"]);
    assert_eq!((&made["layers"][0]["id"], &made["frames"][0]["id"]), (&json!(2), &json!(1)), "так обещано в описании create_project");
    let (done, blocks) = c.call("apply_batch", json!({ "project": id, "revision": revision, "view": { "scale": 4 }, "commands": [
        { "type": "create_layer", "name": "Жидкость", "as": "$wine" },
        { "type": "draw_rows", "layer": "$wine", "frame": 1, "x": 5, "y": 8, "rows": ["aaaa", "abba", "aaaa"], "legend": { "a": "#2b2137", "b": 1 } },
        { "type": "draw_path", "layer": 2, "frame": 1, "points": [[1, 1]], "color": "#c43f4b" }
    ] })).await;
    assert_eq!(done["created"], json!([{ "command": 0, "id": 3, "as": "$wine" }]));
    assert_eq!(size(&image(&blocks[2])), (64, 64));

    let (_, blocks) = c.call("preview", json!({ "project": id, "region": [4, 7, 6, 5], "scale": 20, "ruler": true })).await;
    let (width, height) = size(&image(&blocks[1]));
    assert!(width > 120 && height > 100, "вокруг картинки есть поля с числами");
    let (found, _) = c.call("inspect", json!({ "project": id })).await;
    assert_eq!((&found["lone_pixels"], &found["color_count"]), (&json!([[1, 1]]), &json!(2)));
    let (_, blocks) = c.call("read_pixels", json!({ "project": id, "region": [4, 7, 6, 5] })).await;
    assert_eq!(blocks[1]["text"], "......\n.aaaa.\n.abba.\n.aaaa.\n......");

    let (undone, _) = c.call("undo", json!({ "project": id, "revision": done["revision"], "steps": 9 })).await;
    assert_eq!((&undone["steps"], &undone["redo"]), (&json!(1), &json!(1)));
    let (again, _) = c.call("redo", json!({ "project": id, "revision": undone["revision"] })).await;
    let commands = json!([{ "type": "duplicate_frame", "frame": 1, "as": "$b" }, { "type": "set_cel", "layer": 3, "frame": "$b", "y": 7 }, { "type": "create_tag", "name": "Плеск", "from": 1, "to": "$b" }]);
    c.call("apply_batch", json!({ "project": id, "revision": again["revision"], "commands": commands })).await;
    let (_, blocks) = c.call("preview_animation", json!({ "project": id })).await;
    image(&blocks[1]);
    let (moves, _) = c.call("inspect_animation", json!({ "project": id })).await;
    assert_eq!((&moves["frames"][0]["bottom"], &moves["frames"][1]["bottom"]), (&json!(10), &json!(9)));

    // Файл уходит по ссылке, без токена.
    let (ready, blocks) = c.call("export", json!({ "project": id, "format": "sheet", "scale": 2 })).await;
    image(&blocks[1]);
    let url = ready["files"][0]["url"].as_str().unwrap();
    let file = s.raw("GET", url.strip_prefix("http://localhost").unwrap(), &[], b"").await;
    assert_eq!((file.status.as_u16(), file.body.len()), (200, ready["files"][0]["bytes"].as_u64().unwrap() as usize));

    // И так же приходит.
    let (place, _) = c.call("prepare_upload", json!({})).await;
    let path = place["url"].as_str().unwrap().strip_prefix("http://localhost").unwrap();
    assert_eq!(s.raw("PUT", path, &[], &file.body).await.status, 200);
    let (copy, _) = c.call("import_file", json!({ "name": "Лист", "upload": place["upload"], "cut": { "width": 32, "height": 32 } })).await;
    assert_eq!((copy["frames"].as_array().unwrap().len(), &copy["width"]), (2, &json!(32)));
    assert_eq!(s.raw("PUT", "/uploads/0123", &[], b"x").await.status, 404);
}

#[tokio::test]
async fn mistakes_are_explained() {
    let s = Server::start("mcp-wrong").await;
    let c = Client(&s);
    let id = s.create("Жаба").await;
    let batch = |revision: u64, commands: Value| json!({ "project": id, "revision": revision, "commands": commands });
    let fail = async |tool: &str, arguments: Value| {
        let result = c.ask("tools/call", json!({ "name": tool, "arguments": arguments })).await;
        assert_eq!(result["isError"], true, "{result}");
        serde_json::from_str::<Value>(result["content"][0]["text"].as_str().unwrap()).unwrap()["error"].clone()
    };
    let error = fail("apply_batch", batch(9, json!([]))).await;
    assert_eq!((&error["code"], &error["revision"]), (&json!("conflict"), &json!(1)));
    let error = fail("apply_batch", batch(1, json!([{ "type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0]], "color": "red" }]))).await;
    assert_eq!((&error["code"], &error["command"]), (&json!("bad_command"), &json!(0)));
    assert!(error["message"].as_str().unwrap().contains("#rrggbb"), "{error}");
    let error = fail("apply_batch", batch(1, json!([{ "type": "draw_path", "layer": 2, "frame": 1, "points": [[0, 0]], "colour": "#ffffff" }]))).await;
    assert!(error["message"].as_str().unwrap().contains("colour"), "{error}");
    assert_eq!(fail("preview", json!({ "project": "../../etc" })).await["code"], "unknown_project");
    assert_eq!(fail("preview", json!({ "project": id, "frame": 7 })).await["code"], "unknown_frame");
    assert_eq!(fail("preview", json!({ "project": id, "scale": 4_000_000_000u32 })).await["code"], "limit");
    assert_eq!(fail("import_file", json!({ "name": "x", "data": "!!" })).await["code"], "bad_base64");
    // Пакет выполнен, а показать не получилось: это не отказ.
    let (done, blocks) = c.call("apply_batch", json!({ "project": id, "revision": 1, "commands": [{ "type": "rename_sprite", "name": "Лягушка" }], "view": { "frame": 7 } })).await;
    assert!(done["revision"] == 2 && blocks[1]["text"].as_str().unwrap().contains("unknown_frame"));
}

#[tokio::test]
async fn builds_a_level() {
    let s = Server::start("mcp-level").await;
    let c = Client(&s);
    let (made, _) = c.call("create_project", json!({ "name": "Уровень", "width": 32, "height": 16, "palette": ["#2b2137", "#639448"] })).await;
    let id = made["id"].as_str().unwrap();
    let (done, _) = c.call("apply_batch", json!({ "project": id, "revision": 1, "commands": [
        { "type": "create_tileset", "name": "Земля", "width": 8, "height": 8, "as": "$t" },
        { "type": "add_tile", "tileset": "$t", "rows": ["aaaaaaaa", "bbbbbbbb"], "legend": { "a": 1, "b": 0 } },
        { "type": "create_layer", "name": "Карта", "kind": "tilemap", "tileset": "$t", "as": "$m" },
        { "type": "place_tiles", "layer": "$m", "frame": 1, "x": 0, "y": 1, "rows": [[1, { "tile": 1, "flip_y": true }]], "width": 4 }
    ] })).await;
    let (set, map) = (done["created"][0]["id"].clone(), done["created"][2]["id"].clone());
    let (read, _) = c.call("read_map", json!({ "project": id, "layer": map })).await;
    let turned = json!({ "tile": 1, "flip_y": true });
    assert_eq!(read["rows"], json!([[0, 0, 0, 0], [1, turned, 1, turned]]));
    // Картинка самого рисунка режется обратно на те же тайлы.
    let (ready, blocks) = c.call("export", json!({ "project": id, "format": "png" })).await;
    assert_eq!(ready["files"].as_array().unwrap().len(), 1);
    let (cut, _) = c.call("import_tiles", json!({ "project": id, "revision": done["revision"], "tileset": set, "data": blocks[1]["data"] })).await;
    assert_eq!(cut["revision"], json!(done["revision"].as_u64().unwrap() + 1));
    let (seen, blocks) = c.call("inspect_tiles", json!({ "project": id, "tileset": set })).await;
    assert_eq!((&seen["tiles"], &seen["repeats"]), (&json!(2), &json!([{ "tile": 2, "like": turned }])));
    assert_eq!(blocks[1]["mimeType"], "image/png");
    let (files, _) = c.call("export", json!({ "project": id, "format": "tilemap" })).await;
    assert_eq!(files["files"].as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn closed_without_token() {
    let s = Server::start("mcp-closed").await;
    let body = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {} }).to_string();
    let headers = [("Content-Type", "application/json"), ("Accept", "application/json, text/event-stream")];
    assert_eq!(s.raw("POST", "/mcp", &headers, body.as_bytes()).await.status, 401);
    let auth = format!("Bearer {TOKEN}");
    let evil = [headers[0], headers[1], ("Authorization", auth.as_str()), ("Origin", "https://evil.dev")];
    assert_eq!(s.raw("POST", "/mcp", &evil, body.as_bytes()).await.status, 403);
}
