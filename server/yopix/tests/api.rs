//! Сервер целиком, через настоящий HTTP: токен, сайты, версии, хранение, события.

mod common;

use std::sync::Arc;
use std::time::Duration;

use axum::http::StatusCode;
use common::{Server, SITE, TOKEN};
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

fn dot(x: i32) -> Value {
    json!([{"type": "draw_path", "layer": 2, "frame": 1, "points": [[x, 0]], "color": 0}])
}

#[tokio::test]
async fn only_with_token_and_from_our_site() {
    let s = Server::start("guard").await;
    let auth = format!("Bearer {TOKEN}");
    let list = |headers: Vec<(&'static str, String)>| {
        let s = &s;
        async move { s.raw("GET", "/api/v1/projects", &headers.iter().map(|(n, v)| (*n, v.as_str())).collect::<Vec<_>>(), b"").await }
    };
    assert_eq!(s.raw("GET", "/healthz", &[], b"").await.status, 200);
    assert_eq!(list(vec![]).await.code(), "no_token");
    assert_eq!(list(vec![("Authorization", "Bearer nope".into())]).await.code(), "wrong_token");
    assert_eq!(list(vec![("Authorization", auth.clone()), ("Origin", "https://evil.dev".into())]).await.status, 403);
    let good = list(vec![("Authorization", auth.clone()), ("Origin", SITE.into())]).await;
    assert_eq!((good.status, good.json()), (StatusCode::OK, json!([])));
    assert!(good.head.contains("access-control-allow-origin: https://a.dev"));
    let before = s.raw("OPTIONS", "/api/v1/projects", &[("Origin", SITE), ("Access-Control-Request-Method", "POST")], b"").await;
    assert!(before.status == 204 && before.head.contains("access-control-allow-headers: authorization"), "{}", before.head);
    assert_eq!(s.raw("OPTIONS", "/api/v1/projects", &[("Origin", "https://evil.dev")], b"").await.status, 403);
    let refused = list(vec![("Origin", SITE.into())]).await;
    assert!(refused.status == 401 && refused.head.contains("access-control-allow-origin"), "редактор должен прочитать причину");
}

#[tokio::test]
async fn drawing_and_versions() {
    let mut s = Server::start("draw").await;
    let id = s.create("Жаба").await;
    let at = format!("/projects/{id}");
    let done = s.ask("POST", &format!("{at}/commands"), json!({"revision": 1, "commands": dot(1)})).await.json();
    assert_eq!((&done["revision"], &done["undo"], &done["areas"][0]["rect"]["x"]), (&json!(2), &json!(1), &json!(1)));

    let late = s.ask("POST", &format!("{at}/commands"), json!({"revision": 1, "commands": dot(2)})).await;
    assert_eq!((late.status, late.json()["error"]["revision"].clone()), (StatusCode::CONFLICT, json!(2)));
    let wrong = s.ask("POST", &format!("{at}/commands"), json!({"revision": 2, "commands": [dot(2)[0], {"type": "draw_cat"}]})).await;
    assert_eq!((wrong.code(), wrong.json()["error"]["command"].clone()), ("bad_command".into(), json!(1)));
    let wrong = s.ask("POST", &format!("{at}/commands"), json!({"revision": 2, "commands": [dot(2)[0], {"type": "delete_layer", "layer": 99}]})).await;
    assert_eq!((wrong.status.as_u16(), wrong.code(), wrong.json()["error"]["command"].clone()), (422, "unknown_layer".into(), json!(1)));
    let dry = s.ask("POST", &format!("{at}/commands"), json!({"revision": 2, "commands": dot(2), "dry_run": true})).await;
    assert_eq!((dry.status.as_u16(), dry.json()["revision"].clone()), (200, json!(2)));

    // Повтор с тем же ключом: сеть моргнула, а рисунок изменился один раз.
    let again = json!({"revision": 2, "commands": dot(3), "key": "k1"});
    let first = s.ask("POST", &format!("{at}/commands"), again.clone()).await.json();
    assert_eq!(s.ask("POST", &format!("{at}/commands"), again).await.json(), first);
    assert_eq!(first["revision"], 3);

    // Перезапуск: рисунок и версия прежние, история отмены начинается заново.
    let file = s.ask("GET", &format!("{at}/file"), Value::Null).await;
    assert!(file.head.contains("filename*=utf-8''%d0%96%d0%b0%d0%b1%d0%b0.yopix"), "{}", file.head);
    s.restart().await;
    assert_eq!(s.ask("GET", &format!("{at}/file"), Value::Null).await.body, file.body);
    let info = s.ask("GET", &at, Value::Null).await.json();
    assert_eq!((&info["revision"], &info["undo"], &info["name"]), (&json!(3), &json!(0), &json!("Жаба")));
    s.ask("POST", &format!("{at}/commands"), json!({"revision": 3, "commands": dot(4)})).await;
    assert_eq!(s.ask("POST", &format!("{at}/undo"), json!({"revision": 4})).await.json()["redo"], 1);
    assert_eq!(s.ask("POST", &format!("{at}/redo"), json!({"revision": 5})).await.json()["revision"], 6);
    assert_eq!(s.ask("POST", &format!("{at}/redo"), json!({"revision": 6})).await.code(), "nothing_to_redo");
}

#[tokio::test]
async fn whole_file_replaces() {
    let s = Server::start("replace").await;
    let id = s.create("Жаба").await;
    let at = format!("/projects/{id}");
    let empty = s.ask("GET", &format!("{at}/file"), Value::Null).await.body;
    s.ask("POST", &format!("{at}/commands"), json!({"revision": 1, "commands": dot(1)})).await;
    let auth = format!("Bearer {TOKEN}");
    let put = async |revision: u64, bytes: &[u8]| s.raw("PUT", &format!("/api/v1{at}/file?revision={revision}&key=r"), &[("Authorization", &auth)], bytes).await;
    assert_eq!(put(1, &empty).await.status, 409);
    assert_eq!(put(2, b"PK").await.status, 422);
    let done = put(2, &empty).await.json();
    assert_eq!((&done["revision"], &done["undo"]), (&json!(3), &json!(0)));
    assert_eq!(put(2, &empty).await.json(), done, "повтор с тем же ключом");
    assert_eq!(s.ask("GET", &at, Value::Null).await.json()["cels"], json!([]));
}

#[tokio::test]
async fn files_in_and_out() {
    let s = Server::start("files").await;
    let id = s.create("Жаба").await;
    s.ask("POST", &format!("/projects/{id}/commands"), json!({"revision": 1, "commands": dot(1)})).await;
    let auth = format!("Bearer {TOKEN}");
    let png = s.ask("GET", &format!("/projects/{id}/preview?scale=4"), Value::Null).await;
    assert!(png.head.contains("content-type: image/png") && png.body.starts_with(b"\x89PNG"));
    let made = s.raw("POST", "/api/v1/projects/import?name=%D0%BB%D0%B8%D1%81%D1%82.png", &[("Authorization", &auth)], &png.body).await.json();
    assert_eq!((&made["name"], &made["width"]), (&json!("лист"), &json!(32)));
    let bad = s.raw("POST", "/api/v1/projects/import", &[("Authorization", &auth)], b"MZ").await;
    assert_eq!((bad.status.as_u16(), bad.code()), (422, "unknown_format".into()));
    let big = s.raw("POST", "/api/v1/projects/import", &[("Authorization", &auth)], &vec![0; 2 << 20]).await;
    assert_eq!(big.status, 413);
    let gif = s.ask("POST", &format!("/projects/{id}/export"), json!({"format": "gif"})).await;
    assert!(gif.body.starts_with(b"GIF89a"));
    assert_eq!(s.ask("POST", &format!("/projects/{id}/export"), json!({"format": "exe"})).await.status, 400);
    assert_eq!(s.ask("POST", "/projects", json!({"name": "Ж", "width": 257, "height": 1})).await.code(), "limit");
    for path in ["/projects/0000000000000000", "/projects/..%2F..%2Fetc", "/projects/x/file"] {
        assert_eq!(s.ask("GET", path, Value::Null).await.status, 404, "{path}");
    }
}

#[tokio::test]
async fn room_is_limited_and_deleted_goes_to_trash() {
    let s = Server::start("room").await;
    let mut ids = Vec::new();
    for n in 0..4 {
        ids.push(s.create(&format!("Рисунок {n}")).await);
    }
    assert_eq!(s.ask("POST", "/projects", json!({"name": "Лишний", "width": 8, "height": 8})).await.code(), "too_many_projects");
    // В памяти помещаются два рисунка, остальные каждый раз читаются с диска.
    for id in ids.iter().chain(&ids) {
        let revision = s.ask("GET", &format!("/projects/{id}"), Value::Null).await.json()["revision"].clone();
        assert_eq!(s.ask("POST", &format!("/projects/{id}/commands"), json!({"revision": revision, "commands": dot(revision.as_i64().unwrap() as i32)})).await.status, 200);
    }
    assert_eq!(s.ask("DELETE", &format!("/projects/{}", ids[0]), Value::Null).await.status, 200);
    assert_eq!(s.ask("GET", &format!("/projects/{}", ids[0]), Value::Null).await.code(), "unknown_project");
    assert_eq!(s.ask("GET", "/projects", Value::Null).await.json().as_array().unwrap().len(), 3);
    assert!(s.dir.join(format!("trash/{}.yopix", ids[0])).exists());
}

#[tokio::test]
async fn broken_file_is_replaced_by_the_previous_version() {
    let mut s = Server::start("broken").await;
    let (good, lost) = (s.create("Целый").await, s.create("Пропал").await);
    s.ask("POST", &format!("/projects/{good}/commands"), json!({"revision": 1, "commands": dot(1)})).await;
    for id in [&good, &lost] {
        std::fs::write(s.dir.join(format!("projects/{id}.yopix")), b"PK\x03\x04").unwrap();
    }
    s.restart().await;
    let list = s.ask("GET", "/projects", Value::Null).await.json();
    assert_eq!(list.as_array().unwrap().iter().map(|one| &one["name"]).collect::<Vec<_>>(), ["Целый"], "у второго прежней версии не было");
    assert_eq!(s.ask("GET", &format!("/projects/{good}"), Value::Null).await.json()["revision"], 1);
}

#[tokio::test]
async fn failed_write_changes_nothing() {
    let s = Server::start("disk").await;
    let id = s.create("Жаба").await;
    // Папка на месте временного файла: записать некуда.
    let obstacle = s.dir.join(format!("projects/{id}.tmp"));
    std::fs::create_dir(&obstacle).unwrap();
    std::fs::write(obstacle.join("x"), b"").unwrap();
    let failed = s.ask("POST", &format!("/projects/{id}/commands"), json!({"revision": 1, "commands": dot(1)})).await;
    assert_eq!((failed.status.as_u16(), failed.code()), (507, "storage".into()));
    std::fs::remove_dir_all(&obstacle).unwrap();
    assert_eq!(s.ask("GET", &format!("/projects/{id}"), Value::Null).await.json()["revision"], 1);
    assert_eq!(s.ask("POST", &format!("/projects/{id}/commands"), json!({"revision": 1, "commands": dot(1)})).await.status, 200);
}

#[tokio::test]
async fn events_arrive() {
    let s = Server::start("events").await;
    let id = s.create("Жаба").await;
    let mut stream = TcpStream::connect(s.addr).await.unwrap();
    stream.write_all(format!("GET /api/v1/events HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer {TOKEN}\r\n\r\n").as_bytes()).await.unwrap();
    let mut seen = String::new();
    let mut wait = async |stream: &mut TcpStream, what: &str| {
        let mut buffer = [0; 4096];
        while !seen.contains(what) {
            let count = tokio::time::timeout(Duration::from_secs(5), stream.read(&mut buffer)).await.expect("событие не пришло").unwrap();
            assert!(count > 0, "поток закрылся: {seen}");
            seen += &String::from_utf8_lossy(&buffer[..count]);
        }
        seen.clone()
    };
    assert!(wait(&mut stream, "hello").await.to_lowercase().contains("content-type: text/event-stream"));
    let auth = format!("Bearer {TOKEN}");
    s.raw("POST", &format!("/api/v1/projects/{id}/commands"), &[("Authorization", &auth), ("X-Client", "tab-1")], json!({"revision": 1, "commands": dot(1)}).to_string().as_bytes()).await;
    let all = wait(&mut stream, "\"changed\"").await;
    let line = all.lines().find(|line| line.contains("\"changed\"")).unwrap();
    let event: Value = serde_json::from_str(line.strip_prefix("data: ").unwrap()).unwrap();
    assert_eq!(event, json!({"event": "changed", "project": id, "revision": 2, "by": "tab-1", "step": {"commands": dot(1)}, "structure": true, "areas": [{"frame": 1, "rect": {"x": 1, "y": 0, "width": 1, "height": 1}}], "undo": 1, "redo": 0}));
    s.ask("POST", &format!("/projects/{id}/undo"), json!({"revision": 2})).await;
    wait(&mut stream, "\"step\":\"undo\"").await;
    s.ask("DELETE", &format!("/projects/{id}"), Value::Null).await;
    wait(&mut stream, "\"deleted\"").await;
}

#[tokio::test]
async fn many_at_once() {
    let s = Arc::new(Server::start("many").await);
    let id = s.create("Жаба").await;
    // Двадцать клиентов рисуют на одной и той же версии: принят ровно один, остальным честный отказ.
    let tasks: Vec<_> = (0..20).map(|n| {
        let (s, id) = (s.clone(), id.clone());
        tokio::spawn(async move { s.ask("POST", &format!("/projects/{id}/commands"), json!({"revision": 1, "commands": dot(n % 8)})).await.status.as_u16() })
    }).collect();
    let mut answers = Vec::new();
    for task in tasks {
        answers.push(task.await.unwrap());
    }
    assert_eq!((answers.iter().filter(|a| **a == 200).count(), answers.iter().filter(|a| **a == 409).count()), (1, 19));
}
