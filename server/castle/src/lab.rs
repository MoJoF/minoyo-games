//! Изолированные часы стенда. Команды проходят только через HTTP с ключом комнаты.
//! У наблюдателя WebSocket нет пути к отправителю команд.
use crate::clock::{Clock, STEP};
use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        DefaultBodyLimit, Path, State,
    },
    http::{header::AUTHORIZATION, HeaderMap, StatusCode},
    response::Response,
    routing::{get, post},
    Json, Router,
};
use futures_util::{stream::SplitStream, StreamExt};
use serde::{Deserialize, Serialize};
use shared::outbox;
use std::{sync::Arc, time::Duration};
use subtle::ConstantTimeEq;
use tokio::{
    sync::{mpsc, oneshot, watch, Semaphore},
    time::{interval_at, Instant, Interval, MissedTickBehavior},
};

#[derive(Clone, Copy, Serialize, Debug, PartialEq)]
struct Snapshot {
    room: &'static str,
    tick: u64,
    elapsed_ms: u64,
    paused: bool,
    speed: f64,
    /// Порядок снимков внутри комнаты, включая команды без продвижения времени.
    revision: u64,
    /// Сколько команд ждёт обработки на момент публикации.
    queued: usize,
    /// Затраты на последний расчёт (весь пакет при ручном шаге), без сети.
    calc_ns: u64,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
enum Command {
    Pause {},
    Resume {},
    Step { count: u8 },
    Speed { factor: f64 },
    Restart {},
}

type Reply = Result<Snapshot, (StatusCode, &'static str)>;
type Request = (Command, oneshot::Sender<Reply>);

struct Room {
    bearer: String,
    commands: mpsc::Sender<Request>,
    snapshots: watch::Receiver<Snapshot>,
    seats: Arc<Semaphore>,
}

type Rooms = Arc<[Room; 2]>;

/// Меняем частоту вызовов. Один игровой шаг по-прежнему равен 100 мс.
fn interval(speed: f64) -> Interval {
    let period = STEP.div_f64(speed);
    let mut timer = interval_at(Instant::now() + period, period);
    timer.set_missed_tick_behavior(MissedTickBehavior::Skip);
    timer
}

/// Единственный владелец часов комнаты. Пропущенные во время паузы тики не догоняем.
async fn run(mut commands: mpsc::Receiver<Request>, snapshots: watch::Sender<Snapshot>) {
    let mut state = *snapshots.borrow();
    let mut clock = Clock::default();
    let mut timer = interval(state.speed);
    loop {
        let (steps, reply) = tokio::select! {
            _ = timer.tick(), if !state.paused => (1, None),
            request = commands.recv() => {
                let Some((command, reply)) = request else { break };
                let steps = match command {
                    Command::Pause {} => {
                        state.paused = true;
                        0
                    }
                    Command::Resume {} => {
                        if state.paused { timer.reset(); }
                        state.paused = false;
                        0
                    }
                    Command::Speed { factor } => {
                        if ![0.25, 0.5, 1.0, 2.0, 4.0].contains(&factor) {
                            let _ = reply.send(Err((StatusCode::UNPROCESSABLE_ENTITY, "invalid_speed")));
                            continue;
                        }
                        if factor != state.speed {
                            state.speed = factor;
                            timer = interval(factor);
                        }
                        0
                    }
                    Command::Restart {} => {
                        clock = Clock::default();
                        state.paused = true;
                        state.speed = 1.0;
                        state.calc_ns = 0;
                        timer = interval(state.speed);
                        0
                    }
                    Command::Step { count } => {
                        if !matches!(count, 1 | 10) {
                            let _ = reply.send(Err((StatusCode::UNPROCESSABLE_ENTITY, "invalid_count")));
                            continue;
                        }
                        if !state.paused {
                            let _ = reply.send(Err((StatusCode::CONFLICT, "pause_required")));
                            continue;
                        }
                        count
                    }
                };
                (steps, Some(reply))
            }
        };
        if steps > 0 {
            let start = std::time::Instant::now();
            for _ in 0..steps {
                clock.advance();
            }
            state.calc_ns = start.elapsed().as_nanos() as u64;
        }
        state.tick = clock.tick();
        state.elapsed_ms = clock.elapsed_ms();
        state.revision += 1;
        state.queued = commands.len();
        snapshots.send_replace(state);
        if let Some(tx) = reply {
            let _ = tx.send(Ok(state));
        }
    }
}

impl Room {
    fn new(room: &'static str, key: String) -> Self {
        let (commands, rx) = mpsc::channel(16);
        let (tx, snapshots) = watch::channel(Snapshot {
            room,
            tick: 0,
            elapsed_ms: 0,
            paused: false,
            speed: 1.0,
            revision: 0,
            queued: 0,
            calc_ns: 0,
        });
        tokio::spawn(run(rx, tx));
        Self {
            bearer: format!("Bearer {key}"),
            commands,
            snapshots,
            seats: Arc::new(Semaphore::new(4)),
        }
    }
}

fn find<'a>(rooms: &'a Rooms, name: &str) -> Result<&'a Room, StatusCode> {
    match name {
        "a" => Ok(&rooms[0]),
        "b" => Ok(&rooms[1]),
        _ => Err(StatusCode::NOT_FOUND),
    }
}

async fn snapshot(
    State(rooms): State<Rooms>,
    Path(name): Path<String>,
) -> Result<Json<Snapshot>, StatusCode> {
    Ok(Json(*find(&rooms, &name)?.snapshots.borrow()))
}

async fn control(
    State(rooms): State<Rooms>,
    Path(name): Path<String>,
    headers: HeaderMap,
    Json(command): Json<Command>,
) -> Result<Json<Snapshot>, (StatusCode, &'static str)> {
    let room = find(&rooms, &name).map_err(|s| (s, "unknown_room"))?;
    let token = headers.get(AUTHORIZATION).map_or(&[][..], |h| h.as_bytes());
    if !bool::from(room.bearer.as_bytes().ct_eq(token)) {
        return Err((StatusCode::FORBIDDEN, "forbidden"));
    }
    let (tx, rx) = oneshot::channel();
    room.commands
        .try_send((command, tx))
        .map_err(|_| (StatusCode::TOO_MANY_REQUESTS, "busy"))?;
    rx.await
        .map_err(|_| (StatusCode::SERVICE_UNAVAILABLE, "closed"))?
        .map(Json)
}

/// Медленный наблюдатель отключается при переполнении, расчёт комнаты не блокируется.
async fn observe(socket: WebSocket, mut snapshots: watch::Receiver<Snapshot>) {
    let (sink, mut stream) = socket.split();
    let (send, recv) = outbox::with_limits(16, 8192);
    let writer = tokio::spawn(recv.write_to(sink, Some(Duration::from_secs(15))));
    loop {
        let state = *snapshots.borrow_and_update();
        let json = serde_json::json!(state).to_string();
        if send.try_send(Message::Text(json.into())).is_err() {
            break;
        }
        tokio::select! {
            result = snapshots.changed() => if result.is_err() { break; },
            _ = disconnected(&mut stream) => break,
            _ = send.overflowed() => break,
        }
    }
    drop(send);
    outbox::finish(writer).await;
}

/// Принимаем только служебные кадры WebSocket.
async fn disconnected(stream: &mut SplitStream<WebSocket>) {
    while let Some(Ok(Message::Ping(_) | Message::Pong(_))) = stream.next().await {}
}

async fn connect(
    State(rooms): State<Rooms>,
    Path(name): Path<String>,
    ws: WebSocketUpgrade,
) -> Result<Response, StatusCode> {
    let room = find(&rooms, &name)?;
    let permit = room
        .seats
        .clone()
        .try_acquire_owned()
        .map_err(|_| StatusCode::TOO_MANY_REQUESTS)?;
    let snapshots = room.snapshots.clone();
    Ok(ws
        .max_message_size(1024)
        .max_frame_size(1024)
        .on_upgrade(move |socket| async move {
            let _seat = permit;
            observe(socket, snapshots).await;
        }))
}

pub fn from_env() -> std::io::Result<Router> {
    let key = |name| std::env::var(name).unwrap_or_default();
    routes([key("CASTLE_KEY_A"), key("CASTLE_KEY_B")])
}

fn routes(keys: [String; 2]) -> std::io::Result<Router> {
    if keys[0] == keys[1]
        || keys
            .iter()
            .any(|k| k.len() != 64 || !k.bytes().all(|b| b.is_ascii_hexdigit()))
    {
        return Err(std::io::Error::other(
            "Нужны два разных ключа CASTLE_KEY_A и CASTLE_KEY_B по 32 байта в hex",
        ));
    }
    let [a, b] = keys;
    let rooms = Arc::new([Room::new("a", a), Room::new("b", b)]);
    Ok(Router::new()
        .route("/lab/{room}", get(snapshot))
        .route("/lab/{room}/ws", get(connect))
        .route("/lab/{room}/control", post(control))
        .layer(DefaultBodyLimit::max(1024))
        .with_state(rooms))
}

#[cfg(test)]
mod tests;
