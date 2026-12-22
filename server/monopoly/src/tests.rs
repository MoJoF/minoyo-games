//! Интеграционные и юнит-тесты (бывший smoke.mjs): сервер поднимается на свободном
//! порту и проходит весь путь create → join → start → state → intent → disconnect.

use std::net::SocketAddr;
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::oneshot;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::Message as WsMessage;
use tokio_tungstenite::{connect_async, MaybeTlsStream, WebSocketStream};

use super::*;

/// Тестовый клиент WebSocket: очередь принятых сообщений и ожидание нужного.
struct Client {
    ws: WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>,
    queue: Vec<Value>,
}

impl Client {
    async fn connect(url: &str) -> Self {
        let (ws, _) = connect_async(url).await.expect("не удалось подключиться по WebSocket");
        Client { ws, queue: Vec::new() }
    }

    /// Подключение с явным заголовком Origin (браузерный сценарий проверки сайта).
    async fn connect_with_origin(url: &str, origin: &str) -> Self {
        let mut request = url.into_client_request().expect("нет запроса на подключение");
        request.headers_mut().insert("origin", origin.parse().expect("нет заголовка Origin"));
        let (ws, _) = connect_async(request).await.expect("не удалось подключиться по WebSocket");
        Client { ws, queue: Vec::new() }
    }

    async fn send(&mut self, msg: Value) {
        self.ws.send(WsMessage::Text(msg.to_string().into())).await.expect("не удалось отправить сообщение");
    }

    /// Следующее сообщение сервера (ping/pong пропускаются).
    async fn recv(&mut self) -> Option<Value> {
        while let Some(next) = self.ws.next().await {
            match next {
                Ok(WsMessage::Text(text)) => return serde_json::from_str(&text).ok(),
                Ok(WsMessage::Ping(data)) => {
                    let _ = self.ws.send(WsMessage::Pong(data)).await;
                }
                Ok(WsMessage::Close(_)) | Err(_) => return None,
                _ => {}
            }
        }
        None
    }

    /// Ждёт сообщение по предикату; остальные копятся в очереди.
    async fn wait_for(&mut self, pred: impl Fn(&Value) -> bool) -> Value {
        if let Some(i) = self.queue.iter().position(|m| pred(m)) {
            return self.queue.remove(i);
        }
        tokio::time::timeout(Duration::from_secs(5), async {
            loop {
                let msg = self.recv().await.expect("соединение закрыто, а сообщение не пришло");
                if pred(&msg) {
                    return msg;
                }
                self.queue.push(msg);
            }
        })
        .await
        .expect("timeout waiting message")
    }

    /// Сообщения, пришедшие за окно времени (для проверки «ничего не утёкло»).
    async fn recv_for(&mut self, window: Duration) -> Vec<Value> {
        let mut out = Vec::new();
        while let Ok(Some(msg)) = tokio::time::timeout(window, self.recv()).await {
            out.push(msg);
        }
        out
    }

    async fn close(mut self) {
        let _ = self.ws.close(None).await;
    }
}

/// Сервер на свободном порту — как startServer({ port: 0 }) в прежнем smoke.mjs.
async fn start_server() -> (SocketAddr, oneshot::Sender<()>) {
    start_server_with(None).await
}

/// То же, но со списком разрешённых Origin.
async fn start_server_with(origins: Option<Vec<String>>) -> (SocketAddr, oneshot::Sender<()>) {
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", 0)).await.expect("не удалось занять порт");
    let addr = listener.local_addr().expect("нет адреса слушателя");
    let (stop, stopped) = oneshot::channel::<()>();
    tokio::spawn(async move {
        axum::serve(listener, router(new_app(origins)))
            .with_graceful_shutdown(async {
                let _ = stopped.await;
            })
            .await
            .ok();
    });
    (addr, stop)
}

/// GET на health-эндпоинт (без HTTP-клиента — только сокет).
async fn http_get(addr: SocketAddr) -> String {
    let mut stream = tokio::net::TcpStream::connect(addr).await.expect("нет соединения с сервером");
    stream
        .write_all(b"GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
        .await
        .expect("не удалось отправить запрос");
    let mut response = String::new();
    stream.read_to_string(&mut response).await.expect("не удалось прочитать ответ");
    response
}

/// Код комнаты: /^[A-Z2-9]{6}$/ из прежнего smoke.mjs.
fn is_room_code(code: &str) -> bool {
    code.len() == 6 && code.chars().all(|c| c.is_ascii_uppercase() || ('2'..='9').contains(&c))
}

async fn create_room(host: &mut Client, name: &str) -> String {
    host.send(json!({ "t": "create", "name": name })).await;
    let opened = host.wait_for(|m| m["t"] == "opened").await;
    assert_eq!(opened["seat"], 0, "{opened}");
    let code = opened["code"].as_str().expect("нет кода комнаты").to_string();
    assert!(is_room_code(&code), "не похоже на код комнаты: {code}");
    code
}

#[tokio::test]
async fn health_endpoint() {
    let (addr, stop) = start_server().await;
    let response = http_get(addr).await;
    assert!(response.contains("monopoly-server ok"), "{response}");
    assert!(response.contains("monopoly-server ok: rooms 0, connections 0"), "{response}");
    let _ = stop.send(());
}

#[tokio::test]
async fn create_join_start_state_intent() {
    let (addr, stop) = start_server().await;
    let url = format!("ws://{addr}");
    let mut a = Client::connect(&url).await;
    let mut b = Client::connect(&url).await;

    a.send(json!({ "t": "hello", "v": 1 })).await;
    let welcome = a.wait_for(|m| m["t"] == "welcome").await;
    assert_eq!(welcome["v"], 1, "{welcome}");

    let code = create_room(&mut a, "Хост").await;
    let roster = a.wait_for(|m| m["t"] == "roster").await;
    assert_eq!(roster["players"][0]["name"], "Хост", "{roster}");
    assert_eq!(roster["started"], false, "{roster}");

    b.send(json!({ "t": "join", "code": code, "name": "Гость" })).await;
    let joined = b.wait_for(|m| m["t"] == "joined").await;
    assert_eq!(joined["seat"], 1, "{joined}");
    let roster_b = b.wait_for(|m| m["t"] == "roster").await;
    assert_eq!(roster_b["players"][1]["name"], "Гость", "{roster_b}");
    assert_eq!(roster_b["players"][1]["connected"], true, "{roster_b}");

    // неверный код
    let mut c = Client::connect(&url).await;
    c.send(json!({ "t": "join", "code": "ZZZZZZ", "name": "X" })).await;
    let fail = c.wait_for(|m| m["t"] == "fail").await;
    assert_eq!(fail["reason"], "no-room", "{fail}");
    c.close().await;

    // хост начинает игру
    a.send(json!({ "t": "start", "names": ["Хост", "Гость"] })).await;
    let started = b.wait_for(|m| m["t"] == "started").await;
    assert_eq!(started["count"], 2, "{started}");
    assert_eq!(started["names"][1], "Гость", "{started}");

    // снимок состояния хоста доходит до гостя
    a.send(json!({ "t": "state", "s": { "phase": "roll", "current": 0, "players": [{ "money": 1500 }, { "money": 1500 }] } })).await;
    let st = b.wait_for(|m| m["t"] == "state").await;
    assert_eq!(st["s"]["current"], 0, "{st}");
    assert_eq!(st["s"]["players"].as_array().expect("нет игроков").len(), 2, "{st}");

    // намерение гостя доходит до хоста с номером места
    b.send(json!({ "t": "intent", "k": "action", "v": "roll" })).await;
    let intent = a.wait_for(|m| m["t"] == "intent").await;
    assert_eq!(intent["from"], 1, "{intent}");
    assert_eq!(intent["k"], "action", "{intent}");
    assert_eq!(intent["v"], "roll", "{intent}");

    let _ = stop.send(());
}

#[tokio::test]
async fn host_intent_and_guest_state_ignored() {
    let (addr, stop) = start_server().await;
    let url = format!("ws://{addr}");
    let mut a = Client::connect(&url).await;
    let mut b = Client::connect(&url).await;

    let code = create_room(&mut a, "Хост").await;
    a.wait_for(|m| m["t"] == "roster").await;
    b.send(json!({ "t": "join", "code": code, "name": "Гость" })).await;
    b.wait_for(|m| m["t"] == "joined").await;
    b.wait_for(|m| m["t"] == "roster").await;
    a.send(json!({ "t": "start", "names": ["Хост", "Гость"] })).await;
    b.wait_for(|m| m["t"] == "started").await;

    // хост шлёт intent (не должен вернуться к хосту), гость — state (не должен утечь)
    a.send(json!({ "t": "intent", "k": "action", "v": "roll" })).await;
    b.send(json!({ "t": "state", "s": { "hacked": true } })).await;
    let leaked_a = a.recv_for(Duration::from_millis(250)).await;
    let leaked_b = b.recv_for(Duration::from_millis(250)).await;
    assert!(
        leaked_a.iter().all(|m| m["t"] != "intent" && m["s"]["hacked"].is_null()),
        "хост получил лишнее: {leaked_a:?}"
    );
    assert!(
        leaked_b.iter().all(|m| m["t"] != "state" && m["from"] != 0),
        "гость получил лишнее: {leaked_b:?}"
    );

    let _ = stop.send(());
}

#[tokio::test]
async fn late_joiner_gets_cached_state() {
    let (addr, stop) = start_server().await;
    let url = format!("ws://{addr}");
    let mut a = Client::connect(&url).await;
    let mut b = Client::connect(&url).await;

    let code = create_room(&mut a, "Хост").await;
    a.wait_for(|m| m["t"] == "roster").await;
    b.send(json!({ "t": "join", "code": code, "name": "Гость" })).await;
    b.wait_for(|m| m["t"] == "joined").await;
    b.wait_for(|m| m["t"] == "roster").await;
    a.send(json!({ "t": "start", "names": ["Хост", "Гость"] })).await;
    b.wait_for(|m| m["t"] == "started").await;
    a.send(json!({ "t": "state", "s": { "phase": "roll" } })).await;
    let st = b.wait_for(|m| m["t"] == "state").await;
    assert_eq!(st["s"]["phase"], "roll", "{st}");

    // поздний гость получает кэшированный снимок сразу после joined
    let mut d = Client::connect(&url).await;
    d.send(json!({ "t": "join", "code": code, "name": "Наблюдатель" })).await;
    d.wait_for(|m| m["t"] == "joined").await;
    let late = d.wait_for(|m| m["t"] == "state").await;
    assert_eq!(late["s"]["phase"], "roll", "{late}");

    let _ = stop.send(());
}

#[tokio::test]
async fn room_of_six_and_full() {
    let (addr, stop) = start_server().await;
    let url = format!("ws://{addr}");
    let mut host = Client::connect(&url).await;
    let code = create_room(&mut host, "И1").await;
    host.wait_for(|m| m["t"] == "roster").await;

    let mut seats = vec![host];
    for i in 2..=6 {
        let mut w = Client::connect(&url).await;
        w.send(json!({ "t": "join", "code": code, "name": format!("И{i}") })).await;
        let joined = w.wait_for(|m| m["t"] == "joined").await;
        assert_eq!(joined["seat"], i - 1, "{joined}");
        seats.push(w);
    }

    seats[0].send(json!({ "t": "start", "names": ["И1", "И2", "И3", "И4", "И5", "И6"] })).await;
    let started = seats[5].wait_for(|m| m["t"] == "started").await;
    assert_eq!(started["count"], 6, "{started}");
    assert_eq!(started["names"].as_array().expect("нет имён").len(), 6, "{started}");

    // седьмому мест уже нет
    let mut w7 = Client::connect(&url).await;
    w7.send(json!({ "t": "join", "code": code, "name": "И7" })).await;
    let fail = w7.wait_for(|m| m["t"] == "fail").await;
    assert_eq!(fail["reason"], "full", "{fail}");
    w7.close().await;

    let _ = stop.send(());
}

#[tokio::test]
async fn matchmaking() {
    let (addr, stop) = start_server().await;
    let url = format!("ws://{addr}");
    let mut m1 = Client::connect(&url).await;
    let mut m2 = Client::connect(&url).await;
    let mut m3 = Client::connect(&url).await;

    m1.send(json!({ "t": "match", "name": "М1" })).await;
    m2.send(json!({ "t": "match", "name": "М2" })).await;
    let opened = m1.wait_for(|m| m["t"] == "opened").await;
    let joined = m2.wait_for(|m| m["t"] == "joined").await;
    assert_eq!(opened["code"], joined["code"], "{opened} / {joined}");
    assert_eq!(opened["seat"], 0, "{opened}");
    assert_eq!(joined["seat"], 1, "{joined}");

    // третий остаётся один в очереди — комната не создаётся
    m3.send(json!({ "t": "match", "name": "М3" })).await;
    let waiting = m3.recv_for(Duration::from_millis(200)).await;
    assert!(waiting.iter().all(|m| m["t"] != "opened" && m["t"] != "joined"), "{waiting:?}");

    // unmatch выходит из очереди — комната так и не создаётся
    m3.send(json!({ "t": "unmatch" })).await;
    let after = m3.recv_for(Duration::from_millis(150)).await;
    assert!(after.iter().all(|m| m["t"] != "opened" && m["t"] != "joined"), "{after:?}");

    let _ = stop.send(());
}

#[tokio::test]
async fn guest_disconnect_updates_roster() {
    let (addr, stop) = start_server().await;
    let url = format!("ws://{addr}");
    let mut a = Client::connect(&url).await;
    let mut b = Client::connect(&url).await;

    let code = create_room(&mut a, "Хост").await;
    a.wait_for(|m| m["t"] == "roster").await;
    b.send(json!({ "t": "join", "code": code, "name": "Гость" })).await;
    b.wait_for(|m| m["t"] == "joined").await;
    b.wait_for(|m| m["t"] == "roster").await;

    b.close().await;
    let roster = a.wait_for(|m| m["t"] == "roster" && m["players"][1]["connected"] == false).await;
    assert_eq!(roster["players"][1]["connected"], false, "{roster}");
    // имя сохраняется — вернувшийся игрок займёт своё место
    assert_eq!(roster["players"][1]["name"], "Гость", "{roster}");

    let _ = stop.send(());
}

#[tokio::test]
async fn host_disconnect_closes_room() {
    let (addr, stop) = start_server().await;
    let url = format!("ws://{addr}");
    let mut a = Client::connect(&url).await;
    let mut d = Client::connect(&url).await;

    let code = create_room(&mut a, "Хост").await;
    a.wait_for(|m| m["t"] == "roster").await;
    d.send(json!({ "t": "join", "code": code, "name": "Гость" })).await;
    d.wait_for(|m| m["t"] == "joined").await;
    d.wait_for(|m| m["t"] == "roster").await;

    a.close().await;
    let closed = d.wait_for(|m| m["t"] == "closed").await;
    assert_eq!(closed["reason"], "host", "{closed}");

    let _ = stop.send(());
}

#[tokio::test]
async fn rejoin_by_name_reclaims_seat() {
    let (addr, stop) = start_server().await;
    let url = format!("ws://{addr}");
    let mut a = Client::connect(&url).await;
    let mut b = Client::connect(&url).await;

    let code = create_room(&mut a, "Хост").await;
    a.wait_for(|m| m["t"] == "roster").await;
    b.send(json!({ "t": "join", "code": code, "name": "Гость" })).await;
    b.wait_for(|m| m["t"] == "joined").await;
    b.wait_for(|m| m["t"] == "roster").await;

    b.close().await;
    a.wait_for(|m| m["t"] == "roster" && m["players"][1]["connected"] == false).await;

    // вернувшийся игрок занимает своё место по имени
    let mut b2 = Client::connect(&url).await;
    b2.send(json!({ "t": "join", "code": code, "name": "Гость" })).await;
    let rejoined = b2.wait_for(|m| m["t"] == "joined").await;
    assert_eq!(rejoined["seat"], 1, "{rejoined}");

    let _ = stop.send(());
}

#[tokio::test]
async fn rename_in_lobby_and_game() {
    let (addr, stop) = start_server().await;
    let url = format!("ws://{addr}");
    let mut a = Client::connect(&url).await;
    let mut b = Client::connect(&url).await;

    // вне комнаты rename ничего не делает
    b.send(json!({ "t": "rename", "name": "Никто" })).await;

    let code = create_room(&mut a, "Хост").await;
    b.send(json!({ "t": "join", "code": code, "name": "Гость" })).await;
    b.wait_for(|m| m["t"] == "joined").await;

    // в лобби: новое имя видят все
    b.send(json!({ "t": "rename", "name": "  Вася  " })).await;
    a.wait_for(|m| m["t"] == "roster" && m["players"][1]["name"] == "Вася").await;
    b.wait_for(|m| m["t"] == "roster" && m["players"][1]["name"] == "Вася").await;

    // занятое (без учёта регистра) и пустое имя — отказ
    b.send(json!({ "t": "rename", "name": "хост" })).await;
    let fail = b.wait_for(|m| m["t"] == "fail").await;
    assert_eq!(fail["reason"], "name-taken", "{fail}");
    b.send(json!({ "t": "rename", "name": "   " })).await;
    let fail = b.wait_for(|m| m["t"] == "fail").await;
    assert_eq!(fail["reason"], "bad-name", "{fail}");

    // посреди партии: переименоваться может и хост, партия не прерывается
    a.send(json!({ "t": "start", "names": ["Хост", "Вася"] })).await;
    b.wait_for(|m| m["t"] == "started").await;
    a.send(json!({ "t": "rename", "name": "Босс" })).await;
    let roster = b.wait_for(|m| m["t"] == "roster" && m["players"][0]["name"] == "Босс").await;
    assert_eq!(roster["started"], true, "{roster}");
    b.send(json!({ "t": "rename", "name": "Петя" })).await;
    a.wait_for(|m| m["t"] == "roster" && m["players"][1]["name"] == "Петя").await;

    // вернувшийся занимает место по новому имени, хотя раньше есть и другие свободные
    let mut c = Client::connect(&url).await;
    c.send(json!({ "t": "join", "code": code, "name": "Третий" })).await;
    c.wait_for(|m| m["t"] == "joined").await;
    c.send(json!({ "t": "rename", "name": "Новый" })).await;
    a.wait_for(|m| m["t"] == "roster" && m["players"][2]["name"] == "Новый").await;
    b.close().await;
    c.close().await;
    a.wait_for(|m| {
        m["t"] == "roster" && m["players"][1]["connected"] == false && m["players"][2]["connected"] == false
    })
    .await;
    let mut c2 = Client::connect(&url).await;
    c2.send(json!({ "t": "join", "code": code, "name": "Новый" })).await;
    let rejoined = c2.wait_for(|m| m["t"] == "joined").await;
    assert_eq!(rejoined["seat"], 2, "{rejoined}");

    let _ = stop.send(());
}

#[tokio::test]
async fn foreign_origin_rejected_with_4403() {
    let origins = parse_origins("https://site.dev");
    let (addr, stop) = start_server_with(origins).await;
    let url = format!("ws://{addr}");

    // чужой сайт — подключение закрывается с кодом 4403
    let mut evil = Client::connect_with_origin(&url, "https://evil.dev").await;
    let mut close_code = None;
    while let Some(next) = evil.ws.next().await {
        if let Ok(WsMessage::Close(frame)) = next {
            close_code = frame.map(|f| f.code);
            break;
        }
    }
    assert_eq!(close_code.map(u16::from), Some(4403));

    // без Origin (не браузер) — пускаем, даже со списком
    let mut plain = Client::connect(&url).await;
    plain.send(json!({ "t": "hello", "v": 1 })).await;
    let welcome = plain.wait_for(|m| m["t"] == "welcome").await;
    assert_eq!(welcome["v"], 1, "{welcome}");

    let _ = stop.send(());
}

#[test]
fn origin_rules() {
    let parsed = parse_origins("https://site.dev,*.site.dev,http://localhost:*");
    let allowed = parsed.as_ref();
    assert!(is_allowed_origin(Some("https://site.dev"), allowed));
    assert!(is_allowed_origin(Some("http://localhost:3000"), allowed));
    assert!(is_allowed_origin(Some("http://localhost"), allowed));
    assert!(is_allowed_origin(Some("https://branch.site.dev"), allowed));
    assert!(!is_allowed_origin(Some("https://evil.dev"), allowed));
    // атака поддоменом: site.dev в середине чужого имени
    assert!(!is_allowed_origin(Some("https://site.dev.evil.example"), allowed));
    assert!(!is_allowed_origin(Some("http://localhost.evil.example"), allowed));
    // порт после localhost:* должен быть цифровым
    assert!(!is_allowed_origin(Some("http://localhost:abc"), allowed));
    // без Origin (не браузер) — пускаем, даже когда список задан
    assert!(is_allowed_origin(None, allowed));
    // пустой список — без проверки
    assert!(is_allowed_origin(Some("https://evil.dev"), None));

    assert_eq!(
        parse_origins("https://site.dev/, *.x.dev"),
        Some(vec!["https://site.dev".to_string(), "*.x.dev".to_string()])
    );
    assert_eq!(parse_origins("  ,  "), None);
}

#[test]
fn clean_names() {
    assert_eq!(clean_name(Some(&json!("  Игорь  ")), None), Some("Игорь".to_string()));
    assert_eq!(clean_name(Some(&json!("")), Some("X")), Some("X".to_string()));
    assert_eq!(clean_name(None, Some("Хост")), Some("Хост".to_string()));
    assert_eq!(clean_name(None, None), None);
    // не-строки заменяются запасным именем
    assert_eq!(clean_name(Some(&json!(42)), Some("Хост")), Some("Хост".to_string()));
    // управляющие символы запрещены
    assert_eq!(clean_name(Some(&json!("a\u{1}b")), None), None);
    assert_eq!(clean_name(Some(&json!("a\u{1}b")), Some("X")), Some("X".to_string()));
    // длина — не больше 16
    let long = "я".repeat(20);
    assert_eq!(clean_name(Some(&json!(long)), None).unwrap().chars().count(), 16);
    assert_eq!(clean_name(Some(&json!("ok")), None), Some("ok".to_string()));
}
