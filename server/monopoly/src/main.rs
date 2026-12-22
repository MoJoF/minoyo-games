//! Сервер сетевой игры «Монополия».
//!
//! Комната по коду (6 символов), хост (создатель комнаты, seat 0) ведёт партию сам:
//! он присылает снимок состояния, сервер рассылает его остальным; намерения игроков
//! (бросок, ответ в модальном окне, постройка) идут обратно хосту. Сервер не считает
//! правила — он лишь проверяет, кто что может слать, и поддерживает состав комнаты.
//!
//! Протокол — JSON в текстовых кадрах WebSocket (как в прежнем server/index.mjs).
//! Клиент → сервер:
//!   hello   { v }                      — представиться; ответ welcome { id, v }
//!   create  { name }                   — открыть комнату (хост, seat 0); ответ opened { code, seat }
//!   match   { name }                   — подбор игры: сервер соберёт комнату из желающих
//!   unmatch {}                         — выйти из очереди подбора
//!   join    { code, name }             — войти по коду; ответ joined { code, seat } | fail { reason }
//!   leave   {}                         — выйти из комнаты
//!   start   { names }                  — хост: начать игру, names — имена игроков (2..6)
//!   reset   {}                         — хост: вернуться в меню (состав комнаты сохраняется)
//!   state   { s }                      — хост: снимок состояния игры для остальных
//!   intent  { k, v }                   — игрок: намерение (action/modal/build/sell/mort/unmort/trade) → хосту
//!   ping    {}                         — ответ pong {}
//! Сервер → клиент:
//!   welcome { id, v } | opened { code, seat } | joined { code, seat } | fail { reason }
//!   roster  { players:[{ seat, name, connected, spectator }], started, count }
//!   started { names, count }           — игра началась
//!   state   { s }                      — снимок состояния (от хоста)
//!   intent  { from, k, v }             — намерение игрока (только хосту)
//!   closed  { reason }                 — комната закрыта (хост вышел)
//!   pong    {}
//!
//! Настройки: --port N (8084) или переменная окружения PORT; --origins «адрес,адрес»
//! или MONOPOLY_ORIGINS («*.домен» — домен и поддомены, «http://localhost:*» — любой порт;
//! пусто — без проверки). TLS не нужен: наружу сервер идёт через Caddy (server/Caddyfile).

mod hub;

#[cfg(test)]
mod tests;

use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::extract::{FromRequestParts, State};
use axum::http::header;
use axum::response::{IntoResponse, Response};
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::Value;
use tracing::{info, warn};

use hub::Hub;

/// Порт по умолчанию: 8081 — Supermarket, 8082 — Арканоид, 8083 — Capture.
pub const DEFAULT_PORT: u16 = 8084;
const PROTOCOL_VERSION: u32 = 1;
/// Наибольшее сообщение, байт (снимок состояния с запасом).
const MAX_MESSAGE_BYTES: usize = 64 * 1024;
/// Сколько неверных сообщений терпит сервер, потом отключает.
const MAX_BAD_MESSAGES: u32 = 20;
/// Проверочные ping'и каждые 30 с, чтобы мёртвые соединения закрывались.
const PING_EVERY: Duration = Duration::from_secs(30);
const MAX_NAME_LENGTH: usize = 16;

/// Имя игрока: обрезанные пробелы, без управляющих символов; пусто — fallback или None.
/// Длина — не больше 16 единиц UTF-16, как slice(0, 16) в прежнем сервере.
pub fn clean_name(value: Option<&Value>, fallback: Option<&str>) -> Option<String> {
    match value {
        Some(Value::String(text)) => clean_str(Some(text.as_str()), fallback),
        _ => fallback.map(str::to_string),
    }
}

/// То же, что clean_name, но для уже строкового значения.
pub fn clean_str(value: Option<&str>, fallback: Option<&str>) -> Option<String> {
    let Some(text) = value else {
        return fallback.map(str::to_string);
    };
    // trim в JS убирает и BOM (\u{feff}) — держимся того же
    let trimmed = text.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}');
    let cut: Vec<u16> = trimmed.encode_utf16().take(MAX_NAME_LENGTH).collect();
    let name = String::from_utf16_lossy(&cut);
    // Управляющие символы запрещены в именах.
    let has_control = name.chars().any(|c| matches!(c, '\u{0}'..='\u{1f}' | '\u{7f}'));
    if name.is_empty() || has_control {
        return fallback.map(str::to_string);
    }
    Some(name)
}

/// Можно ли подключаться со страницы этого сайта: allowed — список адресов;
/// '*.домен' — домен и все его поддомены (как в arkanoid/capture);
/// 'http://localhost:*' — любой порт. None — без проверки (разработка, тесты).
/// Без заголовка Origin (не браузер) — пускаем: проверка защищает от чужих сайтов,
/// которые открыли бы игру с этим сервером в браузере игрока.
pub fn is_allowed_origin(origin: Option<&str>, allowed: Option<&Vec<String>>) -> bool {
    let Some(allowed) = allowed else { return true };
    let Some(origin) = origin else { return true };
    if origin.is_empty() {
        return true;
    }
    let host = origin.split("://").nth(1).filter(|s| !s.is_empty()).unwrap_or(origin);
    allowed.iter().any(|rule| {
        if let Some(suffix) = rule.strip_prefix("*.") {
            host == suffix || host.ends_with(&format!(".{suffix}"))
        } else if let Some(base) = rule.strip_suffix(":*") {
            // 'http://localhost:*' — базовый адрес и любой порт, но только цифровой
            origin == base
                || origin
                    .strip_prefix(&format!("{base}:"))
                    .is_some_and(|rest| !rest.is_empty() && rest.bytes().all(|b| b.is_ascii_digit()))
        } else {
            origin == rule
        }
    })
}

/// Список сайтов из строки «адрес,адрес» (MONOPOLY_ORIGINS, --origins); пусто — без проверки.
pub fn parse_origins(text: &str) -> Option<Vec<String>> {
    let list: Vec<String> = text
        .split(',')
        .map(|s| s.trim().trim_end_matches('/').to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if list.is_empty() { None } else { Some(list) }
}

/// Код из сообщения: как String(msg.code ?? '') в прежнем сервере.
fn code_text(value: Option<&Value>) -> String {
    match value {
        None | Some(Value::Null) => String::new(),
        Some(Value::String(text)) => text.clone(),
        Some(other) => other.to_string(),
    }
}

// Входящее сообщение. Значения не разбираются жёстко — как и в node, где лишние
// поля игнорируются, а нестроковый name просто заменяется запасным.
#[derive(Deserialize)]
struct Incoming {
    t: String,
    #[serde(default)]
    name: Option<Value>,
    #[serde(default)]
    code: Option<Value>,
    #[serde(default)]
    names: Option<Value>,
    #[serde(default)]
    s: Option<Value>,
    #[serde(default)]
    k: Option<Value>,
    #[serde(default)]
    v: Option<Value>,
}

/// Итог обработки сообщения: плохие сообщения копятся и в итоге закрывают соединение.
enum Outcome {
    Ok,
    /// Неизвестная команда — ближе к close 1008.
    Bad,
    /// Ошибка обработчика — ближе к close 1011.
    Failed(String),
}

struct App {
    hub: Mutex<Hub>,
    allowed_origins: Option<Vec<String>>,
}

/// Сервер целиком: комнаты, очередь подбора и список разрешённых Origin.
fn new_app(allowed_origins: Option<Vec<String>>) -> Arc<App> {
    let seed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(1)
        | 1;
    Arc::new(App { hub: Mutex::new(Hub::new(seed)), allowed_origins })
}

fn router(app: Arc<App>) -> Router {
    // WebSocket и health — на одном порту, любой путь (как в прежнем сервере).
    Router::new().fallback(entry).with_state(app)
}

/// Любой GET — health для docker и curl; WebSocket-апгрейд — на любом пути.
async fn entry(State(app): State<Arc<App>>, req: axum::extract::Request) -> Response {
    let origin = req.headers().get(header::ORIGIN).and_then(|v| v.to_str().ok()).map(str::to_string);
    let is_ws = req
        .headers()
        .get(header::UPGRADE)
        .is_some_and(|v| v.as_bytes().eq_ignore_ascii_case(b"websocket"));
    if is_ws {
        let (mut parts, _body) = req.into_parts();
        match WebSocketUpgrade::from_request_parts(&mut parts, &()).await {
            Ok(ws) => {
                return ws
                    .max_message_size(MAX_MESSAGE_BYTES)
                    .max_frame_size(MAX_MESSAGE_BYTES)
                    .on_upgrade(move |socket| client(socket, app, origin))
                    .into_response();
            }
            Err(rejection) => return rejection.into_response(),
        }
    }
    health_response(&app)
}

/// Health: состав комнат и число соединений.
fn health_response(app: &App) -> Response {
    let hub = app.hub.lock().unwrap();
    let text = format!(
        "monopoly-server ok: rooms {}, connections {}\n",
        hub.rooms_count(),
        hub.connections()
    );
    ([(header::CONTENT_TYPE, "text/plain; charset=utf-8")], text).into_response()
}

async fn client(socket: WebSocket, app: Arc<App>, origin: Option<String>) {
    // Origin — как в node: соединение принимается, но сразу закрывается с 4403.
    if !is_allowed_origin(origin.as_deref(), app.allowed_origins.as_ref()) {
        warn!("отклонён Origin: {}", origin.as_deref().unwrap_or("—"));
        let (mut sink, _stream) = socket.split();
        let _ = sink.send(Message::Close(Some(CloseFrame { code: 4403, reason: "origin not allowed".into() }))).await;
        return;
    }

    let (mut sink, mut stream) = socket.split();
    let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel::<Message>();
    let id = app.hub.lock().unwrap().connect(tx.clone());

    // Писатель: очередь исходящих; после Close — соединение закрывается,
    // как readyState = CLOSING в прежнем сервере (поздние сообщения отбрасываются).
    let writer = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            let close = matches!(msg, Message::Close(_));
            if sink.send(msg).await.is_err() || close {
                break;
            }
        }
    });

    let mut bad: u32 = 0;
    let mut awaiting_pong = false;
    let mut ping = tokio::time::interval(PING_EVERY);
    ping.tick().await; // первый ping — через интервал после подключения

    loop {
        let text = tokio::select! {
            next = stream.next() => match next {
                Some(Ok(Message::Text(text))) => text.to_string(),
                // Бинарные кадры в node тоже попадают в JSON.parse — принимаем и их.
                Some(Ok(Message::Binary(frame))) => String::from_utf8_lossy(&frame).into_owned(),
                Some(Ok(Message::Ping(data))) => {
                    let _ = tx.send(Message::Pong(data));
                    continue;
                }
                Some(Ok(Message::Pong(_))) => {
                    awaiting_pong = false; // признак жизни, как ws.on('pong') в node
                    continue;
                }
                Some(Ok(Message::Close(_))) | Some(Err(_)) | None => break,
            },
            _ = ping.tick() => {
                // Два ping'а без ответа — соединение мёртвое, умерщвляем (как terminate в node).
                if awaiting_pong {
                    break;
                }
                awaiting_pong = true;
                if tx.send(Message::Ping(Vec::new().into())).is_err() {
                    break;
                }
                continue;
            }
        };

        // Разбор сообщения: неверное увеличивает счётчик плохих и может закрыть соединение.
        let msg = match serde_json::from_str::<Incoming>(&text) {
            Ok(msg) => msg,
            Err(_) => {
                bad += 1;
                if bad > MAX_BAD_MESSAGES {
                    let _ = tx.send(Message::Close(Some(CloseFrame { code: 1008, reason: "bad messages".into() })));
                    break;
                }
                continue;
            }
        };

        let outcome = match app.hub.lock() {
            Ok(mut hub) => handle(&mut hub, id, &msg),
            Err(_) => Outcome::Failed("мьютекс комнат повреждён".to_string()),
        };
        match outcome {
            Outcome::Ok => {}
            Outcome::Bad => {
                bad += 1;
                if bad > MAX_BAD_MESSAGES {
                    let _ = tx.send(Message::Close(Some(CloseFrame { code: 1008, reason: "bad messages".into() })));
                    break;
                }
            }
            Outcome::Failed(error) => {
                warn!("ошибка сообщения: {error}");
                bad += 1;
                if bad > MAX_BAD_MESSAGES {
                    let _ = tx.send(Message::Close(Some(CloseFrame { code: 1011, reason: "error".into() })));
                    break;
                }
            }
        }
    }

    // Отключение — как обработчик 'close' в node: выйти из очереди и комнаты,
    // затем дождаться писателя (после удаления из коннектов rx закроется).
    app.hub.lock().unwrap().disconnect(id);
    drop(tx);
    let _ = writer.await;
}

/// Обрабатывает одно сообщение — в точности как handle в прежнем сервере.
fn handle(hub: &mut Hub, id: u64, msg: &Incoming) -> Outcome {
    match msg.t.as_str() {
        "hello" => {
            let welcome = hub.new_id();
            hub.send(id, serde_json::json!({ "t": "welcome", "id": welcome, "v": PROTOCOL_VERSION }));
        }
        "ping" => hub.send(id, serde_json::json!({ "t": "pong" })),
        "create" => hub.create(id, msg.name.as_ref()),
        "join" => {
            let code = code_text(msg.code.as_ref());
            hub.join(id, &code, msg.name.as_ref());
        }
        "leave" => hub.leave(id),
        "rename" => hub.rename(id, msg.name.as_ref()),
        "match" => hub.match_make(id, msg.name.as_ref()),
        "unmatch" => hub.unmatch(id),
        "start" => hub.start(id, msg.names.as_ref()),
        "reset" => hub.reset(id),
        "state" => hub.state(id, msg.s.as_ref()),
        "intent" => hub.intent(id, msg.k.as_ref(), msg.v.as_ref()),
        _ => return Outcome::Bad,
    }
    Outcome::Ok
}

/// Значение `--port` / `--origins`: как argOf в прежнем сервере (первое вхождение флага).
fn arg_of(args: &[String], name: &str, default: String) -> String {
    args.iter()
        .position(|a| a == name)
        .and_then(|i| args.get(i + 1))
        .cloned()
        .unwrap_or(default)
}

/// `monopoly-server --health`: проверка для Docker HEALTHCHECK (в образе нет curl).
/// Успех — если на PORT принимаются TCP-подключения.
fn health_check() -> ! {
    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(DEFAULT_PORT);
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let ok = std::net::TcpStream::connect_timeout(&addr, Duration::from_secs(3)).is_ok();
    std::process::exit(if ok { 0 } else { 1 });
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut signal) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            signal.recv().await;
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    info!("останавливаюсь");
}

#[tokio::main]
async fn main() {
    if std::env::args().any(|a| a == "--health") {
        health_check();
    }
    tracing_subscriber::fmt()
        // без цветовых кодов в docker logs / journalctl
        .with_ansi(std::io::IsTerminal::is_terminal(&std::io::stdout()))
        .with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let args: Vec<String> = std::env::args().skip(1).collect();
    let port_text = arg_of(
        &args,
        "--port",
        std::env::var("PORT").ok().filter(|s| !s.is_empty()).unwrap_or_else(|| DEFAULT_PORT.to_string()),
    );
    let port: u16 = match port_text.trim().parse() {
        Ok(port) => port,
        Err(error) => {
            eprintln!("не удалось запустить сервер: неверный порт {port_text:?} ({error})");
            std::process::exit(1);
        }
    };
    let origins_text = arg_of(&args, "--origins", std::env::var("MONOPOLY_ORIGINS").unwrap_or_default());
    let allowed_origins = parse_origins(&origins_text);

    let app = new_app(allowed_origins);
    if app.allowed_origins.is_none() {
        warn!("MONOPOLY_ORIGINS не задан — подключаться можно с любого сайта");
    }

    let addr: SocketAddr = format!("0.0.0.0:{port}").parse().expect("неверный порт");
    let listener = tokio::net::TcpListener::bind(addr).await.expect("порт занят или недоступен");
    let actual = listener.local_addr().map(|a| a.port()).unwrap_or(port);
    info!("monopoly-server: порт {actual} (по умолчанию {DEFAULT_PORT})");

    axum::serve(listener, router(app))
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("сервер остановился с ошибкой");
}
