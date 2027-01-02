use std::net::Ipv4Addr;
use tokio::net::TcpListener;

/// Слушаем только локальные подключения. ОС выбирает порт при CASTLE_PORT=0.
#[tokio::main]
async fn main() -> std::io::Result<()> {
    let port = std::env::var("CASTLE_PORT")
        .unwrap_or_else(|_| "8173".into())
        .parse::<u16>()
        .map_err(std::io::Error::other)?;
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port)).await?;
    let app = castle_server::router()?;
    println!("http://{}", listener.local_addr()?);
    axum::serve(listener, app).await
}
