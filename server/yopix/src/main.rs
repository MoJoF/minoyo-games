//! Запуск сервера YoPix.
//!
//! Настройки в переменных окружения: PORT (8122), BIND (0.0.0.0), DATA_DIR (data), YOPIX_TOKEN (от 24 знаков; без него доступ
//! закрыт), ALLOWED_ORIGINS (через запятую), PUBLIC_URL (адрес снаружи, для ссылок на файлы),
//! MAX_SIDE, MAX_DOCUMENT_MB, MAX_HISTORY_MB, MAX_BODY_MB, MAX_PROJECTS, MAX_OPEN, RUST_LOG.

use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use tracing::{info, warn};
use yopix_server::api::router;
use yopix_server::config::Config;
use yopix_server::projects::Projects;

/// Проверка для Docker HEALTHCHECK: в образе нет curl.
fn health_check(port: u16) -> ! {
    use std::io::{Read, Write};
    let ok = std::net::TcpStream::connect(("127.0.0.1", port)).and_then(|mut s| {
        s.set_read_timeout(Some(Duration::from_secs(3)))?;
        s.write_all(b"GET /healthz HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")?;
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
    let config = Config::from_env().unwrap_or_else(|error| {
        eprintln!("yopix: {error}");
        std::process::exit(2)
    });
    if std::env::args().any(|a| a == "--health") {
        health_check(config.addr.port());
    }
    tracing_subscriber::fmt()
        .with_ansi(std::io::IsTerminal::is_terminal(&std::io::stdout()))
        .with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info,rmcp=warn".into()))
        .init();
    if config.token.is_none() {
        warn!("YOPIX_TOKEN не задан: сервер никого не пустит");
    }
    if config.origins.is_empty() {
        warn!("ALLOWED_ORIGINS не задан: редактор из браузера не подключится");
    }
    let projects = Arc::new(Projects::open(&config).expect("не удалось открыть DATA_DIR"));
    info!("рисунков: {}", projects.list().len());
    let listener = tokio::net::TcpListener::bind(config.addr).await.expect("порт занят или недоступен");
    info!("слушаю http://{}", config.addr);
    let service = router(&config, projects).into_make_service_with_connect_info::<SocketAddr>();
    let serving = tokio::spawn(async move { axum::serve(listener, service).await });
    // Поток событий сам не кончается, поэтому не ждём, пока все отключатся. Записанное уже на диске.
    tokio::select! {
        ended = serving => ended.expect("сервер упал").expect("сервер остановился с ошибкой"),
        () = stop_signal() => info!("остановка"),
    }
}
