//! Сервер раздела «Предложения» на главной странице сайта.
//!
//! Посетитель предлагает игру, предложение ждёт хозяина сайта со статусом "new" и никому не видно.
//! Хозяин в админ-панели (/admin/ на сайте) показывает его всем, меняет статус, правит или удаляет.
//!
//! Запросы. Тело — JSON в обычном тексте (text/plain): так браузер не шлёт лишний запрос OPTIONS.
//!   GET  /             проверка: ideas-server ok
//!   GET  /list         что видно всем: [{"id":3,"text":"…","status":"planned","at":1766563200000}]
//!   POST /add          {"text":"…"}
//!   POST /admin/login  {"password":"…"} → {"token":"…"}
//!   POST /admin/logout {"token":"…"} → вход больше не действует
//!   POST /admin/list   {"token":"…"} → все предложения, новые тоже
//!   POST /admin/set    {"token":"…","id":3,"status":"shown","text":"…"}  status и text — что меняем
//!   POST /admin/delete {"token":"…","id":3}
//! Ошибка — {"error":"текст для человека"} и код 4xx или 5xx.
//!
//! Настройки — переменные окружения: PORT (8086), BIND (0.0.0.0), DATA_DIR (data), ALLOWED_ORIGINS
//! (через запятую, «*.домен» — поддомены, «http://localhost:*» — любой порт), ADMIN_PASSWORD (от 10 знаков;
//! без него админ-панель закрыта), RUST_LOG.

mod store;

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use axum::extract::{ConnectInfo, DefaultBodyLimit, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::Router;
use serde::Deserialize;
use serde_json::{json, Value};
use tracing::{info, warn};

use store::{Status, Store};

const MAX_BODY: usize = 8 * 1024;
const MIN_PASSWORD: usize = 10;
const SESSION: Duration = Duration::from_secs(24 * 3600);
const MAX_SESSIONS: usize = 20;
/// Предложений с одного адреса и со всех вместе за час; неверных паролей с одного адреса — за четверть часа.
const ADD_LIMIT: (usize, Duration) = (5, Duration::from_secs(3600));
const ADD_LIMIT_ALL: (usize, Duration) = (100, Duration::from_secs(3600));
const LOGIN_LIMIT: (usize, Duration) = (8, Duration::from_secs(900));

/// Когда случались события: по ним видно, не слишком ли часто.
#[derive(Default)]
struct Limiter(HashMap<String, Vec<Instant>>);

impl Limiter {
    fn full(&mut self, key: &str, (max, window): (usize, Duration)) -> bool {
        let Some(times) = self.0.get_mut(key) else { return false };
        times.retain(|t| t.elapsed() < window);
        times.len() >= max
    }
    fn hit(&mut self, key: &str) {
        if self.0.len() > 10_000 {
            self.0.retain(|_, times| times.iter().any(|t| t.elapsed() < ADD_LIMIT.1));
        }
        self.0.entry(key.to_string()).or_default().push(Instant::now());
    }
}

struct App {
    store: Mutex<Store>,
    limits: Mutex<Limiter>,
    sessions: Mutex<HashMap<String, Instant>>,
    password: Option<String>,
    origins: Vec<String>,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

type Reply = Result<Value, (StatusCode, &'static str)>;
type Request = (State<Arc<App>>, ConnectInfo<SocketAddr>, HeaderMap, String);

const BAD: (StatusCode, &str) = (StatusCode::BAD_REQUEST, "Непонятный запрос");
const LOGIN_AGAIN: (StatusCode, &str) = (StatusCode::UNAUTHORIZED, "Войдите заново");

#[derive(Deserialize)]
struct Add { text: String }
#[derive(Deserialize)]
struct Login { password: String }
#[derive(Deserialize)]
struct Token { token: String }
#[derive(Deserialize)]
struct Set { token: String, id: u64, status: Option<Status>, text: Option<String> }
#[derive(Deserialize)]
struct Delete { token: String, id: u64 }

impl App {
    fn origin_allowed(&self, origin: &str) -> bool {
        self.origins.iter().any(|rule| {
            if let Some(domain) = rule.strip_prefix("*.") {
                origin.strip_prefix("https://").and_then(|o| o.strip_suffix(domain)).is_some_and(|o| o.len() > 1 && o.ends_with('.'))
            } else if let Some(start) = rule.strip_suffix(":*") {
                origin.strip_prefix(start).and_then(|o| o.strip_prefix(':')).is_some_and(|port| !port.is_empty() && port.bytes().all(|b| b.is_ascii_digit()))
            } else {
                rule == origin
            }
        })
    }

    /// Ответ с разрешением для нашего сайта читать его.
    fn answer(&self, headers: &HeaderMap, reply: Reply) -> Response {
        let (code, body) = match reply {
            Ok(v) => (StatusCode::OK, v),
            Err((code, text)) => (code, json!({ "error": text })),
        };
        let mut res = (code, body.to_string()).into_response();
        let h = res.headers_mut();
        h.insert(header::CONTENT_TYPE, HeaderValue::from_static("application/json; charset=utf-8"));
        h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
        h.insert(header::VARY, HeaderValue::from_static("Origin"));
        if let Some(origin) = headers.get(header::ORIGIN) {
            if origin.to_str().is_ok_and(|o| self.origin_allowed(o)) {
                h.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin.clone());
            }
        }
        res
    }

    /// Менять что-либо можно только с нашего сайта.
    fn parse<T: for<'a> Deserialize<'a>>(&self, headers: &HeaderMap, body: &str) -> Result<T, (StatusCode, &'static str)> {
        let origin = headers.get(header::ORIGIN).and_then(|o| o.to_str().ok()).unwrap_or("");
        if !self.origin_allowed(origin) {
            return Err((StatusCode::FORBIDDEN, "С этого сайта нельзя"));
        }
        serde_json::from_str(body).map_err(|_| BAD)
    }

    fn add(&self, ip: &str, text: &str) -> Reply {
        let text = store::clean(text).map_err(|e| (StatusCode::BAD_REQUEST, e))?;
        let mut limits = lock(&self.limits);
        let key = format!("add {ip}");
        if limits.full(&key, ADD_LIMIT) || limits.full("add", ADD_LIMIT_ALL) {
            return Err((StatusCode::TOO_MANY_REQUESTS, "Слишком много предложений. Попробуйте через час"));
        }
        lock(&self.store).add(text, now()).map_err(|e| (StatusCode::SERVICE_UNAVAILABLE, e))?;
        limits.hit(&key);
        limits.hit("add");
        info!("новое предложение");
        Ok(json!({ "ok": true }))
    }

    fn login(&self, ip: &str, password: &str) -> Reply {
        let Some(right) = &self.password else {
            return Err((StatusCode::FORBIDDEN, "На сервере не задан ADMIN_PASSWORD (от 10 знаков)"));
        };
        let key = format!("login {ip}");
        let mut limits = lock(&self.limits);
        if limits.full(&key, LOGIN_LIMIT) {
            return Err((StatusCode::TOO_MANY_REQUESTS, "Слишком много попыток. Подождите 15 минут"));
        }
        if !same(password.as_bytes(), right.as_bytes()) {
            limits.hit(&key);
            warn!("неверный пароль админ-панели, адрес {ip}");
            return Err((StatusCode::UNAUTHORIZED, "Неверный пароль"));
        }
        let mut bytes = [0u8; 32];
        getrandom::fill(&mut bytes).map_err(|_| (StatusCode::INTERNAL_SERVER_ERROR, "Не удалось войти"))?;
        let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
        let mut sessions = lock(&self.sessions);
        sessions.retain(|_, since| since.elapsed() < SESSION);
        if sessions.len() >= MAX_SESSIONS {
            if let Some(oldest) = sessions.iter().min_by_key(|(_, since)| **since).map(|(t, _)| t.clone()) {
                sessions.remove(&oldest);
            }
        }
        sessions.insert(token.clone(), Instant::now());
        info!("вход в админ-панель, адрес {ip}");
        Ok(json!({ "token": token }))
    }

    fn logout(&self, token: &str) -> Reply {
        lock(&self.sessions).remove(token);
        Ok(json!({ "ok": true }))
    }

    fn admin(&self, token: &str) -> Result<(), (StatusCode, &'static str)> {
        match lock(&self.sessions).get(token) {
            Some(since) if since.elapsed() < SESSION => Ok(()),
            _ => Err(LOGIN_AGAIN),
        }
    }

    fn set(&self, r: Set) -> Reply {
        self.admin(&r.token)?;
        let text = r.text.map(|t| store::clean(&t)).transpose().map_err(|e| (StatusCode::BAD_REQUEST, e))?;
        lock(&self.store).change(r.id, r.status, text).map_err(|e| (StatusCode::CONFLICT, e))?;
        Ok(json!({ "ok": true }))
    }

    fn delete(&self, r: Delete) -> Reply {
        self.admin(&r.token)?;
        lock(&self.store).delete(r.id).map_err(|e| (StatusCode::CONFLICT, e))?;
        Ok(json!({ "ok": true }))
    }
}

/// Сравнение без подсказки по времени, на каком знаке разошлось.
fn same(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0, |diff, (x, y)| diff | (x ^ y)) == 0
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// Адрес посетителя: последний в X-Forwarded-For дописал наш Caddy, остальные мог придумать сам посетитель.
fn client_ip(headers: &HeaderMap, addr: SocketAddr) -> String {
    let forwarded = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()).and_then(|v| v.rsplit(',').next()).map(str::trim);
    match forwarded.and_then(|ip| ip.parse().ok()).unwrap_or(addr.ip()) {
        // У одного посетителя IPv6 — целая сеть /64: считаем её одним адресом.
        std::net::IpAddr::V6(ip) => ip.segments()[..4].iter().map(|s| format!("{s:x}:")).collect(),
        ip => ip.to_string(),
    }
}

fn router(app: Arc<App>) -> Router {
    Router::new()
        .route("/", get(|| async { "ideas-server ok\n" }))
        .route("/list", get(|State(app): State<Arc<App>>, headers: HeaderMap| async move {
            let list = json!(lock(&app.store).public());
            app.answer(&headers, Ok(list))
        }))
        .route("/add", post(|(State(app), ConnectInfo(addr), h, body): Request| async move {
            let reply = app.parse::<Add>(&h, &body).and_then(|r| app.add(&client_ip(&h, addr), &r.text));
            app.answer(&h, reply)
        }))
        .route("/admin/login", post(|(State(app), ConnectInfo(addr), h, body): Request| async move {
            let reply = app.parse::<Login>(&h, &body).and_then(|r| app.login(&client_ip(&h, addr), &r.password));
            app.answer(&h, reply)
        }))
        .route("/admin/logout", post(|(State(app), _, h, body): Request| async move {
            let reply = app.parse::<Token>(&h, &body).and_then(|r| app.logout(&r.token));
            app.answer(&h, reply)
        }))
        .route("/admin/list", post(|(State(app), _, h, body): Request| async move {
            let reply = app.parse::<Token>(&h, &body).and_then(|r| app.admin(&r.token)).map(|()| json!(lock(&app.store).all()));
            app.answer(&h, reply)
        }))
        .route("/admin/set", post(|(State(app), _, h, body): Request| async move {
            let reply = app.parse::<Set>(&h, &body).and_then(|r| app.set(r));
            app.answer(&h, reply)
        }))
        .route("/admin/delete", post(|(State(app), _, h, body): Request| async move {
            let reply = app.parse::<Delete>(&h, &body).and_then(|r| app.delete(r));
            app.answer(&h, reply)
        }))
        .layer(DefaultBodyLimit::max(MAX_BODY))
        .with_state(app)
}

fn port() -> u16 {
    std::env::var("PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(8086)
}

/// Проверка для Docker HEALTHCHECK: в образе нет curl.
fn health_check() -> ! {
    use std::io::{Read, Write};
    let ok = std::net::TcpStream::connect(("127.0.0.1", port())).and_then(|mut s| {
        s.set_read_timeout(Some(Duration::from_secs(3)))?;
        s.write_all(b"GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")?;
        let mut answer = String::new();
        s.read_to_string(&mut answer)?;
        Ok(answer.contains(" 200 "))
    });
    std::process::exit(if ok.unwrap_or(false) { 0 } else { 1 })
}

async fn stop_signal() {
    #[cfg(unix)]
    {
        let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()).expect("SIGTERM");
        tokio::select! { _ = term.recv() => {}, _ = tokio::signal::ctrl_c() => {} }
    }
    #[cfg(not(unix))]
    let _ = tokio::signal::ctrl_c().await;
}

#[tokio::main]
async fn main() {
    if std::env::args().any(|a| a == "--health") {
        health_check();
    }
    tracing_subscriber::fmt()
        .with_ansi(std::io::IsTerminal::is_terminal(&std::io::stdout()))
        .with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();

    let dir = std::env::var("DATA_DIR").unwrap_or_else(|_| "data".into());
    let store = Store::open(std::path::Path::new(&dir)).expect("не удалось прочитать предложения из DATA_DIR");
    let password = std::env::var("ADMIN_PASSWORD").ok().filter(|p| p.chars().count() >= MIN_PASSWORD);
    if password.is_none() {
        warn!("ADMIN_PASSWORD не задан или короче {MIN_PASSWORD} знаков — админ-панель закрыта");
    }
    let origins: Vec<String> = std::env::var("ALLOWED_ORIGINS").unwrap_or_default().split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
    if origins.is_empty() {
        warn!("ALLOWED_ORIGINS не задан — предложения не принимаются ни с одного сайта");
    }
    let app = Arc::new(App { store: Mutex::new(store), limits: Mutex::default(), sessions: Mutex::default(), password, origins });

    let bind = std::env::var("BIND").unwrap_or_else(|_| "0.0.0.0".into());
    let addr: SocketAddr = format!("{bind}:{}", port()).parse().expect("неверные BIND/PORT");
    let listener = tokio::net::TcpListener::bind(addr).await.expect("порт занят или недоступен");
    info!("слушаю http://{addr}");
    axum::serve(listener, router(app).into_make_service_with_connect_info::<SocketAddr>())
        .with_graceful_shutdown(stop_signal())
        .await
        .expect("сервер остановился с ошибкой");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn app(name: &str, password: Option<&str>) -> App {
        let dir = std::env::temp_dir().join(format!("ideas-app-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        App {
            store: Mutex::new(Store::open(&dir).unwrap()),
            limits: Mutex::default(),
            sessions: Mutex::default(),
            password: password.map(Into::into),
            origins: ["https://a.dev", "*.a.dev", "http://localhost:*"].map(String::from).to_vec(),
        }
    }

    #[test]
    fn origins() {
        let a = app("origins", None);
        for ok in ["https://a.dev", "https://x.a.dev", "http://localhost:8123"] { assert!(a.origin_allowed(ok), "{ok}"); }
        for bad in ["", "null", "http://a.dev", "https://evila.dev", "https://.a.dev", "https://a.dev.evil.com", "http://localhost:80.evil.com", "http://localhost:"] {
            assert!(!a.origin_allowed(bad), "{bad}");
        }
    }

    #[test]
    fn visitors_are_limited_separately() {
        let a = app("limit", None);
        for i in 0..5 { a.add("1.1.1.1", &format!("Игра {i}")).unwrap(); }
        assert_eq!(a.add("1.1.1.1", "Ещё игра").unwrap_err().0, StatusCode::TOO_MANY_REQUESTS);
        a.add("2.2.2.2", "Ещё игра").unwrap();
    }

    #[test]
    fn only_the_owner_manages() {
        let a = app("owner", Some("длинный пароль"));
        a.add("1.1.1.1", "Гонки").unwrap();
        let set = |token: &str| Set { token: token.into(), id: 1, status: Some(Status::Shown), text: None };
        assert_eq!(a.set(set("")).unwrap_err().0, StatusCode::UNAUTHORIZED);
        assert_eq!(a.delete(Delete { token: "чужой".into(), id: 1 }).unwrap_err().0, StatusCode::UNAUTHORIZED);
        assert_eq!(a.login("1.1.1.1", "другой пароль").unwrap_err().0, StatusCode::UNAUTHORIZED);
        let token = a.login("1.1.1.1", "длинный пароль").unwrap()["token"].as_str().unwrap().to_string();
        assert!(lock(&a.store).public().is_empty());
        a.set(set(&token)).unwrap();
        assert_eq!(lock(&a.store).public().len(), 1);
        let other = a.login("1.1.1.1", "длинный пароль").unwrap()["token"].as_str().unwrap().to_string();
        a.logout(&token).unwrap();
        assert_eq!(a.set(set(&token)).unwrap_err().0, StatusCode::UNAUTHORIZED, "после выхода старый токен не годится");
        a.set(set(&other)).unwrap();
    }

    #[test]
    fn password_guessing_stops() {
        let a = app("guess", Some("длинный пароль"));
        for _ in 0..8 { assert_eq!(a.login("1.1.1.1", "x").unwrap_err().0, StatusCode::UNAUTHORIZED); }
        assert_eq!(a.login("1.1.1.1", "длинный пароль").unwrap_err().0, StatusCode::TOO_MANY_REQUESTS);
        a.login("2.2.2.2", "длинный пароль").unwrap();
        assert_eq!(app("closed", None).login("1.1.1.1", "").unwrap_err().0, StatusCode::FORBIDDEN);
    }

    #[test]
    fn address_comes_from_our_proxy() {
        let addr: SocketAddr = "10.0.0.1:5".parse().unwrap();
        let mut h = HeaderMap::new();
        assert_eq!(client_ip(&h, addr), "10.0.0.1");
        h.insert("x-forwarded-for", "9.9.9.9, 1.2.3.4".parse().unwrap());
        assert_eq!(client_ip(&h, addr), "1.2.3.4");
        h.insert("x-forwarded-for", "2a00:1:2:3:4:5:6:7".parse().unwrap());
        assert_eq!(client_ip(&h, addr), "2a00:1:2:3:");
    }
}
