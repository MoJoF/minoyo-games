//! Публичные комнаты 1v1. Писатели используют shared/outbox, игровое состояние
//! меняется только на сервере. Ни один замок не удерживается при ожидании сети.
use crate::{clock::STEP, world::World};
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::{header, HeaderMap, StatusCode},
    response::Response,
    routing::get,
    Router,
};
use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::{json, Value};
use shared::outbox::{self, Outbox};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex, Weak},
    time::Duration,
};
use subtle::ConstantTimeEq;
use tokio::{
    sync::Semaphore,
    time::{interval_at, timeout, Instant, MissedTickBehavior},
};

const HOLD: Duration = Duration::from_secs(60);
type Game = Arc<Mutex<Room>>;
struct Hub {
    rooms: Mutex<HashMap<String, Game>>,
    connections: Arc<Semaphore>,
}
struct Seat {
    token: String,
    conn: u64,
    tx: Outbox,
    expires: Option<Instant>,
}
struct Room {
    world: World,
    seats: [Option<Seat>; 2],
    ended: bool,
}
#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "lowercase", deny_unknown_fields)]
enum Hello {
    Create {},
    Join { code: String },
    Resume { code: String, token: String },
}
#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "lowercase", deny_unknown_fields)]
enum Command {
    Ready { ready: bool },
    Move { x: u8, y: u8 },
    Ping { id: u64 },
    Sync {},
    Leave {},
}

fn send(tx: &Outbox, msg: Value) {
    // Переполнение необратимо останавливает писателя и будит читателя.
    let _ = tx.try_send(Message::Text(msg.to_string().into()));
}
fn error(tx: &Outbox, reason: &str) {
    send(tx, json!({"op":"error","reason":reason}));
}
fn close(tx: &Outbox) {
    let _ = tx.try_send(Message::Close(None));
}
impl Room {
    fn new() -> Self {
        Self {
            world: World::new(rand::random()),
            seats: [None, None],
            ended: false,
        }
    }
    fn expired(&self, now: Instant) -> bool {
        self.seats
            .iter()
            .flatten()
            .any(|s| s.expires.is_some_and(|t| t <= now))
    }
    fn enter(
        &mut self,
        code: &str,
        token: Option<String>,
        conn: u64,
        tx: &Outbox,
    ) -> Result<usize, &'static str> {
        if self.ended || self.expired(Instant::now()) {
            return Err("expired");
        }
        let i = if let Some(key) = token {
            let i = self
                .seats
                .iter()
                .position(|seat| {
                    seat.as_ref()
                        .is_some_and(|s| bool::from(s.token.as_bytes().ct_eq(key.as_bytes())))
                })
                .ok_or("expired")?;
            let seat = self.seats[i].as_mut().unwrap();
            if seat.expires.is_none() {
                error(&seat.tx, "expired");
                close(&seat.tx);
            }
            seat.tx = tx.clone();
            seat.conn = conn;
            seat.expires = None;
            i
        } else {
            let i = self.seats.iter().position(Option::is_none).ok_or("full")?;
            let token = format!(
                "{:032x}{:032x}",
                rand::random::<u128>(),
                rand::random::<u128>()
            );
            self.seats[i] = Some(Seat {
                token,
                conn,
                tx: tx.clone(),
                expires: None,
            });
            i
        };
        self.world.online(i, true);
        send(
            tx,
            json!({"op":"welcome","slot":i,"code":code,"token":self.seats[i].as_ref().unwrap().token,"state":self.world.snapshot()}),
        );
        Ok(i)
    }
    fn connected(&self, i: usize, conn: u64) -> bool {
        !self.ended
            && self.seats[i]
                .as_ref()
                .is_some_and(|s| s.conn == conn && s.expires.is_none())
    }
    fn disconnect(&mut self, i: usize, conn: u64) {
        if !self.connected(i, conn) {
            return;
        }
        let seat = self.seats[i].as_mut().unwrap();
        seat.tx = Outbox::closed();
        seat.expires = Some(Instant::now() + HOLD);
        self.world.online(i, false);
    }
    fn publish(&mut self) {
        let patch = self.world.delta();
        for seat in self.seats.iter().flatten().filter(|s| s.expires.is_none()) {
            send(&seat.tx, patch.clone());
            if self.ended {
                close(&seat.tx);
            }
        }
    }
    fn finish(&mut self) {
        self.ended = true;
        self.world.finish();
        self.publish();
    }
    fn act(&mut self, i: usize, cmd: Command) -> Result<(), &'static str> {
        let tx = &self.seats[i].as_ref().unwrap().tx;
        match cmd {
            Command::Ready { ready } => return self.world.ready(i, ready),
            Command::Move { x, y } => return self.world.order(i, x, y),
            Command::Ping { id } => send(tx, json!({"op":"pong","id":id,"tick":self.world.tick()})),
            Command::Sync {} => send(tx, json!({"op":"snapshot","state":self.world.snapshot()})),
            Command::Leave {} => {
                self.world.online(i, false);
                self.finish();
            }
        }
        Ok(())
    }
}

/// Единственный таймер на пару клиентов. Резерв измеряется реальным временем.
async fn run(hub: Weak<Hub>, code: String, room: Game) {
    let mut timer = interval_at(Instant::now() + STEP, STEP);
    timer.set_missed_tick_behavior(MissedTickBehavior::Skip);
    loop {
        timer.tick().await;
        let mut r = room.lock().unwrap();
        if r.ended || hub.strong_count() == 0 {
            break;
        }
        if r.expired(Instant::now()) {
            r.finish();
            break;
        }
        r.world.advance();
        r.publish();
    }
    if let Some(h) = hub.upgrade() {
        h.rooms.lock().unwrap().remove(&code);
    }
}
fn enter(
    hub: &Arc<Hub>,
    hello: Hello,
    conn: u64,
    tx: &Outbox,
) -> Result<(Game, usize), &'static str> {
    let (code, key) = match hello {
        Hello::Create {} => {
            let mut rooms = hub.rooms.lock().unwrap();
            if rooms.len() >= 256 {
                return Err("busy");
            }
            let code = loop {
                let code = rand::random_range(100000..=999999).to_string();
                if !rooms.contains_key(&code) {
                    break code;
                }
            };
            let mut room = Room::new();
            room.enter(&code, None, conn, tx)?;
            let game = Arc::new(Mutex::new(room));
            rooms.insert(code.clone(), game.clone());
            tokio::spawn(run(Arc::downgrade(hub), code, game.clone()));
            return Ok((game, 0));
        }
        Hello::Join { code } => (code, None),
        Hello::Resume { code, token } => (code, Some(token)),
    };
    if code.len() != 6 || !code.bytes().all(|c| c.is_ascii_digit()) {
        return Err("invalid");
    }
    let game = hub
        .rooms
        .lock()
        .unwrap()
        .get(&code)
        .cloned()
        .ok_or(if key.is_some() { "expired" } else { "missing" })?;
    let i = game.lock().unwrap().enter(&code, key, conn, tx)?;
    Ok((game, i))
}

async fn client(socket: WebSocket, hub: Arc<Hub>) {
    let (sink, mut stream) = socket.split();
    let (tx, rx) = outbox::with_limits(32, 64 * 1024);
    let writer = tokio::spawn(rx.write_to(sink, Some(Duration::from_secs(15))));
    let conn = rand::random::<u64>();
    let hello = match timeout(Duration::from_secs(8), stream.next()).await {
        Ok(Some(Ok(Message::Text(t)))) => serde_json::from_str(&t).map_err(|_| "invalid"),
        _ => Err("invalid"),
    };
    match hello.and_then(|h| enter(&hub, h, conn, &tx)) {
        Err(reason) => error(&tx, reason),
        Ok((game, i)) => {
            let mut last = Instant::now();
            let mut quota: f64 = 32.0;
            loop {
                let msg = tokio::select! {
                    _=tx.overflowed()=>break,
                    msg=timeout(Duration::from_secs(45),stream.next())=>msg
                };
                if tx.is_closed() {
                    break;
                }
                let now = Instant::now();
                quota = (quota + (now - last).as_secs_f64() * 20.).min(32.);
                last = now;
                if quota < 1. {
                    error(&tx, "rate");
                    break;
                }
                quota -= 1.;
                let cmd = match msg {
                    Ok(Some(Ok(Message::Text(t)))) => {
                        serde_json::from_str(&t).map_err(|_| "invalid")
                    }
                    Ok(Some(Ok(Message::Ping(_) | Message::Pong(_)))) => continue,
                    Ok(Some(Ok(Message::Binary(_)))) => Err("invalid"),
                    _ => break,
                };
                let mut room = game.lock().unwrap();
                if !room.connected(i, conn) {
                    break;
                }
                if let Err(reason) = cmd.and_then(|cmd| room.act(i, cmd)) {
                    error(&tx, reason);
                }
                if room.ended {
                    break;
                }
            }
            game.lock().unwrap().disconnect(i, conn);
        }
    }
    close(&tx);
    drop(tx);
    outbox::finish(writer).await;
}

async fn upgrade(
    ws: WebSocketUpgrade,
    headers: HeaderMap,
    State(hub): State<Arc<Hub>>,
) -> Result<Response, StatusCode> {
    if let Some(origin) = headers.get(header::ORIGIN) {
        let origin = origin.to_str().map_err(|_| StatusCode::FORBIDDEN)?;
        let host = headers
            .get(header::HOST)
            .and_then(|h| h.to_str().ok())
            .ok_or(StatusCode::FORBIDDEN)?;
        if !matches!(
            origin,
            "http://127.0.0.1:8171"
                | "http://127.0.0.1:8172"
                | "http://localhost:8171"
                | "http://localhost:8172"
        ) && origin.strip_prefix("https://") != Some(host)
            && origin.strip_prefix("http://") != Some(host)
        {
            return Err(StatusCode::FORBIDDEN);
        }
    }
    let permit = hub
        .connections
        .clone()
        .try_acquire_owned()
        .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
    Ok(ws
        .max_frame_size(1024)
        .max_message_size(1024)
        .on_upgrade(move |socket| async move {
            let _permit = permit;
            client(socket, hub).await;
        }))
}

pub fn router() -> Router {
    Router::new()
        .route("/castle/ws", get(upgrade))
        .with_state(Arc::new(Hub {
            rooms: Mutex::default(),
            connections: Arc::new(Semaphore::new(512)),
        }))
}

#[cfg(test)]
mod tests;
