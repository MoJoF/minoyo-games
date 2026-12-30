//! Сервер комнат: Арканоид, Onoyo, Almost, «Буквально на час».
//!
//! Сервер не считает игру: её ведёт браузер хоста (создателя комнаты), остальные
//! присылают ему управление. Здесь — комнаты с кодами приглашения,
//! пересылка сообщений между хостом и гостями, передача роли хоста, если он ушёл,
//! и защита: лимиты на размер и частоту сообщений, число комнат и подключений.
//! Связь оборвалась без "leave" — место держится Game::hold_seat: игрок возвращается на него
//! по своему ключу, остальные всё это время видят его в списке с "away": true.
//!
//! Протокол — JSON в текстовых кадрах WebSocket.
//! Клиент → сервер:
//!   {"t":"create","name":"Вася"}            создать комнату
//!   {"t":"join","room":"AB3CD","name":"Петя"} войти по коду
//!   {"t":"resume","room":"AB3CD","key":"…","name":"Петя"}  вернуться на своё место после обрыва;
//!                                            место уже не держат — войти заново
//!   {"t":"leave"}                            выйти из комнаты
//!   {"t":"send","to":2,"d":{…}}              хост: игроку 2 (без "to" — всем остальным);
//!                                            гость: только хосту ("to" не нужен)
//!   {"t":"ping"}                             → {"t":"pong"}
//! Сервер → клиент:
//!   {"t":"room","room":"AB3CD","you":1,"key":"…","host":1,"max":3,
//!    "players":[{"id":1,"name":"Вася","slot":0,"away":false}]}
//!   {"t":"msg","from":1,"d":{…}}
//!   {"t":"error","code":"not_found","text":"…"}
//!   {"t":"left"}
//!   {"t":"pong"}
//!
//! Настройки — переменные окружения: PORT (у каждой игры свой), BIND (0.0.0.0), TLS_CERT и TLS_KEY
//! (пути к PEM; без них — обычный ws://, например за nginx), ALLOWED_ORIGINS
//! (через запятую, можно «*.pages.dev»; пусто — любые), RUST_LOG.

use std::collections::hash_map::RandomState;
use std::collections::HashMap;
use std::hash::BuildHasher;
use std::net::SocketAddr;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use axum::extract::ws::{Message, Utf8Bytes, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::serve::ListenerExt;
use axum::Router;
use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::value::RawValue;
use tracing::{info, warn};

use crate::outbox::{self, Outbox};

/// Чем одна игра отличается от другой.
#[derive(Clone, Copy)]
pub struct Game {
    /// Имя сервера в ответе проверки: «onoyo-server ok: …».
    pub name: &'static str,
    /// Порт, если PORT не задан.
    pub port: u16,
    pub max_players: usize,
    /// Сколько ждать игрока, у которого оборвалась связь; None — место освобождается сразу.
    pub hold_seat: Option<Duration>,
}

/// Обычное ожидание. Клиент (net/rooms.js) возвращается чуть меньше: 18 секунд.
pub const HOLD_SEAT: Duration = Duration::from_secs(20);

const MAX_ROOMS: usize = 500;
const MAX_CONNECTIONS: usize = 2000;
const MAX_MESSAGE_BYTES: usize = 64 * 1024;
const MAX_NAME_CHARS: usize = 16;
const ROOM_CODE_LEN: usize = 5;
// Без похожих символов (0/O, 1/I/L), чтобы код легко продиктовать
const ROOM_ALPHABET: &[u8] = b"ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const IDLE_TIMEOUT: Duration = Duration::from_secs(45);
const PING_EVERY: Duration = Duration::from_secs(15);
// Ограничение частоты: хост шлёт снимки 15 раз в секунду, гости — команды 30 раз
const RATE_PER_SEC: f64 = 120.0;
const RATE_BURST: f64 = 240.0;

// --- Комнаты ---

struct Player {
    id: u64,     // не меняется, пока игрок в комнате
    conn: u64,   // его нынешнее подключение; после обрыва — новое
    key: String, // знает только он: по нему возвращаются на своё место
    away: bool,  // связь оборвалась, место пока держим
    name: String,
    slot: u8,
    tx: Outbox,
}

/// Где сидит подключение: код комнаты и номер игрока в ней.
#[derive(Clone)]
struct Seat {
    code: String,
    id: u64,
}

struct Room {
    host: u64,
    players: Vec<Player>, // в порядке входа: следующий хост — первый в списке
}

struct Hub {
    max_players: usize,
    rooms: HashMap<String, Room>,
    room_of: HashMap<u64, Seat>, // по номеру подключения
    seed: u64,
    secret: RandomState, // случайный при каждом запуске: ключи мест не угадать
}

impl Hub {
    fn new(max_players: usize, seed: u64) -> Self {
        Hub { max_players, rooms: HashMap::new(), room_of: HashMap::new(), seed, secret: RandomState::new() }
    }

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
            .map(|p| serde_json::json!({ "id": p.id, "name": p.name, "slot": p.slot, "away": p.away }))
            .collect();
        for p in &room.players {
            let msg = serde_json::json!({
                "t": "room", "room": code, "you": p.id, "key": p.key, "host": room.host,
                "players": players, "max": self.max_players
            });
            let _ = p.tx.try_send(Message::Text(msg.to_string().into()));
        }
    }

    /// Игрок сам вышел из комнаты.
    fn leave(&mut self, conn: u64) {
        let Some(seat) = self.room_of.remove(&conn) else { return };
        self.remove(&seat);
    }

    /// Убирает игрока из комнаты. Ушёл хост — хостом становится следующий, кто на связи.
    fn remove(&mut self, seat: &Seat) {
        let Some(room) = self.rooms.get_mut(&seat.code) else { return };
        room.players.retain(|p| p.id != seat.id);
        if room.players.is_empty() {
            self.rooms.remove(&seat.code);
            info!(room = %seat.code, "комната закрыта");
            return;
        }
        if room.host == seat.id {
            room.host = room.players.iter().find(|p| !p.away).unwrap_or(&room.players[0]).id;
            info!(room = %seat.code, host = room.host, "новый хост");
        }
        self.broadcast_room(&seat.code);
    }

    /// Связь оборвалась: место остаётся за игроком. Возвращает место, которое через Game::hold_seat пора освободить.
    fn lose(&mut self, conn: u64) -> Option<Seat> {
        let seat = self.room_of.remove(&conn)?;
        let p = self.rooms.get_mut(&seat.code)?.players.iter_mut().find(|p| p.id == seat.id && p.conn == conn)?;
        p.away = true;
        p.tx = Outbox::closed(); // прежняя очередь закрывается, и её писатель завершается
        self.broadcast_room(&seat.code);
        Some(seat)
    }

    /// Время вышло: если игрок так и не вернулся, место свободно.
    fn expire(&mut self, seat: &Seat, conn: u64) {
        let gone = self.rooms.get(&seat.code).is_some_and(|r| r.players.iter().any(|p| p.id == seat.id && p.conn == conn && p.away));
        if gone {
            self.remove(seat);
        }
    }

    /// Возвращение на своё место по ключу. false — такого места уже нет.
    fn resume(&mut self, code: &str, key: &str, conn: u64, tx: &Outbox) -> bool {
        let Some(room) = self.rooms.get_mut(code) else { return false };
        let Some(p) = room.players.iter_mut().find(|p| !key.is_empty() && p.key == key) else { return false };
        let _ = p.tx.try_send(Message::Close(None)); // старое подключение могло ещё не узнать об обрыве
        let (old, id) = (p.conn, p.id);
        p.conn = conn;
        p.tx = tx.clone();
        p.away = false;
        self.room_of.remove(&old);
        self.room_of.insert(conn, Seat { code: code.to_string(), id });
        self.broadcast_room(code);
        true
    }

    fn player(&self, conn: u64, name: String, tx: &Outbox) -> Player {
        let key = format!("{:016x}", self.secret.hash_one((conn, self.seed)));
        Player { id: conn, conn, key, away: false, name, slot: 0, tx: tx.clone() }
    }

    fn join(&mut self, code: &str, player: Player) -> Result<(), (&'static str, String)> {
        let room = self.rooms.get_mut(code).ok_or_else(|| ("not_found", "Комната не найдена. Проверьте код.".to_string()))?;
        if room.players.len() >= self.max_players {
            return Err(("full", format!("В комнате уже {} игрока.", self.max_players)));
        }
        let used: Vec<u8> = room.players.iter().map(|p| p.slot).collect();
        let slot = (0..self.max_players as u8).find(|s| !used.contains(s)).unwrap_or(0);
        let id = player.id;
        room.players.push(Player { slot, ..player });
        self.room_of.insert(id, Seat { code: code.to_string(), id });
        self.broadcast_room(code);
        Ok(())
    }
}

// --- Общее состояние сервера ---

struct App {
    game: Game,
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
    key: Option<String>,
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
    let (sink, mut stream) = socket.split();
    let (tx, inbox) = outbox::channel();
    let writer = tokio::spawn(inbox.write_to(sink, Some(PING_EVERY)));

    let mut tokens = RATE_BURST;
    let mut last_refill = Instant::now();

    loop {
        let next = tokio::select! {
            next = tokio::time::timeout(IDLE_TIMEOUT, stream.next()) => match next {
                Ok(Some(Ok(msg))) => msg,
                _ => break, // тишина, обрыв или ошибка
            },
            () = tx.overflowed() => break, // не успевает читать — отключаем, чтобы не держать память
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
            break;
        }
    }

    let lost = {
        let mut hub = app.hub.lock().unwrap();
        match app.game.hold_seat {
            Some(hold) => hub.lose(id).map(|seat| (seat, hold)),
            None => {
                hub.leave(id);
                None
            }
        }
    };
    if let Some((seat, hold)) = lost {
        let app = app.clone();
        tokio::spawn(async move {
            tokio::time::sleep(hold).await;
            app.hub.lock().unwrap().expire(&seat, id);
        });
    }
    drop(tx);
    outbox::finish(writer).await;
    app.connections.fetch_sub(1, Ordering::Relaxed);
}

/// Обрабатывает одно сообщение. false — подключение пора закрыть.
fn handle_text(app: &App, id: u64, tx: &Outbox, text: &Utf8Bytes) -> bool {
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
            let player = hub.player(id, name, tx);
            let _ = hub.join(&code, player);
            true
        }

        "join" | "resume" => {
            let code: String = msg.room.as_deref().unwrap_or("").trim().to_uppercase().chars().take(ROOM_CODE_LEN).collect();
            if hub.room_of.get(&id).is_some_and(|s| s.code == code) {
                return true;
            }
            hub.leave(id);
            if msg.t == "resume" && hub.resume(&code, msg.key.as_deref().unwrap_or(""), id, tx) {
                return true;
            }
            let name = clean_name(msg.name.as_deref().unwrap_or(""), id);
            let player = hub.player(id, name, tx);
            match hub.join(&code, player) {
                Ok(()) => true,
                Err((c, t)) => tx.try_send(error_msg(c, &t)).is_ok(),
            }
        }

        "leave" => {
            hub.leave(id);
            tx.try_send(Message::Text(r#"{"t":"left"}"#.into())).is_ok()
        }

        "send" => {
            let Some(d) = msg.d else { return true };
            let Some(Seat { code, id }) = hub.room_of.get(&id).cloned() else { return true };
            let Some(room) = hub.rooms.get(&code) else { return true };
            let out: Utf8Bytes = format!(r#"{{"t":"msg","from":{id},"d":{}}}"#, d.get()).into();
            let is_host = room.host == id;
            // Хост пишет всем или одному; гость — только хосту
            let targets = room.players.iter().filter(|p| {
                p.id != id && !p.away && if is_host { msg.to.is_none_or(|to| to == p.id) } else { p.id == room.host }
            });
            for p in targets {
                // Очередь получателя переполнена — он отключится сам (см. outbox)
                let _ = p.tx.try_send(Message::Text(out.clone()));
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
        "{} ok: rooms {}, connections {}\n",
        app.game.name,
        hub.rooms.len(),
        app.connections.load(Ordering::Relaxed)
    )
}

/// `<сервер> --health`: проверка для Docker HEALTHCHECK (в образе нет curl).
/// Успех — если на PORT принимаются TCP-подключения.
fn health_check(default_port: u16) -> ! {
    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(default_port);
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let ok = std::net::TcpStream::connect_timeout(&addr, Duration::from_secs(3)).is_ok();
    std::process::exit(if ok { 0 } else { 1 });
}

/// Весь сервер: разбирает аргументы и настройки, слушает порт до остановки.
pub async fn serve(game: Game) {
    if std::env::args().any(|a| a == "--health") {
        health_check(game.port);
    }
    tracing_subscriber::fmt()
        // без цветовых кодов в docker logs / journalctl
        .with_ansi(std::io::IsTerminal::is_terminal(&std::io::stdout()))
        .with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let port: u16 = std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(game.port);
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
        game,
        hub: Mutex::new(Hub::new(game.max_players, seed)),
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
            // NoDelayAcceptor: короткие сообщения уходят сразу, а не копятся в ожидании соседних
            axum_server::bind(addr)
                .acceptor(axum_server::tls_rustls::RustlsAcceptor::new(config).acceptor(axum_server::accept::NoDelayAcceptor::new()))
                .serve(router.into_make_service())
                .await
                .expect("сервер остановился с ошибкой");
        }
        _ => {
            info!("слушаю ws://{addr}/ws (без TLS)");
            let listener = tokio::net::TcpListener::bind(addr).await.expect("порт занят или недоступен").tap_io(|tcp| {
                let _ = tcp.set_nodelay(true);
            });
            axum::serve(listener, router).await.expect("сервер остановился с ошибкой");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hub() -> Hub {
        Hub::new(3, 7)
    }
    fn enter(h: &mut Hub, code: &str, conn: u64) -> outbox::Inbox {
        let (tx, rx) = outbox::channel();
        let p = h.player(conn, format!("и{conn}"), &tx);
        h.join(code, p).unwrap();
        rx
    }
    fn room(h: &mut Hub) -> String {
        let code = h.new_code();
        h.rooms.insert(code.clone(), Room { host: 1, players: Vec::new() });
        code
    }

    #[test]
    fn seat_waits_for_the_lost_player() {
        let (mut h, (tx, _rx)) = (hub(), outbox::channel());
        let code = room(&mut h);
        let _a = enter(&mut h, &code, 1);
        let _b = enter(&mut h, &code, 2);
        let key = h.rooms[&code].players[0].key.clone();
        let seat = h.lose(1).unwrap();
        assert!(h.rooms[&code].players[0].away && h.rooms[&code].host == 1, "роль хоста не уходит сразу");
        assert!(!h.resume(&code, "чужой ключ", 3, &tx) && !h.resume(&code, "", 3, &tx));
        assert!(h.resume(&code, &key, 3, &tx));
        h.expire(&seat, 1); // срок прежнего обрыва не выгоняет вернувшегося
        let p = &h.rooms[&code].players[0];
        assert!(p.id == 1 && p.conn == 3 && p.slot == 0 && !p.away);
        assert_eq!(h.room_of[&3].id, 1);
    }

    #[test]
    fn seat_is_freed_and_host_moves() {
        let mut h = hub();
        let code = room(&mut h);
        let _a = enter(&mut h, &code, 1);
        let _b = enter(&mut h, &code, 2);
        let seat = h.lose(1).unwrap();
        h.expire(&seat, 1);
        assert!(h.rooms[&code].players.len() == 1 && h.rooms[&code].host == 2);
        h.leave(2);
        assert!(h.rooms.is_empty() && h.room_of.is_empty());
    }

    #[test]
    fn fourth_player_is_refused() {
        let mut h = hub();
        let code = room(&mut h);
        let _all = [enter(&mut h, &code, 1), enter(&mut h, &code, 2), enter(&mut h, &code, 3)];
        let (tx, _rx) = outbox::channel();
        let p = h.player(4, "лишний".into(), &tx);
        assert_eq!(h.join(&code, p).unwrap_err().0, "full");
    }

    #[test]
    fn keys_differ() {
        let mut h = hub();
        let code = room(&mut h);
        let _a = enter(&mut h, &code, 1);
        let _b = enter(&mut h, &code, 2);
        let p = &h.rooms[&code].players;
        assert!(p[0].key.len() == 16 && p[0].key != p[1].key);
    }
}
