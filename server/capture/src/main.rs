//! Сервер сетевой игры The Capture.
//!
//! Сервер не считает бой: его ведёт браузер хоста (создателя комнаты) — та же симуляция,
//! что в одиночной игре. Гости шлют хосту свой «пульт» (движение, прицел, огонь), хост рассылает
//! снимки состояния. Сервер держит комнаты с кодами приглашения и лобби (места, команды,
//! готовность, настройки хоста), пересылает сообщения, держит место после обрыва связи
//! и защищается лимитами на размер и частоту сообщений, число комнат и подключений.
//!
//! Протокол — JSON в текстовых кадрах WebSocket, снимки можно слать двоичными кадрами.
//! Клиент → сервер:
//!   {"t":"create","name":"Искра","seats":4,"settings":{…}}  создать комнату (seats 2–20, settings — что угодно до 4 КБ)
//!   {"t":"join","room":"AB3CD","name":"Ёж","token":"…"}     войти по коду; с token — вернуться на своё место
//!   {"t":"leave"}                                            выйти из комнаты
//!   {"t":"lobby","seats":3,"teams":2,"bots":[1,2],"settings":{…}}  хост: места, команды (0 — нет), ботов в командах
//!   {"t":"name","name":"Ёж"}                                 сменить своё имя
//!   {"t":"team","team":1,"player":2}                         сменить команду (себе; хост — любому); только поровну
//!   {"t":"ready","ready":true}                               готов / не готов
//!   {"t":"kick","player":2}                                  хост: выгнать
//!   {"t":"start"} / {"t":"end"}                              хост: начать бой / вернуть всех в лобби
//!   {"t":"send","to":2,"d":{…}}                              хост: игроку 2 (без "to" — всем); гость: только хосту
//!   двоичный кадр [кому][данные]                             то же для снимков; кому = 0 — всем
//!   {"t":"ping"}                                             → {"t":"pong"}
//! Сервер → клиент:
//!   {"t":"room","room":"AB3CD","you":2,"token":"…","host":1,"phase":"lobby","seats":4,"max":20,"teams":2,"bots":[1,2],
//!    "settings":{…},"players":[{"id":1,"name":"Искра","team":0,"ready":false,"away":false}]}
//!   {"t":"start","seed":123}  {"t":"end","reason":"host"|"host_left"}
//!   {"t":"msg","from":1,"d":{…}}   двоичный кадр [от кого][данные]
//!   {"t":"error","code":"not_found","text":"…"}  {"t":"left","reason":"kicked"?}  {"t":"pong"}
//!
//! Настройки — переменные окружения: PORT (8083), BIND (0.0.0.0), ALLOWED_ORIGINS
//! (через запятую, «*.pages.dev» — все поддомены; пусто — любые), RUST_LOG.
//! TLS здесь нет: шифрует Caddy (server/Caddyfile).

mod hub;

use std::net::SocketAddr;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::extract::ws::{CloseFrame, Message, Utf8Bytes, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::serve::ListenerExt;
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::value::RawValue;
use tokio::sync::mpsc;
use tracing::{info, warn};

use hub::{error_msg, Hub, Tx, ROOM_CODE_LEN};

const MAX_ROOMS: usize = 500;
const MAX_CONNECTIONS: usize = 2000;
const MAX_MESSAGE_BYTES: usize = 64 * 1024;
const OUTBOX: usize = 512; // очередь исходящих на игрока; переполнилась — клиент не успевает
const IDLE_TIMEOUT: Duration = Duration::from_secs(45);
const PING_EVERY: Duration = Duration::from_secs(15);
const SWEEP_EVERY: Duration = Duration::from_secs(5);
const CLOSE_DRAIN: Duration = Duration::from_secs(2);
// Хост шлёт снимки 20–30 раз в секунду, гости — пульт столько же; плюс события боя.
const RATE_PER_SEC: f64 = 120.0;
const RATE_BURST: f64 = 240.0;

struct App {
    hub: Mutex<Hub>,
    next_id: AtomicU64,
    connections: AtomicUsize,
    allowed_origins: Vec<String>,
}

fn origin_allowed(allowed: &[String], origin: Option<&str>) -> bool {
    if allowed.is_empty() {
        return true;
    }
    let Some(origin) = origin else { return false };
    let host = origin.split("://").nth(1).unwrap_or(origin);
    allowed.iter().any(|a| {
        if let Some(suffix) = a.strip_prefix("*.") {
            host == suffix || host.ends_with(&format!(".{suffix}"))
        } else if let Some(prefix) = a.strip_suffix(":*") {
            // «http://localhost:*» — любой порт
            origin == prefix || origin.strip_prefix(prefix).is_some_and(|rest| rest.starts_with(':'))
        } else {
            a == origin || a == host
        }
    })
}

// Входящее сообщение. Настройки лобби и полезная нагрузка "d" не разбираются — хранятся и пересылаются как есть.
#[derive(Deserialize)]
struct Incoming<'a> {
    t: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    room: Option<String>,
    #[serde(default)]
    token: Option<String>,
    #[serde(default)]
    seats: Option<u8>,
    #[serde(default)]
    team: Option<u8>,
    #[serde(default)]
    teams: Option<u8>,
    #[serde(default)]
    bots: Option<Vec<u8>>,
    #[serde(default)]
    player: Option<u8>,
    #[serde(default)]
    ready: Option<bool>,
    #[serde(default)]
    to: Option<u8>,
    #[serde(borrow, default)]
    settings: Option<&'a RawValue>,
    #[serde(borrow, default)]
    d: Option<&'a RawValue>,
}

// --- Подключение ---

async fn ws_handler(ws: WebSocketUpgrade, headers: HeaderMap, State(app): State<Arc<App>>) -> Response {
    let origin = headers.get(header::ORIGIN).and_then(|v| v.to_str().ok());
    if !origin_allowed(&app.allowed_origins, origin) {
        warn!(?origin, "чужой Origin — отказ");
        return (StatusCode::FORBIDDEN, "origin not allowed").into_response();
    }
    if app.connections.load(Ordering::Relaxed) >= MAX_CONNECTIONS {
        return (StatusCode::SERVICE_UNAVAILABLE, "server is full").into_response();
    }
    ws.max_message_size(MAX_MESSAGE_BYTES)
        .max_frame_size(MAX_MESSAGE_BYTES)
        .on_upgrade(move |socket| client(socket, app))
}

async fn client(socket: WebSocket, app: Arc<App>) {
    app.connections.fetch_add(1, Ordering::Relaxed);
    let cid = app.next_id.fetch_add(1, Ordering::Relaxed);
    let (mut sink, mut stream) = socket.split();
    let (tx, mut rx) = mpsc::channel::<Message>(OUTBOX);

    // Писатель: очередь исходящих + пинг, чтобы прокси и мобильные сети не рвали тишину
    let writer = tokio::spawn(async move {
        let mut ping = tokio::time::interval(PING_EVERY);
        ping.tick().await;
        loop {
            tokio::select! {
                msg = rx.recv() => {
                    let Some(msg) = msg else { break };
                    let close = matches!(msg, Message::Close(_));
                    if sink.send(msg).await.is_err() || close { break; }
                }
                _ = ping.tick() => {
                    if sink.send(Message::Ping(Vec::new().into())).await.is_err() { break; }
                }
            }
        }
    });

    let mut tokens = RATE_BURST;
    let mut last_refill = Instant::now();
    // Почему закрываем сами (None — клиент ушёл сам или связь оборвалась)
    let mut kick: Option<(u16, &'static str)> = None;

    loop {
        let next = match tokio::time::timeout(IDLE_TIMEOUT, stream.next()).await {
            Ok(Some(Ok(msg))) => msg,
            Ok(_) => break, // обрыв или ошибка
            Err(_) => {
                kick = Some((1001, "idle"));
                break;
            }
        };
        let counted = matches!(next, Message::Text(_) | Message::Binary(_));
        if counted {
            // Ограничение частоты (ведро токенов)
            let now = Instant::now();
            tokens = (tokens + now.duration_since(last_refill).as_secs_f64() * RATE_PER_SEC).min(RATE_BURST);
            last_refill = now;
            if tokens < 1.0 {
                let _ = tx.try_send(error_msg("rate_limited", "Слишком много сообщений."));
                kick = Some((1008, "rate limited"));
                break;
            }
            tokens -= 1.0;
        }
        let keep = match next {
            Message::Text(text) => handle_text(&app, cid, &tx, &text),
            Message::Binary(frame) => {
                app.hub.lock().unwrap().relay_binary(cid, &frame);
                true
            }
            Message::Close(_) => break,
            _ => true, // Ping/Pong — только как признак жизни
        };
        if !keep || tx.is_closed() {
            kick = Some((1008, "too slow")); // клиент не успевает читать — отключаем, чтобы не держать память
            break;
        }
    }

    if let Some((code, reason)) = kick {
        // Прощаемся кадром Close и дочитываем, что клиент успел прислать: иначе система оборвёт
        // соединение сбросом, и клиент может не получить последние сообщения (например, rate_limited).
        let _ = tx.try_send(Message::Close(Some(CloseFrame { code, reason: reason.into() })));
        let _ = tokio::time::timeout(CLOSE_DRAIN, async { while let Some(Ok(_)) = stream.next().await {} }).await;
    }

    // Обрыв — место ещё подождёт игрока (см. hub::RECONNECT_GRACE); после "leave" его уже нет.
    app.hub.lock().unwrap().disconnect(cid);
    drop(tx);
    let _ = writer.await;
    app.connections.fetch_sub(1, Ordering::Relaxed);
}

/// Обрабатывает одно текстовое сообщение. false — подключение пора закрыть.
fn handle_text(app: &App, cid: u64, tx: &Tx, text: &Utf8Bytes) -> bool {
    let Ok(msg) = serde_json::from_str::<Incoming>(text.as_str()) else {
        return tx.try_send(error_msg("bad_request", "Не удалось разобрать сообщение.")).is_ok();
    };
    let mut hub = app.hub.lock().unwrap();
    let settings = msg.settings.map(|s| s.get());

    let result = match msg.t.as_str() {
        "ping" => return tx.try_send(Message::Text(r#"{"t":"pong"}"#.into())).is_ok(),
        "create" => {
            if hub.rooms.len() >= MAX_ROOMS {
                Err(("server_full", "Сервер переполнен, попробуй позже."))
            } else {
                hub.create(cid, tx.clone(), msg.name.as_deref().unwrap_or(""), msg.seats, settings);
                Ok(())
            }
        }
        "join" => {
            let code: String = msg.room.as_deref().unwrap_or("").trim().to_uppercase().chars().take(ROOM_CODE_LEN).collect();
            hub.join(cid, tx.clone(), &code, msg.name.as_deref().unwrap_or(""), msg.token.as_deref())
        }
        "leave" => {
            hub.leave(cid);
            return tx.try_send(Message::Text(r#"{"t":"left"}"#.into())).is_ok();
        }
        "lobby" => hub.set_lobby(cid, msg.seats, msg.teams, msg.bots, settings),
        "name" => hub.set_name(cid, msg.name.as_deref().unwrap_or("")),
        "team" => match msg.team {
            Some(team) => hub.set_team(cid, team, msg.player),
            None => Err(("bad_request", "Не указана команда.")),
        },
        "ready" => hub.set_ready(cid, msg.ready.unwrap_or(true)),
        "kick" => match msg.player {
            Some(player) => hub.kick(cid, player),
            None => Err(("bad_request", "Не указан игрок.")),
        },
        "start" => hub.start(cid),
        "end" => hub.end(cid),
        "send" => {
            if let Some(d) = msg.d {
                hub.relay_text(cid, msg.to, d.get());
            }
            Ok(())
        }
        _ => Err(("bad_request", "Неизвестная команда.")),
    };
    match result {
        Ok(()) => true,
        Err((code, text)) => tx.try_send(error_msg(code, text)).is_ok(),
    }
}

// --- Запуск ---

async fn health(State(app): State<Arc<App>>) -> String {
    let hub = app.hub.lock().unwrap();
    format!(
        "capture-server ok: rooms {}, players {}, connections {}\n",
        hub.rooms.len(),
        hub.players_total(),
        app.connections.load(Ordering::Relaxed)
    )
}

/// `capture-server --health`: проверка для Docker HEALTHCHECK (в образе нет curl).
/// Успех — если на PORT принимаются TCP-подключения.
fn health_check() -> ! {
    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8083);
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
        // без цветовых кодов в docker logs
        .with_ansi(std::io::IsTerminal::is_terminal(&std::io::stdout()))
        .with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8083);
    let bind = std::env::var("BIND").unwrap_or_else(|_| "0.0.0.0".into());
    let addr: SocketAddr = format!("{bind}:{port}").parse().expect("неверные BIND/PORT");
    let allowed_origins: Vec<String> = std::env::var("ALLOWED_ORIGINS")
        .unwrap_or_default()
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    let app = Arc::new(App {
        hub: Mutex::new(Hub::new()),
        next_id: AtomicU64::new(1),
        connections: AtomicUsize::new(0),
        allowed_origins,
    });
    if app.allowed_origins.is_empty() {
        warn!("ALLOWED_ORIGINS не задан — подключаться можно с любого сайта");
    }

    // Освобождаем места тех, кто не вернулся после обрыва
    let sweeper = app.clone();
    tokio::spawn(async move {
        let mut every = tokio::time::interval(SWEEP_EVERY);
        loop {
            every.tick().await;
            sweeper.hub.lock().unwrap().sweep(Instant::now());
        }
    });

    let router = Router::new()
        .route("/", get(health))
        .route("/ws", get(ws_handler))
        .with_state(app);

    info!("слушаю ws://{addr}/ws");
    // TCP_NODELAY: снимки боя — мелкие кадры 20 раз в секунду; без него система копит их
    // (алгоритм Нейгла) и отдаёт пачками — у гостей рывки и микрофризы.
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("порт занят или недоступен")
        .tap_io(|tcp| {
            if let Err(err) = tcp.set_nodelay(true) {
                warn!("не удалось включить TCP_NODELAY: {err}");
            }
        });
    axum::serve(listener, router)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("сервер остановился с ошибкой");
}

#[cfg(test)]
mod tests {
    use super::origin_allowed;

    #[test]
    fn origins() {
        let allowed: Vec<String> = ["https://minoyo-games.pages.dev", "*.minoyo-games.pages.dev", "http://localhost:*"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        assert!(origin_allowed(&allowed, Some("https://minoyo-games.pages.dev")));
        assert!(origin_allowed(&allowed, Some("https://branch.minoyo-games.pages.dev")));
        assert!(origin_allowed(&allowed, Some("http://localhost:8766")));
        assert!(!origin_allowed(&allowed, Some("https://evil.example")));
        assert!(!origin_allowed(&allowed, Some("http://localhost.evil.example")));
        assert!(!origin_allowed(&allowed, None));
        assert!(origin_allowed(&[], None));
    }
}
