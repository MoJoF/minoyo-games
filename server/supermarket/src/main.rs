//! Запуск сервера Supermarket Paradise.
//!
//!   supermarket-server [--port 8081] [--data ./data] [--origins https://сайт,http://localhost:*]
//!
//! То же — переменными PORT, DATA_DIR и ALLOWED_ORIGINS. `--health` — проверка для Docker: отвечает ли порт.
//! SIGTERM и Ctrl+C — остановка со снимками: после запуска комнаты поднимутся, игроки вернутся сами.

use std::net::{SocketAddr, TcpStream};
use std::process::ExitCode;
use std::time::Duration;

use supermarket_server::net::{start, Options};
use supermarket_server::wire::parse_origins;
use tokio::signal::unix::{signal, SignalKind};
use tracing::{error, info};

/// Значение из командной строки или переменной окружения.
fn option(flag: &str, variable: &str) -> Option<String> {
    let given = std::env::args().skip_while(|a| a != flag).nth(1);
    given.or_else(|| std::env::var(variable).ok()).filter(|v| !v.is_empty())
}

#[tokio::main]
async fn main() -> ExitCode {
    let port = option("--port", "PORT").map_or(Ok(8081), |p| p.parse());
    let Ok(port) = port else {
        eprintln!("Порт — число от 0 до 65535");
        return ExitCode::FAILURE;
    };
    if std::env::args().any(|a| a == "--health") {
        let is_alive = TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], port)), Duration::from_secs(3)).is_ok();
        return if is_alive { ExitCode::SUCCESS } else { ExitCode::FAILURE };
    }

    let filter = tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into());
    tracing_subscriber::fmt().with_env_filter(filter).with_target(false).init();

    let data = option("--data", "DATA_DIR").unwrap_or_else(|| "data".into());
    let origins = parse_origins(&option("--origins", "ALLOWED_ORIGINS").unwrap_or_default());
    let sites = if origins.is_empty() { "любые".into() } else { origins.join(", ") };
    let server = match start(Options { port, data: Some(data.clone().into()), origins }).await {
        Ok(server) => server,
        Err(error) => {
            error!("Сервер не запустился: {error}");
            return ExitCode::FAILURE;
        }
    };
    info!("Сервер Supermarket Paradise: ws://localhost:{} (данные: {data}; сайты: {sites})", server.port);

    stop_signal().await;
    info!("Остановка: сохраняю комнаты…");
    tokio::select! {
        () = server.stop() => ExitCode::SUCCESS,
        // Второй сигнал — выйти сразу.
        () = stop_signal() => ExitCode::FAILURE,
    }
}

async fn stop_signal() {
    let mut terminate = signal(SignalKind::terminate()).expect("нет обработчика SIGTERM");
    tokio::select! {
        _ = tokio::signal::ctrl_c() => {}
        _ = terminate.recv() => {}
    }
}
