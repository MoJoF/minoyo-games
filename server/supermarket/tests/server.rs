//! Сервер целиком: настоящие соединения WebSocket, снимки на диске, перезапуск.

use std::path::PathBuf;
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use supermarket_server::json::{self, J};
use supermarket_server::net::{start, Options, Running};
use supermarket_server::obj;
use supermarket_server::sim::{math::Rng, Game};
use tokio::net::TcpStream;
use tokio::time::timeout;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{connect_async, MaybeTlsStream, WebSocketStream};

struct Client {
    socket: WebSocketStream<MaybeTlsStream<TcpStream>>,
}

impl Client {
    async fn connect(port: u16) -> Client {
        Client { socket: connect_async(format!("ws://127.0.0.1:{port}/")).await.unwrap().0 }
    }

    /// Соединение с представившимся игроком; возвращает и его ключ.
    async fn enter(port: u16, nickname: &'static str, token: Option<&str>) -> (Client, String) {
        let mut client = Client::connect(port).await;
        client.send(obj! { "type" => "hello", "v" => 7, "nickname" => nickname, "token" => token.map(str::to_owned) }).await;
        let token = text(&client.wait("welcome").await, "token");
        (client, token)
    }

    async fn send(&mut self, message: J) {
        self.socket.send(Message::text(message.to_string())).await.unwrap();
    }

    /// Следующее сообщение; Err — код, с которым закрылось соединение.
    async fn next(&mut self) -> Result<J, u16> {
        loop {
            match timeout(Duration::from_secs(5), self.socket.next()).await.expect("сервер молчит") {
                Some(Ok(Message::Text(text))) => return Ok(json::parse(&text).unwrap()),
                Some(Ok(Message::Close(frame))) => return Err(frame.map_or(0, |f| f.code.into())),
                Some(Ok(_)) => {}
                _ => return Err(0),
            }
        }
    }

    /// Ждёт сообщение этого вида, остальные пропускает.
    async fn wait(&mut self, kind: &str) -> J {
        loop {
            let message = self.next().await.unwrap_or_else(|code| panic!("закрыто {code}, ждали {kind}"));
            if message.get("type").and_then(J::str) == Some(kind) {
                return message;
            }
        }
    }

    async fn open(&mut self, settings: J) -> J {
        self.send(obj! { "type" => "room.open", "save" => new_shop(), "saveAgeMs" => 60_000, "settings" => settings }).await;
        self.wait("room.opened").await
    }
}

fn text(message: &J, key: &str) -> String {
    message.get(key).and_then(J::str).unwrap_or_else(|| panic!("нет {key}: {message}")).to_owned()
}

fn new_shop() -> J {
    Game::new(Rng::seeded(1), "p1".into()).serialize()
}

fn folder(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("supermarket-server-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    dir
}

async fn server(data: Option<PathBuf>, origins: &[&str]) -> Running {
    start(Options { port: 0, data, origins: origins.iter().map(|s| s.to_string()).collect() }).await.unwrap()
}

#[tokio::test]
async fn two_players_share_a_shop() {
    let server = server(None, &[]).await;
    let (mut host, _) = Client::enter(server.port, "Аня", None).await;
    let opened = host.open(obj! { "visibility" => "public", "name" => "Лавка" }).await;
    assert!(opened.get("restored").unwrap().is_null() && opened.get("state").unwrap().is_obj());
    let code = text(&opened, "code");

    let (mut guest, _) = Client::enter(server.port, "Борис", None).await;
    guest.send(obj! { "type" => "rooms.list", "query" => "лав" }).await;
    let list = guest.wait("rooms.list").await;
    assert_eq!(text(&list.get("rooms").unwrap().arr().unwrap()[0], "code"), code);
    guest.send(obj! { "type" => "room.join", "code" => code.to_lowercase() }).await;
    guest.wait("join.pending").await;
    let request = text(&host.wait("join.request").await, "requestId");
    host.send(obj! { "type" => "join.answer", "requestId" => request, "accept" => true }).await;
    assert_eq!(text(&guest.wait("join.accepted").await, "playerId"), "p2");

    // Гость не Host: чужие действия ему не доступны, свои — видны обоим.
    guest.send(obj! { "type" => "room.kick", "playerId" => "p1" }).await;
    assert_eq!(text(&guest.wait("error").await, "code"), "NOT_HOST");
    guest.send(obj! { "type" => "chat.send", "text" => "привет" }).await;
    let is_hello = |m: &J| m.get("message").and_then(|m| m.get("text")).and_then(J::str) == Some("привет");
    while !is_hello(&host.wait("chat").await) {}
    guest.send(obj! { "type" => "command", "commandId" => "c1", "action" => "menu.open", "payload" => obj! {} }).await;
    let result = guest.wait("command.result").await;
    assert_eq!(result.get("result").unwrap().get("ok").unwrap().bool(), Some(true));

    host.send(obj! { "type" => "room.leave" }).await;
    assert_eq!(text(&guest.wait("room.closed").await, "reason"), "Host закрыл комнату");
    // Соединение свободно: можно открыть свою комнату.
    guest.open(J::Null).await;
    server.stop().await;
}

#[tokio::test]
async fn shop_survives_restart() {
    let data = folder("restart");
    let first = server(Some(data.clone()), &[]).await;
    let (mut host, host_token) = Client::enter(first.port, "Аня", None).await;
    let code = text(&host.open(obj! { "password" => "секрет" }).await, "code");
    host.send(obj! { "type" => "command", "commandId" => "c1", "action" => "menu.open", "payload" => obj! {} }).await;
    host.wait("command.result").await;
    first.stop().await;
    loop {
        match host.next().await {
            Ok(message) => assert_ne!(text(&message, "type"), "room.closed"),
            Err(code) => break assert_eq!(code, 1012),
        }
    }

    let second = server(Some(data.clone()), &[]).await;
    let (mut host, _) = Client::enter(second.port, "Аня", Some(&host_token)).await;
    host.send(obj! { "type" => "room.resume", "code" => code.clone(), "playerId" => "p1" }).await;
    let resumed = host.wait("room.resumed").await;
    assert_eq!(text(&resumed, "role"), "host");
    assert_eq!(resumed.get("settings").unwrap().get("hasPassword").unwrap().bool(), Some(true));

    // Вкладка закрылась, Host открывает магазин заново: код прежний, снимок новее его сохранения.
    drop(host);
    tokio::time::sleep(Duration::from_millis(200)).await;
    let (mut host, _) = Client::enter(second.port, "Аня", Some(&host_token)).await;
    let opened = host.open(J::Null).await;
    assert_eq!(text(&opened, "code"), code);
    assert_eq!(text(opened.get("restored").unwrap(), "source"), "server");
    second.stop().await;
    std::fs::remove_dir_all(data).unwrap();
}

#[tokio::test]
async fn bad_clients_are_refused() {
    let server = server(None, &["https://minoyo-games.pages.dev"]).await;
    let mut request = format!("ws://127.0.0.1:{}/", server.port).into_client_request().unwrap();
    request.headers_mut().insert("origin", "https://evil.com".parse().unwrap());
    assert!(connect_async(request).await.is_err_and(|e| e.to_string().contains("403")));

    let mut old = Client::connect(server.port).await;
    old.send(obj! { "type" => "hello", "v" => 6, "nickname" => "Аня" }).await;
    assert_eq!(text(&old.next().await.unwrap(), "code"), "VERSION");
    assert_eq!(old.next().await, Err(1008));

    let mut noisy = Client::connect(server.port).await;
    noisy.send(obj! { "type" => "chat.send", "text" => "привет" }).await;
    assert_eq!(text(&noisy.next().await.unwrap(), "code"), "NO_HELLO");
    for _ in 1..20 {
        noisy.socket.send(Message::text("{")).await.unwrap();
        assert_eq!(text(&noisy.next().await.unwrap(), "code"), "BAD_JSON");
    }
    assert_eq!(noisy.next().await, Err(1008));

    let (mut cheat, _) = Client::enter(server.port, "Вор", None).await;
    let bad = json::parse(&new_shop().to_string().replace("\"grossRevenueCents\":", "\"grossRevenueCents\":-1")).unwrap();
    cheat.send(obj! { "type" => "room.open", "save" => bad }).await;
    assert_eq!(text(&cheat.wait("error").await, "code"), "BAD_SAVE");
    server.stop().await;
}
