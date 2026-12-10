//! Сервер онлайн-режима Арканоида.
//!
//! Сервер не считает физику: игру ведёт браузер хоста (создателя комнаты), остальные
//! присылают ему управление. Здесь — комнаты с кодами приглашения (до 4 игроков),
//! пересылка сообщений между хостом и гостями, передача роли хоста, если он ушёл,
//! и защита: лимиты на размер и частоту сообщений, число комнат и подключений.
//!
//! Протокол — JSON в текстовых кадрах WebSocket.
//! Клиент → сервер:
//!   {"t":"create","name":"Вася"}            создать комнату
//!   {"t":"join","room":"AB3CD","name":"Петя"} войти по коду
//!   {"t":"leave"}                            выйти из комнаты
//!   {"t":"send","to":2,"d":{…}}              хост: игроку 2 (без "to" — всем остальным);
//!                                            гость: только хосту ("to" не нужен)
//!   {"t":"ping"}                             → {"t":"pong"}
//! Сервер → клиент:
//!   {"t":"room","room":"AB3CD","you":1,"host":1,"players":[{"id":1,"name":"Вася","slot":0}],"max":4}
//!   {"t":"msg","from":1,"d":{…}}
//!   {"t":"error","code":"not_found","text":"…"}
//!   {"t":"left"}
//!   {"t":"pong"}
//!
//! Настройки — переменные окружения: PORT (8082), BIND (0.0.0.0), TLS_CERT и TLS_KEY
//! (пути к PEM; без них — обычный ws://, например за nginx), ALLOWED_ORIGINS
//! (через запятую, можно «*.pages.dev»; пусто — любые), RUST_LOG.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use axum::extract::ws::{Message, Utf8Bytes, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::value::RawValue;
use tokio::sync::mpsc;
use tracing::{info, warn};

const MAX_PLAYERS: usize = 4;
const MAX_ROOMS: usize = 500;
const MAX_CONNECTIONS: usize = 2000;
const MAX_MESSAGE_BYTES: usize = 64 * 1024;
const MAX_NAME_CHARS: usize = 16;
const ROOM_CODE_LEN: usize = 5;
// Без похожих символов (0/O, 1/I/L), чтобы код легко продиктовать
const ROOM_ALPHABET: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const OUTBOX: usize = 512; // очередь исходящих на игрока; переполнилась — клиент не успевает
const IDLE_TIMEOUT: Duration = Duration::from_secs(45);
const PING_EVERY: Duration = Duration::from_secs(15);
// Ограничение частоты: хост шлёт снимки 30 раз в секунду, гости — управление
const RATE_PER_SEC: f64 = 120.0;
const RATE_BURST: f64 = 240.0;

// --- Комнаты ---

struct Player {
    id: u64,
    name: String,
    slot: u8,
    tx: mpsc::Sender<Message>,
}

struct Room {
    host: u64,
    players: Vec<Player>, // в порядке входа: следующий хост — первый в списке
}

#[derive(Default)]
struct Hub {
    rooms: HashMap<String, Room>,
    room_of: HashMap<u64, String>,
    seed: u64,
}

impl Hub {
    fn new_code(&mut self) -> String {
        loop {
            let mut code = String::with_capacity(ROOM_CODE_LEN);
            for _ in 0..ROOM_CODE_LEN {
                // xorshift64*: коду не нужна криптостойкость, только разнообразие
                self.seed ^= self.seed << 13;
                self.seed ^= self.seed >> 7;
                self.seed ^= self.seed << 17;
                let r = self.seed.wrapping_mul(0x2545_F491_4F6C_DD1D);
                code.push(ROOM_ALPHABET[(r >> 33) as usize % ROOM_ALPHABET.len()] as char);
            }
            if !self.rooms.contains_key(&code) {
                return code;
            }
        }
    }

    /// Состояние комнаты для каждого игрока (у каждого своё поле "you").
    fn broadcast_room(&self, code: &str) {
        let Some(room) = self.rooms.get(code) else { return };
        let players: Vec<_> = room
            .players
            .iter()
            .map(|p| serde_json::json!({ "id": p.id, "name": p.name, "slot": p.slot }))
            .collect();
        for p in &room.players {
            let msg = serde_json::json!({
                "t": "room", "room": code, "you": p.id, "host": room.host,
                "players": players, "max": MAX_PLAYERS
            });
            let _ = p.tx.try_send(Message::Text(msg.to_string().into()));
        }
    }

    /// Убирает игрока из комнаты. Ушёл хост — хостом становится следующий.
    fn leave(&mut self, id: u64) {
        let Some(code) = self.room_of.remove(&id) else { return };
        let Some(room) = self.rooms.get_mut(&code) else { return };
        room.players.retain(|p| p.id != id);
        if room.players.is_empty() {
            self.rooms.remove(&code);
            info!(room = %code, "комната закрыта");
            return;
        }
        if room.host == id {
            room.host = room.players[0].id;
            info!(room = %code, host = room.host, "новый хост");
        }
        self.broadcast_room(&code);
    }

    fn join(&mut self, code: &str, player: Player) -> Result<(), (&'static str, &'static str)> {
        let room = self.rooms.get_mut(code).ok_or(("not_found", "Комната не найдена. Проверьте код."))?;
        if room.players.len() >= MAX_PLAYERS {
            return Err(("full", "В комнате уже 4 игрока."));
        }
        let used: Vec<u8> = room.players.iter().map(|p| p.slot).collect();
        let slot = (0..MAX_PLAYERS as u8).find(|s| !used.contains(s)).unwrap_or(0);
        let id = player.id;
        room.players.push(Player { slot, ..player });
        self.room_of.insert(id, code.to_string());
        self.broadcast_room(code);
        Ok(())
    }
}

// --- Общее состояние сервера ---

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
        } else {
            a == origin || a == host
        }
    })
}

fn clean_name(raw: &str, id: u64) -> String {
    let name: String = raw
        .chars()
        .filter(|c| !c.is_control())
        .collect::<String>()
        .trim()
        .chars()
        .take(MAX_NAME_CHARS)
        .collect();
    if name.is_empty() {
        format!("Игрок {id}")
    } else {
        name
    }
}

fn error_msg(code: &str, text: &str) -> Message {
    Message::Text(serde_json::json!({ "t": "error", "code": code, "text": text }).to_string().into())
}

// Входящее сообщение. Полезная нагрузка "d" не разбирается — пересылается как есть.
#[derive(Deserialize)]
struct Incoming<'a> {
    t: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    room: Option<String>,
    #[serde(default)]
    to: Option<u64>,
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
    let id = app.next_id.fetch_add(1, Ordering::Relaxed);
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

    loop {
        let next = match tokio::time::timeout(IDLE_TIMEOUT, stream.next()).await {
            Ok(Some(Ok(msg))) => msg,
            _ => break, // тишина, обрыв или ошибка
        };
        let text = match next {
            Message::Text(t) => t,
            Message::Close(_) => break,
            _ => continue, // Ping/Pong/Binary — только как признак жизни
        };

        // Ограничение частоты (ведро токенов)
        let now = Instant::now();
        tokens = (tokens + now.duration_since(last_refill).as_secs_f64() * RATE_PER_SEC).min(RATE_BURST);
        last_refill = now;
        if tokens < 1.0 {
            let _ = tx.try_send(error_msg("rate_limited", "Слишком много сообщений."));
            break;
        }
        tokens -= 1.0;

        if !handle_text(&app, id, &tx, &text) {
            break; // клиент не успевает читать — отключаем, чтобы не держать память
        }
    }

    app.hub.lock().unwrap().leave(id);
    drop(tx);
    let _ = writer.await;
    app.connections.fetch_sub(1, Ordering::Relaxed);
}

/// Обрабатывает одно сообщение. false — подключение пора закрыть.
fn handle_text(app: &App, id: u64, tx: &mpsc::Sender<Message>, text: &Utf8Bytes) -> bool {
    let Ok(msg) = serde_json::from_str::<Incoming>(text.as_str()) else {
        return tx.try_send(error_msg("bad_request", "Не удалось разобрать сообщение.")).is_ok();
    };
    let mut hub = app.hub.lock().unwrap();

    match msg.t.as_str() {
        "ping" => tx.try_send(Message::Text(r#"{"t":"pong"}"#.into())).is_ok(),

        "create" => {
            hub.leave(id);
            if hub.rooms.len() >= MAX_ROOMS {
                return tx.try_send(error_msg("server_full", "Сервер переполнен, попробуйте позже.")).is_ok();
            }
            let code = hub.new_code();
            hub.rooms.insert(code.clone(), Room { host: id, players: Vec::new() });
            let name = clean_name(msg.name.as_deref().unwrap_or(""), id);
            info!(room = %code, %name, "комната создана");
            let _ = hub.join(&code, Player { id, name, slot: 0, tx: tx.clone() });
            true
        }

        "join" => {
            let code: String = msg.room.as_deref().unwrap_or("").trim().to_uppercase().chars().take(ROOM_CODE_LEN).collect();
            if hub.room_of.get(&id) == Some(&code) {
                return true;
            }
            hub.leave(id);
            let name = clean_name(msg.name.as_deref().unwrap_or(""), id);
            match hub.join(&code, Player { id, name, slot: 0, tx: tx.clone() }) {
                Ok(()) => true,
                Err((c, t)) => tx.try_send(error_msg(c, t)).is_ok(),
            }
        }

        "leave" => {
            hub.leave(id);
            tx.try_send(Message::Text(r#"{"t":"left"}"#.into())).is_ok()
        }

        "send" => {
            let Some(d) = msg.d else { return true };
            let Some(code) = hub.room_of.get(&id) else { return true };
            let Some(room) = hub.rooms.get(code) else { return true };
            let out: Utf8Bytes = format!(r#"{{"t":"msg","from":{id},"d":{}}}"#, d.get()).into();
            let is_host = room.host == id;
            // Хост пишет всем или одному; гость — только хосту
            let targets = room.players.iter().filter(|p| {
                p.id != id && if is_host { msg.to.is_none_or(|to| to == p.id) } else { p.id == room.host }
            });
            for p in targets {
                if p.tx.try_send(Message::Text(out.clone())).is_err() {
                    // Очередь получателя переполнена: он не успевает — закрываем его соединение
                    let _ = p.tx.try_send(Message::Close(None));
                }
            }
            true
        }

        _ => tx.try_send(error_msg("bad_request", "Неизвестная команда.")).is_ok(),
    }
}

// --- Запуск ---

async fn health(State(app): State<Arc<App>>) -> String {
    let hub = app.hub.lock().unwrap();
    format!(
        "arkanoid-server ok: rooms {}, connections {}\n",
        hub.rooms.len(),
        app.connections.load(Ordering::Relaxed)
    )
}

/// `arkanoid-server --health`: проверка для Docker HEALTHCHECK (в образе нет curl).
/// Успех — если на PORT принимаются TCP-подключения.
fn health_check() -> ! {
    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8082);
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let ok = std::net::TcpStream::connect_timeout(&addr, Duration::from_secs(3)).is_ok();
    std::process::exit(if ok { 0 } else { 1 });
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

    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8082);
    let bind = std::env::var("BIND").unwrap_or_else(|_| "0.0.0.0".into());
    let addr: SocketAddr = format!("{bind}:{port}").parse().expect("неверные BIND/PORT");
    let allowed_origins: Vec<String> = std::env::var("ALLOWED_ORIGINS")
        .unwrap_or_default()
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    let seed = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(1) | 1;
    let app = Arc::new(App {
        hub: Mutex::new(Hub { seed, ..Default::default() }),
        next_id: AtomicU64::new(1),
        connections: AtomicUsize::new(0),
        allowed_origins,
    });
    if app.allowed_origins.is_empty() {
        warn!("ALLOWED_ORIGINS не задан — подключаться можно с любого сайта");
    }

    let router = Router::new()
        .route("/", get(health))
        .route("/ws", get(ws_handler))
        .with_state(app);

    match (std::env::var("TLS_CERT"), std::env::var("TLS_KEY")) {
        (Ok(cert), Ok(key)) => {
            #[allow(deprecated)] // ring без постквантовых алгоритмов — для wss игры достаточно
            rustls::crypto::ring::default_provider()
                .install_default()
                .expect("не удалось включить TLS");
            let config = axum_server::tls_rustls::RustlsConfig::from_pem_file(&cert, &key)
                .await
                .expect("не удалось прочитать сертификат TLS_CERT / ключ TLS_KEY");
            // Сертификат Let's Encrypt обновляется раз в 2–3 месяца — перечитываем его сами
            let reload = config.clone();
            tokio::spawn(async move {
                let mut every = tokio::time::interval(Duration::from_secs(6 * 3600));
                every.tick().await;
                loop {
                    every.tick().await;
                    match reload.reload_from_pem_file(&cert, &key).await {
                        Ok(()) => info!("сертификат перечитан"),
                        Err(e) => warn!("не удалось перечитать сертификат: {e}"),
                    }
                }
            });
            info!("слушаю wss://{addr}/ws");
            axum_server::bind_rustls(addr, config)
                .serve(router.into_make_service())
                .await
                .expect("сервер остановился с ошибкой");
        }
        _ => {
            info!("слушаю ws://{addr}/ws (без TLS)");
            let listener = tokio::net::TcpListener::bind(addr).await.expect("порт занят или недоступен");
            axum::serve(listener, router).await.expect("сервер остановился с ошибкой");
        }
    }
}
