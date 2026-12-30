//! HTTP и WebSocket: приём соединений, очереди сообщений, часы симуляции.

use std::io;
use std::net::{IpAddr, SocketAddr};
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use axum::extract::ws::rejection::WebSocketUpgradeRejection;
use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::extract::{ConnectInfo, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use tokio::sync::{mpsc, Notify};
use tokio::time::{sleep, sleep_until, Instant};
use tracing::info;

use crate::room::{Out, TICK_SECONDS};
use crate::server::Server;
use crate::store::Store;
use crate::wire::{is_allowed_origin, parse_message, MAX_MESSAGE_BYTES};

/// Сообщений в очереди к одному игроку — около 25 секунд игры.
const OUTBOX: usize = 256;
/// Отстали сильнее — пропущенные шаги не догоняем.
const MAX_CATCH_UP_STEPS: u32 = 5;
/// Сколько ждать ответа клиента на закрытие соединения.
const CLOSE_WAIT: Duration = Duration::from_secs(1);

/// Скорость приёма: 200 обычных сообщений в секунду с запасом на 2 секунды, большое сообщение — за несколько.
/// Игре хватает 25; лишнее ждёт в сети и сервер не нагружает.
const MESSAGE_COST: Duration = Duration::from_millis(5);
const MESSAGE_COST_BYTES: usize = 16 * 1024;
const MESSAGE_BURST: Duration = Duration::from_secs(2);

pub struct Options {
    /// 0 — любой свободный.
    pub port: u16,
    /// Папка снимков; None — без снимков.
    pub data: Option<PathBuf>,
    /// С каких сайтов можно подключаться; пусто — с любых.
    pub origins: Vec<String>,
}

#[derive(Clone)]
struct App {
    server: Arc<Mutex<Server>>,
    origins: Arc<[String]>,
}

impl App {
    fn server(&self) -> MutexGuard<'_, Server> {
        // Паники комнат сервер ловит сам: данные за замком целы.
        self.server.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

pub struct Running {
    pub port: u16,
    app: App,
}

pub async fn start(options: Options) -> io::Result<Running> {
    let store = options.data.as_deref().map(Store::open).transpose()?;
    let app = App { server: Arc::new(Mutex::new(Server::new(store))), origins: options.origins.into() };
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", options.port)).await?;
    let port = listener.local_addr()?.port();
    let clock = app.clone();
    std::thread::Builder::new().name("clock".into()).spawn(move || run_clock(&clock))?;
    let router = Router::new().fallback(handle).with_state(app.clone());
    tokio::spawn(async move { axum::serve(listener, router.into_make_service_with_connect_info::<SocketAddr>()).await });
    Ok(Running { port, app })
}

impl Running {
    /// Записать снимки и попрощаться с игроками.
    pub async fn stop(self) {
        self.app.server().stop();
        let deadline = Instant::now() + CLOSE_WAIT;
        while self.app.server().has_connections() && Instant::now() < deadline {
            sleep(Duration::from_millis(20)).await;
        }
    }
}

/// Шаг симуляции каждые 50 мс; после задержки — несколько подряд.
fn run_clock(app: &App) {
    let period = Duration::from_secs_f64(TICK_SECONDS);
    let mut next = std::time::Instant::now() + period;
    loop {
        std::thread::sleep(next.saturating_duration_since(std::time::Instant::now()));
        if !app.server().tick() {
            return;
        }
        next += period;
        let now = std::time::Instant::now();
        if now > next + period * MAX_CATCH_UP_STEPS {
            next = now;
        }
    }
}

/// Любой путь: WebSocket — игра, обычный запрос — строка о сервере.
async fn handle(
    State(app): State<App>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    upgrade: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
) -> Response {
    let Ok(upgrade) = upgrade else {
        let rooms = app.server().room_count();
        return ([(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")], format!("Supermarket Paradise server: {rooms} rooms\n")).into_response();
    };
    let origin = headers.get(header::ORIGIN).map(|v| v.to_str().unwrap_or("?"));
    if !is_allowed_origin(origin, &app.origins) {
        info!("Отказ: подключение с сайта {}", origin.unwrap_or_default());
        return StatusCode::FORBIDDEN.into_response();
    }
    let address = client_address(peer.ip(), &headers);
    upgrade.max_message_size(MAX_MESSAGE_BYTES).max_frame_size(MAX_MESSAGE_BYTES).on_upgrade(move |socket| connection(app, socket, address))
}

/// Адрес игрока для счёта неверных паролей. За Caddy он в X-Forwarded-For; снаружи этому заголовку не верим.
fn client_address(peer: IpAddr, headers: &HeaderMap) -> String {
    let is_proxy = match peer {
        IpAddr::V4(ip) => ip.is_private() || ip.is_loopback(),
        IpAddr::V6(ip) => ip.is_unique_local() || ip.is_loopback(),
    };
    let forwarded = headers.get("x-forwarded-for").filter(|_| is_proxy).and_then(|v| v.to_str().ok()?.rsplit(',').next()?.trim().parse::<IpAddr>().ok());
    forwarded.unwrap_or(peer).to_string()
}

async fn connection(app: App, socket: WebSocket, address: String) {
    let (mut sink, mut stream) = socket.split();
    let (queue, mut outgoing) = mpsc::channel(OUTBOX);
    let (waiting, kill) = (Arc::new(AtomicUsize::new(0)), Arc::new(Notify::new()));
    let Some(id) = app.server().connect(queue, waiting.clone(), kill.clone(), address) else { return };
    let write = async {
        while let Some(out) = outgoing.recv().await {
            waiting.fetch_sub(out.size(), Ordering::Relaxed);
            let (message, is_last) = match out {
                Out::Text(text) => (Message::Text(text), false),
                Out::Close(code, reason) => (Message::Close(Some(CloseFrame { code, reason: reason.into() })), true),
            };
            if sink.send(message).await.is_err() || is_last {
                break;
            }
        }
        sleep(CLOSE_WAIT).await;
    };
    let read = async {
        let mut free_at = Instant::now();
        while let Some(Ok(message)) = stream.next().await {
            let text = match &message {
                Message::Text(text) => Ok(text.as_str()),
                Message::Binary(bytes) => std::str::from_utf8(bytes),
                Message::Close(_) => break,
                Message::Ping(_) | Message::Pong(_) => continue,
            };
            // Разбор — до замка: большое сохранение не задерживает остальных.
            let parsed = text.map_err(|_| "BAD_JSON").and_then(parse_message);
            app.server().receive(id, parsed);
            let cost = MESSAGE_COST * (1 + text.map_or(0, str::len) / MESSAGE_COST_BYTES) as u32;
            free_at = free_at.max(Instant::now()) + cost;
            sleep_until(free_at - MESSAGE_BURST).await;
        }
    };
    tokio::select! {
        () = write => {}
        () = read => {}
        () = kill.notified() => {}
    }
    app.server().disconnect(id);
}
